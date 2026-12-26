import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { formatINR, getDiscountPercent } from '../utils/format';
import StarRating from './StarRating';

export default function ProductCard({
  product,
  showRating = true,
  showSampleSuffix = true,
  showQuickViewBar = false,
  featuredCta = false,
  compactMobile = false,
  useShortNameOnMobile = false,
}) {
  const { addToCart, isWishlisted, toggleWishlist, setQuickViewProduct } = useStore();
  const [justAdded, setJustAdded] = useState(false);

  const liked = isWishlisted(product.id);
  const discount = getDiscountPercent(product.price, product.mrp);
  const isOutOfStock = !product.inStock || product.stock <= 0;

  const handleAddToBag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) return;
    const ok = addToCart(product.id, product.variants[0]?.id, 1);
    if (ok) {
      setJustAdded(true);
      window.setTimeout(() => setJustAdded(false), 1800);
    }
  };

  const handleWishlist = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product.id);
  };

  const handleQuickView = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setQuickViewProduct(product);
  };

  const isSolidCta = featuredCta || justAdded;

  return (
    <article
      data-component-id="card-action"
      data-component-type="card"
      data-component-variant="action"
      className="group bg-light-surface-container-lowest border border-light-outline-variant rounded-none flex flex-col h-full"
    >
      <div className="relative aspect-square bg-light-surface-container overflow-hidden">
        <Link to={`/product/${product.slug}`} className="block w-full h-full">
          <img
            src={product.image}
            alt={product.alt || product.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-surface-enter"
          />
        </Link>

        {product.badge && (
          <span
            className={`absolute ${
              compactMobile ? 'top-2 left-2 px-2 py-0.5 md:top-3 md:left-3 md:px-3 md:py-1' : 'top-3 left-3 px-3 py-1'
            } bg-badge-bg text-badge-text rounded-full font-label text-label-sm uppercase pointer-events-none`}
          >
            {product.badge}
          </span>
        )}

        <button
          type="button"
          aria-label={liked ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={liked}
          onClick={handleWishlist}
          className={`${
            compactMobile ? 'hidden md:flex' : 'flex'
          } absolute top-3 right-3 w-9 h-9 rounded-full bg-light-surface-container-lowest border border-light-outline-variant items-center justify-center text-light-on-surface hover:border-light-primary transition-colors duration-state-change`}
        >
          <span
            className={`material-symbols-outlined text-body-md ${
              liked ? 'material-symbols-filled text-light-secondary' : ''
            }`}
          >
            favorite
          </span>
        </button>

        {/* Quick View bar — always visible on the designated featured card on desktop, hover on others */}
        <button
          type="button"
          onClick={handleQuickView}
          className={`hidden md:block absolute inset-x-3 bottom-3 bg-light-surface-container-lowest/95 py-2.5 text-center border border-light-outline-variant hover:border-light-primary transition-opacity duration-state-change ${
            showQuickViewBar ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
          }`}
        >
          <span className="font-label text-label-md uppercase text-light-on-surface">
            QUICK VIEW
          </span>
        </button>
      </div>

      <div
        className={`${
          compactMobile ? 'p-3 gap-1.5 md:p-5 md:gap-2' : 'p-5 gap-2'
        } flex flex-col flex-1`}
      >
        <span
          className={`font-label uppercase text-light-secondary ${
            compactMobile ? 'text-label-sm md:text-label-md' : 'text-label-md'
          }`}
        >
          {product.categoryLabel}
          {showSampleSuffix && (
            <span className={compactMobile ? 'hidden md:inline' : 'inline'}> · SAMPLE</span>
          )}
        </span>

        <h3 className="font-title text-title-md text-light-on-surface leading-snug">
          <Link
            to={`/product/${product.slug}`}
            className="hover:text-light-secondary transition-colors duration-state-change"
          >
            {useShortNameOnMobile ? (
              <>
                <span className="md:hidden">{product.shortName || product.name}</span>
                <span className="hidden md:inline">{product.name}</span>
              </>
            ) : (
              product.name
            )}
          </Link>
        </h3>

        {showRating && (
          <div className={compactMobile ? 'hidden md:block' : 'block'}>
            <StarRating rating={product.rating} />
          </div>
        )}

        <div className="flex items-baseline gap-1.5 md:gap-2 tabular-nums flex-wrap">
          <span
            className={`font-body font-bold text-light-on-surface ${
              compactMobile ? 'text-body-md md:text-body-lg' : 'text-body-lg'
            }`}
          >
            {formatINR(product.price)}
          </span>
          {product.mrp > product.price && (
            <span className="font-body text-body-sm text-light-on-surface-variant line-through">
              {formatINR(product.mrp)}
            </span>
          )}
          {discount > 0 && (
            <span
              className={`font-body text-body-sm text-light-error ${
                compactMobile ? 'hidden md:inline' : 'inline'
              }`}
            >
              {discount}% off
            </span>
          )}
        </div>

        <footer className={`${compactMobile ? 'pt-2 md:pt-3' : 'pt-3'} mt-auto`}>
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleAddToBag}
            className={`w-full rounded-none font-label uppercase transition-colors duration-state-change ${
              compactMobile ? 'py-2 md:py-3 text-label-sm md:text-label-lg' : 'py-3 text-label-lg'
            } ${
              isOutOfStock
                ? 'border border-light-outline-variant bg-light-surface-container-low text-light-outline cursor-not-allowed'
                : isSolidCta
                ? 'bg-light-primary border border-light-primary text-light-on-primary hover:bg-light-on-surface-variant'
                : 'border border-light-on-surface text-light-on-surface hover:bg-light-primary hover:text-light-on-primary'
            }`}
          >
            <span>
              {isOutOfStock ? 'OUT OF STOCK' : justAdded ? 'ADDED TO BAG' : 'ADD TO BAG'}
            </span>
          </button>
        </footer>
      </div>
    </article>
  );
}
