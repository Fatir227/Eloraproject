/**
 * Lightweight localStorage fallback for the 7 admin modules ONLY,
 * used when the Express + MySQL backend isn't running during preview.
 */
import { PRODUCTS } from '../data/products';
import { COUPONS } from '../data/coupons';
import { INITIAL_REVIEWS } from '../data/reviews';
import { CATEGORIES, PRODUCT_IMAGES } from '../data/categories';

const STORE_KEY = 'elara_admin_demo_db_v1';
const DEMO_EMAIL = 'admin@elarabypragati.in';
const DEMO_DEFAULT_PASS = 'admin123';
const LOW_STOCK_THRESHOLD = 5;
const ALLOWED_CATEGORIES = ['necklace', 'earrings', 'hair', 'bracelets'];

export const DEMO_CREDENTIALS = {
  email: DEMO_EMAIL,
  password: DEMO_DEFAULT_PASS,
};

function todayIso(daysOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString();
}

function buildSeed() {
  const products = PRODUCTS.map((p, idx) => ({
    id: idx + 1,
    name: p.shortName || p.name,
    title: p.name,
    price: p.price,
    category: p.category,
    description: p.description,
    image_url: p.image,
    stock: p.stock,
  }));

  const currentMonth = new Date().toISOString().slice(0, 7);
  const sampleOrders = [
    { id: 1, status: 'new', total_amount: 1498, category: 'earrings', created_at: todayIso(0) },
    { id: 2, status: 'new', total_amount: 749, category: 'necklace', created_at: todayIso(0) },
    { id: 3, status: 'shipped', total_amount: 1598, category: 'bracelets', created_at: todayIso(-1) },
    { id: 4, status: 'shipped', total_amount: 899, category: 'earrings', created_at: todayIso(-2) },
    { id: 5, status: 'shipped', total_amount: 499, category: 'hair', created_at: todayIso(-3) },
    { id: 6, status: 'shipped', total_amount: 1348, category: 'necklace', created_at: todayIso(-4) },
    { id: 7, status: 'new', total_amount: 849, category: 'earrings', created_at: todayIso(-5) },
  ];

  const coupons = COUPONS.map((c, idx) => ({
    id: idx + 1,
    code: c.code,
    discount_type: c.type === 'flat' ? 'flat' : 'percent',
    value: c.value,
    expiry_date: '2027-06-30',
    is_active: 1,
  }));

  const reviews = INITIAL_REVIEWS.map((r, idx) => ({
    id: idx + 1,
    name: r.name,
    rating: r.rating,
    text: r.text,
    status: idx === 2 ? 'pending' : 'approved',
  }));

  const content = {
    hero: {
      title: 'Elara by Pragati',
      subtitle: 'Everyday waterproof demi-fine jewellery.',
      image_url: PRODUCT_IMAGES.image_1,
    },
    banners: [
      { id: 1, image_url: PRODUCT_IMAGES.image_2, link_url: '/shop' },
    ],
    categoryCovers: CATEGORIES.map((c) => ({ category: c.id, image_url: c.image })),
    general: [
      { slot: 'about', image_url: PRODUCT_IMAGES.image_5 },
      { slot: 'footer', image_url: PRODUCT_IMAGES.image_7 },
    ],
  };

  return {
    admin: { id: 1, email: DEMO_EMAIL, password: DEMO_DEFAULT_PASS },
    currentMonth,
    products,
    orders: sampleOrders,
    coupons,
    reviews,
    content,
  };
}

function readDb() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  const seed = buildSeed();
  writeDb(seed);
  return seed;
}

function writeDb(db) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(db));
  } catch {
    // ignore
  }
}

