# Third-Party Licenses — Nyxvirali Design Framework

**Package:** `nyxvirali-design-framework` (display name **Nyxvirali Design Framework**)
**Version:** 1.0.8
**Last updated:** 2026-12-21

## Runtime deliverable (zero third-party dependencies)

The framework core — `dist/nyxvirali-design.css`, `dist/nyxvirali-design.min.css`,
`dist/nyxvirali-design.jit.css`, and the JavaScript runtime `js/nyxvirali-design.js` (plus its
`nyxvirali-design.min.js` / `nyxvirali-design.bundle.js` builds) — has **ZERO third-party
runtime dependencies**. The runtime imports two sibling helpers
(`js/position.js` and `js/_instances.js`, both MIT, part of this project) and nothing else. End-user
applications that embed Nyxvirali Design Framework need nothing else from npm or any CDN.

## Optional demo companion libraries

The repository ships an **optional** set of third-party libraries under
`vendor/` that the **component showcase demo** (`demo/index.html`) loads to
demonstrate interop with popular libraries. They are loaded **only** when the
demo opts in via `window.NYXVIRALI_DEMO_VENDOR = true` and the opt-in loader
`demo/vendor-loader.js`. **They are not required to use Nyxvirali Design Framework, are not
imported by the framework core, and are not loaded by any application that
embeds the framework.**

| Library | Version | License | Copyright holder | Loaded by | Purpose in demo |
| --- | --- | --- | --- | --- | --- |
| [jQuery](https://jquery.com/) | 3.7.1 | MIT | OpenJS Foundation and other contributors | demo only | optional `$.fn` bridge demonstration |
| [anime.js](https://animejs.com/) | 3.2.2 | MIT | Julian Garnier | demo only | optional entrance animations |
| [animate.css](https://animate.style/) | 4.1.1 | MIT | Daniel Eden | demo only | optional CSS animation classes |

The full license texts are retained at the top of each vendored file
(`vendor/jquery.min.js`, `vendor/anime.min.js`, `vendor/animate.min.css`).

## Build and development dependencies (not shipped)

| Name | Version range | License | Purpose | Ships in `dist/`? |
| --- | --- | --- | --- | --- |
| [sass](https://github.com/sass/dart-sass) | ^1.80.0 | MIT | Sass → CSS compiler | No |
| [terser](https://github.com/terser/terser) | ^5.30.0 | BSD-2-Clause | JS minifier | No |
| [stylelint](https://github.com/stylelint/stylelint) | ^16.0.0 | MIT | SCSS/CSS linter | No |
| [stylelint-config-standard-scss](https://github.com/stylelint/stylelint-config-standard-scss) | ^13.0.0 | ISC | stylelint config preset | No |

These run only on the maintainer's machine; none of them or their transitive
dependencies are bundled into any file under `dist/` or `js/`.

## Data collection by third parties

None of the dependencies listed above collect or transmit data when used to
build this framework. The runtime deliverable contains no code from any
build/dev dependency, and the optional demo companion libraries run only
inside the local demo page — they make no network requests beyond the
initial local `<script>`/`<link>` load.

## Attribution

This notice satisfies the attribution requirements of the MIT, BSD-2-Clause
and ISC licenses. Nyxvirali Design Framework itself is MIT-licensed — see [LICENSE](LICENSE)
and [NOTICE.md](NOTICE.md).
