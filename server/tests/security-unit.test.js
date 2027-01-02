// Unit & reliability tests for:
// - Phase 2: Magic-byte image upload validation (JPEG, PNG, WebP, spoofed MIME, traversal, oversized, malformed)
// - Phase 4: Durable MySQL notification outbox (idempotency, retry, exhaustion, interruption recovery, skip)
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import pool, { closePool } from '../db.js';
import {
  MAX_UPLOAD_BYTES,
  UPLOADS_DIR,
  detectImageType,
  saveUpload,
  validateUploadBuffer,
} from '../services/storage.js';
import {
  enqueueOrderNotifications,
  processNotificationOutbox,
} from '../services/outbox.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) {
    passed += 1;
    console.log(`  ok   ${name}`);
  } else {
    failed += 1;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function expectThrows(name, fn) {
  try {
    fn();
    check(name, false, 'did not throw');
  } catch {
    check(name, true);
  }
}

// Minimal valid magic-byte fixtures
const VALID_JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), Buffer.from('JFIF\x00\x01\x01\x00\x00\x01')]);
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
]);
const VALID_WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0x10, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP'),
  Buffer.from('VP8 '),
  Buffer.alloc(8),
]);

async function main() {
  console.log('\nImage Upload Security');
  check('detects valid JPEG', detectImageType(VALID_JPEG) === 'image/jpeg');
  check('detects valid PNG', detectImageType(VALID_PNG) === 'image/png');
  check('detects valid WebP', detectImageType(VALID_WEBP) === 'image/webp');

  const okJpg = validateUploadBuffer({ buffer: VALID_JPEG, mimetype: 'image/jpeg', originalname: 'ring.jpg' });
  const okPng = validateUploadBuffer({ buffer: VALID_PNG, mimetype: 'image/png', originalname: 'earring.png' });
  const okWebp = validateUploadBuffer({ buffer: VALID_WEBP, mimetype: 'image/webp', originalname: 'bangle.webp' });
  check('accepts valid JPEG, PNG, and WebP', okJpg.ext === '.jpg' && okPng.ext === '.png' && okWebp.ext === '.webp');

  expectThrows('rejects fake MIME (HTML script declared as image/jpeg)', () =>
    validateUploadBuffer({ buffer: Buffer.from('<script>alert(1)</script>'), mimetype: 'image/jpeg', originalname: 'x.jpg' })
  );
  expectThrows('rejects mismatched MIME (PNG bytes declared as image/jpeg)', () =>
    validateUploadBuffer({ buffer: VALID_PNG, mimetype: 'image/jpeg', originalname: 'x.jpg' })
  );
  expectThrows('rejects invalid file signature', () =>
    validateUploadBuffer({ buffer: Buffer.from('NOT_AN_IMAGE_AT_ALL_1234567890'), mimetype: 'image/png', originalname: 'x.png' })
  );
  expectThrows('rejects oversized image (>5MB)', () =>
    validateUploadBuffer({ buffer: Buffer.concat([VALID_JPEG, Buffer.alloc(MAX_UPLOAD_BYTES)]), mimetype: 'image/jpeg', originalname: 'big.jpg' })
  );
  expectThrows('rejects malformed truncated PNG header', () =>
    validateUploadBuffer({ buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]), mimetype: 'image/png', originalname: 'bad.png' })
  );
  expectThrows('rejects path traversal filename (../)', () =>
    validateUploadBuffer({ buffer: VALID_JPEG, mimetype: 'image/jpeg', originalname: '../../evil.jpg' })
  );
  expectThrows('rejects path traversal filename (backslash)', () =>
    validateUploadBuffer({ buffer: VALID_JPEG, mimetype: 'image/jpeg', originalname: 'dir\\evil.jpg' })
  );
  expectThrows('rejects unsupported extension (.php)', () =>
    validateUploadBuffer({ buffer: VALID_JPEG, mimetype: 'image/jpeg', originalname: 'shell.php' })
  );
  expectThrows('rejects unsupported extension (.svg)', () =>
    validateUploadBuffer({ buffer: Buffer.from('<svg></svg>'), mimetype: 'image/svg+xml', originalname: 'icon.svg' })
  );

  // Duplicate filename produces distinct random server filenames
  const origCloud = process.env.CLOUDINARY_URL;
  delete process.env.CLOUDINARY_URL;
  const saved1 = await saveUpload({ buffer: VALID_PNG, mimetype: 'image/png', originalname: 'same.png' });
  const saved2 = await saveUpload({ buffer: VALID_PNG, mimetype: 'image/png', originalname: 'same.png' });
  check('duplicate original filenames generate distinct random filenames', saved1.url !== saved2.url && saved1.url.endsWith('.png'));
  for (const s of [saved1, saved2]) {
    const f = path.join(UPLOADS_DIR, path.basename(s.url));
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
  if (origCloud) process.env.CLOUDINARY_URL = origCloud;

  console.log('\nNotification Outbox Reliability');
  const runTag = Date.now().toString(36);
  const [ordIns] = await pool.query(
    `INSERT INTO orders (order_code, customer_name, customer_phone, customer_email, address, amount, payment_status, status)
     VALUES (?, 'Outbox Test', '9999999999', 'outbox@example.com', 'Test Addr', 500, 'paid', 'new')`,
    [`ELR-OB-${runTag}`]
  );
  const testOrderId = ordIns.insertId;
  const testOrderCode = `ELR-OB-${runTag}`;

  try {
    // 1. Duplicate enqueue prevention
    await enqueueOrderNotifications(testOrderId, testOrderCode);
    await enqueueOrderNotifications(testOrderId, testOrderCode);
    const [rowsInit] = await pool.query('SELECT * FROM notification_outbox WHERE order_id = ?', [testOrderId]);
    check('duplicate enqueue creates exactly 2 rows (email + whatsapp)', rowsInit.length === 2);

    // 2. Provider failure schedules retry without changing order payment_status
    const failStats = await processNotificationOutbox({
      limit: 10,
      providers: {
        sendEmail: async () => { throw new Error('SMTP timeout for outbox@example.com'); },
        sendWhatsApp: async () => ({ sent: false, reason: 'whatsapp_not_configured' }),
      },
    });
    const [[emailAfterFail]] = await pool.query("SELECT * FROM notification_outbox WHERE order_id = ? AND channel = 'email'", [testOrderId]);
    const [[waAfterSkip]] = await pool.query("SELECT * FROM notification_outbox WHERE order_id = ? AND channel = 'whatsapp'", [testOrderId]);
    const [[ordAfterFail]] = await pool.query('SELECT payment_status FROM orders WHERE id = ?', [testOrderId]);
    check('email failure schedules retry and redacts email from last_error', failStats.retried === 1 && emailAfterFail.status === 'pending' && emailAfterFail.attempts === 1 && !String(emailAfterFail.last_error).includes('outbox@example.com'));
    check('unconfigured whatsapp marked skipped cleanly', waAfterSkip.status === 'skipped');
    check('notification failure never changes order payment status', ordAfterFail.payment_status === 'paid');

    // 3. Retry after failure succeeds once and does not re-send
    await pool.query("UPDATE notification_outbox SET next_attempt_at = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE id = ?", [emailAfterFail.id]);
    let emailCallCount = 0;
    const retryOk = await processNotificationOutbox({
      limit: 10,
      providers: {
        sendEmail: async () => { emailCallCount += 1; return { sent: true }; },
        sendWhatsApp: async () => ({ sent: true }),
      },
    });
    const repeatDrain = await processNotificationOutbox({
      limit: 10,
      providers: { sendEmail: async () => { emailCallCount += 1; return { sent: true }; } },
    });
    const [[emailSent]] = await pool.query('SELECT status, sent_at FROM notification_outbox WHERE id = ?', [emailAfterFail.id]);
    check('retry succeeds once and subsequent runs prevent duplicates', retryOk.sent === 1 && repeatDrain.claimed === 0 && emailCallCount === 1 && emailSent.status === 'sent' && Boolean(emailSent.sent_at));

    // 4. Exhaustion test (attempts >= max_attempts -> permanently failed)
    await pool.query(
      `INSERT INTO notification_outbox (order_id, order_code, channel, event_type, status, attempts, max_attempts, next_attempt_at)
       VALUES (?, ?, 'email', 'exhaust_test', 'pending', 4, 5, DATE_SUB(NOW(), INTERVAL 1 MINUTE))`,
      [testOrderId, testOrderCode]
    );
    const exStats = await processNotificationOutbox({
      limit: 10,
      providers: { sendEmail: async () => { throw new Error('permanent failure'); } },
    });
    const [[exRow]] = await pool.query("SELECT status, attempts FROM notification_outbox WHERE order_id = ? AND event_type = 'exhaust_test'", [testOrderId]);
    check('exhausted retries transition to failed', exStats.failed === 1 && exRow.status === 'failed' && exRow.attempts === 5);

    // 5. Stuck "processing" recovery after simulated process interruption
    await pool.query(
      `INSERT INTO notification_outbox (order_id, order_code, channel, event_type, status, attempts, max_attempts, next_attempt_at, updated_at)
       VALUES (?, ?, 'email', 'crash_test', 'processing', 1, 5, DATE_SUB(NOW(), INTERVAL 15 MINUTE), DATE_SUB(NOW(), INTERVAL 15 MINUTE))`,
      [testOrderId, testOrderCode]
    );
    const recStats = await processNotificationOutbox({
      limit: 10,
      providers: { sendEmail: async () => ({ sent: true }) },
    });
    const [[recRow]] = await pool.query("SELECT status FROM notification_outbox WHERE order_id = ? AND event_type = 'crash_test'", [testOrderId]);
    check('interrupted processing row is recovered and delivered', recStats.sent === 1 && recRow.status === 'sent');
  } finally {
    await pool.query('DELETE FROM orders WHERE id = ?', [testOrderId]).catch(() => {});
    await closePool();
  }

  console.log(`\nUnit & Reliability: ${passed} passed, ${failed} failed`);
  if (failures.length) {
    failures.forEach((f) => console.log(` - ${f}`));
    process.exit(1);
  }
  process.exit(0);
}

main().catch(async (err) => {
  console.error(err);
  await closePool().catch(() => {});
  process.exit(1);
});
