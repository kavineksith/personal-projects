# Accessibility Statement — Ixmiqora Palette

Ixmiqora Palette is a **WCAG-aware** color design tool. Accessibility is a first-class concern, not
an afterthought: the color engine itself checks contrast against WCAG 2.1 thresholds, so the
palettes the app produces are auditable.

## Conformance target

Ixmiqora Palette targets **WCAG 2.1 Level AA** for its own interface. Where the design supports it,
Level AAA contrast (7:1) is used for body text.

## What works

- **Keyboard-first.** Every action is reachable from the keyboard. A visible skip-to-main link,
  logical tab order, and visible focus rings are present throughout.
- **Color contrast.** The UI is checked against WCAG 2.1. The color engine exposes
  `ColorEngine.contrastRatio()` and `ColorEngine.wcag()` (see [API.md](API.md)) so palettes you
  build are scored against AA/AAA thresholds.
- **Color-vision-deficiency simulation.** Protanopia, deuteranopia and tritanopia previews help
  you design for users with CVD.
- **Dark and light themes.** `prefers-color-scheme` is honored by default; a manual toggle
  overrides it and persists (subject to your consent choice).
- **Reduced motion.** `prefers-reduced-motion` is respected for the UI's subtle animations.
- **Semantics.** ARIA roles, labels and live regions are used for the search combobox, suggestion
  list, toast notifications and the stale-tab / storage-full banners.

## Known limitations

- The **image → palette** modal requires sighted interaction with the file picker; the extracted
  palette is then fully keyboard-navigable.
- The **Smart Suggest** results are visual swatches; a screen-reader user gets the textual mood
  summary, but not a per-swatch description by default.
- Very high zoom (> 400%) can cause the multi-panel layout to scroll horizontally on narrow
  screens; we are working on a single-column reflow for that case.

## Reporting an accessibility issue

Open an issue at <https://github.com/kavineksith/personal-projects/issues> with the label `accessibility`.
Describe the barrier, the assistive technology you use, and the expected behaviour.
