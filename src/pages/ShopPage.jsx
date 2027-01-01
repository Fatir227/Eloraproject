import { useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CATEGORIES } from '../data/categories';
import { useStore } from '../context/StoreContext';
import Breadcrumbs from '../components/Breadcrumbs';
import ProductCard from '../components/ProductCard';

export default function ShopPage() {
  const { category: routeCategory } = useParams();
  const { products } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const activeCategory = routeCategory || 'all';
  const urlQuery = searchParams.get('q') || '';

  const currentCatObj = CATEGORIES.find((c) => c.id === activeCategory);

  const filteredProducts = useMemo(() => {
    const q = urlQuery.trim().toLowerCase();

    return products.filter((p) => {
      if (activeCategory !== 'all' && p.category !== activeCategory) return false;
      if (q) {
        const hay = `${p.name} ${p.categoryLabel} ${p.badge} ${p.description} ${p.sku}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => Number(b.isBestSeller) - Number(a.isBestSeller));
  }, [activeCategory, urlQuery, products]);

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
    navigate('/shop');
  };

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

      {/* Category Filter Pills */}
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
            ALL ({products.length})
          </button>
          {CATEGORIES.map((cat) => {
            const count = products.filter((p) => p.category === cat.id).length;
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

        {/* Search Bar */}
        <div className="bg-light-surface-container-lowest border border-light-outline-variant p-4">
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
