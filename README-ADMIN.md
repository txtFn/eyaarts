# Eya Arts V2.1 — Admin dashboard

Add these four files to the repository root on `redesign-v2`, retaining the admin folder. The project-specific Firebase web configuration is included; no account password or service account key is needed. The existing `data.js` must remain in the root.

Run `python -m http.server 8000 --bind 127.0.0.1` from the repository directory, then open `http://localhost:8000/admin/`. Use the admin account created in Firebase Authentication. If Python is installed as `py` on Windows, use `py -m http.server 8000 --bind 127.0.0.1` instead. Do not double-click the HTML file: ES modules require HTTP.

Check that the published Firestore rules restrict write access to your UID. Click Import original collection once. The transaction checks a private migration marker and all 24 deterministic record IDs before writing anything, skips existing matching IDs, and marks completion. It imports the original 20 digital artworks and four prices. Original clay files are untouched and may be added by path. Featured defaults to the first four digital artworks. Digital chibi preview uses the existing clay illustration temporarily; replace with a suitable digital chibi example. Service prices are editable; cat magnets are priced per piece. New records default to draft. Deleting records does not delete image files. Export JSON for metadata backup.

This addition does not change public gallery, homepage or services yet. No direct file uploads, backend server or billing setup. Do not enable public write rules. Drafts hide metadata from Firestore visitors, not images already public in GitHub. Public gallery integration and live permission tests are still required. 
