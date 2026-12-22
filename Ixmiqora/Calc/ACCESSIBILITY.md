# Accessibility Statement — Ixmiqora Calc

Ixmiqora Calc is built to be usable by everyone. Accessibility is considered throughout the SASS design
system (`src/sass/_a11y.scss`) and the TypeScript UI layer.

## Conformance target

Ixmiqora Calc targets **WCAG 2.1 Level AA**.

## What works

- **Keyboard-first.** Every key, button and panel is reachable from the keyboard. Shortcuts:
  `Alt+H` (history), `Alt+S` (settings), and the standard calculator keys.
- **Color contrast.** The design system's tokens (`src/sass/_tokens.scss`) are checked against
  WCAG 2.1 across all 10 themes.
- **Reduced motion.** `prefers-reduced-motion` is respected; the `animate.css` and `anime.js`
  entrances degrade gracefully.
- **Semantics.** ARIA `role="application"` on the calculator root, `aria-live` toast and live
  regions, labelled buttons with `data-tip` tooltips, and a screen-reader-only live region for
  results.
- **Focus management.** Modals (history, settings, consent) trap focus and restore it on close.
- **Scalable layout.** Fluid `em`/`rem`/`vh`/`vw` scaling (`src/sass/_scaling.scss`,
  `_responsive.scss`) keeps the keypad usable from small phones to large desktops.

## Known limitations

- The **programmer mode** radix conversion uses colour to indicate the active base; the active
  base is also conveyed in text, but the colour cue is secondary.
- Very high zoom (> 400%) on the Advanced panel can require horizontal scrolling on phones; a
  single-column reflow is planned.

## Reporting an accessibility issue

Open an issue at <https://github.com/kavineksith/personal-projects/issues> with the label `accessibility`. Describe
the barrier, the assistive technology you use, and the expected behaviour.
