# Eya Arts V2.2 — Public website integration

Apply only on `redesign-v2`. Export a metadata JSON backup from the admin before changing pages. Copy these files to the existing project root (not a nested directory): `index.html`, `artwork.html`, `services.html`, `homepage.css`, `public.js`. The first three replace original pages; the other two are new or updated. Retain `firebase-config.js`, `admin/`, `data.js`, `script.js`, `style.css`, `Arts/`, `Clays/`, `images/` and all original assets. `homepage.js` from V2.0 is not used by V2.2. No changes to Firestore rules, admin or Firebase configuration are required. Do not merge into main yet.

Open using the existing VS Code Live Server, not file://. The public pages read only `published == true` from Firestore (fresh server fetch on page load, no static fallback). Homepage shows the first four featured published artworks ordered by sortOrder, and the current published services; full gallery has category filters, search and a preview dialog. All pages use the original three palette colors. Services remain ordered by the original service IDs, followed by new services alphabetically. Prices use the stored numbers; the cat magnet record retains the per-piece label. No payment processing or direct image uploads are included.

## Preserve the clay gallery display
The initial database import contained 20 digital artworks only; the old gallery also showed five clay images. Before release, add any missing clay records via admin (category Clay, Published checked, sort order 21–25, titles and descriptions you approve). Use the original repository paths below. No automatic clay import is performed, to avoid duplication or invented metadata. Until added, these images remain safely in GitHub but will not appear in the database-driven artwork gallery. The public pages deliberately do not fall back to static artwork listings when the database is empty or unavailable, so drafts/deletions stay hidden. Images already publicly accessible through GitHub remain public even if their records are hidden.

- `./Clays/cats-1.png`
- `./Clays/Thropy-2.png`
- `./Clays/brown-3.png`
- `./Clays/red-4.png`
- `./Clays/blue-5.png`

## Local validation
1. Open http://127.0.0.1:5500/index.html, /artwork.html and /services.html in a private/incognito window (not signed into the admin). Expect four featured artworks if the original flags are unchanged, 20 published digital records plus any newly published clay records, and four services with their original prices if unchanged.
2. In a normal window sign into /admin/ and add a temporary draft. Confirm it does not appear in the private window after refresh. Publish it and refresh: it should appear. Change title/featured/sort order and refresh. Unpublish or delete the temporary record and refresh: it disappears.
3. Check the service prices (original PHP 200, 150, 400, 25 each unless edited). For a live update test, create a temporary draft service and publish it briefly in development, check the private window, then delete it. These changes affect Firestore globally, so avoid editing genuine prices for testing.
4. Verify all original images, navigation, previews and mobile layout. Export a fresh JSON backup. Commit only the five changed public files plus this README to redesign-v2 when ready.

## Validation performed
JavaScript parsed with Node. Chromium in-memory test with mocked Firestore responses passed public query filter, featured listing, preview, category/search filtering, price rendering and change, mobile navigation and error retry. Actual CDN imports, live project authentication/rules, original image assets, deployment and public page reads must be verified locally. No remote files or Firestore records were changed by this package.
