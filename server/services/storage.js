// Durable file storage and strict magic-byte image validation for admin uploads.
// Uses Cloudinary when CLOUDINARY_URL (or CLOUDINARY_CLOUD_NAME + KEY + SECRET) is set,
// otherwise falls back to the local ./uploads folder (development only).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger } from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

export class UploadValidationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/**
 * Inspects actual file bytes (magic signatures) rather than trusting client MIME headers.
 * Returns 'image/jpeg' | 'image/png' | 'image/webp' | null.
 */
export function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG: FF D8 FF followed by a valid marker prefix (E0..EF, DB, C0..CF)
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    const marker = buffer[3];
    if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xdb || (marker >= 0xc0 && marker <= 0xcf) || marker === 0xee) {
      return 'image/jpeg';
    }
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A + IHDR chunk header at bytes 12..15
  if (
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a &&
    buffer.toString('ascii', 12, 16) === 'IHDR'
  ) {
    return 'image/png';
  }

  // WebP: RIFF <size> WEBP followed by VP8 / VP8L / VP8X chunk header
  if (
    buffer.length >= 16 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const chunk = buffer.toString('ascii', 12, 16);
    if (chunk === 'VP8 ' || chunk === 'VP8L' || chunk === 'VP8X') {
      return 'image/webp';
    }
    return null;
  }

  return null;
}

export function validateUploadBuffer(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new UploadValidationError('Uploaded image file is empty or invalid.');
  }
  if (file.buffer.length > MAX_UPLOAD_BYTES) {
    throw new UploadValidationError('Image is too large. Maximum size is 5 MB.');
  }

  const original = String(file.originalname || '');
  if (original.includes('\0') || original.includes('..') || /[\\/]/.test(original)) {
    throw new UploadValidationError('Invalid filename.');
  }
  if (original) {
    const ext = path.extname(original).toLowerCase();
    if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
      throw new UploadValidationError('Unsupported image file extension. Use JPG, PNG, or WEBP.');
    }
  }

  const declaredMime = String(file.mimetype || '').toLowerCase();
  if (!ALLOWED_MIME_TO_EXT[declaredMime]) {
    throw new UploadValidationError('Only JPG, PNG, and WEBP images are allowed.');
  }

  const detectedMime = detectImageType(file.buffer);
  if (!detectedMime) {
    throw new UploadValidationError('Invalid or malformed image file.');
  }
  if (detectedMime !== declaredMime) {
    throw new UploadValidationError('File content does not match declared image type.');
  }

  return { mimeType: detectedMime, ext: ALLOWED_MIME_TO_EXT[detectedMime] };
}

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

async function uploadToCloudinary(file, verified) {
  const cfg = cloudinaryConfig();
  const folder = process.env.CLOUDINARY_FOLDER || 'elara';
  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = `folder=${folder}&timestamp=${timestamp}${cfg.apiSecret}`;
  const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

  const safeName = `upload${verified.ext}`;
  const form = new FormData();
  form.append('file', new Blob([file.buffer], { type: verified.mimeType }), safeName);
  form.append('api_key', cfg.apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);

  let res;
  try {
    res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`, {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      body: form,
    });
  } catch (err) {
    logger.error('cloudinary_upload_error', { code: err?.code || err?.name });
    const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    throw new UploadValidationError(
      isTimeout ? 'Image storage timed out. Please try again.' : 'Image storage service is temporarily unavailable.',
      isTimeout ? 504 : 502
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) {
    logger.error('cloudinary_upload_rejected', { status: res.status });
    throw new UploadValidationError('Image storage upload failed. Please try again.', 502);
  }
  return { url: data.secure_url, publicId: data.public_id };
}

/**
 * Validates and saves an uploaded image, returning its durable public URL.
 * Returns { url, storage, publicId }.
 */
export async function saveUpload(file) {
  const verified = validateUploadBuffer(file);
  if (isCloudStorageConfigured()) {
    const { url, publicId } = await uploadToCloudinary(file, verified);
    return { url, storage: 'cloudinary', publicId };
  }
  const filename = `${Date.now()}-${crypto.randomBytes(16).toString('hex')}${verified.ext}`;
  const targetPath = path.join(UPLOADS_DIR, path.basename(filename));
  fs.writeFileSync(targetPath, file.buffer);
  return { url: `/uploads/${path.basename(filename)}`, storage: 'local', publicId: null };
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
