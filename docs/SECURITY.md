# ELARA by Pragati — Security Architecture & Controls

## 1. Backend HTTP & API Security

- **Security headers (`helmet`):** Mounted in `server/server.js` with `x-powered-by` disabled and `crossOriginResourcePolicy: 'cross-origin'` so uploaded images load safely across `yourdomain.com` and `api.yourdomain.com`. `contentSecurityPolicy` is disabled on the JSON API and enforced on the frontend via `public/.htaccess`.
- **Strict CORS allowlist:**
  - When `NODE_ENV=production`, **only** origins explicitly listed in `CORS_ORIGIN` are allowed. Localhost origins and wildcard `*.vercel.app` origins are automatically blocked.
  - Outside production, local dev (`http://localhost:5173`, `http://127.0.0.1:5173`) and Vercel preview URLs remain enabled for staging.
- **Request limits:** JSON body limited to `1mb` (`413` returned cleanly on overflow); multipart image uploads limited to `5MB` and MIME-restricted to JPEG, PNG, and WEBP, with filenames derived from MIME type + 16 random hex characters (never client-supplied names).
- **Rate limiting (`express-rate-limit`):**
  - Login, register, forgot-password, reset-password: `20` requests / 15 min per IP.
  - Order creation, payment verification, order cancellation: `25` requests / 15 min per IP.
  - Coupon validation, review submission, public order receipt lookup: `60` requests / 15 min per IP.
- **Static serving isolation:** `/uploads` sends `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, and `maxAge: '7d'`.
- **Upload validation:** `server/services/storage.js` verifies real magic bytes (JPEG, PNG, WebP) against declared MIME type, rejects path traversal/null bytes, enforces a `5 MB` cap and extension allowlist, and writes random server-generated filenames.
- **Guest receipt token access control:** `GET /api/orders/code/:orderCode` no longer exposes customer PII from an order code alone. Guests must present a 256-bit random `X-Receipt-Token` header (stored only as a SHA-256 hash with `90-day` expiry and admin revocation) and receive **only** minimal non-PII tracking info (`mapPublicOrderSummary`). Full details require an owning authenticated customer JWT or admin JWT.
- **Safe error handling:** Unexpected `500` errors return a generic message in production (`An unexpected server error occurred.`) without stack traces or internal database messages.

## 2. Authentication, Authorization & CSRF

- **Password hashing:** `bcryptjs` with cost factor `10` for both customer (`users`) and admin (`admin`) accounts. No default admin password exists in code — seeded exclusively from `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
- **Token design:** Signed JWT Bearer tokens (`Authorization: Bearer <token>`) with explicit `role` separation (`'user'` vs `'admin'`):
  - Customer tokens expire in `30d`.
  - Admin tokens expire in `7d`.
  - Production startup enforces `JWT_SECRET.length >= 32`.
  - Customer tokens are rejected (`401`) on all `/api/admin/*` endpoints.
- **CSRF note:** Because the API uses explicit `Authorization: Bearer` headers (not automatically sent cookies), classic cookie-based CSRF does not apply. If you ever switch to cookie authentication in the future, configure `HttpOnly`, `Secure`, `SameSite=Lax/Strict`, and CSRF tokens.
- **Password reset:** Stores only SHA-256 hash of single-use 32-byte random reset tokens (`expires_at = +30 minutes`); forgot-password returns a generic message to avoid revealing whether an email matches the admin account.

## 3. Injection & XSS Protections

- **SQL injection:** All queries use `mysql2` parameterized placeholders (`?`) with `multipleStatements: false` in the pool config.
- **Email HTML injection / XSS:** `server/services/notifications.js` HTML-escapes all dynamic values (`customer_name`, `order_code`, `address`, `item.name`, `variant_name`, `resetUrl`) before embedding into HTML templates.
- **Frontend XSS:** React escapes all rendered JSX text by default; zero `dangerouslySetInnerHTML`, `innerHTML`, or `eval` usage exists in `src/`.
- **Mass assignment:** Request handlers explicitly pick and validate allowed fields (`clean()`, numeric/enum checks) before writing to MySQL.

## 4. Payment Security (Razorpay — Test Mode)

- Server calculates prices, discounts, shipping, and totals exclusively from MySQL — client-submitted prices/totals are ignored.
- Currency is strictly enforced as `INR` on both verification and webhooks (missing or mismatched currency is rejected).
- Payment signatures (`order_id|payment_id`) and webhook signatures (`rawBody`) are verified using HMAC-SHA256 and `crypto.timingSafeEqual`.
- `payments.razorpay_payment_id` has a `UNIQUE` index; `markOrderPaid` uses `FOR UPDATE` row locks inside a single transaction to prevent double stock deduction and flag duplicate payments (`409`).
- Outbound Razorpay, Cloudinary, and WhatsApp HTTP calls enforce `AbortSignal.timeout()` (`10s–15s`).

## 5. Secrets Management & Logging

- `.env` and `server/.env` are excluded via `.gitignore`.
- No secrets are placed in `VITE_*` variables or committed to Git.
- `server/services/logger.js` emits structured single-line JSON logs and automatically redacts `password`, `token`, `authorization`, `secret`, `razorpay_signature`, `email`, `phone`, `address`, `jwt_secret`, and `database_url`.
- `GET /api/health` exposes only non-secret booleans and mode (`"test"` / `"live"` / `null`).

## 6. Dependency Audit Status

- Root frontend (`npm audit --omit=dev`): **`0` vulnerabilities**.
- **Backend (`server/`, `npm audit --omit=dev`):** **`0` vulnerabilities** (upgraded `nodemailer` to `11.4.1`, added `helmet`).
- **Automated security tests:** `npm run test:unit` (`21/21` upload & outbox tests) + `npm test` (`111/111` integration checks including receipt privacy, expiry, revocation, cross-customer denial, and Razorpay verification).

## 7. Remaining Security Considerations

- **JWT in `localStorage`:** Vulnerable to theft if an XSS bug were ever introduced. Mitigate by keeping dependencies patched and applying a strict CSP header on the frontend host.
- **No MFA / 2FA on admin login:** Mitigated partially by strong unique password, rate limiting, and non-default credentials. Recommended future enhancement if admin count grows.
- **Single-instance in-memory rate limiting:** `express-rate-limit` uses default memory storage (appropriate for Hostinger single-process hosting without Redis).
- **Rotate Test Mode secret key:** Because the Razorpay Test Mode secret was previously pasted in chat, regenerate it in the Razorpay Dashboard after testing.
