---
title: Utilities
description: The complete Nyxvirali UI Framework utility API — a 21-step spacing scale, typographic roles, semantic colors, flex, grid and positioning, at six breakpoints.
---

The utility layer is generated from the same token maps as the components,
so utilities and components can never drift apart. Every utility accepts
**responsive variants** — prefix with a breakpoint and it applies from that
width up.

| Prefix        | Applies from |
| ------------- | ------------ |
| _(none)_      | 0 — always   |
| `xvrlui-xs-`  | 375px        |
| `xvrlui-sm-`  | 576px        |
| `xvrlui-md-`  | 810px        |
| `xvrlui-lg-`  | 1024px       |
| `xvrlui-xl-`  | 1200px       |
| `xvrlui-2xl-` | 1440px       |

## Spacing

Pattern: `xvrlui-{p|m}{side?}-{step}` — sides are `t` `b` `l` `r` `x` `y`,
plus `xvrlui-gap-*` for grid/flex gutters. The 21-step scale:

| Step  | Value      | Step  | Value      | Step | Value     |
| ----- | ---------- | ----- | ---------- | ---- | --------- |
| `0`   | `0`        | `2-5` | `0.625rem` | `8`  | `2rem`    |
| `px`  | `1px`      | `3`   | `0.75rem`  | `9`  | `2.25rem` |
| `0-5` | `0.125rem` | `3-5` | `0.875rem` | `10` | `2.5rem`  |
| `1`   | `0.25rem`  | `4`   | `1rem`     | `12` | `3rem`    |
| `1-5` | `0.375rem` | `5`   | `1.25rem`  | `14` | `3.5rem`  |
| `2`   | `0.5rem`   | `6`   | `1.5rem`   | `16` | `4rem`    |
|       |            | `7`   | `1.75rem`  | `20` | `5rem`    |
|       |            |       |            | `24` | `6rem`    |

`xvrlui-m-auto` / `xvrlui-mx-auto` center elements; utilities are emitted with
`!important` so they always win against component padding.

```html demo
<div class="xvrlui-stack" style="max-width: 20rem">
  <div class="xvrlui-p-2 xvrlui-bg-panel xvrlui-rounded-sm xvrlui-text-center">
    xvrlui-p-2
  </div>
  <div class="xvrlui-p-6 xvrlui-bg-panel xvrlui-rounded-sm xvrlui-text-center">
    xvrlui-p-6
  </div>
  <div class="xvrlui-p-12 xvrlui-bg-panel xvrlui-rounded-sm xvrlui-text-center">
    xvrlui-p-12
  </div>
</div>
```

## Typography

| Utility                                   | Values                                                                       |
| ----------------------------------------- | ---------------------------------------------------------------------------- |
| `xvrlui-fs-{size}`                        | `xs` `sm` `base` `lg` `xl` `2xl` `3xl` `4xl` `display`                       |
| `xvrlui-type-{role}`                      | `display` `title` `body` `ui` `mono` — size + line-height + tracking bundles |
| `xvrlui-font-{weight}`                    | `normal` `medium` `semibold` `bold`                                          |
| `xvrlui-{uppercase,lowercase,capitalize}` | text transforms                                                              |
| `xvrlui-text-{align}`                     | `start` `center` `end` `left` `right`                                        |
| `xvrlui-truncate`                         | one-line ellipsis                                                            |
| `xvrlui-font-{sans,mono}`                 | font stacks                                                                  |
| `xvrlui-nowrap`                           | prevent wrapping                                                             |
| `xvrlui-break-words`                      | break long words                                                             |

```html demo
<p class="xvrlui-type-display" style="font-size: 2.25rem">Display role</p>
<p class="xvrlui-type-ui xvrlui-text-muted">
  UI role — small, medium weight, for controls and labels.
</p>
<p class="xvrlui-uppercase xvrlui-text-muted">Overline label</p>
```

## Colors

Semantic, theme-following utilities (no raw hex ramps — the theme is the
source of truth):

| Utility              | Values                                      |
| -------------------- | ------------------------------------------- |
| `xvrlui-bg-{role}`   | `bone` `panel` `card` `field` `ink` `lilac` |
| `xvrlui-text-{role}` | `ink` `muted` `good` `warn` `danger`        |

```html demo
<div class="xvrlui-cluster">
  <span class="xvrlui-p-2 xvrlui-rounded-sm xvrlui-bg-lilac">bg-lilac</span>
  <span class="xvrlui-p-2 xvrlui-rounded-sm xvrlui-bg-card">bg-card</span>
  <span class="xvrlui-p-2 xvrlui-rounded-sm xvrlui-text-good xvrlui-bg-panel"
    >text-good</span
  >
  <span class="xvrlui-p-2 xvrlui-rounded-sm xvrlui-text-danger xvrlui-bg-panel"
    >text-danger</span
  >
</div>
```

