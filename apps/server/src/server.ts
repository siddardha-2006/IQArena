import http from 'node:http';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { createApp } from './app.js';
import { seedDatabaseIfEmpty } from './seed/seedData.js';
import { initSocketServer, stopSocketTimers } from './sockets/index.js';

async function bootstrap() {
  const db = await connectDatabase();
  if (db.mode === 'memory-replset') {
    await seedDatabaseIfEmpty();
  }

  const app = createApp();
  const httpServer = http.createServer(app);
  await initSocketServer(httpServer);

  httpServer.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, dbMode: db.mode, transactions: db.transactionsSupported },
      `IQ Arena server listening on http://localhost:${env.PORT}`,
    );
  });

  const shutdown = async () => {
    logger.info('Graceful shutdown initiated...');
    stopSocketTimers();
    httpServer.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  logger.fatal({ err }, 'Failed to start IQ Arena server');
  process.exit(1);
});
