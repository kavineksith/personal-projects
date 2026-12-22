# API Reference

The complete, authoritative options and methods reference is the [README](README.md). This
document is a compact index of the public surface.

## Constructor

```js
import SnowEffect from './ixmiqora-snow.mjs';

const snow = new SnowEffect(options).init();
```

`SnowEffect` is the default export. It is the only public class.

## Options (passed to the constructor or `setOptions`)

| Option | Type | Default | Notes |
|---|---|---|---|
| `enableSnow` | boolean | December only | Force the effect on regardless of month. Strictly boolean — other types are treated as `false` with a console warning |
| `isDark` | boolean | `true` | Light/dark theme selector for default colours |
| `particleCount` | number | `100` | Number of particles (capped at 4000) |
| `container` | Element | `document.body` | Container for the canvas. Must be a DOM element — a string selector throws a TypeError. A `null` or other falsy value warns and falls back to `document.body`; an object whose `appendChild` throws when called also warns and falls back to `document.body`; a container whose style cannot be read or set (e.g. a non-Element in a real browser's `getComputedStyle`, or a throwing `style` accessor) warns and skips the `position:relative` anchoring — the scene still starts |
| `zIndex` | number | `9999` | CSS `z-index` for the canvas |
| `direction` | string \| number | `'classic'` | Flow direction or angle |
| `speed` | number | `1` | Particle speed multiplier |
| `sway` | number | `0.5` | Lateral drift |
| `size` | number \| [min, max] | `[2, 8]` / `[12, 24]` | Particle size (clamped to 512px per axis for sprites; total sprite area budgeted at 64 MPx per instance, excess item types truncated with a warning) |
| `shape` | string \| string[] | `'circle'` | Built-in shape (max 64 entries) |
| `symbols` | string[] | — | Text/emoji particles (max 64 entries) |
| `images` | string[] | — | Image URL particles (max 64 entries, duplicate URLs rendered once, string entries capped at 64 KB / 65,536 UTF-8 bytes) |
| `color` | string \| string[] | theme colour | Particle colour (max 64 entries) |
| `opacity` | number | `0.8` shapes, `1` symbols/images | Particle opacity (0–1) |
| `rotation` | boolean \| number | `false` | Rotation toggle or multiplier |
| `maxFps` | number | `60` | Frame-rate cap (`0` = uncapped, minimum 1) |
| `pixelRatio` | number \| 'auto' | `1` | Device pixel ratio |
| `sizeSteps` | number | `6` | Discrete size buckets (1 to 12) |
| `fontFamily` | string | emoji stack | Font for symbol particles |
| `respectReducedMotion` | boolean | `true` | Honour `prefers-reduced-motion` |
| `pauseWhenHidden` | boolean | `true` | Pause when the tab is hidden |
| `pauseWhenOffscreen` | boolean | `true` | Pause when the canvas is off-screen |

## Methods

| Method | Returns | Notes |
|---|---|---|
| `init()` | `this` | Create the canvas and start the loop. Also fully rebuilds a destroyed instance |
| `start()` | `this` | Start the loop (refuses a destroyed instance) |
| `stop()` | `this` | Stop the loop (keeps the last frame) |
| `setOptions(partial)` | `this` | Apply a partial options update live |
| `setTheme(isDark)` | `this` | Switch theme colours |
| `setDirection(direction)` | `this` | Change the flow direction |
| `refresh()` | `this` | Rebuild sprites (e.g. after a web font loads) |
| `pause()` | `this` | Pause the loop |
| `resume()` | `this` | Resume the loop (re-evaluates hidden/off-screen/reduced-motion, never bypasses them) |
| `destroy()` | `this` | Stop the loop and remove the canvas |

## Bundle formats

| File | Format | Use |
|---|---|---|
| `ixmiqora-snow.mjs` | ESM | `import SnowEffect from './ixmiqora-snow.mjs'` |
| `ixmiqora-snow.js` | UMD/CJS | `<script>`, `require('./ixmiqora-snow.js')`, AMD |
| `index.d.ts` | TypeScript | Type declarations |

The TypeScript declarations export `SnowEffect`, `SnowEffectOptions`, `SnowDirection`,
`SnowShape` and `SnowImageSource`.
