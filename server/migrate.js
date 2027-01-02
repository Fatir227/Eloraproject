// Safe, repeatable database migration.
// Creates missing tables, adds missing columns/indexes and widens ENUMs.
// It never drops tables, columns or rows.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pool from './db.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function columnExists(table, column) {
  const [rows] = await pool.query(
    'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1',
    [table, column]
  );
  return rows.length > 0;
}

async function indexExists(table, indexName) {
  const [rows] = await pool.query(
    'SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1',
    [table, indexName]
  );
  return rows.length > 0;
}

async function ensureColumn(table, column, ddl) {
  if (await columnExists(table, column)) return false;
  await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${ddl}`);
  console.log(`  + ${table}.${column}`);
  return true;
}

async function ensureIndex(table, indexName, ddl) {
  if (await indexExists(table, indexName)) return false;
  await pool.query(`ALTER TABLE \`${table}\` ADD ${ddl}`);
  console.log(`  + index ${table}.${indexName}`);
  return true;
}

function slugify(value, id) {
  const base = String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'product'}-${id}`;
}

export async function migrate({ quiet = false } = {}) {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const statements = schema
    .replace(/^\s*--.*$/gm, '')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  // CREATE TABLE IF NOT EXISTS first (keeps existing tables and data)
  for (const sql of statements) {
    if (/^CREATE TABLE/i.test(sql)) await pool.query(sql);
  }

  // Upgrade older tables that were created before this schema version.
  await ensureColumn('products', 'slug', 'VARCHAR(191) DEFAULT NULL');
  await ensureColumn('products', 'sku', 'VARCHAR(64) DEFAULT NULL');
  await ensureColumn('products', 'mrp', 'DECIMAL(10, 2) NOT NULL DEFAULT 0.00');
  await ensureColumn('products', 'badge', 'VARCHAR(40) DEFAULT NULL');
  await ensureColumn('products', 'rating', 'DECIMAL(2, 1) NOT NULL DEFAULT 5.0');
  await ensureColumn('products', 'review_count', 'INT UNSIGNED NOT NULL DEFAULT 0');
  await ensureColumn('products', 'seasonal_edits', 'VARCHAR(191) DEFAULT NULL');
  await ensureColumn('products', 'gallery', 'JSON DEFAULT NULL');
  await ensureColumn('products', 'specs', 'JSON DEFAULT NULL');
  await ensureColumn('products', 'active', 'TINYINT(1) NOT NULL DEFAULT 1');
  await pool.query('ALTER TABLE products MODIFY COLUMN image VARCHAR(512) DEFAULT NULL');

  // Fill slugs for rows created before the slug column existed, then make it unique.
  const [missingSlugs] = await pool.query('SELECT id, name FROM products WHERE slug IS NULL OR slug = ""');
  for (const row of missingSlugs) {
    await pool.query('UPDATE products SET slug = ? WHERE id = ?', [slugify(row.name, row.id), row.id]);
  }
  await pool.query('ALTER TABLE products MODIFY COLUMN slug VARCHAR(191) NOT NULL');
  await ensureIndex('products', 'uq_products_slug', 'UNIQUE KEY uq_products_slug (slug)');

  await ensureColumn('users', 'phone', 'VARCHAR(20) DEFAULT NULL');
  await pool.query('ALTER TABLE categories MODIFY COLUMN cover_image VARCHAR(512) DEFAULT NULL');
  await pool.query('ALTER TABLE content_blocks MODIFY COLUMN image VARCHAR(512) DEFAULT NULL');

  await ensureColumn('orders', 'user_id', 'INT UNSIGNED DEFAULT NULL');
  await ensureColumn('orders', 'subtotal', 'DECIMAL(10, 2) NOT NULL DEFAULT 0.00');
  await ensureColumn('orders', 'discount', 'DECIMAL(10, 2) NOT NULL DEFAULT 0.00');
  await ensureColumn('orders', 'shipping_method', "ENUM('standard', 'pickup') NOT NULL DEFAULT 'standard'");
  await ensureColumn('orders', 'shipping_cost', 'DECIMAL(10, 2) NOT NULL DEFAULT 0.00');
  await ensureColumn('orders', 'coupon_code', 'VARCHAR(64) DEFAULT NULL');
  await ensureColumn('orders', 'currency', "CHAR(3) NOT NULL DEFAULT 'INR'");
  await ensureColumn('orders', 'payment_method', 'VARCHAR(32) DEFAULT NULL');
  await ensureColumn('orders', 'receipt_token_hash', 'CHAR(64) DEFAULT NULL');
  await ensureColumn('orders', 'receipt_token_expires_at', 'DATETIME DEFAULT NULL');
  await ensureColumn('orders', 'receipt_token_revoked_at', 'DATETIME DEFAULT NULL');
  await ensureColumn('orders', 'gift_note', 'VARCHAR(255) DEFAULT NULL');
  await ensureColumn('orders', 'updated_at', 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');
  await ensureIndex('orders', 'uq_orders_receipt_token_hash', 'UNIQUE KEY uq_orders_receipt_token_hash (receipt_token_hash)');
  await ensureIndex('orders', 'idx_orders_user', 'INDEX idx_orders_user (user_id)');
  await ensureIndex('orders', 'idx_orders_razorpay', 'INDEX idx_orders_razorpay (razorpay_order_id)');
  await pool.query(
    "ALTER TABLE orders MODIFY COLUMN payment_status ENUM('pending', 'paid', 'failed', 'cancelled') NOT NULL DEFAULT 'pending'"
  );
  await pool.query(
    "ALTER TABLE orders MODIFY COLUMN status ENUM('new', 'processing', 'shipped', 'delivered', 'cancelled') NOT NULL DEFAULT 'new'"
  );

  await ensureColumn('order_items', 'variant_id', 'INT UNSIGNED DEFAULT NULL');
  await ensureColumn('order_items', 'product_name', 'VARCHAR(191) DEFAULT NULL');
  await ensureColumn('order_items', 'variant_name', 'VARCHAR(191) DEFAULT NULL');
  await ensureColumn('order_items', 'sku', 'VARCHAR(64) DEFAULT NULL');
  await ensureColumn('order_items', 'product_image', 'VARCHAR(512) DEFAULT NULL');

  await ensureColumn('coupons', 'min_subtotal', 'DECIMAL(10, 2) NOT NULL DEFAULT 0.00');
  await ensureColumn('coupons', 'max_discount', 'DECIMAL(10, 2) DEFAULT NULL');

  // Performance indexes for 500+ products, admin dashboard, and moderation queries.
  await ensureIndex('products', 'idx_products_active_cat', 'INDEX idx_products_active_cat (active, category_id)');
  await ensureIndex('orders', 'idx_orders_pay_created', 'INDEX idx_orders_pay_created (payment_status, created_at)');
  await ensureIndex('orders', 'idx_orders_status', 'INDEX idx_orders_status (status)');
  await ensureIndex('reviews', 'idx_reviews_approved_prod', 'INDEX idx_reviews_approved_prod (approved, product_id)');

  // Any remaining CREATE TABLE statements (safety for schema additions).
  for (const sql of statements) {
    if (!/^CREATE TABLE/i.test(sql)) await pool.query(sql);
  }
  if (!quiet) console.log('Migration complete.');
  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  migrate()
    .then(() => pool.end())
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
