# ELARA by Pragati — Environment Variables Reference

No actual credentials are stored in this document or in Git. Configure secrets solely inside your hosting control panel (Hostinger hPanel / Render / Vercel).

## 1. Frontend Variables (Root `.env` / Build-Time)

| Variable | Purpose | Required | Configured In | Visibility |
| --- | --- | --- | --- | --- |
| `VITE_API_BASE_URL` | Base URL of the Express backend (e.g. `https://api.yourdomain.com`). Leave empty locally to use Vite's `/api` proxy. | Yes (prod) | Frontend build environment | **Public** |

> Never put `JWT_SECRET`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, DB credentials, SMTP passwords, or Cloudinary secrets in any `VITE_*` variable.

## 2. Backend Variables (`server/.env` / Hostinger Node.js Environment)

| Variable | Purpose | Required | Configured In | Visibility |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | Set to `production` to enforce strict CORS, 32+ char JWT secret, and sanitized `500` errors. | Yes | Backend host | Internal |
| `PORT` | HTTP listen port (Hostinger/Render inject this automatically; default `4000`). | Optional | Backend host | Internal |
| `CORS_ORIGIN` | Comma-separated allowed frontend origins (e.g. `https://yourdomain.com`). Strictly enforced in production. | Yes (prod) | Backend host | Internal |
| `FRONTEND_URL` | Public storefront URL used in admin password reset email links. | Yes (prod) | Backend host | Internal |
| `DATABASE_URL` | Full MySQL/MariaDB connection string (`mysql://user:pass@host:3306/db`). Overrides individual `DB_*` vars if set. | Either this or `DB_*` | Backend host | **Secret** |
| `DB_HOST` | MySQL/MariaDB host (`127.0.0.1` recommended when local on Hostinger). | If no `DATABASE_URL` | Backend host | Internal |
| `DB_PORT` | MySQL/MariaDB port (default `3306`). | Optional | Backend host | Internal |
| `DB_USER` | Database username. | If no `DATABASE_URL` | Backend host | **Secret** |
| `DB_PASSWORD` | Database password. | If no `DATABASE_URL` | Backend host | **Secret** |
| `DB_NAME` | Database name. | If no `DATABASE_URL` | Backend host | Internal |
| `DB_CONNECTION_LIMIT` | Max pooled DB connections (default `5`, max `20`). | Optional | Backend host | Internal |
| `DB_CONNECT_TIMEOUT_MS` | DB connection timeout in ms (default `10000`). | Optional | Backend host | Internal |
| `DB_SSL` | Set `true` only if your managed DB requires TLS. | Optional | Backend host | Internal |
| `JWT_SECRET` | Random signing secret for customer/admin JWTs (32+ chars required in production). | **Yes** | Backend host | **Secret** |
| `ADMIN_EMAIL` | Initial admin email used only by `npm run seed`. | Seed only | Seed shell / host | **Secret** |
| `ADMIN_PASSWORD` | Initial admin password (min 6 chars) used only by `npm run seed`. | Seed only | Seed shell / host | **Secret** |
| `RAZORPAY_KEY_ID` | Razorpay API Key ID (`rzp_test_...` for Test Mode, `rzp_live_...` for Live Mode). | Yes (payments) | Backend host | Public ID (server env) |
| `RAZORPAY_KEY_SECRET` | Razorpay API Key Secret for order creation, payment lookup & signature HMAC. | Yes (payments) | Backend host | **Secret** |
| `RAZORPAY_WEBHOOK_SECRET` | Separate secret configured on Razorpay Webhook for `X-Razorpay-Signature` raw-body verification. | Yes (webhooks) | Backend host | **Secret** |
| `RAZORPAY_TIMEOUT_MS` | Outbound Razorpay API timeout in ms (default `15000`). | Optional | Backend host | Internal |
| `RAZORPAY_API_URL` | Test-only mock API override. **Leave unset in production.** | Test only | Test runner only | Internal |
| `CLOUDINARY_URL` | Durable image upload URL (`cloudinary://key:secret@cloud`). Falls back to `server/uploads/` if unset. | Recommended | Backend host | **Secret** |
| `CLOUDINARY_CLOUD_NAME` | Alternative to `CLOUDINARY_URL` (used with key + secret below). | Optional | Backend host | Internal |
| `CLOUDINARY_API_KEY` | Alternative to `CLOUDINARY_URL`. | Optional | Backend host | **Secret** |
| `CLOUDINARY_API_SECRET` | Alternative to `CLOUDINARY_URL`. | Optional | Backend host | **Secret** |
| `CLOUDINARY_FOLDER` | Target Cloudinary folder (default `elara`). | Optional | Backend host | Internal |
| `SMTP_HOST` | SMTP server host for order confirmation & admin reset emails. | Optional | Backend host | Internal |
| `SMTP_PORT` | SMTP port (default `465`). | Optional | Backend host | Internal |
| `SMTP_SECURE` | `true` for TLS/465, `false` for STARTTLS/587. | Optional | Backend host | Internal |
| `SMTP_USER` | SMTP login username. | Optional | Backend host | **Secret** |
| `SMTP_PASS` | SMTP login password / app password. | Optional | Backend host | **Secret** |
| `SMTP_FROM` | From header (e.g. `"Elara by Pragati <hello@yourdomain.com>"`). | Optional | Backend host | Internal |
| `WHATSAPP_API_URL` | Meta WhatsApp Graph API base URL. | Optional | Backend host | Internal |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta WhatsApp Business phone number ID. | Optional | Backend host | Internal |
| `WHATSAPP_ACCESS_TOKEN` | Meta WhatsApp Cloud API access token. | Optional | Backend host | **Secret** |
| `OUTBOX_BATCH_LIMIT` | Max notification outbox rows processed per cron run (default `20`). | Optional | Cron / backend host | Internal |
