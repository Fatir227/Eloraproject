import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pool from './db.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CATEGORIES = ['necklace', 'earrings', 'hair', 'bracelets'];

async function seed() {
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const statements = schema
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const sql of statements) {
    await pool.query(sql);
  }

  // Categories
  for (const name of CATEGORIES) {
    await pool.query('INSERT IGNORE INTO categories (name) VALUES (?)', [name]);
  }

  // Single admin account
  const email = (process.env.ADMIN_EMAIL || 'admin@elarabypragati.in').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'Admin@Elara';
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
    await pool.query(
      "INSERT INTO content_blocks (type, title, subtext) VALUES ('hero', ?, ?)",
      ['Elara by Pragati', 'A Touch of Grace in Every Piece']
    );
  }
  for (const slot of ['about', 'footer']) {
    const type = `general:${slot}`;
    const [row] = await pool.query('SELECT id FROM content_blocks WHERE type = ? LIMIT 1', [type]);
    if (row.length === 0) {
      await pool.query('INSERT INTO content_blocks (type, title) VALUES (?, ?)', [type, slot]);
    }
  }

  console.log('Seed complete.');
  await pool.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
