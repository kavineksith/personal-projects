---
title: Design principles
description: The UI/UX and graphic design rules behind Nyxvirali Design Framework — lilac minimalism, paired contrast tokens, native overlays, and utilities that respect the platform.
---

The rules that keep the framework — and this documentation site — coherent.

## 1. Tokens are the API for looks

Every color, radius, shadow, z-index and font size is a `--nyxdf-*` custom
property with a `light-dark()` pair. Components never hard-code values.
Theming is a token override, and a correct theme is impossible to get
half-right: contrast pairs (`--nyxdf-*` / `--nyxdf-on-*`) travel together.

## 2. Lilac minimalism

A muted, warm-lilac neutral palette (`#e0ddeb` surface, `#111` ink,
periwinkle accents) with generous radii (up to 32px) and soft, layered
shadows. The interface should feel calm and editorial — density is added
by the product, never by the framework.

## 3. A 20-step spacing scale

`0.25rem` to `9rem` in progressive steps (`1`–`12`, `14`, `16`, `20`, `24`,
`28`, `32`, `36`), applied through the same `{p|m}{side}-{step}` pattern
Bootstrap taught the world — plus `gap-*` for grid and flex contexts.
Spacing is in **rem** so the UI honors the user's root font size;
component internals use **em** where they should scale with local text.

## 4. Named type sizes with jobs

Sizes are roles — `ui` 14 for controls, `md` 16 for dense body, `body` 18
for reading, `title` 24 for headings, up to `3xl` 32 for display — each
backed by a token so a product can retune the whole type ramp in one
place.

## 5. Platform first, always

Modals and offcanvas are native `<dialog>` elements — focus traps and
Escape handling come free. Accordions are native `<details>`. Password
fields are real inputs with a toggle. The framework skins the platform; it
never replaces it.

## 6. Progressive, self-initializing JavaScript

The runtime is one ES module that wires itself up on import and re-scans
on `init(root)` — no build step, no constructors, no jQuery required (but
it adapts when jQuery is present). Components render correctly without it.

## 7. Security is part of the design

No `eval`, no `new Function`, no dynamic `innerHTML` — locked by tests and
verified against a strict CSP (358 checks). All DOM construction goes
through `createElement` + `textContent`.

## 8. Logical properties throughout

`padding-inline`, `border-start`, `margin-block` — every spatial rule is
logical, so RTL locales are first-class, not an override sheet.

## 9. Motion with an off switch

Transitions are short (120–360ms) and every animation — reveals, count-ups,
carousels, spinners — collapses under `prefers-reduced-motion`.

## 10. Docs compile with the release

These docs are generated from the same Markdown that ships in the package,
and the QA battery audits the generated pages — documentation cannot drift
from what was verified.
