import crypto from 'node:crypto';
import express, { Router } from 'express';
import bcrypt from 'bcryptjs';
import type { Types } from 'mongoose';
import {
  STAGE_CONFIG,
  STAGES,
  type Stage,
  adjustWalletSchema,
  bulkDeleteQuestionsSchema,
  bulkPublishQuestionsSchema,
  bulkQuestionsSchema,
  createHandlerSchema,
  createQuestionSchema,
  createRoomSchema,
  createTeamSchema,
  sessionControlSchema,
  socketRoomName,
  SOCKET_EVENTS,
  updateHandlerSchema,
  updateQuestionSchema,
  updateRoomSchema,
  updateTeamSchema,
} from '@cdc/shared';
import { inferAudioExtension, MIME_BY_EXT, saveAudioToGridFS } from '../config/uploads.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/error.js';
import { validateBody } from '../middleware/validate.js';
import {
  AnswerModel,
  AuditLogModel,
  GameSessionModel,
  LifelineUsageModel,
  QuestionModel,
  QuestionPurchaseModel,
  RoomModel,
  RoomQuestionModel,
  TeamModel,
  TransactionModel,
  UserModel,
  WalletModel,
} from '../models/index.js';
import { logAudit } from '../services/audit.service.js';
import { getLeaderboard } from '../services/leaderboard.service.js';
import {
  controlRoomSession,
  prepareRoomSession,
  syncPublishedQuestionsToSessions,
} from '../services/session.service.js';
import { applyWalletMutation, ensureWallet } from '../services/wallet.service.js';
import {
  emitHandlerSnapshot,
  emitLeaderboardUpdate,
  emitRoomStatus,
  emitStageChange,
  getIO,
  getOnlineTeamIds,
} from '../sockets/index.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('ADMIN'));

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return `"${s.replace(/"/g, '""')}"`;
}

adminRouter.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [rooms, teams, handlers, questions, sessions] = await Promise.all([
      RoomModel.find().lean(),
      TeamModel.countDocuments({ isActive: true }),
      UserModel.countDocuments({ role: 'HANDLER', isActive: true }),
      QuestionModel.find({ isActive: true }).select('stage').lean(),
      GameSessionModel.find().lean(),
    ]);

    const questionsByStage = Object.fromEntries(
      STAGES.map((stage) => [stage, questions.filter((q) => q.stage === stage).length]),
    );

    const onlineTotal = rooms.reduce((acc, r) => acc + getOnlineTeamIds(r._id.toString()).size, 0);

    res.json({
      stats: {
        totalRooms: rooms.length,
        runningRooms: rooms.filter((r) => r.status === 'RUNNING').length,
        totalTeams: teams,
        onlineTeams: onlineTotal,
        totalHandlers: handlers,
        totalQuestions: questions.length,
        activeSessions: sessions.filter((s) => s.status === 'RUNNING' || s.status === 'PAUSED').length,
      },
      questionsByStage,
    });
  }),
);

// Rooms
adminRouter.get(
  '/rooms',
  asyncHandler(async (_req, res) => {
    const rooms = await RoomModel.find().sort({ code: 1 }).lean();
    const handlers = await UserModel.find({ role: 'HANDLER' }).select('username displayName').lean();
    const handlerMap = new Map(handlers.map((h) => [h._id.toString(), h]));
    const sessions = await GameSessionModel.find().lean();
    const sessionMap = new Map(sessions.map((s) => [s._id.toString(), s]));
    const teams = await TeamModel.find({ isActive: true }).select('roomId').lean();

    res.json({
      rooms: rooms.map((r) => {
        const s = r.activeGameSessionId ? sessionMap.get(r.activeGameSessionId.toString()) : null;
        const h = r.assignedHandlerId ? handlerMap.get(r.assignedHandlerId.toString()) : null;
        return {
          id: r._id.toString(),
          name: r.name,
          code: r.code,
          status: r.status,
          assignedHandlerId: r.assignedHandlerId?.toString() ?? null,
          assignedHandlerUsername: h?.username ?? null,
          defaultWalletBalance: r.defaultWalletBalance,
          allowHandlerPause: r.allowHandlerPause,
          teamCount: teams.filter((t) => t.roomId.toString() === r._id.toString()).length,
          onlineCount: getOnlineTeamIds(r._id.toString()).size,
          activeSessionId: r.activeGameSessionId?.toString() ?? null,
          currentStage: s?.currentStage ?? null,
          createdAt: r.createdAt.toISOString(),
        };
      }),
    });
  }),
);

adminRouter.post(
  '/rooms',
  validateBody(createRoomSchema),
  asyncHandler(async (req, res) => {
    const handlerId = req.body.assignedHandlerId || null;
    if (handlerId) {
      const handler = await UserModel.findOne({ _id: handlerId, role: 'HANDLER' });
      if (!handler) throw new AppError(404, 'Handler not found');
      if (handler.assignedRoomId) {
        const oldRoom = await RoomModel.findById(handler.assignedRoomId).select('code name').lean();
        throw new AppError(
          409,
          `Handler "${handler.username}" is already assigned to ${oldRoom?.code ?? 'another room'}. Unassign them first.`,
          'HANDLER_ALREADY_ASSIGNED',
        );
      }
    }
    const room = await RoomModel.create({ ...req.body, assignedHandlerId: handlerId });
    if (handlerId) {
      await UserModel.findByIdAndUpdate(handlerId, { assignedRoomId: room._id });
    }
    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      roomId: room._id,
      action: 'ROOM_CREATED',
      targetType: 'Room',
      targetId: room._id.toString(),
    });
    res.status(201).json({ room: { id: room._id.toString(), ...room.toObject() } });
  }),
);

