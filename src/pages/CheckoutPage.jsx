import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { COUPONS, PAYMENT_METHODS, SHIPPING_OPTIONS } from '../data/coupons';
import { formatINR } from '../utils/format';
import Breadcrumbs from '../components/Breadcrumbs';

export default function CheckoutPage() {
  const {
    cartItems,
    subtotal,
    couponState,
    couponDiscount,
    shippingMethod,
    setShippingMethod,
    shippingCost,
    total,
    applyCoupon,
    removeCoupon,
    currentUser,
    checkoutDraft,
    setCheckoutDraft,
    placeOrder,
  } = useStore();

  const navigate = useNavigate();
  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Pre-fill from logged-in user if draft fields are empty
  useEffect(() => {
    if (!currentUser) return;
    const defAddr = currentUser.addresses?.find((a) => a.isDefault) || currentUser.addresses?.[0];
    setCheckoutDraft((prev) => ({
      ...prev,
      fullName: prev.fullName || defAddr?.fullName || currentUser.name || '',
      email: prev.email || currentUser.email || '',
      phone: prev.phone || defAddr?.phone || currentUser.phone || '',
      line1: prev.line1 || defAddr?.line1 || '',
      line2: prev.line2 || defAddr?.line2 || '',
      city: prev.city || defAddr?.city || '',
      state: prev.state || defAddr?.state || '',
      pincode: prev.pincode || defAddr?.pincode || '',
    }));
  }, [currentUser, setCheckoutDraft]);

  if (cartItems.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-8 py-20 text-center flex flex-col items-center gap-4">
        <span className="material-symbols-outlined text-[48px] text-light-outline">
          shopping_bag
        </span>
        <h1 className="font-headline text-headline-lg text-light-on-surface">
          Your bag is empty
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          Add at least one piece to your bag before proceeding to checkout.
        </p>
        <Link
          to="/shop"
          className="mt-2 px-8 py-3.5 bg-light-primary text-light-on-primary font-label text-label-sm uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change"
        >
          EXPLORE COLLECTION
        </Link>
      </div>
    );
  }

  const updateField = (field, value) => {
    setCheckoutDraft((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const applySavedAddress = (addr) => {
    setCheckoutDraft((prev) => ({
      ...prev,
      fullName: addr.fullName,
      phone: addr.phone,
      line1: addr.line1,
      line2: addr.line2 || '',
      city: addr.city,
      state: addr.state,
      pincode: addr.pincode,
    }));
    setErrors({});
  };

  const validate = () => {
    const next = {};
    if (!checkoutDraft.fullName.trim()) next.fullName = 'Full name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(checkoutDraft.email.trim()))
      next.email = 'Enter a valid email address.';
    if (!/^\d{10}$/.test(checkoutDraft.phone.replace(/\D/g, '')))
      next.phone = 'Enter a valid 10-digit mobile number.';
    if (!checkoutDraft.line1.trim()) next.line1 = 'Street address is required.';
    if (!checkoutDraft.city.trim()) next.city = 'City is required.';
    if (!checkoutDraft.state.trim()) next.state = 'State is required.';
    if (!/^\d{6}$/.test(checkoutDraft.pincode.trim()))
      next.pincode = 'Enter a valid 6-digit PIN code.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handlePlaceOrder = (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    const paymentObj =
      PAYMENT_METHODS.find((p) => p.id === checkoutDraft.paymentMethod) || PAYMENT_METHODS[0];

    window.setTimeout(() => {
      const order = placeOrder({
        customer: {
          name: checkoutDraft.fullName.trim(),
          email: checkoutDraft.email.trim(),
          phone: checkoutDraft.phone.trim(),
        },
        address: {
          fullName: checkoutDraft.fullName.trim(),
          phone: checkoutDraft.phone.trim(),
          line1: checkoutDraft.line1.trim(),
          line2: checkoutDraft.line2.trim(),
          city: checkoutDraft.city.trim(),
          state: checkoutDraft.state.trim(),
          pincode: checkoutDraft.pincode.trim(),
        },
        paymentMethod: paymentObj.id,
        paymentLabel: paymentObj.label,
        giftNote: checkoutDraft.giftNote,
      });
      setSubmitting(false);
      if (order) {
        navigate(`/order-confirmation/${order.id}`, { replace: true });
      }
    }, 350);
  };

  const handleCouponSubmit = (e) => {
    e.preventDefault();
    const res = applyCoupon(couponInput);
    setCouponFeedback(res);
    if (res.valid) setCouponInput('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12">
      <Breadcrumbs items={[{ label: 'BAG', to: '/cart' }, { label: 'CHECKOUT' }]} />

      <div className="border-b border-light-outline-variant pb-6 mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <span className="font-label text-label-sm uppercase text-light-secondary">
            DEMO CHECKOUT
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface mt-1">
            Complete your order
          </h1>
        </div>
        <span className="font-body text-body-sm text-light-on-surface-variant">
          No real payment is charged — orders are saved locally.
        </span>
      </div>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        {/* Left: Form Sections */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          {/* Saved addresses if signed in */}
          {currentUser?.addresses?.length > 0 && (
            <div className="bg-light-surface-container-low border border-light-outline-variant p-5 md:p-6">
              <h2 className="font-title text-title-lg text-light-on-surface mb-3">
                Saved Addresses
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentUser.addresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => applySavedAddress(addr)}
                    className="text-left p-4 bg-light-surface-container-lowest border border-light-outline-variant hover:border-light-primary transition-colors duration-state-change"
                  >
                    <span className="font-label text-label-sm uppercase text-light-secondary">
                      {addr.label} {addr.isDefault ? '· DEFAULT' : ''}
                    </span>
                    <p className="font-body font-bold text-body-sm text-light-on-surface mt-1">
                      {addr.fullName}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {addr.line1}, {addr.city} — {addr.pincode}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 1. Customer & Shipping Address */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant p-5 md:p-8 flex flex-col gap-5">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              1. Contact &amp; Shipping Address
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  FULL NAME *
                </span>
                <input
                  type="text"
                  value={checkoutDraft.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder="e.g. Ananya Sharma"
                  className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md focus:border-light-primary focus:ring-0"
                />
                {errors.fullName && (
                  <span className="font-body text-body-sm text-light-error">{errors.fullName}</span>
                )}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  EMAIL ADDRESS *
                </span>
                <input
                  type="email"
                  value={checkoutDraft.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="ananya@example.com"
                  className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md focus:border-light-primary focus:ring-0"
                />
                {errors.email && (
                  <span className="font-body text-body-sm text-light-error">{errors.email}</span>
                )}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  MOBILE NUMBER *
                </span>
                <input
                  type="tel"
                  value={checkoutDraft.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="10-digit mobile number"
                  className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md focus:border-light-primary focus:ring-0"
                />
                {errors.phone && (
                  <span className="font-body text-body-sm text-light-error">{errors.phone}</span>
                )}
              </label>

              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  ADDRESS LINE 1 *
                </span>
                <input
                  type="text"
                  value={checkoutDraft.line1}
                  onChange={(e) => updateField('line1', e.target.value)}
                  placeholder="Flat / House No., Building, Street"
                  className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md focus:border-light-primary focus:ring-0"
                />
                {errors.line1 && (
                  <span className="font-body text-body-sm text-light-error">{errors.line1}</span>
                )}
              </label>

              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  ADDRESS LINE 2 / LANDMARK (OPTIONAL)
                </span>
                <input
                  type="text"
                  value={checkoutDraft.line2}
                  onChange={(e) => updateField('line2', e.target.value)}
                  placeholder="Area, Colony, Landmark"
                  className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md focus:border-light-primary focus:ring-0"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  CITY *
                </span>
                <input
                  type="text"
                  value={checkoutDraft.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  placeholder="Bengaluru"
                  className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md focus:border-light-primary focus:ring-0"
                />
                {errors.city && (
                  <span className="font-body text-body-sm text-light-error">{errors.city}</span>
                )}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  STATE *
                </span>
                <input
                  type="text"
                  value={checkoutDraft.state}
                  onChange={(e) => updateField('state', e.target.value)}
                  placeholder="Karnataka"
                  className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md focus:border-light-primary focus:ring-0"
                />
                {errors.state && (
                  <span className="font-body text-body-sm text-light-error">{errors.state}</span>
                )}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  PIN CODE *
                </span>
                <input
                  type="text"
                  maxLength={6}
                  value={checkoutDraft.pincode}
                  onChange={(e) => updateField('pincode', e.target.value.replace(/\D/g, ''))}
                  placeholder="560038"
                  className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md tabular-nums focus:border-light-primary focus:ring-0"
                />
                {errors.pincode && (
                  <span className="font-body text-body-sm text-light-error">{errors.pincode}</span>
                )}
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  GIFT NOTE (OPTIONAL)
                </span>
                <input
                  type="text"
                  value={checkoutDraft.giftNote}
                  onChange={(e) => updateField('giftNote', e.target.value)}
                  placeholder="Short note for the box..."
                  className="bg-light-surface border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md focus:border-light-primary focus:ring-0"
                />
              </label>
            </div>
          </section>

          {/* 2. Delivery Options */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant p-5 md:p-8 flex flex-col gap-4">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              2. Delivery Option
            </h2>
            <div className="flex flex-col gap-3">
              {SHIPPING_OPTIONS.map((opt) => {
                const selected = shippingMethod === opt.id;
                const effectiveSubtotal = Math.max(0, subtotal - couponDiscount);
                const cost =
                  opt.freeAbove !== null && effectiveSubtotal >= opt.freeAbove ? 0 : opt.baseCost;
                return (
                  <label
                    key={opt.id}
                    className={`flex items-start justify-between gap-4 p-4 border cursor-pointer transition-colors duration-state-change ${
                      selected
                        ? 'border-light-primary bg-light-surface-container-low'
                        : 'border-light-outline-variant hover:border-light-on-surface'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="shipping"
                        checked={selected}
                        onChange={() => setShippingMethod(opt.id)}
                        className="mt-1 text-light-primary focus:ring-accent"
                      />
                      <div>
                        <p className="font-body font-bold text-body-md text-light-on-surface">
                          {opt.label}
                        </p>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          {opt.eta} · {opt.description}
                        </p>
                      </div>
                    </div>
                    <span className="font-body font-bold text-body-md text-light-on-surface tabular-nums shrink-0">
                      {cost === 0 ? 'FREE' : formatINR(cost)}
                    </span>
                  </label>
                );
              })}
            </div>
          </section>

          {/* 3. Payment Method (Mock) */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant p-5 md:p-8 flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-headline text-headline-md text-light-on-surface">
                3. Payment Method
              </h2>
              <span className="font-label text-label-sm uppercase text-light-secondary">
                MOCK ONLY
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PAYMENT_METHODS.map((pm) => {
                const selected = checkoutDraft.paymentMethod === pm.id;
                return (
                  <label
                    key={pm.id}
                    className={`flex items-start gap-3 p-4 border cursor-pointer transition-colors duration-state-change ${
                      selected
                        ? 'border-light-primary bg-light-surface-container-low'
                        : 'border-light-outline-variant hover:border-light-on-surface'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment"
                      checked={selected}
                      onChange={() => updateField('paymentMethod', pm.id)}
                      className="mt-1 text-light-primary focus:ring-accent"
                    />
                    <div>
                      <p className="font-body font-bold text-body-sm text-light-on-surface">
                        {pm.label}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {pm.note}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right: Order Summary */}
        <aside className="bg-light-surface-container border border-light-outline-variant p-6 md:p-8 flex flex-col gap-5 sticky top-36">
          <h2 className="font-headline text-headline-md text-light-on-surface">Order Summary</h2>

          <ul className="divide-y divide-light-outline-variant max-h-72 overflow-y-auto pr-1">
            {cartItems.map((item) => (
              <li key={item.key} className="py-3 first:pt-0 flex gap-3">
                <img
                  src={item.product.image}
                  alt={item.product.name}
                  className="w-14 h-14 object-cover bg-light-surface-container-lowest border border-light-outline-variant shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-title text-title-md text-light-on-surface leading-tight truncate">
                    {item.product.name}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {item.variant.name} × {item.quantity}
                  </p>
                </div>
                <span className="font-body font-bold text-body-sm text-light-on-surface tabular-nums shrink-0">
                  {formatINR(item.lineTotal)}
                </span>
              </li>
            ))}
          </ul>

          {/* Coupon inside summary */}
          <div className="border-t border-light-outline-variant pt-4">
            {couponState.valid ? (
              <div className="flex items-center justify-between bg-light-surface-container-lowest border border-light-primary px-3 py-2">
                <span className="font-label text-label-sm uppercase text-light-primary">
                  {couponState.coupon.code} (−{formatINR(couponDiscount)})
                </span>
                <button
                  type="button"
                  onClick={removeCoupon}
                  className="font-label text-label-sm uppercase text-light-error hover:underline"
                >
                  REMOVE
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Coupon code"
                    className="flex-1 bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2 font-body text-body-sm uppercase focus:border-light-primary focus:ring-0"
                  />
                  <button
                    type="button"
                    onClick={handleCouponSubmit}
                    className="px-4 py-2 border border-light-on-surface bg-light-surface-container-lowest font-label text-label-sm uppercase text-light-on-surface hover:bg-light-primary hover:text-light-on-primary"
                  >
                    APPLY
                  </button>
                </div>
                {couponFeedback && !couponFeedback.valid && (
                  <p className="font-body text-body-sm text-light-error">
                    {couponFeedback.message}
                  </p>
                )}
                <p className="font-body text-[11px] text-light-on-surface-variant">
                  Try: {COUPONS.map((c) => c.code).join(' · ')}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2 border-t border-light-outline-variant pt-4 font-body text-body-md">
            <div className="flex justify-between text-light-on-surface-variant">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatINR(subtotal)}</span>
            </div>
            {couponDiscount > 0 && (
              <div className="flex justify-between text-light-error">
                <span>Discount</span>
                <span className="tabular-nums">−{formatINR(couponDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-light-on-surface-variant">
              <span>Shipping</span>
              <span className="tabular-nums">
                {shippingCost === 0 ? 'FREE' : formatINR(shippingCost)}
              </span>
            </div>
            <div className="flex justify-between font-bold text-title-lg text-light-on-surface border-t border-light-outline-variant pt-3 mt-1">
              <span>Total</span>
              <span className="tabular-nums">{formatINR(total)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 bg-light-primary text-light-on-primary font-label text-label-lg uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change disabled:opacity-60"
          >
            {submitting ? 'CONFIRMING ORDER...' : `PLACE ORDER · ${formatINR(total)}`}
          </button>
        </aside>
      </form>
    </div>
  );
}
