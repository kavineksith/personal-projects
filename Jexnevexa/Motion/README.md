# JexMotion.js

A wind-driven particle-weather engine for the web. Sakura petals in spring, maple leaves in autumn, snow in winter, fireflies on summer nights — or anything you can draw as SVG — all driven by a living wind field with gusts, wander and pointer breeze. Zero dependencies, ~76 KB unminified, one shared `requestAnimationFrame` loop, pooled particles and adaptive quality. Ships with a **dev-only design editor** you can drop into any HTML file to configure your scene and measure the effect.

- **Living wind**: noise-wandering direction, Poisson-timed gusts, pointer-breeze impulses, and an animated `windTo()` for storytelling turns.
- **Layered depth**: parallax background + foreground planes with baked blur for far haze.
- **Hybrid renderer**: DOM/CSS-3D or Canvas sprites, auto-selected by particle budget.
- **Full runtime control**: colour, speed, direction, flow, elements, palette — all live.
- **Any SVG**: inline markup, URL or file upload. `currentColor` art recolours per particle at zero filter cost.
- **Accessible**: `aria-hidden`, no pointer events, honours `prefers-reduced-motion`.
- **Zero dependencies**, ESM + UMD/CJS + TypeScript types, Node `>=18` to build.

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)


## Use the included files

