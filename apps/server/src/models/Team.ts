import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface ITeam extends Document {
  _id: Types.ObjectId;
  name: string;
  members: string[];
  logoUrl?: string;
  backgroundImageUrl?: string;
  roomId: Types.ObjectId;
  userId: Types.ObjectId;
  initialBalanceOverride?: number | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const teamSchema = new Schema<ITeam>(
  {
    name: { type: String, required: true, trim: true },
    members: { type: [String], default: [] },
    logoUrl: { type: String, trim: true },
    backgroundImageUrl: { type: String, trim: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    initialBalanceOverride: { type: Number, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const TeamModel = mongoose.model<ITeam>('Team', teamSchema);
