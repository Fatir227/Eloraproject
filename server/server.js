import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pool from './db.js';
import { requireAuth, requireUserAuth, signToken, signUserToken } from './middleware/auth.js';
import { createRazorpayOrder, verifyRazorpaySignature } from './services/razorpay.js';
import {
  isEmailConfigured,
  sendAdminPasswordResetEmail,
  sendOrderConfirmationEmail,
  sendOrderConfirmationWhatsApp,
} from './services/notifications.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.join(__dirname, 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const LOW_STOCK_THRESHOLD = 5;
const FLAT_SHIPPING_INR = 99;

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    cb(ok ? null : new Error('Only JPG, PNG, and WEBP images are allowed.'), ok);
  },
});

function deleteLocalUpload(imageUrl) {
  if (!imageUrl || !imageUrl.startsWith('/uploads/')) return;
  const full = path.join(UPLOADS_DIR, path.basename(imageUrl));
  if (fs.existsSync(full)) fs.unlink(full, () => {});
}

function isValidEmail(val) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val || '').trim());
}

function isValidPhone(val) {
  return /^\d{10}$/.test(String(val || '').replace(/\D/g, ''));
}

function generateOrderCode() {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `ELR-${stamp}-${rand}`;
}

async function computeCouponDiscount(code, subtotal, conn = pool) {
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) return { valid: false, discount: 0, coupon: null, message: 'Enter a coupon code.' };
  const [rows] = await conn.query('SELECT * FROM coupons WHERE UPPER(code) = ? LIMIT 1', [normalized]);
  const c = rows[0];
  if (!c || !c.active) return { valid: false, discount: 0, coupon: null, message: 'Coupon is invalid or inactive.' };
  if (c.expiry_date) {
    const today = new Date().toISOString().slice(0, 10);
    const exp = new Date(c.expiry_date).toISOString().slice(0, 10);
    if (exp < today) return { valid: false, discount: 0, coupon: null, message: 'Coupon has expired.' };
  }
  const raw = c.discount_type === 'percent' ? Math.round((subtotal * Number(c.value)) / 100) : Number(c.value);
  const discount = Math.min(subtotal, Math.max(0, Math.round(raw)));
  return { valid: true, discount, coupon: c, message: `${c.code} applied — you save INR ${discount.toLocaleString('en-IN')}.` };
}

const app = express();
app.set('trust proxy', 1);
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

// Rate limit checkout & verification endpoints
const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many order requests. Please wait a few minutes and try again.' },
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

/* =========================================================
 * PUBLIC STOREFRONT ROUTES (guest model — no auth required)
 * ======================================================= */

