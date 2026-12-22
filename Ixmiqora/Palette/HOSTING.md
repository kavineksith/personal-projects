# Hosting guide — running Ixmiqora Palette on a public URL

Ixmiqora Palette is designed to run **locally** (serve the folder with any static file server, or
service workers and the strict CSP need a real origin). It also
works fine hosted on a public URL, but **a public deployment changes the legal and trust picture**:
the hoster controls the bytes the user's browser receives. This guide explains what changes, what the
deployer must do, and what users should check.

> Last updated: 2026-12-21 · Version 1.0.3.

## The core risk: the hoster controls the served code

When a user loads Ixmiqora Palette from `https://example.com/ixmiqora-palette/`, they trust `example.com`
not to have modified the app. A naive or malicious hoster could:

1. **Strip the consent system** so storage happens without asking.
2. **Remove or relax the CSP** and inject a CDN/analytics/advertising script.
3. **Add a network call** that exfiltrates palettes or images.

The app defends against this in three layers:

| Defense | How | Limit |
| --- | --- | --- |
| **Strict CSP (meta tag)** | `default-src 'self'; connect-src 'self'` blocks any external request even if a script tries; `script-src 'self'` (no `'unsafe-inline'`) blocks injected inline scripts too. A hoster who removes the CSP meta defeats only this layer. | A hoster can serve a relaxed CSP via HTTP header instead. |
| **Runtime integrity self-check** (`js/integrity.js`) | At boot the app verifies: secure context, **no cross-origin script/style/icon/font**, **no unexpected same-origin script** (the page's script set must be exactly the official five), the strict CSP meta is present **with exactly the official tokens** (duplicate directives parse first-wins, matching browsers — audit R3-PAL-002), and the **SHA-256 hash** (SubtleCrypto) of **every runtime-loaded file — all 63: the 20 `js/*.js` modules, the vendored libraries (`vendor/sql.js` JS + wasm, SortableJS, html2canvas), the vendored stylesheets, the 16 webfonts they load, all 17 icons (incl. `favicon.ico`), `index.html`, `sw.js`, `css/app.css` and `manifest.json`** — matches the embedded baseline. Completeness is enforced structurally: `npm run verify:dist` walks the whole served image and fails if any file lacks a baseline entry. A hash mismatch is **fail-closed**: a full-screen refusal overlay with **no continue button** — the app refuses to run. | Self-hosted trust boundary: the baseline lives *inside* `js/integrity.js`, served by the same host it audits. A hoster who rewrites `js/integrity.js` itself controls the page — no client-side check can defend against that (a tampered file that executes before the check is caught after the fact by the hash leg). The hash leg re-fetches each URL, so it verifies what the server returns for that fetch, not the exact bytes the parser already executed (TOCTOU residual — see SECURITY.md). Once a service worker is installed it also serves those re-fetches, so the `sw.js` entry is verified through the very component it polices — the SW-circularity residual documented in SECURITY.md; the SW is an *offline* layer, not a tamper-protection layer either way. |
| **Service worker cache** | Network-first: on every load the SW re-contacts the host first and falls back to the precached copy when the network fails or the response is bad (non-OK status or a mismatched content-type for the URL's extension). Local file edits show up immediately — a deliberate choice so the hoster stays in control between releases. It is an *offline* layer, **not** a tamper-protection layer: a same-origin response with a plausible content-type is cached and served. Tamper protection comes from the hash baseline above. | The very first load (before install) and every online load still come from the hoster; an installed SW only insulates against the network being unreachable. |

**For users:** if you loaded Ixmiqora Palette from a public URL and saw **no warning and no refusal
overlay**, the copy matches the official build (no external resources, strict CSP, secure context,
script hashes verified). If you saw the red refusal overlay, the copy is **tampered with — do not
use it**; download the official release and run it locally instead. A dismissible warning banner
means the context checks failed (e.g. served over plain HTTP); treat such a site as untrusted too.

## What a deployer MUST do to host safely

If you host Ixmiqora Palette publicly, follow these to remain faithful to the app's privacy posture and
to keep the integrity check silent:

1. **Serve the repository as-is.** Do not add analytics, advertising, telemetry, error-reporting
   (Sentry etc.), CDN script tags, or `<script>`/`<link>` to any external origin. Every resource must
   remain same-origin under `vendor/` and the app's own directories. **Do not modify any file under
   `js/`, `vendor/`, `icons/`, or the runtime files** — `index.html`, `sw.js`, `css/app.css`,
   `manifest.json` — the runtime integrity check hashes each one (all 63 served files, fonts and
   icons included) against the embedded baseline and refuses to run on mismatch. If you need to
   patch a file, also regenerate the baseline with
   `node scripts/gen-integrity.mjs`. **Serve the files byte-exactly** — the baseline hashes the file
   contents with line endings normalized (CRLF/CR → LF, so a Windows-checkout or a hoster that
   normalizes to CRLF does NOT brick the app), but any other byte change — minification,
   "optimization", HTML injectors, CDN rewrites — trips the refusal overlay. Do not add rewrite
   rules that touch the file bodies.
2. **Serve over HTTPS** (or `localhost`). A secure context is required for the service worker to
   register and for the CSP to be enforced; without it the integrity check warns.
3. **Keep the CSP `<meta>` tag** in `index.html` intact. Do not duplicate it with a *relaxed* HTTP
   header. You may add an equivalent-or-stricter header, but never one that adds external hosts.
   Note: `frame-ancestors` is **ignored** by browsers when delivered via a `<meta>` tag (per the CSP
   spec it must be an HTTP response header). To prevent clickjacking of the hosted app, set this
   header on your server:
   ```
   Content-Security-Policy: frame-ancestors 'self'
   X-Frame-Options: SAMEORIGIN        # legacy fallback for older browsers
   ```
   See audit DEFECT S5 — this is the one CSP defense the app cannot ship in its HTML.
4. **Do not inject scripts** via the server (no reverse-proxy script injection, no "free hosting"
   ad banners). Such injection trips the integrity check and betrays users' trust.
5. **Do not modify the consent system.** The opt-in default, granular categories, revoke, and
   ephemeral mode are the core of the privacy behavior.
6. **Keep `vendor/` vendored.** Do not swap a vendored library back to a CDN to "save space" — that
   breaks the air-gapped guarantee and trips the integrity check.

## Recommended deployment patterns

- **Static hosting only.** Any static host (GitHub Pages, Netlify, Vercel, Cloudflare Pages, S3 +
  CloudFront, nginx serving a directory) works. No server runtime is needed or wanted.
- **Build a self-contained app image (`dist/`).** `npm run build` produces a **byte-faithful**
  `dist/` folder — `index.html`, `js/`, `css/`, `vendor/`, `icons/`, `manifest.json` and `sw.js` —
  that you can drop behind any static web server. The app has no build step in the code sense:
  the image is a verbatim copy of the runtime files (the integrity baseline hashes those exact
  bytes, so the build never bundles or transforms them). The build flow:
  ```bash
  npm run build        # scripts/sync-public.mjs stages public/ → vite copies it verbatim into dist/
  npm run verify:dist  # recomputes the integrity baseline over dist/ + asserts the
                       # deploy-critical files exist (js/app.js, vendor/sql.js, sw.js, …)
  npm run preview      # serve dist/ on :3000 to eyeball it
  ```
  Run these checks locally before hosting. Alternatively, just serve the **repository root** — it is
  the identical image.
- **Subresource Integrity (optional, for CDNs you don't control).** The app vendors everything, so
  SRI is not required; if you ever serve the app's own JS from a different path, add `integrity=`
  attributes so a compromised file is rejected.
- **Pin to a release.** Deploy a specific version (e.g. `v1.0.3`) rather than `main`, so users get a
  reviewed snapshot. Tag the version in your notice.
- **Set long-cache headers** for `vendor/` and `js/` (they're content-addressed by filename) and
  `no-cache` for `index.html` so updates roll out promptly.

## What NOT to do

- ❌ Add Google Analytics, Plausible, Fathom, or any tracker — even "privacy-friendly" ones — without
  disclosing and consent-gating them (and note: adding them trips the integrity check).
- ❌ Replace the vendored fonts/icons with Google Fonts / cdnjs links.
- ❌ Wrap the app in an `<iframe>` on a page that injects scripts.
- ❌ Strip `js/consent.js` or `js/integrity.js` to "simplify".
- ❌ Host over plain HTTP on a public domain (service worker won't register; integrity check warns).

## Verifying your own deployment

Run the browser suite against your deployment URL (adjust the `BASE` in each script):

```bash
python3 tests/browser/offline.test.py        # zero external requests + wasm compiles under CSP
python3 tests/browser/consent.test.py        # banner, ephemeral, persistent, revoke
python3 tests/browser/image-integrity.test.py # image flow + NO integrity banner on your clean copy
```

If `image-integrity.test.py` reports an integrity banner or refusal overlay on your clean deployment,
something in your hosting pipeline modified a covered file (`js/`, `vendor/`, `icons/`, `index.html`,
`sw.js`, `css/`, `manifest.json` — any of the 63 served files), injected a cross-origin resource or
stripped the CSP — fix it before going live. You can also verify without a browser:

```bash
npm run build && npm run verify:dist   # recomputes the hash baseline over dist/ — 63/63 must match,
                                      # and every served dist/ file must carry a baseline entry
```
