import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import crypto from 'node:crypto';
import pool, { closePool } from './db.js';
import { logger } from './services/logger.js';
import { requireAuth, requireUserAuth, optionalUserAuth, optionalSessionAuth, signToken, signUserToken } from './middleware/auth.js';
import {
  createRazorpayOrder,
  fetchRazorpayPayment,
  getRazorpayMissingConfigMessage,
  getRazorpayMode,
  isRazorpayConfigured,
  isRazorpayWebhookConfigured,
  verifyRazorpaySignature,
  verifyRazorpayWebhookSignature,
} from './services/razorpay.js';
import { deleteUpload, saveUpload, UPLOADS_DIR } from './services/storage.js';
import {
  OrderError,
  RECEIPT_TOKEN_TTL_DAYS,
  findOrderByRazorpayOrderId,
  generateReceiptToken,
  getOrderWithItems,
  hashReceiptToken,
  isValidReceiptTokenFormat,
  mapOrder,
  mapPublicOrderSummary,
  markOrderPaid,
  markOrderPaymentFailed,
  verifyReceiptTokenHash,
} from './services/orders.js';
import {
  enqueueOrderNotifications,
  getOutboxSummary,
  processNotificationOutbox,
} from './services/outbox.js';
import {
  isEmailConfigured,
  sendAdminPasswordResetEmail,
} from './services/notifications.js';

dotenv.config();

const IS_PROD = process.env.NODE_ENV === 'production';
const minJwtLen = IS_PROD ? 32 : 16;
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < minJwtLen) {
  logger.error('startup_invalid_jwt_secret', { minRequiredLength: minJwtLen, env: process.env.NODE_ENV || 'development' });
  process.exit(1);
}

const LOW_STOCK_THRESHOLD = 5;
const FLAT_SHIPPING_INR = 99;
const FREE_SHIPPING_THRESHOLD = 999;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const okMime = ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    const original = String(file.originalname || '');
    const safeName = !original.includes('\0') && !original.includes('..') && !/[\\/]/.test(original);
    const dot = original.lastIndexOf('.');
    const ext = dot >= 0 ? original.slice(dot).toLowerCase() : '';
    const okExt = !ext || ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
    cb(okMime && safeName && okExt ? null : new Error('Only JPG, PNG, and WEBP images are allowed.'), okMime && safeName && okExt);
  },
});

function isValidEmail(val) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val || '').trim());
}

function isValidPhone(val) {
  return /^\d{10}$/.test(String(val || '').replace(/\D/g, ''));
}

function isPincode(val) {
  return /^\d{6}$/.test(String(val || '').trim());
}

function clean(value, max = 255) {
  return String(value ?? '').trim().slice(0, max);
}

function generateOrderCode() {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `ELR-${stamp}-${rand}`;
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function uniqueSlug(base, excludeId = null) {
  const root = slugify(base) || `product-${Date.now()}`;
  let slug = root;
  let n = 2;
  for (;;) {
    const params = [slug];
    let sql = 'SELECT id FROM products WHERE slug = ?';
    if (excludeId) {
      sql += ' AND id <> ?';
      params.push(excludeId);
    }
    const [rows] = await pool.query(`${sql} LIMIT 1`, params);
    if (!rows[0]) return slug;
    slug = `${root}-${n}`;
    n += 1;
  }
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
  const minSubtotal = Number(c.min_subtotal) || 0;
  if (subtotal < minSubtotal) {
    return {
      valid: false,
      discount: 0,
      coupon: null,
      message: `${c.code} requires a minimum bag value of INR ${minSubtotal.toLocaleString('en-IN')}.`,
    };
  }
  let raw = c.discount_type === 'percent' ? Math.round((subtotal * Number(c.value)) / 100) : Number(c.value);
  if (c.max_discount !== null && c.max_discount !== undefined) {
    raw = Math.min(raw, Number(c.max_discount));
  }
  const discount = Math.min(subtotal, Math.max(0, Math.round(raw)));
  return {
    valid: true,
    discount,
    coupon: { id: c.id, code: c.code, discount_type: c.discount_type, value: Number(c.value) },
    message: `${c.code} applied — you save INR ${discount.toLocaleString('en-IN')}.`,
  };
}

function shippingCostFor(method, subtotalAfterDiscount) {
  if (method === 'pickup') return 0;
  return subtotalAfterDiscount >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_INR;
}

/* ---------------------------------------------------------
 * Product helpers (products + variant stock)
 * ------------------------------------------------------- */
async function loadProducts({ includeInactive = false } = {}) {
  const [products] = await pool.query(`
    SELECT p.*, c.name AS category
    FROM products p
    JOIN categories c ON c.id = p.category_id
    ${includeInactive ? '' : 'WHERE p.active = 1'}
    ORDER BY p.id ASC
  `);
  const [variants] = await pool.query('SELECT * FROM product_variants ORDER BY product_id ASC, sort_order ASC, id ASC');
  const byProduct = new Map();
  for (const v of variants) {
    if (!byProduct.has(v.product_id)) byProduct.set(v.product_id, []);
    byProduct.get(v.product_id).push(v);
  }
  return products.map((p) => {
    const vars = byProduct.get(p.id) || [];
    const stock = vars.length > 0 ? vars.reduce((s, v) => s + Number(v.stock || 0), 0) : Number(p.stock || 0);
    let gallery = [];
    let specs = {};
    try {
      gallery = p.gallery ? (typeof p.gallery === 'string' ? JSON.parse(p.gallery) : p.gallery) : [];
    } catch {
      gallery = [];
    }
    try {
      specs = p.specs ? (typeof p.specs === 'string' ? JSON.parse(p.specs) : p.specs) : {};
    } catch {
      specs = {};
    }
    return {
      id: p.id,
      slug: p.slug,
      sku: p.sku || null,
      name: p.name,
      title: p.title,
      price: Number(p.price),
      mrp: Number(p.mrp) || Number(p.price),
      category_id: p.category_id,
      category: p.category,
      description: p.description || '',
      image: p.image,
      image_url: p.image,
      badge: p.badge || null,
      rating: Number(p.rating) || 5,
      review_count: Number(p.review_count) || 0,
      seasonal_edits: p.seasonal_edits ? String(p.seasonal_edits).split(',').map((s) => s.trim()).filter(Boolean) : [],
      gallery: Array.isArray(gallery) ? gallery : [],
      specs: specs && typeof specs === 'object' ? specs : {},
      stock,
      active: Boolean(p.active),
      variants: vars.map((v) => ({
        id: v.id,
        variant_key: v.variant_key,
        name: v.name,
        sku: v.sku || null,
        color: v.color || null,
        price_delta: Number(v.price_delta) || 0,
        price: Number(p.price) + (Number(v.price_delta) || 0),
        stock: Number(v.stock) || 0,
      })),
    };
  });
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false, // JSON API; frontend sets its own CSP headers
  })
);

/* ---------------------------------------------------------
 * CORS — strict allowlist in production; dev + Vercel preview allowed outside prod
 * ------------------------------------------------------- */
const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://eloraproject.vercel.app',
];
const envOrigins = (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean);
const ALLOWED_ORIGINS = new Set(IS_PROD ? envOrigins : [...DEV_ORIGINS, ...envOrigins]);
if (IS_PROD && ALLOWED_ORIGINS.size === 0) {
  logger.warn('cors_empty_in_production', { hint: 'Set CORS_ORIGIN to your frontend origin (e.g. https://yourdomain.com).' });
}
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (ALLOWED_ORIGINS.has(origin)) return callback(null, true);
      if (!IS_PROD && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: false,
  })
);

app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

// Prevent caching of sensitive account, admin, order, and payment responses.
app.use(['/api/users', '/api/admin', '/api/orders', '/api/payments'], (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    maxAge: '7d',
    fallthrough: false,
    setHeaders(res) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    },
  })
);

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many order requests. Please wait a few minutes and try again.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait a few minutes and try again.' },
});

const publicFormLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' },
});

/* ---------------------------------------------------------
 * Health
 * ------------------------------------------------------- */
app.get('/api/health', async (_req, res) => {
  const env = process.env.NODE_ENV || 'development';
  const payments = {
    razorpayConfigured: isRazorpayConfigured(),
    mode: getRazorpayMode(),
    webhookConfigured: isRazorpayWebhookConfigured(),
  };
  try {
    await pool.query('SELECT 1');
    return res.json({ ok: true, db: 'up', env, payments, time: new Date().toISOString() });
  } catch (err) {
    logger.error('health_db_down', { code: err.code || 'DB_ERROR' });
    return res.status(503).json({ ok: false, db: 'down', env, payments, error: err.code || 'DB_ERROR' });
  }
});

/* =========================================================
 * PUBLIC STOREFRONT ROUTES
 * ======================================================= */

app.get('/api/categories', async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, name, cover_image FROM categories ORDER BY id ASC');
    return res.json({ categories: rows });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/products', async (req, res, next) => {
  try {
    res.setHeader('Cache-Control', 'public, max-age=30');
    let list = await loadProducts();
    const categoryFilter = String(req.query.category || '').trim().toLowerCase();
    const q = String(req.query.q || '').trim().toLowerCase();
    const sort = String(req.query.sort || '').trim();

    if (categoryFilter && categoryFilter !== 'all') {
      list = list.filter((p) => String(p.category || '').toLowerCase() === categoryFilter);
    }
    if (q) {
      list = list.filter((p) =>
        `${p.name} ${p.title} ${p.category} ${p.badge || ''} ${p.description || ''} ${p.sku || ''}`.toLowerCase().includes(q)
      );
    }
    if (sort === 'price_asc') list.sort((a, b) => a.price - b.price);
    else if (sort === 'price_desc') list.sort((a, b) => b.price - a.price);
    else if (sort === 'rating') list.sort((a, b) => b.rating - a.rating || b.review_count - a.review_count);
    else if (sort === 'newest') list.sort((a, b) => b.id - a.id);

    const hasPaging = req.query.page !== undefined || req.query.limit !== undefined;
    if (hasPaging) {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 24));
      const page = Math.max(1, Number(req.query.page) || 1);
      const total = list.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const slice = list.slice((page - 1) * limit, page * limit);
      return res.json({ products: slice, pagination: { page, limit, total, totalPages } });
    }

    return res.json({ products: list });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/products/:slug', async (req, res, next) => {
  try {
    const products = await loadProducts();
    const key = String(req.params.slug || '').toLowerCase();
    const found = products.find((p) => p.slug === key || String(p.id) === key);
    if (!found) return res.status(404).json({ error: 'Product not found.' });
    return res.json({ product: found });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/coupons', async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT code, discount_type, value, min_subtotal, max_discount FROM coupons WHERE active = 1 ORDER BY id ASC'
    );
    return res.json({ coupons: rows });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/coupons/validate', publicFormLimiter, async (req, res, next) => {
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
app.post('/api/reviews', publicFormLimiter, async (req, res, next) => {
  try {
    const name = clean(req.body.name, 120);
    const text = clean(req.body.text, 1500);
    const rating = Math.min(5, Math.max(1, Math.round(Number(req.body.rating) || 5)));
    const productId = req.body.product_id ? Number(req.body.product_id) : null;
    if (!name) return res.status(400).json({ error: 'Valid name is required.' });
    if (!text) return res.status(400).json({ error: 'Review text is required (max 1500 chars).' });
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
  const banners = blocks
    .filter((b) => b.type === 'banner')
    .map((b) => ({ id: b.id, image_url: b.image, image: b.image, link_url: b.link, link: b.link }));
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

/* =========================================================
 * CHECKOUT: POST /api/orders -> Razorpay order creation
 * Recomputes every price from MySQL (never trusts client totals).
 * ======================================================= */
app.post('/api/orders', orderLimiter, optionalUserAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const customerName = clean(req.body.customer?.name || req.body.customer_name, 160);
    const customerEmail = clean(req.body.customer?.email || req.body.customer_email, 191).toLowerCase();
    const customerPhone = String(req.body.customer?.phone || req.body.customer_phone || '').replace(/\D/g, '');
    const addressRaw = req.body.address || '';
    const address =
      typeof addressRaw === 'string'
        ? addressRaw.trim().slice(0, 1000)
        : [
            addressRaw.line1,
            addressRaw.line2,
            `${addressRaw.city || ''}, ${addressRaw.state || ''} - ${addressRaw.pincode || ''}`,
          ]
            .filter(Boolean)
            .join(', ')
            .trim()
            .slice(0, 1000);
    const itemsInput = Array.isArray(req.body.items) ? req.body.items : [];
    const shippingMethod = req.body.shippingMethod === 'pickup' ? 'pickup' : 'standard';
    const couponCode = clean(req.body.couponCode, 64);
    const paymentMethod = clean(req.body.paymentMethod, 32) || null;
    const giftNote = clean(req.body.giftNote, 255) || null;

    if (!customerName) return res.status(400).json({ error: 'Customer name is required.' });
    if (!isValidEmail(customerEmail)) return res.status(400).json({ error: 'Valid email address is required.' });
    if (!isValidPhone(customerPhone)) return res.status(400).json({ error: 'Valid 10-digit phone number is required.' });
    if (!address) return res.status(400).json({ error: 'Delivery address is required.' });
    if (itemsInput.length === 0) return res.status(400).json({ error: 'Cart is empty.' });
    if (itemsInput.length > 50) return res.status(400).json({ error: 'Too many items in one order.' });
    if (!isRazorpayConfigured()) {
      return res.status(503).json({ error: getRazorpayMissingConfigMessage() });
    }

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
      const [rows] = await conn.query(
        'SELECT id, slug, sku, name, title, price, stock, image, active FROM products WHERE id = ? LIMIT 1',
        [productId]
      );
      const product = rows[0];
      if (!product || !product.active) {
        await conn.rollback();
        return res.status(404).json({ error: `Product #${productId} not found.` });
      }

      const [variants] = await conn.query(
        'SELECT * FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC, id ASC',
        [productId]
      );
      let variant = null;
      const variantIdInput = Number(item.variant_id ?? item.variantId);
      const variantKeyInput = item.variant_key ? String(item.variant_key) : null;
      if (variants.length > 0) {
        if (Number.isInteger(variantIdInput) && variantIdInput > 0) {
          variant = variants.find((v) => v.id === variantIdInput) || null;
        } else if (variantKeyInput) {
          variant = variants.find((v) => v.variant_key === variantKeyInput) || null;
        } else if (variants.length === 1) {
          variant = variants[0];
        }
        if (!variant) {
          await conn.rollback();
          return res.status(400).json({ error: `Select a valid option for ${product.title || product.name}.` });
        }
        if (Number(variant.stock) < quantity) {
          await conn.rollback();
          return res.status(409).json({ error: `Insufficient stock for ${product.title || product.name} (${variant.name}).` });
        }
      } else if (Number(product.stock) < quantity) {
        await conn.rollback();
        return res.status(409).json({ error: `Insufficient stock for ${product.title || product.name}.` });
      }

      const unitPrice = Number(product.price) + (variant ? Number(variant.price_delta) || 0 : 0);
      subtotal += unitPrice * quantity;
      resolvedItems.push({
        product_id: product.id,
        variant_id: variant ? variant.id : null,
        product_name: product.title || product.name,
        variant_name: variant ? variant.name : 'Standard',
        sku: variant?.sku || product.sku || null,
        product_image: product.image || null,
        quantity,
        price_at_purchase: unitPrice,
      });
    }

    let discount = 0;
    let appliedCouponCode = null;
    if (couponCode) {
      const couponRes = await computeCouponDiscount(couponCode, subtotal, conn);
      if (!couponRes.valid) {
        await conn.rollback();
        return res.status(400).json({ error: couponRes.message });
      }
      discount = couponRes.discount;
      appliedCouponCode = couponRes.coupon.code;
    }

    const shippingCost = shippingCostFor(shippingMethod, Math.max(0, subtotal - discount));
    const finalAmount = Math.max(0, subtotal - discount) + shippingCost;
    if (finalAmount <= 0) {
      await conn.rollback();
      return res.status(400).json({ error: 'Order total must be greater than zero.' });
    }

    const orderCode = generateOrderCode();
    let rzpOrder;
    let keyId;
    try {
      const created = await createRazorpayOrder({
        amountInINR: finalAmount,
        receipt: orderCode,
        notes: { orderCode, customerEmail },
      });
      rzpOrder = created.order;
      keyId = created.keyId;
      if (!rzpOrder?.id) {
        throw new Error('Razorpay returned an order without an ID.');
      }
    } catch (rzpErr) {
      await conn.rollback();
      logger.error('razorpay_order_create_failed', { orderCode, statusCode: rzpErr?.statusCode, code: rzpErr?.code });
      const status = rzpErr?.statusCode === 504 ? 504 : 502;
      return res.status(status).json({
        error: status === 504 ? 'Payment gateway timed out. Please try again.' : 'Payment gateway is not reachable. Please try again shortly.',
      });
    }

    const userId = req.user?.id || null;
    const receiptToken = generateReceiptToken();
    const receiptTokenHash = hashReceiptToken(receiptToken);
    const receiptExpiresAt = new Date(Date.now() + RECEIPT_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
    const [insertOrder] = await conn.query(
      `INSERT INTO orders
        (order_code, user_id, customer_name, customer_phone, customer_email, address, subtotal, discount,
         shipping_method, shipping_cost, coupon_code, amount, currency, payment_method, gift_note,
         payment_status, razorpay_order_id, receipt_token_hash, receipt_token_expires_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, ?, 'pending', ?, ?, ?, 'new')`,
      [
        orderCode,
        userId,
        customerName,
        customerPhone,
        customerEmail,
        address,
        subtotal,
        discount,
        shippingMethod,
        shippingCost,
        appliedCouponCode,
        finalAmount,
        paymentMethod,
        giftNote,
        rzpOrder.id,
        receiptTokenHash,
        receiptExpiresAt,
      ]
    );
    const orderId = insertOrder.insertId;

    for (const ri of resolvedItems) {
      await conn.query(
        `INSERT INTO order_items
          (order_id, product_id, variant_id, product_name, variant_name, sku, product_image, quantity, price_at_purchase)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          ri.product_id,
          ri.variant_id,
          ri.product_name,
          ri.variant_name,
          ri.sku,
          ri.product_image,
          ri.quantity,
          ri.price_at_purchase,
        ]
      );
    }

    await conn.query(
      `INSERT INTO payments (order_id, razorpay_order_id, amount, currency, status)
       VALUES (?, ?, ?, 'INR', 'created')`,
      [orderId, rzpOrder.id, finalAmount]
    );

    await conn.commit();

    return res.status(201).json({
      orderId,
      orderCode,
      receiptToken, // returned once to creating client; only SHA-256 hash is stored in DB
      receiptExpiresAt: receiptExpiresAt.toISOString(),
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

// Durably enqueues order confirmation notifications in MySQL outbox and attempts an immediate non-blocking drain.
async function sendConfirmation(orderId, orderCode) {
  try {
    await enqueueOrderNotifications(orderId, orderCode);
    setImmediate(() => {
      processNotificationOutbox({ limit: 4 }).catch((err) => {
        logger.error('outbox_immediate_drain_failed', { code: err?.code });
      });
    });
  } catch (err) {
    logger.error('outbox_schedule_failed', { orderCode, code: err?.code });
  }
}

/* ---------------------------------------------------------
 * PAYMENT VERIFICATION: POST /api/orders/verify
 * Verifies HMAC signature AND the payment amount/currency/order via Razorpay.
 * Safe to call more than once: an already-paid order is not processed again.
 * ------------------------------------------------------- */
app.post('/api/orders/verify', orderLimiter, async (req, res, next) => {
  try {
    const razorpayOrderId = clean(req.body.razorpay_order_id, 120);
    const razorpayPaymentId = clean(req.body.razorpay_payment_id, 120);
    const razorpaySignature = clean(req.body.razorpay_signature, 255);

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({ error: 'Missing Razorpay verification fields.' });
    }
    if (!isRazorpayConfigured()) {
      return res.status(503).json({ error: getRazorpayMissingConfigMessage() });
    }

    const order = await findOrderByRazorpayOrderId(razorpayOrderId);
    if (!order) return res.status(404).json({ error: 'Order not found for this Razorpay order ID.' });

    const valid = verifyRazorpaySignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature });
    if (!valid) {
      logger.warn('payment_signature_invalid', { orderCode: order.order_code, razorpayOrderId });
      await markOrderPaymentFailed(order.id, { razorpayPaymentId }).catch(() => {});
      return res.status(400).json({ error: 'Payment signature verification failed.' });
    }

    // Confirm with Razorpay that the payment matches this order, amount and currency.
    let payment;
    try {
      payment = await fetchRazorpayPayment(razorpayPaymentId);
    } catch (fetchErr) {
      logger.error('razorpay_payment_fetch_failed', { orderCode: order.order_code, statusCode: fetchErr?.statusCode, code: fetchErr?.code });
      const status = fetchErr?.statusCode === 504 ? 504 : 502;
      return res.status(status).json({
        error: status === 504
          ? 'Payment confirmation timed out. Please try verifying again.'
          : 'Could not confirm the payment with Razorpay. Please try again.',
      });
    }
    const expectedPaise = Math.round(Number(order.amount) * 100);
    const expectedCurrency = String(order.currency || 'INR').toUpperCase();
    const actualCurrency = String(payment?.currency || '').toUpperCase();
    const statusOk = ['captured', 'authorized'].includes(payment?.status);
    if (
      !payment ||
      payment.order_id !== razorpayOrderId ||
      Number(payment.amount) !== expectedPaise ||
      actualCurrency !== expectedCurrency ||
      !statusOk
    ) {
      logger.warn('payment_details_mismatch', { orderCode: order.order_code, expectedPaise, actualAmount: payment?.amount, actualCurrency, paymentStatus: payment?.status });
      await markOrderPaymentFailed(order.id, { razorpayPaymentId, rawPayload: payment || null }).catch(() => {});
      return res.status(400).json({ error: 'Payment details do not match this order.' });
    }

    const result = await markOrderPaid(order.id, {
      razorpayPaymentId,
      razorpaySignature,
      method: payment.method || null,
      rawPayload: payment,
    });
    if (result.newlyPaid) await sendConfirmation(order.id, order.order_code);
    const data = await getOrderWithItems(order.id);
    return res.json({ verified: true, order: mapOrder(data.order, data.items) });
  } catch (err) {
    if (err instanceof OrderError) return res.status(err.status).json({ error: err.message });
    return next(err);
  }
});

// Marks a pending order as cancelled when the customer closes the Razorpay window.
app.post('/api/orders/cancel', orderLimiter, async (req, res, next) => {
  try {
    const razorpayOrderId = clean(req.body.razorpay_order_id, 120);
    if (!razorpayOrderId) return res.status(400).json({ error: 'razorpay_order_id is required.' });
    const order = await findOrderByRazorpayOrderId(razorpayOrderId);
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (order.payment_status !== 'pending') return res.json({ ok: true, paymentStatus: order.payment_status });
    await pool.query("UPDATE orders SET payment_status = 'cancelled', status = 'cancelled' WHERE id = ? AND payment_status = 'pending'", [order.id]);
    return res.json({ ok: true, paymentStatus: 'cancelled' });
  } catch (err) {
    return next(err);
  }
});

// Protected order lookup:
// - Admin or owning authenticated customer (Bearer JWT) receives full order details.
// - Guest presenting a valid, unexpired, unrevoked X-Receipt-Token receives minimal NON-PII tracking info only.
// - Order code alone NEVER grants access.
app.get('/api/orders/code/:orderCode', publicFormLimiter, optionalSessionAuth, async (req, res, next) => {
  try {
    const orderCode = clean(req.params.orderCode, 40);
    if (!orderCode) return res.status(400).json({ error: 'Order code is required.' });
    const [rows] = await pool.query('SELECT id, user_id, receipt_token_hash, receipt_token_expires_at, receipt_token_revoked_at FROM orders WHERE order_code = ? LIMIT 1', [orderCode]);
    const meta = rows[0];
    if (!meta) return res.status(404).json({ error: 'Order not found.' });

    // Full access for admin
    if (req.admin?.role === 'admin') {
      const data = await getOrderWithItems(meta.id);
      return res.json({ order: mapOrder(data.order, data.items) });
    }

    // Full access for the owning authenticated customer
    if (req.user?.id && meta.user_id && Number(meta.user_id) === Number(req.user.id)) {
      const data = await getOrderWithItems(meta.id);
      return res.json({ order: mapOrder(data.order, data.items) });
    }

    // Guest receipt token check via X-Receipt-Token header (never in URL path)
    const tokenHeader = req.headers['x-receipt-token'];
    const token = typeof tokenHeader === 'string' ? tokenHeader.trim() : '';
    if (!token) {
      if (req.user?.id) {
        return res.status(403).json({ error: 'You do not have permission to view this order.' });
      }
      return res.status(401).json({ error: 'Receipt token or sign-in is required to view this order.' });
    }
    if (!isValidReceiptTokenFormat(token)) {
      return res.status(400).json({ error: 'Invalid receipt token format.' });
    }
    if (!meta.receipt_token_hash || !verifyReceiptTokenHash(token, meta.receipt_token_hash)) {
      logger.warn('receipt_lookup_invalid_token', { orderCode });
      return res.status(403).json({ error: 'Invalid receipt token.' });
    }
    if (meta.receipt_token_revoked_at) {
      return res.status(403).json({ error: 'This receipt link has been revoked.' });
    }
    if (meta.receipt_token_expires_at && new Date(meta.receipt_token_expires_at).getTime() < Date.now()) {
      return res.status(403).json({ error: 'This receipt link has expired.' });
    }

    const data = await getOrderWithItems(meta.id);
    return res.json({ order: mapPublicOrderSummary(data.order, data.items) });
  } catch (err) {
    return next(err);
  }
});

/* ---------------------------------------------------------
 * RAZORPAY WEBHOOK: POST /api/payments/webhook
 * Verifies X-Razorpay-Signature strictly over the raw request body.
 * ------------------------------------------------------- */
app.post('/api/payments/webhook', async (req, res) => {
  try {
    if (!isRazorpayWebhookConfigured()) {
      return res.status(503).json({ error: 'Razorpay webhook secret is not configured on the server.' });
    }
    const signature = req.headers['x-razorpay-signature'];
    const raw = req.rawBody;
    if (!verifyRazorpayWebhookSignature(raw, signature)) {
      logger.warn('webhook_invalid_signature');
      return res.status(400).json({ error: 'Invalid webhook signature.' });
    }
    const event = req.body?.event;
    const payment = req.body?.payload?.payment?.entity;
    const orderEntity = req.body?.payload?.order?.entity;
    const razorpayOrderId = payment?.order_id || orderEntity?.id;

    if (event === 'payment.captured' || event === 'order.paid') {
      if (!razorpayOrderId || !payment?.id) return res.json({ ok: true, ignored: true });
      const order = await findOrderByRazorpayOrderId(razorpayOrderId);
      if (!order) {
        logger.info('webhook_order_not_found', { event, razorpayOrderId });
        return res.json({ ok: true, ignored: true });
      }
      const expectedPaise = Math.round(Number(order.amount) * 100);
      const expectedCurrency = String(order.currency || 'INR').toUpperCase();
      const actualCurrency = String(payment.currency || '').toUpperCase();
      if (Number(payment.amount) !== expectedPaise || actualCurrency !== expectedCurrency) {
        logger.warn('webhook_amount_currency_mismatch', { event, orderCode: order.order_code, expectedPaise, actualAmount: payment.amount, actualCurrency });
        return res.json({ ok: true, ignored: true });
      }
      const result = await markOrderPaid(order.id, {
        razorpayPaymentId: payment.id,
        method: payment.method || null,
        rawPayload: { event, payment },
      });
      logger.info('webhook_order_paid', { event, orderCode: order.order_code, newlyPaid: result.newlyPaid });
      if (result.newlyPaid) await sendConfirmation(order.id, order.order_code);
      return res.json({ ok: true, newlyPaid: result.newlyPaid });
    }

    if (event === 'payment.failed') {
      if (!razorpayOrderId) return res.json({ ok: true, ignored: true });
      const order = await findOrderByRazorpayOrderId(razorpayOrderId);
      if (!order) return res.json({ ok: true, ignored: true });
      await markOrderPaymentFailed(order.id, {
        razorpayPaymentId: payment?.id || null,
        reason: payment?.error_description || null,
        rawPayload: { event, payment: payment || null },
      });
      logger.info('webhook_payment_failed', { event, orderCode: order.order_code });
      return res.json({ ok: true });
    }

    return res.json({ ok: true, ignored: true });
  } catch (err) {
    if (err instanceof OrderError) {
      logger.error('webhook_order_error', { status: err.status, message: err.message });
      return res.status(200).json({ ok: false, error: err.message });
    }
    logger.error('webhook_transient_error', { code: err?.code, message: err?.message });
    return res.status(500).json({ ok: false, error: 'Temporary error processing webhook.' });
  }
});

/* =========================================================
 * CUSTOMER AUTH + ACCOUNT
 * ======================================================= */
app.post('/api/users/register', authLimiter, async (req, res, next) => {
  try {
    const name = clean(req.body.name, 120);
    const email = clean(req.body.email, 191).toLowerCase();
    const phone = String(req.body.phone || '').replace(/\D/g, '').slice(0, 20) || null;
    const password = String(req.body.password || '');
    if (!name) return res.status(400).json({ error: 'Valid name is required.' });
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email address is required.' });
    if (phone && !/^\d{6,15}$/.test(phone)) return res.status(400).json({ error: 'Enter a valid phone number.' });
    if (password.length < 6 || password.length > 100) {
      return res.status(400).json({ error: 'Password must be 6 to 100 characters.' });
    }
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existing[0]) return res.status(409).json({ error: 'An account with this email already exists.' });
    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query('INSERT INTO users (name, email, phone, password_hash) VALUES (?, ?, ?, ?)', [
      name,
      email,
      phone,
      passwordHash,
    ]);
    const user = { id: result.insertId, name, email, phone, addresses: [] };
    return res.status(201).json({ token: signUserToken(user), user });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'An account with this email already exists.' });
    return next(err);
  }
});

app.post('/api/users/login', authLimiter, async (req, res, next) => {
  try {
    const email = clean(req.body.email, 191).toLowerCase();
    const password = String(req.body.password || '');
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
    const [rows] = await pool.query('SELECT id, name, email, phone, password_hash FROM users WHERE email = ? LIMIT 1', [email]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      logger.warn('user_login_failed', { reason: 'invalid_credentials' });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    const safeUser = { id: user.id, name: user.name, email: user.email, phone: user.phone || null };
    return res.json({ token: signUserToken(safeUser), user: safeUser });
  } catch (err) {
    return next(err);
  }
});

async function loadUserProfile(userId) {
  const [rows] = await pool.query('SELECT id, name, email, phone, created_at FROM users WHERE id = ? LIMIT 1', [userId]);
  const user = rows[0];
  if (!user) return null;
  const [addresses] = await pool.query('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id ASC', [userId]);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    joinedAt: user.created_at,
    addresses: addresses.map((a) => ({
      id: a.id,
      label: a.label,
      fullName: a.full_name,
      phone: a.phone,
      line1: a.line1,
      line2: a.line2 || '',
      city: a.city,
      state: a.state,
      pincode: a.pincode,
      isDefault: Boolean(a.is_default),
    })),
  };
}

app.get('/api/users/me', requireUserAuth, async (req, res, next) => {
  try {
    const user = await loadUserProfile(req.user.id);
    if (!user) return res.status(401).json({ error: 'Account not found.' });
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
});

app.put('/api/users/profile', requireUserAuth, async (req, res, next) => {
  try {
    const name = clean(req.body.name ?? '', 120);
    const phone = String(req.body.phone ?? '').replace(/\D/g, '').slice(0, 20) || null;
    if (!name) return res.status(400).json({ error: 'Name is required.' });
    if (phone && !/^\d{6,15}$/.test(phone)) return res.status(400).json({ error: 'Enter a valid phone number.' });
    await pool.query('UPDATE users SET name = ?, phone = ? WHERE id = ?', [name, phone, req.user.id]);
    return res.json({ user: await loadUserProfile(req.user.id) });
  } catch (err) {
    return next(err);
  }
});

function readAddressInput(body) {
  const address = {
    label: clean(body.label, 40) || 'Home',
    fullName: clean(body.fullName, 160),
    phone: String(body.phone || '').replace(/\D/g, '').slice(0, 20),
    line1: clean(body.line1, 255),
    line2: clean(body.line2, 255) || null,
    city: clean(body.city, 100),
    state: clean(body.state, 100),
    pincode: clean(body.pincode, 10),
    isDefault: Boolean(body.isDefault),
  };
  if (!address.fullName || !address.line1 || !address.city || !address.state) return { error: 'Full name, address line, city and state are required.' };
  if (!isValidPhone(address.phone)) return { error: 'Enter a valid 10-digit phone number.' };
  if (!isPincode(address.pincode)) return { error: 'Enter a valid 6-digit PIN code.' };
  return { address };
}

app.get('/api/users/addresses', requireUserAuth, async (req, res, next) => {
  try {
    const user = await loadUserProfile(req.user.id);
    return res.json({ addresses: user?.addresses || [] });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/users/addresses', requireUserAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { address, error } = readAddressInput(req.body);
    if (error) return res.status(400).json({ error });
    const [countRows] = await conn.query('SELECT COUNT(*) AS n FROM addresses WHERE user_id = ?', [req.user.id]);
    if (Number(countRows[0].n) >= 10) return res.status(400).json({ error: 'You can save up to 10 addresses.' });
    await conn.beginTransaction();
    const makeDefault = address.isDefault || Number(countRows[0].n) === 0;
    if (makeDefault) await conn.query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [req.user.id]);
    await conn.query(
      `INSERT INTO addresses (user_id, label, full_name, phone, line1, line2, city, state, pincode, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, address.label, address.fullName, address.phone, address.line1, address.line2, address.city, address.state, address.pincode, makeDefault ? 1 : 0]
    );
    await conn.commit();
    return res.status(201).json({ addresses: (await loadUserProfile(req.user.id))?.addresses || [] });
  } catch (err) {
    await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    conn.release();
  }
});

app.put('/api/users/addresses/:id', requireUserAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const { address, error } = readAddressInput(req.body);
    if (error) return res.status(400).json({ error });
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT id FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE', [id, req.user.id]);
    if (!rows[0]) {
      await conn.rollback();
      return res.status(404).json({ error: 'Address not found.' });
    }
    if (address.isDefault) await conn.query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [req.user.id]);
    await conn.query(
      `UPDATE addresses SET label = ?, full_name = ?, phone = ?, line1 = ?, line2 = ?, city = ?, state = ?, pincode = ?,
        is_default = IF(?, 1, is_default) WHERE id = ? AND user_id = ?`,
      [address.label, address.fullName, address.phone, address.line1, address.line2, address.city, address.state, address.pincode, address.isDefault ? 1 : 0, id, req.user.id]
    );
    await conn.commit();
    return res.json({ addresses: (await loadUserProfile(req.user.id))?.addresses || [] });
  } catch (err) {
    await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    conn.release();
  }
});

