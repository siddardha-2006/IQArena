import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { ROOM_STATUSES, STAGES, type RoomStatus, type Stage } from '@cdc/shared';

export interface IGameSession extends Document {
  _id: Types.ObjectId;
  roomId: Types.ObjectId;
  status: RoomStatus;
  currentStage: Stage;
  stageStartedAt?: Date | null;
  pausedAt?: Date | null;
  totalPausedMs: number;
  selectedTeamId?: Types.ObjectId | null;
  turnVersion: number;
  questionOrderVersion: number;
  startedAt?: Date | null;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const gameSessionSchema = new Schema<IGameSession>(
  {
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    status: { type: String, enum: ROOM_STATUSES, default: 'READY' },
    currentStage: { type: String, enum: STAGES, default: 'EASY' },
    stageStartedAt: { type: Date, default: null },
    pausedAt: { type: Date, default: null },
    totalPausedMs: { type: Number, default: 0 },
    selectedTeamId: { type: Schema.Types.ObjectId, ref: 'Team', default: null },
    turnVersion: { type: Number, default: 0 },
    questionOrderVersion: { type: Number, default: 1 },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

gameSessionSchema.index({ roomId: 1, status: 1 });

export const GameSessionModel = mongoose.model<IGameSession>('GameSession', gameSessionSchema);
