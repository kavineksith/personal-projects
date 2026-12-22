# Nyxvirali UI Framework

**Lightweight. Flexible. Powerful.** — a modular Sass-first UI framework with configurable design tokens, runtime themes, responsive utilities, reusable components, form styles and accessible vanilla JavaScript interactions.

The public `xvrlui-*` Sass/CSS/JS namespaces are the stable public API. The 1.0.x patch line (1.0.2 → 1.0.8) changes only the _values_ behind those tokens and ships fixes inside the existing class names, data attributes and token names — no public API is renamed, so each patch is a drop-in replacement for the previous one.

---


## Installation

Download and extract the [personal-projects repository ZIP](https://github.com/kavineksith/personal-projects/archive/refs/heads/main.zip), then open `Nyxvirali/UI-Framework/`.

Use the included compiled stylesheet and local runtime module:

```html
<link rel="stylesheet" href="./dist/css/nyxui.min.css">
<script type="module" src="./src/js/nyxui.js"></script>
```

The `dist/css/` and `src/js/` files are included in the repository and are ready to use.

## Quick start

```html
<link rel="stylesheet" href="dist/css/nyxui.css" />
<script type="module" src="src/js/nyxui.js"></script>
```

For a compressed stylesheet use `dist/css/nyxui.min.css` (gzip ≈ 17 KB).

```js
// Named exports only — there is no default export:
import { NyxUI } from "./src/js/nyxui.js";
NyxUI.init();
```

## Accessibility

Nyxvirali UI Framework targets **WCAG 2.2 Level AA**. Highlights:

- Keyboard navigation for every interactive component, with WAI-ARIA roving
  focus patterns (`Arrow`, `Home`, `End`, `Escape`) on tabs, dropdowns,
  accordions and menus.
- Focus trapping and focus restoration on dialogs.
- A visible `:focus-visible` ring on every focusable control, preserved in
  `forced-colors` / Windows High Contrast mode.
- Color contrast ≥ 4.5:1 (normal text) and ≥ 3:1 (UI components) in every
  shipped theme.
- `@media (prefers-reduced-motion: reduce)` collapses animations to `0.01ms`.
- `@media (prefers-color-scheme: dark)` auto-applies the dark theme when the
  OS prefers dark and no explicit theme is set.
- Minimum touch targets of `2.75rem` (≈ 44×44 CSS px at a 16px root),
  expressed in `rem` so they scale with the user's font-size preference.
- Semantic HTML landmarks and ARIA semantics throughout.

See [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) for the audit scope and
the `demo/index.html` for live, accessible examples.

## Responsive & fluid typography

Nyxvirali UI Framework's typography, spacing and layout **never break when the end user
changes their browser's default font size**. The strategy:

- The root `<html>` is `font-size: 100%` — NYXUI never overrides the user's
  chosen font size (never `16px`, never `62.5%`).
- Every font-size token is a `clamp(min, preferred, max)` call whose
  preferred value uses `vw`, so text scales smoothly between a min and a max
  viewport width.
- Spacing, padding, gap and control dimensions are in `rem` (or `em` where
  they should scale with the element's own font-size), so they grow
  proportionally when the user raises their font size.
- Media-query breakpoints are in `em` (relative to the user's root font
  size), so a user on a 24px root font hits the mobile layout at the same
  window pixel-width as a 16px user, instead of being locked into the
  desktop layout.
- Borders, shadows, transforms and outline-offsets stay in `px` where
  pixel-crispness or visual intent matters (hairlines, focus rings, shadow
  blur).

The `demo/index.html` includes a live range control that sets
`document.documentElement.style.fontSize` from 12px to 32px so you can see
every component, breakpoint and spacing scale reflow in real time.

## Internationalization & RTL

- All layout uses **CSS logical properties** (`margin-inline`,
  `padding-inline`, `inset-inline`, `border-inline-*`,
  `border-start/end-*-radius`, `text-align: start/end`). Setting
  `<html dir="rtl">` (or `document.documentElement.dir = 'rtl'`) reflows every
  component correctly with no override sheet.
- The `tabs` keyboard handler inverts its left/right arrow semantics under
  `dir="rtl"`.
- UTF-8 throughout. The runtime ships no hardcoded locale strings or
  locale-aware formatters; all default labels are overridable via `data-*`
  attributes and JS options, so the integrator localizes through their own
  strings.

The `demo/index.html` has a live RTL toggle.

## Browser support

Nyxvirali UI Framework targets a standard browserslist of `> 0.5%, last 2 versions, not dead`
— modern evergreen browsers, including mobile iOS Safari and Android Chrome:

- Chrome, Edge, Firefox, Safari, Opera (current and previous major version).
- Mobile Safari (iOS) and Chrome for Android.
- **No IE11 support.** The runtime uses ES modules and modern CSS
  (`color-mix`, `clamp()`, `aspect-ratio`, `:has()`, logical properties,
  `forced-colors`).

The automated gate battery was verified on Chromium and Firefox (Blink and
Gecko). The **WebKit engine run** and the **manual screen-reader audit**
(NVDA + Firefox, VoiceOver + Safari) should be run in your target environment
before certifying for regulated accessibility contexts.

## Demo

Open **[`demo/index.html`](demo/index.html)** in any modern browser to see
every Nyxvirali UI Framework component live and interactive — buttons, badges, chips, cards,
panels, avatars, tables, navigation, tabs, accordions, alerts, progress,
skeletons, tooltips, popovers, dialogs, dropdowns, toasts, the full form
system, plus a color-mode toggle, a fluid font-size demo control and an RTL
toggle. The file is self-contained and loads `dist/css/nyxui.min.css` and
`src/js/nyxui.js` via relative paths, so it opens directly from `file://`
without a server.

## Features

- **Modular Sass source** with compiled expanded and minified CSS
- **Configurable design tokens** and runtime themes (light, dark, ocean, visual-qr) switchable live via the theme manager
- **Responsive utilities** at six breakpoints and a broad component library — buttons, badges, chips, cards, panels, avatars, breadcrumbs, nav, pagination, tabs, accordions, alerts, progress, spinners, skeletons, tables, tooltips, popovers, dialogs, dropdowns and toasts
- **Form system** — fields, floating labels, validation, password toggle, file upload
- **Vanilla JavaScript interactions** with an optional jQuery adapter
- **Accessibility-minded** — focus rings, `aria-*` wiring, roving focus, reduced-motion and forced-colors support
- **Fluid-first** — `clamp()` font-sizes, `em` breakpoints, `rem` spacing; never breaks when the user changes their browser font size

## Documentation

Markdown documentation (readable on any file host):

- [`docs/README.md`](docs/README.md) — documentation index and quick start
- [`docs/GETTING-STARTED.md`](docs/GETTING-STARTED.md) — setup and first build
- [`docs/THEMING.md`](docs/THEMING.md) — design tokens and themes
- [`docs/LAYOUT.md`](docs/LAYOUT.md) — containers, grids, stack, cluster, switcher
- [`docs/UTILITIES.md`](docs/UTILITIES.md) — complete utility class reference
- [`docs/COMPONENTS.md`](docs/COMPONENTS.md) — components with live examples
- [`docs/FORMS.md`](docs/FORMS.md) — the forms system
- [`docs/JAVASCRIPT.md`](docs/JAVASCRIPT.md) — the runtime and `data-xvrlui-*` API
- [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) — accessibility and browser support
- [`docs/DESIGN-PRINCIPLES.md`](docs/DESIGN-PRINCIPLES.md) — the design-system rules
- [`docs/MIGRATION.md`](docs/MIGRATION.md) — migration and compatibility
- [`docs/FAQ.md`](docs/FAQ.md) — frequently asked questions

## Optional development

The checked-in distribution files are ready to use. Build and test commands are for source maintenance and require the development tools listed in `package.json` to be available locally.

```bash
npm run build          # build:css + build:js — CSS (expanded + minified) and the JS bundle
npm run check:syntax   # node --check on every JS module
npm test               # node:test — smoke + behavioral + hostile-input tests
npm run verify         # check:syntax + check:ci + build + test
```

Note: `dist/` is entirely **generated** — `dist/js/nyxui.bundle.js` from `src/js`
by `npm run build:js` (`scripts/build-bundle.mjs`; there is no third-party JS
bundler in the toolchain) and both stylesheets from `src/scss` by
`npm run build:css` (`scripts/build-css.mjs`). The test suite gates **every
shipped artifact**: `tests/bundle.test.mjs` asserts per-module and whole-file
parity between the bundle and `src/js`, and `tests/css-parity.test.mjs`
requires both stylesheets to equal a fresh sass regeneration byte-for-byte
and `dist/` to contain exactly the three shipped artifacts as regular files.
After editing `src/js/**` or `src/scss/**` run `npm run build` — the suite fails
if any shipped artifact is stale or hand-edited (this is how the 1.0.3 bundle
drift was caught and fixed; the stylesheet and dist-directory gates were
added in 1.0.6).

The `visual:update` script referenced by earlier releases (visual-regression
baselines under `tests/qa/`) was removed in 1.0.3 — that harness is not part of
this repository.

## License

MIT © Nyxvirali UI Framework Contributors. See [`LICENSE`](LICENSE).
