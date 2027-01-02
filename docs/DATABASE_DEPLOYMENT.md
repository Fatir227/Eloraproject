# ELARA by Pragati — Database Deployment Guide (Hostinger MySQL / MariaDB)

## 1. Driver & Compatibility

- Uses the existing **`mysql2/promise`** driver — no additional database driver is required.
- Hostinger provides **MySQL-compatible MariaDB**. The schema in `server/schema.sql` uses standard `InnoDB`, `utf8mb4`, `DECIMAL(10, 2)`, `ENUM`, `TIMESTAMP`, `FOREIGN KEY`, and `JSON` (aliased in MariaDB ≥ 10.2.7 to `LONGTEXT` with `json_valid`).
- Local development verified on database version `26.10.0`.
- `server/db.js` supports **either**:
  1. `DATABASE_URL` (`mysql://user:password@host:3306/database_name`) — takes priority when set.
  2. Individual variables (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`).
- **Hostinger hostname note:** When your Node.js app and database run on the same Hostinger account, prefer **`127.0.0.1`** instead of `localhost` (avoids Unix socket mismatch issues on some environments). Check the exact database host shown in **Hostinger hPanel → Databases → Management**.

## 2. Connection Pool Configuration

| Setting | Default | Notes |
| --- | --- | --- |
| `DB_CONNECTION_LIMIT` | `5` | Tuned for Hostinger shared hosting (max enforced: `20`). |
| `queueLimit` | `50` | Bounds waiting queries during traffic bursts. |
| `DB_CONNECT_TIMEOUT_MS` | `10000` | Prevents hanging connections on transient outages. |
| `charset` | `utf8mb4` | Preserves `₹` symbol, Unicode names, and emojis. |
| `multipleStatements` | `false` | Hardens against stacked SQL injection. |
| `enableKeepAlive` | `true` | Keeps pooled connections healthy across idle periods. |
| `DB_SSL` | `false` | Set `true` only if an external managed DB requires TLS. |

Graceful shutdown (`SIGTERM` / `SIGINT`) closes the HTTP server and calls `closePool()`.

## 3. Tables & Indexes (15 Tables)

Tables: `categories`, `products`, `product_variants`, `users`, `addresses`, `wishlist`, `orders`, `order_items`, `payments`, `coupons`, `reviews`, `admin`, `password_resets`, `content_blocks`, `notification_outbox`.

Key indexes for 500+ products and <50 orders/day (scaling easily well beyond):
- `products`: `uq_products_slug`, `idx_products_active_cat (active, category_id)`
- `product_variants`: `uq_product_variant (product_id, variant_key)`
- `orders`: `order_code UNIQUE`, `uq_orders_receipt_token_hash (receipt_token_hash)`, `idx_orders_user (user_id)`, `idx_orders_razorpay (razorpay_order_id)`, `idx_orders_pay_created (payment_status, created_at)`, `idx_orders_status (status)`
- `payments`: `uq_payment_id (razorpay_payment_id)`, `idx_payments_order (order_id)`
- `notification_outbox`: `uq_outbox_order_channel_event (order_id, channel, event_type)`, `idx_outbox_due (status, next_attempt_at)`
- `reviews`: `idx_reviews_approved_prod (approved, product_id)`
- `addresses`: `idx_addresses_user (user_id)`
- `wishlist`: `PRIMARY KEY (user_id, product_id)`
- `password_resets`: `idx_token_hash (token_hash)`

### Legacy Order Compatibility (Receipt Tokens)

Existing orders created before the receipt-token migration retain `receipt_token_hash = NULL`. No rows are deleted or overwritten. Those legacy orders remain accessible to their owning authenticated customer and to the admin; anonymous lookup by order code alone is rejected (`401`).

## 4. Safe, Repeatable Migration Procedure

`server/migrate.js` **never drops tables, columns, or rows**:
1. Strips SQL `--` comments from `server/schema.sql` before splitting so `categories` is created before `products` (verified on a brand-new empty database).
2. Runs `CREATE TABLE IF NOT EXISTS` for all 14 tables.
3. Checks `information_schema.COLUMNS` and `information_schema.STATISTICS` before adding any missing column or index.
4. Safely widens ENUMs and populates missing product slugs.

### First-Time Setup on Hostinger

1. Create a MySQL/MariaDB database and user in **hPanel → Databases → Management**.
2. Set `DATABASE_URL` (or `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`) in the Node.js app environment variables.
3. Run the migration:
   ```bash
   cd server
   npm run migrate
   ```
4. Seed initial categories, admin account, catalogue (`server/catalogue.json`), and coupons **once**:
   ```bash
   ADMIN_EMAIL="owner@yourdomain.com" ADMIN_PASSWORD="<strong-password>" npm run seed
   ```
   *(Remove `ADMIN_PASSWORD` from runtime environment variables after initial seeding if desired.)*
5. For every subsequent deploy, run only `npm run migrate` (already safe to repeat).

## 5. Transaction & Race-Condition Safety

- `markOrderPaid` runs inside a single MySQL transaction with `SELECT * FROM orders WHERE id = ? FOR UPDATE`.
- Stock deductions use `UPDATE product_variants SET stock = stock - ? WHERE id = ? AND product_id = ? AND stock >= ?`, rejecting oversells with `409` and rolling back automatically.
- Repeat verifications / duplicate webhooks return `newlyPaid: false` without decrementing stock a second time.
- A second distinct `razorpay_payment_id` against an already-paid order is recorded as `status = 'duplicate'` and returns `409` for manual refund review.

## 6. Backup & Restore Procedure

### Before Every Schema Update or Production Release
1. In **hPanel → Databases → phpMyAdmin → Export** (or via SSH `mysqldump`):
   ```bash
   mysqldump -h 127.0.0.1 -u <db_user> -p --single-transaction --routines --triggers <db_name> > elara_backup_$(date +%Y%m%d_%H%M).sql
   ```
2. Store the backup securely off-server (never commit `.sql` dumps to Git).
3. Test restores periodically on a staging/local database before trusting a backup.

### Restore Procedure (if rollback required)
```bash
mysql -h 127.0.0.1 -u <db_user> -p <db_name> < elara_backup_YYYYMMDD_HHMM.sql
```

## 7. Verified Checks

- Clean empty temporary database created, migrated via `DATABASE_URL`: **14/14 tables** and all new indexes created cleanly.
- Re-running `migrate()` on populated schema: **PASS** (zero errors, zero data loss).
- Transaction rollback test when stock guard rejects an order: order stayed `pending`, `razorpay_payment_id` stayed `null`, and stock remained untouched.
- Note: MariaDB-specific execution should be verified once on the actual Hostinger database instance during staging setup.
