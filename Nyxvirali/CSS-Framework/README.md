# Nyxvirali CSS

**Modern. Responsive. Scalable.** — a modular Sass-first framework combining responsive component styles with a configurable, content-scanned utility system.

Nyxvirali CSS continues the component conventions of the earlier Nyxvirali CSS source. The existing `xvrl-` class prefix, `Nyxvirali` JavaScript global/API and `data-nyxvirali-*` attributes remain compatible — these are documented legacy public API namespaces, not defects. The project is maintained as part of this personal-projects repository.

---


## Installation

Download and extract the [personal-projects repository ZIP](https://github.com/kavineksith/personal-projects/archive/refs/heads/main.zip), then open `Nyxvirali/CSS-Framework/`.

Use the included compiled files directly from your HTML:

```html
<link rel="stylesheet" href="./dist/nyxvirali.min.css" />
<script type="module" src="./js/nyxvirali.js"></script>
```

Initialize the JavaScript runtime locally when needed:

```html
<script type="module">
  import { init } from "./js/nyxvirali.js";
  init();
</script>
```

The compiled CSS, JavaScript, and assets are included in the repository. Normal use relies only on the files included in this repository.

## Accessibility

Nyxvirali CSS targets **WCAG 2.2 Level AA** conformance:

- **Keyboard navigation** — every JS-driven component (modal, dropdown, tabs, accordion, offcanvas, popover, combobox, tree, carousel, color-mode) is fully operable from the keyboard. Focus is trapped inside dialogs and restored to the invoking element on close.
- **Focus management** — every interactive element shows a visible `:focus-visible` ring (2px outline + 2px offset), preserved under `forced-colors` mode.
- **Reduced motion** — `@media (prefers-reduced-motion: reduce)` collapses transitions to 0ms and disables animations.
- **Forced colors** — `@media (forced-colors: active)` preserves outlines and renders visible borders so the UI is legible in Windows High Contrast mode.
- **Touch targets** — interactive controls meet a minimum 2.75rem (44px at the 16px default) on coarse pointers; the minimum is itself a fluid `clamp()` so it scales with the user's root font size.
- **Semantic HTML & ARIA** — native semantics first (`<dialog>`, `<details>`, `<button>`, `<nav>`, `<main>`); ARIA only where native semantics are insufficient (`aria-expanded`, `aria-selected`, `aria-current`, `role="tree"`, etc.).
- **Color contrast** — every text token, control state and focus indicator is computed to meet 1.4.3 (≥ 4.5:1 normal text) and 1.4.11 (≥ 3:1 UI components) in both light and dark themes.

See [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md) for the component-by-component reference.

## Responsive & fluid typography

Nyxvirali CSS never overrides the user's browser font-size preference. The strategy:

- **`:root { font-size: 100%; }`** — the root inherits the user's chosen size. Never `16px`, never `62.5%`.
- **Fluid font sizes via `clamp()`** — every display/heading/body font-size token is `clamp(min, preferred, max)` where `preferred` interpolates with `vw`, so text scales smoothly between the min and max viewport widths without jumping at breakpoints.
- **Spacing in `rem`** — paddings, margins, gaps, grid gutters and control heights are in `rem` (or `em` when they should scale with the element's own font size), so they grow proportionally when the user raises their font size.
- **Breakpoints in `em`** — `@media (min-width: …)` queries use `em` values (relative to the user's root font size). A user on a 24px root font hits the mobile layout at the same window pixel width as a 16px user, instead of being locked into the desktop layout. This is the single most important accessibility fix in the framework.
- **Borders, shadows and transforms stay in `px`** — 1px and 2px border widths, shadow offsets/blurs and pixel-stepped transforms are intentionally pixel-crisp; they should not blur when the user zooms.

The result: an end user who sets their browser default to 24px gets proportionally larger text, spacing and controls, and the layout reflows at the correct width — with no integrator action required.

## Internationalization & RTL

Nyxvirali CSS uses **CSS logical properties** throughout (`margin-inline`, `padding-inline`, `inset-inline`, `border-inline-*`, `border-block-*`, `border-start-*-radius`, `border-end-*-radius`). Setting `dir="rtl"` on `<html>` (or any ancestor) reflows every component correctly with no override sheet. The optional `dist/nyxvirali.rtl.css` add-on flips the few intentionally-physical affordances (carousel chevrons, off-canvas slide direction).

Verified RTL scripts: Arabic, Hebrew, Persian (Farsi), Urdu. UTF-8 throughout; no hardcoded locale strings in the runtime JS; date and number formatting left to the integrator (the `xvrl-datepicker` uses the native `<input type="date">`, which the browser localizes per the user's locale).

## Browser support

Targeted via [browserslist](https://browsersl.ist/): `> 0.5%, last 2 versions, not dead`.

Supported:

- Chrome, Edge, Firefox, Safari, Opera (current and previous major version).
- Mobile: iOS Safari, Android Chrome.
- The native `<dialog>` element (used by modal/offcanvas/popover) requires Chrome 37+, Edge 79+, Firefox 98+, Safari 15.4+; older browsers ignore the JS enhancement and the components render as styled, non-modal elements.

**Not supported:** Internet Explorer 11 and any browser outside the browserslist target. No polyfills are shipped.

## Demo

Open **[`demo/index.html`](demo/index.html)** directly in any browser (no server required — it loads from `file://`). The demo is a single self-contained page covering **every** NYXVIRALI component — buttons, button-group, accordion, alert, avatar, badge, breadcrumb, card, carousel, chip, close, color-mode, combobox, datepicker, dropdown, floating labels, form controls, list, modal, nav, navbar, offcanvas, pagination, placeholder, popover, progress, skeleton, table, tabs, toast, tooltip and tree — all live and interactive. It also demonstrates the fluid-typography strategy with a live root-font-size slider, an RTL toggle, and a color-mode switcher.

## Quick start

```html
<link rel="stylesheet" href="dist/nyxvirali.css" />
```

For production use the minified (`dist/nyxvirali.min.css`), JIT (`dist/nyxvirali.jit.min.css`) or PurgeCSS (`dist/nyxvirali.purged.css`) build.

```scss
@use "./scss/nyxvirali";
```

Compile with Dart Sass and the `node_modules` load path.

```html
<div class="xvrl-container xvrl-py-6">
  <div class="xvrl-card">
    <div class="xvrl-card__body">
      <h1 class="xvrl-fs-3xl">Hello, Nyxvirali</h1>
      <button class="xvrl-btn">Continue</button>
    </div>
  </div>
</div>
```

## Features

- **Sass-first modular source** — base, layout, components, forms, utilities
- **Responsive component and utility layers** with a configurable utility API
- **Light/dark token sets** and RTL-aware logical properties
- **Full, JIT and PurgeCSS build paths** — ship the whole framework or a content-scanned subset
- **JavaScript interactions** with native `<dialog>`-based overlays (modal, offcanvas, toast, dropdown, combobox, tabs, accordion, popover)
- **WCAG contrast engineering** — computed contrast audits for every text, control, state and focus indicator in light and dark themes
- **Cross-engine parity** — the coverage matrix and cross-engine checks run on Chromium and Firefox

## Documentation

Markdown sources (readable on any file host):

- [`docs/README.md`](docs/README.md) — documentation index and quick start
- [`docs/GETTING-STARTED.md`](docs/GETTING-STARTED.md) — setup and first build
- [`docs/THEMING.md`](docs/THEMING.md) — design tokens and themes
- [`docs/LAYOUT.md`](docs/LAYOUT.md) — containers, grid, stack, cluster, switcher
- [`docs/UTILITIES.md`](docs/UTILITIES.md) — complete utility class reference
- [`docs/COMPONENTS.md`](docs/COMPONENTS.md) — components with live examples
- [`docs/FORMS.md`](docs/FORMS.md) — form controls and validation states
- [`docs/JAVASCRIPT.md`](docs/JAVASCRIPT.md) — the JS runtime and `data-nyxvirali-*` API
- [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) — accessibility and browser support
- [`docs/DESIGN-PRINCIPLES.md`](docs/DESIGN-PRINCIPLES.md) — the design-system rules
- [`docs/MIGRATION.md`](docs/MIGRATION.md) — migration and compatibility
- [`docs/FAQ.md`](docs/FAQ.md) — frequently asked questions

See `nyxvirali.config.mjs` for content scanning and safelist configuration.

## Optional development

The included `dist/` files are ready to use. Build and test scripts are for source maintenance and require the development tools listed in `package.json` to be available locally.

```bash
npm run build          # full + minified + RTL
npm run build:jit      # content-scanned JIT build
npm run build:purged   # full build + PurgeCSS
npm run check          # node --check on every JS module and script
npm test               # node:test — 35 tests
node scripts/contrast-audit.mjs   # 32 WCAG contrast checks
```

Browser checks (`visual-check`, `functional-check`, `extended-check`, `matrix-check`, `cross-engine-check`) require Playwright browsers. Each suite starts its own throwaway HTTP server on an OS-assigned port, rooted at the tree it is validating — no external server is needed, and a stale server on any fixed port can no longer serve a different checkout to the suites. If a browser binary is unavailable, the suite exits non-zero; pass `--allow-skip` to permit the skip in dev environments (`cross-engine-check.mjs [chromium|firefox|webkit|all] [--allow-skip]` validates engine names — a typo is a usage error, never a silent zero-coverage green).

## License

MIT © Nyxvirali CSS contributors. See [`LICENSE`](LICENSE).
