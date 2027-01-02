// Lightweight MySQL-backed notification outbox for Hostinger Premium (no Redis / no worker daemon).
// Supports idempotent enqueueing, bounded retries, duplicate prevention, and cron execution.
import pool from '../db.js';
import { getOrderWithItems } from './orders.js';
import {
  sendOrderConfirmationEmail,
  sendOrderConfirmationWhatsApp,
} from './notifications.js';
import { logger } from './logger.js';

// Bounded retry backoff in seconds: 1m, 5m, 15m, 60m, 120m
const RETRY_DELAYS_SECONDS = [60, 300, 900, 3600, 7200];
const DEFAULT_MAX_ATTEMPTS = 5;

function sanitizeError(err) {
  const msg = String(err?.message || err?.code || 'provider_error').slice(0, 200);
  // Strip anything resembling an email address or long token/phone sequence
  return msg
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/\b\d{10,15}\b/g, '[redacted-number]');
}

/**
 * Queues confirmation notifications idempotently inside notification_outbox.
 * Safe to call repeatedly from verify, webhooks, or retries — UNIQUE constraint blocks duplicates.
 */
export async function enqueueOrderNotifications(orderId, orderCode, eventType = 'order_confirmation') {
  try {
    await pool.query(
      `INSERT IGNORE INTO notification_outbox (order_id, order_code, channel, event_type, status, max_attempts)
       VALUES (?, ?, 'email', ?, 'pending', ?), (?, ?, 'whatsapp', ?, 'pending', ?)`,
      [orderId, orderCode, eventType, DEFAULT_MAX_ATTEMPTS, orderId, orderCode, eventType, DEFAULT_MAX_ATTEMPTS]
    );
    return { queued: true };
  } catch (err) {
    logger.error('outbox_enqueue_failed', { orderCode, eventType, code: err?.code });
    return { queued: false };
  }
}

async function claimDueRows(limit) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // Reclaim stuck "processing" rows older than 10 minutes (e.g. process crash mid-send)
    await conn.query(
      `UPDATE notification_outbox
       SET status = IF(attempts >= max_attempts, 'failed', 'pending'),
           last_error = COALESCE(last_error, 'recovered_from_interrupted_process')
       WHERE status = 'processing' AND updated_at < (NOW() - INTERVAL 10 MINUTE)`
    );

    const [rows] = await conn.query(
      `SELECT id, order_id, order_code, channel, event_type, attempts, max_attempts
       FROM notification_outbox
       WHERE status = 'pending' AND next_attempt_at <= NOW() AND attempts < max_attempts
       ORDER BY id ASC
       LIMIT ?
       FOR UPDATE`,
      [limit]
    );

    if (rows.length === 0) {
      await conn.commit();
      return [];
    }

    const ids = rows.map((r) => r.id);
    await conn.query(
      `UPDATE notification_outbox
       SET status = 'processing', attempts = attempts + 1
       WHERE id IN (?)`,
      [ids]
    );
    await conn.commit();
    return rows.map((r) => ({ ...r, attempts: Number(r.attempts) + 1 }));
  } catch (err) {
    await conn.rollback().catch(() => {});
    logger.error('outbox_claim_failed', { code: err?.code });
    return [];
  } finally {
    conn.release();
  }
}

/**
 * Processes due outbox entries using custom or default providers.
 * Returns summary counts (zero PII).
 */
export async function processNotificationOutbox({ limit = 10, providers = null } = {}) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const emailFn = providers?.sendEmail || sendOrderConfirmationEmail;
  const whatsappFn = providers?.sendWhatsApp || sendOrderConfirmationWhatsApp;

  const claimed = await claimDueRows(safeLimit);
  const stats = { claimed: claimed.length, sent: 0, skipped: 0, retried: 0, failed: 0 };

  for (const row of claimed) {
    try {
      const data = await getOrderWithItems(row.order_id);
      if (!data || data.order.payment_status !== 'paid') {
        await pool.query(
          "UPDATE notification_outbox SET status = 'skipped', last_error = 'order_not_paid' WHERE id = ?",
          [row.id]
        );
        stats.skipped += 1;
        continue;
      }

      const itemsForMail = data.items.map((i) => ({
        name: i.product_name || `Product #${i.product_id}`,
        variant_name: i.variant_name,
        quantity: i.quantity,
        price_at_purchase: Number(i.price_at_purchase),
        product_id: i.product_id,
      }));

      const result =
        row.channel === 'email'
          ? await emailFn(data.order, itemsForMail)
          : await whatsappFn(data.order);

      if (result && result.sent === false) {
        await pool.query(
          "UPDATE notification_outbox SET status = 'skipped', last_error = ? WHERE id = ?",
          [sanitizeError({ message: result.reason || 'not_configured' }), row.id]
        );
        stats.skipped += 1;
      } else {
        await pool.query(
          "UPDATE notification_outbox SET status = 'sent', sent_at = NOW(), last_error = NULL WHERE id = ?",
          [row.id]
        );
        stats.sent += 1;
        logger.info('outbox_sent', { orderCode: row.order_code, channel: row.channel, attempt: row.attempts });
      }
    } catch (err) {
      const exhausted = row.attempts >= Number(row.max_attempts);
      const delaySeconds = RETRY_DELAYS_SECONDS[Math.min(row.attempts - 1, RETRY_DELAYS_SECONDS.length - 1)];
      const safeMsg = sanitizeError(err);

      if (exhausted) {
        await pool.query(
          "UPDATE notification_outbox SET status = 'failed', last_error = ? WHERE id = ?",
          [safeMsg, row.id]
        );
        stats.failed += 1;
        logger.error('outbox_exhausted', { orderCode: row.order_code, channel: row.channel, attempts: row.attempts });
      } else {
        await pool.query(
          `UPDATE notification_outbox
           SET status = 'pending', next_attempt_at = DATE_ADD(NOW(), INTERVAL ? SECOND), last_error = ?
           WHERE id = ?`,
          [delaySeconds, safeMsg, row.id]
        );
        stats.retried += 1;
        logger.warn('outbox_retry_scheduled', { orderCode: row.order_code, channel: row.channel, attempt: row.attempts, delaySeconds });
      }
    }
  }

  return stats;
}

export async function getOutboxSummary() {
  const [rows] = await pool.query(
    'SELECT status, COUNT(*) AS count FROM notification_outbox GROUP BY status'
  );
  const summary = { pending: 0, processing: 0, sent: 0, failed: 0, skipped: 0 };
  for (const r of rows) {
    if (r.status in summary) summary[r.status] = Number(r.count) || 0;
  }
  return summary;
}
