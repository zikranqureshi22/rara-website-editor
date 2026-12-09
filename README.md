# RARA Website Editor

Private Windows desktop app for editing the RARA website — **https://rara.pk**
(RARA perfumes, Bannu, Pakistan). No login/PIN: it runs only on the owner's own laptop.

## What it does

- **Products** — edit the 12 products (6 perfumes 50 ml + 6 attars 6 ml): name, price,
  stock, badge, short description, fragrance notes, photo (resized to max 1200 px,
  JPEG quality 85, stored as a data URI like the live site). Add or delete products.
- **Banner & Announcement** — announcement bar, the 3 Pashto welcome words
  (په خیر راغلې), hero heading / sub-text / small line, featured product heading + text.
- **Theme** — page/header/button/banner colours, accent colour, discount %
  (crossed-out price = price / (1 − discount%), so 30% OFF on Rs 3,199 shows
  Rs 4,570, exactly like the live site) + discount on/off.
- **Texts** — About text, the 7 "Why Choose Us?" points, footer note.
- **Outlets & Contact** — both Bannu outlet addresses, WhatsApp number
  (0336 8347648), Sunday-closed note.
- **Social** — Instagram / TikTok / Facebook URLs + handle (@rarapkofficial).
- **Preview** — opens the regenerated website in a preview window.
- Every change auto-saves to `site-data.json` in the app's user-data folder.

## Publish (make it live for everyone)

**With a token (one click):** click **Publish — Website Live Karo**. The app uploads
the regenerated `index.html` to GitHub (`zikranqureshi22/rara-website`, branch `main`)
and the live site updates in about a minute.

**Token setup (Settings tab):** GitHub → Settings → Developer settings →
Personal access tokens → Fine-grained tokens → Generate new token → repository
access "Only select repositories" → pick `zikranqureshi22/rara-website` →
Repository permissions → **Contents: Read and write** → Generate token → paste
it in Settings → Save Token. The token is stored only on this laptop
(`github-token.json` in the app user-data folder). It is never in the code,
never in backups, and never in the published website.

**Without a token (Export):** click **Export index.html**, save the file, then on
GitHub open `zikranqureshi22/rara-website` → `index.html` → edit/upload →
upload the exported file (replace) → Commit changes. The app shows these steps
in a message box after every export.

## How the website is generated

- `assets/template.html` is the live single-file site with the `PRODUCTS` array
  and every editable text/colour replaced by tokens (e.g. `__WELCOME_WORD_1__`,
  `__DISCOUNT_PCT__`, `__THEME_BG__`).
- `src/seed.json` is the first-run data (12 products with their real photos +
  all default texts), extracted from the live site by `scripts/extract-seed.js`.
- `src/generator.js` (`generateHTML(data)`, pure Node, no Electron dependency)
  fills the template. It is deterministic: same data → same file.
- `scripts/test-generator.js` proves the seed regeneration is byte-identical to
  the live file outside the PRODUCTS block (after normalizing 3 deliberate JS
  changes: the `DISCOUNT_PCT` variable, the discount-driven `wasPrice` formula,
  and the discount gates on the OFF badge / crossed-out price). Run it with
  `npm test` — 25 checks.

To re-extract the seed/template from the live site (only needed if the live
site file changes by hand): `npm run extract-seed`.

## Run locally (development)

```bash
npm install
npm start
```

## Build the Windows installer

Built by GitHub Actions (`.github/workflows/build-windows.yml`, windows-latest):
push a `v*` tag and the workflow publishes a Release with the NSIS installer
(`RARA Website Editor Setup 1.0.0.exe`) + `latest.yml` for in-app updates
(electron-updater, repo `zikranqureshi22/rara-website-editor`).

## Data & backup

- Live editing data: `<userData>/site-data.json` (auto-saved on every change).
- GitHub token: `<userData>/github-token.json` (separate file, not backed up).
- Settings → Backup Data exports `site-data.json`; Restore imports it back.
- Settings → Reset to Original Website restores the seed (the live site as first shipped).