app.get('/api/categories', async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, name, cover_image FROM categories ORDER BY id ASC');
    return res.json({ categories: rows });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/products', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.id, p.name, p.title, p.price, p.category_id, c.name AS category,
             p.description, p.image, p.stock
      FROM products p
      JOIN categories c ON c.id = p.category_id
      ORDER BY p.id DESC
    `);
    return res.json({
      products: rows.map((r) => ({ ...r, image_url: r.image })),
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/coupons/validate', async (req, res, next) => {
  try {
    const subtotal = Math.max(0, Number(req.body.subtotal) || 0);
    const result = await computeCouponDiscount(req.body.code, subtotal);
    return res.status(result.valid ? 200 : 400).json(result);
  } catch (err) {
    return next(err);
  }
});

// Approved reviews only for storefront
app.get('/api/reviews', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, product_id, name, rating, text, created_at FROM reviews WHERE approved = 1 ORDER BY id DESC'
    );
    return res.json({ reviews: rows });
  } catch (err) {
    return next(err);
  }
});

// Guest review submission (starts pending: approved = 0)
app.post('/api/reviews', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const text = String(req.body.text || '').trim();
    const rating = Math.min(5, Math.max(1, Math.round(Number(req.body.rating) || 5)));
    const productId = req.body.product_id ? Number(req.body.product_id) : null;
    if (!name || name.length > 120) return res.status(400).json({ error: 'Valid name is required.' });
    if (!text || text.length > 1500) return res.status(400).json({ error: 'Review text is required (max 1500 chars).' });
    await pool.query(
      'INSERT INTO reviews (product_id, name, rating, text, approved) VALUES (?, ?, ?, ?, 0)',
      [Number.isInteger(productId) ? productId : null, name, rating, text]
    );
    return res.status(201).json({ ok: true, message: 'Thank you — your review is awaiting approval.' });
  } catch (err) {
    return next(err);
  }
});

async function loadContentPayload() {
  const [blocks] = await pool.query('SELECT id, type, image, title, subtext, link FROM content_blocks ORDER BY id ASC');
  const [cats] = await pool.query('SELECT id, name, cover_image FROM categories ORDER BY id ASC');
  const hero = blocks.find((b) => b.type === 'hero') || { title: '', subtext: '', image: null };
  const banners = blocks.filter((b) => b.type === 'banner').map((b) => ({
    id: b.id,
    image_url: b.image,
    image: b.image,
    link_url: b.link,
    link: b.link,
  }));
  const categoryCovers = cats.map((c) => ({
    id: c.id,
    category: c.name,
    image_url: c.cover_image,
    cover_image: c.cover_image,
  }));
  const general = ['about', 'footer'].map((slot) => {
    const b = blocks.find((x) => x.type === `general:${slot}`);
    return { slot, image_url: b?.image || null, image: b?.image || null };
  });
  return {
    hero: { title: hero.title, subtitle: hero.subtext, subtext: hero.subtext, image_url: hero.image, image: hero.image },
    banners,
    categoryCovers,
    general,
    blocks,
  };
}

app.get('/api/content', async (_req, res, next) => {
  try {
    return res.json(await loadContentPayload());
  } catch (err) {
    return next(err);
  }
});

/* ---------------------------------------------------------
 * GUEST CHECKOUT: POST /api/orders -> Razorpay order creation
 * Recomputes amount strictly from DB prices (never trusts client total).
 * ------------------------------------------------------- */
app.post('/api/orders', orderLimiter, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const customerName = String(req.body.customer?.name || req.body.customer_name || '').trim();
    const customerEmail = String(req.body.customer?.email || req.body.customer_email || '').trim().toLowerCase();
    const customerPhone = String(req.body.customer?.phone || req.body.customer_phone || '').replace(/\D/g, '');
    const addressRaw = req.body.address || '';
    const address =
      typeof addressRaw === 'string'
        ? addressRaw.trim()
        : [
            addressRaw.line1,
            addressRaw.line2,
            `${addressRaw.city || ''}, ${addressRaw.state || ''} - ${addressRaw.pincode || ''}`,
          ]
            .filter(Boolean)
            .join(', ')
            .trim();
    const itemsInput = Array.isArray(req.body.items) ? req.body.items : [];
    const shippingMethod = req.body.shippingMethod === 'pickup' ? 'pickup' : 'standard';
    const couponCode = String(req.body.couponCode || '').trim();

    if (!customerName) return res.status(400).json({ error: 'Customer name is required.' });
    if (!isValidEmail(customerEmail)) return res.status(400).json({ error: 'Valid email address is required.' });
    if (!isValidPhone(customerPhone)) return res.status(400).json({ error: 'Valid 10-digit phone number is required.' });
    if (!address) return res.status(400).json({ error: 'Delivery address is required.' });
    if (itemsInput.length === 0) return res.status(400).json({ error: 'Cart is empty.' });

    await conn.beginTransaction();

    let subtotal = 0;
    const resolvedItems = [];

    for (const item of itemsInput) {
      const productId = Number(item.product_id ?? item.productId);
      const quantity = Number(item.quantity);
      if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity <= 0 || quantity > 50) {
        await conn.rollback();
        return res.status(400).json({ error: 'Invalid cart item quantity or product ID.' });
      }
      const [rows] = await conn.query('SELECT id, name, title, price, stock FROM products WHERE id = ? LIMIT 1', [productId]);
      const product = rows[0];
      if (!product) {
        await conn.rollback();
        return res.status(404).json({ error: `Product #${productId} not found.` });
      }
      if (Number(product.stock) < quantity) {
        await conn.rollback();
        return res.status(409).json({ error: `Insufficient stock for ${product.name}.` });
      }
      const unitPrice = Number(product.price);
      subtotal += unitPrice * quantity;
      resolvedItems.push({
        product_id: product.id,
        name: product.name,
        quantity,
        price_at_purchase: unitPrice,
      });
    }

    let discount = 0;
    if (couponCode) {
      const couponRes = await computeCouponDiscount(couponCode, subtotal, conn);
      if (!couponRes.valid) {
        await conn.rollback();
        return res.status(400).json({ error: couponRes.message });
      }
      discount = couponRes.discount;
    }

    const shippingCost = shippingMethod === 'pickup' ? 0 : FLAT_SHIPPING_INR;
    const finalAmount = Math.max(0, subtotal - discount) + shippingCost;
    if (finalAmount <= 0) {
      await conn.rollback();
      return res.status(400).json({ error: 'Order total must be greater than zero.' });
    }

    const orderCode = generateOrderCode();
    const { order: rzpOrder, keyId } = await createRazorpayOrder({ amountInINR: finalAmount, receipt: orderCode });

    const [insertOrder] = await conn.query(
      `INSERT INTO orders
        (order_code, customer_name, customer_phone, customer_email, address, amount, payment_status, razorpay_order_id, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, 'new')`,
      [orderCode, customerName, customerPhone, customerEmail, address, finalAmount, rzpOrder.id]
    );
    const orderId = insertOrder.insertId;

    for (const ri of resolvedItems) {
      await conn.query(
        'INSERT INTO order_items (order_id, product_id, quantity, price_at_purchase) VALUES (?, ?, ?, ?)',
        [orderId, ri.product_id, ri.quantity, ri.price_at_purchase]
      );
    }

    await conn.commit();

    return res.status(201).json({
      orderId,
      orderCode,
      subtotal,
      discount,
      shippingCost,
      amount: finalAmount,
      currency: 'INR',
      razorpayOrderId: rzpOrder.id,
      razorpayKeyId: keyId, // public key ONLY — never expose key_secret
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    conn.release();
  }
});

