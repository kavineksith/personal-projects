# Nyxvirali Design Framework

![version](https://img.shields.io/badge/version-1.0.8-111) ![license](https://img.shields.io/badge/license-MIT-2f9e57) ![a11y](https://img.shields.io/badge/WCAG-2.2_AA-4c69d0)

**Elegant. Minimal. Fast.** — a Sass-first UI framework with a broad component
library, utility API, theme support, RTL-aware styles, optional JavaScript
behaviours and a JIT stylesheet build. Fluid typography, spacing and
breakpoints that **never break when the end user changes their browser's
default font size**.

The JavaScript global is `window.Nyxvirali` and the runtime version is exposed as
`Nyxvirali.version === "1.0.8"`.

> **Legacy token namespace:** CSS custom properties use the `--nyxdf-*` prefix
> (e.g. `--nyxdf-primary`). This is a documented, stable public API namespace
> carried forward for compatibility; it is not a defect.

---


## Installation

Download and extract the [personal-projects repository ZIP](https://github.com/kavineksith/personal-projects/archive/refs/heads/main.zip), then open `Nyxvirali/Design-Framework/`.

Use the included compiled CSS and JavaScript locally:

```html
<link rel="stylesheet" href="./dist/nyxvirali-design.min.css">
<script type="module" src="./js/nyxvirali-design.min.js"></script>
```

For a single-file browser runtime, use `./js/nyxvirali-design.bundle.js` with a regular script tag. Keep the full `js/` directory together when using the ES module build because it imports local sibling modules.

The compiled files are included and ready to use locally.

## Accessibility

Nyxvirali Design Framework targets **WCAG 2.2 Level AA** conformance, verified by manual
review against the WCAG 2.2 criteria (plus automated Playwright probes for geometry,
focus and behavioural regressions):

- **Keyboard navigation** — every JS-driven component (modal, dropdown, tabs,
  accordion, carousel, tooltip, popover, offcanvas, combobox, tree, menu) is
  fully operable from the keyboard using the WAI-ARIA APG patterns.
- **Focus management** — visible `:focus-visible` rings on every interactive
  control; modal/offcanvas focus trapping and restore; roving tabindex for
  tablists and segmented controls.
- **Colour contrast** — text ≥ 4.5:1 (1.4.3), UI boundaries and graphics ≥ 3:1
  (1.4.11), measured in both light and dark themes.
- **Reduced motion** — `@media (prefers-reduced-motion: reduce)` collapses
  animations and transitions to 0.01ms.
- **Forced colours** — `@media (forced-colors: active)` preserves outlines and
  borders for Windows High Contrast users.
- **Touch targets** — 44×44 CSS-px minimum (≈ 2.75rem at the default 16px
  root) on coarse pointers (WCAG 2.5.8); 24px minimum universally.
- **Semantic HTML** — components favour native elements (`<dialog>`,
  `<details>`, `<button>`, native form controls) over re-invented ARIA.

See [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) for the full guide.

## Responsive & fluid typography

The framework's typography, spacing and breakpoints are built so the layout
**never breaks when the end user changes their browser's default font size**:

- **Root is never overridden.** `:root { font-size: 100% }` — the user's chosen
  root size is respected at all times (no `16px`, no `62.5%` trick).
- **Fluid font-sizes via `clamp()`.** Every `$fs-*` token is a
  `clamp(min, preferred, max)` call where `preferred` uses `vw`, so text scales
  smoothly between the min and max viewport widths.
- **Spacing in `rem`.** Paddings, margins, gaps, grid gutters and control
  heights are in `rem` (or `em`), so they grow proportionally when the user
  raises their font size.
- **Media queries in `em`.** Breakpoints use `em` (relative to the user's root
  font size), not `px` — a user on a 24px root font hits the mobile layout at
  the same window pixel-width as a 16px user, instead of being locked into the
  desktop layout.
- **Borders and shadows stay in `px`.** Hairlines stay pixel-crisp and shadow
  geometry stays visual; only metric sizing was converted.

## Internationalization & RTL

- **CSS logical properties throughout** (`margin-inline`, `padding-inline`,
  `inset-inline`, `border-inline-*`, `text-align: start/end`) — no LTR
  assumptions in the stylesheet.
- **RTL via the `[dir]` selector.** Set `<html dir="rtl">` or
  `document.documentElement.dir = "rtl"` and the framework reflows. There is no
  separate RTL stylesheet.
- **UTF-8 throughout.** No hardcoded locale strings in the runtime JS; date and
  number formatting are left to the integrator (the framework ships no
  locale-aware formatters).

## Browser support

`> 0.5%, last 2 versions, not dead` (browserslist). Modern evergreen browsers
— Chrome, Edge, Firefox, Safari, Opera — including mobile iOS Safari and
Android Chrome. **No IE11 support.** WebKit engine verification should be run
in your target environment before relying on it (see Development below).

## Demo

Open **[`demo/index.html`](demo/index.html)** in any browser to see every
Nyxvirali Design Framework component live and interactive — buttons, forms, overlays, tables,
navigation, carousel, and a fluid-typography / colour-mode / RTL playground.
It loads `../dist/nyxvirali-design.min.css` and `../js/nyxvirali-design.min.js` via relative
paths and opens directly from `file://` without a server.

## Quick start

```html
<link rel="stylesheet" href="dist/nyxvirali-design.css">
<script type="module" src="js/nyxvirali-design.js"></script>
```

For a compressed stylesheet use `dist/nyxvirali-design.min.css`. For a content-scanned,
smaller stylesheet run `npm run build:jit` and use `dist/nyxvirali-design.jit.css`.

```js
import Nyxvirali from "./js/nyxvirali-design.js";
console.log(Nyxvirali.version); // "1.0.8"
```

## Features

- **Sass architecture** — base, layout, forms, components and utility modules, compiled with Dart Sass
- **Full and JIT CSS build paths** — ship the whole framework or a content-scanned subset
- **Fluid & responsive by construction** — `clamp()` font-sizes, `rem` spacing, `em` breakpoints
- **RTL-aware** — logical properties throughout, no directional assumptions
- **Theming** — token-driven themes with `light-dark()` pairs and native HTML primitives
- **Optional zero-dependency JavaScript runtime** — modals, offcanvas, toasts, dropdowns, accordions, carousels, tabs, tooltips and more (self-initializing on import)
- **Optional jQuery compatibility** — the runtime adapts when jQuery is present; consumers bring their own jQuery
- **Accessibility-minded** — focus management, `aria-*` wiring, reduced-motion and forced-colors support; strict-CSP clean

## Documentation

Read the Markdown sources directly (they are the single source of truth —
rendered on any file host):

- [`docs/README.md`](docs/README.md) — documentation index and quick start
- [`docs/GETTING-STARTED.md`](docs/GETTING-STARTED.md) — setup and first build
- [`docs/THEMING.md`](docs/THEMING.md) — design tokens and themes
- [`docs/LAYOUT.md`](docs/LAYOUT.md) — containers, grid, cluster, stack, flow
- [`docs/UTILITIES.md`](docs/UTILITIES.md) — complete utility class reference
- [`docs/COMPONENTS.md`](docs/COMPONENTS.md) — components with live examples
- [`docs/FORMS.md`](docs/FORMS.md) — form controls, floating labels, dropzone
- [`docs/JAVASCRIPT.md`](docs/JAVASCRIPT.md) — the Nyxvirali runtime and data attributes
- [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) — accessibility and browser support
- [`docs/DESIGN-PRINCIPLES.md`](docs/DESIGN-PRINCIPLES.md) — the design-system rules
- [`docs/MIGRATION.md`](docs/MIGRATION.md) — coming from Bootstrap, upgrading versions
- [`docs/FAQ.md`](docs/FAQ.md) — frequently asked questions
- [`API.md`](API.md) — compact API reference (CSS + JS exports)

## Optional development

The included `dist/` and `js/` outputs are ready to use. Build, lint, and test commands are for source maintenance and require the development tools listed in `package.json` to be available locally.

```bash
npm run build        # build:css + build:min + build:js
npm run lint         # stylelint on scss/**, packages/*/scss/**, demo/** and root *.scss + scss-coverage inventory
npm run build:jit    # regenerate the JIT allow-list + dist/nyxvirali-design.jit.css
npm run build:plugins # compile-check every packages/* plugin entry
npm test             # node --test via scripts/run-tests.mjs — discovers tests/**/*.test.{mjs,cjs,js} recursively — smoke + build/token/plugin/security regressions (CI runs it on Node 20 and 24)
```

The Python probe scripts under `scripts/` are QA tooling, not part of the
published package. `probe_csp_sanity.py`, `enumerate_rejects2.py` and
`verify_autoplay_visibility.py` run on Chromium; `probe_webkit.py` /
`probe_crossengine.py` additionally reuse the legacy `tests/browser_audit.py`
harness (not shipped — they exit with a clear message when it is absent).
All five need the Python `playwright` package — declared in
[`scripts/requirements.txt`](scripts/requirements.txt) — plus the matching
browser engine(s) (`python3 -m playwright install chromium`); WebKit in a
rootless container additionally needs [`scripts/bootstrap_webkit_libs.sh`](scripts/bootstrap_webkit_libs.sh).

## License

MIT © Nyxvirali UI Contributors. See [`LICENSE`](LICENSE).
