import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../utils/format';

export default function WishlistDrawer() {
  const {
    isWishlistOpen,
    setIsWishlistOpen,
    wishlistProducts,
    toggleWishlist,
    addToCart,
  } = useStore();
  const navigate = useNavigate();

  if (!isWishlistOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Wishlist">
      <div
        className="absolute inset-0 bg-light-inverse-surface/50"
        onClick={() => setIsWishlistOpen(false)}
        aria-hidden="true"
      />
      <aside className="relative w-full max-w-md bg-light-surface-container-lowest border-l border-light-outline-variant flex flex-col h-full">
        <div className="px-6 py-5 border-b border-light-outline-variant flex items-center justify-between">
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface leading-none">
              Saved Pieces
            </h2>
            <p className="font-label text-label-sm uppercase text-light-on-surface-variant mt-1 tabular-nums">
              {wishlistProducts.length} {wishlistProducts.length === 1 ? 'ITEM' : 'ITEMS'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close wishlist"
            onClick={() => setIsWishlistOpen(false)}
            className="w-9 h-9 rounded-full border border-light-outline-variant flex items-center justify-center text-light-on-surface hover:border-light-primary transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-body-md">close</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {wishlistProducts.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-4 py-12">
              <span className="material-symbols-outlined text-[40px] text-light-outline">
                favorite
              </span>
              <h3 className="font-title text-title-lg text-light-on-surface">
                No saved pieces yet
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant max-w-xs">
                Tap the heart icon on any piece to curate your personal wishlist.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsWishlistOpen(false);
                  navigate('/shop');
                }}
                className="px-6 py-3 border border-light-on-surface font-label text-label-sm uppercase text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
              >
                EXPLORE COLLECTION
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-light-outline-variant">
              {wishlistProducts.map((product) => (
                <li key={product.id} className="py-4 first:pt-0 flex gap-4">
                  <Link
                    to={`/product/${product.slug}`}
                    onClick={() => setIsWishlistOpen(false)}
                    className="w-20 h-20 bg-light-surface-container shrink-0 overflow-hidden"
                  >
                    <img
                      src={product.image}
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                  </Link>
                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/product/${product.slug}`}
                        onClick={() => setIsWishlistOpen(false)}
                        className="font-title text-title-md text-light-on-surface hover:text-light-secondary leading-snug"
                      >
                        {product.name}
                      </Link>
                      <button
                        type="button"
                        aria-label={`Remove ${product.name} from wishlist`}
                        onClick={() => toggleWishlist(product.id)}
                        className="text-light-outline hover:text-light-error shrink-0"
                      >
                        <span className="material-symbols-outlined text-body-md">close</span>
                      </button>
                    </div>
                    <div className="flex items-baseline gap-2 tabular-nums">
                      <span className="font-body font-bold text-body-md text-light-on-surface">
                        {formatINR(product.price)}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant line-through">
                        {formatINR(product.mrp)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(product.id, product.variants[0]?.id, 1);
                      }}
                      className="mt-2 self-start px-4 py-1.5 border border-light-on-surface font-label text-label-sm uppercase text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
                    >
                      MOVE TO BAG
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {wishlistProducts.length > 0 && (
          <div className="border-t border-light-outline-variant bg-light-surface-container-low px-6 py-4">
            <button
              type="button"
              onClick={() => {
                setIsWishlistOpen(false);
                navigate('/wishlist');
              }}
              className="w-full py-3 border border-light-on-surface text-light-on-surface font-label text-label-sm uppercase hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
            >
              VIEW FULL WISHLIST
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
