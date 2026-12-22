# API Reference

The complete, authoritative options and methods reference is the [README](README.md). This
document is a compact index of the public surface.

## Constructor

```js
import JexParticles from './jexnevexa-particles.mjs';

const field = JexParticles.create('#hero', { preset: 'snow' });
```

`JexParticles` is the default export and the only public class. It exposes static factory and
registration methods.

## Static methods

| Method | Returns | Notes |
|---|---|---|
| `JexParticles.create(target, options?)` | instance | Create a particle field on a selector, Element or canvas |
| `JexParticles.scan(root?)` | instance[] | Scan the DOM for `[data-jex-particles]` elements and initialise them |
| `JexParticles.registerShape(name, draw)` | void | Register a custom shape draw function (unsafe names `__proto__`/`constructor`/`prototype` are rejected) |
| `JexParticles.registerPreset(name, options)` | void | Register a named preset (same unsafe-name rejection) |
| `JexParticles.shapes()` | string[] | Names of built-in + registered shapes |
| `JexParticles.presets()` | string[] | Names of built-in + registered presets |
| `JexParticles.version` | string | Library version |

## Instance methods

| Method | Returns | Notes |
|---|---|---|
| `update(partial)` | `this` | Apply a partial options update live (also resets the render-error circuit breaker) |
| `pause()` | `this` | Pause the loop |
| `play()` | `this` | Resume the loop |
| `resume()` | `this` | Alias of `play()` |
| `toggle()` | `this` | Toggle pause/play |
| `resize()` | `this` | Re-measure the canvas (backing store clamped to 8192 px/side) |
| `burst(x, y, count?)` | `this` | Emit a burst of particles from a point |
| `pulse(x, y, radius?, strength?)` | `this` | Shockwave push from a point |
| `getStats()` | object | `{fps, particles, quality, frameMs, running}` (zeros after `destroy()`) |
| `destroy()` | `void` | Stop the loop and remove the canvas |

## Options (selected)

| Option | Type | Default | Notes |
|---|---|---|---|
| `preset` | string | — | Named preset (`snow`, `embers`, `fireflies`, `confetti`, `bubbles`) |
| `count` / `density` / `maxCount` | number | varies | Particle count control |
| `shapes` | array | — | Particle shapes |
| `colors` | array | — | Particle colours |
| `size` / `opacity` / `depth` | number \| array | — | Per-particle visual properties |
| `motion` | object | — | Direction, speed, sway, drift |
| `pointer` | object | — | Pointer interaction |
| `click` | object | — | Click interaction |
| `rotation` | object | — | Particle rotation |
| `twinkle` | object | — | Opacity oscillation |
| `links` | object | — | Line links between particles |
| `fps` / `pixelRatio` / `maxPixelRatio` | number | — | Performance tuning |
| `respectReducedMotion` | boolean | `true` | Honour `prefers-reduced-motion` |
| `pauseWhenHidden` | boolean | `true` | Pause when the tab is hidden |
| `adaptive` | object | — | Adaptive quality scaling |

See [README](README.md) for the full options table and `index.d.ts` for the TypeScript types.

## Bundle formats

| File | Format | Use |
|---|---|---|
| `jexnevexa-particles.mjs` | ESM | `import JexParticles from './jexnevexa-particles.mjs'` |
| `jexnevexa-particles.js` | UMD/CJS | `<script>`, `require('./jexnevexa-particles.js')`, AMD |
| `index.d.ts` | TypeScript | Type declarations |

The TypeScript declarations export `JexParticles` and the full options/type interfaces
(`JexParticlesOptions`, `JexParticlesPreset`, `JexParticlesShape`, `JexParticlesStats`, etc.).
