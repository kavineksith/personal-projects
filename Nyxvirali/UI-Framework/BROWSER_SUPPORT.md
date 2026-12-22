# Browser Support

Nyxvirali UI Framework targets modern evergreen browsers.

## Supported browsers

- Chrome / Edge ≥ 110 (Chromium-based)
- Firefox ≥ 115
- Safari ≥ 16.2 (the framework uses `color-mix()` in some component hover
  states, which Safari only supports from 16.2)
- Mobile Safari (iOS) ≥ 16.2
- Chrome for Android ≥ 110

## Required web platform features

- CSS custom properties (`--var`)
- CSS `grid`, `flexbox`, `clamp()`, `min()` / `max()`, `color-mix()`
- `dialog` element (for dialog components, with a non-native fallback)
- ES2020+ syntax in the runtime

Reduced-motion handling is pure CSS (`@media (prefers-reduced-motion)`); the
runtime JavaScript does not require `IntersectionObserver`, `ResizeObserver` or
`matchMedia`.

The framework does not ship a polyfill bundle.

## Build-time

The build (`npm run build`) requires Node ≥ 18 and Sass ≥ 1.79 (declared as a dev
dependency — the only one). Tests run on plain Node (`node:test` with a fake DOM);
no browser toolchain is required to build or test the framework.

## Optional peer dependency

jQuery ≥ 3.5 is an optional peer dependency. The framework works without it; include it only
if you want the `$.fn.nyxUI()` adapter.

## Not supported

- Internet Explorer (any version)
- Legacy non-evergreen browsers without CSS custom properties
