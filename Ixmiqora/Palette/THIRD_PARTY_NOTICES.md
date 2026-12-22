# Third-Party Notices — Ixmiqora Palette

**Package:** `ixmiqora-palette`

Ixmiqora Palette is **offline-first and fully air-gapped**: every runtime third-party library is
**vendored locally** under `vendor/`. No CDN request is ever made at runtime; the CSP
(`connect-src 'self'`) makes a cross-origin request impossible. Once the service worker has
installed, the app functions fully offline — on an online machine it only ever revalidates its own
same-origin files (the network-first service worker and the boot-time integrity self-check); no
data is sent anywhere.

## Runtime dependencies (all vendored under `vendor/`)

| Library        | Version    | Copyright                                           | License                                                 | Source                                    | Used for                                        |
| -------------- | ---------- | --------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------- |
| sql.js         | 1.10.2 (SQLite 3.45.0) | Ophir LOJKINE (sql.js) + SQLite Consortium (SQLite) | MIT (sql.js) / public-domain (SQLite)                   | <https://github.com/sql-js/sql.js>        | SQLite-in-the-browser persistence (WebAssembly) |
| SortableJS     | 1.15.x     | Rubén V. P.                                         | MIT                                                     | <https://github.com/SortableJS/Sortable>  | drag-to-reorder projects, palettes, colors      |
| html2canvas    | 1.4.x      | Niklas von Hertzen                                  | MIT                                                     | <https://github.com/niklasvh/html2canvas> | export the palette panel as a PNG image         |
| Font Awesome   | 6.x (Free) | Fonticons, Inc.                                     | Font Awesome Free License (icons: CC BY 4.0, code: MIT) | <https://fontawesome.com/>                | UI icons (toolbar, buttons)                     |
| Inter          | —          | Rasmus Andersson                                    | SIL Open Font License 1.1                               | <https://rsms.me/inter/>                  | UI body typeface                                |
| JetBrains Mono | —          | JetBrains                                           | SIL Open Font License 1.1                               | <https://www.jetbrains.com/lp/mono/>      | hex/code display typeface                       |

Each vendored file retains its original license notice where one is required. The Font Awesome
`LICENSE.txt` and the OFL notices for the fonts are kept alongside the files under `vendor/`.

## Build and development tooling (not shipped)

| Tool     | Purpose                                                        | License     |
| -------- | -------------------------------------------------------------- | ----------- |
| Node.js  | test runner (`node --test`), dev server host                   | MIT         |
| Vite     | localhost dev server + app-image build (`npm run dev`/`build`) | MIT         |
| Python 3 | browser E2E test driver (`tests/browser/*.py`)                 | PSF License |
| Pillow   | icon generation (`scripts/gen_icons.py`)                       | MIT         |

These run only on the developer's machine and are **not** included in the distributed app image.

## License of Ixmiqora Palette itself

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 Kavin Eksith (@kavineksith).
