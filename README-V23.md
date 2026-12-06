# Eya Arts V2.3 — Reordering and optional image upload

Install on `redesign-v2` only. Export metadata JSON before changes. Copy the `admin/` directory contents into the existing `admin/` directory, replacing `index.html`, `admin.css`, `admin.js`, and adding `upload-config.js`. Existing `firebase-config.js`, `data.js`, public pages, image folders, Firestore data and rules remain unchanged. `worker/upload-worker.js` is a separate server-side program; do not load it as a browser script. Do not include any real Cloudinary secret in GitHub.

## Reordering (works without a new provider)

Sign in using your existing admin account. Click Artworks > Reorder artworks. Drag on desktop or use arrow buttons (including on mobile), then Save order. Cancel discards unsaved changes. The transaction checks for changed order values and missing records, updates only sortOrder/updatedAt, and renumbers the list from 1. Up to 450 artworks per reorder. The V2.2 public pages read this ordering on refresh. New artworks default to the end. Test with a small change, refresh the gallery, then restore the desired order. If concurrent edits are reported, cancel and refresh before trying again.

## Upload configuration (optional; disabled until deployed)

1. Create a Cloudinary Free account and a Cloudflare Workers Free account if eligible under their terms. Do not enable paid plans. In Cloudinary Console, find Cloud Name, API Key and API Secret. Keep the API Secret private. Do not create an unsigned upload preset. Keep backup copies of your original images outside Cloudinary.
2. In Cloudflare dashboard, Workers & Pages > Create > Worker. Create a Worker named `eyaarts-image-upload` (or your preferred available name). In the editor replace the default code with `worker/upload-worker.js`, then save/deploy. If not configured, requests fail closed.
3. Worker Settings > Variables and Secrets: add these values (do not publish them in source):
   - `FIREBASE_PROJECT_ID`: your existing project ID (`eyaarts-38d1c`)
   - `FIREBASE_API_KEY`: the web apiKey already in your existing `firebase-config.js`
   - `ADMIN_UID`: the existing `adminUid` from the same file
   - `CLOUDINARY_CLOUD_NAME`: your Cloudinary cloud name
   - `CLOUDINARY_API_KEY`: your Cloudinary API key
   - `CLOUDINARY_API_SECRET`: your Cloudinary API secret, type **Secret**
   - `ALLOWED_ORIGINS`: `http://127.0.0.1:5500,http://localhost:5500` (add the actual HTTPS website origin when deploying, without a trailing slash or path; remove unused origins).
   Redeploy if the dashboard requires it. If Firebase API key restrictions reject Worker calls, review Identity Toolkit access rather than opening database write rules. No Firebase service account key is needed.
4. In `admin/upload-config.js`, set `uploadEndpoint` to the exact HTTPS Worker URL followed by `/upload`. This endpoint is public configuration; the Worker checks the Firebase session and designated UID on every POST.
5. Refresh the admin page using Live Server. Add a temporary draft, choose a JPEG/PNG/WebP under 5 MB, click Upload selected image, then Save changes. The worker checks file type and size, validates the Firebase session through Google Identity Toolkit, signs a Cloudinary upload with a unique non-overwriting public ID, and returns a delivery URL. The dashboard fills imageUrl and the existing public gallery can read it. No Git commits per artwork.
6. Verify uploads are rejected without an authenticated admin token, with another user's token, from unlisted origins and for invalid files. Check success with a real admin session. Publish a test artwork, inspect the gallery in incognito, then remove the test record. Delete the corresponding temporary image from the Cloudinary Media Library if no longer needed.

Uploaded files have public image URLs even for draft records. Do not upload private material. Deleting a Firestore record does not delete its Cloudinary image or repository file. Cancelling after uploading or a failed record save may leave an unlinked image; remove unneeded assets from Cloudinary manually. The free plan has shared credits and inactivity/acceptable use policies; keep originals and JSON backups. No live deployment or live upload tests were performed in preparing this package.
