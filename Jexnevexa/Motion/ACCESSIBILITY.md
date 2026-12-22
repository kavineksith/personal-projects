# Accessibility

Jexnevexa Motion is designed to be unobtrusive and to respect user preferences.

## Reduced motion

The engine honours `prefers-reduced-motion`. When the user has requested reduced motion, the
scene renders a reduced or still representation and avoids high-motion animation. Integrators
should check the engine's reduced-motion handling in the README and keep it enabled.

## Non-interactive

The scenery canvas is a visual background layer and does not capture pointer events by default,
so it does not interfere with keyboard navigation, screen readers, or assistive technology
interacting with the page's real content.

## Performance and battery

The loop is paused when the tab is hidden and the renderer is throttled, which reduces CPU, GPU
and battery use — a benefit for users on low-power devices.

## Integrator responsibilities

- Do not place meaningful content or controls behind the scenery canvas without an accessible
  alternative.
- Keep the engine's reduced-motion handling enabled so users who request reduced motion continue
  to receive it.
- The dev-only editor is a development tool, not an end-user UI; do not expose it in production
  unless you have reviewed its keyboard and screen-reader behaviour yourself.