app.post('/api/users/addresses/:id/default', requireUserAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const [rows] = await conn.query('SELECT id FROM addresses WHERE id = ? AND user_id = ? LIMIT 1', [id, req.user.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Address not found.' });
    await conn.beginTransaction();
    await conn.query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [req.user.id]);
    await conn.query('UPDATE addresses SET is_default = 1 WHERE id = ? AND user_id = ?', [id, req.user.id]);
    await conn.commit();
    return res.json({ addresses: (await loadUserProfile(req.user.id))?.addresses || [] });
  } catch (err) {
    await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    conn.release();
  }
});

app.delete('/api/users/addresses/:id', requireUserAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT id, is_default FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE', [id, req.user.id]);
    if (!rows[0]) {
      await conn.rollback();
      return res.status(404).json({ error: 'Address not found.' });
    }
    await conn.query('DELETE FROM addresses WHERE id = ? AND user_id = ?', [id, req.user.id]);
    if (rows[0].is_default) {
      const [left] = await conn.query('SELECT id FROM addresses WHERE user_id = ? ORDER BY id ASC LIMIT 1', [req.user.id]);
      if (left[0]) await conn.query('UPDATE addresses SET is_default = 1 WHERE id = ?', [left[0].id]);
    }
    await conn.commit();
    return res.json({ addresses: (await loadUserProfile(req.user.id))?.addresses || [] });
  } catch (err) {
    await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    conn.release();
  }
});

