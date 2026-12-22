# ❄️ ixmiqora-snow

A lightweight, zero-dependency canvas snow effect. Low CPU, RAM and GPU use, with custom **symbols, emoji, images and shapes**, and **any direction**. With no extra options.

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)


## Features

- **Original flow kept**: `direction: 'classic'` is the default, so v1 code works unchanged. Custom behaviour is opt-in.
- **Any direction**: top to bottom, bottom to top, left, right, diagonals, or any angle in degrees.
- **Custom particles**: text/emoji (`'❄'`, `'🎄'`), images, or built-in shapes (`circle`, `square`, `star`, `diamond`).
- **Low resource use**: see [Performance](#performance).
- **Theme aware**: white snow on dark, slate snow on light (or your own colours).
- **Responsive**: follows window or container size.
- **Accessible**: `aria-hidden`, no pointer events, honours `prefers-reduced-motion`.
- **Zero dependencies**, ESM + UMD/CJS + TypeScript types.

## Use the included files

Download and extract the [personal-projects repository ZIP](https://github.com/kavineksith/personal-projects/archive/refs/heads/main.zip), then open `Ixmiqora/Snow/`.

Use the local ES module directly:

```js
import SnowEffect from './ixmiqora-snow.mjs';
```

Or load the included browser bundle:

```html
<script src="./ixmiqora-snow.js"></script>
```

The source module and browser bundle are included in the project.

## Quick start

```js
// Original behaviour: December only, white dots falling down
const snow = new SnowEffect().init();
```

```js
// Always on, 150 flakes
const snow = new SnowEffect({ enableSnow: true, particleCount: 150 }).init();
```

## Custom usage (opt-in)

```js
// Emoji falling straight down, slowly spinning
new SnowEffect({
  enableSnow: true,
  direction: 'top-to-bottom',
  symbols: ['🎄', '🎁', '⭐'],
  size: [14, 26],
  rotation: true
}).init();

// Embers rising up
new SnowEffect({
  enableSnow: true,
  direction: 'up',
  shape: 'circle',
  color: ['#fb923c', '#fde047'],
  speed: 0.6
}).init();

// Wind blowing left to right, text glyphs
new SnowEffect({ enableSnow: true, direction: 'left-to-right', symbols: ['❄', '❅', '❆'] }).init();

// Your own icons (use small images, ideally 64px or less)
new SnowEffect({ enableSnow: true, images: ['/img/leaf.png', '/img/petal.png'], size: [16, 28] }).init();

// Only inside one element
new SnowEffect({ enableSnow: true, container: document.querySelector('.hero') }).init();
```

## Options

| Option | Type | Default | Description |
|---|---|---|---|
| `isDark` | boolean | `true` | `true` = white snow, `false` = slate snow |
| `particleCount` | number | `100` | Number of flakes |
| `enableSnow` | boolean | December only | Force enable/disable. Strictly boolean — other types are treated as `false` with a console warning |
| `container` | HTMLElement | `document.body` | Body = fixed fullscreen canvas. Any other element = canvas fills that element. A `null` or other falsy value warns and falls back to `document.body`; a truthy non-element throws a `TypeError`; an object whose `appendChild` throws when called warns and falls back to `document.body`; a container whose style cannot be read or set (e.g. a non-Element in a real browser's `getComputedStyle`, or a throwing `style` accessor) warns and skips the `position:relative` anchoring — the scene still starts |
| `zIndex` | number | `9999` | CSS z-index of the canvas |
| `direction` | string \| number | `'classic'` | See [Directions](#directions) |
| `speed` | number | `1` | Speed multiplier |
| `sway` | number | `0.5` | Sideways wobble amplitude (`0` = none) |
| `size` | number \| [min, max] | `[2, 8]` / `[12, 24]` | Particle **diameter in px**. Dots default to `[2, 8]`, symbols and images to `[12, 24]` |
| `shape` | string \| string[] | `'circle'` | `circle`, `square`, `star`, `diamond` (max 64 entries) |
| `symbols` | string \| string[] | none | Text or emoji particles. Overrides `shape` (max 64 entries) |
| `images` | array | none | URLs, `<img>`, `<canvas>` or `ImageBitmap`. Overrides `shape`. Max 64 entries; duplicate URLs are rendered once; string entries over 64 KB (65,536 UTF-8 bytes) are skipped with a warning (pass an `<img>` element for oversized inline `data:` art) |
| `color` | string \| string[] | theme colour | CSS colour(s) for shapes and text glyphs (emoji keep their own colours). Max 64 entries |
| `opacity` | number | `0.8` shapes, `1` symbols/images | 0 to 1 |
| `rotation` | boolean \| number | `false` | Spin particles (number = spin speed multiplier). Costs a little more per frame |
| `maxFps` | number | `60` | Frame cap (minimum 1). `30` is great for low-power devices, `0` = uncapped |
| `pixelRatio` | number \| `'auto'` | `1` | Canvas resolution. `1` is cheapest, `'auto'` = device ratio up to 2 (crisper emoji) |
| `sizeSteps` | number | `6` | Pre-rendered sizes per symbol (1 to 12) |
| `fontFamily` | string | emoji-friendly stack | Font used for `symbols` |
| `respectReducedMotion` | boolean | `true` | Draw a still frame instead of animating when the user prefers reduced motion |
| `pauseWhenHidden` | boolean | `true` | Stop the loop entirely when the tab/page is hidden — zero CPU/GPU on invisible snow |
| `pauseWhenOffscreen` | boolean | `true` | Stop the loop when the canvas is scrolled off-screen (non-fullscreen only) |

### Directions

| Value | Motion |
|---|---|
| `'classic'` (default) | Original v1 flow: falls down, sways, re-enters from the top (and sometimes the sides) |
| `'down'`, `'top-to-bottom'` | Top to bottom |
| `'up'`, `'bottom-to-top'` | Bottom to top |
| `'left'`, `'right-to-left'` | Right to left |
| `'right'`, `'left-to-right'` | Left to right |
| `'down-left'`, `'down-right'`, `'up-left'`, `'up-right'` | Diagonals |
| a number | Angle in degrees: `0` = right, `90` = down, `180` = left, `270` = up |

Flakes that leave the screen re-enter from the opposite edge, so density stays even in every direction.

## Methods

```js
snow.init();                          // create canvas and start (respects enableSnow)
snow.start();                         // resume after stop()
snow.stop();                          // pause (keeps the last frame, uses no CPU)
snow.pause();                         // manual pause (keeps the last frame)
snow.resume();                        // resume after pause() (re-evaluates hidden/offscreen/reduced-motion)
snow.setTheme(false);                 // light mode colours
snow.setDirection('left');            // change direction
snow.setOptions({ particleCount: 60, symbols: ['🍂'] }); // change most options live
snow.refresh();                       // rebuild sprites, e.g. after a web font loads
snow.destroy();                       // remove canvas and listeners
```

All methods, including `destroy()`, return the instance, so calls can be chained. `container` cannot be changed live: `destroy()` and create a new instance. Calling `init()` again after `destroy()` also fully rebuilds the instance.

## Performance

- **Typed arrays** hold all particle state, so there is no per-frame allocation and no garbage-collection stutter.
- **Sprites**: each flake type and size is drawn once to a tiny offscreen canvas, then drawn with `drawImage` (cheap and GPU-friendly). No per-frame path building or `fillText`. The sprite count is bounded (at most **128 item types** — 64 `symbols` + 64 `images` — × 12 size steps, 2048 canvases total; identical image URLs share one sprite set), and the **total sprite area is budgeted at 64 MPx (Σ w·h, ≈256 MB of RGBA backing) per instance** — oversized item lists are truncated with a warning — so hostile options cannot demand unbounded sprite memory.
- **Time-based motion** with a clamped delta: speed does not depend on the display refresh rate, and tab restores never cause jumps.
- **FPS cap** (`maxFps`) and **pixelRatio 1** by default keep GPU and battery use low.
- **Nothing runs when stopped**: no animation frame is scheduled after `stop()` or `destroy()`.
- **Truly stops when invisible**: the loop pauses when the tab is hidden (`visibilitychange`) or the canvas is scrolled off-screen (`IntersectionObserver`), so no CPU/GPU is spent on snow nobody can see. Both are on by default (`pauseWhenHidden`, `pauseWhenOffscreen`).
- **Throttled resize**: at most one resize per frame, and existing flakes are rescaled, not re-created.
- **Count changes are non-destructive**: dragging a particle-count slider grows or shrinks the existing flake arrays in place instead of re-randomising every flake, so there is no respawn flash or stutter.
- **Low-latency canvas**: the 2D context is requested with `desynchronized: true` where supported, decoupling painting from the main thread to trim input-to-pixel latency.

Tips: keep `particleCount` modest (50 to 150 looks full), keep images small (64px or less), and prefer `maxFps: 30` on mobile.

## Framework examples

### React

```jsx
import { useEffect, useRef, useState } from 'react';
import SnowEffect from './ixmiqora-snow.mjs';

export default function App() {
  const snowRef = useRef(null);
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    snowRef.current = new SnowEffect({ enableSnow: true, isDark }).init();
    return () => snowRef.current?.destroy();
  }, []);

  useEffect(() => {
    snowRef.current?.setTheme(isDark);
  }, [isDark]);

  return <button onClick={() => setIsDark(!isDark)}>Toggle theme</button>;
}
```

### Vue 3

```vue
<script setup>
import { onMounted, onBeforeUnmount } from 'vue';
import SnowEffect from './ixmiqora-snow.mjs';

let snow;
onMounted(() => { snow = new SnowEffect({ enableSnow: true, symbols: ['❄'] }).init(); });
onBeforeUnmount(() => snow?.destroy());
</script>
```

### Server-side rendering

The module is safe to import on the server. Call `init()` only in the browser (for example inside `useEffect` or `onMounted`).

## Browser support

Any modern browser with Canvas 2D and `requestAnimationFrame` (Chrome, Edge, Firefox, Safari, Opera). Internet Explorer is not supported.

## Repository files

| File | Purpose |
|---|---|
| `ixmiqora-snow.mjs` | Editable ES module source |
| `ixmiqora-snow.js` | Generated UMD bundle for script-tag, CommonJS and AMD use |
| `index.d.ts` | TypeScript declarations |
| `build.mjs` | Rebuilds the UMD bundle from the ES module source |
| `ixmiqora-snow.test.mjs` | Automated Node.js test suite |
| `package.json` | project metadata, module entry points and scripts |
| `README.md` | Usage and API documentation |
| `SECURITY.md` | Security reporting policy |
| `LICENSE` | MIT licence |

## Manually build, test and create the usable JS file

You only need Node.js 18 or newer to rebuild the included browser bundle.

### 1. Build the usable file

From this folder:

```bash
node build.mjs
```

This reads `ixmiqora-snow.mjs`, removes the trailing `export { ... }` line, wraps the body in a UMD shim and writes `ixmiqora-snow.js`. The output is unminified and ready to use as a plain `<script>`, as a CommonJS module (`require('./ixmiqora-snow.js')`), or as an AMD module.

To check syntax without running anything:

```bash
node --check ixmiqora-snow.mjs
node --check ixmiqora-snow.js
```

### 2. Test

```bash
node --test ixmiqora-snow.test.mjs
```

This runs the Node test runner. The suite imports the ESM source from `./ixmiqora-snow.mjs` and the UMD build from `./ixmiqora-snow.js`, so build first if you have changed the source.

### 3. Use the built file

After step 1, drop `ixmiqora-snow.js` into your project:

```html
<script src="./ixmiqora-snow.js"></script>
<script>
  var snow = new SnowEffect({ enableSnow: true }).init();
</script>
```

```js
// ESM
import SnowEffect from './ixmiqora-snow.js';
// CommonJS
const SnowEffect = require('./ixmiqora-snow.js');
```

### 4. Edit and rebuild

Edit `ixmiqora-snow.mjs`. Keep the trailing `export { SnowEffect as default, SnowEffect };` line — `build.mjs` looks for it. Then run `node build.mjs` again, then `node --test ixmiqora-snow.test.mjs`.

## Documentation

| Doc | Contents |
|---|---|
| [SECURITY.md](./SECURITY.md) | How to report a vulnerability |

## License

[MIT](./LICENSE) © 2026 Kavin Eksith
