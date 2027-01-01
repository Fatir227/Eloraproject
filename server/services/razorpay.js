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

function apiBase() {
  return (process.env.RAZORPAY_API_URL || 'https://api.razorpay.com').replace(/\/+$/, '');
}

async function razorpayRequest(method, apiPath, body) {
  const { keyId, keySecret } = getKeys();
  if (!keyId || !keySecret) {
    throw new Error('Razorpay keys are not configured on the server.');
  }
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const res = await fetch(`${apiBase()}/v1${apiPath}`, {
    method,
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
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
  const { keyId } = getKeys();
  const order = await razorpayRequest('POST', '/orders', {
    amount: Math.round(Number(amountInINR) * 100), // paise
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

// Webhook signature: HMAC-SHA256 of the raw request body using the webhook secret.
export function verifyRazorpayWebhookSignature(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!secret || !signature || !rawBody) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(signature), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
