// Order business logic shared by payment verification and Razorpay webhooks.
import crypto from 'node:crypto';
import pool from '../db.js';

export const RECEIPT_TOKEN_TTL_DAYS = 90;

export function generateReceiptToken() {
  // 256 bits (32 random bytes = 64 hex chars), independent of order ID/code/timestamp.
  return crypto.randomBytes(32).toString('hex');
}

export function hashReceiptToken(token) {
  return crypto.createHash('sha256').update(String(token || ''), 'utf8').digest('hex');
}

export function isValidReceiptTokenFormat(token) {
  return typeof token === 'string' && /^[0-9a-f]{64}$/i.test(token.trim());
}

export function verifyReceiptTokenHash(token, storedHash) {
  if (!isValidReceiptTokenFormat(token) || !storedHash || typeof storedHash !== 'string') return false;
  const computed = hashReceiptToken(token.trim().toLowerCase());
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(storedHash.toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export class OrderError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function getOrderWithItems(orderId, conn = pool) {
  const [rows] = await conn.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [orderId]);
  const order = rows[0];
  if (!order) return null;
  const [items] = await conn.query('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC', [orderId]);
  return { order, items };
}

export async function findOrderByRazorpayOrderId(razorpayOrderId, conn = pool) {
  const [rows] = await conn.query('SELECT * FROM orders WHERE razorpay_order_id = ? LIMIT 1', [razorpayOrderId]);
  return rows[0] || null;
}

/**
 * Marks an order paid inside one MySQL transaction.
 * - Locks the order row so two requests cannot process it together.
 * - Is idempotent: an already-paid order returns newlyPaid = false.
 * - Decrements variant stock atomically with "stock >= quantity" guard (no overselling).
 * - Recomputes product stock as the sum of its variant stock.
 * - Records the payment (unique razorpay_payment_id) to block duplicate payments.
 */
export async function markOrderPaid(orderId, { razorpayPaymentId, razorpaySignature = null, method = null, rawPayload = null }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [orders] = await conn.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    const order = orders[0];
    if (!order) throw new OrderError('Order not found.', 404);

    if (order.payment_status === 'paid') {
      if (order.razorpay_payment_id && razorpayPaymentId && order.razorpay_payment_id !== razorpayPaymentId) {
        // A second successful payment for an already-paid order — record it for a manual refund, do not fulfil again.
        await conn.query(
          `INSERT INTO payments (order_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, amount, currency, status, method, raw_payload)
           VALUES (?, ?, ?, ?, ?, ?, 'duplicate', ?, ?)
           ON DUPLICATE KEY UPDATE status = 'duplicate'`,
          [order.id, order.razorpay_order_id, razorpayPaymentId, razorpaySignature, order.amount, order.currency || 'INR', method, rawPayload ? JSON.stringify(rawPayload) : null]
        );
        await conn.commit();
        throw new OrderError('This order is already paid with a different payment. Contact support for a refund.', 409);
      }
      await conn.commit();
      return { order, newlyPaid: false };
    }

    const [items] = await conn.query('SELECT * FROM order_items WHERE order_id = ?', [orderId]);
    const touchedProducts = new Set();

    for (const item of items) {
      if (item.variant_id) {
        const [upd] = await conn.query(
          'UPDATE product_variants SET stock = stock - ? WHERE id = ? AND product_id = ? AND stock >= ?',
          [item.quantity, item.variant_id, item.product_id, item.quantity]
        );
        if (upd.affectedRows === 0) {
          throw new OrderError(`Stock is no longer available for ${item.product_name || `product #${item.product_id}`}.`, 409);
        }
        touchedProducts.add(item.product_id);
      } else if (item.product_id) {
        const [upd] = await conn.query(
          'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?',
          [item.quantity, item.product_id, item.quantity]
        );
        if (upd.affectedRows === 0) {
          throw new OrderError(`Stock is no longer available for ${item.product_name || `product #${item.product_id}`}.`, 409);
        }
      }
    }

    for (const productId of touchedProducts) {
      await conn.query(
        `UPDATE products p
         SET p.stock = (SELECT COALESCE(SUM(v.stock), 0) FROM product_variants v WHERE v.product_id = p.id)
         WHERE p.id = ? AND EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id)`,
        [productId]
      );
    }

    await conn.query(
      `UPDATE orders
       SET payment_status = 'paid', razorpay_payment_id = ?, payment_method = COALESCE(?, payment_method),
           status = IF(status = 'cancelled', 'new', status)
       WHERE id = ?`,
      [razorpayPaymentId, method, order.id]
    );

    if (razorpayPaymentId) {
      await conn.query(
        `INSERT INTO payments (order_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, amount, currency, status, method, raw_payload)
         VALUES (?, ?, ?, ?, ?, ?, 'captured', ?, ?)
         ON DUPLICATE KEY UPDATE status = 'captured', raw_payload = VALUES(raw_payload)`,
        [
          order.id,
          order.razorpay_order_id,
          razorpayPaymentId,
          razorpaySignature,
          order.amount,
          order.currency || 'INR',
          method,
          rawPayload ? JSON.stringify(rawPayload) : null,
        ]
      );
    }

    await conn.commit();
    const [fresh] = await pool.query('SELECT * FROM orders WHERE id = ? LIMIT 1', [order.id]);
    return { order: fresh[0], newlyPaid: true };
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export async function markOrderPaymentFailed(orderId, { razorpayPaymentId = null, reason = null, rawPayload = null } = {}) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [orders] = await conn.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    const order = orders[0];
    if (!order) throw new OrderError('Order not found.', 404);
    if (order.payment_status === 'paid') {
      await conn.commit();
      return order; // never downgrade a paid order
    }
    await conn.query("UPDATE orders SET payment_status = 'failed' WHERE id = ? AND payment_status = 'pending'", [order.id]);
    if (razorpayPaymentId) {
      await conn.query(
        `INSERT INTO payments (order_id, razorpay_order_id, razorpay_payment_id, amount, currency, status, raw_payload)
         VALUES (?, ?, ?, ?, ?, 'failed', ?)
         ON DUPLICATE KEY UPDATE status = 'failed'`,
        [order.id, order.razorpay_order_id, razorpayPaymentId, order.amount, order.currency || 'INR', rawPayload ? JSON.stringify(rawPayload) : null]
      );
    }
    await conn.commit();
    return order;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}

export function mapOrder(order, items = []) {
  const statusMap = {
    new: 'Confirmed',
    processing: 'Processing',
    shipped: 'Shipped',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
  };
  const paymentStatus = order.payment_status;
  const statusLabel =
    paymentStatus === 'paid'
      ? statusMap[order.status] || 'Confirmed'
      : paymentStatus === 'failed'
        ? 'Payment failed'
        : paymentStatus === 'cancelled'
          ? 'Cancelled'
          : 'Payment pending';

  return {
    id: order.order_code,
    orderCode: order.order_code,
    numericId: order.id,
    createdAt: order.created_at,
    status: statusLabel,
    paymentStatus,
    paymentLabel:
      paymentStatus === 'paid'
        ? 'Razorpay (Verified)'
        : paymentStatus === 'failed'
          ? 'Payment failed'
          : 'Payment pending',
    paymentMethod: order.payment_method || null,
    shippingMethod: order.shipping_method || 'standard',
    shippingLabel: order.shipping_method === 'pickup' ? 'Self Pickup Service' : 'Standard PAN India Shipping',
    estimatedDelivery: order.shipping_method === 'pickup' ? 'Ready in 1–2 days' : '4–5 business days from dispatch',
    couponCode: order.coupon_code || '',
    giftNote: order.gift_note || '',
    subtotal: Number(order.subtotal) || 0,
    discount: Number(order.discount) || 0,
    shippingCost: Number(order.shipping_cost) || 0,
    total: Number(order.amount) || 0,
    razorpayPaymentId: order.razorpay_payment_id || null,
    razorpayOrderId: order.razorpay_order_id || null,
    customer: {
      name: order.customer_name,
      email: order.customer_email,
      phone: order.customer_phone,
    },
    address: {
      fullName: order.customer_name,
      phone: order.customer_phone,
      line1: order.address,
      line2: '',
      city: '',
      state: '',
      pincode: '',
    },
    items: items.map((i) => ({
      productId: i.product_id,
      name: i.product_name || `Product #${i.product_id}`,
      variantName: i.variant_name || 'Standard',
      price: Number(i.price_at_purchase) || 0,
      quantity: Number(i.quantity) || 0,
      image: i.product_image || '',
    })),
  };
}

/**
 * Minimal non-PII guest order tracking representation.
 * Explicitly excludes customer name, email, phone, delivery address,
 * Razorpay payment/order IDs, gift notes, user_id, and receipt token hash.
 */
export function mapPublicOrderSummary(order, items = []) {
  const full = mapOrder(order, items);
  return {
    id: full.id,
    orderCode: full.orderCode,
    createdAt: full.createdAt,
    status: full.status,
    paymentStatus: full.paymentStatus,
    paymentLabel: full.paymentLabel,
    shippingMethod: full.shippingMethod,
    shippingLabel: full.shippingLabel,
    estimatedDelivery: full.estimatedDelivery,
    couponCode: full.couponCode,
    subtotal: full.subtotal,
    discount: full.discount,
    shippingCost: full.shippingCost,
    total: full.total,
    isPublicSummary: true,
    items: full.items,
  };
}
