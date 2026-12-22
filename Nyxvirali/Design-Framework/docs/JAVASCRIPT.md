---
title: JavaScript
description: The zero-dependency Nyxvirali runtime — auto-init, toasts, modals, the data-toggle / data-nyxdf-* attribute reference and the jQuery compat layer.
---

The JavaScript runtime is a **small zero-dependency ES module** (it imports
two same-package siblings, `js/position.js` and `js/_instances.js` — keep the
`js/` directory together, or use the self-contained `js/nyxvirali-design.bundle.js`).
Importing it is all it takes — the module self-initializes on `DOMContentLoaded` and
scans the document for hooks.

## Quick start

```html
<script type="module" src="js/nyxvirali-design.js"></script>
```

```js
import Nyxvirali from "./js/nyxvirali-design.js";
console.log(Nyxvirali.version); // "1.0.8"
```

The global `window.Nyxvirali` is exposed for non-module usage. `init(root)`
re-scans a subtree after you inject markup (safe to call repeatedly).

## Public API

| Member | Purpose |
| --- | --- |
| `init(root?)` | wire up all hooks under a root (auto-called on import) |
| `destroy(el?)` | tear down components under `el` — removes navbar document listeners, disconnects carousel/scrollspy/reveal observers, stops autoplay; safe to re-`init()` after |
| `toast({ title, message, variant, delay, position })` | toast notifications (`variant` / `position` allow-listed; unknown values fall back with a console warning) |
| `openModal(el)` / `closeModal(el)` | native dialog overlays |
| `openOffcanvas(el)` / `closeOffcanvas(el)` | drawer overlays |
| `theme(mode)` | set the color mode |
| `closeDropdown(el)` | programmally close a dropdown |
| `showTip(el)` / `hideTip(el)` | tooltip control |
| `trapFocus(container)` | temporary focus trap |
| `computePosition(anchor, floating, options)` | collision-aware placement engine |
| `getInstance(el)` | reach a live controller instance |
| `dispatch` / `on` / `off` / `emit` | namespaced events |
| `version`, `reducedMotion` | environment flags |

## Data-attribute hooks

| Hook | Component | Notes |
| --- | --- | --- |
| `data-toggle="modal"` + `data-target="#id"` | modal open/close | works on openers **and** closers |
| `data-toggle="offcanvas"` + `data-target="#id"` | offcanvas drawer | — |
| `data-toggle="dropdown"` | dropdown menu | Escape / outside-click close |
| `data-toggle="popover"` + `data-popover`, `data-popover-title` | popover | positioned via `computePosition` |
| `data-tooltip="text"` | tooltip | CSS-visible, JS-dismissable |
| `data-nyxdf-tabs` + `tab-trigger` / `tab-pane` | tabs | ARIA pattern, arrow keys |
| `data-nyxdf-accordion` + `accordion-item[name]` | accordion | `name` groups exclusive panels |
| `data-nyxdf-carousel` + `data-interval` | carousel | scroll-snap, autoplay pauses on hover/focus |
| `data-nyxdf-tree` | tree views | keyboard expansion |
| `data-nyxdf-navbar` | responsive navbar | toggle + `aria-expanded` |
| `data-nyxdf-color-mode` + `data-mode` | theme switcher | persists `nyxdf-theme` |
| `data-nyxdf-dropzone` | file dropzone | drag-drop, progress, thumbnails |
| `data-dismiss` / `data-dismissable` | alerts, toasts | close buttons |
| `data-animate` | reveal on scroll | IntersectionObserver |
| `data-countup="1204"` | count-up numbers | respects reduced motion |
| `data-clipboard="text"` / `data-clipboard-target` | copy to clipboard | toasts feedback |
| `data-options='[…]'` | combobox | JSON option list |
| `form-control-auto-resize` | textarea autosize | class-based hook |

## Events

Controllers dispatch namespaced, cancelable custom events (`nyxvirali:modal:open`,
`nyxvirali:dropdown:toggle`, …). Listen anywhere:

```js
import Nyxvirali from "./js/nyxvirali-design.js";
Nyxvirali.on("nyxvirali:modal:open", (detail) => console.log("opened", detail));
```

## jQuery compatibility

When jQuery is present the module attaches plugin bridges — consumers bring
their own jQuery:

```js
$("form").nyxviraliValidate("validate"); // was-validated + checkValidity
$("#dialog").nyxviraliModal("open");
$("#drawer").nyxviraliOffcanvas("close");
```

## Security posture

- No `eval`, no `new Function`, no `innerHTML` with dynamic strings —
  locked by the node test suite (CSP/XSS-sink guard).
- The strict-CSP audit runs 358 checks against the shipped pages: no
  `unsafe-inline`, `unsafe-eval` or `unsafe-hashes`.
- All DOM construction goes through `createElement` + `textContent`.
- User Timing marks are emitted on init for performance profiling.
