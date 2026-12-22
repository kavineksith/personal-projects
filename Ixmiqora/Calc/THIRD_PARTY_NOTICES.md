# Third-Party Notices — Ixmiqora Calc

**Package:** `ixmiqora-calc`

Ixmiqora Calc is **offline-first and fully air-gapped**: every runtime third-party library is
**vendored locally** under `vendor/`. No CDN request is ever made at runtime. The app makes
**no network requests** of any kind after the first load.

## Runtime dependencies (all vendored under `vendor/`)

| Library | Version | Copyright | License | Source | Used for |
| --- | --- | --- | --- | --- | --- |
| jQuery | 3.7.1 | OpenJS Foundation and other contributors | MIT | <https://jquery.com/> | the entire UI layer (DOM, events, AJAX — though no AJAX is used) |
| Bootstrap Icons | 1.13.2 | The Bootstrap Authors | MIT | <https://icons.getbootstrap.com/> | icon set (WOFF2/WOFF fonts served locally) |
| sql.js | 1.17.x | Ophir LOJKINE (sql.js) + SQLite Consortium (SQLite) | MIT (sql.js) / public-domain (SQLite) | <https://github.com/sql-js/sql.js> | SQLite-in-the-browser history & settings persistence (WebAssembly) |
| animate.css | 4.1.1 | Daniel Eden | MIT | <https://animate.style/> | panel and toast entrance animations |
| anime.js | 3.2.2 | Julian Garnier | MIT | <https://animejs.com/> | motion / micro-interactions |
| decimal.js | 10.x | MikeMcl | MIT | <https://github.com/MikeMcl/decimal.js/> | arbitrary-precision arithmetic in the math engine |

Each vendored file retains its original license notice. The MIT license texts are kept alongside
the files under `vendor/`.

## Build and development tooling (not shipped)

| Tool | Purpose | License |
| --- | --- | --- |
| Node.js | test runner, build host | MIT |
| TypeScript | type-checking (`tsc --noEmit`) | Apache 2.0 |
| esbuild | JS bundling (`tools/build.mjs`) | MIT |
| Sass | SCSS → CSS compilation | MIT |
| Vitest | unit test runner (290 tests) | MIT |
| Vite | localhost dev server (`npm run dev`) | MIT |
| @types/jquery | jQuery TypeScript definitions | MIT |

These run only on the developer's machine and are **not** included in the distributed app image.

## License of Ixmiqora Calc itself

MIT — see [LICENSE](LICENSE). Copyright (c) 2024-2026 Kavin Eksith (@kavineksith).
