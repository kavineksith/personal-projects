# Architecture

v2.0 in one picture:

```
index.html ── vendor/ (jQuery, Bootstrap Icons, sql.js, animate.css, anime.js)
   │
   ├── head: theme restore BEFORE first paint (inline, no flash)
   │
assets/js/app.js ── one single IIFE bundle of:
   │
   ├── engine/          pure TS math engine (v1.x, unchanged)
   │     tokenizer → parser → AST → evaluator (Decimal.js + BigInt)
   │
   ├── src/ts/
   │     core/            db.ts (sql.js + schema) · repos (history, themes,
   │     │                settings, recovery, images) · validation.ts (zod-free
   │     │                schema layer) · consent.ts · notices.ts · theme-vars.ts
   │     │
   │     calc/state.ts     the calculator state machine — the v1.x reducer
   │     │                as pure functions (dispatch + subscribe)
   │     │
   │     stores.ts        observable stores: consent → settings → calc → themes
   │     │
   │     audio.ts          WebAudio beeps + speechSynthesis TTS
   │     keyboard.ts       global shortcuts (v1.x keys + Alt-app keys)
   │     │
   │     ui/              jQuery components (dialog/sheet, select, accordion,
   │                      tabs, tooltips, toasts) + the calculator, display,
   │                      keypads, advanced, history, settings, themes,
   │                      consent banner
   │     │
   │     app.ts           boot: consent → settings → calc → render → sql.js DB
   │                      → recovery restore → SW registration
   │
   └── src/sass/        the design system (tokens, scaling, components, a11y,
                          responsive) → assets/css/main.css (Dart Sass)

sw.js                service worker: 28 precached assets, offline-first
manifest.webmanifest PWA manifest
```

## Data flow

1. **Boot** — the inline head script re-applies the cached theme CSS variables
   before first paint. `app.ts` boots synchronously with defaults (calculator
   usable immediately), then `initSqlJs` loads the WASM engine, the persisted
   SQLite bytes come back from IndexedDB, the five tables are ensured, and
   themes/settings/recovery load from the database.
2. **Input** — every calculator action goes through `reduceCalc` (a pure
   function, unit-tested). Subscribers react: the display re-renders,
   sounds/TTS fire on the evaluated state (UI-02), the live region announces
   channel gets the result, the history repository stores the entry (gated by
   consent + settings), and the recovery snapshot is written (400ms local /
   2.5s DB debounce, SEC-05 cadence).
3. **Persistence** — the sql.js database is the single source of truth;
   every write schedules a debounced full export (`db.export()`) back into
   IndexedDB (localStorage fallback for small databases). A corrupted store
   degrades to a fresh schema with a toast — never a blank page.

## Key decisions

| Decision | Rationale |
| --- | --- |
| jQuery instead of React | the requested stack; a stateful app this size fits comfortably in ~200 lines of store code + declarative templates |
| sql.js + IndexedDB | the requested stack: a real SQLite (same schema as the v1.x Prisma server) with the browser's native large-blob storage — 50MB image quota would not fit localStorage |
| Validation layer instead of Zod | no server to lean on; the layer reproduces zod semantics (strip-mode, defaults, optional/required) and is pinned by contract tests |
| em/rem/vh/vw scaling root | the whole UI scales with any screen while desktop stays pixel-identical to v1.x;   touch targets keep a 44px floor (WCAG 2.5.5) |
| Alt-prefixed app shortcuts | bare letters collide with expression typing (v1.x already claimed p/e/m); Alt+<key> never does |
| Offline-first service worker | with a local database there is no reason to hit the network — the app is faster and truly installable |
| decimal.js vendored + aliased | the engine's single external dependency resolves to the same file in tests (vitest alias) and in the browser bundle (esbuild alias) |

## Security model (static app)

- **CSP** `default-src 'self'` + `'wasm-unsafe-eval'` (sql.js) — no
  inline scripts, no CDNs, no connect-src beyond self. See `tools/serve.mjs`
  for the reference header set (nginx/Caddy copies in INSTALLATION.md).
- **No server** — the v1.x attack surface (API routes, rate limits, file
  uploads, path traversal) simply no longer exists. The remaining surfaces
  are client-side and still guarded: theme import is schema-validated JSON
  (never executed), images are magic-byte checked + quota-capped, all SQL is
  parameterized, all user strings are HTML-escaped (`esc()`).
- **Consent enforcement** — the three persistence surfaces (preferences,
  history, backgrounds) are gated at every write site, not just the UI.

## Where things live

| Concern | File |
| --- | --- |
| Math engine | `engine/` (v1.x code, unchanged) |
| State machine | `src/ts/calc/state.ts` |
| Database schema + persistence | `src/ts/core/db.ts` |
| Service rules (themes/history/images…) | `src/ts/core/repo-*.ts` |
| Validation schemas | `src/ts/core/validation.ts` |
| Consent engine (10 regimes) | `src/ts/core/consent.ts` |
| Design tokens / scaling | `src/sass/_tokens.scss`, `_scaling.scss` |
| Security headers | `tools/serve.mjs` |
| Service worker + precache | `sw.js` |
