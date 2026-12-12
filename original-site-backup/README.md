# Original Pre-Christmas CODX Website Backup

This directory preserves an exact duplicate of the original pre-Christmas CODX source files (`src/`, `index.html`, `package.json`, `vite.config.js`, `firebase.json`, and `.firebaserc`).

Note: `public/` static assets were unchanged and remain in the root `public/` directory. The untouched original Git state is also preserved on the `backup/original-site` and `main` branches (`0ca30c6`).

## How to Restore the Original Site
From the repository root in PowerShell:
```powershell
Remove-Item -Path "src\*" -Recurse -Force
Copy-Item -Path "original-site-backup\src\*" -Destination "src" -Recurse -Force
Copy-Item -Path "original-site-backup\index.html","original-site-backup\package.json","original-site-backup\vite.config.js" -Destination "." -Force
npm install
npm run build
firebase deploy --only hosting
```
Or via Git branch checkout:
```powershell
git checkout backup/original-site
npm install
npm run build
firebase deploy --only hosting
```
