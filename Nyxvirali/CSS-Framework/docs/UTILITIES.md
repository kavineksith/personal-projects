---
title: Utilities
description: The complete Nyxvirali CSS utility API — spacing, typography, color scales, flexbox, grid, borders, effects and more, all with responsive variants.
---

Nyxvirali CSS ships a full utility layer generated from a configurable Sass API.
Every utility accepts **responsive variants** — prefix the class with a
breakpoint and it applies from that width up.

| Prefix      | Applies from |
| ----------- | ------------ |
| _(none)_    | 0 — always   |
| `xvrl-sm-`  | 480px        |
| `xvrl-md-`  | 768px        |
| `xvrl-lg-`  | 1024px       |
| `xvrl-xl-`  | 1280px       |
| `xvrl-2xl-` | 1536px       |

```html demo
<div class="xvrl-row">
  <div class="xvrl-col-12 xvrl-col-md-6 xvrl-col-lg-4">
    <div
      class="xvrl-p-3 xvrl-bg-surface-sunken xvrl-border xvrl-rounded-md xvrl-text-center"
    >
      responsive column
    </div>
  </div>
  <div class="xvrl-col-12 xvrl-col-md-6 xvrl-col-lg-8">
    <div
      class="xvrl-p-3 xvrl-bg-surface-sunken xvrl-border xvrl-rounded-md xvrl-text-center xvrl-md-text-end"
    >
      xvrl-md-text-end
    </div>
  </div>
</div>
```

## Spacing

The spacing scale is the backbone of every margin and padding utility — 10
steps on a `0.25rem` base, growing progressively:

| Step | Value     | Step | Value    |
| ---- | --------- | ---- | -------- |
| `0`  | `0`       | `6`  | `2rem`   |
| `1`  | `0.25rem` | `7`  | `2.5rem` |
| `2`  | `0.5rem`  | `8`  | `3rem`   |
| `3`  | `0.75rem` | `9`  | `4rem`   |
| `4`  | `1rem`    | `10` | `5rem`   |
| `5`  | `1.5rem`  |      |          |

Pattern: `xvrl-{p|m}{side?}-{step}` where side is one of
`t` `b` `s` (inline-start) `e` (inline-end) `x` `y` — or nothing for all
sides. Margins add `-n` negative steps (`xvrl-mt-n2` → `margin-top: -0.5rem`)
and `auto` (`xvrl-mx-auto`).

```html demo
<div class="xvrl-stack" style="max-width: 22rem">
  <div class="xvrl-p-2 xvrl-bg-surface-sunken xvrl-rounded-md xvrl-text-center">
    xvrl-p-2
  </div>
  <div class="xvrl-p-6 xvrl-bg-surface-sunken xvrl-rounded-md xvrl-text-center">
    xvrl-p-6
  </div>
  <div
    class="xvrl-p-10 xvrl-bg-surface-sunken xvrl-rounded-md xvrl-text-center"
  >
    xvrl-p-10
  </div>
</div>
```

Gap utilities follow the same steps: `xvrl-gap-{0-10}`, plus `xvrl-col-gap-*` and
`xvrl-row-gap-*` for grid and flex contexts.

## Typography

| Utility                             | Values                                                                 |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `xvrl-fs-{size}`                    | `xs` 12px · `sm` 14px · `base` 16px · `lg`…`7xl` fluid `clamp()`       |
| `xvrl-fw-{weight}`                  | `normal` · `medium` · `semibold` · `bold`                              |
| `xvrl-leading-{lead}`               | `tight` · `snug` · `normal` · `relaxed`                                |
| `xvrl-tracking-{track}`             | `tighter` · `tight` · `normal` · `wide` · `wider` · `widest`           |
| `xvrl-transform-{case}`             | `lowercase` · `uppercase` · `capitalize` · `none`                      |
| `xvrl-text-{align}`                 | `start` · `center` · `end` · `justify`                                 |
| `xvrl-text-wrap-{mode}`             | `wrap` · `nowrap` · `balance` · `pretty`                               |
| `xvrl-whitespace-{mode}`            | `normal` · `nowrap` · `pre` · `pre-line` · `pre-wrap` · `break-spaces` |
| `xvrl-font-{family}`                | `sans` · `mono`                                                        |
| `xvrl-h1` … `xvrl-h6`, `xvrl-small` | heading/label shortcuts matching element defaults                      |
| `xvrl-truncate`                     | one-line ellipsis clip                                                 |

