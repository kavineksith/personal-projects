---
title: Accessibility
description: WCAG 2.2 AA target, roving focus, forced-colors support, and the manual gates to run in your own environment.
---

Accessibility is a release gate for Nyxvirali UI Framework. The framework targets
**WCAG 2.2 A/AA**; conformance is checked by the repository's node:test suite
(accessible wiring of tabs, accordions, dialogs, toasts and forms) plus your
own in-browser audits. Historical engine-run reports referenced by the 0.8.x
changelog are not part of this repository.

## Keyboard support

- Dropdowns and tabs implement the WAI-ARIA patterns with **roving
  focus** — Arrow, Home and End keys.
- Dialogs use the native `<dialog>` element: focus is trapped, Escape
  closes, focus returns to the opener.
- Accordion triggers are real buttons with `aria-expanded` and
  `aria-controls` wiring.
- Focus rings are 3px outlines in the `--xvrlui-color-focus` token with
  3px offset — visible on every surface in every theme.

## Reduced motion and forced colors

All transitions and reveal animations honor `prefers-reduced-motion`; under
Windows High Contrast (`forced-colors: active`) components restore system
colors and outlines.

## Semantics baked into the documented markup

- Tabs: full `role="tablist"` / `role="tab"` / `aria-selected` /
  `aria-controls` wiring, panel visibility synchronized.
- Chips are toggle buttons (`aria-pressed`) — the CSS styles the state, so
  semantics and styling cannot drift apart.
- Progress is a native `<progress>` element.
- Form validation pairs `aria-invalid` with `aria-describedby` messages.

## The two open gates

| Gate                                                            | Status                                                       |
| --------------------------------------------------------------- | ------------------------------------------------------------ |
| WebKit engine run                                               | ⚠️ outstanding — host needs the GTK4 stack (or run on macOS) |
| Manual screen-reader audit (NVDA + Firefox, VoiceOver + Safari) | ⚠️ outstanding — no screen readers in the release sandbox    |

Consumers in regulated accessibility contexts should complete both gates in
their target environment before certifying.
