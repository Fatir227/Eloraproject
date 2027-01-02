// Durable file storage for admin uploads.
// Uses Cloudinary when CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME + KEY + SECRET) is set,
// otherwise falls back to the local ./uploads folder (fine for local development).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function cloudinaryConfig() {
  const url = process.env.CLOUDINARY_URL || '';
  if (url.startsWith('cloudinary://')) {
    try {
      const parsed = new URL(url);
      return {
        cloudName: parsed.hostname,
        apiKey: decodeURIComponent(parsed.username),
        apiSecret: decodeURIComponent(parsed.password),
      };
    } catch {
      // fall through to explicit vars
    }
  }
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME || '';
  const apiKey = process.env.CLOUDINARY_API_KEY || '';
  const apiSecret = process.env.CLOUDINARY_API_SECRET || '';
  if (cloudName && apiKey && apiSecret) return { cloudName, apiKey, apiSecret };
  return null;
}

export function isCloudStorageConfigured() {
  return Boolean(cloudinaryConfig());
}

async function uploadToCloudinary(file) {
  const cfg = cloudinaryConfig();
  const folder = process.env.CLOUDINARY_FOLDER || 'elara';
  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = `folder=${folder}&timestamp=${timestamp}${cfg.apiSecret}`;
  const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

  const form = new FormData();
  form.append('file', new Blob([file.buffer], { type: file.mimetype }), file.originalname || 'upload');
  form.append('api_key', cfg.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`, {
    method: 'POST',
    signal: AbortSignal.timeout(15000),
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) {
    throw new Error(data.error?.message || `Cloudinary upload failed (${res.status}).`);
  }
  return { url: data.secure_url, publicId: data.public_id };
}

/**
 * Saves an uploaded image and returns its durable public URL.
 * Returns { url, storage, publicId }.
 */
export async function saveUpload(file) {
  if (!file) throw new Error('No file was uploaded.');
  if (isCloudStorageConfigured()) {
    const { url, publicId } = await uploadToCloudinary(file);
    return { url, storage: 'cloudinary', publicId };
  }
  const mimeToExt = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
  };
  const safeExt = mimeToExt[file.mimetype] || '.jpg';
  const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), file.buffer);
  return { url: `/uploads/${filename}`, storage: 'local', publicId: null };
}

export async function deleteUpload(imageUrl) {
  if (!imageUrl) return;
  if (/^https?:\/\//.test(imageUrl)) {
    const cfg = cloudinaryConfig();
    if (!cfg || !imageUrl.includes('res.cloudinary.com')) return;
    const match = imageUrl.match(/\/upload\/(?:v\d+\/)?(.+)$/);
    const publicId = match ? match[1].replace(/\.[a-z0-9]+$/i, '') : null;
    if (!publicId) return;
    const timestamp = Math.floor(Date.now() / 1000);
    // Destroy requires a signature over public_id + timestamp + api_secret
    const signature = crypto
      .createHash('sha1')
      .update(`public_id=${publicId}&timestamp=${timestamp}${cfg.apiSecret}`)
      .digest('hex');
    const form = new FormData();
    form.append('public_id', publicId);
    form.append('api_key', cfg.apiKey);
    form.append('timestamp', String(timestamp));
    form.append('signature', signature);
    await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/destroy`, {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      body: form,
    }).catch(() => {});
    return;
  }
  if (!imageUrl.startsWith('/uploads/')) return;
  const full = path.join(UPLOADS_DIR, path.basename(imageUrl));
  if (fs.existsSync(full)) fs.unlink(full, () => {});
}

export function publicUploadPath(publicId) {
  const cfg = cloudinaryConfig();
  if (!cfg || !publicId) return null;
  return `https://res.cloudinary.com/${cfg.cloudName}/image/upload/${publicId}`;
}