adminRouter.patch(
  '/rooms/:roomId',
  validateBody(updateRoomSchema),
  asyncHandler(async (req, res) => {
    const existingRoom = await RoomModel.findById(req.params.roomId);
    if (!existingRoom) throw new AppError(404, 'Room not found');

    const update: Record<string, unknown> = { ...req.body };
    if (req.body.assignedHandlerId !== undefined) {
      const nextHandlerId = req.body.assignedHandlerId || null;
      update.assignedHandlerId = nextHandlerId;

      if (nextHandlerId) {
        const handler = await UserModel.findOne({ _id: nextHandlerId, role: 'HANDLER' });
        if (!handler) throw new AppError(404, 'Handler not found');
        if (handler.assignedRoomId && handler.assignedRoomId.toString() !== existingRoom._id.toString()) {
          const oldRoom = await RoomModel.findById(handler.assignedRoomId).select('code').lean();
          throw new AppError(
            409,
            `Handler "${handler.username}" is already assigned to ${oldRoom?.code ?? 'another room'}. Unassign them first.`,
            'HANDLER_ALREADY_ASSIGNED',
          );
        }
      }

      // Clear any previous handler(s) pointing to this room first (keeps 1-handler-per-room invariant)
      await UserModel.updateMany(
        { assignedRoomId: existingRoom._id, role: 'HANDLER' },
        { assignedRoomId: null },
      );
      if (nextHandlerId) {
        await UserModel.findByIdAndUpdate(nextHandlerId, { assignedRoomId: existingRoom._id });
      }
    }

    const room = await RoomModel.findByIdAndUpdate(existingRoom._id, update, { new: true });
    res.json({ room: { id: room!._id.toString(), ...room!.toObject() } });
  }),
);

adminRouter.delete(
  '/rooms/:roomId',
  asyncHandler(async (req, res) => {
    const roomId = String(req.params.roomId);
    const room = await RoomModel.findById(roomId);
    if (!room) throw new AppError(404, 'Room not found');

    const teams = await TeamModel.find({ roomId: room._id }).select('_id userId').lean();
    const teamUserIds = teams.map((t) => t.userId);
    const teamIds = teams.map((t) => t._id);

    // Notify live sockets in the room before deleting
    const io = getIO();
    if (io) {
      io.to(socketRoomName.room(room._id.toString())).emit(SOCKET_EVENTS.SESSION_SUPERSEDED, {
        message: `Room ${room.name} (${room.code}) has been removed by the admin.`,
      });
    }

    // Remove teams, team logins, sessions, room question shuffles, and live wallets.
    // Keep append-only transactions/answers/audit logs intact per architecture rules.
    if (teamUserIds.length > 0) {
      await UserModel.deleteMany({ _id: { $in: teamUserIds }, role: 'TEAM' });
    }
    if (teamIds.length > 0) {
      await TeamModel.deleteMany({ _id: { $in: teamIds } });
    }
    await UserModel.updateMany(
      { assignedRoomId: room._id, role: 'HANDLER' },
      { assignedRoomId: null },
    );

    const sessions = await GameSessionModel.find({ roomId: room._id }).select('_id').lean();
    const sessionIds = sessions.map((s) => s._id);
    if (sessionIds.length > 0) {
      await RoomQuestionModel.deleteMany({ sessionId: { $in: sessionIds } });
      await WalletModel.deleteMany({ sessionId: { $in: sessionIds } });
      await GameSessionModel.deleteMany({ _id: { $in: sessionIds } });
    }

    await RoomModel.deleteOne({ _id: room._id });

    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      action: 'ROOM_DELETED',
      targetType: 'Room',
      targetId: roomId,
      metadata: { name: room.name, code: room.code, deletedTeamsCount: teams.length },
    });

    if (io) {
      await emitLeaderboardUpdate(roomId);
    }

    res.json({ ok: true, deletedTeamsCount: teams.length });
  }),
);

// Handlers
adminRouter.get(
  '/handlers',
  asyncHandler(async (_req, res) => {
    const handlers = await UserModel.find({ role: 'HANDLER' }).sort({ username: 1 }).lean();
    const rooms = await RoomModel.find().select('name code').lean();
    const roomMap = new Map(rooms.map((r) => [r._id.toString(), r]));
    res.json({
      handlers: handlers.map((h) => ({
        id: h._id.toString(),
        username: h.username,
        displayName: h.displayName ?? h.username,
        isActive: h.isActive,
        assignedRoomId: h.assignedRoomId?.toString() ?? null,
        roomCode: h.assignedRoomId ? roomMap.get(h.assignedRoomId.toString())?.code ?? null : null,
        roomName: h.assignedRoomId ? roomMap.get(h.assignedRoomId.toString())?.name ?? null : null,
        createdAt: h.createdAt.toISOString(),
      })),
    });
  }),
);

