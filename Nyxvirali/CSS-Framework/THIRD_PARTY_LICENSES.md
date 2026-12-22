# Third-Party Licenses — Nyxvirali CSS

**Package:** `nyxvirali-css-framework` (display name **Nyxvirali CSS**)
**Version:** 1.0.2
**Last updated:** 2026-12-13

> **The runtime deliverable (`dist/*.css`, `js/*.js`) has ZERO third-party
> dependencies.** Everything listed below is a **build-time or test-time tool**
> that runs on the maintainer's machine and is **not** included in the
> distributed archive. None of these tools execute in the end user's browser.

## Build and test dependencies

| Name | Version range | License | Purpose | Ships in `dist/`? |
| --- | --- | --- | --- | --- |
| [sass](https://github.com/sass/dart-sass) | ^1.83.0 | MIT | Sass → CSS compiler | No |
| [postcss](https://postcss.org/) | ^8.4.49 | MIT | CSS transformer host | No |
| [autoprefixer](https://github.com/postcss/autoprefixer) | ^10.4.20 | MIT | Vendor-prefix automation | No |
| [cssnano](https://cssnano.co/) | ^7.0.6 | MIT | CSS minifier | No |
| [purgecss](https://purgecss.com/) | ^6.0.0 | ISC | Unused-CSS removal (purged build) | No |
| [playwright](https://playwright.dev/) | ^1.65.2 | Apache-2.0 | Browser automation (tests) | No |

## Runtime dependencies

**None.** `dist/nyxvirali.css` and `js/nyxvirali.js` depend on nothing but a
standards-compliant browser. No `require`/`import` of third-party code, no CDN
calls, no externally-loaded fonts.

## License texts

The full MIT, ISC and Apache-2.0 license texts are available at the linked
project repositories. In summary:

- **MIT** (sass, postcss, autoprefixer, cssnano) — permissive; use, modify,
  distribute and sublicense with attribution.
- **ISC** (purgecss) — permissive; functionally equivalent to MIT.
- **Apache-2.0** (playwright) — permissive with an explicit patent grant.

## Data collection by third parties

None of the build/test dependencies collect or transmit data when used to
build or test Nyxvirali CSS. They run locally on the maintainer's machine.
Playwright downloads browser binaries from Microsoft's CDN during one-time
developer setup (`npx playwright install`); this is a developer action, not a
runtime behavior, and nothing is shipped to end users.

## Attribution

This notice satisfies the attribution requirements of the MIT, ISC and
Apache-2.0 licenses for the build/test dependencies above. Nyxvirali CSS itself
is MIT-licensed — see [LICENSE](LICENSE).
