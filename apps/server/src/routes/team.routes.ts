import { Router } from 'express';
import {
  activateLifelineSchema,
  getCorrectOptionLetter,
  purchaseQuestionSchema,
  SOCKET_EVENTS,
  socketRoomName,
  submitAnswerSchema,
} from '@cdc/shared';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/error.js';
import { validateBody } from '../middleware/validate.js';
import { QuestionModel, QuestionPurchaseModel, TeamModel, TransactionModel } from '../models/index.js';
import {
  activateLifeline,
  getTeamState,
  purchaseQuestion,
  submitAnswer,
} from '../services/gameplay.service.js';
import { getLeaderboard } from '../services/leaderboard.service.js';
import {
  emitAnswerRevealed,
  emitHandlerSnapshot,
  emitLeaderboardUpdate,
  getIO,
  getOnlineTeamIds,
} from '../sockets/index.js';

export const teamRouter = Router();
teamRouter.use(requireAuth, requireRole('TEAM'));

function getTeamId(req: { user?: { teamId?: { toString(): string } | null } }): string {
  const id = req.user?.teamId?.toString();
  if (!id) throw new AppError(403, 'User is not linked to a team', 'NO_TEAM');
  return id;
}

teamRouter.get(
  '/state',
  asyncHandler(async (req, res) => {
    const state = await getTeamState(getTeamId(req));
    res.json(state);
  }),
);

teamRouter.post(
  '/questions/purchase',
  validateBody(purchaseQuestionSchema),
  asyncHandler(async (req, res) => {
    const teamId = getTeamId(req);
    const result = await purchaseQuestion({
      teamId,
      questionId: req.body.questionId,
      purchaseAmount: req.body.purchaseAmount,
      idempotencyKey: req.body.idempotencyKey,
      actorUsername: req.user!.username,
    });

    const io = getIO();
    if (io) {
      io.to(socketRoomName.team(result.roomId, teamId)).emit(SOCKET_EVENTS.QUESTION_REVEALED, {
        attempt: result.attempt,
        serverTime: result.serverTime,
      });
      io.to(socketRoomName.team(result.roomId, teamId)).emit(SOCKET_EVENTS.TIMER_STARTED, {
        attemptId: result.attempt.id,
        startedAt: result.attempt.startedAt,
        deadlineAt: result.attempt.deadlineAt,
        durationSeconds: result.attempt.durationSeconds,
        serverTime: result.serverTime,
      });
      io.to(socketRoomName.team(result.roomId, teamId)).emit(SOCKET_EVENTS.WALLET_UPDATED, {
        balance: result.walletBalance,
      });
      io.to(socketRoomName.handler(result.roomId)).emit(SOCKET_EVENTS.QUESTION_REVEALED, {
        handlerAttempt: result.handlerAttempt,
        serverTime: result.serverTime,
      });
      // Notify ALL teams in the room that this room's turn is locked (no question/answer leak!)
      io.to(socketRoomName.room(result.roomId)).emit(SOCKET_EVENTS.ROOM_TURN, {
        activeTurn: result.roomActiveTurn,
        serverTime: result.serverTime,
      });
      await emitHandlerSnapshot(result.roomId);
      await emitLeaderboardUpdate(result.roomId);
    }

    res.status(201).json({
      attempt: result.attempt,
      walletBalance: result.walletBalance,
      serverTime: result.serverTime,
      duplicate: result.duplicate,
    });
  }),
);

teamRouter.post(
  '/attempts/:attemptId/lifeline',
  validateBody(activateLifelineSchema),
  asyncHandler(async (req, res) => {
    const teamId = getTeamId(req);
    const result = await activateLifeline({
      teamId,
      attemptId: String(req.params.attemptId),
      type: req.body.type,
      extraSeconds: req.body.extraSeconds,
      idempotencyKey: req.body.idempotencyKey,
      actorUsername: req.user!.username,
    });

    const io = getIO();
    if (io) {
      io.to(socketRoomName.team(result.roomId, teamId)).emit(SOCKET_EVENTS.LIFELINE_UPDATED, {
        attempt: result.attempt,
        type: req.body.type,
        serverTime: result.serverTime,
      });
      // Mirror 50-50 removals and extended deadline to all spectating teams in the room (no answer key)
      io.to(socketRoomName.room(result.roomId)).emit(SOCKET_EVENTS.LIFELINE_UPDATED, {
        teamId,
        teamName: result.teamName,
        attemptId: result.attempt.id,
        type: req.body.type,
        extraTimeSeconds: result.attempt.extraTimeSeconds,
        removedOptions: result.attempt.removedOptions,
        deadlineAt: result.attempt.deadlineAt,
        durationSeconds: result.attempt.durationSeconds,
        serverTime: result.serverTime,
      });
      if (result.refunded) {
        io.to(socketRoomName.team(result.roomId, teamId)).emit(SOCKET_EVENTS.WALLET_UPDATED, {
          balance: result.walletBalance,
        });
        io.to(socketRoomName.team(result.roomId, teamId)).emit(SOCKET_EVENTS.ANSWER_EVALUATED, {
          attempt: result.attempt,
          walletBalance: result.walletBalance,
          serverTime: result.serverTime,
        });
        io.to(socketRoomName.room(result.roomId)).emit(SOCKET_EVENTS.ROOM_TURN, {
          activeTurn: null,
          serverTime: result.serverTime,
        });
        if (result.reveal) emitAnswerRevealed(result.roomId, result.reveal);
        await emitLeaderboardUpdate(result.roomId);
      }
      await emitHandlerSnapshot(result.roomId);
    }

    const { reveal: _reveal, ...responsePayload } = result;
    res.json(responsePayload);
  }),
);