/* ---------------------------------------------------------
 * PAYMENT VERIFICATION: POST /api/orders/verify
 * Verifies HMAC-SHA256 signature, marks paid, decrements stock,
 * and triggers email + WhatsApp confirmation.
 * ------------------------------------------------------- */
app.post('/api/orders/verify', orderLimiter, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const razorpayOrderId = String(req.body.razorpay_order_id || '').trim();
    const razorpayPaymentId = String(req.body.razorpay_payment_id || '').trim();
    const razorpaySignature = String(req.body.razorpay_signature || '').trim();

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({ error: 'Missing Razorpay verification fields.' });
    }

    const valid = verifyRazorpaySignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature });
    if (!valid) {
      await pool.query("UPDATE orders SET payment_status = 'failed' WHERE razorpay_order_id = ? AND payment_status = 'pending'", [
        razorpayOrderId,
      ]);
      return res.status(400).json({ error: 'Payment signature verification failed.' });
    }

    await conn.beginTransaction();

    const [orders] = await conn.query('SELECT * FROM orders WHERE razorpay_order_id = ? FOR UPDATE', [razorpayOrderId]);
    const order = orders[0];
    if (!order) {
      await conn.rollback();
      return res.status(404).json({ error: 'Order not found for this Razorpay order ID.' });
    }

    const [items] = await conn.query(
      `SELECT oi.product_id, oi.quantity, oi.price_at_purchase, p.name, p.image
       FROM order_items oi
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ?`,
      [order.id]
    );

    if (order.payment_status !== 'paid') {
      await conn.query(
        "UPDATE orders SET payment_status = 'paid', razorpay_payment_id = ? WHERE id = ?",
        [razorpayPaymentId, order.id]
      );
      for (const item of items) {
        if (item.product_id) {
          await conn.query(
            'UPDATE products SET stock = GREATEST(0, stock - ?) WHERE id = ?',
            [item.quantity, item.product_id]
          );
        }
      }
      order.payment_status = 'paid';
      order.razorpay_payment_id = razorpayPaymentId;
    }

    await conn.commit();

    // Non-blocking confirmation notifications
    Promise.allSettled([
      sendOrderConfirmationEmail(order, items),
      sendOrderConfirmationWhatsApp(order),
    ]).then((results) => {
      results.forEach((r) => {
        if (r.status === 'rejected') console.error('Notification error:', r.reason?.message || r.reason);
      });
    });

    return res.json({
      verified: true,
      order: {
        id: order.order_code,
        orderCode: order.order_code,
        customer: {
          name: order.customer_name,
          email: order.customer_email,
          phone: order.customer_phone,
        },
        address: order.address,
        amount: Number(order.amount),
        paymentStatus: order.payment_status,
        razorpayPaymentId: order.razorpay_payment_id,
        status: order.status,
        createdAt: order.created_at,
        items: items.map((i) => ({
          productId: i.product_id,
          name: i.name || `Product #${i.product_id}`,
          image: i.image || '',
          quantity: i.quantity,
          price: Number(i.price_at_purchase),
        })),
      },
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    conn.release();
  }
});

