import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import Breadcrumbs from '../components/Breadcrumbs';
import ProductCard from '../components/ProductCard';

export default function WishlistPage() {
  const { wishlistProducts } = useStore();

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12">
      <Breadcrumbs items={[{ label: 'WISHLIST' }]} />

      <div className="border-b border-light-outline-variant pb-6 mb-8 flex items-baseline justify-between gap-4">
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
          Saved Wishlist
        </h1>
        <span className="font-label text-label-sm uppercase text-light-on-surface-variant tabular-nums">
          {wishlistProducts.length} {wishlistProducts.length === 1 ? 'PIECE' : 'PIECES'}
        </span>
      </div>

      {wishlistProducts.length === 0 ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant py-20 px-6 text-center flex flex-col items-center gap-4">
          <span className="material-symbols-outlined text-[48px] text-light-outline">
            favorite
          </span>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Your wishlist is empty
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
            Save your favourite earrings, necklaces, hair claws, and bangles to revisit anytime.
          </p>
          <Link
            to="/shop"
            className="mt-2 px-8 py-3.5 bg-light-primary text-light-on-primary font-label text-label-sm uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change"
          >
            EXPLORE COLLECTION
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 items-stretch">
          {wishlistProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              showRating
              showSampleSuffix={false}
              compactMobile
            />
          ))}
        </div>
      )}
    </div>
  );
}