teamRouter.post(
  '/attempts/:attemptId/answer',
  validateBody(submitAnswerSchema),
  asyncHandler(async (req, res) => {
    const teamId = getTeamId(req);
    let result;
    try {
      result = await submitAnswer({
        teamId,
        attemptId: String(req.params.attemptId),
        answer: req.body.answer,
        idempotencyKey: req.body.idempotencyKey,
        actorUsername: req.user!.username,
      });
    } catch (err) {
      if (err instanceof AppError && err.code === 'DEADLINE_PASSED') {
        const team = await TeamModel.findById(teamId).select('roomId name').lean();
        const io = getIO();
        if (team && io) {
          const roomId = team.roomId.toString();
          const nowIso = new Date().toISOString();
          io.to(socketRoomName.room(roomId)).emit(SOCKET_EVENTS.ROOM_TURN, {
            activeTurn: null,
            serverTime: nowIso,
          });
          try {
            const expiredAtt = await QuestionPurchaseModel.findOne({
              _id: String(req.params.attemptId),
              teamId,
              status: 'EXPIRED',
            })
              .select('questionId netChange')
              .lean();
            if (expiredAtt) {
              const q = await QuestionModel.findById(expiredAtt.questionId)
                .select('+correctAnswer text options')
                .lean();
              if (q) {
                emitAnswerRevealed(roomId, {
                  attemptId: expiredAtt._id.toString(),
                  teamId,
                  teamName: team.name,
                  questionText: q.text,
                  outcome: 'EXPIRED',
                  correctOption: getCorrectOptionLetter(q.options, q.correctAnswer),
                  correctAnswer: q.correctAnswer,
                  netChange: expiredAtt.netChange,
                  serverTime: nowIso,
                });
              }
            }
          } catch {
            // Never mask DEADLINE_PASSED response
          }
          await emitHandlerSnapshot(roomId);
        }
      }
      throw err;
    }

    const io = getIO();
    if (io) {
      io.to(socketRoomName.team(result.roomId, teamId)).emit(SOCKET_EVENTS.ANSWER_EVALUATED, {
        attempt: result.attempt,
        outcome: result.outcome,
        walletBalance: result.walletBalance,
        serverTime: result.serverTime,
      });
      io.to(socketRoomName.team(result.roomId, teamId)).emit(SOCKET_EVENTS.WALLET_UPDATED, {
        balance: result.walletBalance,
      });
      io.to(socketRoomName.handler(result.roomId)).emit(SOCKET_EVENTS.ANSWER_EVALUATED, {
        teamId,
        attemptId: result.attempt.id,
        outcome: result.outcome,
        netChange: result.attempt.result?.netChange ?? 0,
        serverTime: result.serverTime,
      });
      // Release the room-wide single-team turn lock as soon as the answer is submitted
      io.to(socketRoomName.room(result.roomId)).emit(SOCKET_EVENTS.ROOM_TURN, {
        activeTurn: null,
        serverTime: result.serverTime,
      });
      if (result.reveal) emitAnswerRevealed(result.roomId, result.reveal);
      await emitHandlerSnapshot(result.roomId);
      await emitLeaderboardUpdate(result.roomId);
    }

    const { reveal: _reveal, ...responsePayload } = result;
    res.json(responsePayload);
  }),
);

teamRouter.get(
  '/transactions',
  asyncHandler(async (req, res) => {
    const teamId = getTeamId(req);
    const txs = await TransactionModel.find({ teamId }).sort({ createdAt: -1 }).limit(100).lean();
    res.json({
      transactions: txs.map((tx) => ({
        id: tx._id.toString(),
        type: tx.type,
        amount: tx.amount,
        balanceBefore: tx.balanceBefore,
        balanceAfter: tx.balanceAfter,
        description: tx.description,
        attemptId: tx.attemptId?.toString() ?? null,
        createdAt: tx.createdAt.toISOString(),
      })),
    });
  }),
);

teamRouter.get(
  '/leaderboard',
  asyncHandler(async (req, res) => {
    const teamId = getTeamId(req);
    if (req.query.scope === 'global') {
      const all = await getLeaderboard();
      const leaderboard = all.slice(0, 10);
      const myEntry = all.find((entry) => entry.teamId === teamId) ?? null;
      res.json({ leaderboard, myEntry });
      return;
    }
    const team = await TeamModel.findById(teamId).select('roomId').lean();
    if (!team) throw new AppError(404, 'Team not found');
    const roomId = team.roomId.toString();
    const leaderboard = await getLeaderboard({ roomId, onlineTeamIds: getOnlineTeamIds(roomId) });
    res.json({ leaderboard });
  }),
);
