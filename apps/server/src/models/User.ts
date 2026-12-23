import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { ROLES, type Role } from '@cdc/shared';

export interface IUser extends Document {
  _id: Types.ObjectId;
  username: string;
  displayName?: string;
  passwordHash: string;
  role: Role;
  teamId?: Types.ObjectId | null;
  assignedRoomId?: Types.ObjectId | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    username: { type: String, required: true, unique: true, trim: true, lowercase: true },
    displayName: { type: String, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, required: true, index: true },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team', default: null },
    assignedRoomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const UserModel = mongoose.model<IUser>('User', userSchema);
