# ELARA by Pragati — Hostinger Premium Deployment Guide

> **Status:** Preparation only — do **not** deploy to production, change DNS, or activate Live Mode until approved.

## Target Architecture

| Component | Target | Repo Location |
| --- | --- | --- |
| Frontend (React 18 + Vite) | `https://yourdomain.com` | Repository root (`.` → builds to `dist/`) |
| Backend API (Express) | `https://api.yourdomain.com` | `server/` |
| Database (MySQL / MariaDB) | Hostinger MySQL/MariaDB | `server/schema.sql` & `server/migrate.js` |
| Payment Gateway | Razorpay (**TEST MODE**) | `server/services/razorpay.js` |

## Exact Repository Paths & Commands

| Item | Value |
| --- | --- |
| Node.js version | `>= 20.0.0` (select Node 20 LTS or 22 LTS in Hostinger) |
| Frontend root directory | `.` (repository root) |
| Frontend install command | `npm install` |
| Frontend build command | `npm run build` |
| Frontend output directory | `dist` (includes `public/.htaccess`) |
| Backend root directory | `server` |
| Backend install command | `npm install --omit=dev` |
| Backend migration command | `npm run migrate` |
| Backend one-time seed command | `npm run seed` |
| Backend start command | `npm start` (or `npm run migrate && npm start`) |
| Health check endpoint | `GET /api/health` |

## Hostinger Premium Hosting Constraints Accounted For

- **No Docker:** Pure Node.js + static files only.
- **No Redis:** Uses `mysql2` pool + in-memory `express-rate-limit` (appropriate for single-process hosting).
- **No inbound WebSockets:** Standard REST HTTPS only.
- **No persistent workers:** Confirmation emails/WhatsApp run asynchronously via fire-and-forget promises after payment verification (note: if high reliability is ever needed later, move notifications to an external webhook/queue service such as QStash or Resend).
- **Shared CPU/memory & request timeouts:** Connection pool defaults to `5` connections (`DB_CONNECTION_LIMIT=5`); outbound HTTP calls time out cleanly (`10s–15s`).
- **Uploads persistence:** Hostinger filesystem persists within the hosting plan, though **Cloudinary** (`CLOUDINARY_URL`) is still recommended so product uploads survive re-deploys cleanly.

---

## Step-by-Step Deployment (Manual Actions in Hostinger hPanel)

### 1. Database Setup
1. Open **hPanel → Databases → Management**.
2. Create a new MySQL/MariaDB database and user; save the database name, username, password, and host (usually `127.0.0.1` for local app connections).
3. Keep the credentials strictly in Hostinger environment variables (never in Git).

### 2. Backend API Setup (`api.yourdomain.com`)
1. In **hPanel → Websites / Hosting**, create the subdomain `api.yourdomain.com` with **Node.js Web App** support *(confirm your exact Hostinger Premium plan enables Node.js app hosting; if your plan tier only supports PHP static hosting, host `server/` on Render/Railway/VPS while keeping frontend + MySQL on Hostinger)*.
2. Set:
   - **Node version:** `20.x` or `22.x`
   - **Application root:** `server`
   - **Startup file / command:** `server.js` / `npm start`
   - **Install command:** `npm install --omit=dev`
3. Add **all required backend environment variables** from [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md) in the Hostinger Node.js Environment Variables panel (keep Razorpay in **Test Mode**).
   - Do **not** hardcode `PORT` if Hostinger injects it; `server/server.js` reads `process.env.PORT || 4000` and binds to `0.0.0.0`.
4. Run migration once (and seed once on an empty database):
   ```bash
   cd server
   npm run migrate
   npm run seed   # first deploy only
   ```
5. Start/restart the Node.js app.

### 3. Frontend Setup (`yourdomain.com`)
1. Build locally (or in CI) with the production API base URL:
   ```bash
   VITE_API_BASE_URL=https://api.yourdomain.com npm run build
   ```
   *(On Windows PowerShell: `$env:VITE_API_BASE_URL="https://api.yourdomain.com"; npm run build`)*
2. Upload the contents of `dist/` (including `.htaccess`) to `public_html/` for `yourdomain.com` via File Manager, SFTP, or Git deploy.
3. Confirm **no** `.env`, `server/`, or secret values are inside `public_html/`.
4. Nested SPA routes use `HashRouter` (`/#/shop`, `/#/product/...`, `/#/admin/dashboard`), and `public/.htaccess` also handles HTTPS redirects, gzip compression, caching, and security headers.

### 4. Domain, DNS & HTTPS Setup
1. Point `yourdomain.com` (A record) and `www` (CNAME) to your Hostinger hosting IP.
2. Point `api.yourdomain.com` (A/CNAME record) to your Hostinger Node.js app IP/target.
3. Enable **Free SSL (Let's Encrypt)** in **hPanel → Security → SSL** for **both** `yourdomain.com` and `api.yourdomain.com`.
4. Verify HTTPS redirects cleanly and zero mixed-content warnings appear in browser DevTools.

### 5. CORS & Health Check Verification
1. Ensure backend `CORS_ORIGIN=https://yourdomain.com` (add `,https://www.yourdomain.com` if both serve traffic — exact origin, no trailing slash).
2. Verify backend health:
   ```bash
   curl https://api.yourdomain.com/api/health
   ```
   Expected response shape (no secrets returned):
   ```json
   {
     "ok": true,
     "db": "up",
     "env": "production",
     "payments": {
       "razorpayConfigured": true,
       "mode": "test",
       "webhookConfigured": true
     },
     "time": "..."
   }
   ```
3. Confirm `https://api.yourdomain.com/api/health` sends `X-Content-Type-Options: nosniff`, no `X-Powered-By`, and returns `Access-Control-Allow-Origin: https://yourdomain.com` only for allowed origins.

### 6. Rollback Procedure
1. **Frontend rollback:** Re-upload the previous release `dist/` zip archive to `public_html/`.
2. **Backend rollback:** Revert to the previous tagged Git commit (e.g., `test-v1`), run `npm install --omit=dev`, and restart the Node.js application in hPanel.
3. **Database rollback:** Restore the pre-deploy SQL dump taken via `mysqldump` (see [DATABASE_DEPLOYMENT.md](./DATABASE_DEPLOYMENT.md)).
4. **Payments emergency kill-switch:** Removing `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` and restarting puts the API safely into non-payment mode (`503` on order creation/verification) while storefront browsing stays online.
