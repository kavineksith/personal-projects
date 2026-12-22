---
title: JavaScript
description: The zero-dependency ES module runtime — init, dispose, toasts, positioning, and the complete data-nyxvirali-* attribute reference.
---

The JavaScript layer is a set of **zero-dependency ES modules** that
progressively enhance the components. The CSS renders correctly without it;
with it, dropdowns, tabs, accordions, modals, offcanvas, toasts, carousels,
trees, comboboxes, color-mode switchers and navbars become interactive.

## Quick start

```html
<script type="module">
  import { init } from "./js/nyxvirali.js";
  init(); // wire up every data-nyxvirali-* component on the page
</script>
```

`init(root)` scans a root element (default: `document`) and binds one
controller per discovered component. It is idempotent — call it again after
injecting markup and only the new components get wired.

## Module API

| Export                 | Signature                               | Purpose                                             |
| ---------------------- | --------------------------------------- | --------------------------------------------------- |
| `init`                 | `init(root?)`                           | bind all components under `root`                    |
| `dispose`              | `dispose(root?)`                        | unbind everything under `root`                      |
| `toast`                | `toast(message, { variant, duration })` | show a toast notification                           |
| `openModal`            | `openModal(id, invoker?)`               | open a `<dialog>` by id, remember focus origin      |
| `closeModal`           | `closeModal(id, returnValue?)`          | close it, returning a value                         |
| `theme`                | `theme(mode, target?)`                  | set `light` / `dark` / `system`                     |
| `position`             | `position(anchor, floating, options)`   | place a floating element                            |
| `trapFocus`            | `trapFocus(container)`                  | temporary focus trap (used by dialogs)              |
| `getComponentInstance` | `getComponentInstance(el, type)`        | reach a live controller                             |
| `disposeComponent`     | `disposeComponent(el, type)`            | destroy one controller                              |
| `Nyxvirali`            | frozen object                           | the legacy aggregate global (documented public API) |

```js
import { toast, theme, getComponentInstance } from "./js/nyxvirali.js";

toast("Saved successfully.", { variant: "success", duration: 4000 });
theme("dark"); // flips [data-theme] and the color-scheme
const dropdown = getComponentInstance(menuEl, "dropdown");
```

The `Nyxvirali` global (and the `xvrl-` prefix, `--xvrl-*` tokens, `data-nyxvirali-*`
attributes) are **documented legacy public API** carried from the framework's
Nyxvirali CSS lineage — they are stable and will not be renamed within a major
version.

## Component hooks

Every interactive component declares itself with `data-nyxvirali-*` attributes —
no constructor calls required:

| Component  | Root attribute                               | Child attributes                                                                              |
| ---------- | -------------------------------------------- | --------------------------------------------------------------------------------------------- | ---- | -------- |
| Dropdown   | `data-nyxvirali-dropdown`                    | `data-nyxvirali-dropdown-trigger`, `data-nyxvirali-dropdown-menu`, `data-nyxvirali-placement` |
| Tabs       | `data-nyxvirali-tabs`                        | `data-nyxvirali-tab`, `data-nyxvirali-tab-panel`                                              |
| Accordion  | `data-nyxvirali-accordion`                   | `<details>` + `xvrl-accordion__trigger`                                                       |
| Modal      | `data-nyxvirali-modal-open="id"`             | `data-nyxvirali-modal-close`, optional `data-return-value`                                    |
| Offcanvas  | `data-nyxvirali-offcanvas` on the `<dialog>` | `data-nyxvirali-offcanvas-open="id"`, `data-nyxvirali-offcanvas-close`                        |
| Toast      | — (imperative `toast()`)                     | `data-nyxvirali-dismiss` inside alerts                                                        |
| Carousel   | `data-nyxvirali-carousel`                    | `data-nyxvirali-carousel-track`, `-slide`, `-prev`, `-next`, `-dots`, `-dot`                  |
| Tree       | `data-nyxvirali-tree`                        | `data-nyxvirali-tree-item`, `data-nyxvirali-tree-node`                                        |
| Combobox   | `data-nyxvirali-combobox`                    | `data-nyxvirali-combobox-input`, `-list`, `-option`                                           |
| Color mode | `data-nyxvirali-color-mode`                  | `data-nyxvirali-theme="light                                                                  | dark | system"` |
| Navbar     | `xvrl-navbar` class                          | `xvrl-navbar__toggle` (auto-bound)                                                            |

> **Tree rows:** each tree entry is wrapped in an `<li class="xvrl-tree__item">`.
> That class is the styling hook for the row itself (reset margins/list
> markers) — the interactive behavior is bound to the
> `data-nyxvirali-tree-item` / `data-nyxvirali-tree-node` attributes on the
> buttons, not to the class.

## Positioning

`position(anchor, floating, options)` is the engine behind dropdowns,
popovers and tooltips — collision-aware placement with flip and shift:

```js
import { position } from "./js/nyxvirali.js";

const anchor = document.querySelector("#my-button");
const floating = document.querySelector("#my-menu");
const cleanup = position(anchor, floating, { placement: "bottom-start" });
// call cleanup() to stop the auto-update loop
```

Placements: `top`, `top-start`, `top-end`, `bottom`, `bottom-start`,
`bottom-end`, plus the logical `start*` / `end*` sides.

## Events

Controllers dispatch namespaced, cancelable custom events
(`nyxvirali:dropdown:open`, `nyxvirali:tabs:change`, …) that bubble — listen anywhere:

```js
document.addEventListener("nyxvirali:dropdown:open", (event) => {
  console.log("opened:", event.detail.relatedTarget);
});
```

## Security posture

- No `eval`, no `new Function`, no `innerHTML` with dynamic strings.
- Delegated event listeners, one per component root — cheap re-binding.
- Works under a strict CSP (`script-src 'self'`).
- Every controller is disposable; nothing leaks between SPA route changes.

## Legacy global build

The aggregated `Nyxvirali` object exists for migration parity with Nyxvirali CSS — it
exposes the same functions as the module API. New code should prefer the
named ES module exports.