adminRouter.post(
  '/handlers',
  validateBody(createHandlerSchema),
  asyncHandler(async (req, res) => {
    const normalizedUsername = req.body.username.trim().toLowerCase();
    const existingUser = await UserModel.findOne({ username: normalizedUsername }).select('_id').lean();
    if (existingUser) {
      throw new AppError(409, `Login ID "${normalizedUsername}" is already in use.`, 'USERNAME_TAKEN');
    }

    const assignedRoomId = req.body.assignedRoomId?.trim() || null;
    let roomDoc: { _id: Types.ObjectId; code: string; name: string } | null = null;
    if (assignedRoomId) {
      roomDoc = await RoomModel.findById(assignedRoomId).select('_id code name').lean();
      if (!roomDoc) throw new AppError(404, 'Selected room not found');

      const occupied = await UserModel.findOne({
        role: 'HANDLER',
        assignedRoomId: roomDoc._id,
      })
        .select('username')
        .lean();
      if (occupied) {
        throw new AppError(
          409,
          `Room ${roomDoc.code} already has handler "${occupied.username}". Only 1 handler is allowed per room.`,
          'ROOM_HANDLER_OCCUPIED',
        );
      }
    }

    const passwordHash = await bcrypt.hash(req.body.password, 10);
    const handler = await UserModel.create({
      username: normalizedUsername,
      displayName: req.body.displayName?.trim() || normalizedUsername,
      passwordHash,
      role: 'HANDLER',
      assignedRoomId: roomDoc ? roomDoc._id : null,
      isActive: true,
    });

    if (roomDoc) {
      await RoomModel.findByIdAndUpdate(roomDoc._id, {
        assignedHandlerId: handler._id,
      });
    }

    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      roomId: roomDoc?._id ?? null,
      action: 'HANDLER_CREATED',
      targetType: 'User',
      targetId: handler._id.toString(),
      metadata: { username: handler.username, roomCode: roomDoc?.code ?? null },
    });

    res.status(201).json({
      handler: {
        id: handler._id.toString(),
        username: handler.username,
        displayName: handler.displayName ?? handler.username,
        isActive: handler.isActive,
        assignedRoomId: roomDoc ? roomDoc._id.toString() : null,
        roomCode: roomDoc?.code ?? null,
        roomName: roomDoc?.name ?? null,
      },
    });
  }),
);

adminRouter.patch(
  '/handlers/:userId',
  validateBody(updateHandlerSchema),
  asyncHandler(async (req, res) => {
    const existing = await UserModel.findOne({ _id: req.params.userId, role: 'HANDLER' });
    if (!existing) throw new AppError(404, 'Handler not found');

    const update: Record<string, unknown> = {};
    if (req.body.displayName !== undefined) {
      update.displayName = req.body.displayName.trim();
    }
    if (req.body.isActive !== undefined) {
      update.isActive = req.body.isActive;
    }
    if (req.body.password) {
      update.passwordHash = await bcrypt.hash(req.body.password, 10);
    }

    let nextRoom: { _id: Types.ObjectId; code: string; name: string } | null = null;
    if (req.body.assignedRoomId !== undefined) {
      const nextRoomId = req.body.assignedRoomId?.trim() || null;
      if (nextRoomId) {
        nextRoom = await RoomModel.findById(nextRoomId).select('_id code name').lean();
        if (!nextRoom) throw new AppError(404, 'Selected room not found');

        const occupied = await UserModel.findOne({
          _id: { $ne: existing._id },
          role: 'HANDLER',
          assignedRoomId: nextRoom._id,
        })
          .select('username')
          .lean();
        if (occupied) {
          throw new AppError(
            409,
            `Room ${nextRoom.code} already has handler "${occupied.username}". Only 1 handler is allowed per room.`,
            'ROOM_HANDLER_OCCUPIED',
          );
        }
        update.assignedRoomId = nextRoom._id;
      } else {
        update.assignedRoomId = null;
      }
    }

    const prevRoomId = existing.assignedRoomId?.toString() ?? null;
    const handler = await UserModel.findOneAndUpdate(
      { _id: existing._id, role: 'HANDLER' },
      update,
      { new: true },
    );
    if (!handler) throw new AppError(404, 'Handler not found');

    if (req.body.assignedRoomId !== undefined) {
      await RoomModel.updateMany({ assignedHandlerId: handler._id }, { assignedHandlerId: null });
      if (nextRoom) {
        await RoomModel.findByIdAndUpdate(nextRoom._id, {
          assignedHandlerId: handler._id,
        });
      }
      // Notify previous room's handler socket if reassigned/unassigned
      const io = getIO();
      if (io && prevRoomId && prevRoomId !== nextRoom?._id.toString()) {
        io.to(socketRoomName.handler(prevRoomId)).emit(SOCKET_EVENTS.SESSION_SUPERSEDED, {
          message: 'Your room assignment was updated by the Super Admin. Please sign in again.',
        });
      }
    }

    const currentRoom = handler.assignedRoomId
      ? await RoomModel.findById(handler.assignedRoomId).select('code name').lean()
      : null;

    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      roomId: handler.assignedRoomId ?? null,
      action: req.body.password ? 'HANDLER_PASSWORD_RESET' : 'HANDLER_UPDATED',
      targetType: 'User',
      targetId: handler._id.toString(),
      metadata: {
        username: handler.username,
        assignedRoomCode: currentRoom?.code ?? null,
        passwordUpdated: Boolean(req.body.password),
      },
    });

    res.json({
      handler: {
        id: handler._id.toString(),
        username: handler.username,
        displayName: handler.displayName ?? handler.username,
        isActive: handler.isActive,
        assignedRoomId: handler.assignedRoomId?.toString() ?? null,
        roomCode: currentRoom?.code ?? null,
        roomName: currentRoom?.name ?? null,
      },
    });
  }),
);

