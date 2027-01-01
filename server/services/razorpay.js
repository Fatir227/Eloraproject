import crypto from 'node:crypto';
import Razorpay from 'razorpay';

function getKeys() {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  return { keyId, keySecret };
}

export function isRazorpayConfigured() {
  const { keyId, keySecret } = getKeys();
  return Boolean(keyId && keySecret);
}

export async function createRazorpayOrder({ amountInINR, receipt }) {
  const { keyId, keySecret } = getKeys();
  if (!keyId || !keySecret) {
    throw new Error('Razorpay keys are not configured on the server.');
  }
  const client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  const order = await client.orders.create({
    amount: Math.round(Number(amountInINR) * 100), // paise
    currency: 'INR',
    receipt,
  });
  return { order, keyId };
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
