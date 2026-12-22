# Browser Support

Nyxvirali Design Framework targets modern evergreen browsers.

## Supported browsers

- Chrome / Edge ≥ 117 (Chromium-based — subgrid shipped in Chrome 117)
- Firefox ≥ 121 (`:has()` shipped in Firefox 121)
- Safari ≥ 16.2 (`color-mix()` — used unguarded for soft variants and hover tints — shipped in Safari 16.2)
- Mobile Safari (iOS) ≥ 16.2
- Chrome for Android ≥ 117

## Required web platform features

- CSS custom properties (`--var`)
- CSS cascade layers (`@layer`)
- CSS `grid`, `flexbox`, `clamp()`, `min()` / `max()`
- CSS container queries (for the container-queries plugin)
- `IntersectionObserver` (for scroll-aware components)
- `ResizeObserver` (for responsive components)
- `matchMedia` and `prefers-reduced-motion` / `prefers-color-scheme`
- ES2020+ syntax in the runtime

The framework does not ship a polyfill bundle. Browsers without cascade-layer support will
still render the rules (layers are gracefully ignored), but specificity ordering will differ.

## Build-time

The build (`npm run build`, `npm run build:jit`, `npm test`) requires
Node ≥ 20.19 — the sass dev dependency needs Node's `require(esm)`
support (its chokidar dependency is ESM-only), which shipped in
Node 20.19. Sass ≥ 1.79 is declared as a peer dependency. The shipped
package itself has zero runtime dependencies and runs on Node ≥ 18
(`engines`). Terser and Stylelint run over the JS and SCSS respectively.

## Optional vendored libraries

The `vendor/` directory ships minified builds of jQuery, Animate.css and anime.js for the
demo page. These are third-party libraries with their own licenses (see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)); the framework runtime itself has zero
runtime dependencies.

## Not supported

- Internet Explorer (any version)
- Legacy non-evergreen browsers without CSS custom properties
