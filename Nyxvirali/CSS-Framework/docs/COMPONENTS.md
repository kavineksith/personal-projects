---
title: Components
description: Every Nyxvirali CSS component with live examples, copy-ready markup, modifier tables and accessibility notes.
---

The component layer ships 30+ responsive, theme-aware components. All of
them are CSS-first: they render correctly with the stylesheet alone, and the
optional [JavaScript runtime](JAVASCRIPT.md) adds interaction progressively.

## Buttons

`xvrl-btn` with variant, size and structure modifiers:

```html demo
<div class="xvrl-stack">
  <div class="xvrl-cluster">
    <button class="xvrl-btn" type="button">Primary</button>
    <button class="xvrl-btn xvrl-btn--secondary" type="button">
      Secondary
    </button>
    <button class="xvrl-btn xvrl-btn--success" type="button">Success</button>
    <button class="xvrl-btn xvrl-btn--danger" type="button">Danger</button>
  </div>
  <div class="xvrl-cluster">
    <button class="xvrl-btn xvrl-btn--ghost" type="button">Ghost</button>
    <button class="xvrl-btn xvrl-btn--outline" type="button">Outline</button>
    <button class="xvrl-btn xvrl-btn--sm" type="button">Small</button>
    <button class="xvrl-btn xvrl-btn--lg" type="button">Large</button>
    <button class="xvrl-btn" type="button" disabled>Disabled</button>
  </div>
</div>
```

| Modifier                                     | Purpose                           |
| -------------------------------------------- | --------------------------------- |
| `xvrl-btn--secondary` `--success` `--danger` | semantic variants                 |
| `xvrl-btn--ghost` `--outline`                | low-emphasis variants             |
| `xvrl-btn--sm` `--lg`                        | sizes                             |
| `xvrl-btn--block`                            | full-width                        |
| `xvrl-btn--icon`                             | square icon button (44×44 target) |

Button groups join related actions:

```html demo
<div class="xvrl-cluster">
  <div class="xvrl-btn-group" role="group" aria-label="Segmented">
    <button class="xvrl-btn xvrl-btn--secondary" type="button">Day</button>
    <button class="xvrl-btn xvrl-btn--secondary" type="button">Week</button>
    <button class="xvrl-btn xvrl-btn--secondary" type="button">Month</button>
  </div>
  <div class="xvrl-btn-group xvrl-btn-group--vertical">
    <button class="xvrl-btn xvrl-btn--secondary" type="button">Row A</button>
    <button class="xvrl-btn xvrl-btn--secondary" type="button">Row B</button>
  </div>
</div>
```

## Badges, chips and avatars

```html demo
<div class="xvrl-stack">
  <div class="xvrl-cluster">
    <span class="xvrl-badge">Default</span>
    <span class="xvrl-badge xvrl-badge--primary">Primary</span>
    <span class="xvrl-badge xvrl-badge--success">Success</span>
    <span class="xvrl-badge xvrl-badge--warning">Warning</span>
    <span class="xvrl-badge xvrl-badge--danger">Danger</span>
    <span class="xvrl-badge xvrl-badge--info">Info</span>
    <span class="xvrl-badge xvrl-badge--outline">Outline</span>
  </div>
  <div class="xvrl-cluster">
    <span class="xvrl-chip"
      >Basic
      <button class="xvrl-chip__remove" aria-label="Remove">×</button></span
    >
    <span class="xvrl-chip xvrl-chip--primary"
      >Primary
      <button class="xvrl-chip__remove" aria-label="Remove">×</button></span
    >
    <span class="xvrl-chip xvrl-chip--success"
      >OK <button class="xvrl-chip__remove" aria-label="Remove">×</button></span
    >
  </div>
  <div class="xvrl-cluster">
    <span class="xvrl-avatar">AK</span>
    <span class="xvrl-avatar xvrl-avatar--square">JD</span>
    <span class="xvrl-avatar xvrl-avatar--sm">S</span>
    <span class="xvrl-avatar xvrl-avatar--lg">ML</span>
    <span class="xvrl-avatar-group">
      <span class="xvrl-avatar">A</span><span class="xvrl-avatar">B</span
      ><span class="xvrl-avatar">C</span><span class="xvrl-avatar">+9</span>
    </span>
  </div>
</div>
```

Avatars support `--sm` `--lg` `--xl` sizes, `--square`, and an
`xvrl-avatar__status` indicator element.

## Cards

The workhorse surface — header, body, footer and title slots:

