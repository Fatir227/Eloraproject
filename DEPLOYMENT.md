# Elara by Pragati — Deployment Guide

This guide deploys the repaired application:

- **Frontend (Vercel):** the React + Vite storefront and admin panel in the repository root.
- **Backend (Render):** the Express API in `server/`.
- **Database:** MySQL (local for development, private managed MySQL for Render).
- **Images:** Cloudinary (durable) with local disk fallback for development.
- **Payments:** Razorpay (test keys for staging, live keys for production).

No credentials are stored in this repository. Every secret is set in the Render/Vercel dashboards.

---

## 1. Local development

### 1.1 Backend

```bash
cd server
cp .env.example .env      # fill in the values described below
npm install
npm run migrate           # safe, repeatable: creates/updates tables, keeps existing data
npm run seed              # creates the admin account, imports the 8-product catalogue and 3 coupons
npm start                 # http://0.0.0.0:4000
```

Required values in `server/.env`:

| Variable | Meaning |
| --- | --- |
| `PORT` | Port to listen on (default `4000`). |
| `JWT_SECRET` | **Required.** Random string, 32+ chars. The server exits when it is missing. |
| `CORS_ORIGIN` | Comma-separated browser origins, e.g. `http://localhost:5173,https://eloraproject.vercel.app`. Any `https://*.vercel.app` origin is also allowed. |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL connection. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used only by `npm run seed`. No default password exists in code. |
| `FRONTEND_URL` | Public storefront URL used in the admin password reset link. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay API keys (server-side only). |
| `RAZORPAY_WEBHOOK_SECRET` | Secret you create in the Razorpay dashboard for the webhook. |
| `CLOUDINARY_URL` (or `CLOUDINARY_CLOUD_NAME` + `CLOUDINARY_API_KEY` + `CLOUDINARY_API_SECRET`) | Durable image storage. Without it, uploads go to `server/uploads/` on local disk. |
| `SMTP_*` | Order confirmation and admin password reset email. Optional; the API reports when email is not set up. |
| `WHATSAPP_*` | Order confirmation WhatsApp message. Optional. |

Check the API:

```bash
curl http://127.0.0.1:4000/api/health
# {"ok":true,"db":"up","time":"..."}
```

### 1.2 Frontend

```bash
npm install
npm run dev               # http://localhost:5173 (proxies /api to http://127.0.0.1:4000)
```

The single login page is `#/login`. Customers and the admin sign in on the same form; an admin account opens `#/admin/dashboard`.

### 1.3 Tests

```bash
npm run build             # frontend production build
cd server && npm test     # 92 backend integration checks against real MySQL + a local Razorpay mock
```

`npm test` starts the API on port 4099, mocks the Razorpay REST API on port 4100, and also checks non-payment mode on port 4101 with missing Razorpay credentials. It cleans up its own test data (products, users, orders, coupons, reviews) and restores stock afterwards. MySQL must be running and seeded. It never touches real Razorpay.

---

## 2. Database migration

`server/migrate.js` runs automatically inside `npm run seed`. You can also run it alone:

```bash
cd server && npm run migrate
```

What it does (all statements are non-destructive, safe to repeat):

- Creates missing tables (`CREATE TABLE IF NOT EXISTS`): `product_variants`, `addresses`, `wishlist`, `payments`, plus the existing tables.
- Adds missing columns to older tables (for example `products.slug`, `orders.user_id`, `order_items.variant_id`, `coupons.min_subtotal`) using `information_schema` checks.
- Fills a slug for products created before slugs existed, then adds the unique index.
- Widens `orders.payment_status` and `orders.status` ENUMs to include `cancelled`, `processing`, `delivered`.
- Never drops tables, columns or rows.

`npm run seed` then imports `server/catalogue.json` (a copy of the storefront catalogue: 8 products with variants, prices, SKUs, images, specs and slugs) with `INSERT IGNORE`, so products or stock edited in the admin panel are not overwritten on a re-run.

On Render the start command can run the migration each deploy:

