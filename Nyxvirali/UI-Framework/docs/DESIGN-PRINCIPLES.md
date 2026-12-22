---
title: Design principles
description: The UI/UX and graphic design rules behind Nyxvirali UI Framework — a warm minimal palette, semantic roles over raw colors, a 21-step rem scale, and motion tokens.
---

The rules below govern every component, utility and docs page in the
project. They exist so the system stays coherent as it grows.

## 1. Semantic roles over raw colors

Nyxvirali UI Framework never hard-codes a hex value in a component. Colors are **roles** —
ink, bone, lilac, panel, card, field, line, accent — resolved through
`--xvrlui-*` custom properties. A theme is one remap of the roles; a new
theme is a new token set, not a retheme script.

## 2. Warm minimalism

The palette is warm-neutral (bone `#f2eee8`, ink `#111`) with a single
violet accent (`#7565a8`). Hierarchy comes from surface steps and weight,
not extra borders — the interface should feel like well-set paper, not a
form.

## 3. A 21-step spacing scale, in rem

From `0.125rem` to `6rem`, including half steps (`0-5`, `1-5`, `2-5`,
`3-5`) for tight UI work. Everything — component padding, utility classes,
layout gaps — draws from this one scale, in **rem** so the UI respects the
user's root font size. Component internals use **em** where a piece should
scale with its own text.

## 4. Typographic roles, not just sizes

Five roles — `display`, `title`, `body`, `ui`, `mono` — each bundle size,
line-height, tracking and weight. Buttons read as `ui`; page headers read
as `display`. This keeps text systems consistent even as pages get dense.
The display size is fluid (`clamp()`), so headings scale smoothly between
375px and 1440px viewports.

## 5. Contrast is checked, not guessed

Contrast pairs are checked against the WCAG 2.2 AA thresholds.
Accent and on-accent pairs ship together — overriding one without the
other is a bug.

## 6. Motion as physics, 120–360ms

`--xvrlui-duration-fast/base/slow` with a standard ease and a spring ease for
playful reveals. Every animation collapses under `prefers-reduced-motion`.
Motion explains cause and effect (a drawer sliding from where it was
triggered) — it never decorates.

## 7. Native elements wherever they exist

`<dialog>` for overlays, `<progress>` for progress, `<details>`-style
disclosure semantics, real checkboxes inside switches. The framework skins
the platform instead of replacing it — autofill, IME, zoom and screen
readers keep working.

## 8. CSS-first, JS-progressive

The stylesheet is the product; the runtime is an enhancement. Every
`data-xvrlui-*` hook has a static rendering that works without it, and the
runtime toggles only attributes the CSS already understands.

## 9. Utilities win

Utilities are emitted with `!important` so layout adjustments always beat
component defaults — a deliberate Tailwind-style contract. Components stay
opinionated but never territorial.

## 10. Docs ship with the release

These docs compile from the same Markdown that ships in the package, and
the QA battery runs against the generated site — documentation can never
drift from what was verified.
