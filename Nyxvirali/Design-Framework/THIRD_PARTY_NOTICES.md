# Third-Party Notices — Nyxvirali Design Framework

**Package:** `nyxvirali-design-framework`

## Runtime dependencies (framework core)

**None.** The framework core — `dist/nyxvirali-design.css`, `dist/nyxvirali-design.min.css`,
`dist/nyxvirali-design.jit.css`, and the JavaScript runtime `js/nyxvirali-design.js` (plus its
`nyxvirali-design.min.js` / `nyxvirali-design.bundle.js` builds) — has **zero third-party
runtime dependencies**. The runtime imports two sibling helpers
(`js/position.js` and `js/_instances.js`, both MIT, part of this project) and nothing else.

## Optional demo companion libraries

The repository ships an **optional** set of third-party libraries under
`vendor/` that the **component showcase demo** (`demo/index.html`) loads to
demonstrate interop with popular libraries. They are loaded **only** when the
demo opts in via `window.NYXVIRALI_DEMO_VENDOR = true` and the opt-in loader
`demo/vendor-loader.js`. They are **not required** to use Nyxvirali Design Framework, are not
imported by the framework core, and are not loaded by any application that
embeds the framework.

| Library | Version | Copyright | License | Source |
| --- | --- | --- | --- | --- |
| jQuery | 3.7.1 | OpenJS Foundation and other contributors | MIT | <https://jquery.com/> |
| anime.js | 3.2.2 | Julian Garnier | MIT | <https://animejs.com/> |
| animate.css | 4.1.1 | Daniel Eden | MIT | <https://animate.style/> |

The full MIT license notice is retained at the top of each vendored file
(`vendor/jquery.min.js`, `vendor/anime.min.js`, `vendor/animate.min.css`).
The vendored builds are byte-identical to the official releases (verified
2026-12-21); sha256 for re-verification:

- `vendor/jquery.min.js` — `fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a` (jquery-3.7.1.min.js)
- `vendor/anime.min.js` — `bceef94f964481f7680d95e7fbbe5a8c20d3945a926a754874898a578db7c7ab` (anime.js v3.2.2)
- `vendor/animate.min.css` — `5fbaeb9f8e25d7e0143bae61d4b1802c16ce7390b96ceb2d498b0d96ff4c853f` (animate.css 4.1.1)

## Build and development tooling

Nyxvirali Design Framework is built with Sass, Terser and Stylelint. These run only on the
maintainer's machine and are **not** included in the distributed package. See
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for the full license
texts of all build/dev dependencies.

## License

Nyxvirali Design Framework itself is licensed under the MIT License — see [LICENSE](LICENSE)
and [NOTICE.md](NOTICE.md).

Copyright (c) 2024–2026 Kavin Eksith (@kavineksith).