// Order history for the signed-in customer
app.get('/api/users/orders', requireUserAuth, async (req, res, next) => {
  try {
    const [orders] = await pool.query('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC', [req.user.id]);
    if (orders.length === 0) return res.json({ orders: [] });
    const [items] = await pool.query(
      'SELECT * FROM order_items WHERE order_id IN (?) ORDER BY id ASC',
      [orders.map((o) => o.id)]
    );
    const grouped = new Map();
    for (const it of items) {
      if (!grouped.has(it.order_id)) grouped.set(it.order_id, []);
      grouped.get(it.order_id).push(it);
    }
    return res.json({ orders: orders.map((o) => mapOrder(o, grouped.get(o.id) || [])) });
  } catch (err) {
    return next(err);
  }
});

// Wishlist for the signed-in customer (stored by product slug so storefront IDs stay stable)
app.get('/api/users/wishlist', requireUserAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT p.slug FROM wishlist w JOIN products p ON p.id = w.product_id WHERE w.user_id = ? ORDER BY w.created_at DESC',
      [req.user.id]
    );
    return res.json({ wishlist: rows.map((r) => r.slug) });
  } catch (err) {
    return next(err);
  }
});

async function findProductId(idOrSlug) {
  const key = String(idOrSlug || '').trim();
  if (!key) return null;
  const [rows] = await pool.query('SELECT id FROM products WHERE slug = ? OR id = ? LIMIT 1', [key, Number(key) || 0]);
  return rows[0]?.id || null;
}