## Display, flex and grid

| Utility                                                              | Values                                                                                      |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `xvrlui-d-{display}`                                                 | `none` `block` `inline` `inline-block` `flex` `inline-flex` `grid` `inline-grid` `contents` |
| `xvrlui-flex-{direction}`                                            | `row` `column` `row-reverse` `column-reverse`                                               |
| `xvrlui-flex-{wrap}`                                                 | `wrap` `wrap-reverse` `nowrap`                                                              |
| `xvrlui-flex-{sizing}`                                               | `1` `auto` `none` `initial`                                                                 |
| `xvrlui-grow` / `xvrlui-grow-0`, `xvrlui-shrink` / `xvrlui-shrink-0` | flex factors                                                                                |
| `xvrlui-items-{align}`                                               | `start` `center` `end` `baseline` `stretch`                                                 |
| `xvrlui-justify-{align}`                                             | `start` `center` `end` `between` `around` `evenly`                                          |
| `xvrlui-self-{align}`                                                | `auto` `start` `center` `end` `baseline` `stretch`                                          |
| `xvrlui-content-{align}`                                             | `start` `center` `end` `between` `around` `stretch`                                         |
| `xvrlui-grid-cols-{1-12}` / `xvrlui-grid-auto{,-fill}`               | grid tracks                                                                                 |
| `xvrlui-col-span-{1-12}` / `xvrlui-row-span-{1-12}`                  | cell spanning                                                                               |

```html demo
<div
  class="xvrlui-d-flex xvrlui-items-center xvrlui-justify-between xvrlui-p-4 xvrlui-border xvrlui-rounded-md"
  style="max-width: 24rem"
>
  <span>items-center · justify-between</span>
  <span class="xvrlui-badge xvrlui-badge--success">flex</span>
</div>
```

## Sizing and spacing boxes

`xvrlui-w-{size}` / `xvrlui-h-{size}` accept `auto` `fit` `min` `max` `full`
`screen` and spacing steps (`xvrlui-w-3`, `xvrlui-h-16`, …); `xvrlui-min-w-*`,
`xvrlui-max-w-*`, `xvrlui-min-h-*`, `xvrlui-max-h-*` bound both ends.

## Borders, radius, shadows

| Utility                                      | Values                            |
| -------------------------------------------- | --------------------------------- |
| `xvrlui-border` / `xvrlui-border-{width}`    | `0` `2` `4` (default `1`)         |
| `xvrlui-border-top` / `xvrlui-border-bottom` | single-side borders               |
| `xvrlui-rounded-{size}`                      | `none` `xs` `sm` `md` `lg` `full` |
| `xvrlui-shadow-{size}`                       | `none` `sm` `md` `lg`             |

```html demo
<div class="xvrlui-cluster">
  <span class="xvrlui-p-3 xvrlui-border xvrlui-rounded-xs">xs</span>
  <span class="xvrlui-p-3 xvrlui-border xvrlui-rounded-md">md</span>
  <span class="xvrlui-p-3 xvrlui-border xvrlui-rounded-full">full</span>
  <span class="xvrlui-p-3 xvrlui-bg-card xvrlui-shadow-md xvrlui-rounded-md"
    >shadow-md</span
  >
</div>
```

## Positioning and visibility

| Utility                                                           | Values                                                    |
| ----------------------------------------------------------------- | --------------------------------------------------------- |
| `xvrlui-position-{mode}`                                          | `static` `relative` `absolute` `fixed` `sticky`           |
| `xvrlui-{top,bottom,left,right}-{n}` / `xvrlui-inset-{0,x-0,y-0}` | offsets                                                   |
| `xvrlui-z-{layer}`                                                | `0` `10` `20` `30` `40` `50` `auto`                       |
| `xvrlui-overflow-{mode}`                                          | `visible` `hidden` `clip` `auto` `scroll` (+ `-x-`/`-y-`) |
| `xvrlui-visible` / `xvrlui-invisible`                             | visibility                                                |
| `xvrlui-sr-only` / `xvrlui-not-sr-only`                           | screen-reader helpers                                     |
| `xvrlui-object-{fit}`                                             | `cover` `contain` `fill` `none` `scale-down`              |
| `xvrlui-opacity-{n}`                                              | `0` `50` `75` `100`                                       |
| `xvrlui-pointer-events-{mode}`                                    | `auto` `none`                                             |
| `xvrlui-select-none`, `xvrlui-cursor-{pointer,not-allowed}`       | interaction hints                                         |

## Aspect ratios

`xvrlui-aspect-{auto, square, portrait, video, wide}` — media frames that
preserve their ratio at any width.

## Customizing

The utility maps live in `src/scss/utilities/` and are generated from the
token layer — add a step or a family there and `npm run build` regenerates
everything, responsive variants included.
