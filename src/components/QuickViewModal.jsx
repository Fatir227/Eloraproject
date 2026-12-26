import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { formatINR, getDiscountPercent } from '../utils/format';
import StarRating from './StarRating';

export default function QuickViewModal() {
  const {
    quickViewProduct,
    setQuickViewProduct,
    addToCart,
    isWishlisted,
    toggleWishlist,
  } = useStore();
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [qty, setQty] = useState(1);
  const navigate = useNavigate();

  useEffect(() => {
    if (quickViewProduct) {
      const firstInStock =
        quickViewProduct.variants.find((v) => v.stock > 0) || quickViewProduct.variants[0];
      setSelectedVariantId(firstInStock?.id || '');
      setQty(1);
    }
  }, [quickViewProduct]);

  useEffect(() => {
    if (!quickViewProduct) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setQuickViewProduct(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickViewProduct, setQuickViewProduct]);

  if (!quickViewProduct) return null;

  const product = quickViewProduct;
  const variant =
    product.variants.find((v) => v.id === selectedVariantId) || product.variants[0];
  const price = product.price + (variant?.priceDelta || 0);
  const mrp = product.mrp + (variant?.priceDelta || 0);
  const discount = getDiscountPercent(price, mrp);
  const outOfStock = !variant || variant.stock <= 0;
  const liked = isWishlisted(product.id);

  const handleAdd = () => {
    if (outOfStock) return;
    addToCart(product.id, variant.id, qty, { openDrawer: true });
    setQuickViewProduct(null);
  };

  const handleBuyNow = () => {
    if (outOfStock) return;
    addToCart(product.id, variant.id, qty, { silent: true });
    setQuickViewProduct(null);
    navigate('/checkout');
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick view: ${product.name}`}
    >
      <div
        className="absolute inset-0 bg-light-inverse-surface/60"
        onClick={() => setQuickViewProduct(null)}
        aria-hidden="true"
      />
      <div className="relative bg-light-surface-container-lowest border border-light-outline-variant w-full max-w-3xl max-h-[90vh] overflow-y-auto grid grid-cols-1 md:grid-cols-2">
        <button
          type="button"
          aria-label="Close quick view"
          onClick={() => setQuickViewProduct(null)}
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center text-light-on-surface hover:border-light-primary"
        >
          <span className="material-symbols-outlined text-body-md">close</span>
        </button>

        <div className="relative aspect-square bg-light-surface-container overflow-hidden">
          <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
          {product.badge && (
            <span className="absolute top-3 left-3 bg-badge-bg text-badge-text px-3 py-1 rounded-full font-label text-label-sm uppercase">
              {product.badge}
            </span>
          )}
        </div>

        <div className="p-6 md:p-8 flex flex-col gap-4">
          <div>
            <span className="font-label text-label-md uppercase text-light-secondary">
              {product.categoryLabel} · <span className="font-mono">{product.sku}</span>
            </span>
            <h2 className="font-headline text-headline-md text-light-on-surface mt-1">
              {product.name}
            </h2>
            <div className="flex items-center gap-2 mt-2">
              <StarRating rating={product.rating} />
              <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                ({product.reviewCount} reviews)
              </span>
            </div>
          </div>

          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="font-body font-bold text-title-lg text-light-on-surface">
              {formatINR(price)}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant line-through">
              {formatINR(mrp)}
            </span>
            {discount > 0 && (
              <span className="font-body text-body-sm text-light-error">{discount}% off</span>
            )}
          </div>

          <p className="font-body text-body-sm text-light-on-surface-variant">
            {product.description}
          </p>

          {/* Variants */}
          <div className="flex flex-col gap-2">
            <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
              OPTION: <strong className="text-light-on-surface">{variant?.name}</strong>
            </span>
            <div className="flex flex-wrap gap-2">
              {product.variants.map((v) => {
                const selected = v.id === variant?.id;
                const unavailable = v.stock <= 0;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedVariantId(v.id);
                      setQty(1);
                    }}
                    className={`px-3 py-2 border font-body text-body-sm flex items-center gap-2 transition-colors duration-state-change ${
                      selected
                        ? 'border-light-primary bg-light-surface-container text-light-on-surface'
                        : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:border-light-on-surface'
                    } ${unavailable ? 'opacity-50 line-through' : ''}`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-light-outline-variant shrink-0"
                      style={{ backgroundColor: v.color }}
                    />
                    {v.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity & Availability */}
          <div className="flex items-center gap-4">
            <div className="inline-flex items-center border border-light-outline-variant">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-9 h-9 flex items-center justify-center text-light-on-surface hover:bg-light-surface-container"
              >
                −
              </button>
              <span className="w-10 text-center font-body text-body-md tabular-nums">{qty}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={outOfStock || qty >= variant.stock}
                onClick={() => setQty((q) => Math.min(variant.stock, q + 1))}
                className="w-9 h-9 flex items-center justify-center text-light-on-surface hover:bg-light-surface-container disabled:opacity-40"
              >
                +
              </button>
            </div>
            <span
              className={`font-body text-body-sm ${
                outOfStock
                  ? 'text-light-error'
                  : variant.stock <= 4
                  ? 'text-light-secondary'
                  : 'text-light-on-surface-variant'
              }`}
            >
              {outOfStock
                ? 'Out of stock'
                : variant.stock <= 4
                ? `Only ${variant.stock} left`
                : 'In stock · Ready to ship'}
            </span>
          </div>

          <div className="flex flex-col gap-2.5 pt-2 mt-auto">
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAdd}
                className="flex-1 py-3 bg-light-primary border border-light-primary text-light-on-primary font-label text-label-sm uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change disabled:opacity-50"
              >
                {outOfStock ? 'OUT OF STOCK' : 'ADD TO BAG'}
              </button>
              <button
                type="button"
                aria-label={liked ? 'Remove from wishlist' : 'Save to wishlist'}
                onClick={() => toggleWishlist(product.id)}
                className="w-11 border border-light-outline-variant flex items-center justify-center text-light-on-surface hover:border-light-primary"
              >
                <span
                  className={`material-symbols-outlined text-body-md ${
                    liked ? 'material-symbols-filled text-light-secondary' : ''
                  }`}
                >
                  favorite
                </span>
              </button>
            </div>
            <button
              type="button"
              disabled={outOfStock}
              onClick={handleBuyNow}
              className="w-full py-3 border border-light-on-surface text-light-on-surface font-label text-label-sm uppercase hover:bg-light-surface-container transition-colors duration-state-change disabled:opacity-50"
            >
              BUY NOW
            </button>
            <Link
              to={`/product/${product.slug}`}
              onClick={() => setQuickViewProduct(null)}
              className="text-center font-label text-label-sm uppercase text-light-secondary hover:underline pt-1"
            >
              VIEW FULL DETAILS →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
