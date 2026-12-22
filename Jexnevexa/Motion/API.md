# API Reference

The complete, authoritative options and methods reference is the [README](README.md). This
document is a compact index of the public surface.

## Engine

```js
import JexMotion from './src/jexnevexa-motion.mjs';
// or: import { create } from './src/jexnevexa-motion.mjs';

const scene = JexMotion.create('#hero', { preset: 'sakura' });
```

`JexMotion` is the default export. It exposes `create`, `init`, `Scene`, `PRESETS`,
`registerPreset` and `version`.

### Scene methods

| Method | Returns | Notes |
|---|---|---|
| `scene.set(patch)` | `this` | Apply a partial options update live (deep-merged); `{ preset }` rebuilds the scene with that preset, `{ elements: null }` restores the preset's element set |
| `scene.on(event, fn)` | unsubscribe function | Subscribe to an event (`gust`, `adapt`, `fps`, `wind`, `start`, `stop`, `pause`, `resume`, `destroy`, `burst`) |
| `scene.off(event, fn)` | `this` | Unsubscribe |
| `scene.pause()` | `this` | Pause the loop |
| `scene.resume()` | `this` | Resume the loop |
| `scene.destroy()` | `void` | Stop the loop and remove the canvas |

## Editor (dev-only)

```js
import JexMotionEditor from 'jexnevexa-motion/editor';

const editor = JexMotionEditor.create(scene, { enabled: true });
```

`JexMotionEditor` is the default export of the `./editor` subpath. The editor is gated behind
`?jex-motion-dev` or `window.__JEXMOTION_DEV__ = true` and is inert in production unless
explicitly enabled.

## Data attributes

| Attribute | Notes |
|---|---|
| `data-jex-motion` | Preset name; the element becomes a scenery stage |
| `data-jex-motion-count` | Particle count (invalid values warn and are ignored; values above 8000 warn and clamp) |
| `data-jex-motion-options` | JSON-encoded options |

`JexMotion.init(root?)` scans the DOM for `[data-jex-motion]` elements and initialises them.

## Bundle formats

| File | Format | Use |
|---|---|---|
| `src/jexnevexa-motion.mjs` | ESM | `import JexMotion from './src/jexnevexa-motion.mjs'` |
| `dist/jexnevexa-motion.js` | UMD/CJS | `<script>`, `require('./dist/jexnevexa-motion.js')`, AMD |
| `src/jexnevexa-motion-editor.mjs` | ESM | `import JexMotionEditor from 'jexnevexa-motion/editor'` |
| `dist/jexnevexa-motion-editor.js` | UMD/CJS | `<script>`, `require('jexnevexa-motion/editor')`, AMD |
| `types/index.d.ts` | TypeScript | Engine type declarations |
| `types/editor.d.ts` | TypeScript | Editor type declarations |
