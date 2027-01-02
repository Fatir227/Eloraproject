# ELARA by Pragati — Durable Notification Reliability Guide

## 1. Why a Database Outbox (No Redis / No Daemon)

Hostinger Premium does not provide Redis or guarantee permanently running background workers. Previously, if SMTP or WhatsApp timed out or the backend restarted right after payment capture, an order confirmation message could be permanently lost.

ELARA now uses a **lightweight MySQL-backed outbox table (`notification_outbox`)**:

- **Zero extra infrastructure** (reuses existing `mysql2` pool).
- **Non-blocking payment verification:** After `markOrderPaid` commits, `enqueueOrderNotifications()` inserts two idempotent rows (`email` and `whatsapp`) and triggers one best-effort non-blocking drain (`setImmediate`). Payment confirmation **never** fails or rolls back if SMTP/WhatsApp fails.
- **Duplicate prevention:** `UNIQUE KEY uq_outbox_order_channel_event (order_id, channel, event_type)` prevents duplicate confirmation messages even when webhooks or verify requests repeat.

## 2. Retry Policy & Crash Recovery

- **Status lifecycle:** `pending` → `processing` → `sent` | `skipped` | `failed`.
- **Bounded exponential backoff:** `1m`, `5m`, `15m`, `60m`, `120m` (up to `max_attempts = 5`).
- **Unconfigured providers:** Marked `skipped` immediately so the outbox does not loop indefinitely when SMTP or WhatsApp env vars are intentionally absent.
- **Interrupted process recovery:** On every run, any row stuck in `processing` for more than `10 minutes` is automatically reclaimed to `pending` (or `failed` if `attempts >= max_attempts`).
- **PII & secret redaction:** `last_error` strips email addresses and 10–15 digit phone numbers; structured logs contain only `orderCode`, `channel`, `attempt`, and sanitized error codes.

## 3. Hostinger Cron Job Configuration

In **Hostinger hPanel → Advanced → Cron Jobs**:

- **Schedule:** Every 5 minutes (`*/5 * * * *`)
- **Command:**
  ```bash
  cd /path/to/your/app/server && npm run notifications:process
  ```
  *(Optional env override: `OUTBOX_BATCH_LIMIT=20`.)*

The script (`server/scripts/processNotifications.js`) processes due rows safely using `SELECT ... FOR UPDATE`, logs summary counts, closes the DB pool, and exits cleanly (`0`). Overlapping cron invocations cannot claim the same rows.

## 4. Admin Inspection Endpoints (JWT Required)

- `GET /api/admin/notifications/status` — returns aggregate counts `{ pending, processing, sent, failed, skipped }` (no customer PII).
- `POST /api/admin/notifications/process` — manually triggers one bounded drain (`limit` up to `50`).

## 5. Automated Verification

Verified in `server/tests/security-unit.test.js` (`21/21` checks across upload & outbox):
- Duplicate enqueue produces exactly 2 rows (`email` + `whatsapp`).
- Provider failure schedules retry and redacts email from `last_error`.
- Unconfigured WhatsApp provider transitions cleanly to `skipped`.
- Notification failure never alters `orders.payment_status`.
- Retry delivers once and subsequent drains send `0` duplicates.
- Exhausted retries (`5/5`) transition permanently to `failed`.
- Interrupted `processing` row (`> 10 min`) is reclaimed and delivered.
