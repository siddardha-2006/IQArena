import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IWallet extends Document {
  _id: Types.ObjectId;
  teamId: Types.ObjectId;
  roomId: Types.ObjectId;
  sessionId: Types.ObjectId;
  balance: number;
  version: number;
  updatedAt: Date;
}

const walletSchema = new Schema<IWallet>(
  {
    teamId: { type: Schema.Types.ObjectId, ref: 'Team', required: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    sessionId: { type: Schema.Types.ObjectId, ref: 'GameSession', required: true },
    balance: { type: Number, required: true, min: 0 },
    version: { type: Number, default: 0 },
  },
  { timestamps: true },
);

walletSchema.index({ teamId: 1, sessionId: 1 }, { unique: true });

export const WalletModel = mongoose.model<IWallet>('Wallet', walletSchema);