```
npm run migrate && npm start
```

---

## 3. Deploy the backend on Render

1. Create a new **Web Service** from the GitHub repository.
2. Settings:
   - **Root Directory:** `server`
   - **Environment:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm run migrate && npm start`
   - **Health Check Path:** `/api/health`
3. Add environment variables (Render → Environment):

   ```
   NODE_ENV=production
   JWT_SECRET=<long random string>
   CORS_ORIGIN=https://eloraproject.vercel.app
   FRONTEND_URL=https://eloraproject.vercel.app
   DB_HOST=<private database host>
   DB_PORT=3306
   DB_USER=<database user>
   DB_PASSWORD=<database password>
   DB_NAME=<database name>
   ADMIN_EMAIL=<admin email>
   ADMIN_PASSWORD=<admin password>        # only needed for the first seed
   RAZORPAY_KEY_ID=<test or live key id>
   RAZORPAY_KEY_SECRET=<test or live secret>
   RAZORPAY_WEBHOOK_SECRET=<webhook secret from Razorpay>
   CLOUDINARY_URL=cloudinary://<key>:<secret>@<cloud-name>
   CLOUDINARY_FOLDER=elara
   SMTP_HOST=... (optional)
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=...
   SMTP_PASS=...
   SMTP_FROM="Elara by Pragati <hello@elarabypragati.in>"
   WHATSAPP_PHONE_NUMBER_ID=... (optional)
   WHATSAPP_ACCESS_TOKEN=... (optional)
   ```

   Do not set `PORT`; Render provides it and the server listens on `0.0.0.0`.
4. Use a Render **private MySQL** instance (or any managed MySQL reachable from Render). Copy its host, port, user, password and database name into the variables above.
5. First deploy: run the seed once from the Render shell so the admin account, catalogue and coupons exist:

   ```
   npm run seed
   ```

   Later deploys only need `npm run migrate && npm start`.
6. Open `https://<your-service>.onrender.com/api/health` → `{"ok":true,"db":"up"}`.
7. Change the admin password after the first login (`#/admin/settings`).

### 3.1 Razorpay Setup (Render Environment, Webhook, Testing & Live Mode)

1. **Add Razorpay credentials in Render Environment**
   - Open Render Dashboard → your backend Web Service → **Environment**.
   - Add:
     ```env
     RAZORPAY_KEY_ID=<test or live key id>
     RAZORPAY_KEY_SECRET=<test or live key secret>
     RAZORPAY_WEBHOOK_SECRET=<strong random secret matching Razorpay webhook>
     ```
   - Never add `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, or any `VITE_RAZORPAY_*` secret variable to Vercel or frontend `.env` files.
   - Save changes and wait for Render to redeploy.

2. **Configure the Razorpay Test Mode webhook**
   - Open Razorpay Dashboard (toggle **Test Mode** on) → **Account & Settings** → **Webhooks** → **+ Add New Webhook**.
   - **Webhook URL:** `https://<your-render-service>.onrender.com/api/payments/webhook`
   - **Secret:** enter the exact same value you set in `RAZORPAY_WEBHOOK_SECRET`.
   - **Active Events:** check `payment.captured`, `payment.failed`, and `order.paid`.
   - Click **Create Webhook**.
   - Note: The webhook verifies `X-Razorpay-Signature` strictly against the raw request body, checks exact amount (paise) and currency (`INR`), and handles duplicate deliveries idempotently without deducting stock twice or sending duplicate notifications. If `RAZORPAY_WEBHOOK_SECRET` is missing, the endpoint returns `503`.

3. **Verify the backend payment endpoint**
   - Call:
     ```bash
     curl https://<your-render-service>.onrender.com/api/health
     ```
   - Confirm the JSON response includes:
     ```json
     "payments": {
       "razorpayConfigured": true,
       "mode": "test",
       "webhookConfigured": true
     }
     ```
   - No API keys or secrets are ever exposed in `/api/health`. If `RAZORPAY_KEY_ID` or `RAZORPAY_KEY_SECRET` is missing, the server stays up for non-payment APIs and returns `503` on `/api/orders` and `/api/orders/verify`.

