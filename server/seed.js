import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pool from './db.js';
import { migrate } from './migrate.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CATEGORIES = ['necklace', 'earrings', 'hair', 'bracelets'];

const SEED_COUPONS = [
  { code: 'ELARA10', discount_type: 'percent', value: 10, min_subtotal: 0, max_discount: 400 },
  { code: 'FIRST150', discount_type: 'flat', value: 150, min_subtotal: 999, max_discount: 150 },
  { code: 'FESTIVE20', discount_type: 'percent', value: 20, min_subtotal: 1499, max_discount: 600 },
];

async function seedCatalogue() {
  const file = path.join(__dirname, 'catalogue.json');
  if (!fs.existsSync(file)) {
    console.log('catalogue.json not found — skipping product import.');
    return;
  }
  const products = JSON.parse(fs.readFileSync(file, 'utf8'));
  const [cats] = await pool.query('SELECT id, LOWER(name) AS name FROM categories');
  const catId = new Map(cats.map((c) => [c.name, c.id]));

  let inserted = 0;
  for (const p of products) {
    const categoryId = catId.get(String(p.category).toLowerCase());
    if (!categoryId) continue;
    const variants = Array.isArray(p.variants) ? p.variants : [];
    const stock = variants.reduce((s, v) => s + Number(v.stock || 0), 0);
    const [existing] = await pool.query('SELECT id FROM products WHERE slug = ? LIMIT 1', [p.slug]);
    let productId;
    if (existing[0]) {
      productId = existing[0].id;
    } else {
      const [res] = await pool.query(
        `INSERT INTO products
          (slug, sku, name, title, price, mrp, category_id, description, image, badge, rating, review_count,
           seasonal_edits, gallery, specs, stock, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          p.slug,
          p.sku || null,
          p.shortName || p.name,
          p.name,
          Number(p.price) || 0,
          Number(p.mrp) || Number(p.price) || 0,
          categoryId,
          p.description || '',
          p.image || null,
          p.badge || null,
          Number(p.rating) || 5,
          Number(p.reviewCount) || 0,
          Array.isArray(p.seasonalEdits) ? p.seasonalEdits.join(',') : null,
          JSON.stringify(Array.isArray(p.gallery) ? p.gallery : []),
          JSON.stringify(p.specs && typeof p.specs === 'object' ? p.specs : {}),
          stock,
        ]
      );
      productId = res.insertId;
      inserted += 1;
    }

    // Add any missing variants without overwriting stock changed in the admin panel.
    for (let i = 0; i < variants.length; i += 1) {
      const v = variants[i];
      await pool.query(
        `INSERT IGNORE INTO product_variants (product_id, variant_key, name, color, price_delta, stock, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [productId, v.id, v.name, v.color || null, Number(v.priceDelta) || 0, Number(v.stock) || 0, i]
      );
    }
  }
  console.log(`Catalogue: ${inserted} new product(s) imported, ${products.length} total in catalogue.`);
}

async function seed() {
  await migrate({ quiet: true });

  for (const name of CATEGORIES) {
    await pool.query('INSERT IGNORE INTO categories (name) VALUES (?)', [name]);
  }

  // Single admin account — credentials come from the environment only.
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '');
  if (!email || password.length < 6) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD (min 6 chars) must be set in the server environment before seeding.');
  }
  const [existing] = await pool.query('SELECT id FROM admin LIMIT 1');
  if (existing.length === 0) {
    const hash = await bcrypt.hash(password, 10);
    await pool.query('INSERT INTO admin (email, password_hash) VALUES (?, ?)', [email, hash]);
    console.log(`Seeded single admin account: ${email}`);
  } else {
    console.log('Admin account already exists — skipped.');
  }

  // Initial content blocks
  const [hero] = await pool.query("SELECT id FROM content_blocks WHERE type = 'hero' LIMIT 1");
  if (hero.length === 0) {
    await pool.query("INSERT INTO content_blocks (type, title, subtext) VALUES ('hero', ?, ?)", [
      'Elara by Pragati',
      'A Touch of Grace in Every Piece',
    ]);
  }
  for (const slot of ['about', 'footer']) {
    const type = `general:${slot}`;
    const [row] = await pool.query('SELECT id FROM content_blocks WHERE type = ? LIMIT 1', [type]);
    if (row.length === 0) {
      await pool.query('INSERT INTO content_blocks (type, title) VALUES (?, ?)', [type, slot]);
    }
  }

  await seedCatalogue();

  for (const c of SEED_COUPONS) {
    await pool.query(
      'INSERT IGNORE INTO coupons (code, discount_type, value, min_subtotal, max_discount, active) VALUES (?, ?, ?, ?, ?, 1)',
      [c.code, c.discount_type, c.value, c.min_subtotal, c.max_discount]
    );
  }

  console.log('Seed complete.');
  await pool.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
