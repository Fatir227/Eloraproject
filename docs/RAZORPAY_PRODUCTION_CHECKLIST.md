# ELARA by Pragati — Razorpay Test & Production Checklist

> **Current State:** **TEST MODE ONLY.** Do not switch to Live Mode until hosting, HTTPS, webhooks, and end-to-end test payments are verified and approved.

## 1. Pre-Deployment Verification (Completed Locally)

- [x] Razorpay orders created exclusively server-side (`POST /api/orders`).
- [x] Prices, discounts, shipping, and totals computed from MySQL (client prices ignored).
- [x] Currency strictly enforced as `INR` on both verification and webhooks (missing or mismatched currency rejected).
- [x] Amounts sent to Razorpay in integer paise (`Math.round(amount * 100)`).
- [x] Stock validated before creating orders and deducted atomically with `FOR UPDATE` + `stock >= quantity`.
- [x] HMAC-SHA256 payment signature verified with `crypto.timingSafeEqual`.
- [x] Actual payment status (`captured` / `authorized`), `order_id`, `amount`, and `currency` re-fetched from Razorpay API during verification.
- [x] Raw-body webhook signature verified using separate `RAZORPAY_WEBHOOK_SECRET`.
- [x] Events handled idempotently: `payment.captured`, `payment.failed`, `order.paid`.
- [x] Duplicate payments flagged (`status = 'duplicate'`, HTTP `409`) without double-deducting stock.
- [x] Frontend handles `payment.failed`, `ondismiss` cancellation, and prevents duplicate submission.
- [x] Outbound Razorpay calls enforce timeout (`RAZORPAY_TIMEOUT_MS`, default `15000ms`), returning `504` safely.
- [x] Missing credentials fail safely with `503` while keeping non-payment APIs online.
- [x] Zero secret keys exposed in frontend code, `VITE_*` vars, API responses, or logs.

## 2. Test Mode Validation Steps (Run After Staging Deploy)

- [ ] Set `RAZORPAY_KEY_ID` (`rzp_test_...`), `RAZORPAY_KEY_SECRET`, and a strong random `RAZORPAY_WEBHOOK_SECRET` in Hostinger backend environment variables.
- [ ] Verify `GET https://api.yourdomain.com/api/health` shows `"mode": "test"` and `"webhookConfigured": true`.
- [ ] Configure Test Mode webhook in **Razorpay Dashboard (Test Mode) → Account & Settings → Webhooks**:
  - URL: `https://api.yourdomain.com/api/payments/webhook`
  - Secret: exact value of `RAZORPAY_WEBHOOK_SECRET`
  - Events: `payment.captured`, `payment.failed`, `order.paid`
- [ ] Complete **test success** checkout using Razorpay test UPI `success@razorpay` or test card.
  - Confirm `#/order-confirmation/<ORDER_CODE>` displays accurate variant names and totals.
  - Confirm order is `paid` / `Confirmed` in `#/admin/orders`.
  - Confirm stock decremented **exactly once** in `#/admin/inventory`.
  - Confirm webhook delivery shows HTTP `200` in Razorpay Dashboard.
- [ ] Complete **test failure** using `failure@razorpay` or declining test card.
  - Confirm error message/toast displays and bag items remain intact.
  - Retry with a valid payment and confirm order transitions `failed` → `paid` with stock deducted once.
- [ ] Test **modal cancellation** (close Checkout popup) — confirm order marked `cancelled` and stock untouched.
- [ ] Rotate the Test Mode secret key in Razorpay Dashboard if it was ever shared in chat or tickets.

## 3. Switching to Live Mode (Only After Approval)

- [ ] Complete Razorpay KYC & Live Mode activation.
- [ ] Generate **Live Mode** API keys (`rzp_live_...`) — keep completely separate from Test Mode keys.
- [ ] Recreate the webhook inside **Live Mode** pointing to `https://api.yourdomain.com/api/payments/webhook` with a fresh, distinct `RAZORPAY_WEBHOOK_SECRET` and events `payment.captured`, `payment.failed`, `order.paid`.
- [ ] Update `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in Hostinger backend environment.
- [ ] Restart backend and confirm `/api/health` reports `"mode": "live"`, `"razorpayConfigured": true`, `"webhookConfigured": true`.
- [ ] Run one low-value real payment (e.g., INR 1 test product) and verify order, stock, email/WhatsApp, webhook `200`, and refund flow inside Razorpay Dashboard.
- [ ] Keep `RAZORPAY_API_URL` **unset** in production.
