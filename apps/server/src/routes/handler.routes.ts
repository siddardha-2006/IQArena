import { Router } from 'express';
import {
  manualEvaluateSchema,
  selectTurnTeamSchema,
  sessionControlSchema,
  SOCKET_EVENTS,
  socketRoomName,
} from '@cdc/shared';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/error.js';
import { validateBody } from '../middleware/validate.js';
import { AuditLogModel } from '../models/index.js';
import {
  getHandlerRoomState,
  manualEvaluateAttempt,
  selectTurnTeam,
} from '../services/gameplay.service.js';
import { getLeaderboard } from '../services/leaderboard.service.js';
import { controlRoomSession } from '../services/session.service.js';
import {
  emitAnswerRevealed,
  emitHandlerSnapshot,
  emitLeaderboardUpdate,
  emitRoomStatus,
  emitStageChange,
  getIO,
  getOnlineTeamIds,
} from '../sockets/index.js';

export const handlerRouter = Router();
handlerRouter.use(requireAuth, requireRole('HANDLER', 'ADMIN'));

// Per-room monotonic sequence + FIFO promise chain so rapid Team A -> Team B clicks never race
const roomTurnSeq = new Map<string, number>();
const roomTurnQueue = new Map<string, Promise<unknown>>();

function resolveRoomId(userRoomId?: string | null, queryRoomId?: unknown): string {
  if (typeof queryRoomId === 'string' && queryRoomId && !userRoomId) return queryRoomId;
  if (!userRoomId) {
    throw new AppError(403, 'No room is assigned to this event handler', 'NO_ROOM_ASSIGNED');
  }
  return userRoomId;
}

handlerRouter.get(
  '/room',
  asyncHandler(async (req, res) => {
    const roomId =
      req.user!.role === 'ADMIN' && typeof req.query.roomId === 'string'
        ? req.query.roomId
        : resolveRoomId(req.user!.assignedRoomId?.toString());
    const isAdmin = req.user!.role === 'ADMIN';
    const state = await getHandlerRoomState(roomId, getOnlineTeamIds(roomId), isAdmin);
    res.json(state);
  }),
);

handlerRouter.post(
  '/session/control',
  validateBody(sessionControlSchema),
  asyncHandler(async (req, res) => {
    const roomId =
      req.user!.role === 'ADMIN' && typeof req.query.roomId === 'string'
        ? req.query.roomId
        : resolveRoomId(req.user!.assignedRoomId?.toString());

    const result = await controlRoomSession(roomId, req.body.action, req.body.stage, {
      id: req.user!._id.toString(),
      username: req.user!.username,
      role: req.user!.role === 'ADMIN' ? 'ADMIN' : 'HANDLER',
    });

    if (req.body.action === 'SET_STAGE') {
      await emitStageChange(roomId, result.session.currentStage);
    } else {
      await emitRoomStatus(roomId, result.session.status, result.session.currentStage, {
        resumedActiveAttempts: result.resumedActiveAttempts?.map((a) => ({
          attemptId: a.attemptId,
          teamId: a.teamId,
          deadlineAt: a.deadlineAt.toISOString(),
        })),
      });
    }

    res.json({
      status: result.session.status,
      currentStage: result.session.currentStage,
    });
  }),
);

handlerRouter.post(
  '/turn/select-team',
  validateBody(selectTurnTeamSchema),
  asyncHandler(async (req, res) => {
    const roomId =
      req.user!.role === 'ADMIN' && typeof req.query.roomId === 'string'
        ? req.query.roomId
        : resolveRoomId(req.user!.assignedRoomId?.toString());

    const seq = (roomTurnSeq.get(roomId) ?? 0) + 1;
    roomTurnSeq.set(roomId, seq);

    const prevTask = roomTurnQueue.get(roomId) ?? Promise.resolve();
    const runTask = prevTask
      .catch(() => {})
      .then(() =>
        selectTurnTeam({
          roomId,
          teamId: req.body.teamId,
          actorId: req.user!._id.toString(),
          actorUsername: req.user!.username,
          actorRole: req.user!.role === 'ADMIN' ? 'ADMIN' : 'HANDLER',
        }),
      );
    roomTurnQueue.set(roomId, runTask);

    const result = await runTask;

    // Only broadcast if this is still the latest click for this room (prevents A->B->A flicker!)
    if (roomTurnSeq.get(roomId) === seq) {
      const io = getIO();
      if (io) {
        io.to(socketRoomName.room(result.roomId)).emit(SOCKET_EVENTS.ROOM_TURN, {
          activeTurn: result.activeTurn,
          serverTime: result.serverTime,
        });
        void emitHandlerSnapshot(result.roomId).catch(() => {});
      }
    }

    res.json(result);
  }),
);

handlerRouter.post(
  '/attempts/:attemptId/evaluate',
  validateBody(manualEvaluateSchema),
  asyncHandler(async (req, res) => {
    const roomId =
      req.user!.role === 'ADMIN' && typeof req.query.roomId === 'string'
        ? req.query.roomId
        : resolveRoomId(req.user!.assignedRoomId?.toString());

    const result = await manualEvaluateAttempt({
      attemptId: String(req.params.attemptId),
      roomId,
      isCorrect: req.body.isCorrect,
      note: req.body.note,
      evaluatorId: req.user!._id.toString(),
      evaluatorUsername: req.user!.username,
      evaluatorRole: req.user!.role === 'ADMIN' ? 'ADMIN' : 'HANDLER',
    });

    const io = getIO();
    if (io) {
      io.to(socketRoomName.team(result.roomId, result.teamId)).emit(SOCKET_EVENTS.ANSWER_EVALUATED, {
        attempt: result.attempt,
        outcome: result.attempt.status,
        walletBalance: result.walletBalance,
        serverTime: new Date().toISOString(),
      });
      io.to(socketRoomName.team(result.roomId, result.teamId)).emit(SOCKET_EVENTS.WALLET_UPDATED, {
        balance: result.walletBalance,
      });
      io.to(socketRoomName.handler(result.roomId)).emit(SOCKET_EVENTS.ANSWER_EVALUATED, {
        teamId: result.teamId,
        attemptId: result.attempt.id,
        outcome: req.body.isCorrect ? 'ANSWERED_CORRECT' : 'ANSWERED_WRONG',
        netChange: req.body.isCorrect ? result.attempt.potentialProfit : -result.attempt.purchaseAmount,
        serverTime: new Date().toISOString(),
      });
      emitAnswerRevealed(result.roomId, result.reveal);
      await emitHandlerSnapshot(result.roomId);
      await emitLeaderboardUpdate(result.roomId);
    }

    const { reveal: _reveal, ...responsePayload } = result;
    res.json(responsePayload);
  }),
);

handlerRouter.get(
  '/leaderboard',
  asyncHandler(async (_req, res) => {
    // Global Top 10 teams across ALL rooms (no answer keys exposed)
    const leaderboard = await getLeaderboard({ limit: 10 });
    res.json({ leaderboard });
  }),
);

handlerRouter.get(
  '/activity',
  asyncHandler(async (req, res) => {
    const roomId =
      req.user!.role === 'ADMIN' && typeof req.query.roomId === 'string'
        ? req.query.roomId
        : resolveRoomId(req.user!.assignedRoomId?.toString());
    const logs = await AuditLogModel.find({ roomId }).sort({ createdAt: -1 }).limit(60).lean();
    res.json({
      logs: logs.map((l) => ({
        id: l._id.toString(),
        actorUsername: l.actorUsername,
        actorRole: l.actorRole,
        action: l.action,
        metadata: l.metadata,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  }),
);