function fileToDataUrl(file) {
  return new Promise((resolve) => {
    if (!file) return resolve(null);
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function nextId(list) {
  return list.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
}

export async function handleDemoRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body;
  const db = readDb();

  // Strip query string
  const [pathname, qs] = path.split('?');
  const params = new URLSearchParams(qs || '');

  // 1. Auth
  if (pathname === '/api/admin/login' && method === 'POST') {
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');
    if (email === db.admin.email.toLowerCase() && password === db.admin.password) {
      return { token: 'demo-local-token', admin: { id: db.admin.id, email: db.admin.email, demo: true } };
    }
    throw new Error('Invalid demo credentials. Use admin@elarabypragati.in / admin123.');
  }

  if (pathname === '/api/admin/me' && method === 'GET') {
    return { admin: { id: db.admin.id, email: db.admin.email, demo: true } };
  }

  if (pathname === '/api/admin/change-password' && method === 'POST') {
    if (body?.oldPassword !== db.admin.password) {
      throw new Error('Old password is incorrect.');
    }
    if (!body?.newPassword || body.newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }
    db.admin.password = body.newPassword;
    writeDb(db);
    return { ok: true };
  }

  // 2. Dashboard
  if (pathname === '/api/admin/dashboard' && method === 'GET') {
    const month = params.get('month') || new Date().toISOString().slice(0, 7);
    const todayStr = new Date().toISOString().slice(0, 10);
    const monthOrders = db.orders.filter((o) => String(o.created_at).slice(0, 7) === month);
    const dailyOrders = db.orders.filter((o) => String(o.created_at).slice(0, 10) === todayStr);

    const byDate = {};
    const byCat = {};
    monthOrders.forEach((o) => {
      const day = String(o.created_at).slice(0, 10);
      byDate[day] = byDate[day] || { date: day, orders: 0, sales: 0 };
      byDate[day].orders += 1;
      byDate[day].sales += Number(o.total_amount) || 0;

      byCat[o.category] = (byCat[o.category] || 0) + (Number(o.total_amount) || 0);
    });

    return {
      month,
      ordersCount: {
        total: db.orders.length,
        new: db.orders.filter((o) => o.status === 'new').length,
        shipped: db.orders.filter((o) => o.status === 'shipped').length,
      },
      daily: {
        orders: dailyOrders.length,
        sales: dailyOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0),
      },
      monthly: {
        orders: monthOrders.length,
        sales: monthOrders.reduce((s, o) => s + (Number(o.total_amount) || 0), 0),
      },
      dailySeries: Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date)),
      salesByCategory: Object.entries(byCat)
        .map(([category, sales]) => ({ category, sales }))
        .sort((a, b) => b.sales - a.sales),
    };
  }

  // 3. Products
  if (pathname === '/api/admin/products' && method === 'GET') {
    return { products: db.products, categories: ALLOWED_CATEGORIES };
  }

  if (pathname === '/api/admin/products' && method === 'POST') {
    const imgFile = body instanceof FormData ? body.get('image') : null;
    const imgUrl = imgFile instanceof File && imgFile.size > 0 ? await fileToDataUrl(imgFile) : PRODUCT_IMAGES.image_1;
    const product = {
      id: nextId(db.products),
      name: String(body.get('name') || '').trim(),
      title: String(body.get('title') || '').trim(),
      price: Number(body.get('price')) || 0,
      category: String(body.get('category') || 'earrings').trim().toLowerCase(),
      description: String(body.get('description') || '').trim(),
      image_url: imgUrl,
      stock: 0,
    };
    db.products.unshift(product);
    writeDb(db);
    return { product };
  }

  const prodMatch = pathname.match(/^\/api\/admin\/products\/(\d+)$/);
  if (prodMatch) {
    const id = Number(prodMatch[1]);
    if (method === 'PUT') {
      const idx = db.products.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Product not found.');
      const imgFile = body instanceof FormData ? body.get('image') : null;
      const imgUrl = imgFile instanceof File && imgFile.size > 0 ? await fileToDataUrl(imgFile) : db.products[idx].image_url;
      db.products[idx] = {
        ...db.products[idx],
        name: String(body.get('name') || db.products[idx].name).trim(),
        title: String(body.get('title') || db.products[idx].title).trim(),
        price: Number(body.get('price') ?? db.products[idx].price),
        category: String(body.get('category') || db.products[idx].category).trim().toLowerCase(),
        description: String(body.get('description') ?? db.products[idx].description).trim(),
        image_url: imgUrl,
      };
      writeDb(db);
      return { product: db.products[idx] };
    }
    if (method === 'DELETE') {
      db.products = db.products.filter((p) => p.id !== id);
      writeDb(db);
      return { ok: true };
    }
  }

  // 4. Inventory
  if (pathname === '/api/admin/inventory' && method === 'GET') {
    const items = db.products
      .map((p) => ({ ...p, lowStock: Number(p.stock) < LOW_STOCK_THRESHOLD }))
      .sort((a, b) => a.stock - b.stock);
    return { threshold: LOW_STOCK_THRESHOLD, items };
  }

  const invMatch = pathname.match(/^\/api\/admin\/inventory\/(\d+)$/);
  if (invMatch && method === 'PATCH') {
    const id = Number(invMatch[1]);
    const stock = Number(body?.stock);
    if (!Number.isInteger(stock) || stock < 0) throw new Error('Stock must be a non-negative integer.');
    const target = db.products.find((p) => p.id === id);
    if (!target) throw new Error('Product not found.');
    target.stock = stock;
    writeDb(db);
    return { ok: true, id, stock, lowStock: stock < LOW_STOCK_THRESHOLD };
  }

  // 5. Coupons
  if (pathname === '/api/admin/coupons' && method === 'GET') {
    return { coupons: db.coupons };
  }

  if (pathname === '/api/admin/coupons' && method === 'POST') {
    const code = String(body?.code || '').trim().toUpperCase();
    if (db.coupons.some((c) => c.code === code)) throw new Error('Coupon code already exists.');
    const coupon = {
      id: nextId(db.coupons),
      code,
      discount_type: body.discount_type === 'percent' ? 'percent' : 'flat',
      value: Number(body.value) || 0,
      expiry_date: body.expiry_date || null,
      is_active: body.is_active ? 1 : 0,
    };
    db.coupons.unshift(coupon);
    writeDb(db);
    return { coupon };
  }

  const cpnMatch = pathname.match(/^\/api\/admin\/coupons\/(\d+)$/);
  if (cpnMatch) {
    const id = Number(cpnMatch[1]);
    if (method === 'PUT') {
      const idx = db.coupons.findIndex((c) => c.id === id);
      if (idx === -1) throw new Error('Coupon not found.');
      db.coupons[idx] = {
        ...db.coupons[idx],
        code: String(body.code).trim().toUpperCase(),
        discount_type: body.discount_type === 'percent' ? 'percent' : 'flat',
        value: Number(body.value) || 0,
        expiry_date: body.expiry_date || null,
        is_active: body.is_active ? 1 : 0,
      };
      writeDb(db);
      return { coupon: db.coupons[idx] };
    }
    if (method === 'DELETE') {
      db.coupons = db.coupons.filter((c) => c.id !== id);
      writeDb(db);
      return { ok: true };
    }
  }

  // 6. Reviews
  if (pathname === '/api/admin/reviews' && method === 'GET') {
    return { reviews: db.reviews };
  }

  if (pathname === '/api/admin/reviews' && method === 'POST') {
    const review = {
      id: nextId(db.reviews),
      name: String(body?.name || '').trim(),
      rating: Math.min(5, Math.max(1, Number(body?.rating) || 5)),
      text: String(body?.text || '').trim(),
      status: 'approved',
    };
    db.reviews.unshift(review);
    writeDb(db);
    return { review };
  }

  const revMatch = pathname.match(/^\/api\/admin\/reviews\/(\d+)$/);
  if (revMatch) {
    const id = Number(revMatch[1]);
    if (method === 'PATCH') {
      const r = db.reviews.find((x) => x.id === id);
      if (!r) throw new Error('Review not found.');
      r.status = body.status;
      writeDb(db);
      return { ok: true, id, status: r.status };
    }
    if (method === 'DELETE') {
      db.reviews = db.reviews.filter((x) => x.id !== id);
      writeDb(db);
      return { ok: true };
    }
  }

  // 7. Content
  if (pathname === '/api/admin/content' && method === 'GET') {
    return db.content;
  }

  if (pathname === '/api/admin/content/hero' && method === 'PUT') {
    const file = body instanceof FormData ? body.get('image') : null;
    if (file instanceof File && file.size > 0) {
      db.content.hero.image_url = await fileToDataUrl(file);
    }
    db.content.hero.title = String(body.get('title') ?? db.content.hero.title);
    db.content.hero.subtitle = String(body.get('subtitle') ?? db.content.hero.subtitle);
    writeDb(db);
    return db.content;
  }

  if (pathname === '/api/admin/content/banners' && method === 'POST') {
    const file = body instanceof FormData ? body.get('image') : null;
    const image_url = file instanceof File && file.size > 0 ? await fileToDataUrl(file) : null;
    if (!image_url) throw new Error('Banner image is required.');
    db.content.banners.push({
      id: nextId(db.content.banners),
      image_url,
      link_url: String(body.get('link_url') || '').trim() || null,
    });
    writeDb(db);
    return db.content;
  }

  const banMatch = pathname.match(/^\/api\/admin\/content\/banners\/(\d+)$/);
  if (banMatch) {
    const id = Number(banMatch[1]);
    if (method === 'PUT') {
      const b = db.content.banners.find((x) => x.id === id);
      if (!b) throw new Error('Banner not found.');
      const file = body instanceof FormData ? body.get('image') : null;
      if (file instanceof File && file.size > 0) b.image_url = await fileToDataUrl(file);
      if (body.has('link_url')) b.link_url = String(body.get('link_url') || '').trim() || null;
      writeDb(db);
      return db.content;
    }
    if (method === 'DELETE') {
      db.content.banners = db.content.banners.filter((x) => x.id !== id);
      writeDb(db);
      return db.content;
    }
  }

  const catMatch = pathname.match(/^\/api\/admin\/content\/category-covers\/([^/]+)$/);
  if (catMatch && method === 'PUT') {
    const cat = decodeURIComponent(catMatch[1]);
    const file = body instanceof FormData ? body.get('image') : null;
    if (file instanceof File && file.size > 0) {
      const url = await fileToDataUrl(file);
      const item = db.content.categoryCovers.find((c) => c.category === cat);
      if (item) item.image_url = url;
      writeDb(db);
    }
    return db.content;
  }

  const genMatch = pathname.match(/^\/api\/admin\/content\/general\/([^/]+)$/);
  if (genMatch && method === 'PUT') {
    const slot = decodeURIComponent(genMatch[1]);
    const file = body instanceof FormData ? body.get('image') : null;
    if (file instanceof File && file.size > 0) {
      const url = await fileToDataUrl(file);
      const item = db.content.general.find((g) => g.slot === slot);
      if (item) item.image_url = url;
      writeDb(db);
    }
    return db.content;
  }

  throw new Error(`Unsupported demo endpoint: ${method} ${pathname}`);
}
