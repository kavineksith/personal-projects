---
title: Accessibility
description: WCAG 2.2 AA contrast by construction, keyboard-first interactions, reduced-motion and forced-colors support — and the open verification items.
---

Accessibility is a release gate for Nyxvirali CSS, not an afterthought. The
framework is built to pass **WCAG 2.2 AA** and the release pipeline proves it
with automated checks.

## Contrast engineering

Every text, control, state and focus-indicator pair in **both themes** is
audited programmatically:

```bash
node scripts/contrast-audit.mjs
# 32/32 PASS — text ≥ 4.5:1, non-text ≥ 3:1, light + dark
```

The audit computes real rendered contrast from the token values, so a theme
override that breaks AA is caught before it ships. The semantic token pairs
(`--xvrl-primary` / `--xvrl-primary-contrast`, `--xvrl-*` / `--xvrl-*-subtle`, …) are
designed to be safe by construction — as long as you override tokens in
pairs, you inherit the guarantee.

## Keyboard support

- Every interactive component is reachable and operable by keyboard alone.
- Dropdowns, comboboxes and trees implement roving focus with
  `Arrow`, `Home` and `End` keys.
- Tabs follow the WAI-ARIA tabs pattern — arrow keys move between tabs,
  `Home`/`End` jump to the ends.
- Modals and offcanvas use the native `<dialog>` element: focus is trapped,
  `Escape` closes, focus returns to the opener.
- A visible focus ring (`--xvrl-focus` token, ≥ 3:1 contrast) is never removed
  — `:focus-visible` styling keeps pointer interactions clean without
  hiding keyboard focus.

## Touch targets

Buttons, chips, checkboxes and nav links meet the 44×44 CSS pixel touch
target guidance on pointer-coarse viewports; the functional browser check
verifies this automatically (82 interaction checks).

## Reduced motion and forced colors

```css
@media (prefers-reduced-motion: reduce) {
  /* transitions collapse to ~0ms */
}
@media (forced-colors: active) {
  /* borders/adjust restores outlines */
}
```

Spinners, skeletons, carousels and drawer animations honor
`prefers-reduced-motion`. Under Windows High Contrast (`forced-colors`),
components fall back to system colors with explicit outlines.

## Semantics baked into markup

The documented markup patterns carry the ARIA wiring:

- Tabs: `role="tablist"` / `role="tab"` / `aria-selected` / `aria-controls`.
- Alerts: `role="status"` (or `role="alert"` for errors).
- Trees: `aria-expanded`, `aria-current` and list semantics.
- Toasts: polite live-region announcements.
- Forms: labels bound by `for`/`id`, errors via `aria-invalid` +
  `aria-describedby`.

## RTL and logical properties

All spacing, borders and positioning utilities use CSS logical properties
(`margin-inline-start`, `border-inline-end`, …). The RTL build
(`dist/nyxvirali.rtl.css`) is generated from the same source and covered by the
browser test matrix.

## Verification status

| Gate                                           | Status                                                    |
| ---------------------------------------------- | --------------------------------------------------------- |
| WCAG contrast audit (32 pairs, both themes)    | ✅ automated, passing                                     |
| Functional interaction check (Chromium)        | ✅ 82/82                                                  |
| Coverage matrix (direction × theme × viewport) | ✅ 41/41, 0 contrast violations                           |
| Cross-engine (Chromium + Firefox)              | ✅ 124 checks × 2 engines                                 |
| WebKit engine run                              | ⚠️ outstanding — requires a host with the GTK4 stack      |
| Manual screen-reader audit (NVDA, VoiceOver)   | ⚠️ outstanding — no screen readers in the release sandbox |

Before certifying Nyxvirali CSS in a regulated accessibility context, complete
the two outstanding manual gates in your target environment.
