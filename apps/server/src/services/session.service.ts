import {
  DEFAULT_GAME_RULES,
  STAGES,
  shuffleArray,
  type Role,
  type Stage,
} from '@cdc/shared';
import { runInTransaction } from '../config/db.js';
import { AppError } from '../middleware/error.js';
import {
  GameSessionModel,
  QuestionModel,
  QuestionPurchaseModel,
  RoomModel,
  RoomQuestionModel,
  TeamModel,
  type IGameSession,
  type IRoom,
} from '../models/index.js';
import { logAudit } from './audit.service.js';
import { ensureWallet } from './wallet.service.js';

/**
 * Appends newly published active questions to all active (non-completed) room sessions
 * WITHOUT reshuffling existing questions (`order = maxOrder + 1`).
 */
export async function syncPublishedQuestionsToSessions(
  questions: Array<{
    _id: { toString(): string };
    stage: Stage;
    isActive?: boolean;
    isPublished?: boolean;
  }>,
): Promise<string[]> {
  const activeNew = questions.filter((q) => q.isActive !== false && q.isPublished !== false);
  if (activeNew.length === 0) return [];

  const sessions = await GameSessionModel.find({ status: { $ne: 'COMPLETED' } })
    .select('_id roomId')
    .lean();
  if (sessions.length === 0) return [];

  const touchedRoomIds = new Set<string>();
  const targetQuestionIds = activeNew.map((q) => q._id.toString());

  for (const sess of sessions) {
    const existing = await RoomQuestionModel.find({
      sessionId: sess._id,
      questionId: { $in: targetQuestionIds },
    })
      .select('questionId')
      .lean();
    const existingSet = new Set(existing.map((e) => e.questionId.toString()));
    const missing = activeNew.filter((q) => !existingSet.has(q._id.toString()));
    if (missing.length === 0) continue;

    // Group missing questions by stage so each gets sequential orders after current max
    const byStage = new Map<Stage, typeof missing>();
    for (const q of missing) {
      const arr = byStage.get(q.stage) ?? [];
      arr.push(q);
      byStage.set(q.stage, arr);
    }

    const ops: Array<Parameters<typeof RoomQuestionModel.bulkWrite>[0][number]> = [];
    for (const [stage, list] of byStage.entries()) {
      const last = await RoomQuestionModel.findOne({ sessionId: sess._id, stage })
        .sort({ order: -1 })
        .select('order')
        .lean();
      let nextOrder = (last?.order ?? 0) + 1;
      for (const q of list) {
        ops.push({
          updateOne: {
            filter: { sessionId: sess._id, questionId: q._id },
            update: {
              $setOnInsert: {
                sessionId: sess._id,
                roomId: sess.roomId,
                questionId: q._id,
                stage,
                order: nextOrder++,
              },
            },
            upsert: true,
          },
        });
      }
    }

    if (ops.length > 0) {
      await RoomQuestionModel.bulkWrite(ops, { ordered: false });
      touchedRoomIds.add(sess.roomId.toString());
    }
  }

  return Array.from(touchedRoomIds);
}

export async function prepareRoomSession(
  roomId: string,
  actor: { id?: string; username: string; role: Role },
): Promise<{ room: IRoom; session: IGameSession; questionCount: number }> {
  const result = await runInTransaction(async (mongoSession) => {
    const room = await RoomModel.findById(roomId).session(mongoSession);
    if (!room) throw new AppError(404, 'Room not found', 'ROOM_NOT_FOUND');

    // Reuse existing non-completed session if already prepared and never started
    if (room.activeGameSessionId) {
      const existing = await GameSessionModel.findById(room.activeGameSessionId).session(
        mongoSession,
      );
      if (existing && existing.status !== 'COMPLETED') {
        const count = await RoomQuestionModel.countDocuments({ sessionId: existing._id }).session(
          mongoSession,
        );
        // Ensure any newly added teams also have a wallet
        const teams = await TeamModel.find({ roomId: room._id, isActive: true }).session(
          mongoSession,
        );
        for (const team of teams) {
          await ensureWallet(
            {
              teamId: team._id,
              roomId: room._id,
              sessionId: existing._id,
              initialBalance: team.initialBalanceOverride ?? room.defaultWalletBalance,
            },
            mongoSession,
          );
        }
        return { room, session: existing, questionCount: count };
      }
    }

    const activeQuestions = await QuestionModel.find({
      isActive: true,
      isPublished: { $ne: false },
    })
      .select('_id stage')
      .session(mongoSession)
      .lean();

    if (activeQuestions.length === 0) {
      throw new AppError(400, 'No active questions in the bank to prepare session', 'EMPTY_BANK');
    }

    const [gameSession] = await GameSessionModel.create(
      [
        {
          roomId: room._id,
          status: 'READY',
          currentStage: 'EASY',
          questionOrderVersion: 1,
        },
      ],
      { session: mongoSession ?? undefined },
    );

    // Generate & persist independently shuffled order per stage for this room
    const roomQuestionDocs: Array<{
      sessionId: typeof gameSession._id;
      roomId: typeof room._id;
      questionId: (typeof activeQuestions)[number]['_id'];
      stage: Stage;
      order: number;
    }> = [];

    for (const stage of STAGES) {
      const stageQuestions = activeQuestions.filter((q) => q.stage === stage);
      const shuffled = shuffleArray(stageQuestions).slice(0, DEFAULT_GAME_RULES.questionsPerStage);
      shuffled.forEach((q, idx) => {
        roomQuestionDocs.push({
          sessionId: gameSession._id,
          roomId: room._id,
          questionId: q._id,
          stage,
          order: idx + 1,
        });
      });
    }

    if (roomQuestionDocs.length > 0) {
      await RoomQuestionModel.insertMany(roomQuestionDocs, {
        session: mongoSession ?? undefined,
      });
    }

    // Initialize wallets for every active team in this room
    const teams = await TeamModel.find({ roomId: room._id, isActive: true }).session(mongoSession);
    for (const team of teams) {
      await ensureWallet(
        {
          teamId: team._id,
          roomId: room._id,
          sessionId: gameSession._id,
          initialBalance: team.initialBalanceOverride ?? room.defaultWalletBalance,
        },
        mongoSession,
      );
    }

    room.activeGameSessionId = gameSession._id;
    room.status = 'READY';
    await room.save({ session: mongoSession ?? undefined });

    return { room, session: gameSession, questionCount: roomQuestionDocs.length };
  });

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    actorRole: actor.role,
    roomId: result.room._id,
    action: 'SESSION_PREPARED',
    targetType: 'GameSession',
    targetId: result.session._id.toString(),
    metadata: { questionCount: result.questionCount },
  });

  return result;
}