```html demo
<p class="xvrl-fs-2xl xvrl-fw-bold xvrl-tracking-tight">Fluid display text</p>
<p class="xvrl-text-muted xvrl-fs-sm">
  Body copy in muted tone, sized down with xvrl-fs-sm.
</p>
<p
  class="xvrl-transform-uppercase xvrl-fs-xs xvrl-tracking-widest xvrl-text-subtle"
>
  Overline label
</p>
```

## Colors

Every palette exposes 11 shades (`50` `100` … `900` `950`) as background,
text and border utilities — `xvrl-bg-{palette}-{shade}`, `xvrl-text-{palette}-{shade}`,
`xvrl-border-{palette}-{shade}`:

| Palette                                | Semantic role               |
| -------------------------------------- | --------------------------- |
| `brand`                                | the interactive accent ramp |
| `success`, `warning`, `danger`, `info` | status ramps                |
| `neutral`                              | UI chrome, text, borders    |

Plus token-bound shortcuts that follow the active theme automatically:

| Utility                                                                             | Effect            |
| ----------------------------------------------------------------------------------- | ----------------- |
| `xvrl-bg-surface` / `xvrl-bg-sunken` / `xvrl-bg-raised`                             | themed surfaces   |
| `xvrl-bg-primary` … `xvrl-bg-info`                                                  | semantic fills    |
| `xvrl-text-muted` / `xvrl-text-subtle` / `xvrl-text-inverted` / `xvrl-text-default` | themed text       |
| `xvrl-border-color-default` / `-strong` / `-primary` / `-danger`                    | themed borders    |
| `xvrl-link-primary` … `xvrl-link-danger`                                            | colored link text |

```html demo
<div class="xvrl-cluster">
  <span class="xvrl-badge xvrl-badge--primary">Primary</span>
  <span class="xvrl-p-2 xvrl-rounded-md xvrl-bg-brand-50 xvrl-text-brand-700"
    >bg-brand-50 / text-brand-700</span
  >
  <span class="xvrl-p-2 xvrl-rounded-md xvrl-bg-danger-50 xvrl-text-danger-700"
    >bg-danger-50 / text-danger-700</span
  >
</div>
```

Gradients compose from stops: `xvrl-bg-gradient-to-{r,l,t,b}` with
`xvrl-from-{color}` and `xvrl-to-{color}`:

```html demo
<div
  class="xvrl-bg-gradient-to-r xvrl-from-primary xvrl-to-info xvrl-rounded-lg"
  style="height: 2.5rem"
  aria-hidden="true"
></div>
```

## Layout & display

| Utility                            | Values                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------- |
| `xvrl-d-{display}`                 | `none` `block` `inline` `inline-block` `flex` `inline-flex` `grid` `inline-grid` `contents` |
| `xvrl-flex-{direction}`            | `row` `column` `row-reverse` `column-reverse`                                               |
| `xvrl-flex-wrap-{mode}`            | `wrap` `wrap-reverse` `nowrap`                                                              |
| `xvrl-items-{align}`               | `start` `center` `end` `baseline` `stretch`                                                 |
| `xvrl-justify-{align}`             | `start` `center` `end` `between` `around` `evenly`                                          |
| `xvrl-self-{align}`                | `auto` `start` `center` `end` `stretch`                                                     |
| `xvrl-grow-0/1`, `xvrl-shrink-0/1` | flex grow/shrink                                                                            |
| `xvrl-basis-{size}`                | `0` `auto` `full` `half` `quarter` `third` `two-thirds` `three-quarters`                    |
| `xvrl-grid-cols-{n}`               | 1–12 explicit grid tracks                                                                   |
| `xvrl-col-span-{n}`                | span 1–12, `auto`, `full`                                                                   |
| `xvrl-grid-flow-{mode}`            | `row` `column` (+`-dense`)                                                                  |
| `xvrl-place-items-{align}`         | `start` `center` `end` `stretch`                                                            |
| `xvrl-place-content-{align}`       | `start` `center` `end` `between` `around` `evenly`                                          |
| `xvrl-order-{n}`                   | `0-5`, `first`, `last`                                                                      |