4. **Perform a Test Mode transaction**
   - Open the deployed storefront, add an item to the bag, and go to `#/checkout`.
   - Enter shipping details and click **PLACE ORDER** — Razorpay Checkout opens in Test Mode using the backend-generated `razorpayOrderId` and public `keyId`.
   - Complete payment using Razorpay's official test cards or test UPI ID (`success@razorpay`). Test failure/retry using `failure@razorpay` or a declining test card.
   - Confirm:
     - Redirects to `#/order-confirmation/<ORDER_CODE>`.
     - Order appears as **paid / Confirmed** in `#/admin/orders` and customer history.
     - Variant & product stock decrement **exactly once** in `#/admin/inventory`.
     - Webhook deliveries show `200` in Razorpay Dashboard → **Webhooks → Recent Deliveries**.

5. **Switch to Live Mode later**
   - In Razorpay Dashboard, switch from **Test Mode** to **Live Mode** (after KYC activation).
   - Generate Live Mode API Keys (`rzp_live_...`).
   - Recreate the webhook in **Live Mode** pointing to the same URL (`https://<your-render-service>.onrender.com/api/payments/webhook`) with `payment.captured`, `payment.failed`, and `order.paid`, and a fresh `RAZORPAY_WEBHOOK_SECRET`.
   - Update `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in Render → **Environment** and redeploy.
   - Verify `/api/health` shows `"mode": "live"` and `"webhookConfigured": true`.
   - Rotate any Test Mode secrets if they were ever shared in chat or tickets.

---

## 4. Connect the existing Vercel frontend

1. In Vercel → Project → Settings → Environment Variables add:

   ```
   VITE_API_BASE_URL=https://<your-service>.onrender.com
   ```

   Only this public base URL belongs in Vercel. Never add JWT, Razorpay secret, DB, SMTP or Cloudinary secrets to Vercel.

2. Redeploy the project (a new variable only takes effect on a new build).
3. Make sure `https://eloraproject.vercel.app` (and any custom domain) is in the backend `CORS_ORIGIN`. Vercel preview URLs (`https://<project>-<hash>.vercel.app`) are allowed automatically.
4. Test the flow: home page products come from MySQL, add to bag, check out with a Razorpay test card, confirm the order appears in `#/admin/orders` and stock drops in `#/admin/inventory`.

---

## 5. Local API reference (quick)

Public: `GET /api/health`, `GET /api/categories`, `GET /api/products`, `GET /api/products/:slug`, `GET /api/reviews`, `POST /api/reviews`, `GET /api/coupons`, `POST /api/coupons/validate`, `GET /api/content`, `GET /api/orders/code/:orderCode`.

Customer (JWT): `POST /api/users/register`, `POST /api/users/login`, `GET /api/users/me`, `PUT /api/users/profile`, `GET|POST /api/users/addresses`, `PUT|DELETE /api/users/addresses/:id`, `POST /api/users/addresses/:id/default`, `GET /api/users/orders`, `GET|POST /api/users/wishlist`, `DELETE /api/users/wishlist/:productId`.

Checkout: `POST /api/orders` (price + stock checked on the server), `POST /api/orders/verify` (signature + Razorpay payment amount/currency check), `POST /api/orders/cancel`, `POST /api/payments/webhook`.

Admin (JWT): `POST /api/admin/login`, `GET /api/admin/me`, `POST /api/admin/change-password`, `POST /api/admin/forgot-password`, `POST /api/admin/reset-password`, `GET /api/admin/dashboard`, `GET /api/admin/orders`, `PATCH /api/admin/orders/:id`, products CRUD, inventory (product + variant stock), coupons CRUD, reviews moderation, content endpoints.

Rate limits: 20 requests / 15 min on login, register and password reset; 25 / 15 min on checkout endpoints; 60 / 15 min on coupon validation and review submission.