export async function controlRoomSession(
  roomId: string,
  action: 'START' | 'PAUSE' | 'RESUME' | 'END' | 'SET_STAGE',
  stage: Stage | undefined,
  actor: { id?: string; username: string; role: Role },
): Promise<{
  room: IRoom;
  session: IGameSession;
  resumedActiveAttempts?: Array<{ attemptId: string; teamId: string; deadlineAt: Date }>;
}> {
  const room = await RoomModel.findById(roomId);
  if (!room) throw new AppError(404, 'Room not found', 'ROOM_NOT_FOUND');

  if (!room.activeGameSessionId) {
    if (action === 'START') {
      await prepareRoomSession(roomId, actor);
      const refreshedRoom = await RoomModel.findById(roomId);
      if (!refreshedRoom?.activeGameSessionId) {
        throw new AppError(500, 'Failed to prepare room session');
      }
      room.activeGameSessionId = refreshedRoom.activeGameSessionId;
    } else {
      throw new AppError(400, 'Room does not have a prepared game session', 'NO_SESSION');
    }
  }

  const gameSession = await GameSessionModel.findById(room.activeGameSessionId);
  if (!gameSession) throw new AppError(404, 'Game session not found', 'NO_SESSION');

  const now = new Date();
  let resumedActiveAttempts: Array<{ attemptId: string; teamId: string; deadlineAt: Date }> = [];

  switch (action) {
    case 'START': {
      gameSession.status = 'RUNNING';
      gameSession.startedAt = gameSession.startedAt ?? now;
      gameSession.stageStartedAt = gameSession.stageStartedAt ?? now;
      gameSession.pausedAt = null;
      gameSession.completedAt = null;
      room.status = 'RUNNING';
      break;
    }
    case 'PAUSE': {
      if (actor.role === 'HANDLER' && !room.allowHandlerPause) {
        throw new AppError(403, 'Admin has disabled pause permission for handlers', 'PAUSE_FORBIDDEN');
      }
      if (gameSession.status !== 'RUNNING') {
        throw new AppError(400, 'Can only pause a running session', 'INVALID_STATE');
      }
      gameSession.status = 'PAUSED';
      gameSession.pausedAt = now;
      room.status = 'PAUSED';
      break;
    }
    case 'RESUME': {
      if (actor.role === 'HANDLER' && !room.allowHandlerPause) {
        throw new AppError(403, 'Admin has disabled resume permission for handlers', 'PAUSE_FORBIDDEN');
      }
      if (gameSession.status !== 'PAUSED') {
        throw new AppError(400, 'Session is not paused', 'INVALID_STATE');
      }
      const pausedMs = gameSession.pausedAt ? Math.max(0, now.getTime() - gameSession.pausedAt.getTime()) : 0;
      gameSession.totalPausedMs += pausedMs;
      gameSession.pausedAt = null;
      gameSession.status = 'RUNNING';
      room.status = 'RUNNING';

      // Shift active attempt deadlines forward by pausedMs so teams lose zero time
      if (pausedMs > 0) {
        const activeAttempts = await QuestionPurchaseModel.find({
          sessionId: gameSession._id,
          status: 'ACTIVE',
        });
        for (const att of activeAttempts) {
          att.deadlineAt = new Date(att.deadlineAt.getTime() + pausedMs);
          await att.save();
          resumedActiveAttempts.push({
            attemptId: att._id.toString(),
            teamId: att.teamId.toString(),
            deadlineAt: att.deadlineAt,
          });
        }
      }
      break;
    }
    case 'END': {
      gameSession.status = 'COMPLETED';
      gameSession.completedAt = now;
      gameSession.pausedAt = null;
      room.status = 'COMPLETED';
      break;
    }
    case 'SET_STAGE': {
      if (!stage) {
        throw new AppError(400, 'Stage is required for SET_STAGE action', 'STAGE_REQUIRED');
      }
      gameSession.currentStage = stage;
      gameSession.stageStartedAt = now;
      break;
    }
  }

  await gameSession.save();
  await room.save();

  await logAudit({
    actorId: actor.id,
    actorUsername: actor.username,
    actorRole: actor.role,
    roomId: room._id,
    action: `SESSION_${action}`,
    targetType: 'GameSession',
    targetId: gameSession._id.toString(),
    metadata: stage ? { stage } : {},
  });

  return { room, session: gameSession, resumedActiveAttempts };
}
