// Minimal structured logger for production observability.
// Never logs passwords, tokens, API secrets, signatures or customer PII.
const REDACTED_KEYS = new Set([
  'password',
  'password_hash',
  'token',
  'authorization',
  'secret',
  'razorpay_signature',
  'razorpay_key_secret',
  'razorpay_webhook_secret',
  'jwt_secret',
  'smtp_pass',
  'whatsapp_access_token',
  'email',
  'customer_email',
  'phone',
  'customer_phone',
  'address',
  'database_url',
  'db_password',
]);

function sanitize(obj) {
  if (!obj || typeof obj !== 'object') return undefined;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) {
      out[k] = '[REDACTED]';
    } else if (v instanceof Error) {
      out[k] = { message: v.message, code: v.code || undefined };
    } else if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
      out[k] = sanitize(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function write(level, event, meta) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ? { meta: sanitize(meta) } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  info: (event, meta) => write('info', event, meta),
  warn: (event, meta) => write('warn', event, meta),
  error: (event, meta) => write('error', event, meta),
};
