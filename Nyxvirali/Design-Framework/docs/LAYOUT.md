---
title: Layout
description: Containers, the 12-column responsive grid, and the cluster / stack / flow primitives — plus aspect ratios for media.
---

The layout layer covers containers, a 12-column grid and three
one-dimensional primitives: **cluster** (wrapping rows), **stack**
(vertical rhythm) and **flow** (content rhythm). Everything is written in
logical properties, so RTL works without changes.

## Container

`container` centers content with a responsive max-width:

```html demo
<div class="container">
  <p class="p-4 bg-sunken rounded-md text-center">
    Container — centered, capped width, responsive gutters.
  </p>
</div>
```

## The grid: `row` + `col-*`

| Class pattern | Effect |
| --- | --- |
| `col-1` … `col-12` | span N of 12 tracks |
| `col-full` | span all tracks |
| `col-md-6` | span 6 from the `md` breakpoint up |
| `row--auto` | auto-sized columns |

Breakpoints: `sm` 576px · `md` 768px · `lg` 1024px · `xl` 1280px.

```html demo flow
<div class="row">
  <div class="col-full col-md-6"><div class="p-3 bg-primary text-center rounded-md" style="--nyxdf-on-primary: #fff">col-md-6</div></div>
  <div class="col-full col-md-6"><div class="p-3 bg-secondary text-center rounded-md">col-md-6</div></div>
  <div class="col-full col-md-4"><div class="p-3 bg-sunken border rounded-md text-center">col-md-4</div></div>
  <div class="col-full col-md-8"><div class="p-3 bg-sunken border rounded-md text-center">col-md-8</div></div>
</div>
```

> [!TIP]
> Stack on mobile, widen on desktop: pair `col-full` with `col-md-N`.

## Cluster — wrapping rows

```html demo
<div class="cluster">
  <button class="btn btn-primary" type="button">Save</button>
  <button class="btn btn-secondary" type="button">Cancel</button>
  <span class="badge badge-success">Autosaved</span>
</div>
```

Variants: `cluster--sm` (tighter gap), `cluster--between`
(space-between), `cluster--center` (centered both axes).

## Stack — vertical rhythm

```html demo
<div class="stack" style="max-width: 22rem">
  <div class="p-3 bg-sunken rounded-md">First</div>
  <div class="p-3 bg-sunken rounded-md">Second</div>
  <div class="p-3 bg-sunken rounded-md">Third</div>
</div>
```

Variants: `stack--sm`, `stack--lg`.

## Flow — prose rhythm

`flow` spaces *between* sibling elements (`margin-block-start` on
`* + *`, scaled by font size) — ideal for article-like content:

```html demo
<div class="flow" style="max-width: 24rem">
  <p><strong>Step 1.</strong> Install the package.</p>
  <p><strong>Step 2.</strong> Link the stylesheet.</p>
  <p><strong>Step 3.</strong> Mark up components.</p>
</div>
```

Variants: `flow--sm`, `flow--lg`.

## Aspect ratios and media frames

`ratio-{r}` frames preserve their ratio at any width — `1x1`, `2x3`,
`3x2`, `3x4`, `4x3`, `9x16`, `16x9`, `21x9`, `auto`, `square`, `video`:

```html demo
<div class="ratio-16x9 border rounded-lg" style="max-width: 24rem">
  <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='180'%3E%3Crect width='320' height='180' fill='%23a39ab8'/%3E%3C/svg%3E" alt="">
</div>
```
