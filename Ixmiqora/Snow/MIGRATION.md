# Migration Guide

## v1 → v2.0.0

Ixmiqora Snow v2 is a superset of the v1 classic-snow API. **Existing v1 code keeps working
without changes**, because `direction: 'classic'` is the default.

### What stayed the same

- `new SnowEffect().init()` still draws white dots falling in December.
- `particleCount`, `isDark`, `container` and `zIndex` still work as before.
- The constructor signature and `init()` / `destroy()` lifecycle are unchanged.

### What is new (all opt-in)

- `direction` — top-to-bottom, bottom-to-top, left, right, diagonals, or any angle in degrees.
- `symbols` — text/emoji particles (`'❄'`, `'🎄'`).
- `images` — image particles.
- `shape` — built-in shapes (`circle`, `square`, `star`, `diamond`).
- `color`, `opacity`, `rotation` — per-particle visual properties.
- `speed`, `sway`, `size` — motion and size control.
- `maxFps`, `pixelRatio` — performance tuning.
- `setOptions(partial)` — live reconfiguration.
- `pause()`, `resume()` — explicit loop control.
- `respectReducedMotion`, `pauseWhenHidden`, `pauseWhenOffscreen` — defaults to `true`.

### If you want the classic behaviour but always on

```js
new SnowEffect({ enableSnow: true }).init();
```

### If you want v1 December-only behaviour

Do nothing — it is the default.

## Within v2.x

v2.x is SemVer-stable. Patch and minor releases do not change the documented options or
