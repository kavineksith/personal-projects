---
title: Components
description: Every Nyxvirali Design Framework component with live examples and copy-ready markup — buttons, cards, alerts, overlays, navigation, data display and more.
---

The component library covers 32+ components across actions, surfaces,
navigation, feedback, data and overlays. All render with CSS alone; hooks
marked **JS** come alive with the [Nyxvirali runtime](JAVASCRIPT.md).

## Buttons

```html demo
<div class="stack">
  <div class="cluster">
    <button class="btn btn-primary" type="button">Primary</button>
    <button class="btn btn-secondary" type="button">Secondary</button>
    <button class="btn btn-success" type="button">Success</button>
    <button class="btn btn-warning" type="button">Warning</button>
    <button class="btn btn-danger" type="button">Danger</button>
    <button class="btn btn-ghost" type="button">Ghost</button>
    <button class="btn btn-outline-primary" type="button">Outline</button>
    <button class="btn btn-link" type="button">Link</button>
  </div>
  <div class="cluster">
    <button class="btn btn-xs" type="button">XS</button>
    <button class="btn btn-sm" type="button">SM</button>
    <button class="btn" type="button">Default</button>
    <button class="btn btn-lg" type="button">LG</button>
    <button class="btn btn-pill" type="button">Pill</button>
    <button class="btn btn-loading" aria-busy="true" type="button">Loading</button>
    <button class="btn" disabled type="button">Disabled</button>
  </div>
  <div class="btn-group">
    <button class="btn btn-secondary" type="button">Left</button>
    <button class="btn btn-secondary" type="button">Center</button>
    <button class="btn btn-secondary" type="button">Right</button>
  </div>
</div>
```

`btn-block` spans the row; `btn-icon` renders a square icon button;
`btn-segmented` groups toggle buttons; `btn-ripple` adds a material-style
ripple.

## Badges, chips and avatars

```html demo
<div class="stack">
  <div class="cluster">
    <span class="badge">Default</span>
    <span class="badge badge-success">Success</span>
    <span class="badge badge-warning">Warning</span>
    <span class="badge badge-danger">Danger</span>
    <span class="badge badge-info">Info</span>
    <span class="badge badge-outline-primary">Outline</span>
  </div>
  <div class="cluster">
    <span class="chip">Tag <button class="chip-x" aria-label="Remove" type="button">✕</button></span>
    <span class="chip chip-primary">Primary</span>
    <span class="chip chip-success">Success</span>
  </div>
  <div class="cluster">
    <div class="avatar">AB</div>
    <div class="avatar avatar-sm">CD</div>
    <div class="avatar avatar-lg avatar-square">EF</div>
    <div class="avatar-group">
      <div class="avatar avatar-sm">1</div><div class="avatar avatar-sm">2</div><div class="avatar avatar-sm">3</div>
    </div>
  </div>
</div>
```

## Cards

```html demo flow
<div class="card card-hoverable" style="max-width: 24rem">
  <div class="card-header">Card title</div>
  <div class="card-body">
    <p class="text-muted">Some quick example text.</p>
    <div class="cluster mt-2">
      <button class="btn btn-sm btn-primary" type="button">Action</button>
      <a class="link-primary" href="#">Learn more</a>
    </div>
  </div>
  <div class="card-footer"><span class="text-xs text-subtle">Updated 3 min ago</span></div>
</div>
```

## Alerts and callouts

```html demo flow
<div class="stack stack--sm">
  <div class="alert alert-success" role="status" data-dismissable>
    <div class="alert-body"><strong class="alert-title">Success!</strong> Operation completed.</div>
    <button class="alert-close" data-dismiss aria-label="Dismiss" type="button">✕</button>
  </div>
  <div class="alert alert-warning" role="status"><div class="alert-body"><strong class="alert-title">Warning</strong> Review your input.</div></div>
  <div class="alert alert-danger" role="alert"><div class="alert-body"><strong class="alert-title">Error</strong> Something went wrong.</div></div>
  <div class="callout">This is a callout with important information.</div>
</div>
```

`data-dismissable` + `data-dismiss` wire the close button with the runtime.

## Progress, spinners and skeletons

```html demo flow
<div class="stack">
  <div class="progress" role="progressbar" aria-label="Upload progress" aria-valuenow="60"><div class="progress-bar" style="width: 60%">60%</div></div>
  <div class="progress progress-striped progress-animated progress-warning" role="progressbar" aria-label="Cache sync" aria-valuenow="80"><div class="progress-bar" style="width: 80%">80%</div></div>
  <div class="progress progress-indeterminate" role="progressbar" aria-label="Loading results"><div class="progress-bar"></div></div>
  <div class="cluster">
    <span class="spinner" role="status" aria-label="Loading"></span>
    <span class="spinner spinner-sm" role="status" aria-label="Loading"></span>
    <span class="spinner spinner-lg" role="status" aria-label="Loading"></span>
  </div>
  <div class="stack">
    <div class="skeleton skeleton-title"></div>
    <div class="skeleton skeleton-text"></div>
  </div>
</div>
```

