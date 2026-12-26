export const FREE_SHIPPING_THRESHOLD = 999;

export const COUPONS = [
  {
    code: 'ELARA10',
    description: '10% off on all orders',
    type: 'percent',
    value: 10,
    minSubtotal: 0,
    maxDiscount: 400,
  },
  {
    code: 'FIRST150',
    description: '₹150 off on orders above ₹999',
    type: 'flat',
    value: 150,
    minSubtotal: 999,
    maxDiscount: 150,
  },
  {
    code: 'FESTIVE20',
    description: '20% off on festive orders above ₹1,499',
    type: 'percent',
    value: 20,
    minSubtotal: 1499,
    maxDiscount: 600,
  },
];

export const SHIPPING_OPTIONS = [
  {
    id: 'standard',
    label: 'Standard PAN India Shipping',
    eta: '4–6 business days',
    description: 'Free on orders ₹999 and above',
    baseCost: 79,
    freeAbove: FREE_SHIPPING_THRESHOLD,
  },
  {
    id: 'express',
    label: 'Express Priority Delivery',
    eta: '2–3 business days',
    description: 'Dispatched same day before 2 PM IST',
    baseCost: 149,
    freeAbove: null,
  },
  {
    id: 'gift',
    label: 'Gift-Wrapped Courier',
    eta: '3–5 business days',
    description: 'Signature ivory box, ribbon & handwritten note',
    baseCost: 199,
    freeAbove: null,
  },
];

export const PAYMENT_METHODS = [
  { id: 'upi', label: 'UPI (GPay, PhonePe, Paytm)', note: 'Instant mock verification' },
  { id: 'card', label: 'Credit / Debit Card', note: 'Visa, Mastercard, RuPay (demo)' },
  { id: 'netbanking', label: 'Net Banking', note: 'All major Indian banks (demo)' },
  { id: 'cod', label: 'Cash on Delivery', note: 'Pay when your parcel arrives' },
];

export function evaluateCoupon(code, subtotal) {
  const normalized = String(code || '').trim().toUpperCase();
  if (!normalized) {
    return { valid: false, message: 'Enter a coupon code to apply.' };
  }
  const coupon = COUPONS.find((c) => c.code === normalized);
  if (!coupon) {
    return { valid: false, message: `Coupon "${normalized}" was not recognised. Try ELARA10.` };
  }
  if (subtotal < coupon.minSubtotal) {
    return {
      valid: false,
      message: `${coupon.code} requires a minimum bag value of ₹${coupon.minSubtotal.toLocaleString('en-IN')}.`,
    };
  }
  let discount = coupon.type === 'percent' ? Math.round((subtotal * coupon.value) / 100) : coupon.value;
  if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
  return {
    valid: true,
    coupon,
    discount,
    message: `${coupon.code} applied — you save ₹${discount.toLocaleString('en-IN')}.`,
  };
}

export function calculateShippingCost(methodId, subtotalAfterDiscount) {
  const option = SHIPPING_OPTIONS.find((s) => s.id === methodId) || SHIPPING_OPTIONS[0];
  if (subtotalAfterDiscount <= 0) return 0;
  if (option.freeAbove !== null && subtotalAfterDiscount >= option.freeAbove) return 0;
  return option.baseCost;
}
