import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { Role } from '@cdc/shared';

export interface IAuditLog extends Document {
  _id: Types.ObjectId;
  actorId?: Types.ObjectId | null;
  actorUsername: string;
  actorRole: Role | 'SYSTEM';
  roomId?: Types.ObjectId | null;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorUsername: { type: String, required: true },
    actorRole: { type: String, required: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    action: { type: String, required: true },
    targetType: { type: String },
    targetId: { type: String },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ roomId: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1 });

export const AuditLogModel = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