## Rating, steps and empty states

```html demo flow
<div class="cluster">
  <div class="rating">
    <input type="radio" name="rt-demo" id="r5d" value="5"><label for="r5d"></label>
    <input type="radio" name="rt-demo" id="r4d" value="4"><label for="r4d"></label>
    <input type="radio" name="rt-demo" id="r3d" value="3" checked><label for="r3d"></label>
    <input type="radio" name="rt-demo" id="r2d" value="2"><label for="r2d"></label>
    <input type="radio" name="rt-demo" id="r1d" value="1"><label for="r1d"></label>
  </div>
</div>
<ul class="steps" style="max-width: 30rem">
  <li class="step step-complete"><div class="step-marker">✓</div><span class="step-label">Account</span></li>
  <li class="step step-active"><div class="step-marker">2</div><span class="step-label step-label-active">Profile</span></li>
  <li class="step"><div class="step-marker">3</div><span class="step-label">Confirm</span></li>
  <li class="step"><div class="step-marker">4</div><span class="step-label">Done</span></li>
</ul>
<div class="divider">or</div>
<div class="empty" style="max-width: 24rem">
  <div class="empty-icon">📭</div>
  <div class="empty-title">No results found</div>
  <div class="empty-body">Try adjusting your search or filters.</div>
  <button class="btn btn-primary btn-sm" type="button">Clear filters</button>
</div>
```

## Navigation

### Navbar **JS**

```html demo flow
<header class="navbar" data-nyxdf-navbar>
  <a class="navbar-brand" href="#">Nyxvirali UI</a>
  <button class="navbar-toggle" aria-expanded="false" aria-controls="demo-nav" aria-label="Toggle navigation" type="button">☰</button>
  <nav class="navbar-menu" id="demo-nav" data-open="false">
    <ul class="navbar-nav">
      <li><a class="nav-link" href="#" aria-current="page">Home</a></li>
      <li><a class="nav-link" href="#">Components</a></li>
      <li><a class="nav-link" href="#">Docs</a></li>
    </ul>
  </nav>
</header>
```

`navbar-sticky` pins it; the runtime manages the toggle and `aria-expanded`.

### Breadcrumbs, tabs and pagination

```html demo flow
<nav aria-label="breadcrumb"><ol class="breadcrumb">
  <li class="breadcrumb-item"><a href="#">Home</a></li>
  <li class="breadcrumb-item"><a href="#">Library</a></li>
  <li class="breadcrumb-item" aria-current="page">Data</li>
</ol></nav>
<div data-nyxdf-tabs>
  <div role="tablist" class="tabs">
    <button type="button" role="tab" class="tab-trigger active" aria-selected="true" aria-controls="tab-ov" tabindex="0">Overview</button>
    <button type="button" role="tab" class="tab-trigger" aria-selected="false" aria-controls="tab-us" tabindex="-1">Usage</button>
  </div>
  <div class="tab-content mt-2">
    <div class="tab-pane active" id="tab-ov" role="tabpanel"><p>Overview content.</p></div>
    <div class="tab-pane" id="tab-us" role="tabpanel"><p>Usage content.</p></div>
  </div>
</div>
<nav><ul class="pagination">
  <li><a class="page-link" href="#" aria-disabled="true" aria-label="Previous page">‹</a></li>
  <li><a class="page-link active" href="#" aria-current="page">1</a></li>
  <li><a class="page-link" href="#">2</a></li>
  <li><a class="page-link" href="#" aria-label="Next page">›</a></li>
</ul></nav>
```

`nav nav-tabs` styles link-based tabs; `nav-vertical` stacks them.

### Accordion, list group, menu and tree **JS**

```html demo flow
<div class="accordion" data-nyxdf-accordion>
  <details class="accordion-item" name="demo-acc-1">
    <summary class="accordion-button">Section A</summary>
    <div class="accordion-body"><p>Content for A.</p></div>
  </details>
  <details class="accordion-item" name="demo-acc-1">
    <summary class="accordion-button">Section B</summary>
    <div class="accordion-body"><p>Content for B.</p></div>
  </details>
</div>
<ul class="list-group list-group-flush" style="max-width: 18rem">
  <li class="list-group-item list-group-item-action">Inbox</li>
  <li class="list-group-item list-group-item-action active">Starred</li>
  <li class="list-group-item list-group-item-action disabled">Drafts</li>
</ul>
<ul class="menu" style="max-width: 16rem">
  <li class="menu-header">General</li>
  <li class="menu-item"><a class="menu-link active" href="#" aria-current="page">Dashboard</a></li>
  <li class="menu-item"><a class="menu-link" href="#">Projects</a></li>
  <li class="menu-divider"></li>
  <li class="menu-item"><a class="menu-link" href="#">Settings</a></li>
</ul>
```

## Overlays

