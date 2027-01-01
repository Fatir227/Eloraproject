import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { formatDate, formatINR, getDiscountPercent } from '../utils/format';
import Breadcrumbs from '../components/Breadcrumbs';
import StarRating from '../components/StarRating';
import ProductCard from '../components/ProductCard';

export default function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { products, addToCart, isWishlisted, toggleWishlist, reviews, addReview } = useStore();

  const product = products.find((p) => p.slug === slug || p.id === slug) || null;
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [qty, setQty] = useState(1);
  const [openAccordion, setOpenAccordion] = useState('craft');

  // Product review form
  const [revName, setRevName] = useState('');
  const [revCity, setRevCity] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revText, setRevText] = useState('');
  const [revError, setRevError] = useState('');

  useEffect(() => {
    if (product) {
      setActiveImageIdx(0);
      const firstInStock =
        product.variants.find((v) => v.stock > 0) || product.variants[0];
      setSelectedVariantId(firstInStock?.id || '');
      setQty(1);
    }
  }, [product]);

  const productReviews = useMemo(() => {
    if (!product) return [];
    const exact = reviews.filter(
      (r) => String(r.productId) === String(product.dbId ?? product.id) || r.productId === product.id
    );
    return exact.length > 0 ? exact : reviews.slice(0, 2);
  }, [product, reviews]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    const sameCat = products.filter((p) => p.id !== product.id && p.category === product.category);
    const others = products.filter((p) => p.id !== product.id && p.category !== product.category);
    return [...sameCat, ...others].slice(0, 4);
  }, [product, products]);

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 md:px-8 py-20 text-center flex flex-col items-center gap-4">
        <span className="font-label text-label-sm uppercase text-light-secondary">404</span>
        <h1 className="font-headline text-headline-lg text-light-on-surface">Piece not found</h1>
        <p className="font-body text-body-md text-light-on-surface-variant">
          This jewellery piece may have moved or sold out. Explore our complete collection instead.
        </p>
        <Link
          to="/shop"
          className="mt-2 px-7 py-3 bg-light-primary text-light-on-primary font-label text-label-sm uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change"
        >
          BROWSE ALL JEWELLERY
        </Link>
      </div>
    );
  }

  const variant =
    product.variants.find((v) => v.id === selectedVariantId) || product.variants[0];
  const price = product.price + (variant?.priceDelta || 0);
  const mrp = product.mrp + (variant?.priceDelta || 0);
  const discount = getDiscountPercent(price, mrp);
  const outOfStock = !variant || variant.stock <= 0;
  const liked = isWishlisted(product.id);
  const gallery = product.gallery?.length ? product.gallery : [product.image];

  const handleAdd = () => {
    if (outOfStock) return;
    addToCart(product.id, variant.id, qty, { openDrawer: true });
  };

  const handleBuyNow = () => {
    if (outOfStock) return;
    addToCart(product.id, variant.id, qty, { silent: true });
    navigate('/checkout');
  };

  const handleReviewSubmit = (e) => {
    e.preventDefault();
    if (!revText.trim()) {
      setRevError('Please write a short review before submitting.');
      return;
    }
    setRevError('');
    addReview({
      name: revName,
      city: revCity,
      rating: revRating,
      text: revText,
      productId: product.dbId ?? product.id,
    });
    setRevName('');
    setRevCity('');
    setRevRating(5);
    setRevText('');
  };

  const accordions = [
    {
      id: 'craft',
      title: 'Craft & Specifications',
      content: (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-body text-body-sm">
          {Object.entries(product.specs || {}).map(([key, val]) => (
            <div key={key} className="border-b border-light-outline-variant pb-2">
              <dt className="font-label text-label-sm uppercase text-light-on-surface-variant">
                {key}
              </dt>
              <dd className="text-light-on-surface mt-0.5">{val}</dd>
            </div>
          ))}
        </dl>
      ),
    },
    {
      id: 'care',
      title: 'Care & Longevity',
      content: (
        <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
          {product.specs?.care ||
            'Wipe gently with a soft dry cloth after each wear and store in your Elara ivory pouch. Designed for everyday anti-tarnish shine.'}
        </p>
      ),
    },
    {
      id: 'shipping',
      title: 'PAN India Shipping & Returns',
      content: (
        <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
          Complimentary standard shipping on orders of INR 999 or more (INR 99 below INR 999). Dispatched
          within 24–48 hours with 4–6 business day PAN India delivery. Easy 7-day exchanges on unworn
          pieces.
        </p>
      ),
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12">
      <Breadcrumbs
        items={[
          { label: 'SHOP', to: '/shop' },
          { label: product.categoryLabel, to: `/shop/${product.category}` },
          { label: product.name },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-14 items-start">
        {/* Gallery */}
        <div className="flex flex-col gap-4">
          <div className="relative aspect-square bg-light-surface-container border border-light-outline-variant overflow-hidden">
            <img
              src={gallery[activeImageIdx] || product.image}
              alt={product.name}
              className="w-full h-full object-cover"
            />
            {product.badge && (
              <span className="absolute top-4 left-4 bg-badge-bg text-badge-text px-3 py-1 rounded-full font-label text-label-sm uppercase">
                {product.badge}
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-3">
            {gallery.map((src, idx) => (
              <button
                key={`${product.id}-img-${idx}`}
                type="button"
                onClick={() => setActiveImageIdx(idx)}
                aria-label={`View photo ${idx + 1}`}
                className={`aspect-square overflow-hidden border transition-colors duration-state-change ${
                  idx === activeImageIdx
                    ? 'border-light-primary'
                    : 'border-light-outline-variant opacity-80 hover:opacity-100'
                }`}
              >
                <img src={src} alt={`${product.name} preview ${idx + 1}`} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>

        {/* Details Panel */}
        <div className="flex flex-col gap-5">
          <div>
            <div className="flex items-center justify-between gap-4">
              <span className="font-label text-label-md uppercase text-light-secondary">
                {product.categoryLabel}
              </span>
              <span className="font-mono text-body-sm text-light-on-surface-variant">
                {product.sku}
              </span>
            </div>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface mt-2">
              {product.name}
            </h1>
            <div className="flex items-center gap-2 mt-3">
              <StarRating rating={product.rating} size="text-body-md" />
              <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {product.rating}.0 · {product.reviewCount} reviews
              </span>
            </div>
          </div>

          <div className="flex items-baseline gap-3 tabular-nums border-y border-light-outline-variant py-4">
            <span className="font-body font-bold text-headline-md text-light-on-surface">
              {formatINR(price)}
            </span>
            {mrp > price && (
              <span className="font-body text-body-lg text-light-on-surface-variant line-through">
                {formatINR(mrp)}
              </span>
            )}
            {discount > 0 && (
              <span className="font-body font-bold text-body-md text-light-error">
                {discount}% off
              </span>
            )}
            <span className="font-body text-body-sm text-light-on-surface-variant ml-auto">
              Inclusive of all taxes
            </span>
          </div>

          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
            {product.description}
          </p>

          {/* Variant Selector */}
          <div className="flex flex-col gap-2.5">
            <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
              SELECT FINISH / SIZE:{' '}
              <strong className="text-light-on-surface">{variant?.name}</strong>
            </span>
            <div className="flex flex-wrap gap-2.5">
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
                    className={`px-4 py-2.5 border font-body text-body-sm flex items-center gap-2 transition-colors duration-state-change ${
                      selected
                        ? 'border-light-primary bg-light-surface-container text-light-on-surface'
                        : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:border-light-on-surface'
                    } ${unavailable ? 'opacity-50 line-through' : ''}`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-light-outline-variant shrink-0"
                      style={{ backgroundColor: v.color }}
                    />
                    <span>{v.name}</span>
                    {v.priceDelta !== 0 && (
                      <span className="text-light-secondary tabular-nums">
                        ({v.priceDelta > 0 ? `+${formatINR(v.priceDelta)}` : formatINR(v.priceDelta)})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity & Availability */}
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <div className="inline-flex items-center border border-light-outline-variant bg-light-surface-container-lowest">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-11 h-11 flex items-center justify-center text-light-on-surface hover:bg-light-surface-container"
              >
                −
              </button>
              <span className="w-12 text-center font-body text-body-md tabular-nums">{qty}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={outOfStock || qty >= variant.stock}
                onClick={() => setQty((q) => Math.min(variant.stock, q + 1))}
                className="w-11 h-11 flex items-center justify-center text-light-on-surface hover:bg-light-surface-container disabled:opacity-40"
              >
                +
              </button>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 font-body text-body-sm ${
                outOfStock
                  ? 'text-light-error'
                  : variant.stock <= 4
                  ? 'text-light-secondary'
                  : 'text-light-on-surface'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  outOfStock
                    ? 'bg-light-error'
                    : variant.stock <= 4
                    ? 'bg-accent'
                    : 'bg-light-primary'
                }`}
              />
              {outOfStock
                ? 'Currently out of stock'
                : variant.stock <= 4
                ? `Low stock — only ${variant.stock} left`
                : `In stock (${variant.stock} available)`}
            </span>
          </div>

          {/* CTAs */}
          <div className="flex flex-col gap-3 pt-2">
            <div className="flex gap-3">
              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAdd}
                className="flex-1 py-4 bg-light-primary border border-light-primary text-light-on-primary font-label text-label-lg uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change disabled:opacity-50"
              >
                {outOfStock ? 'OUT OF STOCK' : 'ADD TO BAG'}
              </button>
              <button
                type="button"
                aria-label={liked ? 'Remove from wishlist' : 'Save to wishlist'}
                onClick={() => toggleWishlist(product.id)}
                className="w-14 border border-light-on-surface bg-light-surface-container-lowest flex items-center justify-center text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change"
              >
                <span
                  className={`material-symbols-outlined text-title-md ${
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
              className="w-full py-4 border border-light-on-surface text-light-on-surface font-label text-label-lg uppercase hover:bg-light-surface-container transition-colors duration-state-change disabled:opacity-50"
            >
              BUY NOW
            </button>
          </div>

          {/* Mini Trust Badges */}
          <div className="grid grid-cols-2 gap-3 bg-light-surface-container-low border border-light-outline-variant p-4 font-body text-body-sm text-light-on-surface">
            <div className="flex items-center gap-2">
              <span className="text-light-secondary">✦</span> 18k gold-plated finish
            </div>
            <div className="flex items-center gap-2">
              <span className="text-light-secondary">✦</span> Anti-tarnish &amp; waterproof
            </div>
            <div className="flex items-center gap-2">
              <span className="text-light-secondary">✦</span> Hypoallergenic comfort
            </div>
            <div className="flex items-center gap-2">
              <span className="text-light-secondary">✦</span> Free shipping over INR 999
            </div>
          </div>

          {/* Accordions */}
          <div className="border-t border-light-outline-variant divide-y divide-light-outline-variant">
            {accordions.map((item) => {
              const isOpen = openAccordion === item.id;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenAccordion(isOpen ? '' : item.id)}
                    className="w-full py-4 flex items-center justify-between text-left font-label text-label-md uppercase text-light-on-surface"
                  >
                    <span>{item.title}</span>
                    <span className="material-symbols-outlined text-body-lg text-light-secondary">
                      {isOpen ? 'remove' : 'add'}
                    </span>
                  </button>
                  {isOpen && <div className="pb-4">{item.content}</div>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Product Reviews */}
      <section className="mt-16 pt-12 border-t border-light-outline-variant">
        <div className="text-center max-w-xl mx-auto mb-10">
          <span className="font-label text-label-sm uppercase text-light-secondary">
            CUSTOMER NOTES
          </span>
          <h2 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface mt-2">
            Reviews for {product.shortName || product.name}
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          <div className="flex flex-col gap-4">
            {productReviews.map((rev) => (
              <article
                key={rev.id}
                className="bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-3"
              >
                <StarRating rating={rev.rating} />
                <p className="font-body text-body-md text-light-on-surface">“{rev.text}”</p>
                <footer className="flex items-center justify-between font-body text-body-sm">
                  <span className="font-bold text-light-on-surface">{rev.name}</span>
                  <span className="text-light-on-surface-variant">
                    {rev.city} · {rev.isSample ? 'Sample review' : formatDate(rev.createdAt)}
                  </span>
                </footer>
              </article>
            ))}
          </div>

          <form
            onSubmit={handleReviewSubmit}
            className="bg-light-surface-container border border-light-outline-variant p-6 md:p-8 flex flex-col gap-4"
          >
            <h3 className="font-headline text-headline-md text-light-on-surface">
              Write a review
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  YOUR NAME
                </span>
                <input
                  type="text"
                  value={revName}
                  onChange={(e) => setRevName(e.target.value)}
                  placeholder="e.g. Meera K."
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 font-body text-body-sm focus:border-light-primary focus:ring-0"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                  CITY
                </span>
                <input
                  type="text"
                  value={revCity}
                  onChange={(e) => setRevCity(e.target.value)}
                  placeholder="e.g. Mumbai"
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 font-body text-body-sm focus:border-light-primary focus:ring-0"
                />
              </label>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                YOUR RATING
              </span>
              <StarRating
                rating={revRating}
                interactive
                onChange={setRevRating}
                size="text-title-lg"
                gap="gap-2"
              />
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
                YOUR REVIEW
              </span>
              <textarea
                rows={3}
                value={revText}
                onChange={(e) => {
                  setRevText(e.target.value);
                  if (revError) setRevError('');
                }}
                placeholder="Share how you styled this piece..."
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 font-body text-body-sm focus:border-light-primary focus:ring-0"
              />
            </label>
            {revError && <p className="font-body text-body-sm text-light-error">{revError}</p>}
            <button
              type="submit"
              className="w-full py-3.5 bg-light-primary text-light-on-primary font-label text-label-sm uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change"
            >
              POST REVIEW
            </button>
          </form>
        </div>
      </section>

      {/* Related Products */}
      <section className="mt-16 pt-12 border-t border-light-outline-variant">
        <div className="text-center max-w-xl mx-auto mb-10">
          <span className="font-label text-label-sm uppercase text-light-secondary">
            PAIR IT WITH
          </span>
          <h2 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface mt-2">
            You may also love
          </h2>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 items-stretch">
          {relatedProducts.map((rel) => (
            <ProductCard
              key={rel.id}
              product={rel}
              showRating
              showSampleSuffix={false}
              compactMobile
            />
          ))}
        </div>
      </section>
    </div>
  );
}
