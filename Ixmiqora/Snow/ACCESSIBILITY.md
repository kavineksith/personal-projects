# Accessibility

Ixmiqora Snow is designed to be unobtrusive and to respect user preferences.

## Reduced motion

The library honours the `prefers-reduced-motion` media query. When the user has requested
reduced motion, the effect renders a single still frame and does not run the animation loop.
This is verified by the test suite (`reduced motion draws a still frame and never starts the
loop`).

## Non-interactive

The effect canvas is marked `aria-hidden` and does not capture pointer events, so it never
interferes with keyboard navigation, screen readers, or assistive technology interacting with
the page's real content.

## Performance and battery

The loop is paused when the tab is hidden (`visibilitychange`) and when the canvas is off-screen,
which reduces CPU, GPU and battery use — a benefit for users on low-power devices.

## Integrator responsibilities

- Do not place meaningful content or controls behind the snow canvas.
- If you customise the library's defaults, keep `respectReducedMotion` enabled (it defaults to
  `true`) so users who request reduced motion continue to receive it.
