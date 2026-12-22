---
title: JavaScript
description: The vanilla runtime — NyxUI.init(), the theme manager, the jQuery adapter, and every data-xvrlui-* hook with its options.
---

The JavaScript layer is a set of **zero-dependency ES modules**: a tiny
core, six component controllers and three form controllers. Components
render correctly without it; the runtime adds keyboard-complete
interaction progressively.

## Quick start

```html
<script type="module">
  import { NyxUI } from "./src/js/nyxui.js";
  const nyxui = NyxUI.init();
</script>
```

`init()` scans the document, binds every `data-xvrlui-*` component and
returns the `NyxUI` instance (with `.toast()` and lifecycle helpers).
Calling `init()` again re-scans the root: the previous wiring is torn down
and rebound, so markup injected since the last call is picked up (open
dialogs reset to their closed initial state; tab and accordion selection
is preserved through their ARIA attributes). Handles returned by an earlier
scan become inert — always use the latest return value.

> **Removing initialized markup:** call `api.destroy()` (or
> `NyxUI.destroy(root)`) **before** removing an initialized subtree from
> the DOM. Dropdowns and popovers attach document-level `pointerdown`
> listeners that only `destroy()` removes — plain `root.remove()` leaks
> listeners in long-lived single-page apps.

## Module API

| Export                                  | From                            | Purpose                                                      |
| --------------------------------------- | ------------------------------- | ------------------------------------------------------------ |
| `NyxUI`                                 | `./src/js/nyxui.js`        | the runtime class (`NyxUI.init()`, `.destroy()`, `.toast()`) |
| `init(root?)` / `destroy(root?)`        | `./src/js/nyxui.js`        | bind / unbind everything under a root                        |
| `toast(message, options?)`              | `./src/js/nyxui.js`        | show a toast (full options below)                            |
| `showToast`                             | `./src/js/nyxui.js`        | alias kept for early adopters                                |
| `NyxThemeManager`, `createThemeManager` | `./src/js/core/theme-manager.js` | runtime theme switching                                      |
| `installJQueryAdapter`                  | `./src/js/adapters/jquery.js` | jQuery plugin bridge                                         |

`NyxUI.version` exposes the runtime version (matches `package.json`).

### Toast options

`toast(message, options)` accepts (all optional):

| Option        | Default                | Notes                                                        |
| ------------- | ---------------------- | ------------------------------------------------------------ |
| `duration`    | `5000`                 | Auto-dismiss delay in ms; `0` keeps the toast until dismissed. Finite values are clamped to `[0, 2^31-1]` ms (larger values would overflow the timer). Use the handle's `dismiss()` for teardown — it clears the timer; calling `element.remove()` directly leaves the timer pending until it fires |
| `variant`     | —                      | Safe-identifier CSS modifier (`xvrlui-toast--<variant>`)    |
| `assertive`   | `false`                | `role="alert"` instead of `role="status"`                    |
| `dismissible` | `true`                 | Render a close button                                        |
| `closeLabel`  | `"Dismiss"`            | Close-button label (plain text only)                         |
| `regionLabel` | `"Notifications"`      | `aria-label` for the toast live region                       |
| `document`    | the ambient `document`| Render into another Document (iframe)                        |

## Component hooks

| Component   | Attributes                                                                                                                | Notes                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Dialog      | `data-xvrlui-dialog` on the `<dialog>`, `data-xvrlui-dialog-open="#id"` on openers, `data-xvrlui-dialog-close` on closers | native dialog, focus returns to opener        |
| Dropdown    | `data-xvrlui-dropdown`, `data-xvrlui-dropdown-toggle`, `data-xvrlui-dropdown-menu`, `data-xvrlui-dropdown-dismiss`        | Escape / outside-click close, roving focus    |
| Tabs        | `data-xvrlui-tabs`, `data-xvrlui-tab="key"`, `data-xvrlui-tab-panel="key"`                                                | ARIA tabs pattern, arrow keys                 |
| Accordion   | `data-xvrlui-accordion="single"`, `data-xvrlui-accordion-trigger`                                                         | `single` = one panel open                     |
| Popover     | `xvrlui-popover` markup + controller                                                                                      | CSS-positioned, dismissible (positioning is pure CSS) |
| Toast       | imperative — `nyxui.toast(msg, { duration })`                                                                             | polite live region                            |
| Validation  | `data-xvrlui-validate` on the form, `data-xvrlui-error-message` slots                                                     | toggles `xvrlui-field--error`, `aria-invalid` |
| Password    | `data-xvrlui-password-toggle="inputId"`                                                                                   | Show/Hide button                              |
| File upload | `xvrlui-file` markup + controller                                                                                         | drop zone + file list (names and sizes; no upload progress) |

## Theme manager

```js
import { NyxThemeManager } from "./src/js/core/theme-manager.js";

const themes = new NyxThemeManager(document);
themes.setTheme("dark"); // applies [data-xvrlui-theme], persists
themes.getTheme(); // current name
```

Bundled themes: `visual-qr`, `dark`, `ocean`.

## jQuery adapter (optional)

For legacy codebases — the adapter exposes the controllers as jQuery
plugins; consumers bring their own jQuery:

```js
import { installJQueryAdapter } from "./src/js/adapters/jquery.js";
installJQueryAdapter(window.jQuery);
```

## Events

Controllers dispatch namespaced, cancelable custom events that bubble —
`nyxui:init`, `nyxui:dialog:open`, `nyxui:dropdown:toggle`, `nyxui:tabs:change`,
`nyxui:accordion:toggle`, `nyxui:toast:show`:

```js
document.addEventListener("nyxui:tabs:change", (event) => {
  console.log("tab →", event.detail.tab);
});
```

## Security and hygiene

- No `eval`, no `new Function`, no dynamic `innerHTML` — the behavioral
  test suite (`tests/*.test.mjs`) includes hostile-input cases that lock
  this down (user text is only ever assigned through `textContent`).
- Every controller can be destroyed; no global state leaks between
  re-initializations.
- Works under a strict CSP.