```html demo flow
<div class="cluster">
  <button class="btn btn-primary" data-toggle="modal" data-target="#demo-modal" type="button">Modal</button>
  <button class="btn btn-secondary" data-toggle="offcanvas" data-target="#demo-drawer" type="button">Offcanvas</button>
  <div class="dropdown">
    <button class="btn btn-ghost dropdown-toggle" data-toggle="dropdown" type="button">Dropdown</button>
    <ul class="dropdown-menu">
      <li><a class="dropdown-item" href="#">Edit</a></li>
      <li><hr class="dropdown-divider"></li>
      <li><a class="dropdown-item dropdown-item-danger" href="#">Delete</a></li>
    </ul>
  </div>
  <button class="btn btn-ghost" data-tooltip="Pure CSS tooltip" type="button">Tooltip</button>
  <button class="btn btn-ghost" data-toggle="popover" data-popover="Popover content here" data-popover-title="Title" type="button">Popover</button>
</div>
<dialog class="modal" id="demo-modal" aria-labelledby="demo-modal-title">
  <div class="modal-header">
    <h2 class="modal-title" id="demo-modal-title">Export</h2>
    <button class="modal-close" data-toggle="modal" data-target="#demo-modal" aria-label="Close" type="button">✕</button>
  </div>
  <div class="modal-body"><p>Native <code>&lt;dialog&gt;</code> — focus trap and Escape are built in.</p></div>
  <div class="modal-footer">
    <button class="btn btn-ghost" data-toggle="modal" data-target="#demo-modal" type="button">Cancel</button>
    <button class="btn btn-primary" data-toggle="modal" data-target="#demo-modal" type="button">Download</button>
  </div>
</dialog>
<dialog class="offcanvas" id="demo-drawer" aria-labelledby="demo-drawer-title">
  <div class="offcanvas-header">
    <h3 class="offcanvas-title" id="demo-drawer-title">Menu</h3>
    <button class="close close--sm" data-toggle="offcanvas" data-target="#demo-drawer" aria-label="Close" type="button"></button>
  </div>
  <div class="offcanvas-body">
    <ul class="nav nav-vertical">
      <li class="nav-item"><a class="nav-link active" href="#" aria-current="page">Dashboard</a></li>
      <li class="nav-item"><a class="nav-link" href="#">Projects</a></li>
    </ul>
  </div>
</dialog>
```

All overlays are native `<dialog>` elements — focus trapping and Escape
come from the platform; the runtime wires the `data-toggle` triggers.

## Toasts **JS**

```js
import Nyxvirali from "./js/nyxvirali-design.js"; // auto-initializes on import
Nyxvirali.toast({ message: "Saved successfully.", variant: "success" });
```

`toast({ title, message, variant, delay, position })` renders into a
`.toast-stack` region (created on demand), announces politely and
auto-dismisses. Variants: `info`, `success`, `warning`, `danger`.

## Data display

### Tables

```html demo flow
<div class="table-wrap">
  <table class="table table-striped">
    <thead><tr><th>Name</th><th>Status</th><th>Scans</th></tr></thead>
    <tbody>
      <tr><td>hero.png</td><td><span class="badge badge-success">Live</span></td><td>1,204</td></tr>
      <tr><td>poster.jpg</td><td><span class="badge badge-warning">Test</span></td><td>87</td></tr>
      <tr><td>menu.svg</td><td><span class="badge badge-danger">Off</span></td><td>0</td></tr>
    </tbody>
  </table>
</div>
```

### Carousel **JS**

```html demo flow
<div class="carousel" data-nyxdf-carousel data-interval="5000" style="max-width: 26rem">
  <div class="carousel-inner">
    <div class="carousel-item active"><div class="card"><div class="card-body"><h3>Slide 1</h3><p class="text-muted">Scroll-snap carousel — swipe, drag or use the arrows.</p></div></div></div>
    <div class="carousel-item"><div class="card"><div class="card-body"><h3>Slide 2</h3><p class="text-muted">Autoplay pauses on hover and keyboard focus.</p></div></div></div>
  </div>
  <button class="carousel-control carousel-control-prev" aria-label="Previous" type="button">‹</button>
  <button class="carousel-control carousel-control-next" aria-label="Next" type="button">›</button>
  <div class="carousel-indicators"><button class="active" aria-label="Slide 1" type="button"></button><button aria-label="Slide 2" type="button"></button></div>
</div>
```

### Combobox and tree **JS**

```html demo flow
<div class="combobox" data-options='["Apple","Banana","Cherry","Date","Elderberry"]' style="max-width: 20rem">
  <input type="text" class="form-control" placeholder="Type to search fruits…" aria-label="Choose a fruit">
  <ul class="combobox-list" hidden></ul>
</div>
<ul class="tree" data-nyxdf-tree style="max-width: 18rem">
  <li class="tree-item">
    <div class="tree-node" aria-expanded="true" tabindex="0">▾ src</div>
    <ul class="tree"><li class="tree-item"><div class="tree-node" tabindex="0">index.html</div></li></ul>
  </li>
</ul>
```