```html demo
<div
  class="xvrl-d-flex xvrl-items-center xvrl-justify-between xvrl-p-4 xvrl-border xvrl-rounded-md"
  style="max-width: 26rem"
>
  <span>xvrl-d-flex · items-center</span>
  <span class="xvrl-badge xvrl-badge--success">justify-between</span>
</div>
```

## Sizing

`xvrl-w-{size}` and `xvrl-h-{size}` accept `auto` `full` `screen` `dvh` `fit`
`min` `max` (plus `xvrl-w-half`); `xvrl-min-w-*` / `xvrl-min-h-*` cover minimums
(`0` `full` `screen` `dvh` `fit` `min` `max`); `xvrl-mw-*` caps widths
(`prose` `screen-sm` `screen-md` `screen-lg` `screen-xl` `full` `none`).

## Borders & radius

| Utility                              | Values                                  |
| ------------------------------------ | --------------------------------------- |
| `xvrl-border` / `xvrl-border-{side}` | `s` `e` `t` `b` `x` `y` — logical sides |
| `xvrl-border-{width}`                | `0` `1` `2` `4`                         |
| `xvrl-border-style-{style}`          | `solid` `dashed` `dotted` `none`        |
| `xvrl-rounded-{size}`                | `none` `sm` `md` `lg` `xl` `2xl` `full` |
| `xvrl-ring` / `xvrl-ring-{width}`    | `0` `1` `2`, with `xvrl-ring-offset-2`  |

```html demo
<div class="xvrl-cluster">
  <span class="xvrl-p-3 xvrl-border xvrl-rounded-none">rounded-none</span>
  <span class="xvrl-p-3 xvrl-border xvrl-rounded-md">rounded-md</span>
  <span class="xvrl-p-3 xvrl-border xvrl-rounded-full">rounded-full</span>
  <span class="xvrl-p-3 xvrl-border-2 xvrl-border-style-dashed xvrl-rounded-lg"
    >dashed</span
  >
</div>
```

## Effects & visibility

| Utility                                   | Values                                                                            |
| ----------------------------------------- | --------------------------------------------------------------------------------- |
| `xvrl-shadow-{size}`                      | `none` `sm` `md` `lg` `xl`                                                        |
| `xvrl-opacity-{n}`                        | `0` `25` `50` `75` `100`                                                          |
| `xvrl-overflow-{mode}`                    | `visible` `hidden` `clip` `auto` `scroll` (+ `-x-` / `-y-`)                       |
| `xvrl-pos-{mode}`                         | `static` `relative` `absolute` `fixed` `sticky`                                   |
| `xvrl-z-{layer}`                          | `auto` `dropdown` `sticky` `fixed` `backdrop` `modal` `popover` `tooltip` `toast` |
| `xvrl-visibility-{mode}`                  | `visible` `hidden` `collapse`                                                     |
| `xvrl-sr-only`, `xvrl-visually-hidden`    | screen-reader-only content                                                        |
| `xvrl-cursor-{type}`                      | `pointer` `help` `not-allowed` `wait` `grab` …                                    |
| `xvrl-select-{mode}`                      | `auto` `text` `all` `none`                                                        |
| `xvrl-object-{fit}` / `xvrl-object-pos-*` | media fit & position                                                              |

## Content flow

| Utility                                                          | Purpose                                        |
| ---------------------------------------------------------------- | ---------------------------------------------- |
| `xvrl-float-{start,end,none}` + `xvrl-clear-*` + `xvrl-clearfix` | legacy float layouts                           |
| `xvrl-list-style-{style}`                                        | `disc` `decimal` `square` `lower-alpha` `none` |
| `xvrl-break-{mode}`                                              | `normal` `words` `all`                         |
| `xvrl-text-overflow-{mode}`                                      | `clip` `ellipsis`                              |

## Customizing the utility API

The utility layer is generated from Sass maps in `scss/utilities/` — add a
step, a palette or a whole family there and rebuild. The JIT build
(`nyxvirali.config.mjs`) and PurgeCSS build respect the same configuration, so
your custom utilities flow through every build path.

```scss
// scss/utilities/_api.scss (excerpt) — the spacing map drives p/m/gap
$spacing: (
  "0": 0,
  "1": 0.25rem,
  "2": 0.5rem,
  /* … */ "10": 5rem,
);
```
