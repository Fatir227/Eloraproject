import { PRODUCT_IMAGES } from '../data/categories';

export const API_BASE = import.meta.env?.VITE_API_BASE_URL || '';

const USER_TOKEN_KEY = 'elara_user_token';
const USER_KEY = 'elara_user';

function notifySessionChange() {
  try {
    window.dispatchEvent(new Event('elara:session'));
  } catch {
    // ignore
  }
}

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
  notifySessionChange();
}

export function clearUserSession() {
  try {
    localStorage.removeItem(USER_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // ignore
  }
  notifySessionChange();
}

export function resolveMediaUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
  // Catalogue rows use bundled image keys such as "image_1".
  if (PRODUCT_IMAGES[url]) return PRODUCT_IMAGES[url];
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

export async function storefrontFetch(path, options = {}) {
  const token = getUserToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : null;
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/**
 * Normalizes a backend product row (with variants) into the storefront product shape.
 * The storefront keeps its existing string IDs: `id` is the product slug,
 * and `dbId` is the numeric MySQL id used by the API.
 */
export function normalizeApiProduct(row) {
  const img = resolveMediaUrl(row.image || row.image_url);
  const price = Number(row.price) || 0;
  const category = String(row.category || 'earrings').toLowerCase();
  const slug =
    row.slug ||
    String(row.name || `product-${row.id}`)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/[\s_-]+/g, '-');

  const variants =
    Array.isArray(row.variants) && row.variants.length > 0
      ? row.variants.map((v) => ({
          id: v.variant_key || String(v.id),
          dbId: v.id ?? null,
          name: v.name,
          color: v.color || '#D2A360',
          priceDelta: Number(v.price_delta) || 0,
          stock: Number(v.stock) || 0,
          sku: v.sku || null,
        }))
      : [
          {
            id: 'standard',
            dbId: null,
            name: 'Standard',
            color: '#D2A360',
            priceDelta: 0,
            stock: Number(row.stock) || 0,
            sku: row.sku || null,
          },
        ];

  const stock = variants.reduce((sum, v) => sum + (v.stock || 0), 0);
  const gallery = (Array.isArray(row.gallery) ? row.gallery : []).map(resolveMediaUrl).filter(Boolean);

  return {
    id: slug,
    dbId: row.id,
    slug,
    sku: row.sku || `ELR-${row.id}`,
    name: row.title || row.name,
    shortName: row.name,
    category,
    categoryLabel: category === 'hair' ? 'HAIR TIARA' : category.toUpperCase(),
    badge: row.badge || (stock <= 0 ? 'OUT OF STOCK' : 'NEW'),
    price,
    mrp: Number(row.mrp) || price,
    rating: Number(row.rating) || 5,
    reviewCount: Number(row.review_count) || 0,
    stock,
    inStock: stock > 0,
    isNewArrival: true,
    isBestSeller: false,
    featuredCta: false,
    seasonalEdits: Array.isArray(row.seasonal_edits) ? row.seasonal_edits : [],
    image: img,
    gallery: gallery.length > 0 ? gallery : img ? [img] : [],
    alt: row.title || row.name,
    description: row.description || '',
    variants,
    specs: row.specs && typeof row.specs === 'object' ? row.specs : {},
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
