# Accessibility

Nyxvirali UI Framework is built accessibility-first. Components ship with keyboard support, ARIA wiring,
focus management and reduced-motion handling as defaults, not opt-ins.

## Reduced motion

The framework honours `prefers-reduced-motion`. The `$enable-reduced-motion` config flag
(default `true`) emits media-query-gated motion overrides.

## Keyboard navigation

Interactive components (dialogs, dropdowns, tabs, accordions, popovers, toasts) are operable
with the keyboard:

- `Tab` / `Shift+Tab` move focus through controls.
- `Enter` / `Space` activate triggers.
- `Esc` closes overlays (dialogs, dropdowns, popovers).
- Arrow keys move within composite widgets (tabs, accordions).

Focus is trapped inside dialogs while open, and restored to the invoking control on close.

## Screen readers

- Visually-hidden content uses the `.xvrlui-sr-only` utility (still readable by AT).
- Form validation announces errors via `aria-live` regions and `aria-invalid` states.
- Components set the appropriate ARIA roles, states and properties
  (`aria-expanded`, `aria-controls`, `aria-selected`, `aria-hidden`, `aria-live`, etc.).

## Color and contrast

The default theme token sets are tuned to meet WCAG AA contrast for body text and UI controls.
Accessibility is verified by the behavioral test suite (`npm test` — Node `node:test` with a
fake DOM, covering ARIA wiring, unique id generation, keyboard interaction and focus handling)
plus manual review. There is no visual-regression suite and no axe-core CI step.

## Integrator responsibilities

- Do not remove the ARIA wiring from component markup.
- Provide accessible names for icon-only controls (`aria-label` or `.xvrlui-sr-only` text).
- Keep reduced-motion handling enabled.
- Test your pages with a keyboard and a screen reader before shipping.
