# ELARA by Pragati — Production Readiness Audit

**Audit Date:** 2027-01-02  
**Branch:** `fix/backend-workflow-integration`  
**Target Stack:** Hostinger Premium Web Hosting (`yourdomain.com` React/Vite frontend, `api.yourdomain.com` Express backend, Hostinger MySQL/MariaDB, Razorpay **TEST MODE**)

---

## 1. Existing Architecture Summary

- **Frontend (repository root):** React 18, Vite 6, Tailwind CSS 3 (`package.json`, `vite.config.js`, `src/`). Uses `HashRouter` (nested routes work reliably on static hosting without rewrite issues). Admin UI is code-split via `React.lazy(() => import('./admin/AdminApp'))`.
- **Backend (`server/`):** Express 4 ES module service (`server/server.js`), `mysql2/promise` connection pool (`server/db.js`), JWT Bearer authentication (`server/middleware/auth.js`), direct Razorpay REST integration (`server/services/razorpay.js`), transactional order/inventory logic (`server/services/orders.js`), Nodemailer SMTP + WhatsApp Cloud API notifications (`server/services/notifications.js`), Cloudinary/local disk upload helper (`server/services/storage.js`).
- **Database (`server/schema.sql`, `server/migrate.js`, `server/seed.js`):** 13 tables (`categories`, `products`, `product_variants`, `users`, `addresses`, `wishlist`, `orders`, `order_items`, `payments`, `coupons`, `reviews`, `admin`, `password_resets`, `content_blocks` — 14 tables total) with foreign keys and parameterized queries.
- **Deployment Config:** Existing `DEPLOYMENT.md` targets Vercel + Render; needs Hostinger Premium guidance (`yourdomain.com` + `api.yourdomain.com` + MariaDB). No `.github/workflows` CI exists yet.
- **Tests:** `server/tests/integration.test.js` runs **92 integration checks** against real MySQL and a local mock Razorpay HTTP server (including missing-credentials `503` verification).

---

## 2. Audit Findings

### Critical
*None identified.*
- No hardcoded Razorpay/JWT/DB/SMTP credentials found in tracked files or Git history.
- `.env` and `server/.env` are properly excluded via `.gitignore`.
- Parameterized SQL queries are used throughout `server/`.
- Passwords use `bcryptjs` hashing; payment & webhook signatures use HMAC-SHA256 with `crypto.timingSafeEqual`.
- Stock deductions occur inside a MySQL transaction with `SELECT ... FOR UPDATE` and `stock >= quantity` guards.

### High
| ID | Area | Finding | Planned Remediation |
| --- | --- | --- | --- |
| H-1 | Dependencies | `server/package.json` uses `nodemailer@^6.9.16`. `npm audit --omit=dev` reports **1 high severity** advisory set (`GHSA-*`, fix in `nodemailer@11.4.1`). Root frontend audit has **0** vulnerabilities. | Evaluate/upgrade `nodemailer` or document breaking-change risk carefully and verify email template escaping. |
| H-2 | Email XSS / Injection | `server/services/notifications.js` interpolates customer-supplied `order.customer_name`, `order.address`, and product names directly into HTML email templates without escaping. | Add HTML escaping helper (`escapeHtml`) for all dynamic values interpolated into HTML emails. |
| H-3 | HTTP Headers & Error Leakage | `server/server.js` lacks `helmet` security headers, does not disable `x-powered-by`, and returns raw `err.message` on `500` errors while logging full `err` objects. | Install `helmet`, configure strict headers suitable for a JSON API, return generic messages for unexpected `500` errors in production, and implement structured non-sensitive logging. |
| H-4 | CORS Allowlist | `DEFAULT_ORIGINS` always permits `http://localhost:5173`, `http://127.0.0.1:5173`, and **any** `https://*.vercel.app` origin even when `NODE_ENV=production`. | Tighten production CORS to strictly allow `CORS_ORIGIN` (no wildcard `*.vercel.app` or localhost defaults in production). |
| H-5 | PII in Logs | `server/services/notifications.js` logs `order.customer_email` and `order.customer_phone` to stdout when SMTP/WhatsApp are unconfigured. | Remove email/phone values from logs; log only order code and status. |

