export const API_BASE = import.meta.env?.VITE_API_BASE_URL || '';

const USER_TOKEN_KEY = 'elara_user_token';
const USER_KEY = 'elara_user';

export function getUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getUserToken() {
  try {
    return localStorage.getItem(USER_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function saveUserSession(token, user) {
  try {
    if (token) localStorage.setItem(USER_TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // ignore
  }
}

export function clearUserSession() {
  try {
    localStorage.removeItem(USER_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
}

export function resolveMediaUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
  return `${API_BASE}${url}`;
}

export async function storefrontFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : null;
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data;
}

/**
 * Normalizes a backend DB product row into the existing storefront product shape
 * so existing UI components work without rewriting.
 */
export function normalizeApiProduct(row) {
  const img = resolveMediaUrl(row.image || row.image_url);
  const price = Number(row.price) || 0;
  const stock = Number(row.stock) || 0;
  const category = String(row.category || 'earrings').toLowerCase();
  const slug = String(row.name || `product-${row.id}`)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-');

  return {
    id: row.id,
    slug: `${slug}-${row.id}`,
    sku: `ELR-${row.id}`,
    name: row.title || row.name,
    shortName: row.name,
    category,
    categoryLabel: category.toUpperCase(),
    badge: stock <= 0 ? 'OUT OF STOCK' : 'NEW',
    price,
    mrp: price,
    rating: 5,
    reviewCount: 0,
    stock,
    inStock: stock > 0,
    isNewArrival: true,
    isBestSeller: false,
    featuredCta: false,
    seasonalEdits: ['everyday'],
    image: img,
    gallery: img ? [img] : [],
    alt: row.title || row.name,
    description: row.description || '',
    variants: [
      { id: 'default', name: 'Standard', color: '#D2A360', priceDelta: 0, stock },
    ],
    specs: {},
  };
}

let razorpayPromise = null;

export function loadRazorpayScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (!razorpayPromise) {
    razorpayPromise = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => {
        razorpayPromise = null;
        resolve(false);
      };
      document.body.appendChild(script);
    });
  }
  return razorpayPromise;
}
