import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { loginSchema, type AuthUserDTO } from '@cdc/shared';
import { AUTH_COOKIE_NAME, env } from '../config/env.js';
import { requireAuth, signAccessToken } from '../middleware/auth.js';
import { AppError, asyncHandler } from '../middleware/error.js';
import { validateBody } from '../middleware/validate.js';
import { RoomModel, TeamModel, UserModel, type IUser } from '../models/index.js';
import { logAudit } from '../services/audit.service.js';

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts, please wait a minute.', code: 'RATE_LIMITED' },
});

async function toAuthUserDTO(user: IUser): Promise<AuthUserDTO> {
  let teamName: string | null = null;
  let roomCode: string | null = null;
  let roomName: string | null = null;
  let resolvedRoomId: string | null = user.assignedRoomId?.toString() ?? null;

  if (user.role === 'TEAM' && user.teamId) {
    const team = await TeamModel.findById(user.teamId).lean();
    if (team) {
      teamName = team.name;
      resolvedRoomId = team.roomId.toString();
    }
  }

  if (resolvedRoomId) {
    const room = await RoomModel.findById(resolvedRoomId).lean();
    if (room) {
      roomCode = room.code;
      roomName = room.name;
    }
  }

  return {
    id: user._id.toString(),
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    teamId: user.teamId?.toString() ?? null,
    assignedRoomId: resolvedRoomId,
    teamName,
    roomCode,
    roomName,
  };
}

authRouter.post(
  '/login',
  loginLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { username, password } = req.body as { username: string; password: string };
    const user = await UserModel.findOne({ username: username.toLowerCase() }).select('+passwordHash');

    if (!user || !user.isActive) {
      throw new AppError(401, 'Invalid username or password', 'INVALID_CREDENTIALS');
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      throw new AppError(401, 'Invalid username or password', 'INVALID_CREDENTIALS');
    }

    const token = signAccessToken(user);
    res.cookie(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: env.COOKIE_SECURE ? 'none' : 'lax',
      secure: env.COOKIE_SECURE,
      maxAge: 12 * 60 * 60 * 1000,
      path: '/',
    });

    const dto = await toAuthUserDTO(user);
    await logAudit({
      actorId: user._id,
      actorUsername: user.username,
      actorRole: user.role,
      roomId: dto.assignedRoomId,
      action: 'USER_LOGIN',
    });

    res.json({ user: dto });
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    res.clearCookie(AUTH_COOKIE_NAME, {
      path: '/',
      httpOnly: true,
      sameSite: env.COOKIE_SECURE ? 'none' : 'lax',
      secure: env.COOKIE_SECURE,
    });
    if (req.user) {
      await logAudit({
        actorId: req.user._id,
        actorUsername: req.user.username,
        actorRole: req.user.role,
        action: 'USER_LOGOUT',
      });
    }
    res.json({ ok: true });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const dto = await toAuthUserDTO(req.user!);
    res.json({ user: dto });
  }),
);