adminRouter.delete(
  '/handlers/:userId',
  asyncHandler(async (req, res) => {
    const handler = await UserModel.findOne({ _id: req.params.userId, role: 'HANDLER' });
    if (!handler) throw new AppError(404, 'Handler not found');

    const prevRoomId = handler.assignedRoomId?.toString() ?? null;
    if (prevRoomId) {
      const io = getIO();
      if (io) {
        io.to(socketRoomName.handler(prevRoomId)).emit(SOCKET_EVENTS.SESSION_SUPERSEDED, {
          message: 'Your Event Handler account was removed by the Super Admin.',
        });
      }
    }

    await RoomModel.updateMany({ assignedHandlerId: handler._id }, { assignedHandlerId: null });
    await UserModel.deleteOne({ _id: handler._id });

    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      roomId: handler.assignedRoomId ?? null,
      action: 'HANDLER_DELETED',
      targetType: 'User',
      targetId: handler._id.toString(),
      metadata: { username: handler.username, previousRoomId: prevRoomId },
    });

    res.json({ ok: true });
  }),
);

// Teams
adminRouter.get(
  '/teams',
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.roomId === 'string' && req.query.roomId) {
      filter.roomId = req.query.roomId;
    }
    const teams = await TeamModel.find(filter).sort({ name: 1 }).lean();
    const users = await UserModel.find({ _id: { $in: teams.map((t) => t.userId) } })
      .select('username isActive')
      .lean();
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));
    const rooms = await RoomModel.find().select('name code defaultWalletBalance activeGameSessionId').lean();
    const roomMap = new Map(rooms.map((r) => [r._id.toString(), r]));
    const wallets = await WalletModel.find({ teamId: { $in: teams.map((t) => t._id) } })
      .sort({ updatedAt: -1 })
      .lean();
    const walletByTeam = new Map<string, number>();
    for (const w of wallets) {
      if (!walletByTeam.has(w.teamId.toString())) {
        walletByTeam.set(w.teamId.toString(), w.balance);
      }
    }

    res.json({
      teams: teams.map((t) => {
        const room = roomMap.get(t.roomId.toString());
        const user = userMap.get(t.userId.toString());
        return {
          id: t._id.toString(),
          name: t.name,
          username: user?.username ?? '',
          members: t.members,
          roomId: t.roomId.toString(),
          roomCode: room?.code ?? '',
          roomName: room?.name ?? '',
          logoUrl: t.logoUrl ?? '',
          backgroundImageUrl: t.backgroundImageUrl ?? '',
          balance: walletByTeam.get(t._id.toString()) ?? t.initialBalanceOverride ?? room?.defaultWalletBalance ?? 0,
          isActive: t.isActive,
          isOnline: getOnlineTeamIds(t.roomId.toString()).has(t._id.toString()),
        };
      }),
    });
  }),
);

adminRouter.post(
  '/teams',
  validateBody(createTeamSchema),
  asyncHandler(async (req, res) => {
    const room = await RoomModel.findById(req.body.roomId);
    if (!room) throw new AppError(404, 'Room not found');

    const passwordHash = await bcrypt.hash(req.body.password, 10);
    const user = await UserModel.create({
      username: req.body.username.toLowerCase(),
      displayName: req.body.name,
      passwordHash,
      role: 'TEAM',
      assignedRoomId: room._id,
      isActive: true,
    });

    const team = await TeamModel.create({
      name: req.body.name,
      members: req.body.members ?? [],
      logoUrl: req.body.logoUrl || undefined,
      backgroundImageUrl: req.body.backgroundImageUrl || undefined,
      roomId: room._id,
      userId: user._id,
      initialBalanceOverride: req.body.initialBalance ?? null,
    });

    user.teamId = team._id;
    await user.save();

    if (room.activeGameSessionId) {
      await ensureWallet({
        teamId: team._id,
        roomId: room._id,
        sessionId: room.activeGameSessionId,
        initialBalance: req.body.initialBalance ?? room.defaultWalletBalance,
      });
    }

    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      roomId: room._id,
      action: 'TEAM_CREATED',
      targetType: 'Team',
      targetId: team._id.toString(),
    });

    res.status(201).json({
      team: {
        id: team._id.toString(),
        name: team.name,
        username: user.username,
        roomId: room._id.toString(),
      },
    });
  }),
);

adminRouter.patch(
  '/teams/:teamId',
  validateBody(updateTeamSchema),
  asyncHandler(async (req, res) => {
    const team = await TeamModel.findByIdAndUpdate(req.params.teamId, req.body, { new: true });
    if (!team) throw new AppError(404, 'Team not found');
    res.json({ team: { id: team._id.toString(), name: team.name, isActive: team.isActive } });
  }),
);