Download and extract the [personal-projects repository ZIP](https://github.com/kavineksith/personal-projects/archive/refs/heads/main.zip), then open `Jexnevexa/Motion/`.

Use the local ES module:

```js
import { create } from './src/jexnevexa-motion.mjs';
```

Or load the prebuilt browser bundle:

```html
<script src="./dist/jexnevexa-motion.js"></script>
<script>
  const scene = JexMotion.create('#hero', { preset: 'sakura' });
</script>
```

Keep the included `dist/` and `src/` directories together. The project files are ready to use.

## Quick start

```js
import { create } from './src/jexnevexa-motion.mjs';

// Full-page background (fixed to the viewport)
const scene = create(null, { preset: 'sakura' });

// Inside a specific element
const scene = create('#hero', { preset: 'autumn', count: 90 });

// From markup only
// <div data-jex-motion="winter" data-jex-motion-count="140"></div>
import { init } from './src/jexnevexa-motion.mjs';
init();
```

`create(target, options)`: `target` can be a CSS selector, an element, or omitted (full viewport). If it is an element, JexMotion inserts its own canvas/stage, makes it non-interactive (`pointer-events: none`), and removes it again on `destroy()`.

## Presets

| Preset | Look |
|---|---|
| `sakura` (alias: `spring`) | Cherry-blossom petals drifting through a mild spring breeze |
| `summer` | Pulsing fireflies rising through a warm summer night |
| `autumn` (alias: `fall`) | Maple leaves tumbling through gusty, restless wind |
| `winter` | Snowflakes sinking slowly through cold, quiet air |

Each preset carries its own elements, palette, motion profile (fall/sway/tumble/spin), layer optics and wind tuning. Register your own with `registerPreset(name, def)`.

## Options reference

Every option is optional; a preset supplies sensible defaults.

| Option | Type | Default | Description |
|---|---|---|---|
| `preset` | string \| object | `'sakura'` | Preset name or a custom preset object |
| `seed` | number \| string | auto | Seeded RNG makes scenes reproducible |
| `count` | number | `110` | Target particle count. Clamped to 0…8000 (matching the burst live-particle cap); a hostile value warns and clamps instead of exhausting memory |
| `baseSize` | number | `24` | Base element pixel size |
| `renderer` | `'auto'` \| `'dom'` \| `'canvas'` | `'auto'` | Auto picks DOM below `domLimit`, canvas above |
| `elements` | `JexMotionElement[]` | preset's | Override the preset's element set |
| `container` | string \| HTMLElement | target | Container (usually passed as `target`) |
| `speed.global` | number | `1` | Global tempo multiplier 0..10 |
| `wind.direction` | number | preset | Compass degrees: 0 up, 90 right, 180 down, 270 left |
| `wind.strength` | number | preset | Base wind px/s |
| `wind.gust` | number | preset | 0..1 gustiness |
| `wind.wander` | number | preset | 0..1 how much the direction wanders on its own |
| `wind.wanderAmp` | number | `32` | Max degrees the wander can swing |
| `flow.sway` | number | `1` | Flutter amplitude multiplier |
| `flow.tumble` | number | `1` | Tumble/spin multiplier |
| `color.mode` | `'auto'` \| `'mono'` \| `'custom'` | `'auto'` | Palette mode |
| `color.palette` | string[] | preset's | CSS colours for `currentColor` art |
| `color.hue` | number | `0` | Global hue rotation deg |
| `color.saturation` | number | `1` | Saturation multiplier |
| `color.brightness` | number | `1` | Brightness multiplier |
| `layers.background` | LayerOptions | see below | Background (far, blurred) plane |
| `layers.foreground` | LayerOptions | see below | Foreground (near, sharp) plane |
| `interaction.pointer` | boolean | `true` | Cursor movement stirs nearby particles |
| `interaction.burst` | boolean | `true` | Click/tap scatters a burst |
| `interaction.radius` | number | `110` | Breeze radius px |
| `interaction.force` | number | `1` | Breeze strength |
| `performance.targetFPS` | number | `60` | Target frame rate |
| `performance.minFPS` | number | `30` | Adaptive-quality trigger floor |
| `performance.adaptive` | boolean | `true` | Auto-trim particles when FPS drops |
| `performance.dprMax` | number | `2` | Canvas device-pixel-ratio cap |
| `performance.pauseHidden` | boolean | `true` | Pause when the tab is hidden |
| `performance.reducedMotion` | `'freeze'` \| `'dim'` \| `'ignore'` | `'freeze'` | Reduced-motion strategy |
| `performance.domLimit` | number | `160` | Above this count, auto mode uses canvas |
| `z.background` / `z.foreground` | number | `-1` / `1` | Z-index of each stage |
| `activeMonths` | number[] \| null | null | 1-based months, e.g. `[3, 4]` => only March & April |
| `autoStart` | boolean | `true` | Start automatically after boot |

### LayerOptions

| Key | Default (bg / fg) | Description |
|---|---|---|
| `enabled` | `true` | Whether this layer is active |
| `density` | `0.4` / `0.6` | Fraction of `count` allocated to this layer |
| `blur` | `1.5` / `0` | Baked blur in px (background haze) |
| `depth` | `0.45` / `1` | Wind exposure + parallax factor |
| `scaleRange` | `[0.45,0.7]` / `[0.95,1.45]` | Particle scale range |
| `opacityRange` | `[0.4,0.7]` / `[0.78,1]` | Particle opacity range |

## Methods

```js
const scene = create('#hero', { preset: 'sakura' });

scene.start();               // resume after stop()
scene.stop();                // halt: clears particles and hides the stage
scene.toggle();              // start ↔ stop
scene.pause();               // user pause (distinct from hidden/frozen)
scene.resume();
scene.set({ count: 80, wind: { strength: 30 } });   // live patch (deep-merged)
scene.set('wind.gust', 0.9);                         // dotted-path setter
scene.set({ preset: 'winter' });                     // live preset switch: elements, profile, palette, layers and wind rebuild
scene.set({ elements: null });                       // clear a custom element override, restore the preset's elements
scene.setPalette(['#fda4af', '#fecdd6', '#fff1f2']);
scene.setSpeed(1.5);
scene.setWind({ direction: 90, strength: 40 });
scene.windTo(90, { strength: 40, duration: 3 });     // animated wind turn
scene.burst(320, 200, { count: 20 });                // scatter from a point (capped at 2000/burst, 8000 live)
scene.addElement({ svg: mySvg, weight: 3 });         // add one element at runtime
scene.removeElement('el1');
scene.setElements([{ svg: a }, { svg: b }]);         // replace all elements
scene.on('wind', w => console.log(w));               // returns an unsubscribe
scene.once('gust', g => console.log(g));
scene.off('wind', handler);
scene.destroy();                                     // remove stages + listeners
```

All methods except `destroy()` return the scene, so calls chain. `container` cannot be changed live: `destroy()` and create a new scene.

Invalid shapes degrade instead of throwing: a wrong-typed `preset` (array, string) falls back to `sakura` with a console warning, a wrong-typed `layers` value falls back to the default layer set, and `count` is clamped to 0…8000 wherever it enters (`create`, `set()`, `data-jex-motion-count`). A live `set({preset})` or `set({elements})` that fails warns and keeps the last good scene intact instead of blanking it: the rollback restores the config object, preset name, wind, palette and the *prepared* element definitions (no re-fetch, exception-safe), and the non-preset keys of the same `set()` call are re-applied afterwards (`set({preset: broken, count: 5})` keeps `count: 5`). That remainder rule holds for unknown and wrong-typed preset values too: `set({preset: 'nope', count: 7})` warns about the unknown preset, keeps it, and still applies `count: 7`. Back-to-back failed switches roll back to the last good scene, never to a half-switched intermediate. The rollback is *total*, even for self-referential (cyclic) configs: each restored piece (config, preset name, wind, palette, elements) is individually guarded, so an unexpected failure in one restore step warns without leaving the later ones unexecuted. This holds for interleaved updates too: a failing element update issued while an earlier update is still in flight warns and lets that in-flight update complete (the element rollback always targets the last good element set, never an empty snapshot), and a combined `set({preset, elements})` applies the preset half (including the layer rebuild), then the elements half — if the preset half fails, it warns, rolls back and still re-applies the elements half. Self-referential preset/options objects are accepted (the config copy is cycle-preserving), and a preset-defining object never shares arrays or nested objects with the caller. Constructing a scene with broken elements still rejects through the catchable `scene.ready` promise. After `destroy()`, `set()` is a warned no-op (it never mounts new layers).

### Events

| Event | Payload | When |
|---|---|---|
| `start` / `stop` / `pause` / `resume` | — | Lifecycle |
| `wind` | `{ direction, strength, gust, impulses }` | Wind heading/strength changes |
| `gust` | `{ power, duration, jog }` | A gust arrives |
| `burst` | `{ x, y, count }` | `burst()` called |
| `adapt` | `{ scale, fps }` | Adaptive quality changed the active scale |
| `fps` | `{ fps, particles }` | Periodic FPS report |
| `destroy` | — | Scene torn down |

## The dev-only design editor

JexMotion ships with a **design editor** — a drop-in panel that lets you configure a scene live, watch the effect in real time, measure performance, and export the config that produced it. It is a development tool and is **never active in production** by design.

### Why dev-only

The editor is a configuration UI with live sliders, a wind dial, palette swatches, an SVG input and a performance HUD. None of that belongs in a production bundle: it adds weight, it can confuse end users, and a misconfigured control panel on a live site is a support liability. So the editor gates itself on three independent conditions, all of which must pass before any UI is built:

1. **`enabled: true`** — the caller must explicitly opt in (default `false`).
2. **Dev environment** — the runtime is recognised as development (see below).
3. **A DOM exists** — the page is a browser, not a server render.

If any gate fails, `create()` returns an inert stub whose `destroy()` is a no-op. No UI, no listeners, no DOM writes. The engine keeps running untouched.

### Dev-mode detection (`devMode: 'auto'`)

The editor treats the runtime as development if **any** of these is true:

- `location.hostname` is `localhost`, `127.0.0.1`, `0.0.0.0`, `::1`, ends with `.local`, or is a private LAN IP (`192.168.*`, `10.*`, `172.16–31.*`).
- `location.protocol === 'file:'` (page opened from disk).
- The URL has `?jex-motion-dev` or `?jex-motion-dev=1`.
- `window.__JEXMOTION_DEV__ === true`.
- `process.env.NODE_ENV === 'development'` (set a bundler dev flag by writing `window.__JEXMOTION_DEV__ = true` in your dev config).

Override with `devMode: true` (force dev) or `devMode: false` (force production — the editor stays inert even on localhost).

### Using the editor

```html
<!-- 1. the engine -->
<script src="./dist/jexnevexa-motion.js"></script>
<!-- 2. the editor (dev-only; safe to leave in, it self-disables in prod) -->
<script src="./dist/jexnevexa-motion-editor.js"></script>

<script>
  var scene = JexMotion.create('#hero', { preset: 'sakura' });

  // Wire the engine's preset table into the editor (for preset palette lookups).
  JexMotionEditor.attachPresets(JexMotion.PRESETS);

  // Mount the editor. enabled: true is REQUIRED. devMode defaults to 'auto'.
  var editor = JexMotionEditor.create(scene, {
    enabled: true,
    devMode: 'auto',      // 'auto' | true | false
    position: 'bottom',   // 'bottom' | 'right'
    hud: true             // live fps / particle / wind / quality readout
  });
</script>
```

```js
// ESM
import { create, PRESETS } from './src/jexnevexa-motion.mjs';
import { create as createEditor, attachPresets } from 'jexnevexa-motion/editor';

const scene = create('#hero', { preset: 'sakura' });
attachPresets(PRESETS);
const editor = createEditor(scene, { enabled: true });
// editor.destroy() tears it down; editor.isMounted() tells you if it actually mounted.
```

### Editor tabs

| Tab | Controls |
|---|---|
| **Seasons** | Preset buttons (sakura / fireflies / maple / snowfall — each rebuilds the scene with that preset), density, background-layer toggle (rebuilds the layer set) |
| **Motion & wind** | Fall speed, flutter, tumble, wind strength, gustiness, direction wander, a compass dial with "living wind" toggle |
| **Colors** | Hue shift, saturation, brightness, palette swatches (live-apply switch) |
| **Elements** | Paste / upload your own SVG, sample shapes, reset to preset |
| **Engine** | Adaptive quality, min-FPS floor, DPR cap, reduced-motion mode, copy-config, live measurement HUD |

### Editor security

- **Opt-in activation**: `enabled` defaults to `false`. The editor never mounts unless the caller explicitly passes `enabled: true`.
- **Environment gating**: even with `enabled: true`, the editor refuses to mount on production hostnames (unless `devMode: true` forces it).
- **No `eval`, no `Function` constructor, no `innerHTML` of untrusted content.** Every UI element is built with `document.createElement`; trusted static text uses `textContent` only.
- **SVG input is validated and length-capped** (8 KB). The engine's own `sanitizeSvg` strips `<script>` blocks, `on*` event handlers and `javascript:` URIs before any SVG reaches the DOM renderer — a second gate, not the only one.
- **Config is validated** at the editor boundary: numbers are clamped to their ranges, strings are trimmed and length-capped, unknown keys are dropped. Nothing the editor forwards to the engine can be out of range or of the wrong type.
- **No network requests.** The editor makes zero fetches, loads nothing remotely, and stores nothing (no cookies, no `localStorage`, no `IndexedDB`).
- **Scoped CSS.** Every editor style rule is prefixed with `.jexnevexa-motion-editor` so it never clashes with the host page's own styles.
- **`destroy()` fully tears down**: removes the DOM subtree, cancels the `requestAnimationFrame` loop, and drops all references.

### Editor layout fixes

The editor's layout fixes the alignment and gap problems of the original playground dock:

- Panels use `align-items: start` so groups keep their natural height instead of stretching to the tallest in their row (no more uneven gaps).
- Control rows use a two-column grid (`label | value`) so values always align regardless of label length.
- Groups, controls and the panel share one consistent gap token (`--ze-gap`).
- No inline styles anywhere — every visual is a class.
- Responsive: the panel collapses to a single column under 640px.

## Framework examples

### React

```jsx
import { useEffect, useRef } from 'react';
import { create } from './src/jexnevexa-motion.mjs';

export default function Hero() {
  const ref = useRef(null);
  useEffect(() => {
    const scene = create(ref.current, { preset: 'sakura' });
    return () => scene.destroy();
  }, []);
  return <div ref={ref} style={{ position: 'relative', minHeight: '100vh' }} />;
}
```

### Vue 3

```vue
<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue';
import { create } from './src/jexnevexa-motion.mjs';

const hero = ref(null);
let scene;
onMounted(() => { scene = create(hero.value, { preset: 'autumn' }); });
onBeforeUnmount(() => scene?.destroy());
</script>

<template><div ref="hero" class="hero" /></template>
```

### Server-side rendering

The module is safe to import on the server. `create()` / `init()` called in a non-DOM environment throw a clean `TypeError` ("require a DOM environment") instead of a `ReferenceError` — call them in the browser only (inside `useEffect` / `onMounted`).

## Performance design

| Technique | What it saves |
|---|---|
| **One shared rAF loop** for every scene on the page (up to 64 concurrently animating scenes; a page with more logs a warning — destroy unused scenes) | A single animation frame, not one per scene |
| **Object pooling**: particles are recycled forever | Zero per-frame allocation, no GC pauses, flat RAM |
| **Pre-rasterized, pre-tinted sprite cache** (canvas renderer) | No per-frame path building, text layout or `fillText` |
| **Compositor-only writes** (DOM renderer): `transform` + `opacity` only | No layout, no paint, no style recalculation |
| **Adaptive quality**: drops particle count when FPS sags | Weak devices get fewer particles instead of dropped frames |
| **DPR-capped canvases** (default 2) | Canvas fill-rate is the main GPU cost; this trims it on 2x/3x screens |
| **Pause when hidden** | Zero CPU/GPU when the tab is in the background |
| **Clamped delta time** | Tab restores and debugger pauses never teleport particles |

## Browser support

Any modern browser with Canvas 2D, `requestAnimationFrame`, `ResizeObserver` and `IntersectionObserver` (Chrome, Edge, Firefox, Safari, Opera). Internet Explorer is not supported.

## Repository files

| Path | Purpose |
|---|---|
| `src/jexnevexa-motion.mjs` | Editable ES module source — the engine (keep the trailing `export { ... }` line; `scripts/build.mjs` looks for it) |
| `src/jexnevexa-motion-editor.mjs` | Editable ES module source — the dev-only design editor |
| `dist/jexnevexa-motion.js` | Built UMD bundle — the engine |
| `dist/jexnevexa-motion-editor.js` | Built UMD bundle — the editor |
| `tests/jexnevexa-motion.test.mjs` | Node test suite (`node --test`) |
| `types/index.d.ts` | TypeScript declarations — engine |
| `types/editor.d.ts` | TypeScript declarations — editor |
| `scripts/build.mjs` | Zero-dependency ESM→UMD wrapper (rebuilds both bundles) |
| `package.json` | project metadata, module entry points and scripts |

## Manually build, test and create the usable JS file

You only need Node.js 18 or newer to rebuild the included browser bundle.

### 1. Build the usable files

```bash
node scripts/build.mjs
```

This reads `src/jexnevexa-motion.mjs` and `src/jexnevexa-motion-editor.mjs`, removes each trailing `export { ... }` line, wraps the body in a UMD shim, and writes `dist/jexnevexa-motion.js` and `dist/jexnevexa-motion-editor.js`. The output is unminified and ready to use as a plain `<script>`, as a CommonJS module, or as an AMD module.

To check syntax without running anything:

```bash
node --check src/jexnevexa-motion.mjs
node --check src/jexnevexa-motion-editor.mjs
node --check dist/jexnevexa-motion.js
node --check dist/jexnevexa-motion-editor.js
```

### 2. Test

```bash
node --test tests/jexnevexa-motion.test.mjs
```

This runs the Node test runner. The suite imports the ESM sources from `./src/` and the UMD builds from `./dist/`, so build first if you have changed the sources. 75 tests cover the engine API, scene lifecycle, live patching (including live preset switching and failed-switch rollback), wind field, reduced motion, SVG sanitization with the builtin-gradient round-trip (including CSS-escape and unicode-separator scheme batteries), the count/burst resource caps, hostile preset shapes, the editor's environment gating and security, the editor's switch / season / reset wiring, and UMD build equivalence.

### 3. Use the built files

```html
<script src="./dist/jexnevexa-motion.js"></script>
<script src="./dist/jexnevexa-motion-editor.js"></script>
<script>
  JexMotion.create('#hero', { preset: 'sakura' });
  JexMotionEditor.create(JexMotion.create('#hero', { preset: 'sakura' }), { enabled: true });
</script>
```

```js
// ESM
import { create } from './src/jexnevexa-motion.mjs';
import { create as createEditor } from './src/jexnevexa-motion-editor.mjs';
// CommonJS
const { create } = require('./dist/jexnevexa-motion.js');
const { create: createEditor } = require('./dist/jexnevexa-motion-editor.js');
```

### 4. Edit and rebuild

Edit `src/jexnevexa-motion.mjs` or `src/jexnevexa-motion-editor.mjs`. Keep the trailing `export { ... }` line — `scripts/build.mjs` looks for it. Then run `node scripts/build.mjs` again, then `node --test tests/jexnevexa-motion.test.mjs`.

## Documentation

| Doc | Contents |
|---|---|
| [SECURITY.md](./SECURITY.md) | How to report a vulnerability |

## License

[MIT](./LICENSE) © 2026 Kavin Eksith. JexMotion.js is an independent implementation and contains no code from other particle libraries.
