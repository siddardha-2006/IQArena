import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { LIFELINE_TYPES, STAGES, type LifelineType, type Stage } from '@cdc/shared';

export interface ILifelineUsage extends Document {
  _id: Types.ObjectId;
  sessionId: Types.ObjectId;
  roomId: Types.ObjectId;
  teamId: Types.ObjectId;
  attemptId: Types.ObjectId;
  stage: Stage;
  type: LifelineType;
  metadata?: Record<string, unknown>;
  idempotencyKey: string;
  createdAt: Date;
}

const lifelineUsageSchema = new Schema<ILifelineUsage>(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: 'GameSession', required: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team', required: true },
    attemptId: { type: Schema.Types.ObjectId, ref: 'QuestionPurchase', required: true },
    stage: { type: String, enum: STAGES, required: true },
    type: { type: String, enum: LIFELINE_TYPES, required: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
    idempotencyKey: { type: String, required: true, unique: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Policy:
// 1. Each lifeline type may be used at most once per team across the ENTIRE game (max 3 total).
// 2. At most ONE lifeline may be used per stage per team.
lifelineUsageSchema.index({ sessionId: 1, teamId: 1, type: 1 }, { unique: true });
lifelineUsageSchema.index({ sessionId: 1, teamId: 1, stage: 1 }, { unique: true });

export const LifelineUsageModel = mongoose.model<ILifelineUsage>(
  'LifelineUsage',
  lifelineUsageSchema,
);