adminRouter.delete(
  '/teams/:teamId',
  asyncHandler(async (req, res) => {
    const teamId = String(req.params.teamId);
    const team = await TeamModel.findById(teamId);
    if (!team) throw new AppError(404, 'Team not found');

    const roomId = team.roomId.toString();

    const io = getIO();
    if (io) {
      io.to(socketRoomName.team(roomId, team._id.toString())).emit(
        SOCKET_EVENTS.SESSION_SUPERSEDED,
        { message: `Team ${team.name} has been removed by the admin.` },
      );
    }

    // Clear selectedTeamId if this team currently held the handler's turn
    await GameSessionModel.updateMany(
      { selectedTeamId: team._id },
      { $set: { selectedTeamId: null }, $inc: { turnVersion: 1 } },
    );

    // Delete live wallet, team login, and team doc; preserve append-only transactions ledger
    await WalletModel.deleteMany({ teamId: team._id });
    await UserModel.deleteOne({ _id: team.userId, role: 'TEAM' });
    await TeamModel.deleteOne({ _id: team._id });

    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      roomId: team.roomId,
      action: 'TEAM_DELETED',
      targetType: 'Team',
      targetId: teamId,
      metadata: { name: team.name },
    });

    if (io) {
      await emitHandlerSnapshot(roomId);
      await emitLeaderboardUpdate(roomId);
    }

    res.json({ ok: true });
  }),
);

// Wallet Adjustment (Compensating ledger entry)
adminRouter.post(
  '/wallets/adjust',
  validateBody(adjustWalletSchema),
  asyncHandler(async (req, res) => {
    const team = await TeamModel.findById(req.body.teamId);
    if (!team) throw new AppError(404, 'Team not found');
    const room = await RoomModel.findById(team.roomId);
    if (!room?.activeGameSessionId) {
      throw new AppError(400, 'Room has no active game session to adjust wallet');
    }

    const sessionId = req.body.sessionId || room.activeGameSessionId.toString();
    await ensureWallet({
      teamId: team._id,
      roomId: room._id,
      sessionId,
      initialBalance: team.initialBalanceOverride ?? room.defaultWalletBalance,
    });

    const { wallet, duplicate } = await applyWalletMutation({
      teamId: team._id,
      roomId: room._id,
      sessionId,
      type: 'ADMIN_ADJUSTMENT',
      delta: req.body.amount,
      idempotencyKey: req.body.idempotencyKey,
      description: `Admin: ${req.body.description}`,
      allowNegative: false,
    });

    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      roomId: room._id,
      action: 'WALLET_ADJUSTED',
      targetType: 'Team',
      targetId: team._id.toString(),
      metadata: { delta: req.body.amount, reason: req.body.description },
    });

    const io = getIO();
    if (io && !duplicate) {
      io.to(socketRoomName.team(room._id.toString(), team._id.toString())).emit(
        SOCKET_EVENTS.WALLET_UPDATED,
        { balance: wallet.balance },
      );
      await emitHandlerSnapshot(room._id.toString());
      await emitLeaderboardUpdate(room._id.toString());
    }

    res.json({ balance: wallet.balance, duplicate });
  }),
);

// Audio file upload (Super Admin only — stored permanently in MongoDB GridFS, up to 25 MB)
adminRouter.post(
  '/uploads/audio',
  express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '25mb' }),
  asyncHandler(async (req, res) => {
    const buffer = req.body;
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new AppError(400, 'Please select a valid audio file.', 'EMPTY_AUDIO');
    }
    const rawName = String(req.headers['x-file-name'] ?? 'audio.mp3');
    const headerContentType = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    const ext = inferAudioExtension(rawName, headerContentType);
    const contentType = headerContentType.startsWith('audio/')
      ? headerContentType
      : (MIME_BY_EXT[ext] ?? 'audio/mpeg');
    const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;

    const saved = await saveAudioToGridFS({
      buffer,
      filename,
      originalName: rawName,
      contentType,
    });

    res.status(201).json({
      audioUrl: `/api/uploads/audio/${saved.filename}`,
      filename: saved.filename,
      originalName: rawName,
      size: saved.size,
      storage: 'gridfs',
    });
  }),
);

// Questions
adminRouter.get(
  '/questions',
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = { isActive: true };
    if (typeof req.query.stage === 'string' && req.query.stage) {
      filter.stage = req.query.stage;
    }
    if (typeof req.query.type === 'string' && req.query.type) {
      filter.type = req.query.type;
    }
    if (req.query.published === 'true') {
      filter.isPublished = { $ne: false };
    } else if (req.query.published === 'false') {
      filter.isPublished = false;
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      filter.text = { $regex: req.query.search.trim(), $options: 'i' };
    }
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 50)));
    const skip = (page - 1) * limit;

    const [questions, total] = await Promise.all([
      QuestionModel.find(filter)
        .select('+correctAnswer +acceptedAnswers +explanation')
        .sort({ stage: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      QuestionModel.countDocuments(filter),
    ]);

    res.json({
      questions: questions.map((q) => ({
        id: q._id.toString(),
        stage: q.stage,
        type: q.type,
        mediaMode: q.mediaMode,
        text: q.text,
        imageUrl: q.imageUrl,
        audioUrl: q.audioUrl,
        options: q.options,
        correctAnswer: q.correctAnswer,
        acceptedAnswers: q.acceptedAnswers,
        explanation: q.explanation,
        purchaseAmount: q.purchaseAmount,
        durationSeconds: q.durationSeconds,
        requiresManualReview: q.requiresManualReview,
        lifelines: q.lifelines,
        isActive: q.isActive,
        isPublished: q.isPublished !== false,
      })),
      total,
      page,
      pages: Math.ceil(total / limit),
    });
  }),
);