```html demo flow
<article class="xvrl-card" style="max-width: 24rem">
  <div class="xvrl-card__header xvrl-fw-bold">Card title</div>
  <div class="xvrl-card__body xvrl-stack">
    <h3 class="xvrl-card__title">Deploy summary</h3>
    <p class="xvrl-card__text xvrl-text-muted">
      Every component reads from the same design tokens — retheme once,
      everywhere follows.
    </p>
    <div class="xvrl-cluster">
      <button class="xvrl-btn xvrl-btn--sm" type="button">Details</button>
      <button class="xvrl-btn xvrl-btn--sm xvrl-btn--secondary" type="button">
        Dismiss
      </button>
    </div>
  </div>
  <div class="xvrl-card__footer xvrl-text-subtle xvrl-fs-xs">
    Updated 3 minutes ago
  </div>
</article>
```

Add `xvrl-card--hoverable` for lift-on-hover interactive cards.

## Alerts and callouts

```html demo flow
<div class="xvrl-stack">
  <div class="xvrl-alert">
    <div class="xvrl-alert__body">A neutral informational message.</div>
  </div>
  <div class="xvrl-alert xvrl-alert--success">
    <div class="xvrl-alert__body">Saved successfully.</div>
    <button
      class="xvrl-alert__close"
      data-nyxvirali-dismiss
      aria-label="Dismiss"
    >
      ×
    </button>
  </div>
  <div class="xvrl-alert xvrl-alert--warning">
    <div class="xvrl-alert__body">Storage is almost full.</div>
  </div>
  <div class="xvrl-alert xvrl-alert--danger">
    <div class="xvrl-alert__body">Connection lost.</div>
  </div>
</div>
```

`data-nyxvirali-dismiss` wires the close button with the JS runtime; variants are
`--success` `--warning` `--danger` `--info`.

## Progress, spinners and skeletons

```html demo flow
<div class="xvrl-stack">
  <div
    class="xvrl-progress"
    role="progressbar"
    aria-valuenow="45"
    aria-valuemin="0"
    aria-valuemax="100"
  >
    <span style="--xvrl-progress: 45%"></span>
  </div>
  <div class="xvrl-progress xvrl-progress--success">
    <span style="--xvrl-progress: 80%"></span>
  </div>
  <div class="xvrl-progress xvrl-progress--sm xvrl-progress--danger">
    <span style="--xvrl-progress: 25%"></span>
  </div>
  <div class="xvrl-cluster">
    <span
      class="xvrl-spinner xvrl-spinner--sm"
      role="status"
      aria-label="Loading"
    ></span>
    <span class="xvrl-spinner" role="status" aria-label="Loading"></span>
    <span
      class="xvrl-spinner xvrl-spinner--lg"
      role="status"
      aria-label="Loading"
    ></span>
  </div>
  <div class="xvrl-stack">
    <span class="xvrl-skeleton xvrl-skeleton--title"></span>
    <span class="xvrl-skeleton xvrl-skeleton--text"></span>
    <span class="xvrl-skeleton xvrl-skeleton--text" style="width: 80%"></span>
  </div>
</div>
```

Progress variants: `--sm` `--lg` sizes, `--success` `--warning` `--danger`
colors, `--indeterminate` for unknown durations. Skeletons come in `--title`,
`--text`, `--circle` and `--sm/md/lg`.

## Tables

```html demo flow
<div class="xvrl-table-wrap">
  <table class="xvrl-table xvrl-table--striped">
    <caption>
      Deploy frequency
    </caption>
    <thead>
      <tr>
        <th aria-sort="descending">Service</th>
        <th>Deploys</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>api-gateway</td>
        <td>128</td>
        <td><span class="xvrl-badge xvrl-badge--success">live</span></td>
      </tr>
      <tr>
        <td>web-app</td>
        <td>96</td>
        <td><span class="xvrl-badge xvrl-badge--success">live</span></td>
      </tr>
      <tr>
        <td>worker</td>
        <td>12</td>
        <td><span class="xvrl-badge xvrl-badge--warning">canary</span></td>
      </tr>
    </tbody>
  </table>
</div>
```

`xvrl-table--striped` and `xvrl-table--compact` adjust density; always wrap tables
in `xvrl-table-wrap` for horizontal overflow on small screens.

## Navigation

### Nav links

```html demo
<nav aria-label="Sections">
  <ul class="xvrl-nav xvrl-nav--underline">
    <li class="xvrl-nav__item">
      <a class="xvrl-nav__link is-active" href="#">Overview</a>
    </li>
    <li class="xvrl-nav__item">
      <a class="xvrl-nav__link" href="#">Reports</a>
    </li>
    <li class="xvrl-nav__item">
      <a class="xvrl-nav__link" href="#">Settings</a>
    </li>
  </ul>
</nav>
```

Variants: `xvrl-nav--underline`, `xvrl-nav--pills`, `xvrl-nav--filled`,
`xvrl-nav--vertical`. Mark the current link with `is-active`.

### Navbar

