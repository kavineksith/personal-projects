---
title: Layout
description: Containers, explicit grids, and the stack / cluster / switcher primitives — plus the sidebar layout pattern.
---

Nyxvirali UI Framework's layout layer has five tools: **containers** (five widths plus
container queries), an **explicit grid** system, and the **stack /
cluster / switcher** one-dimensional primitives.

## Containers

| Class                          | Behavior                                   |
| ------------------------------ | ------------------------------------------ |
| `xvrlui-container`             | centered, comfortable max-width            |
| `xvrlui-container-narrow`      | reading-measure width                      |
| `xvrlui-container-wide`        | extended width                             |
| `xvrlui-container-fluid`       | full width, gutters preserved              |
| `xvrlui-container-query`       | establishes a container query context      |
| `xvrlui-container-query-named` | named container context for scoped queries |

```html demo
<div class="xvrlui-container-narrow">
  <p class="xvrlui-p-4 xvrlui-bg-panel xvrlui-rounded-md xvrlui-text-center">
    A narrow, reading-measure container.
  </p>
</div>
```

## Grids

NYXUI uses explicit CSS grid utilities rather than a 12-column shorthand —
compose `xvrlui-grid`-style classes directly:

| Utility                                              | Purpose                      |
| ---------------------------------------------------- | ---------------------------- |
| `xvrlui-grid-cols-{1-12}`                            | fixed track count            |
| `xvrlui-grid-auto` / `xvrlui-grid-auto-fill`         | auto tracks                  |
| `xvrlui-col-span-{1-12}` / `xvrlui-row-span-{1-12}`  | cell spanning                |
| `xvrlui-col-auto` / `xvrlui-row-auto`                | auto-placement               |
| `xvrlui-gap-*` / `xvrlui-gap-x-*` / `xvrlui-gap-y-*` | gutters (full spacing scale) |

```html demo flow
<div
  class="xvrlui-d-grid xvrlui-grid-cols-2 xvrlui-gap-4"
  style="max-width: 30rem"
>
  <div class="xvrlui-p-4 xvrlui-bg-panel xvrlui-rounded-md xvrlui-text-center">
    1
  </div>
  <div class="xvrlui-p-4 xvrlui-bg-panel xvrlui-rounded-md xvrlui-text-center">
    2
  </div>
  <div
    class="xvrlui-p-4 xvrlui-bg-card xvrlui-rounded-md xvrlui-text-center xvrlui-col-span-2"
  >
    col-span-2
  </div>
</div>
```

Responsive: prefix any grid utility with `xvrlui-xs-`, `xvrlui-sm-`,
`xvrlui-md-`, `xvrlui-lg-`, `xvrlui-xl-`, `xvrlui-2xl-`.

## Stack — vertical rhythm

```html demo
<div class="xvrlui-stack" style="max-width: 22rem">
  <div class="xvrlui-p-3 xvrlui-bg-panel xvrlui-rounded-sm">First</div>
  <div class="xvrlui-p-3 xvrlui-bg-panel xvrlui-rounded-sm">Second</div>
  <div class="xvrlui-p-3 xvrlui-bg-panel xvrlui-rounded-sm">Third</div>
</div>
```

The gap is the `--xvrlui-stack-gap` custom property — tune it per instance:

```html demo
<div class="xvrlui-stack" style="--xvrlui-stack-gap: 0.5rem; max-width: 22rem">
  <div class="xvrlui-p-3 xvrlui-bg-card xvrlui-rounded-sm">Tighter</div>
  <div class="xvrlui-p-3 xvrlui-bg-card xvrlui-rounded-sm">Rhythm</div>
</div>
```

## Cluster — wrapping rows

```html demo
<div class="xvrlui-cluster">
  <button class="xvrlui-btn xvrlui-btn--primary" type="button">Save</button>
  <button class="xvrlui-btn xvrlui-btn--secondary" type="button">Cancel</button>
  <span class="xvrlui-badge xvrlui-badge--success">Autosaved</span>
</div>
```

Gap scales with `--xvrlui-cluster-gap`.

## Center and switcher

`xvrlui-center` centers a single child; `xvrlui-switcher` lays children
side-by-side when there is room and stacks them when there is not:

```html demo
<div class="xvrlui-switcher">
  <div class="xvrlui-card">
    <div class="xvrlui-card__body xvrlui-text-center">Card A</div>
  </div>
  <div class="xvrlui-card">
    <div class="xvrlui-card__body xvrlui-text-center">Card B</div>
  </div>
</div>
```

## Sidebar layout

`xvrlui-sidebar-layout` is the two-column app-shell pattern (nav rail + main)
with a collapsible inline region:

```html demo
<div class="xvrlui-sidebar-layout" style="min-height: 12rem">
  <aside class="xvrlui-p-4 xvrlui-bg-panel">Sidebar</aside>
  <div class="xvrlui-p-4">Main region</div>
</div>
```

## Aspect ratios

Media frames via `xvrlui-aspect-{ratio}`: `square`, `portrait`, `video`
(16:9), `wide`, `auto`.
