---
title: Migration
description: Upgrading from the 0.8.x release candidates to 1.0.x, the public API contract, and the jQuery adapter for legacy codebases.
---

Nyxvirali UI Framework's public `xvrlui-*` Sass/CSS/JS namespaces are the **stable public
API**. Upgrades within the 1.x line are designed to be drop-in.

## Compatibility contract

| Surface                                                 | Contract                              |
| ------------------------------------------------------- | ------------------------------------- |
| Component classes (`xvrlui-btn`, `xvrlui-tabs__tab`, …) | Stable within 1.x                     |
| Utilities (`xvrlui-p-4`, `xvrlui-md-grid-cols-6`, …)    | Stable; additions are additive        |
| Tokens (`--xvrlui-*`)                                   | Stable names, values refine in minors |
| Themes (`light`, `dark`, `ocean`, `visual-qr`)          | Stable names                          |
| JS API (`NyxUI`, `init`, `toast`, theme manager)        | Additive within 1.x                   |
| `data-xvrlui-*` attributes                              | Stable                                |

## Coming from 0.8.x (the RC line)

The 1.0.0 stable release closed the RC findings; markup does not change:

- `dist/css/` now ships **built artifacts** (`nyxui.css`, `nyxui.min.css`) —
  0.8.x shipped none; add the `<link>` if you had been compiling yourself.
- `reference/` (the pre-migration legacy tree) is gone — if you imported
  from it, switch to the `./src/scss/nyxui.scss` entry.

## v1.0.0 → v1.0.1

A documentation-and-hygiene patch release:

- Phase/status docs, example folders and audit artifacts removed from the
  tree; the QA page registry now points at the generated documentation
  site.
- The JavaScript `VERSION` constant now tracks the package version
  (`NyxUI.version === "1.0.1"`).
- No CSS or token changes — drop-in replacement.

## jQuery adapter

Legacy codebases can bridge the controllers into jQuery plugins — consumers
bring their own jQuery (≥ 3.x):

```js
import { installJQueryAdapter } from "./src/js/adapters/jquery.js";
installJQueryAdapter(window.jQuery);
```

## Before upgrading

1. Back up your theme overrides (`src/scss/nyxui.custom.template.scss` if
   you maintain a custom theme).
2. Read the changelog.
3. Re-run your own visual checks after a version bump.
