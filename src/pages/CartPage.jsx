import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { COUPONS, FREE_SHIPPING_THRESHOLD } from '../data/coupons';
import { formatINR } from '../utils/format';
import Breadcrumbs from '../components/Breadcrumbs';

export default function CartPage() {
  const {
    cartItems,
    bagCount,
    subtotal,
    couponState,
    couponDiscount,
    shippingCost,
    total,
    updateCartQuantity,
    removeFromCart,
    applyCoupon,
    removeCoupon,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState(null);
  const navigate = useNavigate();

  const handleApply = async (e) => {
    e.preventDefault();
    const res = await applyCoupon(couponInput);
    setCouponFeedback(res);
    if (res.valid) setCouponInput('');
  };

  const remainingForFree = Math.max(0, FREE_SHIPPING_THRESHOLD - (subtotal - couponDiscount));

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12">
      <Breadcrumbs items={[{ label: 'SHOPPING BAG' }]} />

      <div className="border-b border-light-outline-variant pb-6 mb-8 flex items-baseline justify-between gap-4">
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
          Shopping Bag
        </h1>
        <span className="font-label text-label-sm uppercase text-light-on-surface-variant tabular-nums">
          {bagCount} {bagCount === 1 ? 'PIECE' : 'PIECES'}
        </span>
      </div>

      {cartItems.length === 0 ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant py-20 px-6 text-center flex flex-col items-center gap-4">
          <span className="material-symbols-outlined text-[48px] text-light-outline">
            shopping_bag
          </span>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Your bag is empty
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
            Discover timeless everyday pieces designed in warm 18k gold tones, pearls, and crystal.
          </p>
          <Link
            to="/shop"
            className="mt-2 px-8 py-3.5 bg-light-primary text-light-on-primary font-label text-label-sm uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change"
          >
            CONTINUE SHOPPING
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          {/* Bag Items */}
          <div className="lg:col-span-2 bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant">
            {cartItems.map((item) => (
              <div key={item.key} className="p-4 md:p-6 flex gap-4 md:gap-6">
                <Link
                  to={`/product/${item.product.slug}`}
                  className="w-24 h-24 md:w-28 md:h-28 bg-light-surface-container shrink-0 overflow-hidden"
                >
                  <img
                    src={item.product.image}
                    alt={item.product.name}
                    className="w-full h-full object-cover"
                  />
                </Link>
                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="font-label text-label-sm uppercase text-light-secondary">
                        {item.product.categoryLabel}
                      </span>
                      <h2 className="font-title text-title-lg text-light-on-surface leading-snug">
                        <Link
                          to={`/product/${item.product.slug}`}
                          className="hover:text-light-secondary"
                        >
                          {item.product.name}
                        </Link>
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {item.variant.name}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.product.id, item.variant.id)}
                      className="font-label text-label-sm uppercase text-light-outline hover:text-light-error transition-colors duration-state-change"
                    >
                      REMOVE
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-3 mt-auto">
                    <div className="inline-flex items-center border border-light-outline-variant">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() =>
                          updateCartQuantity(item.product.id, item.variant.id, item.quantity - 1)
                        }
                        className="w-9 h-9 flex items-center justify-center hover:bg-light-surface-container"
                      >
                        −
                      </button>
                      <span className="w-10 text-center font-body text-body-sm tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={item.quantity >= item.maxStock}
                        onClick={() =>
                          updateCartQuantity(item.product.id, item.variant.id, item.quantity + 1)
                        }
                        className="w-9 h-9 flex items-center justify-center hover:bg-light-surface-container disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>

                    <div className="flex items-baseline gap-2 tabular-nums">
                      <span className="font-body font-bold text-body-lg text-light-on-surface">
                        {formatINR(item.lineTotal)}
                      </span>
                      {item.quantity > 1 && (
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          ({formatINR(item.unitPrice)} each)
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Summary Panel */}
          <aside className="bg-light-surface-container border border-light-outline-variant p-6 md:p-8 flex flex-col gap-5 sticky top-36">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Order Summary
            </h2>

            {remainingForFree > 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant bg-light-surface-container-lowest border border-light-outline-variant px-3 py-2">
                Add <strong className="text-light-on-surface tabular-nums">{formatINR(remainingForFree)}</strong> more for free standard PAN India shipping.
              </p>
            ) : (
              <p className="font-body text-body-sm text-light-on-surface bg-light-surface-container-lowest border border-accent px-3 py-2">
                ✦ Your order qualifies for free standard shipping.
              </p>
            )}

            {/* Coupon */}
            <div className="flex flex-col gap-2">
              <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                COUPON CODE
              </span>
              {couponState.valid ? (
                <div className="flex items-center justify-between bg-light-surface-container-lowest border border-light-primary px-3 py-2.5">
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
                <form onSubmit={handleApply} className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Enter code"
                    className="flex-1 bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 font-body text-body-sm uppercase focus:border-light-primary focus:ring-0"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 border border-light-on-surface bg-light-surface-container-lowest font-label text-label-sm uppercase text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
                  >
                    APPLY
                  </button>
                </form>
              )}
              {couponFeedback && !couponFeedback.valid && (
                <p className="font-body text-body-sm text-light-error">{couponFeedback.message}</p>
              )}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {COUPONS.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      setCouponInput(c.code);
                      const res = applyCoupon(c.code);
                      setCouponFeedback(res);
                    }}
                    title={c.description}
                    className="px-2.5 py-1 border border-dashed border-light-outline-variant bg-light-surface-container-lowest font-mono text-[11px] text-light-secondary hover:border-light-primary"
                  >
                    {c.code}
                  </button>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="flex flex-col gap-2 border-t border-light-outline-variant pt-4 font-body text-body-md">
              <div className="flex justify-between text-light-on-surface-variant">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatINR(subtotal)}</span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex justify-between text-light-error">
                  <span>Coupon Discount</span>
                  <span className="tabular-nums">−{formatINR(couponDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-light-on-surface-variant">
                <span>Estimated Shipping</span>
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
              type="button"
              onClick={() => navigate('/checkout')}
              className="w-full py-4 bg-light-primary text-light-on-primary font-label text-label-lg uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change"
            >
              PROCEED TO CHECKOUT
            </button>
            <Link
              to="/shop"
              className="text-center font-label text-label-sm uppercase text-light-on-surface-variant hover:text-light-on-surface"
            >
              ← CONTINUE SHOPPING
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}
