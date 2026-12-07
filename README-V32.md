# Eya Arts V3.2 — Interactive motion

Cumulative upgrade: includes V3.1 optional artwork title/description and hidden-when-empty image recovery. It can be installed over the validated V2.5 production source or over V3.1 on a development branch.

## Installation
1. Check `git status`, preserve unrelated changes, and export metadata from the admin dashboard. Use the existing V3.1 development branch if you have one, or create a development branch from current main. Do not overwrite unrelated custom edits to the included files.
2. Extract this ZIP into the project root. Replace admin/admin.js, admin/index.html and public.js; add motion.js, motion.css, README-V31.md and this README. Keep all other files, especially admin/upload-config.js, firebase-config.js, existing styles, original assets, Worker and Firestore rules.
3. Start Live Server and hard refresh. Motion is loaded locally through a non-blocking dynamic import, with no CDN or new library. The existing public HTML and CSS are unchanged.

## Motion
- Homepage and public section entrances, and scroll reveals for gallery cards, commission cards and steps. Dynamically loaded or filtered artwork cards are observed as they appear. Content is never hidden while waiting for an observer.
- Pointer hover lift, restrained image zoom, button press feedback, focus transitions, category feedback and mobile navigation opening animation. Hover effects are restricted to fine pointers. Native preview/editor dialogs animate on opening without delaying close or replacing keyboard behavior.
- Admin buttons/record borders, recovery panel opening and an indeterminate spinner during active image upload. The spinner represents activity, not a percentage; it is cleared in the upload finally block whether upload succeeds or fails.
- Reduced-motion preference disables motion CSS and viewport reveals; current reveal animations are cancelled if the preference changes. No repeating decorative animation. Original palette is unchanged.

## Verification
Node syntax checks for the three JS modules passed. Offline Chromium fixture tests exercised dynamic card reveal, content visibility, hover, modal opening/closing, spinner, reduced-motion and mobile menu animation. Direct local HTTP navigation in the test environment was blocked by browser policy, so the fixture used inline module/CSS data instead. The full site, actual module URLs and real Firebase/Cloudflare/Cloudinary workflows were not browser-tested in this package. No production changes were made.

Before merging, test the home, artwork and services pages, filter/search, preview, mobile navigation, upload spinner on actual upload, save/cancel/delete, shared-image protection, image-only artwork, service field requirements and recovery panel. Check Windows accessibility animation preference or browser devtools prefers-reduced-motion. If motion fails, confirm both new root files are present and inspect the browser network/console. Backend and hosting configuration remain unchanged.
