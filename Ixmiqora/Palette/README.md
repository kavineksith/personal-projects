# Ixmiqora Palette

> A professional, **offline-first** color palette designer that runs entirely in your browser.
> SQLite-backed, WCAG-aware, keyboard-friendly, installable as a PWA — and now runnable on a
> localhost dev server via Vite.

Ixmiqora Palette is for designers and developers who want to assemble, evaluate, and export color
systems without a server, an account, or a cloud. Everything you create lives in your browser;
nothing is uploaded anywhere. The application is fully air-gapped from the first load — every
runtime library (sql.js + WebAssembly, SortableJS, html2canvas, Font Awesome, the Inter and
JetBrains Mono fonts) is vendored locally under `vendor/`, so the app runs on a machine that
has never touched the internet.

This repository is the canonical source. It supersedes the earlier "Ixmiqora Palette contributors"
attribution: the project is maintained by **Kavin Eksith** (@kavineksith).

---


## Table of contents

- [Features](#features)
- [Quick start](#quick-start)
- [Using Ixmiqora Palette](#using-ixmiqora-palette)
- [Architecture](#architecture)
- [Data, privacy & offline](#data-privacy--offline)
- [Testing](#testing)
- [Install as a PWA](#install-as-a-pwa)
- [Accessibility](#accessibility)
- [Brand assets](#brand-assets)
- [Limitations](#limitations)
- [License](#license)
- [Contributing](#contributing)

---

## Features

**Palette management**
- Projects → palettes → colors hierarchy, with drag-to-reorder projects and palettes.
- Up to 64 colors per palette; per-color custom names that migrate correctly when a color is edited.
- Full undo/redo that restores colors **and their names together** (not just the hex values).
- Custom labels/tags to organize palettes; filter the sidebar by label.
- Export the whole workspace to a JSON backup; merge a backup back in (uuid-keyed, never duplicates or deletes).

**Color engineering**
- Live contrast checking against WCAG 2.1: text ≥ 7:1, primary ≥ 4.5:1, accent ≥ 3:1 on the background.
- Auto role assignment (`background / surface / primary / accent / text`) from any set of colors.
- Harmony generators: complementary, split-complementary, analogous, triadic, tetradic, monochrome.
- `60·30·10` rule application and balance visualization.
- Color-vision-deficiency simulation (protanopia, deuteranopia, tritanopia).
- Format conversion across HEX, RGB, RGBA, HSL, and the nearest Tailwind token.
- A natural-language **Smart Suggest** engine ("calm fintech app, trust me") that maps mood + industry to palettes.

**UX & resilience**
- **Fully air-gapped from the first load** — every library is vendored locally; no CDN request is ever made.
- **GDPR/CCPA-style consent with anonymous mode** — nothing is stored until you choose. "Essential only" keeps everything in memory and clears it on tab close; granular categories (preferences / persistent storage) are opt-in and revocable anytime.
- **Image → palette, fully local** — pick a palette from an image; the image is decoded in your browser, never uploaded or stored, and discarded after extracting the colors.
- **Runtime integrity self-check** — on load the app SHA-256-hashes every `js/*.js` file via SubtleCrypto and compares against the baseline manifest embedded in `js/integrity.js`; on mismatch it refuses to run behind a non-dismissable refusal screen (tamper detection, fail-closed).
- **Stale-tab and storage-full detection** — if another tab changes the data, or storage fails, you are warned before any work is lost.
- Installable as a PWA; works offline after the first load.

---

## Quick start

1. Download and extract the [personal-projects repository ZIP](https://github.com/kavineksith/personal-projects/archive/refs/heads/main.zip).
2. Open `personal-projects/Ixmiqora/Palette/dist/`.
3. Start a local web server from that directory:

```bash
python3 -m http.server 3000
```

4. Open `http://localhost:3000` in your browser.

The included `dist/` folder is the ready-to-run static application image. Its JavaScript, stylesheets, fonts, icons, WebAssembly files, and other runtime assets are stored locally. Use `localhost` rather than opening `index.html` directly so the service worker and secure-context features work correctly. Normal use does not require a separate build step.

## Using Ixmiqora Palette

1. **Consent** — on first launch you choose your privacy level. "Essential only" stores nothing;
   opt into *Preferences* and *Persistent storage* to keep your work across reloads.
2. **Create a project** — the sidebar lists projects; click **+ New** or press `Ctrl+K` and type a name.
3. **Build a palette** — add colors manually, pick from the harmony generator, or extract from an image.
4. **Check contrast** — the WCAG badge on each color shows AAA / AA / AA Large against the assigned background.
5. **Export** — download a JSON backup of your whole workspace, or export the current palette as a PNG/Tailwind/SCSS snippet.

Full keyboard shortcuts are documented in the in-app **Wizard** (the wand button).

---

## Architecture

```
ixmiqora-palette/
├── index.html              # single-page shell, strict CSP
├── manifest.json           # PWA manifest (icons, theme, scope)
├── sw.js                   # service worker — offline cache (integrity check lives in js/integrity.js)
├── css/app.css             # the whole design system (no preprocessor)
├── js/
│   ├── app.js              # entry: wires modules, boots the UI
│   ├── color-engine.js     # ColorEngine — hex/hsl/lab/wcag/harmonies/roles
│   ├── smart-engine.js     # natural-language Smart Suggest
│   ├── image-palette.js    # local image → palette extraction
│   ├── db.js               # SQLite (sql.js) persistence layer, MAX_COLORS=64
│   ├── consent.js          # GDPR/CCPA consent manager (ConsentManager)
│   ├── undo.js             # undo/redo with names restored
│   ├── themes.js  · dragdrop.js · effects.js · export-image.js
│   ├── gradient.js · labels.js · onboarding.js · search.js
│   ├── semantic-data.js · suggest-ui.js · ui.js · integrity.js
├── icons/                  # PWA + favicon icons (branded)
├── logos/                  # horizontal + mark logos (branded)
├── vendor/                 # air-gapped runtime libs (sql.js, SortableJS,
│                           #   html2canvas, Font Awesome, Inter+JetBrains Mono)
├── scripts/                # gen_icons.py, vendor_offline.py (dev tooling)
├── tests/                  # node:test unit tests + browser (Python) E2E
└── vite.config.mjs         # localhost dev server + app-image build
```

The math is all in `js/color-engine.js` (`ColorEngine` static methods) and `js/smart-engine.js`
(`matchQuery`, `analyzePalette`). Persistence is `js/db.js` (`Database` class, sql.js/WebAssembly).
Consent is `js/consent.js` (`ConsentManager`, exported singleton `Consent`). See [API.md](API.md).

---

## Data, privacy & offline

- **No server.** The app is a static bundle; there is no backend to leak to.
- **No external network use.** Every asset is vendored; the CSP allows `connect-src 'self'` only, so no third-party request is ever possible. Once the service worker has installed, the app works fully offline. (On an online machine it still revalidates its own same-origin files at boot — the integrity self-check and the network-first service worker — but nothing is ever sent anywhere.)
- **Consent-gated storage.** Nothing is written to IndexedDB or localStorage until you choose a privacy level beyond "Essential only". Revoke anytime from the sidebar Privacy button — your data is wiped immediately.
- **Image → palette is ephemeral.** The image you pick is decoded in memory and discarded; it is never stored or uploaded.
- **Integrity self-check.** On boot the app hashes **every runtime-loaded file — all 63 served files**
  (the 20 `js/*.js` modules, the vendored sql.js/SortableJS/html2canvas libraries, the vendored
  stylesheets **and their 16 webfonts**, **all 17 icons including `favicon.ico`**, `index.html`,
  `sw.js`, `css/app.css`, `manifest.json` — SubtleCrypto SHA-256, line-ending-normalized for text,
  raw bytes for binaries) and compares against the baseline embedded in `js/integrity.js`; a
  mismatch (tampering) shows a full-screen refusal screen and the app refuses to run. The test
  suite and `npm run verify:dist` also assert completeness — every served file must carry a
  baseline entry — so a future file cannot be silently uncovered. The baseline
  is a self-integrity measure — a hoster who can rewrite `js/integrity.js` itself controls the
  page; see [SECURITY.md](SECURITY.md) for the trust boundary (incl. the service-worker
  circularity residual,).

---

## Testing

```bash
npm test              # node:test unit tests + db test
npm run test:unit     # engine, consent, image-palette unit tests
npm run test:browser  # real-browser E2E (Python + headless Chromium)
```

The automated suite includes **71 unit tests + 83 DB-integration checks** (`npm test`; the DB suite
runs against the real vendored SQLite engine), plus the Python/Chromium browser suites
(`npm run test:browser:all` — requires a local Chromium + Playwright). See

---

## Install as a PWA

1. Open the app in a Chromium-based browser or Firefox.
2. Use the browser's **Install** action (install icon in the address bar, or menu → Install app).
3. The app launches in its own window, works offline, and appears in your application list.

The manifest declares `display: standalone`, a midnight-slate background, an indigo theme color,
and the branded maskable icon set.

---

## Accessibility

Ixmiqora Palette is keyboard-first and WCAG-aware:
- A **skip-to-main** link, full keyboard navigation, and visible focus rings.
- WCAG 2.1 contrast checking is built into the color engine, so the palettes it produces are
  auditable, not just pretty.
- Color-vision-deficiency simulation helps you design for protanopia, deuteranopia and tritanopia.
- `prefers-color-scheme` is honored for the default theme; a manual toggle overrides it.

See [ACCESSIBILITY.md](ACCESSIBILITY.md) for the conformance statement.

---

## Brand assets

The Ixmiqora Palette identity assets (icons, logos, favicon, and maskable icon) are included locally in `logos/`, `icons/`, and `brand-preview.jpg`. No separate brand-assets download is required.

---

## Limitations

- Up to **64 colors per palette** (a deliberate cap to keep contrast checks fast).
- Image → palette works on images up to ~25 megapixels; larger images are rejected with a clear message.
- The integrity self-check uses SubtleCrypto SHA-256; browsers without it (plain `http://` origins) cannot run the hash leg and fall back to a visible warning instead of a silent pass.
- Service workers require a real origin (`http://` or `https://`), not `file://` — that is why a dev server is recommended.

---

## License

[MIT](LICENSE) © 2026 Kavin Eksith. Ixmiqora Palette is an independent implementation and contains no code
from other palette or design-system libraries. Third-party runtime libraries vendored under
`vendor/` are attributed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
