# Browser Support — Ixmiqora Calc

Ixmiqora Calc targets **modern evergreen browsers**. It uses ES modules, `localStorage`, `IndexedDB`,
WebAssembly (for sql.js), and service workers.

## Supported

| Browser | Minimum version | Notes |
| --- | --- | --- |
| Chrome / Edge / Brave (Chromium) | 100+ | full support, PWA installable |
| Firefox | 100+ | full support, PWA installable |
| Safari (macOS 13+, iOS 16+) | 16+ | full support, PWA installable |

## Required web features

- **ES modules** — the app bundle is an ES module built by esbuild.
- **WebAssembly** — required by sql.js for the SQLite history/settings layer.
- **IndexedDB** — required for history persistence (a `localStorage` fallback exists).
- **Service Worker + Cache API** — required for offline / PWA install.
- **CSS custom properties / `clamp()`** — used by the fluid design system.

## Not supported

- **Internet Explorer** (any version) — no ES modules, no service workers.
- **Browsers with JavaScript disabled** — the app is client-side; there is no server-rendered fallback.
- **`file://`** — service workers and the strict CSP require a real origin. Use the Vite dev server
  (`npm run dev`), the bundled server (`npm run serve`), or any static file server (see
  [INSTALLATION.md](INSTALLATION.md)).

## Progressive enhancement

The consent banner works without service workers. The app is **fully usable** before the service
worker finishes installing — offline support simply isn't available until the second load.