/* =========================================================
 * STOREFRONT USER AUTH (register / login, bcrypt hashed passwords)
 * ======================================================= */

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait a few minutes and try again.' },
});

app.post('/api/users/register', authLimiter, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!name || name.length > 120) return res.status(400).json({ error: 'Valid name is required.' });
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email address is required.' });
    if (password.length < 6 || password.length > 100) {
      return res.status(400).json({ error: 'Password must be 6 to 100 characters.' });
    }
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existing[0]) return res.status(409).json({ error: 'An account with this email already exists.' });
    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
      [name, email, passwordHash]
    );
    const user = { id: result.insertId, name, email };
    return res.status(201).json({ token: signUserToken(user), user });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'An account with this email already exists.' });
    return next(err);
  }
});

app.post('/api/users/login', authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
    const [rows] = await pool.query('SELECT id, name, email, password_hash FROM users WHERE email = ? LIMIT 1', [email]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    return res.json({ token: signUserToken(user), user: { id: user.id, name: user.name, email: user.email } });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/users/me', requireUserAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, name, email FROM users WHERE id = ? LIMIT 1', [req.user.id]);
    if (!rows[0]) return res.status(401).json({ error: 'Account not found.' });
    return res.json({ user: rows[0] });
  } catch (err) {
    return next(err);
  }
});

/* =========================================================
 * PROTECTED ADMIN ROUTES (single admin JWT auth only)
 * ======================================================= */

app.post('/api/admin/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
    const [rows] = await pool.query('SELECT id, email, password_hash FROM admin WHERE LOWER(email) = ? LIMIT 1', [email]);
    const admin = rows[0];
    if (!admin || !(await bcrypt.compare(password, admin.password_hash))) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    return res.json({ token: signToken(admin), admin: { id: admin.id, email: admin.email } });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/admin/me', requireAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, email FROM admin WHERE id = ? LIMIT 1', [req.admin.id]);
    if (!rows[0]) return res.status(401).json({ error: 'Account not found.' });
    return res.json({ admin: rows[0] });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/admin/change-password', requireAuth, async (req, res, next) => {
  try {
    const oldPassword = String(req.body.oldPassword || '');
    const newPassword = String(req.body.newPassword || '');
    if (!oldPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'Provide old password and a new password (min 6 chars).' });
    }
    const [rows] = await pool.query('SELECT id, password_hash FROM admin WHERE id = ? LIMIT 1', [req.admin.id]);
    const admin = rows[0];
    if (!admin || !(await bcrypt.compare(oldPassword, admin.password_hash))) {
      return res.status(400).json({ error: 'Old password is incorrect.' });
    }
    const nextHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE admin SET password_hash = ? WHERE id = ?', [nextHash, admin.id]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

function hashResetToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

// Admin forgot password: sends a one-time reset link to the registered admin email
app.post('/api/admin/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email address is required.' });
    if (!isEmailConfigured()) {
      return res.status(503).json({
        error: 'Email sending is not set up. Add SMTP values in server/.env, then try again.',
      });
    }
    const [rows] = await pool.query('SELECT id, email FROM admin WHERE LOWER(email) = ? LIMIT 1', [email]);
    const admin = rows[0];
    if (admin) {
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await pool.query('UPDATE password_resets SET used = 1 WHERE admin_id = ? AND used = 0', [admin.id]);
      await pool.query(
        'INSERT INTO password_resets (admin_id, token_hash, expires_at) VALUES (?, ?, ?)',
        [admin.id, hashResetToken(token), expiresAt]
      );
      const base = (process.env.FRONTEND_URL || req.headers.origin || 'http://localhost:5173').replace(/\/+$/, '');
      const resetUrl = `${base}/#/admin/reset-password?token=${token}`;
      const result = await sendAdminPasswordResetEmail(admin.email, resetUrl);
      if (!result.sent) {
        return res.status(503).json({ error: 'Email sending is not set up. Add SMTP values in server/.env, then try again.' });
      }
    }
    return res.json({ ok: true, message: 'If this email is the admin email, a reset link has been sent.' });
  } catch (err) {
    return next(err);
  }
});

