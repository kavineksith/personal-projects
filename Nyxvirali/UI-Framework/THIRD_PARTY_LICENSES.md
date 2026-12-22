# Third-Party Licenses — Nyxvirali UI Framework

**Package:** `nyxvirali-ui-framework`
**Version:** 1.0.8
**Last updated:** 2026-12-22

## Runtime dependencies

The shipped CSS (`dist/css/*.css`) and the JavaScript runtime
(`src/js/*.js`) have **ZERO required third-party runtime dependencies**. The
JavaScript is authored as ES modules with no imports outside the framework's
own `src/js/` tree.

### Optional peer dependency: jQuery

Nyxvirali UI Framework ships an **optional** jQuery adapter at
`src/js/adapters/jquery.js` (`installJQueryAdapter($)`). It is opt-in: an
integrating application that wants the `$.fn.nyxUI` convenience must load
jQuery **itself** and call the adapter. Nyxvirali UI Framework does **not** bundle jQuery
and does **not** load it automatically. jQuery is declared in
`package.json` as an **optional** `peerDependency` (`jquery >= 3.5.0`).

| Library | Version range | License | Copyright holder | Required? | Bundled? |
| --- | --- | --- | --- | --- | --- |
| [jQuery](https://jquery.com/) | `>= 3.5.0` (optional peer) | MIT | OpenJS Foundation and other contributors | No (optional adapter only) | No |

Applications that do not use the jQuery adapter do not need jQuery at all.

## Build and test dependencies (not shipped)

| Name | Version range | License | Purpose | Ships in `dist/`? |
| --- | --- | --- | --- | --- |
| [sass](https://github.com/sass/dart-sass) | ^1.83.0 | MIT | Sass → CSS compiler | No |

`sass` is the only dev dependency. The JavaScript test suite is plain Node
(`node:test`) with a fake DOM — no browser automation, accessibility auditor or
image-diffing package is used. It is only part of the optional local development toolchain; it is not required to
use the included compiled files.

For accuracy about the development lockfile (`package-lock.json`): it carries
exactly one install script, on an optional transitive package —
`@parcel/watcher` (v2.6.0, declared `"dev": true` and `"optional": true`),
the optional native file-watcher behind `sass --watch` (a transitive
dependency of `sass`, via chokidar). Its `install` script compiles a local
native binding or falls back to the package's pure-JS implementation; it is
registry-published and `npm audit`-clean. It is a **dev-only** build tool
dependency: the shipped package has zero runtime dependencies and does not
ship `node_modules`, so this install script never executes for consumers.

## Data collection by third parties

None of the above dependencies collect or transmit data when used to build or
test Nyxvirali UI Framework. They execute locally on the maintainer's machine;
no network download is part of the developer setup.

## Attribution

Nyxvirali UI Framework itself is MIT-licensed — see [LICENSE](LICENSE). This notice
satisfies the attribution requirements of the MIT license for the build/test
dependency and the optional jQuery peer dependency listed above.

Report security issues via private GitHub security advisories
(see [SECURITY.md](SECURITY.md)).
