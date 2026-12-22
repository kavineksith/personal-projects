---
title: Theming
description: Every color, radius and shadow flows from the --nyxdf-* token layer with light/dark pairs — retheme the framework by overriding custom properties.
---

Theming in Nyxvirali Design Framework is token-driven. The `--nyxdf-*` custom properties define
semantic roles, each declared as a `light-dark()` pair so one token works in
both themes.

> [!NOTE]
> The `--nyxdf-*` token prefix is a **documented, stable public API namespace**
> carried forward from the framework's earlier identity — it is not a defect
> and will not be renamed within a major version.

## How themes work

The token layer declares `color-scheme: light dark` on `:root`, and each
token resolves through `light-dark()`:

```css
:root {
  --nyxdf-ink: light-dark(#111, #f2eee8);   /* primary text, both themes */
  --nyxdf-bone: light-dark(#f2eee8, #111);  /* inverted surface */
}
```

`<html data-theme="dark">` forces the dark palette; without the attribute
the theme follows `prefers-color-scheme`. The bundled color-mode switcher
persists the user's choice:

```html demo
<div class="color-mode" data-nyxdf-color-mode>
  <button class="color-mode-btn" data-mode="light" aria-pressed="false" aria-label="Light">☀</button>
  <button class="color-mode-btn" data-mode="dark" aria-pressed="false" aria-label="Dark">☾</button>
  <button class="color-mode-btn" data-mode="auto" aria-pressed="true" aria-label="Auto">◐</button>
</div>
```

## Core token groups

### Surfaces and text

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--nyxdf-surface` | `#e0ddeb` | `#17151c` | page background |
| `--nyxdf-surface-raised` | `#f6f5f9` | `#1e1b26` | cards, panels |
| `--nyxdf-surface-sunken` | `#eceaf1` | `#262230` | wells, stripes |
| `--nyxdf-surface-overlay` | `#fbfafd` | `#211d2b` | modals, drawers |
| `--nyxdf-border` | `#a39ab8` | `#5f5870` | hairlines |
| `--nyxdf-text` | `#111` | `#f2eee8` | body copy |
| `--nyxdf-text-muted` | `#5b5665` | `#a39db0` | secondary copy |
| `--nyxdf-text-subtle` | `#625e6f` | `#9d97ad` | captions |

### Semantic colors

| Token | Light | Dark | Pair with |
| --- | --- | --- | --- |
| `--nyxdf-primary` | `#111` | `#f2eee8` | `--nyxdf-on-primary` |
| `--nyxdf-secondary` | `#5b5665` | `#a39db0` | — |
| `--nyxdf-success` | `#2f9e57` | `#4ade80` | `--nyxdf-on-success` |
| `--nyxdf-warning` | `#c98a12` | `#fbbf24` | `--nyxdf-on-warning` |
| `--nyxdf-danger` | `#cc3548` | `#f87171` | `--nyxdf-on-danger` |
| `--nyxdf-info` | `#4c69d0` | `#93c5fd` | `--nyxdf-on-info` |

Each status color also ships a `-text` variant tuned for body-size text on
surfaces (`--nyxdf-success-text`, `--nyxdf-warning-text`, `--nyxdf-danger-text`,
`--nyxdf-info-text`).

### Shape, depth and type

```css
--nyxdf-radius-xs: 4px;   --nyxdf-radius-sm: 8px;   --nyxdf-radius-md: 16px;
--nyxdf-radius-lg: 24px;  --nyxdf-radius-xl: 32px;
--nyxdf-radius-pill: 999px;  --nyxdf-radius-circle: 50%;

--nyxdf-shadow-xs … --nyxdf-shadow-xl;  /* 7-step elevation scale */
--nyxdf-z-dropdown: 1000; … --nyxdf-z-toast: 1080;

--nyxdf-fs-xs: 12px;  --nyxdf-fs-sm: 13px;  --nyxdf-fs-ui: 14px;  --nyxdf-fs-md: 16px;
--nyxdf-fs-body: 18px; --nyxdf-fs-lg: 20px; --nyxdf-fs-xl: 22px; --nyxdf-fs-title: 24px;
--nyxdf-fs-2xl: 28px;  --nyxdf-fs-3xl: 32px;
```

## Override tokens for your brand

```css
:root {
  --nyxdf-primary: light-dark(#6f5fa8, #b7a9e0);
  --nyxdf-on-primary: light-dark(#fff, #16121c);
  --nyxdf-radius-md: 12px;
}
```

Keep the `on-*` contrast pairs together — the shipped pairs are
contrast-checked in both themes.

## Anti-FOUC theme guard

When shipping, inline the tiny guard before the stylesheet so the stored
theme applies before first paint:

```html
<script>try{var t=localStorage.getItem('nyxdf-theme');if(t)document.documentElement.dataset.theme=t;}catch(e){}</script>
```
