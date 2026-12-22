---
title: Theming
description: One semantic token layer drives every component — four bundled themes, a runtime theme manager, and a warm minimal palette tuned for readability.
---

Theming in Nyxvirali UI Framework is token-driven and semantic. The `--xvrlui-*` custom
properties define _roles_ — ink, bone, panel, line, accent — and every
component and utility consumes them. Switch the theme attribute and the
whole interface follows, live, without a reload.

## The four bundled themes

Set `data-xvrlui-theme` on `<html>` (or any subtree) to switch palettes:

| Theme       | Feel                                         |
| ----------- | -------------------------------------------- |
| `light`     | warm paper white (default)                   |
| `dark`      | deep warm charcoal                           |
| `ocean`     | cool blue-tinted surfaces                    |
| `visual-qr` | high-contrast lilac-tinted editorial palette |

```html
<html lang="en" data-xvrlui-theme="visual-qr"></html>
```

The **theme manager** switches themes at runtime and remembers the choice:

```js
import { NyxThemeManager } from "./src/js/core/theme-manager.js";

const themes = new NyxThemeManager(document);
themes.setTheme("ocean"); // apply and persist
themes.getTheme(); // → "ocean"
```

## Core token groups

### Semantic colors

| Token                   | Light     | Role               |
| ----------------------- | --------- | ------------------ |
| `--xvrlui-color-ink`    | `#111111` | primary text       |
| `--xvrlui-color-bone`   | `#f2eee8` | page background    |
| `--xvrlui-color-lilac`  | `#e0ddeb` | tinted surface     |
| `--xvrlui-color-panel`  | `#f6f5f9` | grouped surfaces   |
| `--xvrlui-color-card`   | `#eceaf1` | card surfaces      |
| `--xvrlui-color-field`  | `#e1dee8` | form fields        |
| `--xvrlui-color-line`   | `#dedbe5` | hairlines          |
| `--xvrlui-color-muted`  | `#625e6a` | secondary text     |
| `--xvrlui-color-accent` | `#7565a8` | interactive accent |
| `--xvrlui-color-focus`  | `#7565a8` | focus rings        |
| `--xvrlui-color-good`   | `#1f7a45` | success            |
| `--xvrlui-color-warn`   | `#7d5200` | warning            |
| `--xvrlui-color-danger` | `#b82c38` | destructive        |

Each role also ships interaction pairs (`--xvrlui-color-ink-hover`,
`--xvrlui-color-field-hover`, `--xvrlui-color-fill-hover`), on-color pairs
(`--xvrlui-color-on-accent`, `--xvrlui-color-on-danger`) and surface roles
(`--xvrlui-color-surface`, `-raised`, `--xvrlui-color-text`, `-muted`,
`--xvrlui-color-border`).

### Spacing

A 21-step scale (also the source of the spacing utilities):

| Token       | Value      | Token      | Value     |
| ----------- | ---------- | ---------- | --------- |
| `space-0`   | `0`        | `space-5`  | `1.25rem` |
| `space-px`  | `1px`      | `space-6`  | `1.5rem`  |
| `space-0-5` | `0.125rem` | `space-8`  | `2rem`    |
| `space-1`   | `0.25rem`  | `space-10` | `2.5rem`  |
| `space-1-5` | `0.375rem` | `space-12` | `3rem`    |
| `space-2`   | `0.5rem`   | `space-16` | `4rem`    |
| `space-2-5` | `0.625rem` | `space-20` | `5rem`    |
| `space-3`   | `0.75rem`  | `space-24` | `6rem`    |
| `space-3-5` | `0.875rem` |            |           |
| `space-4`   | `1rem`     |            |           |

### Typography

```css
--xvrlui-font-size-xs: 0.75rem; /* type-ui small */
--xvrlui-font-size-sm: 0.875rem;
--xvrlui-font-size-base: 1rem;
--xvrlui-font-size-lg: 1.125rem;
--xvrlui-font-size-xl: 1.25rem;
--xvrlui-font-size-2xl: 1.5rem; /* type-title */
--xvrlui-font-size-3xl: 1.875rem;
--xvrlui-font-size-4xl: 2.25rem;
--xvrlui-font-size-display: clamp(2.5rem, 1.756rem + 3.048vw, 4.5rem);
--xvrlui-line-height-tight: 1; /* display */
--xvrlui-line-height-heading: 1.2;
--xvrlui-line-height-body: 1.5;
--xvrlui-track-display: -0.03em;
--xvrlui-font-sans: "General Sans", ui-sans-serif, system-ui, sans-serif;
```

Five **typographic roles** map the scale to jobs — `xvrlui-type-display`,
`xvrlui-type-title`, `xvrlui-type-body`, `xvrlui-type-ui`, `xvrlui-type-mono`.

### Shape, depth and motion

```css
--xvrlui-radius-xs: 0.25rem;
--xvrlui-radius-sm: 0.5rem;
--xvrlui-radius-md: 1rem;
--xvrlui-radius-lg: 1.5rem;
--xvrlui-radius-full: 9999px;
--xvrlui-shadow-sm: 0 1px 2px rgba(17, 17, 17, 0.06);
--xvrlui-shadow-md: 0 8px 24px rgba(17, 17, 17, 0.08);
--xvrlui-shadow-lg: 0 18px 48px rgba(17, 17, 17, 0.12);
--xvrlui-duration-fast: 120ms;
--xvrlui-duration-base: 220ms;
--xvrlui-duration-slow: 360ms;
--xvrlui-ease-standard: cubic-bezier(0.22, 1, 0.36, 1);
--xvrlui-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
```

## Override tokens for your brand

```css
:root,
[data-xvrlui-theme="light"] {
  --xvrlui-color-accent: #2f6f4f;
  --xvrlui-color-on-accent: #ffffff;
  --xvrlui-radius-md: 0.75rem;
}
```

> [!IMPORTANT]
> Override accent colors together with their `on-*` contrast pair — the
> bundled pairs are contrast-checked, and a lone accent swap can break WCAG
> AA on button labels.

## Custom themes from Sass

`src/scss/nyxui.custom.template.scss` is a documented starter for building a
fifth theme: it imports the token layer, remaps the semantic roles and emits
a new `[data-xvrlui-theme="…"]` block. Compile it alongside the framework
entry.
