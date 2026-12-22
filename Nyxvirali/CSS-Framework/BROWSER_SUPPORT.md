# Browser Support

Nyxvirali CSS Framework targets modern evergreen browsers.

## Supported browsers

- Chrome / Edge ≥ 111 (Chromium-based)
- Firefox ≥ 115
- Safari ≥ 16.2
- Mobile Safari (iOS) ≥ 16.2
- Chrome for Android ≥ 111

> The Chromium (≥ 111) and Safari (≥ 16.2) floors are set by the 17 unguarded
> `color-mix()` declarations in the shipped CSS (button hover tints, focus
> rings): `color-mix()` is not available in Chrome 110 or Safari 16.0–16.1, and
> on those browsers the affected declarations are dropped by the parser.
> Firefox has shipped `color-mix()` since 113, so its ≥ 115 floor is unaffected.

> **Progressive enhancement above the floors:** the two `text-wrap` levels are
> shipped unguarded as graceful enhancements — `text-wrap: pretty` on
> paragraphs and `.xvrl-text-wrap-pretty` (Chrome ≥ 125 / Firefox ≥ 130 /
> Safari ≥ 18.2), and `text-wrap: balance` on headings and
> `.xvrl-text-wrap-balance` (Chrome ≥ 114 / Firefox ≥ 121 / Safari ≥ 17.4).
> On floor browsers both properties are ignored and text wraps normally
> (`text-wrap: wrap` / `.xvrl-text-wrap-nowrap` are the explicit controls);
> nothing in the layout depends on either level.

## Required web platform features

- CSS custom properties (`--var`)
- CSS cascade layers (`@layer`)
- CSS `grid`, `flexbox`, `clamp()`, `min()` / `max()`
- CSS container queries (for the container-queries plugin)
- `dialog` element (for modal components, with a fallback)
- `IntersectionObserver` (for scrollspy)
- `ResizeObserver` (for responsive components)
- `matchMedia` and `prefers-reduced-motion` / `prefers-color-scheme`
- ES2020+ syntax in the runtime

The framework does not ship a polyfill bundle. Browsers without cascade-layer support will
still render the rules (layers are gracefully ignored), but specificity ordering will differ.

## Build-time

The build (`scripts/build.mjs`) requires Node `^22.22.3 || ^24.15.0 || >=26.0`
(matching the `engines` field in `package.json`; the build toolchain — cssnano 10,
postcss-calc 11 — needs at least Node 22) and Sass ≥ 1.79 (declared as a peer
dependency). Autoprefixer and cssnano run over the compiled CSS; prefixing
targets come from the `browserslist` field in `package.json`.

## Not supported

- Internet Explorer (any version)
- Legacy non-evergreen browsers without CSS custom properties

If you need to support older browsers, transpile and prefix the compiled CSS yourself; no
support is provided for legacy environments.
