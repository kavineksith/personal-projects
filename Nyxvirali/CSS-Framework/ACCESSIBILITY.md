# Accessibility

Nyxvirali CSS Framework is built accessibility-first. Components ship with keyboard support, ARIA wiring,
focus management and reduced-motion handling as defaults, not opt-ins.

## Reduced motion

The framework honours `prefers-reduced-motion`. Animations and transitions are reduced or
removed when the user requests reduced motion. The `.xvrl-motion-reduce-*` and
`.xvrl-motion-safe-*` utility variants let integrators scope motion explicitly.

## Keyboard navigation

Interactive components (dropdowns, modals, tabs, accordions, comboboxes, trees, carousels,
offcanvas, navbars) are operable with the keyboard:

- `Tab` / `Shift+Tab` move focus through controls.
- `Enter` / `Space` activate triggers.
- `Esc` closes overlays (modals, dropdowns, offcanvas, comboboxes).
- Arrow keys move within composite widgets (tabs, trees, comboboxes, carousels).

Focus is trapped inside modals and offcanvas while open, and restored to the invoking
control on close.

## Screen readers

- Visually-hidden content uses the `.xvrl-visually-hidden` utility (still readable by AT).
- Live regions (`.xvrl-live-region`, toast regions) announce dynamic updates.
- Components set the appropriate ARIA roles, states and properties
  (`aria-expanded`, `aria-controls`, `aria-selected`, `aria-hidden`, `aria-live`, etc.).

## Color and contrast

The default light and dark token sets are tuned to meet WCAG AA contrast for body text and
UI controls. Run `npm run test:contrast` to audit the compiled CSS against the token palette.

## Integrator responsibilities

- Do not remove the ARIA wiring from component markup.
- Provide accessible names for icon-only controls (`aria-label` or `.xvrl-visually-hidden` text).
- Keep reduced-motion handling enabled.
- Test your pages with a keyboard and a screen reader before shipping.