// Admin reset password using the token from the email link
app.post('/api/admin/reset-password', authLimiter, async (req, res, next) => {
  try {
    const token = String(req.body.token || '').trim();
    const newPassword = String(req.body.newPassword || '');
    if (!token) return res.status(400).json({ error: 'Reset link is invalid.' });
    if (newPassword.length < 6 || newPassword.length > 100) {
      return res.status(400).json({ error: 'Password must be 6 to 100 characters.' });
    }
    const [rows] = await pool.query(
      'SELECT id, admin_id, expires_at, used FROM password_resets WHERE token_hash = ? ORDER BY id DESC LIMIT 1',
      [hashResetToken(token)]
    );
    const reset = rows[0];
    if (!reset || reset.used || new Date(reset.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ error: 'This reset link is invalid or has expired. Please request a new one.' });
    }
    const nextHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE admin SET password_hash = ? WHERE id = ?', [nextHash, reset.admin_id]);
    await pool.query('UPDATE password_resets SET used = 1 WHERE admin_id = ?', [reset.admin_id]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Dashboard analytics (read-only)
app.get('/api/admin/dashboard', requireAuth, async (req, res, next) => {
  try {
    const monthParam = /^\d{4}-\d{2}$/.test(req.query.month || '')
      ? req.query.month
      : new Date().toISOString().slice(0, 7);

    const [[counts]] = await pool.query(`
      SELECT
        COUNT(*) AS totalOrders,
        SUM(status = 'new') AS newOrders,
        SUM(status = 'shipped') AS shippedOrders
      FROM orders
      WHERE payment_status = 'paid'
    `);
    const [[daily]] = await pool.query(`
      SELECT COUNT(*) AS orders, COALESCE(SUM(amount), 0) AS sales
      FROM orders
      WHERE payment_status = 'paid' AND DATE(created_at) = CURDATE()
    `);
    const [[monthly]] = await pool.query(
      `SELECT COUNT(*) AS orders, COALESCE(SUM(amount), 0) AS sales
       FROM orders
       WHERE payment_status = 'paid' AND DATE_FORMAT(created_at, '%Y-%m') = ?`,
      [monthParam]
    );
    const [dailySeries] = await pool.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS date, COUNT(*) AS orders, COALESCE(SUM(amount), 0) AS sales
       FROM orders
       WHERE payment_status = 'paid' AND DATE_FORMAT(created_at, '%Y-%m') = ?
       GROUP BY DATE(created_at)
       ORDER BY date ASC`,
      [monthParam]
    );
    const [salesByCategory] = await pool.query(
      `SELECT c.name AS category, COALESCE(SUM(oi.quantity * oi.price_at_purchase), 0) AS sales
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN products p ON p.id = oi.product_id
       JOIN categories c ON c.id = p.category_id
       WHERE o.payment_status = 'paid' AND DATE_FORMAT(o.created_at, '%Y-%m') = ?
       GROUP BY c.name
       ORDER BY sales DESC`,
      [monthParam]
    );

    return res.json({
      month: monthParam,
      ordersCount: {
        total: Number(counts.totalOrders) || 0,
        new: Number(counts.newOrders) || 0,
        shipped: Number(counts.shippedOrders) || 0,
      },
      daily: { orders: Number(daily.orders) || 0, sales: Number(daily.sales) || 0 },
      monthly: { orders: Number(monthly.orders) || 0, sales: Number(monthly.sales) || 0 },
      dailySeries: dailySeries.map((r) => ({ date: r.date, orders: Number(r.orders) || 0, sales: Number(r.sales) || 0 })),
      salesByCategory: salesByCategory.map((r) => ({ category: r.category, sales: Number(r.sales) || 0 })),
    });
  } catch (err) {
    return next(err);
  }
});

// Admin Orders list & status toggle (new / shipped)
app.get('/api/admin/orders', requireAuth, async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM orders ORDER BY id DESC');
    return res.json({ orders: rows });
  } catch (err) {
    return next(err);
  }
});

app.patch('/api/admin/orders/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const status = req.body.status;
    if (!['new', 'shipped'].includes(status)) return res.status(400).json({ error: 'Status must be new or shipped.' });
    const [result] = await pool.query('UPDATE orders SET status = ? WHERE id = ?', [status, id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Order not found.' });
    return res.json({ ok: true, id, status });
  } catch (err) {
    return next(err);
  }
});

// Admin Products CRUD
app.get('/api/admin/products', requireAuth, async (_req, res, next) => {
  try {
    const [products] = await pool.query(`
      SELECT p.id, p.name, p.title, p.price, p.category_id, c.name AS category,
             p.description, p.image AS image_url, p.image, p.stock
      FROM products p
      JOIN categories c ON c.id = p.category_id
      ORDER BY p.id DESC
    `);
    const [cats] = await pool.query('SELECT id, name FROM categories ORDER BY id ASC');
    return res.json({ products, categories: cats.map((c) => c.name) });
  } catch (err) {
    return next(err);
  }
});

async function resolveCategoryId(catInput) {
  if (Number.isInteger(Number(catInput)) && Number(catInput) > 0) return Number(catInput);
  const name = String(catInput || '').trim().toLowerCase();
  const [rows] = await pool.query('SELECT id FROM categories WHERE LOWER(name) = ? LIMIT 1', [name]);
  return rows[0]?.id || null;
}

app.post('/api/admin/products', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const title = String(req.body.title || '').trim();
    const price = Number(req.body.price);
    const categoryId = await resolveCategoryId(req.body.category_id ?? req.body.category);
    const description = String(req.body.description || '').trim();
    if (!name || !title || !Number.isFinite(price) || price < 0 || !categoryId) {
      return res.status(400).json({ error: 'Name, title, valid price, and valid category are required.' });
    }
    const image = req.file ? `/uploads/${req.file.filename}` : null;
    const [result] = await pool.query(
      'INSERT INTO products (name, title, price, category_id, description, image) VALUES (?, ?, ?, ?, ?, ?)',
      [name, title, price, categoryId, description, image]
    );
    const [rows] = await pool.query(
      'SELECT p.*, c.name AS category, p.image AS image_url FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?',
      [result.insertId]
    );
    return res.status(201).json({ product: rows[0] });
  } catch (err) {
    return next(err);
  }
});

app.put('/api/admin/products/:id', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [existingRows] = await pool.query('SELECT * FROM products WHERE id = ? LIMIT 1', [id]);
    const existing = existingRows[0];
    if (!existing) return res.status(404).json({ error: 'Product not found.' });

    const name = String(req.body.name ?? existing.name).trim();
    const title = String(req.body.title ?? existing.title).trim();
    const price = Number(req.body.price ?? existing.price);
    const categoryId =
      req.body.category_id !== undefined || req.body.category !== undefined
        ? await resolveCategoryId(req.body.category_id ?? req.body.category)
        : existing.category_id;
    const description = String(req.body.description ?? existing.description ?? '').trim();
    if (!name || !title || !Number.isFinite(price) || price < 0 || !categoryId) {
      return res.status(400).json({ error: 'Name, title, valid price, and valid category are required.' });
    }
    let image = existing.image;
    if (req.file) {
      deleteLocalUpload(existing.image);
      image = `/uploads/${req.file.filename}`;
    }
    await pool.query(
      'UPDATE products SET name = ?, title = ?, price = ?, category_id = ?, description = ?, image = ? WHERE id = ?',
      [name, title, price, categoryId, description, image, id]
    );
    const [rows] = await pool.query(
      'SELECT p.*, c.name AS category, p.image AS image_url FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?',
      [id]
    );
    return res.json({ product: rows[0] });
  } catch (err) {
    return next(err);
  }
});

app.delete('/api/admin/products/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query('SELECT image FROM products WHERE id = ? LIMIT 1', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Product not found.' });
    deleteLocalUpload(rows[0].image);
    await pool.query('DELETE FROM products WHERE id = ?', [id]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Inventory Book
app.get('/api/admin/inventory', requireAuth, async (_req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.id, p.name, p.title, c.name AS category, p.image AS image_url, p.stock
      FROM products p
      JOIN categories c ON c.id = p.category_id
      ORDER BY p.stock ASC, p.id DESC
    `);
    return res.json({
      threshold: LOW_STOCK_THRESHOLD,
      items: rows.map((r) => ({ ...r, lowStock: Number(r.stock) < LOW_STOCK_THRESHOLD })),
    });
  } catch (err) {
    return next(err);
  }
});

app.patch('/api/admin/inventory/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const stock = Number(req.body.stock);
    if (!Number.isInteger(stock) || stock < 0) return res.status(400).json({ error: 'Stock must be a non-negative integer.' });
    const [result] = await pool.query('UPDATE products SET stock = ? WHERE id = ?', [stock, id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Product not found.' });
    return res.json({ ok: true, id, stock, lowStock: stock < LOW_STOCK_THRESHOLD });
  } catch (err) {
    return next(err);
  }
});

// Coupons CRUD
app.get('/api/admin/coupons', requireAuth, async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, code, discount_type, value, expiry_date, active, active AS is_active FROM coupons ORDER BY id DESC'
    );
    return res.json({ coupons: rows });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/admin/coupons', requireAuth, async (req, res, next) => {
  try {
    const code = String(req.body.code || '').trim().toUpperCase();
    const discountType = req.body.discount_type === 'percent' ? 'percent' : 'flat';
    const value = Number(req.body.value);
    const expiryDate = req.body.expiry_date || null;
    const active = req.body.active ?? req.body.is_active ? 1 : 0;
    if (!code || !Number.isFinite(value) || value <= 0) return res.status(400).json({ error: 'Code and positive value are required.' });
    if (discountType === 'percent' && value > 100) return res.status(400).json({ error: 'Percent cannot exceed 100.' });
    const [result] = await pool.query(
      'INSERT INTO coupons (code, discount_type, value, expiry_date, active) VALUES (?, ?, ?, ?, ?)',
      [code, discountType, value, expiryDate, active]
    );
    const [rows] = await pool.query('SELECT *, active AS is_active FROM coupons WHERE id = ?', [result.insertId]);
    return res.status(201).json({ coupon: rows[0] });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Coupon code already exists.' });
    return next(err);
  }
});

