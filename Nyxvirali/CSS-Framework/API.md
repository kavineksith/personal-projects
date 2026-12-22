# API Reference

Nyxvirali CSS Framework exposes a CSS layer and a small vanilla-JavaScript runtime. The authoritative
reference for classes, utilities and components is the [docs](docs/) folder; this document is
a compact index.

## CSS

### Import

```html
<link rel="stylesheet" href="dist/nyxvirali.min.css" />
```

Or via Sass:

```scss
@use "./scss/nyxvirali.scss" as *;
```

### Class prefix

All framework classes use the `xvrl-` prefix (for example `.xvrl-btn`, `.xvrl-card`,
`.xvrl-grid`, `.xvrl-p-4`). Re-configure it with `$xvrl-prefix` before `@use` — see
[CUSTOMIZATION.md](CUSTOMIZATION.md).

### Cascade layers

The framework declares six cascade layers in this order:

```
@layer nyxvirali.reset, nyxvirali.tokens, nyxvirali.base, nyxvirali.layout,
       nyxvirali.components, nyxvirali.utilities;
```

Your own styles sit outside these layers by default and therefore win where expected.

### Custom properties

Design tokens are exposed as `--xvrl-*` custom properties on `:root` (and theme overrides):
`--xvrl-primary`, `--xvrl-danger`, `--xvrl-radius-md`, `--xvrl-fs-lg`, `--xvrl-shadow-lg`,
`--xvrl-duration`, `--xvrl-ease`, and many more. See `scss/base/_root.scss` for the full list.

### Data attributes

Components are initialised via `data-nyxvirali-*` attributes (no JS needed for default
behaviour): `data-nyxvirali-accordion`, `data-nyxvirali-tabs`, `data-nyxvirali-dropdown`,
`data-nyxvirali-modal-open`, `data-nyxvirali-offcanvas-open`, `data-nyxvirali-carousel`,
`data-nyxvirali-tree`, `data-nyxvirali-combobox`, `data-nyxvirali-navbar`,
`data-nyxvirali-color-mode`, `data-nyxvirali-theme`, `data-nyxvirali-toast-region`, and more.

## JavaScript

### Import

```js
import Nyxvirali from "./js/nyxvirali.js";
// or load the browser bundle with a script tag: <script src="./js/nyxvirali.bundle.js"></script>
```

### Global

When loaded via `<script>`, the runtime attaches `window.Nyxvirali`.

### Methods

| Method                          | Notes                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| `Nyxvirali.init(root?)`         | Auto-initialise all `data-nyxvirali-*` components under `root` (default `document`) |
| `Nyxvirali.dispose(root?)`       | Tear down components under `root`                                                   |
| `Nyxvirali.theme(mode, target?)` | Set the color mode (`'light'`, `'dark'`, `'system'`); toggles the `data-theme` attribute and dispatches `nyxvirali:themechange` |
| `Nyxvirali.toast(message, opts?)` | Show a toast; `opts.variant` is one of `'info' \| 'success' \| 'warning' \| 'danger'` (default `'info'`), `opts.duration` the auto-dismiss delay (ms) |
| `Nyxvirali.openModal(id)` / `closeModal(id, returnValue?)` | Open/close a `xvrl-modal` dialog by element or id |
| `Nyxvirali.trapFocus(container)` | Install a Tab focus loop; returns a disposer |
| `Nyxvirali.getInstance(el, type)` / `disposeComponent(el, type)` | Component-instance registry accessors |
| `Nyxvirali.position(anchor, floating, opts?)` | Floating-element positioning helper |

Also exported as named ES modules (`init`, `dispose`, `theme`, `toast`, `openModal`,
`closeModal`, `trapFocus`, `getInstance`, `disposeComponent`, `position`).

### Events

Components dispatch component-specific custom events on the `nyxvirali:` namespace —
for example `nyxvirali:show`/`shown`/`hide`/`hidden` (dialog-based components),
`nyxvirali:tabchange`, `nyxvirali:dropdownshow`/`dropdownhide`, `nyxvirali:toastdismiss`,
`nyxvirali:dismiss`, `nyxvirali:treechange`, `nyxvirali:themechange`, and
`nyxvirali:navbaropen`/`navbarclose`. Listen with
`element.addEventListener('nyxvirali:show', handler)`.

## Local file entry points

| Subpath                                             | Type | Content                               |
| --------------------------------------------------- | ---- | ------------------------------------- |
| `./js/nyxvirali.js`                                  | JS   | Runtime                                |
| `./scss/nyxvirali.scss`                              | Sass | Main Sass entry                        |
| `./dist/nyxvirali.css`                               | CSS  | Compiled stylesheet                    |
| `./dist/nyxvirali.jit.css`                           | CSS  | JIT-compiled stylesheet                |
| `./js/nyxvirali.js`                                  | JS   | Runtime                                |
| `./js/position.js`                                   | JS   | Positioning helper                     |
| `./packages/typography/scss/_index.scss`             | Sass | Typography plugin                      |
| `./packages/forms/scss/_index.scss`                  | Sass | Forms plugin                           |
| `./packages/container-queries/scss/_index.scss`     | Sass | Container-query plugin                 |
