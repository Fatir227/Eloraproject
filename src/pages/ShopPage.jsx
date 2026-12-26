import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CATEGORIES } from '../data/categories';
import { PRODUCTS, SEASONAL_PRESETS } from '../data/products';
import Breadcrumbs from '../components/Breadcrumbs';
import ProductCard from '../components/ProductCard';

const PRICE_RANGES = [
  { id: 'all', label: 'All Prices', min: 0, max: Infinity },
  { id: 'under-600', label: 'Under ₹600', min: 0, max: 599 },
  { id: '600-799', label: '₹600 – ₹799', min: 600, max: 799 },
  { id: '800-plus', label: '₹800 & above', min: 800, max: Infinity },
];

const SORT_OPTIONS = [
  { id: 'featured', label: 'Featured' },
  { id: 'price-asc', label: 'Price: Low to High' },
  { id: 'price-desc', label: 'Price: High to Low' },
  { id: 'discount', label: 'Biggest Savings' },
  { id: 'rating', label: 'Top Rated' },
  { id: 'newest', label: 'Newest First' },
];

export default function ShopPage() {
  const { category: routeCategory } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const activeCategory = routeCategory || 'all';
  const urlQuery = searchParams.get('q') || '';

  const [priceRange, setPriceRange] = useState('all');
  const [seasonal, setSeasonal] = useState('all');
  const [sortBy, setSortBy] = useState('featured');
  const [inStockOnly, setInStockOnly] = useState(false);

  const currentCatObj = CATEGORIES.find((c) => c.id === activeCategory);

  const filteredProducts = useMemo(() => {
    const q = urlQuery.trim().toLowerCase();
    const range = PRICE_RANGES.find((r) => r.id === priceRange) || PRICE_RANGES[0];

    const list = PRODUCTS.filter((p) => {
      if (activeCategory !== 'all' && p.category !== activeCategory) return false;
      if (seasonal !== 'all' && !p.seasonalEdits.includes(seasonal)) return false;
      if (p.price < range.min || p.price > range.max) return false;
      if (inStockOnly && (!p.inStock || p.stock <= 0)) return false;
      if (q) {
        const hay = `${p.name} ${p.categoryLabel} ${p.badge} ${p.description} ${p.sku}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    switch (sortBy) {
      case 'price-asc':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'discount':
        sorted.sort((a, b) => (b.mrp - b.price) / b.mrp - (a.mrp - a.price) / a.mrp);
        break;
      case 'rating':
        sorted.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
        break;
      case 'newest':
        sorted.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        break;
      default:
        sorted.sort((a, b) => Number(b.isBestSeller) - Number(a.isBestSeller));
    }
    return sorted;
  }, [activeCategory, urlQuery, priceRange, seasonal, sortBy, inStockOnly]);

  const handleCategoryPick = (catId) => {
    const params = searchParams.toString();
    const base = catId === 'all' ? '/shop' : `/shop/${catId}`;
    navigate(`${base}${params ? `?${params}` : ''}`);
  };

  const handleQueryChange = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

  const handleResetFilters = () => {
    setPriceRange('all');
    setSeasonal('all');
    setSortBy('featured');
    setInStockOnly(false);
    navigate('/shop');
  };

  const hasActiveFilters =
    activeCategory !== 'all' ||
    urlQuery.trim() !== '' ||
    priceRange !== 'all' ||
    seasonal !== 'all' ||
    inStockOnly;

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12">
      <Breadcrumbs
        items={[
          { label: 'ALL JEWELLERY', to: '/shop' },
          ...(currentCatObj ? [{ label: currentCatObj.label }] : []),
        ]}
      />

      {/* Editorial Header */}
      <div className="border-b border-light-outline-variant pb-8 mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="font-label text-label-sm md:text-label-md uppercase text-light-secondary">
            {currentCatObj ? currentCatObj.subtitle : 'ELARA COLLECTION'}
          </span>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface mt-2">
            {urlQuery.trim()
              ? `Search: “${urlQuery.trim()}”`
              : currentCatObj
              ? currentCatObj.name
              : 'All Jewellery'}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant mt-2 max-w-xl">
            {currentCatObj
              ? currentCatObj.description
              : 'Warm 18k gold-plated silhouettes, luminous freshwater pearls, and sparkling everyday crystals.'}
          </p>
        </div>
        <p className="font-label text-label-sm uppercase text-light-on-surface-variant tabular-nums shrink-0">
          {filteredProducts.length} {filteredProducts.length === 1 ? 'PIECE' : 'PIECES'}
        </p>
      </div>

      {/* Category & Seasonal Filter Pills */}
      <div className="flex flex-col gap-5 mb-8">
        <div className="flex flex-wrap items-center gap-2 md:gap-3">
          <button
            type="button"
            onClick={() => handleCategoryPick('all')}
            className={`px-4 py-2 rounded-full font-label text-label-sm uppercase transition-colors duration-state-change ${
              activeCategory === 'all'
                ? 'bg-light-primary text-light-on-primary border border-light-primary'
                : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:border-light-primary'
            }`}
          >
            ALL ({PRODUCTS.length})
          </button>
          {CATEGORIES.map((cat) => {
            const count = PRODUCTS.filter((p) => p.category === cat.id).length;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryPick(cat.id)}
                className={`px-4 py-2 rounded-full font-label text-label-sm uppercase transition-colors duration-state-change ${
                  active
                    ? 'bg-light-primary text-light-on-primary border border-light-primary'
                    : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:border-light-primary'
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Filter & Sort Controls Bar */}
        <div className="bg-light-surface-container-lowest border border-light-outline-variant p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
              SEARCH
            </span>
            <input
              type="search"
              value={urlQuery}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="Filter by keyword..."
              className="w-full bg-light-surface border border-light-outline-variant rounded-none px-3 py-2 font-body text-body-sm focus:border-light-primary focus:ring-0"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
              PRICE RANGE
            </span>
            <select
              value={priceRange}
              onChange={(e) => setPriceRange(e.target.value)}
              className="w-full bg-light-surface border border-light-outline-variant rounded-none px-3 py-2 font-body text-body-sm focus:border-light-primary focus:ring-0"
            >
              {PRICE_RANGES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
              OCCASION EDIT
            </span>
            <select
              value={seasonal}
              onChange={(e) => setSeasonal(e.target.value)}
              className="w-full bg-light-surface border border-light-outline-variant rounded-none px-3 py-2 font-body text-body-sm focus:border-light-primary focus:ring-0"
            >
              <option value="all">All Edits</option>
              {Object.values(SEASONAL_PRESETS).map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.sec3}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm uppercase text-light-on-surface-variant">
              SORT BY
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full bg-light-surface border border-light-outline-variant rounded-none px-3 py-2 font-body text-body-sm focus:border-light-primary focus:ring-0"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center justify-between gap-3 py-2">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="rounded-none border-light-outline text-light-primary focus:ring-accent"
              />
              <span className="font-body text-body-sm text-light-on-surface">In stock only</span>
            </label>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="font-label text-label-sm uppercase text-light-secondary hover:underline shrink-0"
              >
                CLEAR
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Product Grid or Empty State */}
      {filteredProducts.length > 0 ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 items-stretch">
          {filteredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              showRating
              showSampleSuffix={false}
              compactMobile
            />
          ))}
        </div>
      ) : (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant py-16 px-6 text-center flex flex-col items-center gap-4">
          <span className="material-symbols-outlined text-[40px] text-light-outline">
            search_off
          </span>
          <h2 className="font-headline text-headline-md text-light-on-surface">
            No matching pieces found
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
            Try clearing one of your filters or searching for “earrings”, “pearl”, or “emerald”.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-2 px-7 py-3 bg-light-primary text-light-on-primary font-label text-label-sm uppercase hover:bg-light-on-surface-variant transition-colors duration-state-change"
          >
            RESET ALL FILTERS
          </button>
        </div>
      )}
    </div>
  );
}
