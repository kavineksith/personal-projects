---
title: Components
description: Every Nyxvirali UI Framework component with live examples, copy-ready markup, modifier tables and the JavaScript hooks that bring them to life.
---

The component library covers actions, surfaces, navigation, feedback, data
and overlays. All components are CSS-first; hooks marked **JS** come alive
with the [JavaScript runtime](JAVASCRIPT.md).

## Buttons

```html demo
<div class="xvrlui-stack">
  <div class="xvrlui-cluster">
    <button class="xvrlui-btn xvrlui-btn--primary" type="button">
      Primary action
    </button>
    <button class="xvrlui-btn xvrlui-btn--secondary" type="button">
      Secondary
    </button>
    <button class="xvrlui-btn xvrlui-btn--outline" type="button">
      Outline
    </button>
    <button class="xvrlui-btn xvrlui-btn--ghost" type="button">Ghost</button>
    <button class="xvrlui-btn xvrlui-btn--danger" type="button">Delete</button>
  </div>
  <div class="xvrlui-cluster">
    <button class="xvrlui-btn xvrlui-btn--sm" type="button">Small</button>
    <button class="xvrlui-btn" type="button">Default</button>
    <button class="xvrlui-btn xvrlui-btn--lg" type="button">Large</button>
    <button class="xvrlui-icon-btn" type="button" aria-label="More options">
      •••
    </button>
  </div>
</div>
```

| Modifier                                                             | Purpose                                  |
| -------------------------------------------------------------------- | ---------------------------------------- |
| `xvrlui-btn--primary` `--secondary` `--outline` `--ghost` `--danger` | variants                                 |
| `xvrlui-btn--sm` `--lg`                                              | sizes                                    |
| `xvrlui-btn--block`                                                  | full width                               |
| `xvrlui-icon-btn`                                                    | square icon button (aria-label required) |

## Badges and chips

```html demo
<div class="xvrlui-stack">
  <div class="xvrlui-cluster">
    <span class="xvrlui-badge">Default</span>
    <span class="xvrlui-badge xvrlui-badge--success">Success</span>
    <span class="xvrlui-badge xvrlui-badge--warning">Warning</span>
    <span class="xvrlui-badge xvrlui-badge--danger">Danger</span>
  </div>
  <div class="xvrlui-cluster">
    <button class="xvrlui-chip" type="button" aria-pressed="true">
      Selected filter
    </button>
    <button class="xvrlui-chip" type="button" aria-pressed="false">
      Another filter
    </button>
  </div>
</div>
```

> [!NOTE]
> Chips are toggle **buttons** — the CSS styles `[aria-pressed]`, so use a
> `<button>` element (never a `<span>`), which is also what axe-core
> expects.

## Cards and panels

```html demo flow
<article class="xvrlui-card xvrlui-card--interactive" style="max-width: 22rem">
  <div class="xvrlui-card__body xvrlui-stack xvrlui-gap-2">
    <div class="xvrlui-cluster">
      <span class="xvrlui-avatar">KE</span>
      <span class="xvrlui-badge">Design system</span>
    </div>
    <h3>Visual QR inspired card</h3>
    <p>
      Reusable card surface with responsive padding, semantic colors and
      consistent borders.
    </p>
    <button class="xvrlui-btn xvrlui-btn--sm" type="button">
      View details
    </button>
  </div>
</article>
<aside class="xvrlui-panel" style="max-width: 22rem">
  A neutral panel for grouped content.
</aside>
```

`xvrlui-divider` separates related content blocks.

## Avatars

```html demo
<div class="xvrlui-cluster">
  <span class="xvrlui-avatar">KE</span>
  <span class="xvrlui-avatar xvrlui-avatar--sm">S</span>
  <span class="xvrlui-avatar xvrlui-avatar--lg">LG</span>
  <span class="xvrlui-avatar xvrlui-avatar--square">SQ</span>
</div>
```

## Navigation

### Breadcrumbs

