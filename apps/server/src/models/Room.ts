import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { DEFAULT_GAME_RULES, ROOM_STATUSES, type RoomStatus } from '@cdc/shared';

export interface IRoom extends Document {
  _id: Types.ObjectId;
  name: string;
  code: string;
  status: RoomStatus;
  assignedHandlerId?: Types.ObjectId | null;
  activeGameSessionId?: Types.ObjectId | null;
  defaultWalletBalance: number;
  allowHandlerPause: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const roomSchema = new Schema<IRoom>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    status: { type: String, enum: ROOM_STATUSES, default: 'CREATED' },
    assignedHandlerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    activeGameSessionId: { type: Schema.Types.ObjectId, ref: 'GameSession', default: null },
    defaultWalletBalance: {
      type: Number,
      default: DEFAULT_GAME_RULES.defaultWalletBalance,
      min: 0,
    },
    allowHandlerPause: { type: Boolean, default: DEFAULT_GAME_RULES.allowHandlerPause },
  },
  { timestamps: true },
);

export const RoomModel = mongoose.model<IRoom>('Room', roomSchema);
