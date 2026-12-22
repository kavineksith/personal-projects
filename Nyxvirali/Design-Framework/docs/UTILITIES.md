---
title: Utilities
description: The complete Nyxvirali Design Framework utility API — a 20-step spacing scale, type utilities, semantic color roles, flex, display and responsive variants.
---

The utility layer mirrors Bootstrap's ergonomics with NYXVIRALI's token system.

> **Naming convention (read this first):** utility class names are split by
> family in the compiled CSS. **Spacing utilities are bare** — `.mt-2`,
> `.p-4`, `.mx-auto` (no `nyxdf-` prefix; the spacing generator does not
> apply `$prefix`). **Every other utility family is prefixed** —
> `.nyxdf-text-center`, `.nyxdf-bg-sunken`, `.nyxdf-flex`,
> `.nyxdf-rounded-md`. The examples below use bare spacing names and
> prefixed names for everything else, exactly as the compiled
> `dist/nyxvirali-design.css` emits them.

Utilities accept **responsive variants** — prefix with a breakpoint:

| Prefix | Applies from |
| --- | --- |
| *(none)* | 0 — always |
| `sm-` | 576px |
| `md-` | 768px |
| `lg-` | 1024px |
| `xl-` | 1280px |

## Spacing

Pattern: `{p|m}{side?}-{step}` — sides `t` `b` `s` `e` `x` `y`. The scale
runs to 9rem:

| Step | Value | Step | Value | Step | Value |
| --- | --- | --- | --- | --- | --- |
| `0` | `0` | `5` | `1.25rem` | `14` | `3.5rem` |
| `1` | `0.25rem` | `6` | `1.5rem` | `16` | `4rem` |
| `2` | `0.5rem` | `8` | `2rem` | `20` | `5rem` |
| `3` | `0.75rem` | `10` | `2.5rem` | `24` | `6rem` |
| `4` | `1rem` | `12` | `3rem` | `28`/`32`/`36` | `7`/`8`/`9rem` |

`m-auto` / `mx-auto` center; `gap-*` sets grid/flex gutters on the same
scale.

```html demo
<div class="stack" style="max-width: 20rem">
  <div class="p-2 nyxdf-bg-sunken nyxdf-rounded-md nyxdf-text-center">p-2</div>
  <div class="p-6 nyxdf-bg-sunken nyxdf-rounded-md nyxdf-text-center">p-6</div>
  <div class="p-12 nyxdf-bg-sunken nyxdf-rounded-md nyxdf-text-center">p-12</div>
</div>
```

## Typography

| Utility | Values |
| --- | --- |
| `fs-{size}` | `xs` 12 · `sm` 13 · `ui` 14 · `md` 16 · `body` 18 · `lg` 20 · `xl` 22 · `title` 24 · `2xl` 28 · `3xl` 32 |
| `fw-{weight}` | `normal` `medium` `semibold` `bold` |
| `text-{role}` | `ink` `bone` `muted` `default` `primary` `secondary` `good` `warn` `danger` `info` |
| `text-{align}` | `start` `center` `end` |
| `text-{transform}` | `capitalize` `uppercase` `lowercase` |
| `text-decoration-{style}` | `none` `underline` `overline` `line-through` |
| `text-balance` | balanced line breaking |
| `truncate` | one-line ellipsis |

```html demo
<p class="fs-3xl fw-bold">Large display text</p>
<p class="text-muted fs-sm">Muted secondary copy.</p>
<p class="text-uppercase fs-xs" style="letter-spacing: 0.08em;">Overline label</p>
```

## Colors

Semantic, theme-following roles (the theme is the source of truth — no raw
hex ramps):

| Utility family | Roles |
| --- | --- |
| `bg-{role}` | `primary` `secondary` `ink` `bone` `panel` `card` `field` `fill` `chip` `line` `muted` `raised` `sunken` `overlay` `good` `warn` `danger` `info` |
| `text-{role}` | same roles, tuned for text contrast |
| `bg-gradient-to-{r,l,t,b}` | gradient direction (pair with `from-*` / `to-primary` / `to-transparent` stops) |

```html demo
<div class="cluster">
  <span class="p-2 rounded-sm bg-panel">bg-panel</span>
  <span class="p-2 rounded-sm bg-card">bg-card</span>
  <span class="p-2 rounded-sm text-good bg-sunken">text-good</span>
  <span class="p-2 rounded-sm text-danger bg-sunken">text-danger</span>
</div>
```

## Display and flexbox

| Utility | Values |
| --- | --- |
| `d-{display}` | `none` `block` `inline` `inline-block` `flex` `inline-flex` `grid` `inline-grid` `contents` |
| `flex-{direction}` | `row` `column` (+ `-reverse`) |
| `flex-{wrap}` | `wrap` `wrap-reverse` `nowrap` |
| `items-{align}` | `start` `center` `end` `baseline` `stretch` |
| `justify-{align}` | `start` `center` `end` `between` `around` `evenly` |
| `gap-*` | spacing-scale gutters |

## Borders, radius and shadows

| Utility | Values |
| --- | --- |
| `border` | 1px logical border |
| `rounded-{size}` | `none` `xs` `sm` `md` `lg` `xl` `pill` `circle` |
| shadow steps | token-driven (`shadow-xs` … `shadow-xl`) |

```html demo
<div class="cluster">
  <span class="p-3 border rounded-sm">sm</span>
  <span class="p-3 border rounded-md">md</span>
  <span class="p-3 border rounded-pill">pill</span>
</div>
```

## Sizing, position and visibility

Widths and heights on the spacing scale plus `w-full` `w-fit` `h-full`
`h-screen`; `pos-{mode}` (`static` `relative` `absolute` `fixed` `sticky`),
z-index on the token scale, `overflow-*`, `object-*`, `d-none` responsive
variants, and `sr-only` / `visually-hidden` helpers.

## The JIT build

`npm run build:jit` scans your templates and emits `dist/nyxvirali-design.jit.css`
containing only the classes you actually use — the same utilities, a
fraction of the bytes.
