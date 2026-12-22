---
title: Design principles
description: The UI/UX and graphic design rules behind Nyxvirali CSS — the rem-based spacing scale, the fluid type ramp, token-first color, and the whitespace-first layout philosophy.
---

These are the rules the framework — and this documentation site — is built
on. They are written down so every future component, utility and docs page
stays coherent.

## 1. Tokens before rules

Every visual decision (color, radius, shadow, size, duration) is a named
token. Components never hard-code values; they compose tokens. This is what
makes [theming](THEMING.md) a one-block job and keeps 2,600+ utilities
visually consistent.

```css
/* ✅ tokens */ /* ❌ ad-hoc */
background: var(--xvrl-primary);
background: #2563eb;
border-radius: var(--xvrl-radius-md);
border-radius: 8px;
```

## 2. rem for layout, em for components

The spacing and type scales are **rem-based** so they respect the user's
root font size — a browser set to 18px scales the whole UI, which is an
accessibility feature, not a side effect. Component-internal paddings use
**em** so a component scales with its own local font size (a
`xvrl-btn--lg` button's padding grows with its text, automatically).

| Unit       | Used for                                 | Example                               |
| ---------- | ---------------------------------------- | ------------------------------------- |
| `rem`      | page grid, spacing utilities, type scale | `xvrl-p-6` → `padding: 2rem`          |
| `em`       | component internals, inline elements     | badge padding `0.25em 0.75em`         |
| `%` / `vw` | fluid ratios, container widths           | `--xvrl-fs-3xl: clamp(26px, …, 30px)` |

## 3. A progressive spacing scale

Ten steps on a `0.25rem` base, growing _faster_ as they grow (sub-linear
start, roomy end): `0.25 → 0.5 → 0.75 → 1 → 1.5 → 2 → 2.5 → 3 → 4 → 5rem`.
Small steps for tight UI (badges, inputs), big steps for page rhythm
(section padding, hero spacing). Whitespace is a first-class material —
dense UIs are a bug, not a feature.

## 4. Fluid type, clamped headings

Body text stays at `--xvrl-fs-base` (16px). Headings use `clamp()` so they
scale smoothly between floors and ceilings instead of jumping at
breakpoints — `--xvrl-fs-3xl` grows from 26px to 30px across the viewport
range. Line-heights tighten as size grows (1.75 body → 1.15 display).

## 5. Color with a job

- **One accent** (`--xvrl-primary`) for interactive elements. If everything is
  highlighted, nothing is.
- **Semantic ramps** (success/warning/danger/info) for status only — never
  decoration.
- **Neutrals carry hierarchy** through surface steps (base → sunken →
  raised → overlay) instead of extra borders.
- Every text/background pair is contrast-audited in **both themes** (32
  pairs, WCAG AA) before release.

## 6. Motion with manners

Transitions are 120–220ms, ease-out, and collapse to ~0ms under
`prefers-reduced-motion`. Motion clarifies state changes (dropdown reveal,
drawer slide); it never decorates.

## 7. Platform first

Native elements over rebuilt ones: `<dialog>` for modals (free focus trap
and Escape), `<details>` for accordions (works with zero JS), native inputs
with token skins. The framework enhances the platform instead of replacing
it — that is why autofill, password managers and screen readers keep
working.

## 8. Logical, not physical

`padding-inline`, `border-start`, `margin-block` — every spatial rule is
written in logical properties, so RTL locales and the dedicated RTL build
are afterthoughts for nobody.

## 9. Progressive enhancement

CSS renders every component correctly; JavaScript adds interaction on top.
No component requires JS to be legible, and the JS layer never rewrites
markup — it only toggles attributes the CSS already understands.

## 10. Documentation is part of the design system

These docs ship in the package as the same Markdown sources
(`docs/*.md`), so the reference can never drift from the release.
The documentation itself practices the principles above: rem-based
spacing scale, generous whitespace, AA contrast in both themes, visible
focus, reduced-motion support.
