# CODX // FEU Diliman

> Official web platform, Event QR Pass, Lite Edition, and Officer Portal for **CODX** (Collective of Digital Xplorers, 2nd generation of APD) at FEU Diliman.

---

## Website Entry Points (Multi-Page App)

| URL Route | Who It's For | Entry Folder |
| --- | --- | --- |
| `/` | **Full 3D Website** (React + Three.js + Framer Motion + Dextron) | `index.html` + `src/` |
| `/lite` | **Lite Website** (Lightweight Vanilla JS/CSS for weaker devices) | `lite/` (+ `public/lite/src/`) |
| `/pass` | **Standalone Event Pass** (Ultra-light offline QR pass generator) | `pass/` + `src/pass/` |
| `/admin` | **Officer Admin Portal** (Firebase Auth, Event Check-In QR Scanner, CMS) | `admin/` + `src/admin/` |

---

## Looking for CODX Lite? (Junior Developer Guide)

Everything for the Lite edition is clearly separated here:
- **HTML:** [lite/index.html](lite/index.html)
- **JavaScript:** [lite/liteMain.js](lite/liteMain.js)
- **CSS:** [public/lite/src/css/mainpage.css](public/lite/src/css/mainpage.css)
- **Images:** [public/lite/src/assets/](public/lite/src/assets/)
- **Guide:** [lite/README.md](lite/README.md)

---

## Project Structure

```
├── index.html                  # Full 3D React app shell
├── lite/                       # CODX LITE EDITION (HTML + JS + README)
│   ├── index.html              # Lite page markup
│   ├── liteMain.js             # Lite interactive logic (Canvas PFP, feeds, form)
│   └── README.md               # Quick guide for Lite contributors
├── pass/                       # Standalone offline QR Event Pass (/pass)
│   └── index.html
├── admin/                      # Officer-only Admin Dashboard (/admin)
│   └── index.html
├── public/
│   ├── assets/                 # Shared logos, mascots, frame overlays
│   └── lite/src/               # Static CSS & images for Lite (/lite/src/...)
├── src/
│   ├── admin/                  # Admin MPA bootstrap
│   ├── pass/                   # Standalone /pass Vanilla JS controller
│   ├── components/             # React sections, ErrorBoundaries, AdminPortal, QR Scanner
│   ├── services/
│   │   └── firebaseService.js  # Firestore manifest-gated caching + offline check-in WAL
│   ├── utils/
│   │   ├── audioSynth.js       # Web Audio API synth
│   │   ├── eventPassUtils.js   # Shared QR delimiter sanitization, Student ID normalization & CSV export
│   │   └── seedData.js         # Admin-only factory seed data (never bundled in public pages)
│   ├── App.jsx
│   └── main.jsx
├── google-apps-script/         # Optional Google Sheets live attendance mirror
├── firestore.rules             # Firestore security rules
├── firebase.json               # Hosting cache headers + MPA rewrites (/admin, /pass, /lite, **)
└── vite.config.js              # Multi-page Vite build configuration
```

---

## Running Locally & Deploying

```bash
# Install dependencies
npm install

# Run local dev server (supports /, /lite, /pass, /admin)
npm run dev

# Lint and production build
npm run lint
npm run build

# Deploy Firestore rules + Firebase Hosting
npx firebase-tools deploy --only firestore:rules,hosting
```

---

Made for FEU Diliman students.

## lite version
for anyone working on the lite ver layout/css, the files are here:
- `lite/index.html` (page markup)
- `public/lite/src/css/mainpage.css` (styling and layout)
- `lite/liteMain.js` (scripts, events, frames, leave this alone if you're only tweaking css)

section order is already matched to the main site (home, events, about, programs, pfp frame, members, join), so keep that order as is.
