# Accessibility

Jexnevexa Particles is designed to be unobtrusive and to respect user preferences.

## Reduced motion

The library honours the `prefers-reduced-motion` media query. When the user has requested
reduced motion, the effect renders a single still frame and does not run the animation loop.
This is verified by the test suite (`reduced motion keeps the loop stopped and draws one still
frame`).

## Non-interactive

The particle canvas does not capture pointer events by default and is rendered as a visual
background layer, so it does not interfere with keyboard navigation, screen readers, or
assistive technology interacting with the page's real content. Pointer interactions are
opt-in via the `pointer` option and only affect particle motion, never page focus.

## Performance and battery

The loop is paused when the tab is hidden and the renderer is throttled by an FPS cap, which
reduces CPU, GPU and battery use — a benefit for users on low-power devices.

## Integrator responsibilities

- Do not place meaningful content or controls behind the particle canvas without an accessible
  alternative.
- Keep `respectReducedMotion` enabled (it defaults to `true`) so users who request reduced
  motion continue to receive it.