```html demo
<nav class="xvrlui-breadcrumbs" aria-label="Breadcrumb">
  <ol>
    <li><a href="#home">Home</a></li>
    <li><a href="#library">Library</a></li>
    <li><span aria-current="page">Components</span></li>
  </ol>
</nav>
```

### Nav and pagination

```html demo flow
<nav class="xvrlui-nav" aria-label="Primary">
  <a class="xvrlui-nav__link" href="#" aria-current="page">Overview</a>
  <a class="xvrlui-nav__link" href="#">Docs</a>
  <a class="xvrlui-nav__link" href="#">Examples</a>
</nav>
<nav class="xvrlui-pagination" aria-label="Pagination">
  <a class="xvrlui-pagination__item" href="#" aria-label="Previous page">‹</a>
  <a class="xvrlui-pagination__item" href="#">1</a>
  <a class="xvrlui-pagination__item" href="#" aria-current="page">2</a>
  <a class="xvrlui-pagination__item" href="#">3</a>
  <a class="xvrlui-pagination__item" href="#" aria-label="Next page">›</a>
</nav>
```

### Tabs **JS**

```html demo flow
<div data-xvrlui-tabs>
  <div class="xvrlui-tabs" role="tablist" aria-label="Example tabs">
    <button
      class="xvrlui-tabs__tab"
      type="button"
      data-xvrlui-tab="overview"
      aria-selected="true"
    >
      Overview
    </button>
    <button
      class="xvrlui-tabs__tab"
      type="button"
      data-xvrlui-tab="details"
      aria-selected="false"
    >
      Details
    </button>
  </div>
  <section class="xvrlui-card" data-xvrlui-tab-panel="overview">
    <div class="xvrlui-card__body">
      Use Left/Right Arrow, Home and End to move between tabs.
    </div>
  </section>
  <section class="xvrlui-card" data-xvrlui-tab-panel="details" hidden>
    <div class="xvrlui-card__body">
      Panel visibility and ARIA relationships are synchronized.
    </div>
  </section>
</div>
```

## Feedback

### Alerts

```html demo flow
<div class="xvrlui-stack">
  <div class="xvrlui-alert xvrlui-alert--success" role="status">
    <div class="xvrlui-alert__content">
      <strong>Saved successfully</strong>
      <p>Your changes have been stored.</p>
    </div>
  </div>
  <div class="xvrlui-alert xvrlui-alert--warning" role="status">
    Please review the highlighted information.
  </div>
  <div class="xvrlui-alert xvrlui-alert--danger" role="alert">
    Connection lost.
  </div>
</div>
```

### Progress, spinners and skeletons

```html demo flow
<div class="xvrlui-stack">
  <label for="xvrlui-progress-demo">Upload progress</label>
  <progress
    id="xvrlui-progress-demo"
    class="xvrlui-progress"
    value="64"
    max="100"
  >
    64%
  </progress>
  <div class="xvrlui-cluster">
    <span class="xvrlui-spinner" role="status" aria-label="Loading"></span>
    <span
      class="xvrlui-skeleton xvrlui-skeleton--title"
      aria-hidden="true"
    ></span>
  </div>
</div>
```

Progress uses the **native `<progress>` element** — keyboard and screen
reader semantics for free.

## Data tables

```html demo flow
<div class="xvrlui-table-wrap xvrlui-scrollbar">
  <table class="xvrlui-table xvrlui-table--striped xvrlui-table--hover">
    <thead>
      <tr>
        <th scope="col">Component</th>
        <th scope="col">Category</th>
        <th scope="col">Status</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Buttons</td>
        <td>Actions</td>
        <td><span class="xvrlui-badge xvrlui-badge--success">Styled</span></td>
      </tr>
      <tr>
        <td>Pagination</td>
        <td>Navigation</td>
        <td><span class="xvrlui-badge xvrlui-badge--success">Styled</span></td>
      </tr>
      <tr>
        <td>Dialog</td>
        <td>Overlay</td>
        <td><span class="xvrlui-badge">Interactive</span></td>
      </tr>
    </tbody>
  </table>
</div>
```

