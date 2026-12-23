import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@cdc/shared';
import { AUTH_COOKIE_NAME, env } from '../config/env.js';
import { UserModel, type IUser } from '../models/index.js';
import { AppError } from './error.js';

export interface JwtPayload {
  sub: string;
  role: Role;
}

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
    }
  }
}

export function signAccessToken(user: IUser): string {
  const payload: JwtPayload = { sub: user._id.toString(), role: user.role };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: '12h' });
}

export async function verifyTokenAndLoadUser(token?: string): Promise<IUser | null> {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtPayload;
    const user = await UserModel.findById(decoded.sub);
    if (!user || !user.isActive) return null;
    return user;
  } catch {
    return null;
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const cookieToken = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;
    const user = await verifyTokenAndLoadUser(cookieToken);
    if (!user) {
      next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError(403, 'Insufficient permissions', 'FORBIDDEN'));
      return;
    }
    next();
  };
}