app.post('/api/users/wishlist', requireUserAuth, async (req, res, next) => {
  try {
    const productId = await findProductId(req.body.product_id ?? req.body.productId);
    if (!productId) return res.status(404).json({ error: 'Product not found.' });
    await pool.query('INSERT IGNORE INTO wishlist (user_id, product_id) VALUES (?, ?)', [req.user.id, productId]);
    return res.status(201).json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

app.delete('/api/users/wishlist/:productId', requireUserAuth, async (req, res, next) => {
  try {
    const productId = await findProductId(req.params.productId);
    if (!productId) return res.status(404).json({ error: 'Product not found.' });
    await pool.query('DELETE FROM wishlist WHERE user_id = ? AND product_id = ?', [req.user.id, productId]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

/* =========================================================
 * ADMIN AUTH
 * ======================================================= */
app.post('/api/admin/login', authLimiter, async (req, res, next) => {
  try {
    const email = clean(req.body.email, 191).toLowerCase();
    const password = String(req.body.password || '');
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
    const [rows] = await pool.query('SELECT id, email, password_hash FROM admin WHERE LOWER(email) = ? LIMIT 1', [email]);
    const admin = rows[0];
    if (!admin || !(await bcrypt.compare(password, admin.password_hash))) {
      logger.warn('admin_login_failed', { reason: 'invalid_credentials' });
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
    if (!oldPassword || newPassword.length < 6 || newPassword.length > 100) {
      return res.status(400).json({ error: 'Provide old password and a new password (6 to 100 chars).' });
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

app.post('/api/admin/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const email = clean(req.body.email, 191).toLowerCase();
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email address is required.' });
    if (!isEmailConfigured()) {
      return res.status(503).json({ error: 'Email sending is not set up. Add SMTP values in server/.env, then try again.' });
    }
    const [rows] = await pool.query('SELECT id, email FROM admin WHERE LOWER(email) = ? LIMIT 1', [email]);
    const admin = rows[0];
    if (admin) {
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await pool.query('UPDATE password_resets SET used = 1 WHERE admin_id = ? AND used = 0', [admin.id]);
      await pool.query('INSERT INTO password_resets (admin_id, token_hash, expires_at) VALUES (?, ?, ?)', [
        admin.id,
        hashResetToken(token),
        expiresAt,
      ]);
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

app.post('/api/admin/reset-password', authLimiter, async (req, res, next) => {
  try {
    const token = clean(req.body.token, 200);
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

/* =========================================================
 * PROTECTED ADMIN ROUTES
 * ======================================================= */
app.get('/api/admin/dashboard', requireAuth, async (req, res, next) => {
  try {
    const monthParam = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : new Date().toISOString().slice(0, 7);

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
       GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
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

// Admin Orders list & status update
app.get('/api/admin/orders', requireAuth, async (_req, res, next) => {
  try {
    const [orders] = await pool.query('SELECT * FROM orders ORDER BY id DESC LIMIT 500');
    if (orders.length === 0) return res.json({ orders: [] });
    const [items] = await pool.query('SELECT * FROM order_items WHERE order_id IN (?) ORDER BY id ASC', [orders.map((o) => o.id)]);
    const grouped = new Map();
    for (const it of items) {
      if (!grouped.has(it.order_id)) grouped.set(it.order_id, []);
      grouped.get(it.order_id).push(it);
    }
    return res.json({
      orders: orders.map((o) => {
        const mapped = mapOrder(o, grouped.get(o.id) || []);
        // Keep the numeric id for admin actions and expose the receipt shape alongside it.
        return { ...o, ...mapped, id: o.id, order_code: o.order_code, order_status: o.status, subtotal: mapped.subtotal, total: mapped.total };
      }),
    });
  } catch (err) {
    return next(err);
  }
});

const ORDER_STATUSES = ['new', 'processing', 'shipped', 'delivered', 'cancelled'];

app.patch('/api/admin/orders/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const status = req.body.status;
    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Status must be one of: ${ORDER_STATUSES.join(', ')}.` });
    }
    const [result] = await pool.query('UPDATE orders SET status = ? WHERE id = ?', [status, id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Order not found.' });
    return res.json({ ok: true, id, status });
  } catch (err) {
    return next(err);
  }
});

// Revoke a compromised guest receipt token (admin only)
app.post('/api/admin/orders/:id/revoke-receipt', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [result] = await pool.query(
      'UPDATE orders SET receipt_token_revoked_at = NOW() WHERE id = ?',
      [id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Order not found.' });
    logger.info('receipt_token_revoked', { orderId: id });
    return res.json({ ok: true, id, revoked: true });
  } catch (err) {
    return next(err);
  }
});

// Notification outbox status & manual processing trigger (admin only, zero PII)
app.get('/api/admin/notifications/status', requireAuth, async (_req, res, next) => {
  try {
    return res.json({ summary: await getOutboxSummary() });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/admin/notifications/process', requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.body?.limit) || 20));
    const stats = await processNotificationOutbox({ limit });
    return res.json({ ok: true, stats });
  } catch (err) {
    return next(err);
  }
});

// Admin Products CRUD
app.get('/api/admin/products', requireAuth, async (_req, res, next) => {
  try {
    const products = await loadProducts({ includeInactive: true });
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

function parseVariantsInput(raw, fallbackPriceDelta = 0) {
  if (raw === undefined || raw === null || raw === '') return null;
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('Variants must be valid JSON.');
    }
  }
  if (!Array.isArray(parsed)) throw new Error('Variants must be a list.');
  return parsed.slice(0, 30).map((v, idx) => {
    const name = clean(v.name, 191);
    const key = slugify(v.variant_key || v.key || v.name) || `variant-${idx + 1}`;
    const priceDelta = Number(v.price_delta ?? v.priceDelta ?? fallbackPriceDelta) || 0;
    const stock = Number(v.stock);
    if (!name) throw new Error('Each variant needs a name.');
    if (!Number.isFinite(priceDelta)) throw new Error('Variant price change must be a number.');
    if (!Number.isInteger(stock) || stock < 0) throw new Error('Variant stock must be a non-negative integer.');
    return {
      variant_key: key.slice(0, 60),
      name,
      sku: clean(v.sku, 64) || null,
      color: clean(v.color, 16) || null,
      price_delta: priceDelta,
      stock,
      sort_order: idx,
    };
  });
}

app.post('/api/admin/products', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    const name = clean(req.body.name, 191);
    const title = clean(req.body.title, 191);
    const price = Number(req.body.price);
    const mrpInput = req.body.mrp !== undefined && req.body.mrp !== '' ? Number(req.body.mrp) : price;
    const categoryId = await resolveCategoryId(req.body.category_id ?? req.body.category);
    const description = clean(req.body.description, 5000);
    if (!name || !title || !Number.isFinite(price) || price < 0 || !categoryId) {
      return res.status(400).json({ error: 'Name, title, valid price, and valid category are required.' });
    }
    if (!Number.isFinite(mrpInput) || mrpInput < 0) return res.status(400).json({ error: 'MRP must be a valid number.' });

    const variants = parseVariantsInput(req.body.variants);
    const totalStock = variants
      ? variants.reduce((s, v) => s + v.stock, 0)
      : Number.isInteger(Number(req.body.stock)) && Number(req.body.stock) >= 0
        ? Number(req.body.stock)
        : 0;

    const slug = await uniqueSlug(req.body.slug || name);
    let image = clean(req.body.image_url, 512) || null;
    if (req.file) {
      const saved = await saveUpload(req.file);
      image = saved.url;
    }

    const [result] = await pool.query(
      `INSERT INTO products (slug, sku, name, title, price, mrp, category_id, description, image, stock, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [slug, clean(req.body.sku, 64) || null, name, title, price, mrpInput, categoryId, description, image, totalStock]
    );

    const finalVariants =
      variants && variants.length > 0
        ? variants
        : [{ variant_key: 'standard', name: 'Standard', sku: clean(req.body.sku, 64) || null, color: null, price_delta: 0, stock: totalStock, sort_order: 0 }];
    await pool.query(
      `INSERT INTO product_variants (product_id, variant_key, name, sku, color, price_delta, stock, sort_order)
       VALUES ${finalVariants.map(() => '(?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
      finalVariants.flatMap((v) => [result.insertId, v.variant_key, v.name, v.sku, v.color, v.price_delta, v.stock, v.sort_order])
    );

    const products = await loadProducts({ includeInactive: true });
    return res.status(201).json({ product: products.find((p) => p.id === result.insertId) });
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

    const name = clean(req.body.name ?? existing.name, 191);
    const title = clean(req.body.title ?? existing.title, 191);
    const price = Number(req.body.price ?? existing.price);
    const mrp = req.body.mrp !== undefined && req.body.mrp !== '' ? Number(req.body.mrp) : Number(existing.mrp ?? existing.price);
    const categoryId =
      req.body.category_id !== undefined || req.body.category !== undefined
        ? await resolveCategoryId(req.body.category_id ?? req.body.category)
        : existing.category_id;
    const description = clean(req.body.description ?? existing.description ?? '', 5000);
    if (!name || !title || !Number.isFinite(price) || price < 0 || !categoryId) {
      return res.status(400).json({ error: 'Name, title, valid price, and valid category are required.' });
    }
    if (!Number.isFinite(mrp) || mrp < 0) return res.status(400).json({ error: 'MRP must be a valid number.' });

    const variants = parseVariantsInput(req.body.variants);
    let image = existing.image;
    if (req.file) {
      const saved = await saveUpload(req.file);
      if (saved.url !== existing.image) await deleteUpload(existing.image);
      image = saved.url;
    } else if (req.body.image_url !== undefined) {
      image = clean(req.body.image_url, 512) || existing.image;
    }

    await pool.query(
      'UPDATE products SET name = ?, title = ?, price = ?, mrp = ?, category_id = ?, description = ?, image = ?, active = ? WHERE id = ?',
      [name, title, price, mrp, categoryId, description, image, req.body.active === undefined ? existing.active : req.body.active ? 1 : 0, id]
    );

    if (variants) {
      // Upsert by variant_key; keep existing ids so past orders and carts stay valid.
      const [existingVars] = await pool.query('SELECT * FROM product_variants WHERE product_id = ?', [id]);
      const keepKeys = new Set(variants.map((v) => v.variant_key));
      for (const old of existingVars) {
        if (!keepKeys.has(old.variant_key)) {
          const used = await pool.query('SELECT 1 FROM order_items WHERE variant_id = ? LIMIT 1', [old.id]);
          if (used[0].length === 0) await pool.query('DELETE FROM product_variants WHERE id = ?', [old.id]);
          else await pool.query('UPDATE product_variants SET stock = 0 WHERE id = ?', [old.id]);
        }
      }
      for (const v of variants) {
        const prev = existingVars.find((o) => o.variant_key === v.variant_key);
        if (prev) {
          await pool.query(
            'UPDATE product_variants SET name = ?, sku = ?, color = ?, price_delta = ?, stock = ?, sort_order = ? WHERE id = ?',
            [v.name, v.sku, v.color, v.price_delta, v.stock, v.sort_order, prev.id]
          );
        } else {
          await pool.query(
            'INSERT INTO product_variants (product_id, variant_key, name, sku, color, price_delta, stock, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [id, v.variant_key, v.name, v.sku, v.color, v.price_delta, v.stock, v.sort_order]
          );
        }
      }
      await pool.query(
        `UPDATE products p
         SET p.stock = (SELECT COALESCE(SUM(v.stock), 0) FROM product_variants v WHERE v.product_id = p.id)
         WHERE p.id = ? AND EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id)`,
        [id]
      );
    }

    const products = await loadProducts({ includeInactive: true });
    return res.json({ product: products.find((p) => p.id === id) });
  } catch (err) {
    return next(err);
  }
});

app.delete('/api/admin/products/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query('SELECT image FROM products WHERE id = ? LIMIT 1', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Product not found.' });
    const [ordered] = await pool.query('SELECT 1 FROM order_items WHERE product_id = ? LIMIT 1', [id]);
    if (ordered[0]) {
      // Keep the product row for past orders; hide it from the storefront instead.
      await pool.query('UPDATE products SET active = 0 WHERE id = ?', [id]);
      return res.json({ ok: true, hidden: true });
    }
    await pool.query('DELETE FROM products WHERE id = ?', [id]);
    await deleteUpload(rows[0].image);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Inventory Book — product and variant level stock
app.get('/api/admin/inventory', requireAuth, async (_req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.id, p.slug, p.name, p.title, p.sku, c.name AS category, p.image AS image_url, p.stock, p.active
      FROM products p
      JOIN categories c ON c.id = p.category_id
      ORDER BY p.stock ASC, p.id DESC
    `);
    const [variants] = await pool.query('SELECT * FROM product_variants ORDER BY product_id ASC, sort_order ASC, id ASC');
    const grouped = new Map();
    for (const v of variants) {
      if (!grouped.has(v.product_id)) grouped.set(v.product_id, []);
      grouped.get(v.product_id).push({
        id: v.id,
        variant_key: v.variant_key,
        name: v.name,
        sku: v.sku,
        color: v.color,
        price_delta: Number(v.price_delta) || 0,
        stock: Number(v.stock) || 0,
      });
    }
    return res.json({
      threshold: LOW_STOCK_THRESHOLD,
      items: rows.map((r) => {
        const vars = grouped.get(r.id) || [];
        const stock = vars.length > 0 ? vars.reduce((s, v) => s + v.stock, 0) : Number(r.stock);
        return { ...r, stock, variants: vars, lowStock: stock < LOW_STOCK_THRESHOLD };
      }),
    });
  } catch (err) {
    return next(err);
  }
});

app.patch('/api/admin/inventory/variants/:variantId', requireAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const variantId = Number(req.params.variantId);
    const stock = Number(req.body.stock);
    if (!Number.isInteger(stock) || stock < 0) return res.status(400).json({ error: 'Stock must be a non-negative integer.' });
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT id, product_id FROM product_variants WHERE id = ? FOR UPDATE', [variantId]);
    if (!rows[0]) {
      await conn.rollback();
      return res.status(404).json({ error: 'Variant not found.' });
    }
    await conn.query('UPDATE product_variants SET stock = ? WHERE id = ?', [stock, variantId]);
    await conn.query(
      `UPDATE products p
       SET p.stock = (SELECT COALESCE(SUM(v.stock), 0) FROM product_variants v WHERE v.product_id = p.id)
       WHERE p.id = ?`,
      [rows[0].product_id]
    );
    const [[prod]] = await conn.query('SELECT stock FROM products WHERE id = ?', [rows[0].product_id]);
    await conn.commit();
    return res.json({ ok: true, id: variantId, productId: rows[0].product_id, stock, productStock: Number(prod.stock), lowStock: Number(prod.stock) < LOW_STOCK_THRESHOLD });
  } catch (err) {
    await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    conn.release();
  }
});

app.patch('/api/admin/inventory/:id', requireAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const stock = Number(req.body.stock);
    if (!Number.isInteger(stock) || stock < 0) return res.status(400).json({ error: 'Stock must be a non-negative integer.' });
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT id FROM products WHERE id = ? FOR UPDATE', [id]);
    if (!rows[0]) {
      await conn.rollback();
      return res.status(404).json({ error: 'Product not found.' });
    }
    const [vars] = await conn.query('SELECT id, stock FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC, id ASC FOR UPDATE', [id]);
    if (vars.length === 1) {
      await conn.query('UPDATE product_variants SET stock = ? WHERE id = ?', [stock, vars[0].id]);
    } else if (vars.length > 1) {
      // Spread the new total across variants without touching existing proportions when possible.
      const currentTotal = vars.reduce((s, v) => s + Number(v.stock), 0);
      let remaining = stock;
      for (let i = 0; i < vars.length; i += 1) {
        const share =
          i === vars.length - 1
            ? remaining
            : currentTotal > 0
              ? Math.floor((Number(vars[i].stock) / currentTotal) * stock)
              : Math.floor(stock / vars.length);
        await conn.query('UPDATE product_variants SET stock = ? WHERE id = ?', [share, vars[i].id]);
        remaining -= share;
      }
    }
    await conn.query('UPDATE products SET stock = ? WHERE id = ?', [stock, id]);
    await conn.commit();
    return res.json({ ok: true, id, stock, lowStock: stock < LOW_STOCK_THRESHOLD });
  } catch (err) {
    await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    conn.release();
  }
});

// Coupons CRUD
app.get('/api/admin/coupons', requireAuth, async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, code, discount_type, value, min_subtotal, max_discount, expiry_date, active, active AS is_active FROM coupons ORDER BY id DESC'
    );
    return res.json({ coupons: rows });
  } catch (err) {
    return next(err);
  }
});

function readCouponInput(body) {
  const code = clean(body.code, 64).toUpperCase();
  const discountType = body.discount_type === 'percent' ? 'percent' : 'flat';
  const value = Number(body.value);
  const expiryDate = body.expiry_date ? String(body.expiry_date).slice(0, 10) : null;
  const active = (body.active ?? body.is_active) ? 1 : 0;
  const minSubtotal = body.min_subtotal === undefined || body.min_subtotal === '' ? 0 : Number(body.min_subtotal);
  const maxDiscount = body.max_discount === undefined || body.max_discount === '' || body.max_discount === null ? null : Number(body.max_discount);
  if (!code || !Number.isFinite(value) || value <= 0) return { error: 'Code and positive value are required.' };
  if (discountType === 'percent' && value > 100) return { error: 'Percent cannot exceed 100.' };
  if (!Number.isFinite(minSubtotal) || minSubtotal < 0) return { error: 'Minimum subtotal must be a valid number.' };
  if (maxDiscount !== null && (!Number.isFinite(maxDiscount) || maxDiscount < 0)) return { error: 'Maximum discount must be a valid number.' };
  if (expiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) return { error: 'Expiry date must use YYYY-MM-DD.' };
  return { coupon: { code, discountType, value, expiryDate, active, minSubtotal, maxDiscount } };
}

app.post('/api/admin/coupons', requireAuth, async (req, res, next) => {
  try {
    const { coupon, error } = readCouponInput(req.body);
    if (error) return res.status(400).json({ error });
    const [result] = await pool.query(
      'INSERT INTO coupons (code, discount_type, value, min_subtotal, max_discount, expiry_date, active) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [coupon.code, coupon.discountType, coupon.value, coupon.minSubtotal, coupon.maxDiscount, coupon.expiryDate, coupon.active]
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
    const { coupon, error } = readCouponInput(req.body);
    if (error) return res.status(400).json({ error });
    const [result] = await pool.query(
      'UPDATE coupons SET code = ?, discount_type = ?, value = ?, min_subtotal = ?, max_discount = ?, expiry_date = ?, active = ? WHERE id = ?',
      [coupon.code, coupon.discountType, coupon.value, coupon.minSubtotal, coupon.maxDiscount, coupon.expiryDate, coupon.active, id]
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
    const [result] = await pool.query('DELETE FROM coupons WHERE id = ?', [Number(req.params.id)]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Coupon not found.' });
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
    const name = clean(req.body.name, 120);
    const rating = Math.min(5, Math.max(1, Math.round(Number(req.body.rating) || 5)));
    const text = clean(req.body.text, 1500);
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
    const [result] = await pool.query('DELETE FROM reviews WHERE id = ?', [Number(req.params.id)]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Review not found.' });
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
    const title = clean(req.body.title ?? existing?.title ?? '', 191);
    const subtext = clean(req.body.subtitle ?? req.body.subtext ?? existing?.subtext ?? '', 2000);
    let image = existing?.image || null;
    if (req.file) {
      const saved = await saveUpload(req.file);
      await deleteUpload(existing?.image);
      image = saved.url;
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
    const saved = await saveUpload(req.file);
    const link = clean(req.body.link_url || req.body.link, 255) || null;
    await pool.query("INSERT INTO content_blocks (type, image, link) VALUES ('banner', ?, ?)", [saved.url, link]);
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
      const saved = await saveUpload(req.file);
      await deleteUpload(existing.image);
      image = saved.url;
    }
    const link = clean(req.body.link_url ?? req.body.link ?? existing.link ?? '', 255) || null;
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
    await pool.query('DELETE FROM content_blocks WHERE id = ?', [id]);
    await deleteUpload(rows[0].image);
    return res.json(await loadContentPayload());
  } catch (err) {
    return next(err);
  }
});

app.put('/api/admin/content/category-covers/:category', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Image file is required.' });
    const name = clean(req.params.category, 64).toLowerCase();
    const [rows] = await pool.query('SELECT * FROM categories WHERE LOWER(name) = ? LIMIT 1', [name]);
    if (!rows[0]) return res.status(404).json({ error: 'Category not found.' });
    const saved = await saveUpload(req.file);
    await deleteUpload(rows[0].cover_image);
    await pool.query('UPDATE categories SET cover_image = ? WHERE id = ?', [saved.url, rows[0].id]);
    return res.json(await loadContentPayload());
  } catch (err) {
    return next(err);
  }
});

app.put('/api/admin/content/general/:slot', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    const slot = clean(req.params.slot, 20).toLowerCase();
    if (!['about', 'footer'].includes(slot)) return res.status(400).json({ error: 'Invalid slot.' });
    if (!req.file) return res.status(400).json({ error: 'Image file is required.' });
    const type = `general:${slot}`;
    const saved = await saveUpload(req.file);
    const [rows] = await pool.query('SELECT * FROM content_blocks WHERE type = ? LIMIT 1', [type]);
    if (rows[0]) {
      await deleteUpload(rows[0].image);
      await pool.query('UPDATE content_blocks SET image = ? WHERE id = ?', [saved.url, rows[0].id]);
    } else {
      await pool.query('INSERT INTO content_blocks (type, title, image) VALUES (?, ?, ?)', [type, slot, saved.url]);
    }
    return res.json(await loadContentPayload());
  } catch (err) {
    return next(err);
  }
});

// 404 for unknown API routes
app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));

app.use((err, req, res, _next) => {
  const code = err.code || '';
  const isDbDown = ['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'PROTOCOL_CONNECTION_LOST'].includes(code);
  const status = err.status || 500;
  logger.error('api_error', {
    method: req?.method,
    path: req?.path,
    status: isDbDown ? 503 : status,
    code: code || undefined,
    message: err.message,
  });
  if (isDbDown) {
    return res.status(503).json({ error: 'Database is temporarily unavailable. Please try again shortly.' });
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'Image is too large. Maximum size is 5 MB.' });
  }
  if (err.name === 'MulterError' || err.message === 'Only JPG, PNG, and WEBP images are allowed.') {
    return res.status(400).json({ error: err.message });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload is too large.' });
  }
  if (status >= 500 && IS_PROD) {
    return res.status(status).json({ error: 'An unexpected server error occurred.' });
  }
  return res.status(status).json({ error: err.message || 'Server error.' });
});

const port = Number(process.env.PORT) || 4000;
const server = app.listen(port, '0.0.0.0', () => {
  logger.info('server_started', {
    port,
    env: process.env.NODE_ENV || 'development',
    razorpayConfigured: isRazorpayConfigured(),
    razorpayMode: getRazorpayMode(),
    webhookConfigured: isRazorpayWebhookConfigured(),
  });
});

function shutdown(signal) {
  logger.info('server_shutdown_start', { signal });
  server.close(async () => {
    try {
      await closePool();
    } catch {
      // ignore close errors during exit
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