### Medium
| ID | Area | Finding | Planned Remediation |
| --- | --- | --- | --- |
| M-1 | Database Pool & `DATABASE_URL` | `server/db.js` lacks `DATABASE_URL` parsing, `connectTimeout`, `charset: 'utf8mb4'`, pool error logging, and graceful shutdown (`SIGTERM`/`SIGINT`). | Add `DATABASE_URL` support while preserving `DB_*` env vars, configure timeouts/pool size/charset, and add graceful pool shutdown. |
| M-2 | External API Timeouts | Outbound `fetch()` calls to Razorpay (`createRazorpayOrder`, `fetchRazorpayPayment`), Cloudinary, and WhatsApp have no timeout — slow upstream responses can exhaust Hostinger request limits. | Add `AbortSignal.timeout()` to Razorpay and notification/storage HTTP calls and handle timeouts cleanly (`504`/`502`). |
| M-3 | Webhook Transient DB Error Handling | `POST /api/payments/webhook` returns HTTP `200` on unexpected DB errors (`catch (err)`), which tells Razorpay not to retry a genuinely missed event. | Return `500` on transient server/DB errors so Razorpay retries safely (idempotency prevents duplicates), while keeping `200` on permanent ignored events (unknown order, mismatch, duplicate). |
| M-4 | Payment & Auth Hardening | `generateOrderCode()` uses 2 random bytes (`crypto.randomBytes(2)`); `GET /api/orders/code/:orderCode` has no rate limiter; `JWT_SECRET` production minimum is 16 chars (should be 32+ in production); `POST /api/orders` does not check for `Authorization`/session abuse beyond IP rate limit. | Use `crypto.randomBytes(4)` for order codes, apply `publicFormLimiter` to receipt lookup, enforce `JWT_SECRET.length >= 32` when `NODE_ENV=production`, and add `Cache-Control: no-store` on authenticated/order API routes. |
| M-5 | DB Indexes & 500-Product Scaling | `orders` lacks indexes on `(payment_status, created_at)` and `(status)`; `products` lacks `(active, category_id)`; `reviews` lacks `(approved, product_id)`. `GET /api/products` has no optional server-side pagination/filtering. | Add safe `ensureIndex` entries in `migrate.js` + `schema.sql`, and add backward-compatible optional `?page=&limit=&category=&q=&sort=` support on `GET /api/products` with cache headers. |
| M-6 | Webhook Payload Edge Case & Missing Test Scenarios | `server/tests/integration.test.js` covers 92 checks, but does not yet test network timeout during verification or database failure during payment processing. | Add explicit tests for verification timeout (`502`/`504`) and DB failure rollback during payment verification. |
| M-7 | File Uploads & Caching | `/uploads` serves user uploads without `Cache-Control` or `nosniff`; `multer` trusts `file.mimetype` only. Hostinger local disk is fine for small scale, though Cloudinary is recommended for durability. | Verify file extension against MIME, set safe headers on `/uploads` (`X-Content-Type-Options: nosniff`, `Cache-Control`), and document Hostinger vs Cloudinary trade-offs. |
| M-8 | Duplicate / Failed Order Edge Case | `POST /api/orders/verify` calls `markOrderPaymentFailed` on any signature mismatch, which is safe against downgrading `paid` orders; however, check `payment.status` edge values and add `payment_status` awareness in structured logs. | Enhance logging (order code + reason code only, never secrets/signatures) and verify retry after `failed` and `cancelled` states. |

### Low
| ID | Area | Finding | Planned Remediation |
| --- | --- | --- | --- |
| L-1 | Static Hosting Headers | No `public/.htaccess` for Hostinger Apache/LiteSpeed static frontend deployment (HTTPS enforcement, compression, asset caching). | Add a clean, non-destructive `public/.htaccess` (does not affect Vite dev or `HashRouter`). |
| L-2 | Env Templates | `server/.env.example` does not list `DATABASE_URL` or `DB_CONNECTION_LIMIT`. Root `.env.example` uses `http://localhost:4000` instead of clearly commenting local vs production `VITE_API_BASE_URL`. | Update both `.env.example` files with empty/placeholder values and Hostinger guidance. |
| L-3 | Hardcoded URLs Audit | `src/` contains zero hardcoded `localhost`/`127.0.0.1`/`onrender.com`/`vercel.app` API URLs (`vite.config.js` proxy only runs in dev). | No code change needed; document in `docs/HOSTINGER_DEPLOYMENT.md`. |
| L-4 | `server/.env` Line Endings / Hygiene | `server/server.js` calls `dotenv.config()` cleanly; ES modules import `db.js` which also calls `dotenv.config()`. | Consistent and safe. |

### Informational
- **Authentication architecture:** Uses stateless JWT Bearer tokens (`Authorization: Bearer <token>`) stored in `localStorage` rather than cookies. Because tokens are not sent automatically by browsers on cross-site requests, classic cookie-based CSRF does not apply (document XSS defenses and trade-offs in `docs/SECURITY.md`).
- **Hostinger Premium compatibility:** The app uses **no** Docker, **no** Redis, **no** inbound WebSockets, and **no** persistent worker processes. Email/WhatsApp confirmations fire asynchronously after response without blocking payment verification (note Hostinger execution caveats in `docs/HOSTINGER_DEPLOYMENT.md`).
- **Local database version checked:** `SELECT VERSION()` returned `26.10.0`. Schema uses standard InnoDB, `DECIMAL(10,2)`, `ENUM`, `TIMESTAMP`, foreign keys, and `JSON` (compatible with MySQL 8+ and MariaDB 10.2.7+).
- **Razorpay SDK:** Uses Node's native `fetch` against `api.razorpay.com/v1` — minimal footprint, ideal for Hostinger shared resources.
- **No CI workflow:** `.github/workflows` is absent; optional CI recommendation included in handover docs.
- **Root vs Backend audit:** Root frontend `package.json` has `0` known vulnerabilities.
- **`server/server.js` size:** 1,859+ lines in a single file. Per instructions, existing architecture is preserved without unnecessary splitting/refactoring.

---

## 3. Resolution Update (Final Security Hardening Pass)

The following high/critical items were subsequently resolved and verified on `fix/backend-workflow-integration`:

1. **Public order PII exposure (`GET /api/orders/code/:orderCode`):** Fixed with 256-bit random `X-Receipt-Token` (stored only as SHA-256 hash with `90-day` expiry and admin revocation). Guest lookup returns minimal non-PII `mapPublicOrderSummary`. Full order details require owning customer JWT or admin JWT.
2. **Image upload validation:** `server/services/storage.js` now validates actual magic bytes (JPEG, PNG, WebP) against declared MIME type, rejects path traversal/unsupported extensions, enforces `5 MB` cap, writes random filenames, and serves `/uploads` with `nosniff` + sandbox CSP.
3. **Durable notification delivery:** Added `notification_outbox` MySQL table, `server/services/outbox.js` (idempotent enqueue, bounded exponential retries, interrupted-row recovery, PII redaction), Hostinger cron runner (`npm run notifications:process`), and admin status/trigger endpoints.
4. **Verification:** `npm run test:unit` (`21/21` passing), `npm test` (`111/111` passing), `npm run build` (passing), `npm audit --omit=dev` (`0` vulnerabilities in root and `server/`).
