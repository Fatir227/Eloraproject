# ELARA by Pragati — Image Storage Deployment Guide

## 1. Current Architecture (`server/services/storage.js`)

The upload service supports **two** storage backends without changing product records or frontend components:

1. **Cloudinary (Recommended for Production):** Activated automatically when either `CLOUDINARY_URL` **or** all three of `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` are set in backend environment variables.
2. **Local Disk Fallback (`server/uploads/`):** Used automatically in local development when Cloudinary variables are unset. Because Hostinger re-deploys can replace application files, local disk should **not** be treated as durable production storage.

## 2. Upload Security Controls

Every upload passes `validateUploadBuffer()` in `server/services/storage.js` before reaching local disk or Cloudinary:

- **Maximum size:** `5 MB` (enforced by both `multer` and `validateUploadBuffer`).
- **Extension allowlist:** `.jpg`, `.jpeg`, `.png`, `.webp` (rejects `.php`, `.svg`, `.html`, `.js`, etc.).
- **Path traversal rejection:** Rejects filenames containing `..`, `/`, `\`, or null bytes.
- **Magic-byte signature verification:** Inspects real file bytes (JPEG `FF D8 FF`, PNG 8-byte header + `IHDR`, WebP `RIFF...WEBP` + `VP8`/`VP8L`/`VP8X`) and requires an exact match against declared MIME type.
- **Random server filenames:** Generates `<timestamp>-<32 hex chars>.<ext>` derived from verified MIME type.
- **Static serving isolation:** `/uploads` sends `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`.
- **Metadata stripping note:** Avoiding native C++ image binaries (such as `sharp`) keeps Hostinger shared-hosting builds reliable. When using Cloudinary, you can strip EXIF/metadata on delivery by adding the `fl_strip_profile` transformation in your Cloudinary URL preset.

## 3. Environment Variables (Backend Only — Never `VITE_*`)

Either provide the single connection URL:

```env
CLOUDINARY_URL=cloudinary://<api_key>:<api_secret>@<cloud_name>
CLOUDINARY_FOLDER=elara
```

Or provide the three separate credentials:

```env
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLOUDINARY_FOLDER=elara
```

## 4. Safe Migration Procedure for Existing Local Images

Existing catalogue product images (`image_1`…`image_8`) are bundled directly inside the Vite frontend build and require no migration. Only admin-uploaded files stored in `server/uploads/` need migration:

1. Back up `server/uploads/` and export a MySQL dump of `products`, `categories`, and `content_blocks`.
2. Configure Cloudinary credentials in your backend environment.
3. Upload existing files from `server/uploads/` to the `elara/` folder in Cloudinary (preserving backups locally).
4. Update the matching URLs in `products.image`, `categories.cover_image`, and `content_blocks.image` to their new `https://res.cloudinary.com/...` URLs (inside a transaction or after verifying every URL returns `200`).
5. Keep the local backup until you confirm every image renders cleanly on both storefront and admin pages.

## 5. Failure Handling & Backup Strategy

- Outbound Cloudinary uploads time out after `15s` (`504 Image storage timed out. Please try again.`) and unreachable errors return `502` without leaking API keys or internal URLs.
- Enable automatic Cloudinary backups (or periodically sync your `elara/` folder off-site) alongside regular MySQL dumps.
