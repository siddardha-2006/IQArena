import type mongoose from 'mongoose';
import type { TransactionType } from '@cdc/shared';
import { TransactionModel, WalletModel, type IWallet } from '../models/index.js';
import { AppError } from '../middleware/error.js';

export async function ensureWallet(
  params: {
    teamId: mongoose.Types.ObjectId | string;
    roomId: mongoose.Types.ObjectId | string;
    sessionId: mongoose.Types.ObjectId | string;
    initialBalance: number;
  },
  mongoSession: mongoose.ClientSession | null = null,
): Promise<IWallet> {
  const existing = await WalletModel.findOne({
    teamId: params.teamId,
    sessionId: params.sessionId,
  }).session(mongoSession);

  if (existing) return existing;

  const [wallet] = await WalletModel.create(
    [
      {
        teamId: params.teamId,
        roomId: params.roomId,
        sessionId: params.sessionId,
        balance: Math.max(0, Math.round(params.initialBalance)),
        version: 0,
      },
    ],
    { session: mongoSession ?? undefined },
  );

  await TransactionModel.create(
    [
      {
        walletId: wallet._id,
        teamId: params.teamId,
        roomId: params.roomId,
        sessionId: params.sessionId,
        type: 'INITIAL_DEPOSIT',
        amount: wallet.balance,
        balanceBefore: 0,
        balanceAfter: wallet.balance,
        idempotencyKey: `init:${params.sessionId.toString()}:${params.teamId.toString()}`,
        description: 'Initial room wallet allocation',
      },
    ],
    { session: mongoSession ?? undefined },
  );

  return wallet;
}

/**
 * Atomically debits or credits a team wallet and appends an immutable ledger entry.
 * Idempotency is guaranteed via Transaction.idempotencyKey unique index.
 */
export async function applyWalletMutation(
  params: {
    teamId: mongoose.Types.ObjectId | string;
    roomId: mongoose.Types.ObjectId | string;
    sessionId: mongoose.Types.ObjectId | string;
    attemptId?: mongoose.Types.ObjectId | string | null;
    type: TransactionType;
    delta: number; // negative for debit, positive for credit
    idempotencyKey: string;
    description: string;
    allowNegative?: boolean;
  },
  mongoSession: mongoose.ClientSession | null = null,
): Promise<{ wallet: IWallet; transactionId: string; duplicate: boolean }> {
  const existingTx = await TransactionModel.findOne({
    idempotencyKey: params.idempotencyKey,
  }).session(mongoSession);

  if (existingTx) {
    const wallet = await WalletModel.findById(existingTx.walletId).session(mongoSession);
    if (!wallet) throw new AppError(404, 'Wallet not found', 'WALLET_NOT_FOUND');
    return { wallet, transactionId: existingTx._id.toString(), duplicate: true };
  }

  const filter: mongoose.FilterQuery<IWallet> = {
    teamId: params.teamId,
    sessionId: params.sessionId,
  };

  if (params.delta < 0 && !params.allowNegative) {
    filter.balance = { $gte: Math.abs(params.delta) };
  }

  const updatedWallet = await WalletModel.findOneAndUpdate(
    filter,
    { $inc: { balance: params.delta, version: 1 } },
    { new: true, session: mongoSession ?? undefined },
  );

  if (!updatedWallet) {
    const exists = await WalletModel.exists({
      teamId: params.teamId,
      sessionId: params.sessionId,
    }).session(mongoSession);
    if (!exists) {
      throw new AppError(404, 'Team wallet has not been initialized for this session', 'WALLET_NOT_FOUND');
    }
    throw new AppError(400, 'Insufficient wallet balance', 'INSUFFICIENT_BALANCE');
  }

  const balanceAfter = updatedWallet.balance;
  const balanceBefore = balanceAfter - params.delta;

  const [tx] = await TransactionModel.create(
    [
      {
        walletId: updatedWallet._id,
        teamId: params.teamId,
        roomId: params.roomId,
        sessionId: params.sessionId,
        attemptId: params.attemptId ?? null,
        type: params.type,
        amount: params.delta,
        balanceBefore,
        balanceAfter,
        idempotencyKey: params.idempotencyKey,
        description: params.description,
      },
    ],
    { session: mongoSession ?? undefined },
  );

  return { wallet: updatedWallet, transactionId: tx._id.toString(), duplicate: false };
}