```html demo flow
<header class="xvrl-navbar">
  <span class="xvrl-navbar__brand">Nyxvirali</span>
  <button
    class="xvrl-navbar__toggle"
    aria-expanded="false"
    aria-controls="nav-demo"
    aria-label="Toggle navigation"
  >
    ☰
  </button>
  <nav class="xvrl-navbar__menu" id="nav-demo">
    <a class="xvrl-navbar__link is-active" href="#">Dashboard</a>
    <a class="xvrl-navbar__link" href="#">Reports</a>
    <a class="xvrl-navbar__link" href="#">Settings</a>
  </nav>
</header>
```

With the JS runtime, `xvrl-navbar` becomes a responsive collapsing navbar — the
toggle appears under the `--xvrl-navbar-break` width and manages
`aria-expanded` for you.

### Breadcrumbs and pagination

```html demo flow
<nav aria-label="Trail">
  <ol class="xvrl-breadcrumb">
    <li class="xvrl-breadcrumb__item">
      <a class="xvrl-breadcrumb__link" href="#">Home</a>
    </li>
    <li class="xvrl-breadcrumb__item">
      <a class="xvrl-breadcrumb__link" href="#">Library</a>
    </li>
    <li class="xvrl-breadcrumb__item" aria-current="page">Data</li>
  </ol>
</nav>
<nav aria-label="Pages">
  <ul class="xvrl-pagination">
    <li><a class="xvrl-pagination__link" href="#">Prev</a></li>
    <li><a class="xvrl-pagination__link" href="#">1</a></li>
    <li><a class="xvrl-pagination__link" aria-current="page" href="#">2</a></li>
    <li><a class="xvrl-pagination__link" href="#">3</a></li>
    <li>
      <a class="xvrl-pagination__link" aria-disabled="true" href="#">Next</a>
    </li>
  </ul>
</nav>
```

### List

```html demo
<ul class="xvrl-list" style="max-width: 16rem">
  <li class="xvrl-list__item xvrl-list__item--active">Dashboard</li>
  <li class="xvrl-list__item">Analytics</li>
  <li class="xvrl-list__item xvrl-list__item--disabled">Billing (locked)</li>
</ul>
```

`xvrl-list--flush` removes padding; `xvrl-list--action` styles hoverable rows.

## Tabs

Tabs use real ARIA wiring; the runtime manages selection, keyboard arrows and
panel visibility:

```html demo flow
<div data-nyxvirali-tabs>
  <div class="xvrl-tabs" role="tablist" aria-label="Example tabs">
    <button
      class="xvrl-tabs__tab"
      data-nyxvirali-tab
      aria-selected="true"
      aria-controls="tabs-panel-a"
      type="button"
    >
      Overview
    </button>
    <button
      class="xvrl-tabs__tab"
      data-nyxvirali-tab
      aria-controls="tabs-panel-b"
      type="button"
    >
      Usage
    </button>
    <button
      class="xvrl-tabs__tab"
      data-nyxvirali-tab
      aria-controls="tabs-panel-c"
      type="button"
    >
      API
    </button>
  </div>
  <div id="tabs-panel-a" class="xvrl-tabs__panel" data-nyxvirali-tab-panel>
    <p>Overview panel content.</p>
  </div>
  <div
    id="tabs-panel-b"
    class="xvrl-tabs__panel"
    data-nyxvirali-tab-panel
    hidden
  >
    <p>Usage panel content.</p>
  </div>
  <div
    id="tabs-panel-c"
    class="xvrl-tabs__panel"
    data-nyxvirali-tab-panel
    hidden
  >
    <p>API panel content.</p>
  </div>
</div>
```

`xvrl-tabs--pills` restyles the tab strip.

## Accordion

Built on native `<details>` — works with zero JavaScript:

```html demo flow
<div class="xvrl-accordion" data-nyxvirali-accordion>
  <details open>
    <summary class="xvrl-accordion__trigger">What is Nyxvirali CSS?</summary>
    <div class="xvrl-accordion__panel">A modular Sass + utility framework.</div>
  </details>
  <details>
    <summary class="xvrl-accordion__trigger">Is it accessible?</summary>
    <div class="xvrl-accordion__panel">
      Keyboard and screen-reader friendly by default.
    </div>
  </details>
</div>
```

## Dropdown

```html demo flow
<div class="xvrl-dropdown" data-nyxvirali-dropdown>
  <button
    class="xvrl-btn xvrl-btn--secondary"
    data-nyxvirali-dropdown-trigger
    data-nyxvirali-placement="bottom-start"
    type="button"
  >
    Actions ▾
  </button>
  <ul class="xvrl-dropdown__menu" data-nyxvirali-dropdown-menu hidden>
    <li>
      <button class="xvrl-dropdown__item" type="button">Duplicate</button>
    </li>
    <li><button class="xvrl-dropdown__item" type="button">Archive</button></li>
    <li><hr class="xvrl-dropdown__divider" /></li>
    <li>
      <button
        class="xvrl-dropdown__item xvrl-dropdown__item--danger"
        type="button"
      >
        Delete
      </button>
    </li>
  </ul>
</div>
```