adminRouter.post(
  '/questions',
  validateBody(createQuestionSchema),
  asyncHandler(async (req, res) => {
    const stageKey = req.body.stage as Stage;
    const isFourOption =
      req.body.type === 'MCQ' ||
      req.body.type === 'AUDIO_BASED' ||
      req.body.type === 'IMAGE_BASED';
    const mediaMode =
      req.body.type === 'FILL_IN_BLANK' ? (req.body.mediaMode ?? 'TEXT') : undefined;
    const q = await QuestionModel.create({
      ...req.body,
      mediaMode,
      imageUrl: req.body.imageUrl?.trim() || undefined,
      audioUrl: req.body.audioUrl?.trim() || undefined,
      options: isFourOption ? req.body.options.map((o: string) => o.trim()).filter(Boolean) : [],
      purchaseAmount: req.body.purchaseAmount ?? STAGE_CONFIG[stageKey].defaultPurchaseAmount,
      lifelines: req.body.lifelines ?? {
        fiftyFifty: isFourOption,
        extraTime: true,
        skip: true,
      },
    });
    if (q.isActive && q.isPublished !== false) {
      const touchedRooms = await syncPublishedQuestionsToSessions([
        { _id: q._id, stage: q.stage, isActive: q.isActive, isPublished: q.isPublished },
      ]);
      for (const rid of touchedRooms) {
        void emitHandlerSnapshot(rid).catch(() => {});
      }
    }
    res.status(201).json({ question: { id: q._id.toString(), ...q.toObject() } });
  }),
);

adminRouter.post(
  '/questions/bulk',
  validateBody(bulkQuestionsSchema),
  asyncHandler(async (req, res) => {
    const docs = req.body.questions.map((item: Record<string, unknown>) => ({
      ...item,
      imageUrl: item.imageUrl || undefined,
      lifelines: item.lifelines ?? { fiftyFifty: true, extraTime: true, skip: true },
    }));
    const inserted = await QuestionModel.insertMany(docs);
    const touchedRooms = await syncPublishedQuestionsToSessions(
      inserted.map((q) => ({
        _id: q._id,
        stage: q.stage,
        isActive: q.isActive,
        isPublished: q.isPublished,
      })),
    );
    for (const rid of touchedRooms) {
      void emitHandlerSnapshot(rid).catch(() => {});
    }
    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      action: 'QUESTIONS_BULK_IMPORTED',
      metadata: { count: inserted.length },
    });
    res.status(201).json({ insertedCount: inserted.length });
  }),
);

adminRouter.patch(
  '/questions/:id',
  validateBody(updateQuestionSchema),
  asyncHandler(async (req, res) => {
    const previous = await QuestionModel.findById(req.params.id).select('stage').lean();
    if (!previous) throw new AppError(404, 'Question not found');

    const q = await QuestionModel.findByIdAndUpdate(
      req.params.id,
      { ...req.body, $inc: { version: 1 } },
      { new: true },
    ).select('+correctAnswer +acceptedAnswers +explanation');
    if (!q) throw new AppError(404, 'Question not found');
    const stageChanged = previous.stage !== q.stage;
    const isNowPublished = q.isActive && q.isPublished !== false;
    if (isNowPublished) {
      if (stageChanged) {
        const purchasedCount = await QuestionPurchaseModel.countDocuments({ questionId: q._id });
        if (purchasedCount === 0) {
          await RoomQuestionModel.deleteMany({ questionId: q._id });
        }
      }
      const touchedRooms = await syncPublishedQuestionsToSessions([
        { _id: q._id, stage: q.stage, isActive: q.isActive, isPublished: q.isPublished },
      ]);
      for (const rid of touchedRooms) {
        void emitHandlerSnapshot(rid).catch(() => {});
      }
    } else {
      // Unpublished or deactivated: remove unpurchased RoomQuestion entries so teams cannot see/buy it
      const purchasedCount = await QuestionPurchaseModel.countDocuments({ questionId: q._id });
      if (purchasedCount === 0) {
        await RoomQuestionModel.deleteMany({ questionId: q._id });
      }
      const rooms = await RoomModel.find().select('_id').lean();
      for (const r of rooms) {
        void emitHandlerSnapshot(r._id.toString()).catch(() => {});
      }
    }
    res.json({ question: { id: q._id.toString(), ...q.toObject(), isPublished: q.isPublished !== false } });
  }),
);