app.put('/api/admin/coupons/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const code = String(req.body.code || '').trim().toUpperCase();
    const discountType = req.body.discount_type === 'percent' ? 'percent' : 'flat';
    const value = Number(req.body.value);
    const expiryDate = req.body.expiry_date || null;
    const active = req.body.active ?? req.body.is_active ? 1 : 0;
    if (!code || !Number.isFinite(value) || value <= 0) return res.status(400).json({ error: 'Code and positive value are required.' });
    if (discountType === 'percent' && value > 100) return res.status(400).json({ error: 'Percent cannot exceed 100.' });
    const [result] = await pool.query(
      'UPDATE coupons SET code = ?, discount_type = ?, value = ?, expiry_date = ?, active = ? WHERE id = ?',
      [code, discountType, value, expiryDate, active, id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Coupon not found.' });
    const [rows] = await pool.query('SELECT *, active AS is_active FROM coupons WHERE id = ?', [id]);
    return res.json({ coupon: rows[0] });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Coupon code already exists.' });
    return next(err);
  }
});

app.delete('/api/admin/coupons/:id', requireAuth, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM coupons WHERE id = ?', [Number(req.params.id)]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Reviews (approve / reject / add / delete)
app.get('/api/admin/reviews', requireAuth, async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, product_id, name, rating, text, approved, created_at FROM reviews ORDER BY id DESC');
    const mapStatus = (a) => (a === 1 ? 'approved' : a === -1 ? 'rejected' : 'pending');
    return res.json({ reviews: rows.map((r) => ({ ...r, status: mapStatus(Number(r.approved)) })) });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/admin/reviews', requireAuth, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const rating = Math.min(5, Math.max(1, Number(req.body.rating) || 5));
    const text = String(req.body.text || '').trim();
    const productId = req.body.product_id ? Number(req.body.product_id) : null;
    if (!name || !text) return res.status(400).json({ error: 'Name and text are required.' });
    const [result] = await pool.query(
      'INSERT INTO reviews (product_id, name, rating, text, approved) VALUES (?, ?, ?, ?, 1)',
      [Number.isInteger(productId) ? productId : null, name, rating, text]
    );
    const [rows] = await pool.query('SELECT * FROM reviews WHERE id = ?', [result.insertId]);
    return res.status(201).json({ review: { ...rows[0], status: 'approved' } });
  } catch (err) {
    return next(err);
  }
});