The runtime positions the menu with `data-nyxvirali-placement`
(`top`, `top-start`, `top-end`, `bottom`, `bottom-start`, `bottom-end`,
`left*`, `right*` — logical variants map to `start`/`end`), handles focus,
type-ahead, Escape and outside-click dismissal.

## Combobox

An accessible filter list:

```html demo flow
<div class="xvrl-combobox" data-nyxvirali-combobox>
  <input
    class="xvrl-input"
    data-nyxvirali-combobox-input
    placeholder="Pick a framework…"
    aria-label="Framework"
  />
  <ul class="xvrl-combobox__list" data-nyxvirali-combobox-list hidden>
    <li class="xvrl-combobox__option" data-nyxvirali-combobox-option>
      Nyxvirali
    </li>
    <li class="xvrl-combobox__option" data-nyxvirali-combobox-option>
      Nyxvirali
    </li>
    <li class="xvrl-combobox__option" data-nyxvirali-combobox-option>
      Tailwind
    </li>
  </ul>
</div>
```

## Modal and offcanvas

Overlays use the **native `<dialog>` element** — focus trapping and Escape
handling come from the platform:

```html demo flow
<div class="xvrl-cluster">
  <button class="xvrl-btn" data-nyxvirali-modal-open="nx-modal" type="button">
    Open modal
  </button>
  <button
    class="xvrl-btn xvrl-btn--secondary"
    data-nyxvirali-offcanvas-open="nx-offcanvas"
    type="button"
  >
    Open offcanvas
  </button>
</div>
<dialog class="xvrl-modal" id="nx-modal">
  <div class="xvrl-modal__header">
    <h2 class="xvrl-modal__title">Confirm</h2>
    <button
      class="xvrl-close"
      data-nyxvirali-modal-close
      aria-label="Close"
    ></button>
  </div>
  <div class="xvrl-modal__body">
    <p>Native dialog element, focus trap and Esc handling included.</p>
  </div>
  <div class="xvrl-modal__footer">
    <button
      class="xvrl-btn xvrl-btn--secondary"
      data-nyxvirali-modal-close
      type="button"
    >
      Cancel</button
    ><button
      class="xvrl-btn"
      data-nyxvirali-modal-close
      data-return-value="ok"
      type="button"
    >
      Confirm
    </button>
  </div>
</dialog>
<dialog class="xvrl-offcanvas" id="nx-offcanvas" data-nyxvirali-offcanvas>
  <div class="xvrl-offcanvas__header">
    <h2 class="xvrl-modal__title">Offcanvas</h2>
    <button
      class="xvrl-close"
      data-nyxvirali-offcanvas-close
      aria-label="Close"
    ></button>
  </div>
  <div class="xvrl-offcanvas__body xvrl-stack">
    <p>Slides in from the inline start.</p>
    <button class="xvrl-btn" data-nyxvirali-offcanvas-close type="button">
      Done
    </button>
  </div>
</dialog>
```

Sizes: `xvrl-modal--sm`, `xvrl-modal--lg`, `xvrl-modal--fullscreen`. Offcanvas sides:
`xvrl-offcanvas--end`, `xvrl-offcanvas--bottom`.

## Toasts

```html demo
<div class="xvrl-cluster">
  <button class="xvrl-btn" id="nx-toast-ok" type="button">
    Toast (success)
  </button>
  <button class="xvrl-btn xvrl-btn--secondary" id="nx-toast-err" type="button">
    Toast (danger)
  </button>
</div>
<script type="module">
  import { toast } from "./assets/fw/nyxvirali.js";
  document
    .getElementById("nx-toast-ok")
    .addEventListener("click", () =>
      toast("Saved successfully.", { variant: "success" }),
    );
  document
    .getElementById("nx-toast-err")
    .addEventListener("click", () =>
      toast("Deployment failed.", { variant: "danger", duration: 8000 }),
    );
</script>
```

`toast(message, { variant, duration })` renders into a `xvrl-toast-region`,
announces politely to screen readers and auto-dismisses. Variants: `success`
`warning` `danger` `info`.

## Tooltip, popover, tree and carousel

```html demo flow
<div class="xvrl-cluster">
  <button
    class="xvrl-btn xvrl-btn--ghost"
    data-tooltip="I am a tooltip"
    type="button"
  >
    Hover me
  </button>
</div>
```

Tooltips are CSS-only (`data-tooltip` attribute). Popovers, trees and
carousels follow the same `data-nyxvirali-*` pattern — see the
[JavaScript page](JAVASCRIPT.md) for their full markup and API.
