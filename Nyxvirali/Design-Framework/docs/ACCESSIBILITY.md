---
title: Accessibility
description: Contrast-tuned token pairs, native-dialog overlays, keyboard-complete interactions, strict-CSP compatibility — and the open verification items.
---

Nyxvirali Design Framework treats accessibility as a design constraint, not a checklist
item. The framework targets WCAG 2.2 AA and is verified with an automated
browser battery.

## Contrast by construction

- Every `--nyxdf-*` color token ships with its `--nyxdf-on-*` contrast pair, and
  status colors carry `-text` variants tuned for body-size text on
  surfaces.
- The browser audit (24 matrix cells: page × theme × direction × viewport)
  computes **rendered** contrast against effective backgrounds — geometry,
  contrast, targets, focus and interactions are all checked live in
  Chromium.

## Keyboard support

- Dropdowns, tabs, comboboxes, trees and menus implement roving focus with
  Arrow / Home / End keys.
- Modals and offcanvas use the native `<dialog>` element — focus trap,
  Escape close and focus return come from the platform.
- A visible focus ring is never removed; interactive targets meet the
  44 px guidance on touch viewports.

## Reduced motion and forced colors

Reveal animations, carousels, count-ups and spinner pulses honor
`prefers-reduced-motion` (the runtime snapshots the flag and CSS collapses
transitions). Under `forced-colors`, components restore system colors and
outlines.

## RTL and logical properties

All utilities and components use logical properties (`padding-inline`,
`border-start`, `margin-block`) — RTL locales get correct layouts with zero
overrides.

## Strict CSP compatibility

The runtime is audited against a strict Content-Security-Policy — 358
checks confirm no `unsafe-inline`, `unsafe-eval` or `unsafe-hashes`. The
only inline script a shipped page needs is the 1-line anti-FOUC theme
guard, which can be pinned with a hash.

## Semantics baked into the documented markup

- Tabs: `role="tablist"` / `tab` / `tabpanel` with `aria-selected` and
  managed `tabindex`.
- Alerts: `role="status"` / `role="alert"`; toasts announce politely.
- Accordion: native `<details>` with grouped `name` for exclusive open.
- Forms: labels via `for`/`id`, errors via `aria-invalid` +
  `aria-describedby`.

## Verification status

| Gate | Status |
| --- | --- |
| Browser audit (24 matrix cells + functional suites) | ✅ green |
| Strict-CSP audit (358 checks) | ✅ clean |
| Static security scan | ✅ clean (findings confined to non-shipped vendor) |
| Tri-engine / perception / stress / lifecycle gates | ⚠️ not run in the release sandbox |
| WebKit engine run | ⚠️ needs the host GTK4 stack |
| Manual screen-reader audit | ⚠️ run NVDA/VoiceOver in your target environment |