app.patch('/api/admin/reviews/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const status = req.body.status;
    if (!['approved', 'rejected'].includes(status)) return res.status(400).json({ error: 'Status must be approved or rejected.' });
    const approvedVal = status === 'approved' ? 1 : -1;
    const [result] = await pool.query('UPDATE reviews SET approved = ? WHERE id = ?', [approvedVal, id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Review not found.' });
    return res.json({ ok: true, id, status, approved: approvedVal });
  } catch (err) {
    return next(err);
  }
});

app.delete('/api/admin/reviews/:id', requireAuth, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM reviews WHERE id = ?', [Number(req.params.id)]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Content Blocks CRUD
app.get('/api/admin/content', requireAuth, async (_req, res, next) => {
  try {
    return res.json(await loadContentPayload());
  } catch (err) {
    return next(err);
  }
});

app.put('/api/admin/content/hero', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    const [rows] = await pool.query("SELECT * FROM content_blocks WHERE type = 'hero' LIMIT 1");
    const existing = rows[0];
    const title = String(req.body.title ?? existing?.title ?? '').trim();
    const subtext = String(req.body.subtitle ?? req.body.subtext ?? existing?.subtext ?? '').trim();
    let image = existing?.image || null;
    if (req.file) {
      deleteLocalUpload(existing?.image);
      image = `/uploads/${req.file.filename}`;
    }
    if (existing) {
      await pool.query('UPDATE content_blocks SET title = ?, subtext = ?, image = ? WHERE id = ?', [title, subtext, image, existing.id]);
    } else {
      await pool.query("INSERT INTO content_blocks (type, title, subtext, image) VALUES ('hero', ?, ?, ?)", [title, subtext, image]);
    }
    return res.json(await loadContentPayload());
  } catch (err) {
    return next(err);
  }
});

