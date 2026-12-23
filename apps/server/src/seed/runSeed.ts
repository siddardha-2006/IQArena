import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { logger } from '../config/logger.js';
import { seedDatabaseIfEmpty } from './seedData.js';

async function main() {
  await connectDatabase();
  await seedDatabaseIfEmpty(true);
  await disconnectDatabase();
  logger.info('Seed script finished.');
}

main().catch((err) => {
  logger.error({ err }, 'Seed script failed');
  process.exit(1);
});
