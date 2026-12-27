import type http from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';
import {
  SOCKET_EVENTS,
  socketAnswerSchema,
  socketLifelineSchema,
  socketPurchaseSchema,
  socketRoomName,
  type AnswerRevealedDTO,
} from '@cdc/shared';
import { AUTH_COOKIE_NAME, CLIENT_ORIGINS, env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { verifyTokenAndLoadUser } from '../middleware/auth.js';
import { RoomModel, TeamModel, type IUser } from '../models/index.js';
import {
  activateLifeline,
  expireOverdueAttempts,
  getHandlerRoomState,
  getTeamState,
  purchaseQuestion,
  submitAnswer,
} from '../services/gameplay.service.js';
import { getLeaderboard } from '../services/leaderboard.service.js';
import { controlRoomSession } from '../services/session.service.js';

interface SocketData {
  user: IUser;
  roomId?: string;
  teamId?: string;
}

let ioInstance: SocketIOServer | null = null;
const onlineTeamsByRoom = new Map<string, Map<string, string>>(); // roomId -> (teamId -> socketId)
let expiryInterval: NodeJS.Timeout | null = null;

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

export function getOnlineTeamIds(roomId: string): Set<string> {
  const map = onlineTeamsByRoom.get(roomId);
  return new Set(map ? Array.from(map.keys()) : []);
}

export function getIO(): SocketIOServer | null {
  return ioInstance;
}

export async function emitLeaderboardUpdate(roomId: string): Promise<void> {
  if (!ioInstance) return;
  const leaderboard = await getLeaderboard({ roomId, onlineTeamIds: getOnlineTeamIds(roomId) });
  ioInstance.to(socketRoomName.room(roomId)).emit(SOCKET_EVENTS.LEADERBOARD_UPDATED, {
    roomId,
    leaderboard,
    serverTime: new Date().toISOString(),
  });
}

export async function emitRoomStatus(
  roomId: string,
  status: string,
  currentStage: string,
  extra: Record<string, unknown> = {},
): Promise<void> {
  if (!ioInstance) return;
  ioInstance.to(socketRoomName.room(roomId)).emit(SOCKET_EVENTS.GAME_STATUS, {
    roomId,
    status,
    currentStage,
    serverTime: new Date().toISOString(),
    ...extra,
  });
  await emitHandlerSnapshot(roomId);
}

export async function emitStageChange(roomId: string, stage: string): Promise<void> {
  if (!ioInstance) return;
  ioInstance.to(socketRoomName.room(roomId)).emit(SOCKET_EVENTS.STAGE_CHANGE, {
    roomId,
    stage,
    serverTime: new Date().toISOString(),
  });
  await emitHandlerSnapshot(roomId);
}

export function emitAnswerRevealed(roomId: string, payload: AnswerRevealedDTO): void {
  if (!ioInstance) return;
  ioInstance.to(socketRoomName.room(roomId)).emit(SOCKET_EVENTS.ANSWER_REVEALED, payload);
}

const handlerSnapshotSeq = new Map<string, number>();

export async function emitHandlerSnapshot(roomId: string): Promise<void> {
  if (!ioInstance) return;
  const seq = (handlerSnapshotSeq.get(roomId) ?? 0) + 1;
  handlerSnapshotSeq.set(roomId, seq);
  try {
    const state = await getHandlerRoomState(roomId, getOnlineTeamIds(roomId));
    // Drop stale snapshots if a newer snapshot was already triggered for this room
    if (handlerSnapshotSeq.get(roomId) !== seq) return;
    ioInstance.to(socketRoomName.handler(roomId)).emit(SOCKET_EVENTS.ROOM_STATE, state);
  } catch (err) {
    logger.warn({ err, roomId }, 'Failed to emit handler snapshot');
  }
}

export async function initSocketServer(httpServer: http.Server): Promise<SocketIOServer> {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: CLIENT_ORIGINS,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Optional Redis adapter for horizontal multi-instance scaling
  if (env.REDIS_URL) {
    try {
      const pubClient = createClient({ url: env.REDIS_URL });
      const subClient = pubClient.duplicate();
      await Promise.all([pubClient.connect(), subClient.connect()]);
      io.adapter(createAdapter(pubClient, subClient));
      logger.info('Socket.IO Redis adapter attached');
    } catch (err) {
      logger.warn({ err }, 'Redis unavailable — continuing with single-instance Socket.IO adapter');
    }
  }

  // Handshake auth strictly via HTTP-only cookie JWT
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const token = cookies[AUTH_COOKIE_NAME];
      const user = await verifyTokenAndLoadUser(token);
      if (!user) {
        return next(new Error('Unauthorized'));
      }
      (socket.data as SocketData).user = user;
      return next();
    } catch {
      return next(new Error('Unauthorized'));
    }
  });

  io.on('connection', async (socket: Socket) => {
    const data = socket.data as SocketData;
    const user = data.user;

    try {
      if (user.role === 'TEAM' && user.teamId) {
        const team = await TeamModel.findById(user.teamId).lean();
        if (!team) {
          socket.disconnect(true);
          return;
        }
        const roomId = team.roomId.toString();
        const teamId = team._id.toString();
        data.roomId = roomId;
        data.teamId = teamId;

        // Enforce single active session per team: supersede previous socket
        const roomOnline = onlineTeamsByRoom.get(roomId) ?? new Map<string, string>();
        const prevSocketId = roomOnline.get(teamId);
        if (prevSocketId && prevSocketId !== socket.id) {
          const prevSocket = io.sockets.sockets.get(prevSocketId);
          if (prevSocket) {
            prevSocket.emit(SOCKET_EVENTS.SESSION_SUPERSEDED, {
              message: 'Your team logged in from another tab or device.',
            });
            prevSocket.disconnect(true);
          }
        }
        roomOnline.set(teamId, socket.id);
        onlineTeamsByRoom.set(roomId, roomOnline);

        await socket.join(socketRoomName.room(roomId));
        await socket.join(socketRoomName.team(roomId, teamId));

        io.to(socketRoomName.room(roomId)).emit(SOCKET_EVENTS.TEAM_PRESENCE, {
          teamId,
          teamName: team.name,
          isOnline: true,
          onlineCount: roomOnline.size,
        });

        // Recover full authorized team state & active attempt deadline
        const teamState = await getTeamState(teamId);
        socket.emit(SOCKET_EVENTS.SESSION_RECOVERED, teamState);
        await emitHandlerSnapshot(roomId);
      } else if (user.role === 'HANDLER' && user.assignedRoomId) {
        const roomId = user.assignedRoomId.toString();
        data.roomId = roomId;
        await socket.join(socketRoomName.room(roomId));
        await socket.join(socketRoomName.handler(roomId));

        const handlerState = await getHandlerRoomState(roomId, getOnlineTeamIds(roomId));
        socket.emit(SOCKET_EVENTS.ROOM_STATE, handlerState);
      } else if (user.role === 'ADMIN') {
        // Admins can optionally join a specific room channel via room:join with roomId
        const rooms = await RoomModel.find().select('_id').lean();
        for (const r of rooms) {
          await socket.join(socketRoomName.room(r._id.toString()));
          await socket.join(socketRoomName.handler(r._id.toString()));
        }
      }
    } catch (err) {
      logger.error({ err, userId: user._id.toString() }, 'Error during socket connection setup');
    }

    socket.on(SOCKET_EVENTS.ROOM_JOIN, async (_payload, ack) => {
      try {
        if (user.role === 'TEAM' && data.teamId) {
          const state = await getTeamState(data.teamId);
          socket.emit(SOCKET_EVENTS.ROOM_STATE, state);
          if (typeof ack === 'function') ack({ ok: true, state });
        } else if (user.role === 'HANDLER' && data.roomId) {
          const state = await getHandlerRoomState(data.roomId, getOnlineTeamIds(data.roomId));
          socket.emit(SOCKET_EVENTS.ROOM_STATE, state);
          if (typeof ack === 'function') ack({ ok: true, state });
        } else {
          if (typeof ack === 'function') ack({ ok: true });
        }
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: (err as Error).message });
      }
    });

    socket.on(SOCKET_EVENTS.GAME_START, async (_payload, ack) => {
      try {
        if (user.role !== 'HANDLER' && user.role !== 'ADMIN') {
          throw new Error('Unauthorized');
        }
        if (!data.roomId) throw new Error('No room assigned');
        const result = await controlRoomSession(data.roomId, 'START', undefined, {
          id: user._id.toString(),
          username: user.username,
          role: user.role,
        });
        await emitRoomStatus(data.roomId, result.session.status, result.session.currentStage);
        if (typeof ack === 'function') ack({ ok: true });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: (err as Error).message });
      }
    });

    socket.on(SOCKET_EVENTS.QUESTION_PURCHASE, async (payload, ack) => {
      try {
        if (user.role !== 'TEAM' || !data.teamId) throw new Error('Unauthorized');
        const parsed = socketPurchaseSchema.parse(payload);
        const res = await purchaseQuestion({
          teamId: data.teamId,
          questionId: parsed.questionId,
          purchaseAmount: parsed.purchaseAmount,
          idempotencyKey: parsed.idempotencyKey,
          actorUsername: user.username,
        });

        io.to(socketRoomName.team(res.roomId, data.teamId)).emit(SOCKET_EVENTS.QUESTION_REVEALED, {
          attempt: res.attempt,
          serverTime: res.serverTime,
        });
        io.to(socketRoomName.team(res.roomId, data.teamId)).emit(SOCKET_EVENTS.TIMER_STARTED, {
          attemptId: res.attempt.id,
          startedAt: res.attempt.startedAt,
          deadlineAt: res.attempt.deadlineAt,
          durationSeconds: res.attempt.durationSeconds,
          serverTime: res.serverTime,
        });
        io.to(socketRoomName.team(res.roomId, data.teamId)).emit(SOCKET_EVENTS.WALLET_UPDATED, {
          balance: res.walletBalance,
        });
        io.to(socketRoomName.handler(res.roomId)).emit(SOCKET_EVENTS.QUESTION_REVEALED, {
          handlerAttempt: res.handlerAttempt,
          serverTime: res.serverTime,
        });
        io.to(socketRoomName.room(res.roomId)).emit(SOCKET_EVENTS.ROOM_TURN, {
          activeTurn: res.roomActiveTurn,
          serverTime: res.serverTime,
        });
        await emitHandlerSnapshot(res.roomId);
        await emitLeaderboardUpdate(res.roomId);

        if (typeof ack === 'function') ack({ ok: true, ...res });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: (err as Error).message });
      }
    });

    socket.on(SOCKET_EVENTS.LIFELINE_ACTIVATE, async (payload, ack) => {
      try {
        if (user.role !== 'TEAM' || !data.teamId) throw new Error('Unauthorized');
        const parsed = socketLifelineSchema.parse(payload);
        const res = await activateLifeline({
          teamId: data.teamId,
          attemptId: parsed.attemptId,
          type: parsed.type,
          extraSeconds: parsed.extraSeconds,
          idempotencyKey: parsed.idempotencyKey,
          actorUsername: user.username,
        });

      io.to(socketRoomName.team(res.roomId, data.teamId)).emit(SOCKET_EVENTS.LIFELINE_UPDATED, {
        attempt: res.attempt,
        type: parsed.type,
        serverTime: res.serverTime,
      });
      // Also notify room spectators so 50-50 removals and extended timer mirror live
      io.to(socketRoomName.room(res.roomId)).emit(SOCKET_EVENTS.LIFELINE_UPDATED, {
        teamId: data.teamId,
        teamName: res.teamName,
        attemptId: res.attempt.id,
        type: parsed.type,
        extraTimeSeconds: res.attempt.extraTimeSeconds,
        removedOptions: res.attempt.removedOptions,
        deadlineAt: res.attempt.deadlineAt,
        durationSeconds: res.attempt.durationSeconds,
        serverTime: res.serverTime,
      });

        if (res.refunded) {
          io.to(socketRoomName.team(res.roomId, data.teamId)).emit(SOCKET_EVENTS.WALLET_UPDATED, {
            balance: res.walletBalance,
          });
          io.to(socketRoomName.team(res.roomId, data.teamId)).emit(SOCKET_EVENTS.ANSWER_EVALUATED, {
            attempt: res.attempt,
            walletBalance: res.walletBalance,
            serverTime: res.serverTime,
          });
          io.to(socketRoomName.room(res.roomId)).emit(SOCKET_EVENTS.ROOM_TURN, {
            activeTurn: null,
            serverTime: res.serverTime,
          });
          if (res.reveal) emitAnswerRevealed(res.roomId, res.reveal);
          await emitLeaderboardUpdate(res.roomId);
        }
        await emitHandlerSnapshot(res.roomId);

        const { reveal: _reveal, ...ackPayload } = res;
        if (typeof ack === 'function') ack({ ok: true, ...ackPayload });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: (err as Error).message });
      }
    });

    socket.on(SOCKET_EVENTS.ANSWER_SUBMIT, async (payload, ack) => {
      try {
        if (user.role !== 'TEAM' || !data.teamId) throw new Error('Unauthorized');
        const parsed = socketAnswerSchema.parse(payload);
        const res = await submitAnswer({
          teamId: data.teamId,
          attemptId: parsed.attemptId,
          answer: parsed.answer,
          idempotencyKey: parsed.idempotencyKey,
          actorUsername: user.username,
        });

        io.to(socketRoomName.team(res.roomId, data.teamId)).emit(SOCKET_EVENTS.ANSWER_EVALUATED, {
          attempt: res.attempt,
          outcome: res.outcome,
          walletBalance: res.walletBalance,
          serverTime: res.serverTime,
        });
        io.to(socketRoomName.team(res.roomId, data.teamId)).emit(SOCKET_EVENTS.WALLET_UPDATED, {
          balance: res.walletBalance,
        });
        io.to(socketRoomName.handler(res.roomId)).emit(SOCKET_EVENTS.ANSWER_EVALUATED, {
          teamId: data.teamId,
          attemptId: res.attempt.id,
          outcome: res.outcome,
          netChange: res.attempt.result?.netChange ?? 0,
          serverTime: res.serverTime,
        });
        io.to(socketRoomName.room(res.roomId)).emit(SOCKET_EVENTS.ROOM_TURN, {
          activeTurn: null,
          serverTime: res.serverTime,
        });
        if (res.reveal) emitAnswerRevealed(res.roomId, res.reveal);
        await emitHandlerSnapshot(res.roomId);
        await emitLeaderboardUpdate(res.roomId);

        const { reveal: _reveal, ...ackPayload } = res;
        if (typeof ack === 'function') ack({ ok: true, ...ackPayload });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: (err as Error).message });
      }
    });

    socket.on('disconnect', async () => {
      if (data.roomId && data.teamId) {
        const roomOnline = onlineTeamsByRoom.get(data.roomId);
        if (roomOnline && roomOnline.get(data.teamId) === socket.id) {
          roomOnline.delete(data.teamId);
          io.to(socketRoomName.room(data.roomId)).emit(SOCKET_EVENTS.TEAM_PRESENCE, {
            teamId: data.teamId,
            isOnline: false,
            onlineCount: roomOnline.size,
          });
          await emitHandlerSnapshot(data.roomId);
        }
      }
    });
  });

  // Periodic server-authoritative expiration sweep (1 second)
  expiryInterval = setInterval(async () => {
    try {
      const expired = await expireOverdueAttempts();
      for (const item of expired) {
        io.to(socketRoomName.team(item.roomId, item.teamId)).emit(SOCKET_EVENTS.ANSWER_EVALUATED, {
          attempt: item.attempt,
          outcome: 'EXPIRED',
          serverTime: new Date().toISOString(),
        });
        io.to(socketRoomName.handler(item.roomId)).emit(SOCKET_EVENTS.ANSWER_EVALUATED, {
          teamId: item.teamId,
          attemptId: item.attempt.id,
          outcome: 'EXPIRED',
          serverTime: new Date().toISOString(),
        });
        io.to(socketRoomName.room(item.roomId)).emit(SOCKET_EVENTS.ROOM_TURN, {
          activeTurn: null,
          serverTime: new Date().toISOString(),
        });
        emitAnswerRevealed(item.roomId, item.reveal);
        await emitHandlerSnapshot(item.roomId);
        await emitLeaderboardUpdate(item.roomId);
      }
    } catch (err) {
      logger.warn({ err }, 'Error during attempt expiration sweep');
    }
  }, 1000);

  ioInstance = io;
  return io;
}

export function stopSocketTimers(): void {
  if (expiryInterval) {
    clearInterval(expiryInterval);
    expiryInterval = null;
  }
}