app.post('/api/admin/content/banners', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Banner image is required.' });
    const image = `/uploads/${req.file.filename}`;
    const link = String(req.body.link_url || req.body.link || '').trim() || null;
    await pool.query("INSERT INTO content_blocks (type, image, link) VALUES ('banner', ?, ?)", [image, link]);
    return res.status(201).json(await loadContentPayload());
  } catch (err) {
    return next(err);
  }
});

app.put('/api/admin/content/banners/:id', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query("SELECT * FROM content_blocks WHERE id = ? AND type = 'banner' LIMIT 1", [id]);
    const existing = rows[0];
    if (!existing) return res.status(404).json({ error: 'Banner not found.' });
    let image = existing.image;
    if (req.file) {
      deleteLocalUpload(existing.image);
      image = `/uploads/${req.file.filename}`;
    }
    const link = String(req.body.link_url ?? req.body.link ?? existing.link ?? '').trim() || null;
    await pool.query('UPDATE content_blocks SET image = ?, link = ? WHERE id = ?', [image, link, id]);
    return res.json(await loadContentPayload());
  } catch (err) {
    return next(err);
  }
});

app.delete('/api/admin/content/banners/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query("SELECT image FROM content_blocks WHERE id = ? AND type = 'banner' LIMIT 1", [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Banner not found.' });
    deleteLocalUpload(rows[0].image);
    await pool.query('DELETE FROM content_blocks WHERE id = ?', [id]);
    return res.json(await loadContentPayload());
  } catch (err) {
    return next(err);
  }
});

app.put('/api/admin/content/category-covers/:category', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Image file is required.' });
    const name = String(req.params.category || '').trim().toLowerCase();
    const [rows] = await pool.query('SELECT * FROM categories WHERE LOWER(name) = ? LIMIT 1', [name]);
    if (!rows[0]) return res.status(404).json({ error: 'Category not found.' });
    deleteLocalUpload(rows[0].cover_image);
    await pool.query('UPDATE categories SET cover_image = ? WHERE id = ?', [`/uploads/${req.file.filename}`, rows[0].id]);
    return res.json(await loadContentPayload());
  } catch (err) {
    return next(err);
  }
});

app.put('/api/admin/content/general/:slot', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    const slot = String(req.params.slot || '').trim().toLowerCase();
    if (!['about', 'footer'].includes(slot)) return res.status(400).json({ error: 'Invalid slot.' });
    if (!req.file) return res.status(400).json({ error: 'Image file is required.' });
    const type = `general:${slot}`;
    const image = `/uploads/${req.file.filename}`;
    const [rows] = await pool.query('SELECT * FROM content_blocks WHERE type = ? LIMIT 1', [type]);
    if (rows[0]) {
      deleteLocalUpload(rows[0].image);
      await pool.query('UPDATE content_blocks SET image = ? WHERE id = ?', [image, rows[0].id]);
    } else {
      await pool.query('INSERT INTO content_blocks (type, title, image) VALUES (?, ?, ?)', [type, slot, image]);
    }
    return res.json(await loadContentPayload());
  } catch (err) {
    return next(err);
  }
});

app.use((err, _req, res, _next) => {
  console.error(err);
  const code = err.code || '';
  const isDbDown = ['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'PROTOCOL_CONNECTION_LOST'].includes(code);
  if (isDbDown) {
    return res.status(503).json({ error: 'Database is not reachable. Check that MySQL is running and the DB settings in server/.env are correct.' });
  }
  return res.status(err.status || 500).json({ error: err.message || 'Server error.' });
});

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`ELARA API running on http://localhost:${port}`));
