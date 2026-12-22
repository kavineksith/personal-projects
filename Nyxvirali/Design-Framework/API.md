# API Reference

Nyxvirali Design Framework exposes a CSS layer and a small vanilla-JavaScript runtime. The authoritative
reference for classes, utilities and components is the [docs](docs/) folder; this document is
a compact index.

## CSS

### Import

```html
<link rel="stylesheet" href="dist/nyxvirali-design.min.css">
```

Or via Sass:

```scss
@use "./scss/nyxvirali-design.scss" as *;
```

### Class prefix

Component classes are `nyxdf-`-prefixed (for example `.nyxdf-btn`, `.nyxdf-card`).
**Utility class names are split by family in the compiled CSS:** spacing
utilities are bare — `.mt-2`, `.p-4`, `.mx-auto` (the spacing generator does
not apply the prefix) — while every other utility family is prefixed
(`.nyxdf-flex`, `.nyxdf-text-center`, `.nyxdf-rounded-md`). This matches the
compiled `dist/nyxvirali-design.css`; see
[docs/UTILITIES.md](docs/UTILITIES.md) for the full naming convention.
Re-configure the prefix with the `$prefix` SCSS variable before `@use` — see
[CUSTOMIZATION.md](CUSTOMIZATION.md).

### Cascade layers

The framework declares six cascade layers in this order:

```
@layer nyxdf.reset, nyxdf.tokens, nyxdf.base, nyxdf.layout,
       nyxdf.components, nyxdf.utilities;
```

Your own styles sit outside these layers by default and therefore win where expected.

### Custom properties

Design tokens are exposed as `--nyxdf-*` custom properties on `:root` (and theme overrides):
`--nyxdf-primary`, `--nyxdf-danger`, `--nyxdf-radius-md`, `--nyxdf-fs-lg`, `--nyxdf-shadow-lg`,
`--nyxdf-duration`, `--nyxdf-ease`, and many more. See `scss/base/_root.scss` for the full list.

### Data attributes

Components are initialised via `data-nyxdf-*` attributes (no JS needed for default behaviour):
`data-nyxdf-accordion`, `data-nyxdf-tabs`, `data-nyxdf-dropdown`, `data-nyxdf-navbar`,
`data-nyxdf-carousel`, `data-nyxdf-tree`, `data-nyxdf-dropzone`, `data-nyxdf-color-mode`,
`data-nyxdf-floating`, and more.

## JavaScript

### Import

```js
import Nyxvirali from './js/nyxvirali-design.js';
// or load the browser bundle with a script tag: <script src="./js/nyxvirali-design.bundle.js"></script>
```

### Global

When loaded via `<script>`, the runtime attaches `window.Nyxvirali`. The runtime version is
exposed as `Nyxvirali.version`.

### Methods

The runtime exposes these members on the `Nyxvirali` object (verified against
`js/nyxvirali-design.js` — the full list, not a subset):

| Method | Notes |
|---|---|
| `Nyxvirali.init(root?)` | Auto-initialise all `data-nyxdf-*` components under `root` (default `document`) |
| `Nyxvirali.destroy(el?)` | Tear down components under `el` (default `document`): removes per-navbar document listeners, disconnects carousel ResizeObserver/IntersectionObserver and autoplay, scrollspy observers and scroll-reveal observers. Re-`init()` afterwards is safe. |
| `Nyxvirali.theme(mode?)` | Read or set the color mode — `theme()` returns `"auto"|"light"|"dark"`, `theme("dark")` sets and persists it |
| `Nyxvirali.toast(opts)` | Show a toast — `toast({ title, message, variant, delay, position })`; `variant` and `position` are allow-listed (unknown values fall back to `info` / `tr` with a console warning) |
| `Nyxvirali.version` | Runtime version string |

## Local file entry points

| Subpath | Type | Content |
|---|---|---|
| `./js/nyxvirali-design.js` | JS | Runtime |
| `./scss/nyxvirali-design.scss` | Sass | Main Sass entry |
| `./dist/nyxvirali-design.css` | CSS | Compiled stylesheet |
| `./dist/nyxvirali-design.jit.css` | CSS | JIT-compiled stylesheet |
| `./js/nyxvirali-design.js` | JS | Runtime |
