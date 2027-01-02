// Hostinger Cron Job runner for the notification outbox.
// Schedule in hPanel (e.g. every 5 minutes):
//   cd /path/to/server && npm run notifications:process
import dotenv from 'dotenv';
import { closePool } from '../db.js';
import { processNotificationOutbox } from '../services/outbox.js';
import { logger } from '../services/logger.js';

dotenv.config();

const limit = Number(process.env.OUTBOX_BATCH_LIMIT) || 20;

processNotificationOutbox({ limit })
  .then(async (stats) => {
    logger.info('outbox_cron_complete', stats);
    await closePool();
    process.exit(0);
  })
  .catch(async (err) => {
    logger.error('outbox_cron_failed', { code: err?.code, message: err?.message });
    await closePool().catch(() => {});
    process.exit(1);
  });
