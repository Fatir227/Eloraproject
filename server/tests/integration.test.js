// End-to-end backend test: runs against a real Express server + real MySQL database
// and a local mock of the Razorpay HTTP API (no internet or real keys needed).
//
// Usage: npm test   (from the server/ folder; MySQL must be running and seeded)
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.join(__dirname, '..');
dotenv.config({ path: path.join(SERVER_DIR, '.env') });

const API_PORT = 4099;
const MOCK_PORT = 4100;
const BASE = `http://127.0.0.1:${API_PORT}`;
const MOCK_BASE = `http://127.0.0.1:${MOCK_PORT}`;
const KEY_SECRET = 'test_secret_mock';
const WEBHOOK_SECRET = 'whsec_test_mock';
const RUN_ID = Date.now().toString(36);
const TEST_EMAIL = `test-${RUN_ID}@example.com`;
const TEST_PASSWORD = 'TestPass123';

let passed = 0;
let failed = 0;
const failures = [];

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  ok   ${name}`);
  } else {
    failed += 1;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function api(method, urlPath, { body, token, headers = {}, raw } = {}) {
  const res = await fetch(`${BASE}${urlPath}`, {
    method,
    headers: {
      ...(body && !raw ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: raw ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}

/* ---------------- Mock Razorpay ---------------- */
const mockPayments = new Map();
let mockOrderSeq = 0;

const mockServer = http.createServer((req, res) => {
  let data = '';
  req.on('data', (c) => {
    data += c;
  });
  req.on('end', () => {
    const send = (status, payload) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
    };
    if (req.method === 'POST' && req.url === '/v1/orders') {
      mockOrderSeq += 1;
      let body = {};
      try {
        body = JSON.parse(data || '{}');
      } catch {
        body = {};
      }
      return send(200, {
        id: `order_mock_${RUN_ID}_${mockOrderSeq}`,
        entity: 'order',
        amount: body.amount,
        currency: body.currency || 'INR',
        receipt: body.receipt,
        status: 'created',
      });
    }
    if (req.method === 'POST' && req.url === '/__register') {
      const body = JSON.parse(data || '{}');
      mockPayments.set(body.payment_id, {
        id: body.payment_id,
        entity: 'payment',
        order_id: body.order_id,
        amount: body.amount,
        currency: body.currency !== undefined ? body.currency : 'INR',
        status: body.status || 'captured',
        method: 'upi',
      });
      return send(200, { ok: true });
    }
    const payMatch = req.url.match(/^\/v1\/payments\/([^/?]+)/);
    if (req.method === 'GET' && payMatch) {
      const pid = decodeURIComponent(payMatch[1]);
      if (pid.startsWith('pay_timeout_')) {
        // Simulate a slow upstream Razorpay API response to test timeout handling.
        setTimeout(() => {
          if (!res.writableEnded) send(504, { error: { description: 'timeout' } });
        }, 1200);
        return;
      }
      const p = mockPayments.get(pid);
      if (!p) return send(404, { error: { code: 'BAD_REQUEST_ERROR', description: 'payment not found' } });
      return send(200, p);
    }
    return send(404, { error: { code: 'BAD_REQUEST_ERROR', description: 'unknown mock route' } });
  });
});

function signPayment(orderId, paymentId) {
  return crypto.createHmac('sha256', KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
}

function signWebhook(raw) {
  return crypto.createHmac('sha256', WEBHOOK_SECRET).update(raw).digest('hex');
}

async function waitForServer(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return true;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function main() {
  await new Promise((resolve) => mockServer.listen(MOCK_PORT, '127.0.0.1', resolve));

  const child = spawn(process.execPath, ['server.js'], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      PORT: String(API_PORT),
      RAZORPAY_KEY_ID: 'rzp_test_mock',
      RAZORPAY_KEY_SECRET: KEY_SECRET,
      RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
      RAZORPAY_API_URL: MOCK_BASE,
      RAZORPAY_TIMEOUT_MS: '500',
      JWT_SECRET: process.env.JWT_SECRET || 'integration-test-secret-value-1234567890',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLogs = '';
  child.stdout.on('data', (d) => {
    serverLogs += d.toString();
  });
  child.stderr.on('data', (d) => {
    serverLogs += d.toString();
  });

  const db = await mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'elara_store',
  });

  const createdOrderIds = [];
  const createdCouponIds = [];
  const createdReviewIds = [];
  let userId = null;
  let adminToken = '';
  let userToken = '';
  const originalStocks = new Map(); // variant_id -> stock

  try {
    const up = await waitForServer();
    check('server starts and /api/health responds', up, serverLogs.slice(-400));
    if (!up) throw new Error('Server did not start');

    /* ---------- Public catalogue ---------- */
    console.log('\nCatalogue / public API');
    const health = await api('GET', '/api/health');
    check('health returns db up', health.status === 200 && health.json?.db === 'up');
    check('health reports razorpay configured in test mode without exposing keys', health.json?.payments?.razorpayConfigured === true && health.json?.payments?.mode === 'test' && health.json?.payments?.webhookConfigured === true && Boolean(health.json?.env) && !JSON.stringify(health.json || {}).includes(KEY_SECRET));
    check('helmet security headers present and x-powered-by removed', health.headers.get('x-content-type-options') === 'nosniff' && !health.headers.get('x-powered-by'));

    const productsRes = await api('GET', '/api/products');
    const products = productsRes.json?.products || [];
    check('GET /api/products returns catalogue', productsRes.status === 200 && products.length >= 8, `count=${products.length}`);
    const pagedRes = await api('GET', '/api/products?page=1&limit=3');
    check('GET /api/products supports server-side pagination', pagedRes.status === 200 && pagedRes.json?.products?.length === 3 && pagedRes.json?.pagination?.page === 1 && pagedRes.json?.pagination?.total >= 8 && pagedRes.headers.get('cache-control')?.includes('max-age=30'));
    const nazara = products.find((p) => p.slug === 'nazara-evil-eye-drops');
    check('product slug matches storefront URL', Boolean(nazara));
    check('product includes variants with stock', Array.isArray(nazara?.variants) && nazara.variants.length === 2);
    check('product image key preserved', nazara?.image === 'image_1', `image=${nazara?.image}`);
    check('product specs are returned', Boolean(nazara?.specs?.material));

    const single = await api('GET', '/api/products/nazara-evil-eye-drops');
    check('GET /api/products/:slug works', single.status === 200 && single.json?.product?.slug === 'nazara-evil-eye-drops');
    const missing = await api('GET', '/api/products/does-not-exist');
    check('unknown product returns 404', missing.status === 404);

    const cats = await api('GET', '/api/categories');
    check('categories endpoint returns 4 categories', cats.status === 200 && cats.json?.categories?.length === 4);

    /* ---------- Coupons ---------- */
    console.log('\nCoupons');
    const c1 = await api('POST', '/api/coupons/validate', { body: { code: 'ELARA10', subtotal: 1000 } });
    check('ELARA10 gives 10% (capped 400)', c1.status === 200 && c1.json?.discount === 100, JSON.stringify(c1.json));
    const c2 = await api('POST', '/api/coupons/validate', { body: { code: 'ELARA10', subtotal: 10000 } });
    check('ELARA10 caps discount at 400', c2.json?.discount === 400, JSON.stringify(c2.json));
    const c3 = await api('POST', '/api/coupons/validate', { body: { code: 'FIRST150', subtotal: 500 } });
    check('FIRST150 rejects subtotal below minimum', c3.status === 400);
    const c4 = await api('POST', '/api/coupons/validate', { body: { code: 'NOPE', subtotal: 1000 } });
    check('unknown coupon rejected', c4.status === 400);

    /* ---------- Customer auth ---------- */
    console.log('\nCustomer auth + account');
    const reg = await api('POST', '/api/users/register', {
      body: { name: 'Test Buyer', email: TEST_EMAIL, phone: '9845012345', password: TEST_PASSWORD },
    });
    check('register returns token + user', reg.status === 201 && Boolean(reg.json?.token), JSON.stringify(reg.json));
    userToken = reg.json?.token || '';
    userId = reg.json?.user?.id || null;

    const dup = await api('POST', '/api/users/register', {
      body: { name: 'Test Buyer', email: TEST_EMAIL, phone: '9845012345', password: TEST_PASSWORD },
    });
    check('duplicate email returns 409', dup.status === 409);

    const badLogin = await api('POST', '/api/users/login', { body: { email: TEST_EMAIL, password: 'wrong-password' } });
    check('login with wrong password returns 401', badLogin.status === 401);
    const login = await api('POST', '/api/users/login', { body: { email: TEST_EMAIL, password: TEST_PASSWORD } });
    check('login with correct password returns token', login.status === 200 && Boolean(login.json?.token));
    userToken = login.json?.token || userToken;

    const [[pwRow]] = await db.query('SELECT password_hash FROM users WHERE email = ?', [TEST_EMAIL]);
    check('password stored as bcrypt hash (not plaintext)', pwRow?.password_hash?.startsWith('$2') && pwRow.password_hash !== TEST_PASSWORD);

    const me = await api('GET', '/api/users/me', { token: userToken });
    check('GET /api/users/me works with no-store header', me.status === 200 && me.json?.user?.email === TEST_EMAIL && me.headers.get('cache-control') === 'no-store');
    const noAuth = await api('GET', '/api/users/me');
    check('GET /api/users/me without token returns 401', noAuth.status === 401);

    const prof = await api('PUT', '/api/users/profile', { token: userToken, body: { name: 'Test Buyer Updated', phone: '9845012346' } });
    check('profile update persists', prof.status === 200 && prof.json?.user?.name === 'Test Buyer Updated');

    const addr = await api('POST', '/api/users/addresses', {
      token: userToken,
      body: {
        label: 'Home',
        fullName: 'Test Buyer Updated',
        phone: '9845012346',
        line1: '14, Test Street',
        line2: 'Near Park',
        city: 'Hubli',
        state: 'Karnataka',
        pincode: '580020',
        isDefault: true,
      },
    });
    const addrId = addr.json?.addresses?.[0]?.id;
    check('address create works and is default', addr.status === 201 && addr.json?.addresses?.length === 1 && addr.json.addresses[0].isDefault === true);
    const addrBad = await api('POST', '/api/users/addresses', { token: userToken, body: { fullName: 'x', phone: '9845012346', line1: 'a', city: 'b', state: 'c', pincode: '12' } });
    check('address validation rejects bad pincode', addrBad.status === 400);
    const addrUpd = await api('PUT', `/api/users/addresses/${addrId}`, {
      token: userToken,
      body: { label: 'Work', fullName: 'Test Buyer Updated', phone: '9845012346', line1: '15, Test Street', city: 'Hubli', state: 'Karnataka', pincode: '580020', isDefault: true },
    });
    check('address update persists', addrUpd.status === 200 && addrUpd.json?.addresses?.[0]?.label === 'Work');
    const addr2 = await api('POST', '/api/users/addresses', {
      token: userToken,
      body: { label: 'Home', fullName: 'Test Buyer Updated', phone: '9845012346', line1: '16, Test Street', city: 'Hubli', state: 'Karnataka', pincode: '580021', isDefault: false },
    });
    const addr2Id = addr2.json?.addresses?.find((a) => a.label === 'Home')?.id;
    const setDef = await api('POST', `/api/users/addresses/${addr2Id}/default`, { token: userToken });
    check('set default address works', setDef.status === 200 && setDef.json?.addresses?.find((a) => a.id === addr2Id)?.isDefault === true);
    const delAddr = await api('DELETE', `/api/users/addresses/${addr2Id}`, { token: userToken });
    check('delete address works', delAddr.status === 200 && delAddr.json?.addresses?.length === 1);

    const otherMe = await api('GET', '/api/users/addresses', { token: 'not-a-real-token' });
    check('invalid token is rejected', otherMe.status === 401);

    /* ---------- Wishlist ---------- */
    console.log('\nWishlist');
    const wAdd = await api('POST', '/api/users/wishlist', { token: userToken, body: { product_id: 'tara-gold-bangles' } });
    check('wishlist add works', wAdd.status === 201);
    const wList = await api('GET', '/api/users/wishlist', { token: userToken });
    check('wishlist list contains product slug', wList.json?.wishlist?.includes('tara-gold-bangles'));
    const wDel = await api('DELETE', '/api/users/wishlist/tara-gold-bangles', { token: userToken });
    check('wishlist remove works', wDel.status === 200);

    /* ---------- Admin auth ---------- */
    console.log('\nAdmin auth');
    const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const adminPassword = String(process.env.ADMIN_PASSWORD || '');
    if (!adminEmail || !adminPassword) throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set in server/.env for the test run.');
    const adminBad = await api('POST', '/api/admin/login', { body: { email: adminEmail, password: 'wrong' } });
    check('admin login with wrong password returns 401', adminBad.status === 401);
    const adminLogin = await api('POST', '/api/admin/login', { body: { email: adminEmail, password: adminPassword } });
    adminToken = adminLogin.json?.token || '';
    check('admin login returns token', adminLogin.status === 200 && Boolean(adminToken));
    const admNoToken = await api('GET', '/api/admin/dashboard');
    check('admin API rejects missing token', admNoToken.status === 401);
    const admUserToken = await api('GET', '/api/admin/dashboard', { token: userToken });
    check('admin API rejects customer token', admUserToken.status === 401);

    /* ---------- Checkout + Razorpay mock ---------- */
    console.log('\nCheckout, payment verification and stock');
    const tara = products.find((p) => p.slug === 'tara-gold-bangles');
    const taraVariant = tara.variants.find((v) => v.variant_key === 'size-2-6');
    originalStocks.set(taraVariant.id, taraVariant.stock);
    const payBase = {
      customer: { name: 'Test Buyer', email: TEST_EMAIL, phone: '9845012345' },
      address: { line1: '1 Test Road', line2: '', city: 'Hubli', state: 'Karnataka', pincode: '580020' },
      shippingMethod: 'standard',
      paymentMethod: 'upi',
      giftNote: 'Happy Birthday',
    };

    const serverPriceRes = await api('POST', '/api/orders', {
      token: userToken,
      body: {
        ...payBase,
        couponCode: 'ELARA10',
        items: [{ product_id: tara.id, variant_id: taraVariant.id, quantity: 2, price: 1 }], // fake client price must be ignored
      },
    });
    check('POST /api/orders creates Razorpay order', serverPriceRes.status === 201, JSON.stringify(serverPriceRes.json));
    const order1 = serverPriceRes.json;
    if (order1?.orderId) createdOrderIds.push(order1.orderId);
    const expectedAmount = Math.round(799 * 2 * 0.9) + 0; // 1598 - 160 discount, free shipping (>=999)
    check('server computes price from DB and coupon', order1?.amount === expectedAmount, `got=${order1?.amount} expected=${expectedAmount}`);
    check('response never exposes key secret', !JSON.stringify(order1 || {}).includes(KEY_SECRET));

    const [[dbOrder1]] = await db.query('SELECT * FROM orders WHERE id = ?', [order1.orderId]);
    check('order row linked to customer and stores variant', dbOrder1?.user_id === userId && dbOrder1?.payment_status === 'pending' && dbOrder1?.gift_note === 'Happy Birthday');
    const [dbItems1] = await db.query('SELECT * FROM order_items WHERE order_id = ?', [order1.orderId]);
    check('order item stores variant_id and snapshot name', dbItems1[0]?.variant_id === taraVariant.id && dbItems1[0]?.variant_name === taraVariant.name && Number(dbItems1[0]?.price_at_purchase) === 799);

    const [[stockBefore]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [taraVariant.id]);
    check('stock is not reduced before payment', Number(stockBefore.stock) === taraVariant.stock);

    // 1) Invalid signature must fail and mark the order failed.
    const badVerify = await api('POST', '/api/orders/verify', {
      body: { razorpay_order_id: order1.razorpayOrderId, razorpay_payment_id: 'pay_bad_sig', razorpay_signature: 'deadbeef' },
    });
    check('verify rejects invalid signature', badVerify.status === 400);
    const [[afterBad]] = await db.query('SELECT payment_status FROM orders WHERE id = ?', [order1.orderId]);
    check('failed signature marks order failed', afterBad.payment_status === 'failed');

    // 2) Correct signature, but payment amount mismatch at gateway -> rejected.
    const order2 = (
      await api('POST', '/api/orders', {
        token: userToken,
        body: { ...payBase, items: [{ product_id: tara.id, variant_id: taraVariant.id, quantity: 1 }] },
      })
    ).json;
    createdOrderIds.push(order2.orderId);
    const payWrong = `pay_wrong_${RUN_ID}`;
    await fetch(`${MOCK_BASE}/__register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_id: payWrong, order_id: order2.razorpayOrderId, amount: 100, currency: 'INR' }),
    });
    const wrongAmount = await api('POST', '/api/orders/verify', {
      body: { razorpay_order_id: order2.razorpayOrderId, razorpay_payment_id: payWrong, razorpay_signature: signPayment(order2.razorpayOrderId, payWrong) },
    });
    check('verify rejects payment amount mismatch', wrongAmount.status === 400, JSON.stringify(wrongAmount.json));

    // 2b) Correct signature and amount, but currency mismatch (USD) -> rejected.
    const payUsd = `pay_usd_${RUN_ID}`;
    await fetch(`${MOCK_BASE}/__register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_id: payUsd, order_id: order2.razorpayOrderId, amount: Math.round(order2.amount * 100), currency: 'USD' }),
    });
    const wrongCurrency = await api('POST', '/api/orders/verify', {
      body: { razorpay_order_id: order2.razorpayOrderId, razorpay_payment_id: payUsd, razorpay_signature: signPayment(order2.razorpayOrderId, payUsd) },
    });
    check('verify rejects payment currency mismatch (USD)', wrongCurrency.status === 400, JSON.stringify(wrongCurrency.json));

    // 2c) Missing currency field -> rejected strictly (no silent INR default).
    const payNoCur = `pay_nocur_${RUN_ID}`;
    await fetch(`${MOCK_BASE}/__register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_id: payNoCur, order_id: order2.razorpayOrderId, amount: Math.round(order2.amount * 100), currency: '' }),
    });
    const missingCurrency = await api('POST', '/api/orders/verify', {
      body: { razorpay_order_id: order2.razorpayOrderId, razorpay_payment_id: payNoCur, razorpay_signature: signPayment(order2.razorpayOrderId, payNoCur) },
    });
    check('verify rejects missing payment currency', missingCurrency.status === 400, JSON.stringify(missingCurrency.json));

    // 3) Valid payment: paid + stock decremented once; repeat verify is idempotent.
    const order3 = (
      await api('POST', '/api/orders', {
        token: userToken,
        body: { ...payBase, items: [{ product_id: tara.id, variant_id: taraVariant.id, quantity: 2 }] },
      })
    ).json;
    createdOrderIds.push(order3.orderId);
    const pay3 = `pay_ok_${RUN_ID}_1`;
    await fetch(`${MOCK_BASE}/__register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_id: pay3, order_id: order3.razorpayOrderId, amount: Math.round(order3.amount * 100), currency: 'INR' }),
    });
    const verify3 = await api('POST', '/api/orders/verify', {
      body: { razorpay_order_id: order3.razorpayOrderId, razorpay_payment_id: pay3, razorpay_signature: signPayment(order3.razorpayOrderId, pay3) },
    });
    check('valid payment verifies', verify3.status === 200 && verify3.json?.verified === true && verify3.json?.order?.paymentStatus === 'paid', JSON.stringify(verify3.json));
    check('order receipt includes variant name and items', verify3.json?.order?.items?.[0]?.variantName === taraVariant.name && verify3.json?.order?.items?.[0]?.quantity === 2);
    const [[stockAfter3]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [taraVariant.id]);
    check('variant stock decremented after payment', Number(stockAfter3.stock) === taraVariant.stock - 2, `stock=${stockAfter3.stock}`);
    const [[prodAfter3]] = await db.query('SELECT stock FROM products WHERE id = ?', [tara.id]);
    check('product stock recomputed from variants', Number(prodAfter3.stock) === Number(stockAfter3.stock) + 5 + 4, `product stock=${prodAfter3.stock}`);

    const verifyAgain = await api('POST', '/api/orders/verify', {
      body: { razorpay_order_id: order3.razorpayOrderId, razorpay_payment_id: pay3, razorpay_signature: signPayment(order3.razorpayOrderId, pay3) },
    });
    const [[stockAgain]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [taraVariant.id]);
    check('repeat verify is idempotent (no double stock decrement)', verifyAgain.status === 200 && Number(stockAgain.stock) === Number(stockAfter3.stock));

    // 3b) Network timeout during payment verification -> 504 without modifying order/stock.
    const payTimeout = `pay_timeout_${RUN_ID}`;
    const timeoutRes = await api('POST', '/api/orders/verify', {
      body: { razorpay_order_id: order2.razorpayOrderId, razorpay_payment_id: payTimeout, razorpay_signature: signPayment(order2.razorpayOrderId, payTimeout) },
    });
    check('verify handles upstream Razorpay timeout with 504', timeoutRes.status === 504, `status=${timeoutRes.status}`);

    const payDup = `pay_ok_${RUN_ID}_2`;
    await fetch(`${MOCK_BASE}/__register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_id: payDup, order_id: order3.razorpayOrderId, amount: Math.round(order3.amount * 100), currency: 'INR' }),
    });
    const dupPay = await api('POST', '/api/orders/verify', {
      body: { razorpay_order_id: order3.razorpayOrderId, razorpay_payment_id: payDup, razorpay_signature: signPayment(order3.razorpayOrderId, payDup) },
    });
    const [[stockDup]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [taraVariant.id]);
    check('second payment on paid order flagged as duplicate', dupPay.status === 409 && Number(stockDup.stock) === Number(stockAfter3.stock));

    // 4) Webhook: payment.captured marks paid and decrements once.
    const order4 = (
      await api('POST', '/api/orders', {
        token: userToken,
        body: { ...payBase, items: [{ product_id: tara.id, variant_id: taraVariant.id, quantity: 1 }] },
      })
    ).json;
    createdOrderIds.push(order4.orderId);
    const whPayload = {
      event: 'payment.captured',
      payload: { payment: { entity: { id: `pay_wh_${RUN_ID}`, order_id: order4.razorpayOrderId, amount: Math.round(order4.amount * 100), currency: 'INR', method: 'upi', status: 'captured' } } },
    };
    const whRaw = JSON.stringify(whPayload);
    const whBad = await api('POST', '/api/payments/webhook', { body: whRaw, raw: true, headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': 'bad' } });
    check('webhook rejects invalid signature', whBad.status === 400);
    const whOk = await api('POST', '/api/payments/webhook', { body: whRaw, raw: true, headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': signWebhook(whRaw) } });
    check('webhook accepts valid signature', whOk.status === 200 && whOk.json?.ok === true);
    const [[whOrder]] = await db.query('SELECT payment_status FROM orders WHERE id = ?', [order4.orderId]);
    const [[stockWh]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [taraVariant.id]);
    check('webhook marks order paid and decrements stock', whOrder.payment_status === 'paid' && Number(stockWh.stock) === taraVariant.stock - 3);
    await api('POST', '/api/payments/webhook', { body: whRaw, raw: true, headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': signWebhook(whRaw) } });
    const [[stockWh2]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [taraVariant.id]);
    check('repeat webhook does not decrement stock again', Number(stockWh2.stock) === Number(stockWh.stock));

    // 4b) Webhook: payment.failed marks pending order failed without deducting stock, then retry succeeds once.
    const orderRetry = (
      await api('POST', '/api/orders', {
        token: userToken,
        body: { ...payBase, items: [{ product_id: tara.id, variant_id: taraVariant.id, quantity: 1 }] },
      })
    ).json;
    createdOrderIds.push(orderRetry.orderId);
    const failRaw = JSON.stringify({
      event: 'payment.failed',
      payload: { payment: { entity: { id: `pay_fail_${RUN_ID}`, order_id: orderRetry.razorpayOrderId, amount: Math.round(orderRetry.amount * 100), currency: 'INR', error_description: 'Card declined' } } },
    });
    const whFail = await api('POST', '/api/payments/webhook', { body: failRaw, raw: true, headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': signWebhook(failRaw) } });
    const [[failedRow]] = await db.query('SELECT payment_status FROM orders WHERE id = ?', [orderRetry.orderId]);
    const [[stockAfterFail]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [taraVariant.id]);
    check('webhook payment.failed marks order failed without stock change', whFail.status === 200 && failedRow.payment_status === 'failed' && Number(stockAfterFail.stock) === Number(stockWh.stock));

    const payRetryOk = `pay_retry_ok_${RUN_ID}`;
    await fetch(`${MOCK_BASE}/__register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_id: payRetryOk, order_id: orderRetry.razorpayOrderId, amount: Math.round(orderRetry.amount * 100), currency: 'INR' }),
    });
    const retryVerify = await api('POST', '/api/orders/verify', {
      body: { razorpay_order_id: orderRetry.razorpayOrderId, razorpay_payment_id: payRetryOk, razorpay_signature: signPayment(orderRetry.razorpayOrderId, payRetryOk) },
    });
    const [[stockAfterRetry]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [taraVariant.id]);
    check('payment retry after failure succeeds and deducts stock once', retryVerify.status === 200 && retryVerify.json?.order?.paymentStatus === 'paid' && Number(stockAfterRetry.stock) === Number(stockWh.stock) - 1);

    // 4c) Webhook: order.paid + currency mismatch ignored safely + duplicate idempotency.
    const orderPaidEv = (
      await api('POST', '/api/orders', {
        token: userToken,
        body: { ...payBase, items: [{ product_id: tara.id, variant_id: taraVariant.id, quantity: 1 }] },
      })
    ).json;
    createdOrderIds.push(orderPaidEv.orderId);
    const badCurWh = JSON.stringify({
      event: 'order.paid',
      payload: { payment: { entity: { id: `pay_op_bad_${RUN_ID}`, order_id: orderPaidEv.razorpayOrderId, amount: Math.round(orderPaidEv.amount * 100), currency: 'USD', method: 'card' } } },
    });
    await api('POST', '/api/payments/webhook', { body: badCurWh, raw: true, headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': signWebhook(badCurWh) } });
    const [[stillPending]] = await db.query('SELECT payment_status FROM orders WHERE id = ?', [orderPaidEv.orderId]);
    check('webhook order.paid ignores currency mismatch without updating order', stillPending.payment_status === 'pending');

    const opRaw = JSON.stringify({
      event: 'order.paid',
      payload: {
        order: { entity: { id: orderPaidEv.razorpayOrderId, status: 'paid' } },
        payment: { entity: { id: `pay_op_${RUN_ID}`, order_id: orderPaidEv.razorpayOrderId, amount: Math.round(orderPaidEv.amount * 100), currency: 'INR', method: 'card' } },
      },
    });
    const opOk = await api('POST', '/api/payments/webhook', { body: opRaw, raw: true, headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': signWebhook(opRaw) } });
    const [[stockOp1]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [taraVariant.id]);
    const opDup = await api('POST', '/api/payments/webhook', { body: opRaw, raw: true, headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': signWebhook(opRaw) } });
    const [[stockOp2]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [taraVariant.id]);
    check('webhook order.paid marks paid once and ignores duplicate', opOk.status === 200 && opOk.json?.newlyPaid === true && opDup.status === 200 && opDup.json?.newlyPaid === false && Number(stockOp1.stock) === Number(stockAfterRetry.stock) - 1 && Number(stockOp2.stock) === Number(stockOp1.stock));

    // 5) Cancel flow releases order without touching stock.
    const order5 = (
      await api('POST', '/api/orders', {
        token: userToken,
        body: { ...payBase, items: [{ product_id: tara.id, variant_id: taraVariant.id, quantity: 1 }] },
      })
    ).json;
    createdOrderIds.push(order5.orderId);
    const cancel = await api('POST', '/api/orders/cancel', { body: { razorpay_order_id: order5.razorpayOrderId } });
    const [[cancelRow]] = await db.query('SELECT payment_status, status FROM orders WHERE id = ?', [order5.orderId]);
    const [[stockCancel]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [taraVariant.id]);
    check('cancelled order has no stock change', cancel.status === 200 && cancelRow.payment_status === 'cancelled' && Number(stockCancel.stock) === Number(stockOp2.stock));

    // 6) Stock guard: never oversell.
    const zoya = products.find((p) => p.slug === 'zoya-emerald-drops');
    const zoyaVar = zoya.variants.find((v) => v.variant_key === 'deep-emerald');
    originalStocks.set(zoyaVar.id, zoyaVar.stock);
    const tooMany = await api('POST', '/api/orders', {
      body: { ...payBase, customer: { name: 'Guest', email: `guest-${RUN_ID}@example.com`, phone: '9845012345' }, items: [{ product_id: zoya.id, variant_id: zoyaVar.id, quantity: zoyaVar.stock + 1 }] },
    });
    check('order above available stock is rejected with 409', tooMany.status === 409, JSON.stringify(tooMany.json));

    // Two guests try to buy the same last unit: second payment must fail at stock guard.
    const [[zoyaNow]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [zoyaVar.id]);
    // temporarily set to 1 via admin, then restore later
    await api('PATCH', `/api/admin/inventory/variants/${zoyaVar.id}`, { token: adminToken, body: { stock: 1 } });
    const guestA = (await api('POST', '/api/orders', { body: { ...payBase, customer: { name: 'Guest A', email: `ga-${RUN_ID}@example.com`, phone: '9845012345' }, items: [{ product_id: zoya.id, variant_id: zoyaVar.id, quantity: 1 }] } })).json;
    const guestB = (await api('POST', '/api/orders', { body: { ...payBase, customer: { name: 'Guest B', email: `gb-${RUN_ID}@example.com`, phone: '9845012345' }, items: [{ product_id: zoya.id, variant_id: zoyaVar.id, quantity: 1 }] } })).json;
    createdOrderIds.push(guestA.orderId, guestB.orderId);
    const payA = `pay_gA_${RUN_ID}`;
    const payB = `pay_gB_${RUN_ID}`;
    for (const [pid, ord] of [[payA, guestA], [payB, guestB]]) {
      await fetch(`${MOCK_BASE}/__register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_id: pid, order_id: ord.razorpayOrderId, amount: Math.round(ord.amount * 100), currency: 'INR' }),
      });
    }
    const vA = await api('POST', '/api/orders/verify', { body: { razorpay_order_id: guestA.razorpayOrderId, razorpay_payment_id: payA, razorpay_signature: signPayment(guestA.razorpayOrderId, payA) } });
    const vB = await api('POST', '/api/orders/verify', { body: { razorpay_order_id: guestB.razorpayOrderId, razorpay_payment_id: payB, razorpay_signature: signPayment(guestB.razorpayOrderId, payB) } });
    const [[zoyaEnd]] = await db.query('SELECT stock FROM product_variants WHERE id = ?', [zoyaVar.id]);
    check('first buyer gets the last unit, second buyer is blocked (no negative stock)', vA.status === 200 && vB.status === 409 && Number(zoyaEnd.stock) === 0, `A=${vA.status} B=${vB.status} stock=${zoyaEnd.stock}`);

    // 7) Secure guest receipt token & privacy checks (no PII leaked on public lookup).
    const lookupNoTok = await api('GET', `/api/orders/code/${encodeURIComponent(order3.orderCode)}`);
    check('order lookup without token returns 401', lookupNoTok.status === 401);

    const lookupMalformed = await api('GET', `/api/orders/code/${encodeURIComponent(order3.orderCode)}`, { headers: { 'X-Receipt-Token': 'short-bad' } });
    check('order lookup with malformed token returns 400', lookupMalformed.status === 400);

    const lookupWrong = await api('GET', `/api/orders/code/${encodeURIComponent(order3.orderCode)}`, { headers: { 'X-Receipt-Token': 'a'.repeat(64) } });
    check('order lookup with wrong token returns 403', lookupWrong.status === 403);

    const lookupGuestOk = await api('GET', `/api/orders/code/${encodeURIComponent(order3.orderCode)}`, { headers: { 'X-Receipt-Token': order3.receiptToken } });
    const pubOrd = lookupGuestOk.json?.order || {};
    check(
      'valid receipt token returns minimal non-PII summary',
      lookupGuestOk.status === 200 &&
        pubOrd.paymentStatus === 'paid' &&
        pubOrd.customer === undefined &&
        pubOrd.address === undefined &&
        pubOrd.razorpayPaymentId === undefined &&
        pubOrd.razorpayOrderId === undefined &&
        pubOrd.receipt_token_hash === undefined
    );

    const [[rawOrder3]] = await db.query('SELECT receipt_token_hash FROM orders WHERE id = ?', [order3.orderId]);
    check('receipt token stored only as SHA-256 hash (not plaintext)', rawOrder3.receipt_token_hash && rawOrder3.receipt_token_hash !== order3.receiptToken && rawOrder3.receipt_token_hash.length === 64);

    // Owner customer gets full order via Bearer token
    const lookupOwner = await api('GET', `/api/orders/code/${encodeURIComponent(order3.orderCode)}`, { token: userToken });
    check('owning customer gets full order details', lookupOwner.status === 200 && Boolean(lookupOwner.json?.order?.customer?.email));

    // Another customer is denied access (403)
    const otherReg = await api('POST', '/api/users/register', {
      body: { name: 'Other Buyer', email: `other-${RUN_ID}@example.com`, phone: '9845099999', password: TEST_PASSWORD },
    });
    const otherToken = otherReg.json?.token || '';
    const lookupOther = await api('GET', `/api/orders/code/${encodeURIComponent(order3.orderCode)}`, { token: otherToken });
    check('another customer cannot access order (403)', lookupOther.status === 403);
    if (otherReg.json?.user?.id) {
      await db.query('DELETE FROM users WHERE id = ?', [otherReg.json.user.id]).catch(() => {});
    }

    // Admin gets full order
    const lookupAdmin = await api('GET', `/api/orders/code/${encodeURIComponent(order3.orderCode)}`, { token: adminToken });
    check('admin gets full order details', lookupAdmin.status === 200 && Boolean(lookupAdmin.json?.order?.customer?.email));

    // Expired token -> 403
    await db.query('UPDATE orders SET receipt_token_expires_at = DATE_SUB(NOW(), INTERVAL 1 DAY) WHERE id = ?', [order3.orderId]);
    const lookupExpired = await api('GET', `/api/orders/code/${encodeURIComponent(order3.orderCode)}`, { headers: { 'X-Receipt-Token': order3.receiptToken } });
    check('expired receipt token returns 403', lookupExpired.status === 403);

    // Revoked token -> 403
    await db.query('UPDATE orders SET receipt_token_expires_at = DATE_ADD(NOW(), INTERVAL 90 DAY) WHERE id = ?', [order3.orderId]);
    const revokeRes = await api('POST', `/api/admin/orders/${order3.orderId}/revoke-receipt`, { token: adminToken });
    const lookupRevoked = await api('GET', `/api/orders/code/${encodeURIComponent(order3.orderCode)}`, { headers: { 'X-Receipt-Token': order3.receiptToken } });
    check('revoked receipt token returns 403', revokeRes.status === 200 && lookupRevoked.status === 403);

    // Missing order -> 404
    const lookupMissing = await api('GET', '/api/orders/code/ELR-DOES-NOT-EXIST');
    check('missing order code returns 404', lookupMissing.status === 404);

    // Notification outbox status endpoint (admin only, zero PII)
    const outboxStatus = await api('GET', '/api/admin/notifications/status', { token: adminToken });
    check('admin notifications status returns counts without PII', outboxStatus.status === 200 && typeof outboxStatus.json?.summary?.sent === 'number' && typeof outboxStatus.json?.summary?.pending === 'number');
    const outboxUnauth = await api('GET', '/api/admin/notifications/status');
    check('notifications status rejects unauthenticated access', outboxUnauth.status === 401);

    // 8) Customer order history.
    const hist = await api('GET', '/api/users/orders', { token: userToken });
    check('customer order history returns paid orders from MySQL', hist.status === 200 && hist.json?.orders?.length >= 2 && hist.json.orders.every((o) => o.items.length > 0));

    /* ---------- Admin panel APIs ---------- */
    console.log('\nAdmin panel');
    const dash = await api('GET', '/api/admin/dashboard?month=' + new Date().toISOString().slice(0, 7), { token: adminToken });
    check('dashboard works with paid orders', dash.status === 200 && dash.json?.ordersCount?.total >= 2, JSON.stringify(dash.json));

    const adminOrders = await api('GET', '/api/admin/orders', { token: adminToken });
    const adminOrder3 = adminOrders.json?.orders?.find((o) => o.id === order3.orderId);
    check('admin orders list includes items and order_status', adminOrders.status === 200 && adminOrder3?.items?.length === 1 && adminOrder3?.order_status === 'new');
    const patchOrder = await api('PATCH', `/api/admin/orders/${order3.orderId}`, { token: adminToken, body: { status: 'shipped' } });
    check('admin order status update persists', patchOrder.status === 200 && patchOrder.json?.status === 'shipped');
    const patchOrderBad = await api('PATCH', `/api/admin/orders/${order3.orderId}`, { token: adminToken, body: { status: 'flying' } });
    check('admin order status validation rejects bad value', patchOrderBad.status === 400);

    const adminProducts = await api('GET', '/api/admin/products', { token: adminToken });
    check('admin products list includes variants', adminProducts.status === 200 && adminProducts.json?.products?.[0]?.variants?.length >= 1);

    // Create a temporary product, then delete it.
    const fd = new FormData();
    fd.append('name', `Test Product ${RUN_ID}`);
    fd.append('title', `Test Product Title ${RUN_ID}`);
    fd.append('price', '1234');
    fd.append('category', 'earrings');
    fd.append('description', 'Temporary test product');
    fd.append('stock', '7');
    const createRes = await fetch(`${BASE}/api/admin/products`, { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` }, body: fd });
    const createdProd = await createRes.json().catch(() => ({}));
    const newProdId = createdProd?.product?.id;
    check('admin product create works with default variant', createRes.status === 201 && createdProd?.product?.variants?.length === 1 && createdProd.product.stock === 7, JSON.stringify(createdProd).slice(0, 300));
    if (newProdId) {
      const upFd = new FormData();
      upFd.append('title', `Updated Title ${RUN_ID}`);
      upFd.append('variants', JSON.stringify([{ name: 'Small', stock: 3, price_delta: 0 }, { name: 'Large', stock: 4, price_delta: 50 }]));
      const updRes = await fetch(`${BASE}/api/admin/products/${newProdId}`, { method: 'PUT', headers: { Authorization: `Bearer ${adminToken}` }, body: upFd });
      const updProd = await updRes.json().catch(() => ({}));
      check('admin product update with variants persists', updRes.status === 200 && updProd?.product?.variants?.length === 2 && updProd.product.stock === 7 && updProd.product.title.includes('Updated Title'), JSON.stringify(updProd).slice(0, 300));
      const delRes = await api('DELETE', `/api/admin/products/${newProdId}`, { token: adminToken });
      check('admin product delete works', delRes.status === 200);
    }

    const inv = await api('GET', '/api/admin/inventory', { token: adminToken });
    const invTara = inv.json?.items?.find((i) => i.id === tara.id);
    check('inventory lists variants with stock', inv.status === 200 && invTara?.variants?.length === 3);
    const invBad = await api('PATCH', `/api/admin/inventory/variants/${taraVariant.id}`, { token: adminToken, body: { stock: -1 } });
    check('inventory rejects negative stock', invBad.status === 400);

    const couponCreate = await api('POST', '/api/admin/coupons', { token: adminToken, body: { code: `TEST${RUN_ID}`.toUpperCase(), discount_type: 'flat', value: 50, min_subtotal: 500, max_discount: 50, is_active: true } });
    const couponId = couponCreate.json?.coupon?.id;
    if (couponId) createdCouponIds.push(couponId);
    check('admin coupon create persists', couponCreate.status === 201 && couponId);
    const couponUpd = await api('PUT', `/api/admin/coupons/${couponId}`, { token: adminToken, body: { code: `TEST${RUN_ID}`.toUpperCase(), discount_type: 'flat', value: 75, min_subtotal: 600, active: false } });
    check('admin coupon update persists', couponUpd.status === 200 && Number(couponUpd.json?.coupon?.value) === 75 && Number(couponUpd.json?.coupon?.active) === 0);
    const couponDel = await api('DELETE', `/api/admin/coupons/${couponId}`, { token: adminToken });
    check('admin coupon delete works', couponDel.status === 200);

    const revAdd = await api('POST', '/api/admin/reviews', { token: adminToken, body: { name: 'Admin Reviewer', rating: 5, text: `Nice product ${RUN_ID}` } });
    const revId = revAdd.json?.review?.id;
    if (revId) createdReviewIds.push(revId);
    check('admin review add works', revAdd.status === 201 && revId);
    const revPatch = await api('PATCH', `/api/admin/reviews/${revId}`, { token: adminToken, body: { status: 'rejected' } });
    check('admin review moderation persists', revPatch.status === 200);
    const publicReviews = await api('GET', '/api/reviews');
    check('rejected review is hidden from storefront', !(publicReviews.json?.reviews || []).some((r) => r.id === revId));
    const revDel = await api('DELETE', `/api/admin/reviews/${revId}`, { token: adminToken });
    check('admin review delete works', revDel.status === 200);

    const content = await api('GET', '/api/admin/content', { token: adminToken });
    check('admin content endpoint works', content.status === 200 && Boolean(content.json?.hero));

    /* ---------- CORS ---------- */
    console.log('\nCORS');
    const corsVercel = await api('GET', '/api/health', { headers: { Origin: 'https://eloraproject-git-preview.vercel.app' } });
    check('Vercel preview origin is allowed', corsVercel.headers.get('access-control-allow-origin') === 'https://eloraproject-git-preview.vercel.app');
    const corsEvil = await api('GET', '/api/health', { headers: { Origin: 'https://evil.example.com' } });
    check('unknown origin is not allowed', !corsEvil.headers.get('access-control-allow-origin'));

    /* ---------- Missing Razorpay credentials (non-payment mode) ---------- */
    console.log('\nMissing Razorpay credentials');
    const NO_KEY_PORT = 4101;
    const noKeyChild = spawn(process.execPath, ['server.js'], {
      cwd: SERVER_DIR,
      env: {
        ...process.env,
        PORT: String(NO_KEY_PORT),
        RAZORPAY_KEY_ID: '',
        RAZORPAY_KEY_SECRET: '',
        RAZORPAY_WEBHOOK_SECRET: '',
        JWT_SECRET: process.env.JWT_SECRET || 'integration-test-secret-value-1234567890',
      },
      stdio: 'ignore',
    });
    try {
      let upNoKey = false;
      for (let i = 0; i < 40; i += 1) {
        try {
          const r = await fetch(`http://127.0.0.1:${NO_KEY_PORT}/api/health`);
          if (r.ok) {
            upNoKey = true;
            break;
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 200));
      }
      check('server still runs without Razorpay credentials', upNoKey);
      const nkHealth = await (await fetch(`http://127.0.0.1:${NO_KEY_PORT}/api/health`)).json();
      check('health reports payments disabled when keys missing', nkHealth?.payments?.razorpayConfigured === false && nkHealth?.payments?.webhookConfigured === false);
      const nkOrder = await fetch(`http://127.0.0.1:${NO_KEY_PORT}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payBase, items: [{ product_id: tara.id, variant_id: taraVariant.id, quantity: 1 }] }),
      });
      check('POST /api/orders returns 503 when Razorpay keys missing', nkOrder.status === 503);
      const nkVerify = await fetch(`http://127.0.0.1:${NO_KEY_PORT}/api/orders/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ razorpay_order_id: 'o', razorpay_payment_id: 'p', razorpay_signature: 's' }),
      });
      check('POST /api/orders/verify returns 503 when Razorpay keys missing', nkVerify.status === 503);
      const nkWh = await fetch(`http://127.0.0.1:${NO_KEY_PORT}/api/payments/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': 'abc' },
        body: JSON.stringify({ event: 'payment.captured' }),
      });
      check('POST /api/payments/webhook returns 503 when webhook secret missing', nkWh.status === 503);
    } finally {
      noKeyChild.kill();
    }

    /* ---------- Production CORS strict allowlist ---------- */
    console.log('\nProduction CORS allowlist');
    const PROD_PORT = 4102;
    const prodChild = spawn(process.execPath, ['server.js'], {
      cwd: SERVER_DIR,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(PROD_PORT),
        CORS_ORIGIN: 'https://yourdomain.com',
        JWT_SECRET: 'production-test-secret-with-32-plus-characters-1234',
        RAZORPAY_KEY_ID: '',
        RAZORPAY_KEY_SECRET: '',
        RAZORPAY_WEBHOOK_SECRET: '',
      },
      stdio: 'ignore',
    });
    try {
      let upProd = false;
      for (let i = 0; i < 40; i += 1) {
        try {
          const r = await fetch(`http://127.0.0.1:${PROD_PORT}/api/health`);
          if (r.ok) { upProd = true; break; }
        } catch {}
        await new Promise((r) => setTimeout(r, 200));
      }
      check('production mode server starts cleanly', upProd);
      const allowedOrigin = await fetch(`http://127.0.0.1:${PROD_PORT}/api/health`, { headers: { Origin: 'https://yourdomain.com' } });
      check('production CORS allows configured CORS_ORIGIN', allowedOrigin.headers.get('access-control-allow-origin') === 'https://yourdomain.com');
      const blockedVercel = await fetch(`http://127.0.0.1:${PROD_PORT}/api/health`, { headers: { Origin: 'https://random-preview.vercel.app' } });
      check('production CORS blocks wildcard vercel preview origin', !blockedVercel.headers.get('access-control-allow-origin'));
      const blockedLocal = await fetch(`http://127.0.0.1:${PROD_PORT}/api/health`, { headers: { Origin: 'http://localhost:5173' } });
      check('production CORS blocks localhost when not listed', !blockedLocal.headers.get('access-control-allow-origin'));
    } finally {
      prodChild.kill();
    }

    /* ---------- Unknown API route ---------- */
    const notFound = await api('GET', '/api/nope');
    check('unknown API route returns JSON 404', notFound.status === 404 && Boolean(notFound.json?.error));
  } catch (err) {
    failed += 1;
    failures.push(`Unhandled error: ${err.message}`);
    console.error('\nUnhandled error:', err);
    if (serverLogs) console.error('Server logs:\n', serverLogs.slice(-1500));
  } finally {
    // Restore stock changed by tests.
    for (const [variantId, stock] of originalStocks.entries()) {
      await db.query('UPDATE product_variants SET stock = ? WHERE id = ?', [stock, variantId]).catch(() => {});
    }
    await db.query(
      `UPDATE products p SET p.stock = (SELECT COALESCE(SUM(v.stock), 0) FROM product_variants v WHERE v.product_id = p.id)
       WHERE EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id)`
    ).catch(() => {});
    // Remove test data (only rows created by this test run).
    if (createdOrderIds.length > 0) {
      await db.query('DELETE FROM orders WHERE id IN (?)', [createdOrderIds]).catch(() => {});
    }
    await db.query("DELETE FROM orders WHERE customer_email LIKE 'guest-%'").catch(() => {});
    await db.query("DELETE FROM orders WHERE customer_email LIKE 'ga-%'").catch(() => {});
    await db.query("DELETE FROM orders WHERE customer_email LIKE 'gb-%'").catch(() => {});
    if (userId) await db.query('DELETE FROM users WHERE id = ?', [userId]).catch(() => {});
    for (const cid of createdCouponIds) await db.query('DELETE FROM coupons WHERE id = ?', [cid]).catch(() => {});
    for (const rid of createdReviewIds) await db.query('DELETE FROM reviews WHERE id = ?', [rid]).catch(() => {});

    await db.end().catch(() => {});
    child.kill();
    mockServer.close();
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failures.length) {
    console.log('Failures:');
    failures.forEach((f) => console.log(` - ${f}`));
    process.exit(1);
  }
  process.exit(0);
}

main();