adminRouter.post(
  '/questions/bulk-publish',
  validateBody(bulkPublishQuestionsSchema),
  asyncHandler(async (req, res) => {
    const { stage, questionIds, isPublished } = req.body as {
      stage?: Stage;
      questionIds?: string[];
      isPublished: boolean;
    };

    const filter: Record<string, unknown> = { isActive: true };
    if (questionIds && questionIds.length > 0) {
      filter._id = { $in: questionIds };
    } else if (stage) {
      filter.stage = stage;
    }

    const targets = await QuestionModel.find(filter).select('_id stage').lean();
    if (targets.length === 0) {
      res.json({ ok: true, updatedCount: 0 });
      return;
    }

    const targetIds = targets.map((t) => t._id);
    await QuestionModel.updateMany(
      { _id: { $in: targetIds } },
      { $set: { isPublished } },
    );

    if (isPublished) {
      const touchedRooms = await syncPublishedQuestionsToSessions(
        targets.map((t) => ({ _id: t._id, stage: t.stage, isActive: true, isPublished: true })),
      );
      for (const rid of touchedRooms) {
        void emitHandlerSnapshot(rid).catch(() => {});
      }
    } else {
      const purchasedIds = await QuestionPurchaseModel.distinct('questionId', {
        questionId: { $in: targetIds },
      });
      const purchasedSet = new Set(purchasedIds.map((id) => id.toString()));
      const unpurchasedIds = targetIds.filter((id) => !purchasedSet.has(id.toString()));
      if (unpurchasedIds.length > 0) {
        await RoomQuestionModel.deleteMany({ questionId: { $in: unpurchasedIds } });
      }
      const rooms = await RoomModel.find().select('_id').lean();
      for (const r of rooms) {
        void emitHandlerSnapshot(r._id.toString()).catch(() => {});
      }
    }

    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      action: isPublished ? 'QUESTIONS_BULK_PUBLISHED' : 'QUESTIONS_BULK_UNPUBLISHED',
      metadata: {
        stage: stage ?? null,
        count: targets.length,
      },
    });

    res.json({ ok: true, updatedCount: targets.length });
  }),
);

adminRouter.post(
  '/questions/bulk-delete',
  validateBody(bulkDeleteQuestionsSchema),
  asyncHandler(async (req, res) => {
    const { stage, questionIds } = req.body as { stage?: Stage; questionIds?: string[] };

    const filter: Record<string, unknown> = { isActive: true };
    if (questionIds && questionIds.length > 0) {
      filter._id = { $in: questionIds };
    } else if (stage) {
      filter.stage = stage;
    }

    const targets = await QuestionModel.find(filter).select('_id stage').lean();
    if (targets.length === 0) {
      res.json({ ok: true, deletedCount: 0 });
      return;
    }

    const targetIds = targets.map((t) => t._id);
    const result = await QuestionModel.updateMany(
      { _id: { $in: targetIds } },
      { $set: { isActive: false } },
    );

    // Clean up unpurchased RoomQuestion entries referencing these deleted questions
    const purchasedIds = await QuestionPurchaseModel.distinct('questionId', {
      questionId: { $in: targetIds },
    });
    const purchasedSet = new Set(purchasedIds.map((id) => id.toString()));
    const unpurchasedIds = targetIds.filter((id) => !purchasedSet.has(id.toString()));
    if (unpurchasedIds.length > 0) {
      await RoomQuestionModel.deleteMany({ questionId: { $in: unpurchasedIds } });
    }

    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      action: 'QUESTIONS_BULK_DELETED',
      metadata: {
        stage: stage ?? null,
        requestedIdsCount: questionIds?.length ?? 0,
        deletedCount: result.modifiedCount,
      },
    });

    res.json({ ok: true, deletedCount: result.modifiedCount });
  }),
);

adminRouter.delete(
  '/questions/:id',
  asyncHandler(async (req, res) => {
    const q = await QuestionModel.findByIdAndUpdate(
      String(req.params.id),
      { isActive: false },
      { new: true },
    );
    if (!q) throw new AppError(404, 'Question not found');

    const purchasedCount = await QuestionPurchaseModel.countDocuments({ questionId: q._id });
    if (purchasedCount === 0) {
      await RoomQuestionModel.deleteMany({ questionId: q._id });
    }

    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      action: 'QUESTION_DELETED',
      targetType: 'Question',
      targetId: q._id.toString(),
      metadata: { stage: q.stage, type: q.type },
    });

    res.json({ ok: true });
  }),
);

// Full Game Reset — restores all rooms, wallets, turns, attempts, and leaderboards to initial pre-game state
// while preserving Admin, Handlers, Rooms, Teams (logos/backgrounds), and the Question Bank.
adminRouter.post(
  '/game/reset',
  asyncHandler(async (req, res) => {
    const rooms = await RoomModel.find().select('_id name code').lean();

    // 1. Wipe all transient gameplay state across every room
    await Promise.all([
      AnswerModel.deleteMany({}),
      LifelineUsageModel.deleteMany({}),
      QuestionPurchaseModel.deleteMany({}),
      RoomQuestionModel.deleteMany({}),
      WalletModel.deleteMany({}),
      TransactionModel.deleteMany({}),
      GameSessionModel.deleteMany({}),
    ]);

    // 2. Reset every room back to clean CREATED state before re-preparing
    await RoomModel.updateMany(
      {},
      { $set: { status: 'CREATED', activeGameSessionId: null } },
    );

    // 3. Re-prepare fresh READY sessions (with 100,000 wallets & shuffled questions) if bank is non-empty
    const activeQuestionsCount = await QuestionModel.countDocuments({ isActive: true });
    let preparedRooms = 0;
    const actor = {
      id: req.user!._id.toString(),
      username: req.user!.username,
      role: 'ADMIN' as const,
    };

    const io = getIO();
    for (const r of rooms) {
      const rid = r._id.toString();
      if (activeQuestionsCount > 0) {
        const result = await prepareRoomSession(rid, actor);
        preparedRooms += 1;
        await emitRoomStatus(rid, result.session.status, result.session.currentStage);
      } else {
        await emitRoomStatus(rid, 'CREATED', 'EASY');
      }
      if (io) {
        io.to(socketRoomName.room(rid)).emit(SOCKET_EVENTS.ROOM_TURN, {
          activeTurn: null,
          serverTime: new Date().toISOString(),
        });
      }
      await emitHandlerSnapshot(rid);
      await emitLeaderboardUpdate(rid);
    }

    await logAudit({
      actorId: req.user!._id,
      actorUsername: req.user!.username,
      actorRole: 'ADMIN',
      action: 'GAME_RESET_ALL',
      metadata: {
        roomsCount: rooms.length,
        preparedRooms,
        activeQuestionsCount,
      },
    });

    res.json({
      ok: true,
      roomsReset: rooms.length,
      preparedRooms,
      activeQuestionsCount,
    });
  }),
);

