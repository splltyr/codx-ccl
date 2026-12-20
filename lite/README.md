# CODX Lite Edition (`/lite`)

This folder is the **lightweight, Vanilla JS + HTML/CSS** edition of the CODX FEU Diliman website, built for low-spec phones and slow connections.

---

## Where Every Lite File Lives

| Purpose | File Path |
| --- | --- |
| **HTML Layout & Sections** | `lite/index.html` |
| **JavaScript Logic (Events, PFP Canvas, Members, Form)** | `lite/liteMain.js` |
| **Lite Stylesheet (CSS)** | `public/lite/src/css/mainpage.css` |
| **Lite Static Images (Track photos, backgrounds, logo)** | `public/lite/src/assets/` |

> Note: Files inside `public/lite/src/` are static assets served directly at `/lite/src/...`, while `lite/index.html` and `lite/liteMain.js` are compiled by Vite when you run `npm run dev` or `npm run build`.

---

## How to Test Locally

```bash
npm install
npm run dev
```

Open:
- Lite Edition: `http://localhost:5173/lite`
- Full 3D Edition: `http://localhost:5173/?mode=full`

---

## Shared Services You Do Not Need to Touch

- **Database & Manifest Caching (`../src/services/firebaseService.js`):** Fetches `articles`, `team`, `tracks`, `frames` (lazy-loaded on `#pfp` scroll), and `activeEvent` from Firestore cleanly via `public_manifest`.
- **Standalone Event Pass (`/pass`):** Clicking **"GET EVENT PASS"** redirects students to `pass/index.html` so Lite never has to download QR generation libraries.
- **Officer Admin (`/admin`):** Hosted separately under `admin/` so public pages stay small and secure.
