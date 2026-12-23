import mongoose, { Schema, type Document, type Types } from 'mongoose';
import { TRANSACTION_TYPES, type TransactionType } from '@cdc/shared';

export interface ITransaction extends Document {
  _id: Types.ObjectId;
  walletId: Types.ObjectId;
  teamId: Types.ObjectId;
  roomId: Types.ObjectId;
  sessionId: Types.ObjectId;
  attemptId?: Types.ObjectId | null;
  type: TransactionType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  idempotencyKey: string;
  description: string;
  createdAt: Date;
}

const transactionSchema = new Schema<ITransaction>(
  {
    walletId: { type: Schema.Types.ObjectId, ref: 'Wallet', required: true },
    teamId: { type: Schema.Types.ObjectId, ref: 'Team', required: true, index: true },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    sessionId: { type: Schema.Types.ObjectId, ref: 'GameSession', required: true },
    attemptId: { type: Schema.Types.ObjectId, ref: 'QuestionPurchase', default: null },
    type: { type: String, enum: TRANSACTION_TYPES, required: true },
    amount: { type: Number, required: true },
    balanceBefore: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    idempotencyKey: { type: String, required: true, unique: true },
    description: { type: String, required: true, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

transactionSchema.index({ walletId: 1, createdAt: -1 });

export const TransactionModel = mongoose.model<ITransaction>('Transaction', transactionSchema);
