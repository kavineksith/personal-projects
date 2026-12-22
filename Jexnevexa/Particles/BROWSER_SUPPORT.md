# Browser Support

Jexnevexa Particles targets modern evergreen browsers and has **zero runtime dependencies**.

## Supported browsers

- Chrome / Edge ≥ 90 (Chromium-based)
- Firefox ≥ 90
- Safari ≥ 15
- Mobile Safari (iOS) ≥ 15
- Chrome for Android ≥ 90

## Required web platform features

- `Canvas 2D` API (`CanvasRenderingContext2D`) and `Path2D`
- `requestAnimationFrame`
- `matchMedia` and the `prefers-reduced-motion` media query
- `document.visibilityState` / `visibilitychange` (for hidden-tab pausing)
- Pointer events (`pointermove`, `pointerdown`, `pointerup`, `pointercancel`)
- ES2017+ syntax (the source is shipped as-is, without transpilation)

All of the above are available in every supported browser. The library does not ship a
polyfill bundle.

## Progressively enhanced (optional)

- `ResizeObserver` — used to follow container-size changes. **Not required:**
  without it the library automatically falls back to a `window` `resize`
  listener. 
- `IntersectionObserver` — used to pause when the canvas scrolls off-screen.
  Without it the field keeps running; hidden-tab pausing still works via
  `visibilitychange`.

## Node.js

The library is a browser library. Node is used only for the build (`build.mjs`) and the
test suite (`node --test`). Tests require Node ≥ 18.

## Not supported

- Internet Explorer (any version)
- Legacy non-evergreen browsers without `requestAnimationFrame` or `matchMedia`

If you need to support older browsers, transpile the ESM source yourself; no support is
provided for legacy environments.
