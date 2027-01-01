import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { formatINR } from '../utils/format';
import { getUser } from '../utils/api';

const NAV_ITEMS = [
  { id: 'all', label: 'ALL JEWELLERY', to: '/shop' },
  { id: 'necklace', label: 'NECKLACE', to: '/shop/necklace' },
  { id: 'earrings', label: 'EARRINGS', to: '/shop/earrings' },
  { id: 'hair', label: 'HAIR TIARA', to: '/shop/hair' },
  { id: 'bracelets', label: 'BRACELETS', to: '/shop/bracelets' },
  { id: 'reviews', label: 'REVIEWS', section: 'reviews' },
  { id: 'about', label: 'ABOUT US', to: '/about' },
];

export default function Header() {
  const { products, bagCount, wishlistCount, setIsBagOpen, setIsWishlistOpen } = useStore();
  const [user, setUser] = useState(() => getUser());
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  // Determine active nav item
  const activeNav = useMemo(() => {
    const path = location.pathname;
    if (path === '/') return 'all';
    if (path === '/shop') return 'all';
    if (path === '/about') return 'about';
    const match = path.match(/^\/shop\/([^/]+)/);
    if (match) return match[1];
    return '';
  }, [location.pathname]);

  const suggestions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return [];
    return products.filter((p) => {
      const catMatch = category === 'all' || p.category === category;
      const textMatch =
        p.name.toLowerCase().includes(trimmed) ||
        p.categoryLabel.toLowerCase().includes(trimmed) ||
        p.badge.toLowerCase().includes(trimmed) ||
        p.description.toLowerCase().includes(trimmed);
      return catMatch && textMatch;
    }).slice(0, 5);
  }, [query, category, products]);

  // Keep the header account state in sync when the session changes (login/logout elsewhere).
  useEffect(() => {
    const syncUser = () => setUser(getUser());
    window.addEventListener('elara:session', syncUser);
    window.addEventListener('storage', syncUser);
    return () => {
      window.removeEventListener('elara:session', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    const target = category !== 'all' ? `/shop/${category}` : '/shop';
    setShowSuggestions(false);
    navigate(`${target}${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const handleCategoryChange = (e) => {
    const next = e.target.value;
    setCategory(next);
    if (next !== 'all' && !query.trim()) {
      navigate(`/shop/${next}`);
    }
  };

  const handleSectionLink = (sectionId) => {
    if (location.pathname !== '/') {
      navigate(`/?scroll=${sectionId}`);
      return;
    }
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-light-surface-container-lowest border-b border-light-outline-variant">
      {/* Desktop Top Row */}
      <div className="hidden md:flex max-w-7xl mx-auto px-8 py-4 items-center justify-between gap-6">
        <Link to="/" className="flex flex-col shrink-0">
          <span className="font-display text-headline-md text-light-on-surface leading-none">
            Elara <em className="italic text-light-secondary">by Pragati</em>
          </span>
          <span className="font-label text-label-sm uppercase text-light-on-surface-variant mt-1">
            ELARABYPRAGATI.IN
          </span>
        </Link>

        {/* Pill Search Bar */}
        <div ref={searchRef} className="relative flex-1 max-w-2xl">
          <form
            onSubmit={handleSearchSubmit}
            data-component-id="input-field-icon"
            data-component-type="input-field"
            data-component-variant="with-icon"
            className="flex items-center bg-light-surface-container-lowest border border-light-outline-variant rounded-full overflow-hidden focus-within:border-light-primary transition-colors duration-state-change"
          >
            <label className="flex items-center border-r border-light-outline-variant px-4 py-2 shrink-0">
              <select
                id="category-filter"
                aria-label="Category"
                value={category}
                onChange={handleCategoryChange}
                className="bg-transparent border-0 p-0 pr-6 font-body text-body-sm text-light-on-surface focus:ring-0 cursor-pointer"
              >
                <option value="all">Category</option>
                <option value="necklace">Necklace</option>
                <option value="earrings">Earrings</option>
                <option value="hair">Hair</option>
                <option value="bracelets">Bracelets</option>
              </select>
            </label>
            <input
              id="search-input"
              type="search"
              value={query}
              onFocus={() => setShowSuggestions(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder="Search necklaces, earrings, bracelets..."
              className="flex-1 bg-transparent border-0 px-4 py-2 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0"
            />
            <button
              type="submit"
              aria-label="Search jewellery"
              className="bg-light-primary text-light-on-primary px-5 py-2.5 flex items-center justify-center hover:bg-light-on-surface-variant transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                search
              </span>
            </button>
          </form>

          {showSuggestions && query.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-2 bg-light-surface-container-lowest border border-light-outline-variant rounded-none z-50">
              {suggestions.length > 0 ? (
                <>
                  <ul className="divide-y divide-light-outline-variant">
                    {suggestions.map((item) => (
                      <li key={item.id}>
                        <Link
                          to={`/product/${item.slug}`}
                          onClick={() => setShowSuggestions(false)}
                          className="flex items-center gap-3 px-4 py-3 hover:bg-light-surface-container-low transition-colors duration-state-change"
                        >
                          <img
                            src={item.image}
                            alt={item.name}
                            className="w-11 h-11 object-cover bg-light-surface-container shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-title text-title-md text-light-on-surface truncate leading-tight">
                              {item.name}
                            </p>
                            <p className="font-label text-label-sm uppercase text-light-secondary">
                              {item.categoryLabel}
                            </p>
                          </div>
                          <span className="font-body font-bold text-body-md text-light-on-surface tabular-nums shrink-0">
                            {formatINR(item.price)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={handleSearchSubmit}
                    className="w-full py-2.5 border-t border-light-outline-variant bg-light-surface-container-low font-label text-label-sm uppercase text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change"
                  >
                    VIEW ALL RESULTS FOR “{query.trim()}”
                  </button>
                </>
              ) : (
                <div className="px-4 py-5 text-center">
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    No pieces found matching “{query.trim()}”.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Wishlist, Bag & Account Actions */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <Link
              to="/account"
              title={`Account — ${user.name}`}
              className="inline-flex items-center gap-1.5 h-10 px-3 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm uppercase text-light-on-surface hover:border-light-primary transition-colors"
            >
              <span className="material-symbols-outlined text-body-lg">person</span>
              {user.name.split(' ')[0]}
            </Link>
          ) : (
            <Link
              to="/login"
              aria-label="Login"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-body-lg">person</span>
            </Link>
          )}
          <button
            data-component-id="button-icon"
            data-component-type="button"
            data-component-variant="icon"
            type="button"
            aria-label={`Wishlist (${wishlistCount} items)`}
            onClick={() => setIsWishlistOpen(true)}
            className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-body-lg">favorite</span>
            <span
              id="wishlist-count"
              className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm flex items-center justify-center tabular-nums"
            >
              {wishlistCount}
            </span>
          </button>

          <button
            data-component-id="button-icon"
            data-component-type="button"
            data-component-variant="icon"
            type="button"
            aria-label={`Shopping Bag (${bagCount} items)`}
            onClick={() => setIsBagOpen(true)}
            className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-body-lg">shopping_bag</span>
            <span
              id="bag-count"
              className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-light-secondary text-light-on-secondary font-label text-label-sm flex items-center justify-center tabular-nums"
            >
              {bagCount}
            </span>
          </button>
        </div>
      </div>

      {/* Desktop Primary Nav */}
      <nav
        aria-label="Primary"
        className="hidden md:flex max-w-7xl mx-auto px-8 pb-3 pt-1 flex-wrap items-center justify-center gap-8"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeNav === item.id;
          const classes = `font-label text-label-md uppercase pb-1 transition-colors duration-state-change ${
            isActive
              ? 'text-light-on-surface border-b border-accent'
              : 'text-light-on-surface-variant hover:text-light-on-surface'
          }`;
          if (item.section) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSectionLink(item.section)}
                className={classes}
              >
                {item.label}
              </button>
            );
          }
          return (
            <Link key={item.id} to={item.to} className={classes}>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Mobile Header */}
      <div className="md:hidden">
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <Link to="/" className="flex flex-col shrink-0">
            <span className="font-display text-title-lg text-light-on-surface leading-none">
              Elara <em className="italic text-light-secondary">by Pragati</em>
            </span>
            <span className="font-label text-label-sm uppercase text-light-on-surface-variant mt-0.5">
              ELARABYPRAGATI.IN
            </span>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <Link
                to="/account"
                aria-label="Account"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"
              >
                <span className="material-symbols-outlined text-body-md">person</span>
              </Link>
            ) : (
              <Link
                to="/login"
                aria-label="Login"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"
              >
                <span className="material-symbols-outlined text-body-md">person</span>
              </Link>
            )}
            <button
              type="button"
              aria-label={`Wishlist (${wishlistCount} items)`}
              onClick={() => setIsWishlistOpen(true)}
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"
            >
              <span className="material-symbols-outlined text-body-md">favorite</span>
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-light-secondary text-light-on-secondary font-label text-[10px] leading-none flex items-center justify-center tabular-nums">
                {wishlistCount}
              </span>
            </button>
            <button
              type="button"
              aria-label={`Shopping Bag (${bagCount} items)`}
              onClick={() => setIsBagOpen(true)}
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface"
            >
              <span className="material-symbols-outlined text-body-md">shopping_bag</span>
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-light-secondary text-light-on-secondary font-label text-[10px] leading-none flex items-center justify-center tabular-nums">
                {bagCount}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Search Pill */}
        <div className="px-4 pb-2.5">
          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center bg-light-surface-container-lowest border border-light-outline-variant rounded-full overflow-hidden"
          >
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search necklaces, earrings..."
              className="flex-1 bg-transparent border-0 px-4 py-2 font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:ring-0"
            />
            <button
              type="submit"
              aria-label="Search"
              className="bg-light-primary text-light-on-primary px-4 py-2 flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                search
              </span>
            </button>
          </form>
        </div>

        {/* Mobile Scrollable Nav Row */}
        <nav
          aria-label="Mobile Primary"
          className="px-4 pb-2.5 flex items-center gap-5 overflow-x-auto whitespace-nowrap no-scrollbar"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeNav === item.id;
            const classes = `font-label text-label-sm uppercase pb-1 shrink-0 ${
              isActive
                ? 'text-light-on-surface border-b border-accent'
                : 'text-light-on-surface-variant'
            }`;
            if (item.section) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSectionLink(item.section)}
                  className={classes}
                >
                  {item.label}
                </button>
              );
            }
            return (
              <Link key={item.id} to={item.to} className={classes}>
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
