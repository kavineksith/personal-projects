# Browser Support — Ixmiqora Palette

Ixmiqora Palette targets **modern evergreen browsers**. It uses ES modules, `localStorage`,
`IndexedDB`, the Web Crypto API (`SubtleCrypto`), WebAssembly (for sql.js), and service workers.

## Supported

| Browser | Minimum version | Notes |
| --- | --- | --- |
| Chrome / Edge / Brave (Chromium) | 100+ | full support, PWA installable |
| Firefox | 100+ | full support, PWA installable |
| Safari (macOS 13+, iOS 16+) | 16+ | full support, PWA installable |

## Required web features

- **ES modules** (`<script type="module">`) — the whole app is ESM.
- **WebAssembly** — required by sql.js for the SQLite persistence layer.
- **IndexedDB** — required for persistent storage (a `localStorage` fallback exists, but is limited).
- **Service Worker + Cache API** — required for offline / PWA install.
- **SubtleCrypto (SHA-256)** — required by the runtime integrity self-check. Browsers without it
  (e.g. plain `http://` origins) cannot run the hash verification and get a **visible warning**
  instead of a silent pass — the app is still usable, but tamper detection is not in effect.
- **`prefers-color-scheme` / `prefers-reduced-motion`** — honored, not required.

## Not supported

- **Internet Explorer** (any version) — no ES modules, no service workers.
- **Browsers with JavaScript disabled** — the app is a client-side application; there is no server-rendered fallback.
- **`file://`** — service workers and strict CSP require a real origin. Use the Vite dev server
  (`npm run dev`) or any static file server.

## Progressive enhancement

The consent banner works without service workers. The integrity check's hash leg degrades to a
visible warning without SubtleCrypto; on a confirmed hash mismatch the app refuses to run. The app
is **fully usable** before the service worker finishes installing — offline support simply isn't
available until the second load.
