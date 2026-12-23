import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { env } from './env.js';
import { logger } from './logger.js';

let replSet: MongoMemoryReplSet | null = null;
let transactionsSupported = false;
let currentMode: 'memory-replset' | 'external' = 'external';

export async function connectDatabase(): Promise<{
  mode: 'memory-replset' | 'external';
  transactionsSupported: boolean;
}> {
  mongoose.set('strictQuery', true);

  if (env.USE_MEMORY_DB) {
    logger.info('Starting in-memory MongoDB replica set for local dev...');
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    const uri = replSet.getUri('cdc_gaming');
    await mongoose.connect(uri);
    transactionsSupported = true;
    currentMode = 'memory-replset';
    logger.info('Connected to in-memory MongoDB replica set (transactions enabled)');
    return { mode: currentMode, transactionsSupported };
  }

  await mongoose.connect(env.MONGODB_URI);
  currentMode = 'external';

  // Detect whether connected MongoDB deployment supports multi-document transactions (replica set / mongos)
  try {
    const admin = mongoose.connection.db?.admin();
    const hello = admin ? await admin.command({ hello: 1 }) : null;
    transactionsSupported = Boolean(hello?.setName || hello?.msg === 'isdbgrid');
  } catch {
    transactionsSupported = false;
  }

  logger.info(
    { transactionsSupported },
    'Connected to external MongoDB instance',
  );

  return { mode: currentMode, transactionsSupported };
}

export function isTransactionsSupported(): boolean {
  return transactionsSupported;
}

export function getDbMode(): 'memory-replset' | 'external' {
  return currentMode;
}

/**
 * Runs work inside a MongoDB transaction when supported (replica set / Atlas).
 * Falls back cleanly to non-transactional execution on standalone MongoDB while
 * atomic conditional updates and unique indexes continue to enforce invariants.
 */
export async function runInTransaction<T>(
  fn: (session: mongoose.ClientSession | null) => Promise<T>,
): Promise<T> {
  if (!transactionsSupported) {
    return fn(null);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}