## Overlays

### Tooltip (CSS-only)

```html demo
<button
  class="xvrlui-btn xvrlui-btn--outline xvrlui-tooltip"
  type="button"
  data-tooltip="Helpful supporting information"
>
  Hover or focus for tooltip
</button>
```

### Popover **JS**

CSS-only static preview — the snippet below is not interactive. For the
controller to bind, add `data-xvrlui-popover` on the wrapper,
`data-xvrlui-popover-trigger` on the button and `data-xvrlui-popover-panel`
on the panel (as in `demo/index.html`):

```html demo flow
<div class="xvrlui-popover" data-xvrlui-popover>
  <button
    class="xvrlui-btn xvrlui-btn--secondary"
    type="button"
    data-xvrlui-popover-trigger
    aria-expanded="false"
    aria-haspopup="dialog"
  >
    Popover trigger (static preview)
  </button>
  <div
    class="xvrlui-popover__panel"
    data-xvrlui-popover-panel
    role="region"
    aria-label="Popover content"
    hidden
  >
    Popover content preview.
  </div>
</div>
```

### Dialog **JS**

Native `<dialog>` with focus return:

```html demo flow
<section class="xvrlui-stack">
  <button
    class="xvrlui-btn"
    type="button"
    data-xvrlui-dialog-open="#xvrlui-dialog-demo"
  >
    Open settings
  </button>
  <dialog
    class="xvrlui-dialog"
    id="xvrlui-dialog-demo"
    data-xvrlui-dialog
    aria-labelledby="xvrlui-dialog-title"
  >
    <header class="xvrlui-dialog__header">
      <h3 id="xvrlui-dialog-title">Settings</h3>
      <button
        class="xvrlui-btn xvrlui-btn--ghost"
        type="button"
        data-xvrlui-dialog-close
      >
        Close
      </button>
    </header>
    <div class="xvrlui-dialog__body">
      <p>Escape closes this dialog and focus returns to the opener.</p>
    </div>
  </dialog>
</section>
```

### Dropdown **JS**

```html demo flow
<div class="xvrlui-dropdown" data-xvrlui-dropdown>
  <button
    class="xvrlui-btn"
    type="button"
    data-xvrlui-dropdown-toggle
    aria-expanded="false"
  >
    Actions
  </button>
  <div class="xvrlui-dropdown__menu" data-xvrlui-dropdown-menu hidden>
    <button
      class="xvrlui-dropdown__item"
      type="button"
      data-xvrlui-dropdown-dismiss
    >
      Save draft
    </button>
    <button
      class="xvrlui-dropdown__item"
      type="button"
      data-xvrlui-dropdown-dismiss
    >
      Archive
    </button>
  </div>
</div>
```

### Toast **JS**

```js
import { NyxUI } from "./src/js/nyxui.js";
const nyxui = NyxUI.init();
nyxui.toast("Your changes have been saved.", { duration: 3500 });
```

The toast region is created for you, announced politely, and stacked with
dismissible close buttons.

## Accordion **JS**

```html demo flow
<div class="xvrlui-accordion" data-xvrlui-accordion="single">
  <button
    class="xvrlui-accordion__trigger"
    type="button"
    data-xvrlui-accordion-trigger
    aria-controls="xvrlui-faq-one"
    aria-expanded="false"
  >
    What does the runtime add?
  </button>
  <div class="xvrlui-accordion__panel" id="xvrlui-faq-one" hidden>
    Keyboard-aware interactions and form behaviors.
  </div>
  <button
    class="xvrlui-accordion__trigger"
    type="button"
    data-xvrlui-accordion-trigger
    aria-controls="xvrlui-faq-two"
    aria-expanded="false"
  >
    Can I run CSS-only?
  </button>
  <div class="xvrlui-accordion__panel" id="xvrlui-faq-two" hidden>
    Yes — every component renders correctly without JavaScript.
  </div>
</div>
```

`data-xvrlui-accordion="single"` keeps one panel open at a time; omit the
value for independent panels.
