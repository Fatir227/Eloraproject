import crypto from 'node:crypto';

// Razorpay REST API client (server-side only). The key secret never leaves the server.
function getKeys() {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  return { keyId, keySecret };
}

export function isRazorpayConfigured() {
  const { keyId, keySecret } = getKeys();
  return Boolean(keyId && keySecret);
}

export function isRazorpayWebhookConfigured() {
  return Boolean(process.env.RAZORPAY_WEBHOOK_SECRET);
}

export function getRazorpayMode() {
  const { keyId } = getKeys();
  if (keyId.startsWith('rzp_test_')) return 'test';
  if (keyId.startsWith('rzp_live_')) return 'live';
  return null;
}

export function getRazorpayMissingConfigMessage() {
  const { keyId, keySecret } = getKeys();
  const missing = [];
  if (!keyId) missing.push('RAZORPAY_KEY_ID');
  if (!keySecret) missing.push('RAZORPAY_KEY_SECRET');
  if (missing.length === 0) return null;
  return `Online payment is disabled because ${missing.join(' and ')} ${missing.length === 1 ? 'is' : 'are'} not configured on the server.`;
}

function apiBase() {
  return (process.env.RAZORPAY_API_URL || 'https://api.razorpay.com').replace(/\/+$/, '');
}

const RAZORPAY_TIMEOUT_MS = Number(process.env.RAZORPAY_TIMEOUT_MS) || 15000;

async function razorpayRequest(method, apiPath, body) {
  const { keyId, keySecret } = getKeys();
  if (!keyId || !keySecret) {
    const err = new Error(getRazorpayMissingConfigMessage() || 'Razorpay keys are not configured on the server.');
    err.statusCode = 503;
    throw err;
  }
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  let res;
  try {
    res = await fetch(`${apiBase()}/v1${apiPath}`, {
      method,
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(RAZORPAY_TIMEOUT_MS),
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (fetchErr) {
    const isTimeout = fetchErr?.name === 'TimeoutError' || fetchErr?.name === 'AbortError';
    const err = new Error(isTimeout ? 'Razorpay API request timed out.' : 'Could not reach Razorpay API.');
    err.statusCode = isTimeout ? 504 : 502;
    err.code = isTimeout ? 'ETIMEDOUT' : 'EUPSTREAM';
    throw err;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error?.description || data?.error?.message || `Razorpay request failed (${res.status})`;
    const err = new Error(message);
    err.statusCode = res.status;
    throw err;
  }
  return data;
}

export async function createRazorpayOrder({ amountInINR, receipt, notes = {} }) {
  const amountPaise = Math.round(Number(amountInINR) * 100);
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new Error('Order amount must be greater than zero.');
  }
  const { keyId } = getKeys();
  const order = await razorpayRequest('POST', '/orders', {
    amount: amountPaise, // paise
    currency: 'INR',
    receipt,
    notes,
  });
  return { order, keyId };
}

export async function fetchRazorpayPayment(paymentId) {
  return razorpayRequest('GET', `/payments/${encodeURIComponent(paymentId)}`);
}

/**
 * Verifies Razorpay checkout signature using HMAC-SHA256 and constant-time compare.
 * Never trust frontend-only payment success.
 */
export function verifyRazorpaySignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
  const { keySecret } = getKeys();
  if (!keySecret) {
    throw new Error('Razorpay secret is not configured on the server.');
  }
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return false;
  }
  const body = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expected = crypto.createHmac('sha256', keySecret).update(body).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(razorpaySignature), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Webhook signature: HMAC-SHA256 of the raw request body bytes using RAZORPAY_WEBHOOK_SECRET.
export function verifyRazorpayWebhookSignature(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!secret || !signature) return false;
  const isValidRaw = (Buffer.isBuffer(rawBody) && rawBody.length > 0) || (typeof rawBody === 'string' && rawBody.length > 0);
  if (!isValidRaw) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(signature), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
