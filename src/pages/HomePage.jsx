import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES, PRODUCT_IMAGES } from '../data/categories';
import {
  HOME_BEST_SELLERS,
  HOME_MOBILE_BEST_SELLERS,
  HOME_MOBILE_SEASONAL,
  HOME_SEASONAL_PRODUCTS,
  PRODUCTS,
  SEASONAL_PRESETS,
} from '../data/products';
import { useStore } from '../context/StoreContext';
import ProductCard from '../components/ProductCard';
import StarRating from '../components/StarRating';

export default function HomePage() {
  const { reviews, addReview } = useStore();

  // Seasonal edits state
  const [activeEdit, setActiveEdit] = useState('festive');
  const activePreset = SEASONAL_PRESETS[activeEdit] || SEASONAL_PRESETS.festive;

  // Review form state
  const [reviewName, setReviewName] = useState('');
  const [reviewCity, setReviewCity] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewError, setReviewError] = useState('');

  const newArrivals = useMemo(() => PRODUCTS.filter((p) => p.isNewArrival).slice(0, 4), []);

  const bestSellers = useMemo(
    () =>
      HOME_BEST_SELLERS.map((id) => PRODUCTS.find((p) => p.id === id)).filter(Boolean),
    []
  );

  const seasonalProducts = useMemo(() => {
    const ids = HOME_SEASONAL_PRODUCTS[activeEdit] || HOME_SEASONAL_PRODUCTS.festive;
    return ids.map((id) => PRODUCTS.find((p) => p.id === id)).filter(Boolean);
  }, [activeEdit]);

  const mobileBestSellerIds = useMemo(() => new Set(HOME_MOBILE_BEST_SELLERS), []);
  const mobileSeasonalIds = useMemo(
    () => new Set(HOME_MOBILE_SEASONAL[activeEdit] || HOME_MOBILE_SEASONAL.festive),
    [activeEdit]
  );

  const handleSelectEdit = (key) => {
    setActiveEdit(key);
  };

  const handleReviewSubmit = (e) => {
    e.preventDefault();
    if (!reviewText.trim()) {
      setReviewError('Please share a few words about your piece before posting.');
      return;
    }
    setReviewError('');
    const ok = addReview({
      name: reviewName,
      city: reviewCity,
      rating: reviewRating,
      text: reviewText,
    });
    if (ok) {
      setReviewName('');
      setReviewCity('');
      setReviewRating(5);
      setReviewText('');
    }
  };

  return (
    <>
      {/* 1. Hero Split Section */}
      <section className="grid grid-cols-1 md:grid-cols-2 md:min-h-[540px] border-b border-light-outline-variant">
        <div className="order-2 md:order-1 bg-light-surface-container px-5 py-8 md:px-16 md:py-20 flex flex-col justify-center items-start gap-4 md:gap-6">
          <span className="font-label text-label-sm md:text-label-md uppercase text-light-secondary">
            ELARA BY PRAGATI
          </span>
          <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance">
            A Touch of <em className="italic text-light-secondary md:block">Grace</em> in Every Piece
          </h1>
          <div className="w-10 md:w-12 h-px bg-accent" />
          <p className="font-body text-body-md md:text-body-lg text-light-on-surface-variant text-pretty">
            Timeless designs. Effortless elegance.
          </p>
          <div className="w-full md:w-auto grid grid-cols-2 md:flex md:flex-wrap items-center gap-3 md:gap-4 pt-1 md:pt-2">
            <Link
              to="/shop"
              className="inline-flex items-center justify-center gap-1.5 md:gap-2 whitespace-nowrap bg-transparent text-light-on-surface px-3 py-3 md:px-7 md:py-3.5 rounded-none border border-light-on-surface font-label text-label-sm md:text-label-lg uppercase hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
            >
              <span>SHOP NOW</span>
              <span className="material-symbols-outlined text-body-sm md:text-body-md" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
            <a
              href="#new-arrivals"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('new-arrivals')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center justify-center whitespace-nowrap bg-transparent text-light-on-surface px-3 py-3 md:px-7 md:py-3.5 rounded-none border border-light-on-surface font-label text-label-sm md:text-label-lg uppercase hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
            >
              <span>NEW ARRIVALS</span>
            </a>
          </div>
        </div>
        <div className="order-1 md:order-2 relative aspect-square md:aspect-auto bg-light-surface-container-high overflow-hidden">
          <img
            src={PRODUCT_IMAGES.image_1}
            alt="18k gold evil-eye drop hoop earrings on warm travertine stone"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* 2. Trust / Value Proposition Strip */}
      <section className="bg-light-surface-container-lowest border-b border-light-outline-variant">
        <div className="max-w-7xl mx-auto grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-light-outline-variant">
          <div className="py-4 px-3 md:py-7 md:px-6 text-center flex flex-col gap-0.5 md:gap-1">
            <span className="font-title text-title-md text-light-on-surface">18k Gold-Plated</span>
            <span className="font-label text-label-sm md:text-label-md uppercase text-light-on-surface-variant">
              EVERYDAY SHINE
            </span>
          </div>
          <div className="py-4 px-3 md:py-7 md:px-6 text-center flex flex-col gap-0.5 md:gap-1">
            <span className="font-title text-title-md text-light-on-surface">Anti-Tarnish</span>
            <span className="font-label text-label-sm md:text-label-md uppercase text-light-on-surface-variant">
              WATERPROOF FINISH
            </span>
          </div>
          <div className="py-4 px-3 md:py-7 md:px-6 text-center flex flex-col gap-0.5 md:gap-1">
            <span className="font-title text-title-md text-light-on-surface">Hypoallergenic</span>
            <span className="font-label text-label-sm md:text-label-md uppercase text-light-on-surface-variant">
              GENTLE ON SKIN
            </span>
          </div>
          <div className="py-4 px-3 md:py-7 md:px-6 text-center flex flex-col gap-0.5 md:gap-1">
            <span className="font-title text-title-md text-light-on-surface">PAN India</span>
            <span className="font-label text-label-sm md:text-label-md uppercase text-light-on-surface-variant">
              SHIPPING ACROSS INDIA
            </span>
          </div>
        </div>
      </section>

      {/* 3. Shop by Category */}
      <section id="categories" className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-16">
        <div className="text-center max-w-xl mx-auto flex flex-col items-center gap-2 md:gap-3 mb-8 md:mb-12">
          <span className="font-label text-label-sm md:text-label-md uppercase text-light-on-surface-variant">
            SHOP BY CATEGORY
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
            Find your signature piece
          </h2>
          <p className="font-body text-body-sm md:text-body-md text-light-on-surface-variant">
            Tap a circle to browse that collection below.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-8">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.id}
              to={`/shop/${cat.id}`}
              className="group flex flex-col items-center text-center gap-2 md:gap-3"
            >
              <span className="hidden md:block w-px h-4 bg-accent" aria-hidden="true" />
              <div className="w-32 h-44 md:w-52 md:h-72 rounded-full overflow-hidden border border-light-outline-variant bg-light-surface-container">
                <img
                  src={cat.image}
                  alt={cat.alt}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-surface-enter"
                />
              </div>
              <span className="hidden md:block w-px h-4 bg-accent" aria-hidden="true" />
              <h3 className="font-title text-title-md md:text-title-lg text-light-on-surface group-hover:text-light-secondary transition-colors duration-state-change">
                {cat.name}
              </h3>
              <span className="font-label text-label-sm md:text-label-md uppercase text-light-on-surface-variant">
                {cat.subtitle}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 4. New Arrivals */}
      <section id="new-arrivals" className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-16">
        <div className="text-center max-w-xl mx-auto flex flex-col items-center gap-2 md:gap-3 mb-8 md:mb-12">
          <span className="font-label text-label-sm md:text-label-md uppercase text-light-on-surface-variant">
            JUST LANDED
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
            New Arrivals
          </h2>
          <p className="font-body text-body-sm md:text-body-md text-light-on-surface-variant">
            Fresh silhouettes in warm gold, pearl and crystal.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 items-stretch">
          {newArrivals.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              showRating
              showSampleSuffix
              showQuickViewBar={product.featuredCta}
              featuredCta={product.featuredCta}
              compactMobile
              useShortNameOnMobile
            />
          ))}
        </div>
      </section>

      {/* 5. Best Sellers */}
      <section id="best-sellers" className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-16">
        <div className="text-center max-w-xl mx-auto flex flex-col items-center gap-2 md:gap-3 mb-8 md:mb-12">
          <span className="font-label text-label-sm md:text-label-md uppercase text-light-on-surface-variant">
            MOST LOVED
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
            Best Sellers
          </h2>
          <p className="font-body text-body-sm md:text-body-md text-light-on-surface-variant">
            The pieces everyone reaches for, day after day.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 items-stretch">
          {bestSellers.map((product) => (
            <div
              key={product.id}
              className={mobileBestSellerIds.has(product.id) ? 'block' : 'hidden md:block'}
            >
              <ProductCard
                product={product}
                showRating={false}
                showSampleSuffix
                compactMobile
                useShortNameOnMobile
              />
            </div>
          ))}
        </div>
      </section>

      {/* 6. Reviews Section */}
      <section id="reviews" className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-16">
        <div className="text-center max-w-xl mx-auto flex flex-col items-center gap-2 md:gap-3 mb-6 md:mb-12">
          <span className="font-label text-label-sm md:text-label-md uppercase text-light-on-surface-variant">
            REVIEW BOX
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
            Loved, worn &amp; reviewed
          </h2>
          <p className="hidden md:block font-body text-body-md text-light-on-surface-variant">
            Share your experience — your review appears here instantly in this demo.
          </p>
          <span className="mt-0.5 md:mt-1 px-3 py-1 md:px-4 md:py-1.5 rounded-full border border-dashed border-light-outline-variant font-label text-label-sm uppercase text-light-on-surface-variant">
            SAMPLE REVIEWS
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8 items-start">
          {/* Review Cards Stack */}
          <div id="reviews-list" className="flex flex-col gap-4 md:gap-5">
            {reviews.slice(0, 6).map((rev, idx) => (
              <article
                key={rev.id}
                className={`${
                  idx >= 2 && rev.isSample ? 'hidden md:flex' : 'flex'
                } bg-light-surface-container-lowest border border-light-outline-variant p-4 md:p-6 rounded-none flex-col gap-2 md:gap-3`}
              >
                <div className="hidden md:block">
                  <StarRating rating={rev.rating} />
                </div>
                <p className="font-body text-body-md text-light-on-surface">“{rev.text}”</p>
                <footer className="flex items-center justify-between pt-1 md:pt-2">
                  <span className="font-body font-bold text-body-sm text-light-on-surface">
                    {rev.name}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {rev.city}
                    <span className="hidden md:inline">
                      {' '}
                      · {rev.isSample ? 'Sample review' : 'Just now'}
                    </span>
                  </span>
                </footer>
              </article>
            ))}
          </div>

          {/* Give Your Review Form */}
          <form
            id="review-form"
            onSubmit={handleReviewSubmit}
            className="bg-light-surface-container p-5 md:p-8 border border-light-outline-variant rounded-none flex flex-col gap-4 md:gap-5"
          >
            <div>
              <h3 className="font-headline text-headline-md text-light-on-surface">
                Give your review
              </h3>
              <p className="hidden md:block font-body text-body-md text-light-on-surface-variant mt-1">
                Tell us how your piece made you feel.
              </p>
            </div>

            <label className="flex flex-col gap-2">
              <span className="hidden md:block font-label text-label-md uppercase text-light-on-surface-variant">
                YOUR NAME
              </span>
              <input
                id="review-name"
                type="text"
                value={reviewName}
                onChange={(e) => setReviewName(e.target.value)}
                placeholder="e.g. Ananya S."
                className="w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 md:px-4 md:py-3 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-0"
              />
            </label>

            <label className="hidden md:flex flex-col gap-2">
              <span className="font-label text-label-md uppercase text-light-on-surface-variant">
                CITY
              </span>
              <input
                id="review-city"
                type="text"
                value={reviewCity}
                onChange={(e) => setReviewCity(e.target.value)}
                placeholder="e.g. Bengaluru"
                className="w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-4 py-3 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-0"
              />
            </label>

            <div className="hidden md:flex flex-col gap-2">
              <span className="font-label text-label-md uppercase text-light-on-surface-variant">
                YOUR RATING
              </span>
              <StarRating
                rating={reviewRating}
                interactive
                onChange={setReviewRating}
                size="text-title-lg"
                gap="gap-3"
              />
            </div>

            <label className="flex flex-col gap-2">
              <span className="hidden md:block font-label text-label-md uppercase text-light-on-surface-variant">
                YOUR REVIEW
              </span>
              <textarea
                id="review-text"
                rows={4}
                value={reviewText}
                onChange={(e) => {
                  setReviewText(e.target.value);
                  if (reviewError) setReviewError('');
                }}
                placeholder="I wore it all day and..."
                className="w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-none px-3 py-2.5 md:px-4 md:py-3 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-0"
              />
            </label>

            {reviewError && (
              <p className="font-body text-body-sm text-light-error -mt-2">{reviewError}</p>
            )}

            <button
              type="submit"
              className="w-full whitespace-nowrap bg-light-primary text-light-on-primary py-3 md:py-4 rounded-none font-label text-label-sm md:text-label-lg uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change"
            >
              POST REVIEW
            </button>
          </form>
        </div>
      </section>

      {/* 7. Seasonal Edits */}
      <section id="seasonal-edits" className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-16">
        <div className="text-center max-w-xl mx-auto flex flex-col items-center gap-2 md:gap-3 mb-6 md:mb-10">
          <span className="font-label text-label-sm md:text-label-md uppercase text-light-on-surface-variant">
            SEASONAL EDITS
          </span>
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
            Styled for the season
          </h2>
          <p className="hidden md:block font-body text-body-md text-light-on-surface-variant">
            Curated pieces for every celebration and everyday moment.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2 md:gap-3 pt-2 md:pt-3">
            {Object.values(SEASONAL_PRESETS).map((preset) => {
              const isActive = activeEdit === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectEdit(preset.id)}
                  aria-pressed={isActive}
                  className={`px-4 py-2 md:px-6 md:py-2.5 rounded-full font-label text-label-sm md:text-label-lg uppercase transition-colors duration-state-change ${
                    isActive
                      ? 'bg-light-primary text-light-on-primary border border-light-primary'
                      : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:border-light-primary'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-center flex flex-col gap-2 md:gap-3 mb-6 md:mb-10">
          <h3 className="hidden md:block font-headline text-headline-lg text-light-on-surface">
            {activePreset.sec3}
          </h3>
          <h3 className="font-headline text-headline-md md:text-headline-lg text-light-on-surface">
            {activePreset.sec4}
          </h3>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 items-stretch">
          {seasonalProducts.map((product) => (
            <div
              key={product.id}
              className={mobileSeasonalIds.has(product.id) ? 'block' : 'hidden md:block'}
            >
              <ProductCard
                product={product}
                showRating={false}
                showSampleSuffix
                compactMobile
                useShortNameOnMobile
              />
            </div>
          ))}
        </div>
      </section>

      {/* 8. About Section */}
      <section id="about" className="max-w-7xl mx-auto px-4 md:px-8 py-10 md:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-12 items-center">
          <div className="aspect-square bg-light-surface-container overflow-hidden">
            <img
              src={PRODUCT_IMAGES.image_2}
              alt="Everyday gold necklaces by Elara by Pragati"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex flex-col items-start gap-4 md:gap-5">
            <span className="font-label text-label-sm md:text-label-md uppercase text-light-on-surface-variant">
              ABOUT ELARA BY PRAGATI
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface text-balance">
              Everyday jewellery,
              <br className="hidden md:inline" />{' '}
              <em className="italic text-light-secondary">made to be lived in.</em>
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              Elara by Pragati brings together timeless design and effortless elegance — pieces that
              move with you from morning coffee to evening celebrations
              <span className="hidden md:inline">, without losing their shine</span>.
            </p>
            <p className="hidden md:block font-body text-body-md text-light-on-surface-variant text-pretty">
              Think warm gold tones, soft pearls and sparkling stones, chosen to layer beautifully
              and wear comfortably all day.
            </p>

            <div className="hidden md:grid w-full grid-cols-2 gap-4 pt-2">
              <div className="border-t border-light-outline-variant pt-3 flex items-center gap-2">
                <span className="text-light-secondary">✦</span>
                <span className="font-body text-body-md text-light-on-surface">
                  18k gold-plated finish
                </span>
              </div>
              <div className="border-t border-light-outline-variant pt-3 flex items-center gap-2">
                <span className="text-light-secondary">✦</span>
                <span className="font-body text-body-md text-light-on-surface">
                  Waterproof &amp; anti-tarnish
                </span>
              </div>
              <div className="border-t border-light-outline-variant pt-3 flex items-center gap-2">
                <span className="text-light-secondary">✦</span>
                <span className="font-body text-body-md text-light-on-surface">
                  Hypoallergenic comfort
                </span>
              </div>
              <div className="border-t border-light-outline-variant pt-3 flex items-center gap-2">
                <span className="text-light-secondary">✦</span>
                <span className="font-body text-body-md text-light-on-surface">
                  PAN India shipping
                </span>
              </div>
            </div>

            <Link
              to="/shop"
              className="mt-1 md:mt-2 inline-flex items-center justify-center whitespace-nowrap bg-transparent text-light-on-surface px-6 py-3 md:px-7 md:py-3.5 rounded-none border border-light-on-surface font-label text-label-sm md:text-label-lg uppercase hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change"
            >
              SHOP THE COLLECTION
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
