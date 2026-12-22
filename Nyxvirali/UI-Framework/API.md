# API Reference

Nyxvirali UI Framework exposes a CSS layer and a small vanilla-JavaScript runtime. The authoritative
reference for classes, utilities and components is the [docs](docs/) folder; this document is
a compact index.

## CSS

### Import

```html
<link rel="stylesheet" href="dist/css/nyxui.min.css" />
```

Or via Sass:

```scss
@use "./src/scss/nyxui.scss" as *;
```

### Class prefix

All framework classes use the `xvrlui-` prefix (for example `.xvrlui-btn`, `.xvrlui-card`,
`.xvrlui-grid`, `.xvrlui-p-4`). Re-configure it via the SCSS config — see
[CUSTOMIZATION.md](CUSTOMIZATION.md).

### Custom properties

Design tokens are exposed as `--xvrlui-*` custom properties on `:root` (and theme overrides):
`--xvrlui-color-ink`, `--xvrlui-color-primary`, `--xvrlui-radius-md`, `--xvrlui-shadow-lg`,
`--xvrlui-duration-base`, and many more. See `src/scss/tokens/_index.scss` for the full list.

### Data attributes

Components are initialised via `data-xvrlui-*` attributes (no JS needed for default behaviour):
`data-xvrlui-theme`, `data-xvrlui-dialog`, `data-xvrlui-dropdown`, `data-xvrlui-tabs`,
`data-xvrlui-accordion`, `data-xvrlui-popover`, `data-xvrlui-toast-region`, `data-xvrlui-field`,
`data-xvrlui-validate`, `data-xvrlui-file-dropzone`, and more.

## JavaScript

### Import

```js
// Named exports only — there is no default export:
import { NyxUI } from "./src/js/nyxui.js";
// or: import { NyxUI, NyxThemeManager, showToast } from './src/js/nyxui.js';
```

### jQuery adapter

```js
import "./src/js/adapters/jquery.js";
$(".my-app").nyxUI();
```

### Methods

| Method                 | Notes                                                                            |
| ---------------------- | -------------------------------------------------------------------------------- |
| `NyxUI.init(root?)`    | Auto-initialise all `data-xvrlui-*` components under `root` (default `document`) |
| `NyxUI.destroy(root?)` | Tear down components under `root`                                                |
| `NyxUI.theme(root?)`   | Create a `NyxThemeManager` bound to `root`                                        |
| `NyxUI.toast(message, options?)` | Show a toast (see options below)                                       |
| `init(root?)` / `destroy(root?)` | Free-function aliases of the two `NyxUI` statics                        |
| `toast(message, options?)` | Free-function alias of `NyxUI.toast`                                       |
| `showToast(message, options?)` | Low-level toast (`src/js/components/toast.js`); the same function `NyxUI.toast` delegates to |
| `NyxThemeManager`      | Runtime theme manager class; `createThemeManager(root)` factory available       |
| `installJQueryAdapter($)` | Register the `.nyxUI()` jQuery plugin (`./src/js/adapters/jquery.js`)      |
| `NyxUI.version`        | Runtime version string                                                           |

### Toast options

`toast(message, options)` / `showToast(message, options)` accept:

| Option        | Default        | Notes                                                                 |
| ------------- | -------------- | --------------------------------------------------------------------- |
| `duration`    | `5000`         | Auto-dismiss delay in ms; `0` keeps the toast until dismissed         |
| `variant`     | —              | Safe-identifier CSS modifier (`xvrlui-toast--<variant>`)            |
| `assertive`   | `false`        | `role="alert"` instead of `role="status"`                             |
| `dismissible` | `true`         | Render a close button                                                 |
| `closeLabel`  | `"Dismiss"`    | Close-button label (plain text only)                                  |
| `regionLabel` | `"Notifications"` | `aria-label` for the toast live region                              |
| `document`    | `globalThis.document` | Document to render into (used for cross-document/iframe toasts) |

## Local file entry points

| Subpath                         | Type | Content                     |
| ------------------------------- | ---- | --------------------------- |
| `./src/js/nyxui.js`             | JS   | Runtime                     |
| `./src/js/adapters/jquery.js`   | JS   | Optional jQuery adapter     |
| `./src/js/core/theme-manager.js`| JS   | Theme manager               |
| `./src/scss/nyxui.scss`         | Sass | Main Sass entry             |