// Sessions
adminRouter.post(
  '/sessions/:roomId/prepare',
  asyncHandler(async (req, res) => {
    const result = await prepareRoomSession(String(req.params.roomId), {
      id: req.user!._id.toString(),
      username: req.user!.username,
      role: 'ADMIN',
    });
    await emitRoomStatus(result.room._id.toString(), result.session.status, result.session.currentStage);
    res.json({
      sessionId: result.session._id.toString(),
      status: result.session.status,
      currentStage: result.session.currentStage,
      questionCount: result.questionCount,
    });
  }),
);

adminRouter.post(
  '/sessions/:roomId/control',
  validateBody(sessionControlSchema),
  asyncHandler(async (req, res) => {
    const result = await controlRoomSession(
      String(req.params.roomId),
      req.body.action,
      req.body.stage,
      {
        id: req.user!._id.toString(),
        username: req.user!.username,
        role: 'ADMIN',
      },
    );
    const roomId = result.room._id.toString();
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

// Leaderboard, Audit, Transactions, Export
adminRouter.get(
  '/leaderboard',
  asyncHandler(async (_req, res) => {
    // Global Top 10 teams across ALL rooms ranked by balance DESC, lifelinesUsed ASC, wrong ASC
    const leaderboard = await getLeaderboard({ limit: 10 });
    res.json({ leaderboard });
  }),
);

adminRouter.get(
  '/audit-logs',
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.roomId === 'string' && req.query.roomId) filter.roomId = req.query.roomId;
    const logs = await AuditLogModel.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    res.json({
      logs: logs.map((l) => ({
        id: l._id.toString(),
        actorUsername: l.actorUsername,
        actorRole: l.actorRole,
        roomId: l.roomId?.toString() ?? null,
        action: l.action,
        metadata: l.metadata,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  }),
);

adminRouter.get(
  '/transactions',
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.roomId === 'string' && req.query.roomId) filter.roomId = req.query.roomId;
    if (typeof req.query.teamId === 'string' && req.query.teamId) filter.teamId = req.query.teamId;
    const txs = await TransactionModel.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    const teams = await TeamModel.find().select('name').lean();
    const teamMap = new Map(teams.map((t) => [t._id.toString(), t.name]));
    res.json({
      transactions: txs.map((tx) => ({
        id: tx._id.toString(),
        teamName: teamMap.get(tx.teamId.toString()) ?? 'Team',
        type: tx.type,
        amount: tx.amount,
        balanceBefore: tx.balanceBefore,
        balanceAfter: tx.balanceAfter,
        description: tx.description,
        createdAt: tx.createdAt.toISOString(),
      })),
    });
  }),
);

adminRouter.get(
  '/export/:type',
  asyncHandler(async (req, res) => {
    const { type } = req.params;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="iq-arena-${type}.csv"`);

    if (type === 'teams') {
      const lb = await getLeaderboard();
      const header = 'Rank,Team,Room,Balance,Attempted,Correct,Wrong,Skipped,Expired,Accuracy%\n';
      const rows = lb
        .map((r) =>
          [r.rank, r.teamName, r.roomCode, r.balance, r.attempted, r.correct, r.wrong, r.skipped, r.expired, r.accuracy]
            .map(csvEscape)
            .join(','),
        )
        .join('\n');
      res.send(header + rows);
      return;
    }

    if (type === 'transactions') {
      const txs = await TransactionModel.find().sort({ createdAt: -1 }).limit(5000).lean();
      const header = 'Timestamp,TeamId,RoomId,Type,Amount,BalanceBefore,BalanceAfter,Description,IdempotencyKey\n';
      const rows = txs
        .map((t) =>
          [
            t.createdAt.toISOString(),
            t.teamId,
            t.roomId,
            t.type,
            t.amount,
            t.balanceBefore,
            t.balanceAfter,
            t.description,
            t.idempotencyKey,
          ]
            .map(csvEscape)
            .join(','),
        )
        .join('\n');
      res.send(header + rows);
      return;
    }

    if (type === 'answers') {
      const answers = await AnswerModel.find().sort({ submittedAt: -1 }).limit(5000).lean();
      const header = 'SubmittedAt,RoomId,TeamId,QuestionId,EvaluationType,IsCorrect,SubmittedAnswer,Note\n';
      const rows = answers
        .map((a) =>
          [
            a.submittedAt.toISOString(),
            a.roomId,
            a.teamId,
            a.questionId,
            a.evaluationType,
            a.isCorrect,
            a.submittedAnswer,
            a.note ?? '',
          ]
            .map(csvEscape)
            .join(','),
        )
        .join('\n');
      res.send(header + rows);
      return;
    }

    throw new AppError(400, 'Invalid export type (use teams, answers, or transactions)');
  }),
);
