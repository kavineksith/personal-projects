---
title: Layout
description: Containers, the 12-column grid, and the three layout primitives — stack, cluster and switcher — that remove 90% of your flexbox boilerplate.
---

Nyxvirali CSS treats layout as its own layer with four tools: a **container**,
a **12-column responsive grid**, and the **stack / cluster / switcher**
primitives for one-dimensional layouts. All of them use logical properties,
so RTL builds work without changes.

## Container

`xvrl-container` centers content with a max-width and responsive gutter:

```html demo
<div class="xvrl-container">
  <p class="xvrl-p-4 xvrl-bg-surface-sunken xvrl-text-center xvrl-rounded-md">
    Container content — centered, max-width capped, gutters scale with the
    viewport.
  </p>
</div>
```

| Utility          | Behavior                                                                |
| ---------------- | ----------------------------------------------------------------------- |
| `xvrl-container` | centered, `--xvrl-container-padding` gutters, fluid below the max width |

## The grid: `xvrl-row` + `xvrl-col-*`

Rows are CSS grid wrappers; columns span 1–12 tracks. Prefix any column class
with a breakpoint to change the span responsively.

| Class pattern                | Effect                                 |
| ---------------------------- | -------------------------------------- |
| `xvrl-col-1` … `xvrl-col-12` | span N of 12 tracks                    |
| `xvrl-col-auto`              | size to content                        |
| `xvrl-col-full`              | span all tracks                        |
| `xvrl-col-md-6`              | span 6 from the `md` breakpoint up     |
| `xvrl-offset-2`              | leave 2 tracks empty before the column |
| `xvrl-row--tight`            | remove the gutter                      |

Breakpoints: `sm` 480px · `md` 768px · `lg` 1024px · `xl` 1280px · `2xl` 1536px.

```html demo flow
<div class="xvrl-row">
  <div class="xvrl-col-12 xvrl-col-md-6">
    <div
      class="xvrl-p-3 xvrl-bg-primary xvrl-text-inverted xvrl-rounded-md xvrl-text-center"
    >
      xvrl-col-md-6
    </div>
  </div>
  <div class="xvrl-col-12 xvrl-col-md-6">
    <div
      class="xvrl-p-3 xvrl-bg-primary xvrl-text-inverted xvrl-rounded-md xvrl-text-center"
    >
      xvrl-col-md-6
    </div>
  </div>
  <div class="xvrl-col-12 xvrl-col-md-4">
    <div
      class="xvrl-p-3 xvrl-bg-surface-sunken xvrl-border xvrl-rounded-md xvrl-text-center"
    >
      xvrl-col-md-4
    </div>
  </div>
  <div class="xvrl-col-12 xvrl-col-md-8">
    <div
      class="xvrl-p-3 xvrl-bg-surface-sunken xvrl-border xvrl-rounded-md xvrl-text-center"
    >
      xvrl-col-md-8
    </div>
  </div>
</div>
```

> [!TIP]
> Stack on mobile, widen on desktop: pair `xvrl-col-12` with `xvrl-col-md-N` —
> the exact pattern used across these docs.

## Stack — vertical rhythm

`xvrl-stack` lays children out in a column with a consistent gap (`--xvrl-gutter`,
overridable per instance):

```html demo
<div class="xvrl-stack" style="max-width: 24rem">
  <div class="xvrl-p-3 xvrl-bg-surface-sunken xvrl-rounded-md">First</div>
  <div class="xvrl-p-3 xvrl-bg-surface-sunken xvrl-rounded-md">Second</div>
  <div class="xvrl-p-3 xvrl-bg-surface-sunken xvrl-rounded-md">Third</div>
</div>
```

| Variant          | Gap            |
| ---------------- | -------------- |
| `xvrl-stack--sm` | tighter        |
| `xvrl-stack`     | default gutter |
| `xvrl-stack--lg` | roomier        |

## Cluster — horizontal groups

`xvrl-cluster` is a wrapping flex row with a gap — buttons, chips, avatars,
filter bars:

```html demo
<div class="xvrl-cluster">
  <button class="xvrl-btn" type="button">Save</button>
  <button class="xvrl-btn xvrl-btn--secondary" type="button">Cancel</button>
  <span class="xvrl-badge xvrl-badge--success">Autosaved</span>
</div>
```

| Variant                 | Behavior                         |
| ----------------------- | -------------------------------- |
| `xvrl-cluster--sm`      | smaller gap                      |
| `xvrl-cluster--between` | `justify-content: space-between` |
| `xvrl-cluster--center`  | center on both axes              |

Dividers between cluster children come free with `xvrl-divide-x`:

```html demo
<div class="xvrl-cluster xvrl-divide-x">
  <span class="xvrl-px-3">Docs</span>
  <span class="xvrl-px-3">Components</span>
  <span class="xvrl-px-3">Utilities</span>
</div>
```

## Switcher — responsive side-by-side

`xvrl-switcher` shows children side by side when there is room and stacks them
on narrow containers. The switch point is the `--xvrl-switch-at` custom
property (default `30rem`) — tune it inline:

```html demo
<div class="xvrl-switcher">
  <div class="xvrl-card">
    <div class="xvrl-card__body xvrl-text-center">Card A</div>
  </div>
  <div class="xvrl-card">
    <div class="xvrl-card__body xvrl-text-center">Card B</div>
  </div>
</div>
```

## Flow — content rhythm

`xvrl-flow` adds vertical spacing _between_ sibling elements (`margin-block-start`
on `* + *`), driven by the `--xvrl-flow` variable (default `1em`, so it scales
with the text size). Use it for prose-like content blocks:

```html demo
<div class="xvrl-flow" style="max-width: 26rem">
  <p><strong>Step 1.</strong> Install the package.</p>
  <p><strong>Step 2.</strong> Link the stylesheet.</p>
  <p><strong>Step 3.</strong> Mark up components.</p>
</div>
```

| Variant         | Spacing                       |
| --------------- | ----------------------------- |
| `xvrl-flow--sm` | `0.5rem`                      |
| `xvrl-flow`     | `1em` (scales with font size) |
| `xvrl-flow--lg` | `1.5rem`                      |

## Aspect ratios

Media frames with fixed ratios via `xvrl-ratio`:

```html demo
<div class="xvrl-ratio xvrl-ratio-16x9 xvrl-border xvrl-rounded-lg">
  <img
    src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='180'%3E%3Crect width='320' height='180' fill='%2394a3b8'/%3E%3C/svg%3E"
    alt=""
  />
</div>
```

Available ratios: `xvrl-ratio-1x1`, `xvrl-ratio-4x3`, `xvrl-ratio-16x9`, `xvrl-ratio-21x9`.
