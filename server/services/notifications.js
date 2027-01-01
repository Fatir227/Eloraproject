import nodemailer from 'nodemailer';

function createTransporter() {
  const { SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 465,
    secure: String(SMTP_SECURE ?? 'true') !== 'false',
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

export function isEmailConfigured() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  return Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);
}

export async function sendAdminPasswordResetEmail(to, resetUrl) {
  const transporter = createTransporter();
  if (!transporter) return { sent: false, reason: 'smtp_not_configured' };

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: 'Reset your ELARA Admin password',
    text: `Hi,\n\nWe received a request to reset your ELARA Admin password.\n\nOpen this link to set a new password (valid for 30 minutes):\n${resetUrl}\n\nIf you did not ask for this, ignore this email. Your password stays the same.\n\n— Elara by Pragati`,
    html: `<div style="font-family:Georgia,serif;color:#432a15;max-width:560px;margin:auto;padding:24px;border:1px solid #e4d5be;background:#fffdf9;">
      <h2 style="margin:0 0 8px;">Reset your password</h2>
      <p style="font-family:sans-serif;font-size:14px;color:#6e553d;">We received a request to reset your ELARA Admin password. This link is valid for 30 minutes.</p>
      <p style="margin:20px 0;"><a href="${resetUrl}" style="display:inline-block;background:#432a15;color:#fff;text-decoration:none;padding:12px 20px;font-family:sans-serif;font-size:13px;">Set a new password</a></p>
      <p style="font-family:sans-serif;font-size:12px;color:#6e553d;">If the button does not work, open this link:<br/><br/>${resetUrl}</p>
      <p style="font-family:sans-serif;font-size:12px;color:#6e553d;">If you did not ask for this, ignore this email. Your password stays the same.</p>
    </div>`,
  });

  return { sent: true };
}

export async function sendOrderConfirmationEmail(order, items = []) {
  const transporter = createTransporter();
  if (!transporter) {
    console.log(`[Email skipped — SMTP not configured] Order ${order.order_code} -> ${order.customer_email}`);
    return { sent: false, reason: 'smtp_not_configured' };
  }

  const lines = items
    .map((i) => `• ${i.name || `Product #${i.product_id}`} × ${i.quantity} — INR ${Number(i.price_at_purchase * i.quantity).toLocaleString('en-IN')}`)
    .join('\n');

  const htmlLines = items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;border-bottom:1px solid #e4d5be;">${i.name || `Product #${i.product_id}`}</td><td style="padding:6px 8px;border-bottom:1px solid #e4d5be;text-align:center;">${i.quantity}</td><td style="padding:6px 0;border-bottom:1px solid #e4d5be;text-align:right;">INR ${Number(i.price_at_purchase * i.quantity).toLocaleString('en-IN')}</td></tr>`
    )
    .join('');

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: order.customer_email,
    subject: `Order Confirmed — ${order.order_code} | Elara by Pragati`,
    text: `Thank you, ${order.customer_name}!\n\nYour order ${order.order_code} is confirmed.\nTotal Paid: INR ${Number(order.amount).toLocaleString('en-IN')}\n\nItems:\n${lines}\n\nShipping to:\n${order.address}\n\nWe will dispatch your order within 24–48 hours and share tracking details on WhatsApp.\n\n— Elara by Pragati`,
    html: `<div style="font-family:Georgia,serif;color:#432a15;max-width:560px;margin:auto;padding:24px;border:1px solid #e4d5be;background:#fffdf9;">
      <h2 style="margin:0 0 8px;">Order Confirmed</h2>
      <p style="font-family:sans-serif;font-size:14px;color:#6e553d;">Thank you, <strong>${order.customer_name}</strong>. Your order <strong>${order.order_code}</strong> is confirmed.</p>
      <table style="width:100%;border-collapse:collapse;font-family:sans-serif;font-size:13px;margin:16px 0;">
        ${htmlLines}
      </table>
      <p style="font-family:sans-serif;font-size:14px;"><strong>Total Paid:</strong> INR ${Number(order.amount).toLocaleString('en-IN')}</p>
      <p style="font-family:sans-serif;font-size:13px;color:#6e553d;"><strong>Delivery Address:</strong><br/>${String(order.address).replace(/\n/g, '<br/>')}</p>
      <p style="font-family:sans-serif;font-size:12px;color:#6e553d;margin-top:20px;">We dispatch from Hubli, Karnataka within 24–48 hours and will share your tracking link on WhatsApp.</p>
    </div>`,
  });

  return { sent: true };
}

export async function sendOrderConfirmationWhatsApp(order) {
  const apiUrl = process.env.WHATSAPP_API_URL || 'https://graph.facebook.com/v20.0';
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
  const token = process.env.WHATSAPP_ACCESS_TOKEN || '';

  if (!phoneNumberId || !token) {
    console.log(`[WhatsApp skipped — API creds not configured] Order ${order.order_code} -> ${order.customer_phone}`);
    return { sent: false, reason: 'whatsapp_not_configured' };
  }

  const digits = String(order.customer_phone || '').replace(/\D/g, '');
  const to = digits.length === 10 ? `91${digits}` : digits;

  const res = await fetch(`${apiUrl}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: {
        body: `Thank you ${order.customer_name}! Your Elara by Pragati order ${order.order_code} is confirmed (INR ${Number(order.amount).toLocaleString('en-IN')}). We dispatch within 24–48 hours and will share your tracking link here.`,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`WhatsApp API error ${res.status}: ${errText}`);
  }
  return { sent: true };
}
