import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { FREE_SHIPPING_THRESHOLD } from '../data/coupons';
import { formatINR } from '../utils/format';

export default function BagDrawer() {
  const {
    isBagOpen,
    setIsBagOpen,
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

  if (!isBagOpen) return null;

  const remainingForFree = Math.max(0, FREE_SHIPPING_THRESHOLD - (subtotal - couponDiscount));
  const progressPct = Math.min(100, Math.round(((subtotal - couponDiscount) / FREE_SHIPPING_THRESHOLD) * 100));

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    const res = await applyCoupon(couponInput);
    setCouponFeedback(res);
    if (res.valid) setCouponInput('');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping Bag">
      <div
        className="absolute inset-0 bg-light-inverse-surface/50"
        onClick={() => setIsBagOpen(false)}
        aria-hidden="true"
      />
      <aside className="relative w-full max-w-md bg-light-surface-container-lowest border-l border-light-outline-variant flex flex-col h-full">
        <div className="px-6 py-5 border-b border-light-outline-variant flex items-center justify-between">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface leading-none">
              Your Bag
            </h2>
            <p className="font-label text-label-sm uppercase text-light-on-surface-variant mt-1 tabular-nums">
              {bagCount} {bagCount === 1 ? 'PIECE' : 'PIECES'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close bag"
            onClick={() => setIsBagOpen(false)}
            className="w-9 h-9 rounded-full border border-light-outline-variant flex items-center justify-center text-light-on-surface hover:border-light-primary transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-body-md">close</span>
          </button>
        </div>

        {/* Free shipping indicator */}
        {cartItems.length > 0 && (
          <div className="px-6 py-3 bg-light-surface-container-low border-b border-light-outline-variant">
            <p className="font-body text-body-sm text-light-on-surface mb-2">
              {remainingForFree === 0 ? (
                <span>
                  You have unlocked <strong className="font-bold">free PAN India shipping</strong>.
                </span>
              ) : (
                <span>
                  Add <strong className="font-bold tabular-nums">{formatINR(remainingForFree)}</strong> more for free shipping.
                </span>
              )}
            </p>
            <div className="w-full h-1 bg-light-outline-variant">
              <div
                className="h-full bg-accent transition-all duration-surface-enter"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {cartItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-4 py-12">
              <span className="material-symbols-outlined text-[40px] text-light-outline">
                shopping_bag
              </span>
              <h3 className="font-title text-title-lg text-light-on-surface">
                Your bag is currently empty
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant max-w-xs">
                Explore our 18k gold-plated essentials, pearls, and crystal drops.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsBagOpen(false);
                  navigate('/shop');
                }}
                className="px-6 py-3 border border-light-on-surface font-label text-label-sm uppercase text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
              >
                SHOP COLLECTION
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-light-outline-variant">
              {cartItems.map((item) => (
                <li key={item.key} className="py-4 first:pt-0 flex gap-4">
                  <Link
                    to={`/product/${item.product.slug}`}
                    onClick={() => setIsBagOpen(false)}
                    className="w-20 h-20 bg-light-surface-container shrink-0 overflow-hidden"
                  >
                    <img
                      src={item.product.image}
                      alt={item.product.name}
                      className="w-full h-full object-cover"
                    />
                  </Link>
                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/product/${item.product.slug}`}
                        onClick={() => setIsBagOpen(false)}
                        className="font-title text-title-md text-light-on-surface hover:text-light-secondary leading-snug"
                      >
                        {item.product.name}
                      </Link>
                      <button
                        type="button"
                        aria-label={`Remove ${item.product.name}`}
                        onClick={() => removeFromCart(item.product.id, item.variant.id)}
                        className="text-light-outline hover:text-light-error transition-colors duration-state-change shrink-0"
                      >
                        <span className="material-symbols-outlined text-body-md">close</span>
                      </button>
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {item.variant.name}
                    </p>
                    <div className="flex items-center justify-between pt-2 mt-auto">
                      <div className="inline-flex items-center border border-light-outline-variant">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          onClick={() =>
                            updateCartQuantity(item.product.id, item.variant.id, item.quantity - 1)
                          }
                          className="w-7 h-7 flex items-center justify-center text-light-on-surface hover:bg-light-surface-container"
                        >
                          −
                        </button>
                        <span className="w-8 text-center font-body text-body-sm tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          disabled={item.quantity >= item.maxStock}
                          onClick={() =>
                            updateCartQuantity(item.product.id, item.variant.id, item.quantity + 1)
                          }
                          className="w-7 h-7 flex items-center justify-center text-light-on-surface hover:bg-light-surface-container disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                      <span className="font-body font-bold text-body-md text-light-on-surface tabular-nums">
                        {formatINR(item.lineTotal)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {cartItems.length > 0 && (
          <div className="border-t border-light-outline-variant bg-light-surface-container-low px-6 py-5 flex flex-col gap-4">
            {/* Coupon input */}
            {couponState.valid ? (
              <div className="flex items-center justify-between bg-light-surface-container border border-light-outline-variant px-3 py-2">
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
              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Coupon (e.g. ELARA10)"
                  className="flex-1 bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2 font-body text-body-sm uppercase focus:border-light-primary focus:ring-0"
                />
                <button
                  type="submit"
                  className="px-4 py-2 border border-light-on-surface font-label text-label-sm uppercase text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
                >
                  APPLY
                </button>
              </form>
            )}
            {couponFeedback && !couponFeedback.valid && (
              <p className="font-body text-body-sm text-light-error -mt-2">
                {couponFeedback.message}
              </p>
            )}

            <div className="flex flex-col gap-1.5 font-body text-body-sm">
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
              <div className="flex justify-between font-body font-bold text-body-lg text-light-on-surface border-t border-light-outline-variant pt-2 mt-1">
                <span>Total</span>
                <span className="tabular-nums">{formatINR(total)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setIsBagOpen(false);
                  navigate('/cart');
                }}
                className="py-3 border border-light-on-surface text-light-on-surface font-label text-label-sm uppercase hover:bg-light-surface-container transition-colors duration-state-change"
              >
                VIEW BAG
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsBagOpen(false);
                  navigate('/checkout');
                }}
                className="py-3 bg-light-primary border border-light-primary text-light-on-primary font-label text-label-sm uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change"
              >
                CHECKOUT
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
