import type { Types } from 'mongoose';
import type { Role } from '@cdc/shared';
import { AuditLogModel } from '../models/index.js';

export interface AuditInput {
  actorId?: Types.ObjectId | string | null;
  actorUsername: string;
  actorRole: Role | 'SYSTEM';
  roomId?: Types.ObjectId | string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
}

export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await AuditLogModel.create({
      actorId: input.actorId ?? null,
      actorUsername: input.actorUsername,
      actorRole: input.actorRole,
      roomId: input.roomId ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      metadata: input.metadata ?? {},
    });
  } catch {
    // Audit logging should never crash core game flow
  }
}
