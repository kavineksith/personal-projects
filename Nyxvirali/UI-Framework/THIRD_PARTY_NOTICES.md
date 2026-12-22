# Third-Party Notices — Nyxvirali UI Framework

**Package:** `nyxvirali-ui-framework`

## Runtime dependencies

The shipped CSS (`dist/css/*.css`) and the JavaScript runtime
(`src/js/*.js`) have **zero required third-party runtime dependencies**. The
JavaScript is authored as ES modules with no imports outside the framework's
own `src/js/` tree.

## Optional peer dependency: jQuery

Nyxvirali UI Framework ships an **optional** jQuery adapter at
`src/js/adapters/jquery.js` (`installJQueryAdapter($)`). It is opt-in: an
integrating application that wants the `$.fn.nyxUI` convenience must load
jQuery **itself** and call the adapter. Nyxvirali UI Framework does **not** bundle jQuery
and does **not** load it automatically. jQuery is declared in `package.json`
as an **optional** `peerDependency` (`jquery >= 3.5.0`).

| Library | Version | Copyright | License | Source |
| --- | --- | --- | --- | --- |
| jQuery | >= 3.5.0 (optional peer) | OpenJS Foundation and other contributors | MIT | <https://jquery.com/> |

Applications that do not use the jQuery adapter do not need jQuery at all.

## Build and development tooling

Nyxvirali UI Framework is built with Sass and tested with its plain-Node test
suite (`node:test` against a fake DOM). These run only on the maintainer's
machine and are **not** included in the distributed package. See
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for the dependency table of
all build/dev dependencies.

## License

Nyxvirali UI Framework itself is licensed under the MIT License — see [LICENSE](LICENSE).

Copyright (c) 2024–2026 Kavin Eksith (@kavineksith).
