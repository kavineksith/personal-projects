import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import SnowEffect from './ixmiqora-snow.mjs';

const W = 800;
const H = 600;

function makeCtx() {
  const noop = () => {};
  return new Proxy({}, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => ((t[k] = v), true) });
}

function setupDom() {
  const body = {
    style: {},
    appendChild(c) { c.parentNode = body; },
    removeChild(c) { c.parentNode = null; }
  };
  globalThis.document = {
    body,
    documentElement: { clientWidth: W, clientHeight: H },
    hidden: false,
    createElement: () => ({
      style: {}, width: 0, height: 0, parentNode: null,
      getContext: () => makeCtx(),
      setAttribute() {}
    }),
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  globalThis.window = globalThis;
  globalThis.innerWidth = W;
  globalThis.innerHeight = H;
  globalThis.devicePixelRatio = 1;
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.matchMedia = () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {}
  });
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  let id = 0;
  globalThis.requestAnimationFrame = () => ++id;
  globalThis.cancelAnimationFrame = () => {};
  return body;
}

function make(options = {}) {
  setupDom();
  return new SnowEffect({ enableSnow: true, particleCount: 20, ...options }).init();
}

function place(snow, x = 400, y = 300) {
  snow._x.fill(x);
  snow._y.fill(y);
}

test('does nothing when disabled', () => {
  setupDom();
  const snow = new SnowEffect({ enableSnow: false }).init();
  assert.equal(snow.canvas, null);
  assert.equal(snow.isRunning, false);
});

test('init creates a canvas and destroy removes it', () => {
  const snow = make({ particleCount: 50 });
  assert.ok(snow.canvas);
  assert.equal(snow.canvas.parentNode, document.body);
  assert.equal(snow.count, 50);
  assert.equal(snow.isRunning, true);
  snow.destroy();
  assert.equal(snow.canvas, null);
  assert.equal(snow.isRunning, false);
});

test('classic flow moves flakes downward', () => {
  const snow = make();
  place(snow);
  snow._step(1);
  for (let i = 0; i < snow.count; i++) {
    assert.ok(snow._y[i] > 300, 'y should increase');
    assert.ok(Math.abs(snow._x[i] - 400) < 0.1, 'x drift should be tiny');
  }
});

const directions = [
  ['down', 0, 1],
  ['top-to-bottom', 0, 1],
  ['up', 0, -1],
  ['bottom-to-top', 0, -1],
  ['left', -1, 0],
  ['right', 1, 0],
  ['down-left', -1, 1],
  ['down-right', 1, 1],
  ['up-left', -1, -1],
  ['up-right', 1, -1],
  [45, 1, 1]
];

for (const [dir, sx, sy] of directions) {
  test(`direction "${dir}" moves the right way`, () => {
    const snow = make({ direction: dir });
    place(snow);
    snow._step(1);
    for (let i = 0; i < snow.count; i++) {
      const dx = snow._x[i] - 400;
      const dy = snow._y[i] - 300;
      if (sx === 0) assert.ok(Math.abs(dx) < 0.1, `dx ${dx}`);
      else assert.ok(Math.sign(dx) === sx, `dx ${dx}`);
      if (sy === 0) assert.ok(Math.abs(dy) < 0.1, `dy ${dy}`);
      else assert.ok(Math.sign(dy) === sy, `dy ${dy}`);
    }
  });
}

test('flakes re-enter from the trailing edge', () => {
  const snow = make({ direction: 'up' });
  const m = snow._cfg.margin;
  place(snow, 400, -100);
  snow._step(1);
  for (let i = 0; i < snow.count; i++) assert.equal(snow._y[i], H + m);

  const right = make({ direction: 'right' });
  place(right, W + 100, 300);
  right._step(1);
  for (let i = 0; i < right.count; i++) assert.equal(right._x[i], -right._cfg.margin);
});

test('flakes stay inside the bounds over a long run', () => {
  for (const direction of ['classic', 'down', 'left', 'up-right']) {
    const snow = make({ direction, particleCount: 200 });
    const m = snow._cfg.margin;
    for (let f = 0; f < 600; f++) snow._step(1);
    for (let i = 0; i < snow.count; i++) {
      assert.ok(snow._x[i] >= -m - 5 && snow._x[i] <= W + m + 5, `${direction} x ${snow._x[i]}`);
      assert.ok(snow._y[i] >= -m - 5 && snow._y[i] <= H + m + 5, `${direction} y ${snow._y[i]}`);
    }
  }
});

test('symbols / emoji build one sprite per symbol and size step', () => {
  const snow = make({ symbols: ['❄', '🎄', '🎁'], size: [10, 20], sizeSteps: 4 });
  assert.equal(snow._sprites.length, 3 * 4);
  for (const s of snow._sprites) assert.ok(s.w >= 10 && s.w <= 20 + 1);
});

test('default particles are small circles; art defaults to larger sizes', () => {
  const dots = make();
  assert.deepEqual([dots._cfg.min, dots._cfg.max], [2, 8]);
  const art = make({ symbols: ['❄'] });
  assert.deepEqual([art._cfg.min, art._cfg.max], [12, 24]);
});

test('maxFps caps the update rate', () => {
  const snow = make({ maxFps: 30 });
  const calls = [];
  snow._step = (k) => calls.push(k);
  snow._last = 1000;
  snow._loop(1010); // 10ms  -> skipped
  assert.equal(calls.length, 0);
  snow._loop(1034); // 34ms  -> runs
  assert.equal(calls.length, 1);
  assert.ok(Math.abs(calls[0] - 34 / (1000 / 60)) < 1e-9);
});

test('long gaps are clamped so flakes never teleport', () => {
  const snow = make({ maxFps: 0 });
  const calls = [];
  snow._step = (k) => calls.push(k);
  snow._last = 0;
  snow._loop(60000);
  assert.ok(calls[0] <= 50 / (1000 / 60) + 1e-9);
});

test('setOptions updates particle count, direction and theme', () => {
  const snow = make({ particleCount: 20 });
  snow.setOptions({ particleCount: 10 });
  assert.equal(snow.count, 10);
  snow.setDirection('left');
  assert.equal(snow._cfg.ux, -1);
  snow.setTheme(false);
  assert.equal(snow._items[0].color, 'rgb(148, 163, 184)');
});

test('rotation allocates rotation state only when enabled', () => {
  assert.equal(make()._rot, null);
  const spin = make({ rotation: true });
  assert.ok(spin._rot instanceof Float32Array);
  assert.doesNotThrow(() => spin._render());
});

test('UMD build exposes the same class (CJS + global)', () => {
  const require = createRequire(import.meta.url);
  const Umd = require('./ixmiqora-snow.js');
  assert.equal(typeof Umd, 'function');
  assert.equal(Umd.default, Umd);
  setupDom();
  const snow = new Umd({ enableSnow: true }).init();
  assert.ok(snow.canvas);
  assert.equal(globalThis.SnowEffect, Umd);
  snow.destroy();
});

test('hidden tab pauses the loop (visibilitychange)', () => {
  // Use a real-ish document so addEventListener actually stores the handler.
  let visHandler = null;
  globalThis.document = {
    body: { style: {}, appendChild(c) { c.parentNode = globalThis.document.body; }, removeChild(c) { c.parentNode = null; } },
    documentElement: { clientWidth: W, clientHeight: H },
    hidden: false,
    createElement: () => ({ style: {}, width: 0, height: 0, parentNode: null, getContext: () => makeCtx(), setAttribute() {} }),
    addEventListener(type, fn) { if (type === 'visibilitychange') visHandler = fn; },
    removeEventListener: () => {}
  };
  globalThis.window = globalThis;
  globalThis.innerWidth = W; globalThis.innerHeight = H; globalThis.devicePixelRatio = 1;
  globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
  globalThis.matchMedia = () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} });
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  let id = 0; globalThis.requestAnimationFrame = () => ++id; globalThis.cancelAnimationFrame = () => {};

  const snow = new SnowEffect({ enableSnow: true, particleCount: 10 }).init();
  assert.equal(snow.isRunning, true);
  assert.equal(snow._systemPaused, false);

  // Simulate the tab going hidden.
  globalThis.document.hidden = true;
  if (visHandler) visHandler();
  assert.equal(snow._systemPaused, true, 'should be system-paused when hidden');
  assert.equal(snow.isRunning, false, 'loop should stop when hidden');

  // Simulate coming back.
  globalThis.document.hidden = false;
  if (visHandler) visHandler();
  assert.equal(snow._systemPaused, false);
  assert.equal(snow.isRunning, true, 'loop should resume when visible again');
  snow.destroy();
});

test('count change preserves existing particles (no respawn flash)', () => {
  const snow = make({ particleCount: 20 });
  // Record the first 10 positions.
  const before = [];
  for (let i = 0; i < 10; i++) before.push(snow._x[i]);
  snow.setOptions({ particleCount: 30 });
  assert.equal(snow.count, 30);
  // The original 10 flakes keep their x positions (only new slots are seeded).
  let preserved = 0;
  for (let i = 0; i < 10; i++) if (snow._x[i] === before[i]) preserved++;
  assert.ok(preserved === 10, 'existing particles should keep their positions (' + preserved + '/10)');
  // Shrinking also keeps the survivors.
  const kept = [];
  for (let i = 0; i < 15; i++) kept.push(snow._x[i]);
  snow.setOptions({ particleCount: 15 });
  assert.equal(snow.count, 15);
  let shrunkPreserved = 0;
  for (let i = 0; i < 15; i++) if (snow._x[i] === kept[i]) shrunkPreserved++;
  assert.ok(shrunkPreserved === 15, 'shrunk survivors should keep positions');
  snow.destroy();
});

test('_resizeArrUint16 preserves existing values and seeds new slots', () => {
  const snow = make({ particleCount: 10 });
  const seed = (i) => 100 + i;
  // grow: 5 existing values kept, 5 new ones seeded
  const a = new Uint16Array([1, 2, 3, 4, 5]);
  const grown = snow._resizeArrUint16(a, 10, seed);
  assert.deepEqual(Array.from(grown.slice(0, 5)), [1, 2, 3, 4, 5], 'existing values preserved on grow');
  assert.deepEqual(Array.from(grown.slice(5)), [105, 106, 107, 108, 109], 'new slots seeded on grow');
  // shrink: survivors kept, none seeded
  const shrunk = snow._resizeArrUint16(grown, 3, seed);
  assert.deepEqual(Array.from(shrunk), [1, 2, 3], 'survivors preserved on shrink');
  // same length: returns the SAME array (not a zeroed copy)
  const same = snow._resizeArrUint16(a, 5, seed);
  assert.equal(same, a, 'same length returns the same array, not a zeroed copy');
  assert.deepEqual(Array.from(same), [1, 2, 3, 4, 5], 'no values lost when length already matches');
  // null input: returns a fully seeded array
  const fresh = snow._resizeArrUint16(null, 4, seed);
  assert.deepEqual(Array.from(fresh), [100, 101, 102, 103], 'null input seeds every slot');
  snow.destroy();
});

test('new pauseWhenHidden/pauseWhenOffscreen options default to true', () => {
  const snow = make();
  assert.equal(snow.options.pauseWhenHidden, true);
  assert.equal(snow.options.pauseWhenOffscreen, true);
  snow.destroy();
});

/* ------------------------------------------------------- added tests (2.0.0) */

test('built-in shapes each build their own sprites', () => {
  for (const shape of ['circle', 'square', 'star', 'diamond']) {
    const snow = make({ shape, color: ['#ffffff', '#93c5fd'] });
    assert.equal(snow._items.length, 2, `${shape}: one item per colour`);
    assert.equal(snow._sprites.length, 2 * snow._cfg.steps, `${shape}: sprites = items x steps`);
    snow.destroy();
  }
});

test('numeric size collapses to a single size step', () => {
  const snow = make({ size: 10 });
  assert.deepEqual([snow._cfg.min, snow._cfg.max], [10, 10]);
  assert.equal(snow._cfg.steps, 1);
  snow.destroy();
});

test('pixelRatio "auto" follows the device ratio', () => {
  const snow = make({ pixelRatio: 'auto' });
  assert.equal(snow._dpr, 1);   // devicePixelRatio is 1 in the mock environment
  snow.destroy();
});

test('setOptions can disable and re-enable the effect', () => {
  const snow = make({ particleCount: 15 });
  assert.ok(snow.canvas);
  snow.setOptions({ enableSnow: false });
  assert.equal(snow.canvas, null, 'canvas should be removed when disabled');
  snow.setOptions({ enableSnow: true });
  assert.ok(snow.canvas, 'canvas should be recreated when re-enabled');
  assert.equal(snow.count, 15);
  snow.destroy();
});

test('reduced motion draws a still frame and never starts the loop', () => {
  setupDom();
  const realMatchMedia = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} });
  const snow = new SnowEffect({ enableSnow: true, particleCount: 10 }).init();
  assert.equal(snow._reduced, true);
  assert.equal(snow.isRunning, false);
  assert.equal(snow._systemPaused, true);
  assert.equal(snow._renderedStill, true);
  assert.doesNotThrow(() => snow._render());
  snow.destroy();
  globalThis.matchMedia = realMatchMedia;
});

test('light theme uses the slate snow colour', () => {
  const dark = make({ isDark: true });
  assert.equal(dark._items[0].color, '#ffffff');
  dark.destroy();
  const light = make({ isDark: false });
  assert.equal(light._items[0].color, 'rgb(148, 163, 184)');
  light.destroy();
});

test('rotation boolean and spin multiplier are configured', () => {
  const snow = make({ rotation: true });
  assert.equal(snow._cfg.rotate, true);
  assert.equal(snow._cfg.spin, 1);
  snow.destroy();
  const spin = make({ rotation: 3 });
  assert.equal(spin._cfg.spin, 3);
  spin.destroy();
});

test('sway 0 removes lateral drift in classic flow', () => {
  const snow = make({ sway: 0, speed: 1 });
  place(snow);
  snow._step(1);
  for (let i = 0; i < snow.count; i++) {
    assert.ok(Math.abs(snow._x[i] - 400) < 1e-9, `x moved: ${snow._x[i]}`);
  }
  snow.destroy();
});

/* --------------------------------------------------- security regression (2.0.1) */

test('particleCount 1e9 is clamped to the 4000 cap', () => {
  const snow = make({ particleCount: 1e9 });
  assert.equal(snow.count, 4000);
  assert.ok(snow._x instanceof Float32Array);
  assert.equal(snow._x.length, 4000);
  snow.destroy();
});

test('particleCount -5 / NaN / Infinity are clamped to 0 without throwing', () => {
  for (const bad of [-5, NaN, Infinity, -Infinity]) {
    const snow = make({ particleCount: bad });
    assert.equal(snow.count, 0, `count for ${bad}`);
    assert.equal(snow._x.length, 0);
    snow.destroy();
  }
});

test('setOptions clamps a hostile particleCount at runtime', () => {
  const snow = make({ particleCount: 20 });
  snow.setOptions({ particleCount: 1e9 });
  assert.equal(snow.count, 4000);
  snow.setOptions({ particleCount: -5 });
  assert.equal(snow.count, 0);
  snow.destroy();
});

test('bad image schemes are rejected and skipped', () => {
  // Image stub that records src assignments (pentest-harness style)
  const sinks = [];
  globalThis.Image = class {
    constructor() { this.style = {}; this.width = 0; this.height = 0; this.naturalWidth = 0; this.naturalHeight = 0; this.complete = false; }
    set src(v) { sinks.push(v); this._src = v; }
    get src() { return this._src; }
  };
  const snow = make({ images: ['javascript:alert(1)', 'file:///etc/passwd', 'vbscript:x', 'about:blank', 'https://ok.example/x.png', 'data:image/png;base64,iVBOR', 'blob:abc', 'rel/img.png', '/root.png', '//cdn.example/x.png'] });
  // only the allowed schemes survive into items
  assert.deepEqual(snow._items.map(i => i.src), ['https://ok.example/x.png', 'data:image/png;base64,iVBOR', 'blob:abc', 'rel/img.png', '/root.png', '//cdn.example/x.png']);
  // rejected schemes never reach an img.src assignment
  assert.ok(!sinks.some(u => /^javascript:|^file:|^vbscript:|^about:/.test(u)), 'blocked scheme fetched: ' + sinks);
  snow.destroy();
});

test('sprite px dimensions are clamped to 512 per axis', () => {
  const snow = make({ size: [1e9, 2e9] });
  for (const s of snow._sprites) {
    assert.ok(s.c.width <= 512 && s.c.height <= 512, `sprite ${s.c.width}x${s.c.height}`);
  }
  snow.destroy();
});

test('setOptions(null/string/number) is a no-op with a warning', () => {
  const snow = make({ particleCount: 12 });
  const before = snow.count;
  assert.doesNotThrow(() => snow.setOptions(null));
  assert.doesNotThrow(() => snow.setOptions('x'));
  assert.doesNotThrow(() => snow.setOptions(42));
  assert.equal(snow.count, before);
  assert.ok(snow.canvas);
  snow.destroy();
});

test('pause/resume lifecycle: idempotent and safe after destroy', () => {
  const snow = make({ particleCount: 10 });
  assert.equal(typeof snow.pause, 'function');
  assert.equal(typeof snow.resume, 'function');

  // pause stops the loop, keeps the canvas
  assert.equal(snow.pause(), snow, 'pause returns this');
  assert.equal(snow.isRunning, false);
  assert.ok(snow.canvas);
  // double-pause is safe
  snow.pause();
  assert.equal(snow.isRunning, false);

  // resume restarts the loop
  assert.equal(snow.resume(), snow, 'resume returns this');
  assert.equal(snow.isRunning, true);
  // double-resume is safe (no double rAF beyond one scheduling)
  snow.resume();
  assert.equal(snow.isRunning, true);

  // pause again then destroy: resume after destroy is a no-op
  snow.pause();
  snow.destroy();
  assert.doesNotThrow(() => snow.resume());
  assert.equal(snow.isRunning, false);
  assert.equal(snow.canvas, null);
});

test('pause keeps the loop stopped while a hidden tab would resume it', () => {
  // _sync must not restart a manually paused effect
  const snow = make({ particleCount: 5 });
  snow.pause();
  snow._hidden = true;
  snow._sync();               // system pause path
  snow._hidden = false;
  snow._sync();               // would normally call start()
  assert.equal(snow.isRunning, false, 'manual pause must win over _sync');
  snow.resume();
  assert.equal(snow.isRunning, true);
  snow.destroy();
});

test('invalid container throws a clear TypeError early', () => {
  setupDom();
  const s = new SnowEffect({ enableSnow: true, container: 'body' });
  assert.throws(() => s.init(), TypeError);
  setupDom();
  const s2 = new SnowEffect({ enableSnow: true, container: { style: {}, clientWidth: 100 } });
  assert.throws(() => s2.init(), TypeError);
});

test('UMD build exposes pause/resume too', () => {
  const require = createRequire(import.meta.url);
  const Umd = require('./ixmiqora-snow.js');
  setupDom();
  const snow = new Umd({ enableSnow: true, particleCount: 5 }).init();
  assert.equal(typeof snow.pause, 'function');
  snow.pause();
  assert.equal(snow.isRunning, false);
  snow.resume();
  assert.equal(snow.isRunning, true);
  snow.destroy();
});


test('SNOW-002: hostile array options complete fast, capped, never spread', () => {
  const t0 = Date.now();
  const snow = make({ symbols: new Array(1e9), images: new Array(1e9), color: new Array(1e9) });
  assert.ok(Date.now() - t0 < 2000, 'huge sparse arrays must not freeze init()');
  assert.ok(snow._items.length <= 128, 'items bounded (got ' + snow._items.length + ')');
  snow.destroy();

  // Symbol.isConcatSpreadable object: must be treated as ONE entry, not spread
  const spreadable = { length: 1e9, [Symbol.isConcatSpreadable]: true };
  const t1 = Date.now();
  const snow2 = make({ symbols: spreadable });
  assert.ok(Date.now() - t1 < 2000, 'spreadable object must not materialise a huge array');
  assert.equal(snow2._items.length, 1);
  snow2.destroy();

  // dense hostile array: truncated to the cap
  const snow3 = make({ symbols: Array.from({ length: 100000 }, (_, i) => 's' + i) });
  assert.ok(snow3._items.length <= 64, 'array options capped at 64 entries');
  snow3.destroy();
});

test('SNOW-003: sprite count is bounded and duplicate image URLs share one sprite set', () => {
  const urls = Array.from({ length: 200 }, () => 'https://ok.example/flake.png');
  const snow = make({ images: urls, size: [300, 512], sizeSteps: 12 });
  assert.equal(snow._items.length, 1, '200 repeated URLs dedupe to one item');
  assert.equal(snow._sprites.length, 12, 'one sprite set (12 steps) instead of 2400 canvases');
  snow.destroy();

  const many = make({ symbols: Array.from({ length: 100 }, (_, i) => 's' + i), sizeSteps: 12 });
  assert.equal(many._items.length, 64, 'items capped at 64');
  assert.equal(many._sprites.length, 64 * 12, 'sprites = items x steps');
  assert.ok(many._sprites.length <= 2048, 'total sprite canvases within the 2048 cap');
  many.destroy();
});

test('SNOW-008: init() after destroy() fully rebuilds the instance', () => {
  const snow = make({ particleCount: 10 });
  snow.destroy();
  assert.equal(snow._destroyed, true);
  snow.init();
  assert.equal(snow._destroyed, false, 'no zombie state may survive re-init');
  assert.ok(snow.canvas, 'canvas rebuilt');
  assert.ok(snow.canvas.parentNode, 'canvas re-attached');
  assert.equal(snow.count, 10, 'particles rebuilt');
  assert.equal(snow.isRunning, true, 'loop running again');
  snow.setOptions({ speed: 2 });            // must apply, not warn-and-ignore
  assert.equal(snow._cfg.speed, 2);
  snow.pause();
  snow.resume();
  assert.equal(snow.isRunning, true);
  snow.destroy();
  snow.start();                              // start() refuses a destroyed instance
  assert.equal(snow.isRunning, false);
});

test('SNOW-008b: a stale manual pause does not freeze a re-initialised instance', () => {
  const snow = make({ particleCount: 5 });
  snow.pause();
  snow.destroy();
  snow.init();
  assert.equal(snow.isRunning, true, 're-init clears the manual-pause flag');
  snow.destroy();
});

test('SNOW-009: resume() respects system pause (offscreen / reduced motion)', () => {
  const cont = () => {
    const el = { style: {}, clientWidth: 300, clientHeight: 300, appendChild(c) { c.parentNode = el; }, removeChild(c) { c.parentNode = null; } };
    return el;
  };
  const snow = make({ particleCount: 5, container: cont() });
  assert.equal(snow.isRunning, true);

  snow._inView = false; snow._sync();
  assert.equal(snow.isRunning, false, 'offscreen pauses the loop');
  assert.equal(snow._systemPaused, true);
  snow.pause();
  snow.resume();
  assert.equal(snow.isRunning, false, 'resume() must not bypass the offscreen pause');
  snow._inView = true; snow._sync();
  assert.equal(snow.isRunning, true, 'back in view restarts');

  snow._reduced = true; snow._sync();
  assert.equal(snow.isRunning, false, 'reduced motion pauses the loop');
  snow.pause();
  snow.resume();
  assert.equal(snow.isRunning, false, 'resume() must not bypass reduced motion');
  snow._reduced = false; snow._sync();
  assert.equal(snow.isRunning, true);
  snow.destroy();
});

test('SNOW-010: maxFps 0 is uncapped again; other values keep the 1 fps floor', () => {
  let s = make({ maxFps: 0 });
  assert.equal(s._cfg.minFrame, 0, '0 = uncapped (minFrame 0)');
  s.destroy();
  s = make({ maxFps: -5 });
  assert.equal(s._cfg.minFrame, 1000, 'negative floors at 1 fps');
  s.destroy();
  s = make({ maxFps: 1e-9 });
  assert.equal(s._cfg.minFrame, 1000, 'tiny values floor at 1 fps');
  s.destroy();
  s = make({ maxFps: 30 });
  assert.equal(s._cfg.minFrame, 1000 / 30);
  s.destroy();
  s = make({ maxFps: 'fast' });
  assert.equal(s._cfg.minFrame, 1000 / 60, 'non-number warns and uses 60');
  s.destroy();
  s = make({ maxFps: NaN });
  assert.equal(s._cfg.minFrame, 1000 / 60, 'NaN warns and uses 60');
  s.destroy();
});

test('SNOW-010b: maxFps 0 animates every frame (uncapped loop)', () => {
  const snow = make({ maxFps: 0, particleCount: 5 });
  const calls = [];
  snow._step = (k) => calls.push(k);
  snow._last = 0;
  snow._loop(16); snow._loop(32); snow._loop(48); // 16ms ticks
  assert.equal(calls.length, 3, 'uncapped: every tick runs (1 fps would run 0-1)');
  snow.destroy();
});

test('SNOW-001: whitespace/control-char scheme variants are refused at the allowlist', () => {
  const sinks = [];
  globalThis.Image = class {
    constructor() { this.style = {}; this.width = 0; this.height = 0; this.naturalWidth = 0; this.naturalHeight = 0; this.complete = false; }
    addEventListener() {}
    set src(v) { sinks.push(v); this._src = v; }
    get src() { return this._src; }
  };
  const payloads = [
    ' javascript:alert(1)',
    '\tjavascript:alert(1)',
    '\njavascript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    'java\0script:alert(1)',
    '\0javascript:alert(1)',
    '\x01javascript:alert(1)'
  ];
  const snow = make({ images: payloads });
  assert.ok(!snow._items.some(i => i.type === 'image'), 'all 8 bypass payloads refused');
  assert.equal(sinks.length, 0, 'no img.src assignment for any payload');
  snow.destroy();

  // allowed schemes still pass, with the cleaned string
  const ok = make({ images: ['\thttps://ok.example/x.png', ' https://ok.example/y.png '] });
  assert.deepEqual(ok._items.map(i => i.src), ['https://ok.example/x.png', 'https://ok.example/y.png']);
  assert.deepEqual(sinks, ['https://ok.example/x.png', 'https://ok.example/y.png'], 'cleaned URLs are what get fetched');
  ok.destroy();
});

test('SNOW-004: setOptions ignores __proto__/constructor/prototype keys', () => {
  const snow = make({ particleCount: 5 });
  const partial = JSON.parse('{"__proto__":{"polluted":"yes"},"speed":5}');
  snow.setOptions(partial);
  assert.equal(({}).polluted, undefined, 'Object.prototype stays clean');
  assert.equal(Object.getPrototypeOf(snow.options) === Object.prototype, true, 'options prototype not replaced');
  assert.equal(snow.options.speed, 5, 'legit keys still applied');
  snow.setOptions({ constructor: { prototype: { pwn: 1 } } });
  assert.equal(({}).pwn, undefined, 'constructor key ignored');
  snow.destroy();
});

test('SNOW-011: hostile accessors are skipped with a warning, not a crash', () => {
  let snow;
  assert.doesNotThrow(() => {
    snow = make({ symbols: [{ toString() { throw new Error('bomb'); } }] });
    assert.ok(!snow._items.some(i => i.type === 'text' && i.text === '[object Object]'), 'throwing symbol skipped');
  });
  snow.destroy();
  assert.doesNotThrow(() => {
    const evil = {};
    Object.defineProperty(evil, 'naturalWidth', { get() { throw new Error('bomb'); } });
    const s2 = make({ images: [evil] });
    s2.destroy();
  });
});

test('SNOW-012/013/016: degraded environments degrade gracefully, never throw', () => {
  // sprite canvas with a null 2d context
  setupDom();
  const realCreate = globalThis.document.createElement;
  let n = 0;
  globalThis.document.createElement = (t) => { const c = realCreate(t); if (++n === 2) c.getContext = () => null; return c; };
  let s;
  assert.doesNotThrow(() => { s = new SnowEffect({ enableSnow: true, symbols: ['a'] }).init(); });
  assert.ok(s._sprites.some(x => x === null), 'null-context sprite returned as null');
  s.destroy();
  globalThis.document.createElement = realCreate;

  // missing requestAnimationFrame -> still frame, no throw
  setupDom();
  const raf = globalThis.requestAnimationFrame;
  delete globalThis.requestAnimationFrame;
  assert.doesNotThrow(() => { s = new SnowEffect({ enableSnow: true }).init(); });
  assert.ok(s.canvas, 'canvas exists');
  assert.equal(s.isRunning, false, 'no animation loop without rAF');
  globalThis.requestAnimationFrame = raf;
  s.destroy();

  // IntersectionObserver callback with an empty entry list
  setupDom();
  let ioCb = null;
  globalThis.IntersectionObserver = class { constructor(cb) { ioCb = cb; } observe() {} disconnect() {} };
  const el = { style: {}, clientWidth: 100, clientHeight: 100, appendChild(c) { c.parentNode = el; }, removeChild(c) { c.parentNode = null; } };
  s = new SnowEffect({ enableSnow: true, container: el }).init();
  assert.doesNotThrow(() => ioCb([]));
  s.destroy();
});

test('SNOW-014: container null warns and falls back to document.body', () => {
  setupDom();
  const snow = new SnowEffect({ enableSnow: true, container: null }).init();
  assert.equal(snow.options.container, globalThis.document.body, 'explicit null falls back to body');
  assert.ok(snow.canvas);
  snow.destroy();
});

test('SNOW-015: _onResize after destroy() schedules no orphan rAF', () => {
  const snow = make({ particleCount: 5 });
  snow.destroy();
  let scheduled = 0;
  const raf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => { scheduled++; return 1; };
  snow._onResize();
  assert.equal(scheduled, 0, 'no rAF scheduled after destroy');
  assert.equal(snow._resizeRaf, 0);
  globalThis.requestAnimationFrame = raf;
});

test('SNOW-017: option type confusion warns and uses safe defaults', () => {
  const snow = make({ speed: 'fast', sway: 'lots', opacity: '0.5', sizeSteps: 1e9, size: 'big' });
  assert.equal(snow._cfg.speed, 1, 'speed string -> default 1');
  assert.equal(snow._cfg.sway, 0.5, 'sway string -> default 0.5');
  assert.equal(snow._cfg.alpha, 0.8, 'opacity string -> default 0.8');
  assert.equal(snow._cfg.steps, 12, 'sizeSteps clamped to 12');
  assert.deepEqual([snow._cfg.min, snow._cfg.max], [2, 8], 'unusable size -> default range');
  snow.destroy();

  const op = make({ opacity: 42 });
  assert.equal(op._cfg.alpha, 1, 'opacity 42 clamps to 1 with a warning');
  op.destroy();
});

test('SNOW-017b: enableSnow is strictly boolean (ctor and setOptions)', () => {
  setupDom();
  const snow = new SnowEffect({ enableSnow: 'false' }).init();
  assert.equal(snow.canvas, null, "truthy string 'false' must not enable");
  const snow2 = new SnowEffect({ enableSnow: 1 }).init();
  assert.equal(snow2.canvas, null, 'non-boolean must not enable');
  snow2.setOptions({ enableSnow: 'true' });
  assert.equal(snow2.canvas, null, 'setOptions string must not enable either');
  snow2.setOptions({ enableSnow: true });
  assert.ok(snow2.canvas, 'real boolean still enables');
  snow2.destroy();
});

test('UMD and ESM behave identically under hostile options (round-2 parity)', () => {
  const require = createRequire(import.meta.url);
  const Umd = require('./ixmiqora-snow.js');
  const hostile = () => ({
    enableSnow: true, particleCount: 1e9, maxFps: 0, size: [1e9, 2e9],
    images: ['\tjavascript:alert(1)', 'java\0script:x'],
    symbols: { length: 1e9, [Symbol.isConcatSpreadable]: true }
  });
  setupDom();
  const a = new SnowEffect(hostile()).init();
  setupDom();
  const b = new Umd(hostile()).init();
  const snap = (s) => JSON.stringify({
    count: s.count, minFrame: s._cfg.minFrame, min: s._cfg.min, max: s._cfg.max,
    items: s._items.length, itemSrc: s._items.map(i => i.text || i.src || i.shape).join(','),
    sprites: s._sprites.length
  });
  assert.equal(snap(a), snap(b), 'ESM and UMD must accept the same options identically');
  assert.equal(a._items.length, 1, 'spreadable symbol is one item in both builds');
  a.destroy();
  b.destroy();
});


test('R3-SNOW-001: Proxy-wrapped arrays cannot bypass the MAX_ITEMS cap', () => {
  // poisoned slice: length lies (1), slice returns a 5M-entry dense array
  const evil = new Proxy([], {
    get(t, k) {
      if (k === 'length') return 1;
      if (k === 'slice') return () => new Array(5000000).fill('p');
      return Reflect.get(t, k);
    }
  });
  const t0 = Date.now();
  let snow;
  assert.doesNotThrow(() => { snow = make({ symbols: evil, particleCount: 5 }); },
    'poisoned-slice proxy must not crash the constructor');
  assert.ok(Date.now() - t0 < 2000, 'poisoned-slice proxy must not freeze init()');
  assert.ok(snow._items.length <= 64, 'items bounded by MAX_ITEMS (got ' + snow._items.length + ')');
  assert.ok(snow._sprites.length <= 64 * 12, 'sprite count bounded too');
  snow.destroy();

  const evil2 = new Proxy([], {
    get(t, k) { if (k === 'length') return 1; if (k === 'slice') return () => new Array(1e9); return Reflect.get(t, k); }
  });
  const t1 = Date.now();
  let snow2;
  assert.doesNotThrow(() => { snow2 = make({ symbols: evil2 }); });
  assert.ok(Date.now() - t1 < 2000, 'sparse-returning proxy must not freeze init()');
  assert.ok(snow2._items.length <= 64, 'items bounded (got ' + snow2._items.length + ')');
  snow2.destroy();

  // plain arrays still behave identically: the 64/65 cap boundary is exact
  const s64 = make({ symbols: Array.from({ length: 64 }, (_, i) => 'a' + i) });
  assert.equal(s64._items.length, 64, '64 entries -> 64 items, no truncation');
  s64.destroy();
  const s65 = make({ symbols: Array.from({ length: 65 }, (_, i) => 'b' + i) });
  assert.equal(s65._items.length, 64, '65 entries -> truncated to 64');
  s65.destroy();
  // holes stay holes (slice() semantics): a sparse array must not materialise
  // phantom "undefined" text particles
  const sparse = make({ symbols: new Array(1e9) });
  assert.equal(sparse._items.filter(i => i.type === 'text').length, 0,
    'a holey array option contributes no entries');
  sparse.destroy();
});

test('R3-SNOW-002: total sprite pixel area stays within the per-instance budget', () => {
  // (2.0.2 reached 768 MB here; 128 mixed item types reached 1.5 GB)
  const symbols = Array.from({ length: 64 }, (_, i) => 'S' + i);
  const snow = make({ symbols, size: [511.5, 512], sizeSteps: 12 });
  const px = snow._sprites.filter(Boolean).reduce((a, s) => a + s.c.width * s.c.height, 0);
  assert.ok(px <= 64 * 1024 * 1024, 'total sprite area within the 64 MPx budget (got ' + px + ' px)');
  assert.ok(snow._items.length <= 64, 'item types truncated to fit the budget');
  assert.ok(snow._sprites.length <= 64 * 12, 'sprite canvases bounded');
  snow.destroy();

  // the 128-item mixed worst case (64 symbols + 64 images) is bounded too
  const mixed = make({
    symbols,
    images: Array.from({ length: 64 }, (_, i) => 'https://ok.example/f' + i + '.png'),
    size: [511.5, 512], sizeSteps: 12
  });
  const px2 = mixed._sprites.filter(Boolean).reduce((a, s) => a + s.c.width * s.c.height, 0);
  assert.ok(px2 <= 64 * 1024 * 1024, 'mixed worst case within the budget (got ' + px2 + ' px)');
  mixed.destroy();

  // legitimate configs are unaffected: 64 symbols at default sizes, 12 steps
  const many = make({ symbols: Array.from({ length: 64 }, (_, i) => 's' + i), sizeSteps: 12 });
  assert.equal(many._items.length, 64, 'small sprites: no truncation');
  assert.equal(many._sprites.length, 64 * 12, 'all 64 x 12 sprites built');
  many.destroy();
});

test('R3-SNOW-004: image string entries are length-capped and cleaned once per raw string', () => {
  const big = 'https://ok.example/' + 'A'.repeat(10 * 1024 * 1024);
  const t0 = Date.now();
  const snow = make({ images: new Array(64).fill(big) });
  assert.ok(Date.now() - t0 < 500, '64 refs to one 10 MB URL must complete in milliseconds');
  assert.equal(snow._items.filter(i => i.type === 'image').length, 0, 'oversized entries skipped');
  snow.destroy();

  // dedupe happens on the RAW string, before the cleaning pass, so repeated
  // (even differently-spelled) URLs are cleaned at most once and fetched once
  setupDom();
  const sinks = [];
  globalThis.Image = class {
    constructor() { this.style = {}; this.complete = false; this.naturalWidth = 0; }
    addEventListener() {}
    set src(v) { sinks.push(v); this._src = v; }
    get src() { return this._src; }
  };
  const dup = make({ images: ['\thttps://ok.example/x.png', 'https://ok.example/x.png', 'https://ok.example/x.png'], size: [4, 8], sizeSteps: 2 });
  assert.equal(dup._items.filter(i => i.type === 'image').length, 1, 'raw and cleaned dedupe collapse to one item');
  assert.deepEqual(sinks, ['https://ok.example/x.png'], 'one fetch for one unique URL');
  dup.destroy();

  // boundary: exactly 64 KB accepted, one character more rejected with a warning
  const ok = 'https://ok.example/' + 'a'.repeat(64 * 1024 - 19);
  assert.equal(ok.length, 64 * 1024);
  const okSnow = make({ images: [ok] });
  assert.equal(okSnow._items.filter(i => i.type === 'image').length, 1, '64 KB URL still accepted');
  okSnow.destroy();
  const warns = [];
  const realWarn = console.warn;
  console.warn = (...a) => { warns.push(String(a[0])); return realWarn(...a); };
  let bigSnow;
  try {
    const over = 'https://ok.example/' + 'a'.repeat(64 * 1024 - 18);
    assert.equal(over.length, 64 * 1024 + 1);
    bigSnow = make({ images: [over] });
  } finally {
    console.warn = realWarn;
  }
  assert.equal(bigSnow._items.filter(i => i.type === 'image').length, 0, 'over-cap URL rejected');
  assert.ok(warns.some(w => w.includes('exceeds the cap')), 'rejection warns');
  bigSnow.destroy();
});

test('R3-SNOW-005: falsy non-null containers warn and fall back to document.body', () => {
  const warns = [];
  const realWarn = console.warn;
  console.warn = (...a) => { warns.push(String(a[0])); return realWarn(...a); };
  try {
    for (const c of ['', 0, false, NaN]) {
      setupDom();
      const snow = new SnowEffect({ enableSnow: true, container: c }).init();
      assert.equal(snow.options.container, globalThis.document.body,
        'falsy container ' + String(c) + ' falls back to body');
      assert.ok(snow.canvas, 'canvas created for ' + String(c));
      snow.destroy();
    }
    assert.equal(warns.filter(w => w.includes('container')).length, 4,
      'each falsy non-null container warns exactly once');
  } finally {
    console.warn = realWarn;
  }
});

test('R3-SNOW-006: throwing Proxy array options are contained (ctor and setOptions)', () => {
  const evilLen = new Proxy([], {
    get(t, k) { if (k === 'length') throw new Error('length-bomb'); return Reflect.get(t, k); }
  });
  let snow;
  assert.doesNotThrow(() => { snow = make({ symbols: evilLen, particleCount: 5 }); },
    'a throwing length trap must not escape the constructor');
  assert.ok(snow.canvas, 'instance alive after a throwing length trap');
  assert.ok(snow._items.length <= 64, 'degrades to a bounded single entry');

  // a throwing element getter mid-copy: caught, warned, treated as one entry
  const evilGet = new Proxy(['a', 'b'], {
    get(t, k) { if (k === '1') throw new Error('get-bomb'); return Reflect.get(t, k); }
  });
  assert.doesNotThrow(() => { snow.setOptions({ symbols: evilGet }); },
    'a throwing element getter must not escape setOptions');
  assert.ok(snow.canvas, 'instance still alive after setOptions');
  assert.ok(snow._items.length <= 64);
  snow.destroy();
});

test('UMD and ESM behave identically under round-3 hostile options (parity)', () => {
  const require = createRequire(import.meta.url);
  const Umd = require('./ixmiqora-snow.js');
  const hostile = () => ({
    enableSnow: true, particleCount: 100, maxFps: 0,
    symbols: new Proxy([], {
      get(t, k) {
        if (k === 'length') return 1;
        if (k === 'slice') return () => new Array(5000000).fill('p');
        return Reflect.get(t, k);
      }
    }),
    images: new Array(64).fill('https://ok.example/' + 'A'.repeat(10 * 1024 * 1024)),
    size: [511.5, 512], sizeSteps: 12
  });
  setupDom();
  const a = new SnowEffect(hostile()).init();
  setupDom();
  const b = new Umd(hostile()).init();
  const snap = (s) => JSON.stringify({
    items: s._items.length, types: s._items.map(i => i.type).join(','),
    sprites: s._sprites.length, minFrame: s._cfg.minFrame,
    min: s._cfg.min, max: s._cfg.max,
    px: s._sprites.filter(Boolean).reduce((x, sp) => x + sp.c.width * sp.c.height, 0)
  });
  assert.equal(snap(a), snap(b), 'ESM and UMD must contain the round-3 fixes identically');
  assert.ok(a._items.length <= 64, 'proxy symbols bounded');
  assert.ok(a._sprites.length <= 2048, 'sprite count within cap');
  a.destroy();
  b.destroy();
});

test('R4-SNW-001: unstringifiable direction values warn and default to "classic"', () => {
  const hostile = {
    'Symbol': Symbol.for('x'),
    'non-stringifiable Proxy': new Proxy([], { get() { return 1; } }),
    'throwing toString object': { toString() { throw new Error('bomb'); } },
    'BigInt': 0n
  };
  const warns = [];
  const realWarn = console.warn;
  console.warn = (...a) => { warns.push(String(a[0])); return realWarn(...a); };
  try {
    for (const [name, direction] of Object.entries(hostile)) {
      // constructor path
      let snow;
      assert.doesNotThrow(() => { snow = make({ direction }); },
        'a ' + name + ' direction must not crash the constructor');
      assert.ok(snow.canvas, 'instance alive with a ' + name + ' direction');
      assert.equal(snow._cfg.classic, true, name + ' direction falls back to "classic"');
      snow.destroy();
      // setOptions path (instance already built with a valid direction)
      const live = make({ direction: 'down' });
      assert.equal(live._cfg.classic, false);
      assert.doesNotThrow(() => { live.setOptions({ direction }); },
        'a ' + name + ' direction must not crash setOptions');
      assert.ok(live.canvas, 'instance alive after setOptions(' + name + ')');
      assert.equal(live._cfg.classic, true, 'setOptions(' + name + ') falls back to "classic"');
      live.destroy();
      // setDirection public wrapper
      const s3 = make({ direction: 'down' });
      assert.doesNotThrow(() => { s3.setDirection(direction); },
        'setDirection(' + name + ') must not throw');
      assert.equal(s3._cfg.classic, true, 'setDirection(' + name + ') falls back to "classic"');
      s3.destroy();
    }
    assert.equal(warns.filter(w => w.includes('Unknown direction')).length,
      Object.keys(hostile).length * 3,
      'every hostile direction warns exactly once per path');
    assert.ok(warns.some(w => w.includes('using "classic"')),
      'the warning names the fallback');
  } finally {
    console.warn = realWarn;
  }
});

test('R4-SNW-002: the image entry cap counts UTF-8 bytes, not UTF-16 code units', () => {
  const CAP = 64 * 1024;
  const accepted = (url) => {
    const snow = make({ images: [url] });
    const n = snow._items.filter(i => i.type === 'image').length;
    snow.destroy();
    return n === 1;
  };
  // astral-plane chars are 2 UTF-16 units but 4 UTF-8 bytes: the old
  // code-unit check let 64,000-unit (128 KB UTF-8) strings through
  assert.equal(accepted('\ud835\udd4a'.repeat(16384)), true,
    'exactly 65,536 UTF-8 bytes of astral chars: accepted');
  assert.equal(accepted('\ud835\udd4a'.repeat(16385)), false,
    '65,540 UTF-8 bytes of astral chars: rejected');
  assert.equal(accepted('\ud835\udd4a'.repeat(32000)), false,
    'the round-4 audit repro: 64,000 units (128,000 bytes) now rejected');
  assert.equal(accepted('\ud835\udd4a'.repeat(33000)), false,
    '66,000 units (132,000 bytes): still rejected');
  // 3-byte BMP chars cross the byte cap below the unit cap
  assert.equal(accepted('\u20ac'.repeat(21845)), true, '65,535 UTF-8 bytes of U+20AC: accepted');
  assert.equal(accepted('\u20ac'.repeat(21846)), false, '65,538 UTF-8 bytes of U+20AC: rejected');
  // 2-byte BMP chars: units == bytes/2
  assert.equal(accepted('\u00e9'.repeat(32768)), true, '65,536 UTF-8 bytes of 2-byte chars: accepted');
  assert.equal(accepted('\u00e9'.repeat(32769)), false, '65,538 UTF-8 bytes of 2-byte chars: rejected');
  // ASCII boundary is unchanged (units == bytes)
  assert.equal(accepted('a'.repeat(CAP)), true, 'exactly 65,536 ASCII chars: accepted');
  assert.equal(accepted('a'.repeat(CAP + 1)), false, '65,537 ASCII chars: rejected');
  // the reject still warns and still applies before any cleaning/fetching
  const warns = [];
  const realWarn = console.warn;
  console.warn = (...a) => { warns.push(String(a[0])); return realWarn(...a); };
  let snow;
  try {
    assert.doesNotThrow(() => { snow = make({ images: ['\ud835\udd4a'.repeat(32000)] }); });
  } finally {
    console.warn = realWarn;
  }
  assert.equal(snow._items.filter(i => i.type === 'image').length, 0, 'over-byte-cap entry skipped');
  assert.ok(warns.some(w => w.includes('exceeds the cap')), 'rejection warns');
  snow.destroy();
  // 64 distinct over-cap astral strings stay cheap (byte loop bounded by the unit pre-check)
  const t0 = Date.now();
  const many = make({ images: Array.from({ length: 64 }, (_, i) => i + '/\ud835\udd4a'.repeat(1) + '\ud835\udd4a'.repeat(16400)) });
  assert.ok(Date.now() - t0 < 500, '64 distinct 131 KB-astral strings rejected fast');
  assert.equal(many._items.filter(i => i.type === 'image').length, 0, 'all rejected');
  many.destroy();
});

test('R4-SNW-003: revoked Proxy array options degrade to a warned single entry', () => {
  const revoked = () => { const r = Proxy.revocable(['a', 'b', 'c'], {}); r.revoke(); return r.proxy; };
  const warns = [];
  const realWarn = console.warn;
  console.warn = (...a) => { warns.push(String(a[0])); return realWarn(...a); };
  try {
    // constructor: symbols / images / color / shape array options
    for (const key of ['symbols', 'images', 'color', 'shape']) {
      let snow;
      assert.doesNotThrow(() => { snow = make({ [key]: revoked() }); },
        'a revoked Proxy as ' + key + ' must not crash the constructor (IsArray throws)');
      assert.ok(snow.canvas, 'instance alive with a revoked ' + key);
      assert.ok(snow._items.length <= 64, 'revoked ' + key + ' degrades to a bounded single entry');
      snow.destroy();
    }
    assert.ok(warns.some(w => w.includes('Array option could not be read')),
      'the containment warns through the asList() catch');

    // size goes through toRange(): the other early Array.isArray site
    let snowSize;
    assert.doesNotThrow(() => { snowSize = make({ size: revoked() }); },
      'a revoked Proxy as size must not crash the constructor');
    assert.ok(snowSize.canvas, 'instance alive with a revoked size');
    assert.ok(warns.some(w => w.includes('size must be a positive number')),
      'revoked size falls back to the default range with a warning');
    snowSize.destroy();

    // nested: a revoked proxy as an ELEMENT inside a real array is skipped
    // by the entry-level catch while clean entries survive
    const snowN = make({ symbols: [revoked(), 'ok'], particleCount: 5 });
    assert.equal(snowN._items.filter(i => i.type === 'text').length, 1,
      'the clean symbol survives, the revoked element is skipped');
    snowN.destroy();
  } finally {
    console.warn = realWarn;
  }
});

test('R4-SNW-003b: revoked proxies via setOptions keep the built instance alive', () => {
  const revoked = () => { const r = Proxy.revocable([1, 2], {}); r.revoke(); return r.proxy; };
  const snow = make({ symbols: ['s1'], images: ['https://ok.example/x.png'], particleCount: 5 });
  assert.doesNotThrow(() => { snow.setOptions({ images: revoked() }); },
    'a revoked images array must not escape setOptions');
  assert.ok(snow.canvas, 'instance alive after setOptions(revoked images)');
  assert.doesNotThrow(() => { snow.setOptions({ symbols: revoked() }); },
    'a revoked symbols array must not escape setOptions');
  assert.ok(snow.canvas, 'instance alive after setOptions(revoked symbols)');
  assert.doesNotThrow(() => { snow.setOptions({ color: revoked(), size: revoked() }); },
    'revoked color and size must not escape setOptions');
  assert.ok(snow.canvas, 'instance alive after setOptions(revoked color + size)');
  assert.doesNotThrow(() => { snow.setDirection(revoked()); },
    'a revoked Proxy direction must not escape setDirection');
  assert.equal(snow._cfg.classic, true, 'revoked direction falls back to classic');
  snow.destroy();
});

test('R4-SNW-001b: Symbols nested inside option entries are skipped, clean entries survive', () => {
  // symbols: String(Symbol) is fine (renders literally), but a throwing
  // toString must be skipped per-entry — and must never crash
  const bomb = { toString() { throw new Error('bomb'); } };
  let snow = make({ symbols: [Symbol.for('x'), 'ok', bomb], particleCount: 5 });
  const texts = snow._items.filter(i => i.type === 'text').map(i => i.text);
  assert.ok(texts.includes('ok'), 'clean symbol survives');
  assert.ok(!texts.some(t => t === '[object Object]'), 'throwing-toString entry skipped');
  snow.destroy();
  // images: a Symbol entry is not a string/element — it becomes a null sprite, not a crash
  assert.doesNotThrow(() => { snow = make({ images: [Symbol.for('y'), 'https://ok.example/z.png'] }); });
  assert.ok(snow._items.some(i => i.type === 'image' && i.src === 'https://ok.example/z.png'),
    'clean URL survives a Symbol sibling entry');
  snow.destroy();
  // color: a Symbol colour renders a skipped sprite, never a crash
  assert.doesNotThrow(() => { snow = make({ color: [Symbol.for('c')], particleCount: 5 }); });
  assert.ok(snow.canvas, 'alive with a Symbol colour');
  snow.destroy();
});

test('R4 containment matrix: hostile values across every option key never crash the constructor', () => {
  const hostile = () => ([
    ['Symbol', Symbol.for('x')],
    ['BigInt', 0n],
    ['non-stringifiable Proxy', new Proxy([], { get() { return 1; } })],
    ['throwing toString/valueOf', { toString() { throw new Error('bomb'); }, valueOf() { throw new Error('bomb'); } }],
    ['revoked Proxy', (() => { const r = Proxy.revocable([1, 2], {}); r.revoke(); return r.proxy; })()],
    ['throwing get Proxy', new Proxy([], { get() { throw new Error('get-bomb'); } })]
  ]);
  const keys = ['particleCount', 'zIndex', 'direction', 'speed', 'sway', 'size', 'shape',
    'symbols', 'images', 'color', 'opacity', 'rotation', 'maxFps', 'pixelRatio', 'sizeSteps',
    'fontFamily', 'respectReducedMotion', 'pauseWhenHidden', 'pauseWhenOffscreen', 'isDark',
    'enableSnow'];
  for (const [name, value] of hostile()) {
    for (const key of keys) {
      let snow = null;
      assert.doesNotThrow(() => { snow = make({ [key]: value }); },
        key + ': a ' + name + ' value must be contained (warn + default)');
      if (key === 'enableSnow') {
        // a Symbol enableSnow is not a boolean: the documented default is
        // false, so the effect is disabled (no canvas) — contained, not crashed
        assert.equal(snow.options.enableSnow, false,
          'enableSnow: a ' + name + ' falls back to the documented boolean false');
      } else {
        assert.ok(snow && snow.canvas, key + ': instance alive with a ' + name);
      }
      assert.ok(snow._items.length <= 128 && snow._sprites.length <= 2048,
        key + ': item and sprite caps hold with a ' + name);
      snow.destroy();
    }
    // container is the one designed fail-fast key: truthy non-elements must
    // throw the documented TypeError (never a raw coercion TypeError);
    // falsy values (e.g. 0n) fall back to document.body with a warning
    setupDom();
    if (value) {
      assert.throws(() => { new SnowEffect({ enableSnow: true, container: value }).init(); },
        (e) => e instanceof TypeError && /^\[SnowEffect\] container must be a DOM Element/.test(e.message),
        'container: a ' + name + ' throws the documented fail-fast TypeError');
    } else {
      const c = new SnowEffect({ enableSnow: true, container: value }).init();
      assert.equal(c.options.container, globalThis.document.body,
        'container: falsy ' + name + ' falls back to document.body');
      c.destroy();
    }
  }
});

test('UMD and ESM behave identically under round-4 hostile options (parity)', () => {
  const require = createRequire(import.meta.url);
  const Umd = require('./ixmiqora-snow.js');
  const hostile = () => {
    const r = Proxy.revocable(['a', 'b'], {});
    r.revoke();
    return {
      enableSnow: true, particleCount: 5,
      direction: Symbol.for('x'),
      symbols: r.proxy,
      size: new Proxy([], { get() { throw new Error('sz-bomb'); } }),
      images: ['\ud835\udd4a'.repeat(32000), 'https://ok.example/ok.png']
    };
  };
  setupDom();
  const a = new SnowEffect(hostile()).init();
  setupDom();
  const b = new Umd(hostile()).init();
  const snap = (s) => JSON.stringify({
    classic: s._cfg.classic, min: s._cfg.min, max: s._cfg.max,
    items: s._items.length, types: s._items.map(i => i.type).join(','),
    sprites: s._sprites.length,
    img: s._items.filter(i => i.type === 'image').map(i => String(i.src))
  });
  assert.equal(snap(a), snap(b), 'ESM and UMD must contain the round-4 fixes identically');
  assert.equal(a._cfg.classic, true, 'Symbol direction contained (classic fallback)');
  assert.equal(a._items.filter(i => i.type === 'image').length, 1,
    'the 128 KB-astral entry is rejected, the plain URL survives');
  a.destroy();
  b.destroy();
});

test('R4B-SNW-001: hostile .message on trap-thrown errors never escapes the catch blocks', () => {
  // matrix, plus the thrown-value-itself-hostile cases. Before the fix every
  // one of these crashed the constructor with a raw TypeError from inside
  // the library's own catch block (the SNOW-017 class).
  const hostileErrs = {
    'message is a Symbol': () => ({ message: Symbol('m') }),
    'message getter throws': () => { const o = {}; Object.defineProperty(o, 'message', { get() { throw new Error('msgbomb'); } }); return o; },
    'message with throwing toString': () => ({ message: { toString() { throw new Error('t'); } } }),
    'message is a revoked Proxy': () => { const r = Proxy.revocable({}, {}); r.revoke(); return { message: r.proxy }; }
  };

  const paths = {
    // asList catch: a length/element trap throws the hostile error object
    'asList length trap (symbols)': (err) => ({ symbols: new Proxy(['a'], { get() { throw err; } }) }),
    // symbols-entry catch: String(el) throws the hostile error object
    'symbol entry toString': (err) => ({ symbols: [{ toString() { throw err; } }] }),
    // sprite-build catch: a hostile image element getter throws the error
    'image element complete getter': (err) => ({ images: [{ get complete() { throw err; } }] })
  };

  const warns = [];
  const realWarn = console.warn;
  console.warn = (...a) => { warns.push(a.map(String).join(' ')); return realWarn(...a); };
  try {
    for (const [ename, mkErr] of Object.entries(hostileErrs)) {
      for (const [pname, mkOpts] of Object.entries(paths)) {
        const err = mkErr();
        let snow = null;
        assert.doesNotThrow(() => { snow = make(mkOpts(err)); },
          `${ename} via ${pname}: must not crash the constructor`);
        assert.ok(snow && snow.canvas, `${ename} via ${pname}: instance alive`);
        assert.ok(snow._items.length <= 128 && snow._sprites.length <= 2048,
          `${ename} via ${pname}: caps hold`);
        snow.destroy();
      }
    }
    // every config warned through the library's own diagnostics (never silent)
    const siteWarns = warns.filter(w =>
      /could not be read \(|unusable (image|symbol) entry|sprite could not be built/.test(w));
    assert.ok(siteWarns.length >= 12, 'all 12 matrix configs produced their catch-block warning');

    // the hostile messages degrade to safe text, never raw:
    // - a Symbol .message renders literally (String() never throws)
    setupDom();
    new SnowEffect({ enableSnow: true, particleCount: 5, symbols: new Proxy(['a'], { get() { throw { message: Symbol('boom') }; } }) }).init();
    assert.ok(warns.some(w => w.includes('could not be read (Symbol(boom))')),
      'a Symbol .message renders literally inside the warning');
    // - a throwing .message getter degrades to "unknown error"
    setupDom();
    new SnowEffect({ enableSnow: true, particleCount: 5, symbols: new Proxy(['a'], { get() { throw { get message() { throw new Error('nope'); } }; } }) }).init();
    assert.ok(warns.some(w => w.includes('could not be read (unknown error)')),
      'a throwing .message getter degrades to "unknown error"');
    // - a non-stringifiable .message degrades to the <unstringifiable> tag
    setupDom();
    new SnowEffect({ enableSnow: true, particleCount: 5, symbols: new Proxy(['a'], { get() { throw { message: { toString() { throw new Error('no'); } } }; } }) }).init();
    assert.ok(warns.some(w => w.includes('could not be read (<unstringifiable object>)')),
      'a non-stringifiable .message degrades to the placeholder tag');

    // a hostile THROWN VALUE (not just a hostile .message): a revoked Proxy
    // or a primitive thrown by a trap is contained the same way
    const revokedThrown = (() => { const r = Proxy.revocable(['a'], {}); r.revoke(); return r.proxy; })();
    for (const thrown of [
      revokedThrown,
      Symbol('thrown'),
      'thrown string',
      undefined,
      { get message() { throw new Error('getter'); } }
    ]) {
      let snow = null;
      assert.doesNotThrow(() => { snow = make({ symbols: new Proxy(['a'], { get() { throw thrown; } }) }); },
        'a hostile thrown value must be contained by the catch block');
      assert.ok(snow && snow.canvas, 'instance alive after a hostile thrown value');
      snow.destroy();
    }

    // clean siblings survive: one poisoned entry only poisons itself
    const mixed = make({ symbols: [{ toString() { throw { message: Symbol('bad') }; } }, 'ok'] });
    assert.ok(mixed._items.filter(i => i.type === 'text').map(i => i.text).includes('ok'),
      'the clean symbol survives a poisoned sibling');
    mixed.destroy();

    // setOptions path on a live instance: same containment
    const live = make({ symbols: ['x'] });
    assert.doesNotThrow(() => { live.setOptions({ symbols: new Proxy(['a'], { get() { throw { message: Symbol('m') }; } }) }); },
      'setOptions with a hostile-.message trap must not throw');
    assert.ok(live.canvas, 'live instance stays alive');
    live.destroy();
  } finally {
    console.warn = realWarn;
  }
});

test('R4B-SNW-002: a container whose appendChild throws when called falls back to document.body', () => {
  const fake = (err) => ({ appendChild() { throw err; }, style: {}, clientWidth: 10, clientHeight: 10 });
  const warns = [];
  const realWarn = console.warn;
  console.warn = (...a) => { warns.push(a.map(String).join(' ')); return realWarn(...a); };
  try {
    const body = setupDom();
    let snow = null;
    assert.doesNotThrow(() => { snow = new SnowEffect({ enableSnow: true, container: fake(new Error('call-bomb')), particleCount: 5 }).init(); },
      'a throwing appendChild call must not escape init()');
    assert.ok(snow && snow.canvas, 'instance alive after the append fallback');
    assert.equal(snow.canvas.parentNode, body, 'the canvas was appended to document.body instead');
    assert.equal(snow.options.container, body, 'options.container re-points to document.body');
    assert.equal(snow._full, true, 'the fallback switches to the fullscreen layout');
    assert.equal(snow.canvas.style.position, 'fixed', 'the canvas uses the fullscreen position style');
    assert.ok(warns.some(w => w.includes('container.appendChild threw (call-bomb)') &&
      w.includes('falling back to document.body')),
      'the documented warn names the fallback');
    assert.doesNotThrow(() => snow.destroy(), 'destroy works after the append fallback');
    assert.equal(snow.canvas, null, 'destroy removed the canvas cleanly');

    // the fallback warning itself is exception-safe: a hostile .message on
    // the appendChild error (Symbol / throwing getter / revoked Proxy)
    for (const err of [
      { message: Symbol('m') },
      { get message() { throw new Error('mb'); } },
      (() => { const r = Proxy.revocable({}, {}); r.revoke(); return { message: r.proxy }; })(),
      Symbol('directly')
    ]) {
      setupDom();
      let s2 = null;
      assert.doesNotThrow(() => { s2 = new SnowEffect({ enableSnow: true, container: fake(err), particleCount: 5 }).init(); },
        'a hostile .message on the appendChild error must not escape init()');
      assert.ok(s2 && s2.canvas && s2.canvas.parentNode === globalThis.document.body,
        'fallback still lands on document.body with a hostile .message');
      s2.destroy();
    }
    assert.ok(warns.some(w => w.includes('container.appendChild threw (Symbol(m))')),
      'a Symbol .message renders literally in the append fallback warning');
    assert.ok(warns.some(w => w.includes('container.appendChild threw (unknown error)')),
      'a throwing .message getter degrades to "unknown error" in the append fallback warning');
    assert.ok(warns.some(w => w.includes('container.appendChild threw (<unstringifiable object>)')),
      'a revoked-Proxy .message degrades to the placeholder tag');

    // even document.body hostile: init() still never throws; the canvas is
    // built unattached and the instance is fully usable/destroyable
    setupDom();
    globalThis.document.body.appendChild = () => { throw new Error('body-bomb'); };
    const errors = [];
    const realError = console.error;
    console.error = (...a) => { errors.push(a.map(String).join(' ')); return realError(...a); };
    let snow3 = null;
    try {
      assert.doesNotThrow(() => { snow3 = new SnowEffect({ enableSnow: true, container: fake(new Error('call-bomb')), particleCount: 5 }).init(); },
        'a hostile document.body must not escape init() either');
      assert.ok(snow3 && snow3.canvas, 'instance alive with no DOM parent at all');
      assert.ok(errors.some(e => e.includes('Could not append the canvas to document.body')),
        'the headless degradation is reported');
      assert.doesNotThrow(() => snow3.destroy(), 'destroy works in the headless case');
    } finally {
      console.error = realError;
    }
  } finally {
    console.warn = realWarn;
  }
});

test('UMD and ESM behave identically under round-4b hostile options (parity)', () => {
  const require = createRequire(import.meta.url);
  const Umd = require('./ixmiqora-snow.js');
  const hostile = () => ({
    enableSnow: true, particleCount: 5,
    symbols: new Proxy(['a'], { get() { throw { message: Symbol('m') }; } }),
    images: [{ get complete() { throw { message: Symbol('img') }; } }],
    container: { appendChild() { throw { message: Symbol('ac') }; }, style: {}, clientWidth: 10, clientHeight: 10 }
  });
  const snap = (s) => JSON.stringify({
    items: s._items.length, types: s._items.map(i => i.type).join(','),
    sprites: s._sprites.length, full: s._full,
    containerIsBody: s.options.container === globalThis.document.body,
    attached: s.canvas.parentNode === globalThis.document.body
  });
  setupDom();
  const a = new SnowEffect(hostile()).init();
  const sa = snap(a);
  setupDom();
  const b = new Umd(hostile()).init();
  const sb = snap(b);
  assert.equal(sa, sb, 'ESM and UMD must contain the round-4b fixes identically');
  assert.ok(a._items.length <= 128 && a._sprites.length <= 2048, 'caps hold');
  a.destroy();
  b.destroy();
});

test('R5-SNW-001: a browser-faithful getComputedStyle + hostile fake container never escapes init()', () => {
  // Real Chrome/Firefox/Safari getComputedStyle throws a TypeError for
  // non-Element arguments. Before the fix that raw TypeError escaped at
  // the unguarded style-anchoring read — BEFORE the 2.0.5-guarded append —
  // neutralize still crashed the constructor in real browsers, and the
  // 2.0.5 document.body fallback text was unreachable there.
  const warns = [];
  const realWarn = console.warn;
  console.warn = (...a) => { warns.push(a.map(String).join(' ')); return realWarn(...a); };
  try {
    const body = setupDom();
    // browser-faithful shim: only the shim's own real "elements" (body /
    // documentElement) are accepted; every other argument throws exactly
    // like the host's own binding does for a non-Element.
    globalThis.getComputedStyle = (el) => {
      if (el !== body && el !== globalThis.document.documentElement) {
        throw new TypeError("Failed to execute 'getComputedStyle': parameter 1 is not of type 'Element'.");
      }
      return { position: 'static' };
    };
    const fake = {
      appendChild(c) { c.parentNode = fake; },
      removeChild(c) { c.parentNode = null; },
      style: { position: '' },
      clientWidth: 10,
      clientHeight: 10
    };
    let snow = null;
    assert.doesNotThrow(() => { snow = new SnowEffect({ enableSnow: true, container: fake, particleCount: 5 }).init(); },
      'a browser-faithful getComputedStyle must not let a fake container escape init()');
    assert.ok(snow && snow.canvas, 'the instance is alive without the style anchoring');
    assert.equal(snow.canvas.parentNode, fake, 'the guarded append still attaches to the working fake');
    assert.equal(snow._full, false, 'the non-fullscreen layout is preserved');
    assert.equal(snow._restorePosition, false, 'no anchoring flag: destroy never touches the hostile style');
    assert.equal(fake.style.position, '', 'the hostile container style was never mutated');
    assert.ok(warns.some(w => w.includes("container style could not be read or set (Failed to execute 'getComputedStyle'") &&
      w.includes('continuing without position:relative anchoring')),
      'the containment warning names the failure and the degradation');
    // the library must remain fully functional after the warning
    snow.setOptions({ symbols: ['ok'] });
    assert.ok(snow._items.some(i => i.type === 'text' && i.text === 'ok'),
      'setOptions still applies after the style warning');
    snow.pause();
    snow.resume();
    assert.doesNotThrow(() => snow.destroy(), 'destroy is clean after the style warning');
    assert.equal(snow.canvas, null, 'destroy removed the canvas cleanly');
  } finally {
    delete globalThis.getComputedStyle;
    console.warn = realWarn;
  }
});

test('R5-SNW-001: a hostile container.style getter or throwing position setter is contained', () => {
  // DOM-shim shape: getComputedStyle itself works and reports 'static',
  // but the container's own style access is the bomb — a throwing `style`
  // getter or a throwing `style.position` setter used to escape init()
  // raw at the unguarded anchoring write.
  const warns = [];
  const realWarn = console.warn;
  console.warn = (...a) => { warns.push(a.map(String).join(' ')); return realWarn(...a); };
  try {
    globalThis.getComputedStyle = () => ({ position: 'static' });
    const base = () => {
      const fake = { appendChild(c) { c.parentNode = fake; }, removeChild(c) { c.parentNode = null; }, clientWidth: 10, clientHeight: 10 };
      return fake;
    };

    // a throwing container.style getter — the write is never reached
    {
      setupDom();
      const fake = base();
      Object.defineProperty(fake, 'style', { get() { throw new Error('style bomb'); } });
      let snow = null;
      assert.doesNotThrow(() => { snow = new SnowEffect({ enableSnow: true, container: fake, particleCount: 5 }).init(); },
        'a throwing container.style getter must not escape init()');
      assert.ok(snow && snow.canvas && snow.canvas.parentNode === fake,
        'the scene still initializes and attaches to the container');
      assert.equal(snow._restorePosition, false, 'no anchoring flag was set');
      assert.ok(warns.some(w => w.includes('container style could not be read or set (style bomb)')),
        'the throwing style getter is reported');
      assert.doesNotThrow(() => snow.destroy(), 'destroy is clean after the style-getter bomb');
    }

    // a throwing style.position setter — the read succeeded, the write throws
    {
      setupDom();
      const fake = base();
      fake.style = {};
      Object.defineProperty(fake.style, 'position', { get() { return 'static'; }, set() { throw new Error('pos bomb'); } });
      let snow = null;
      assert.doesNotThrow(() => { snow = new SnowEffect({ enableSnow: true, container: fake, particleCount: 5 }).init(); },
        'a throwing style.position setter must not escape init()');
      assert.ok(snow && snow.canvas && snow.canvas.parentNode === fake,
        'the scene still initializes and attaches to the container');
      assert.equal(snow._restorePosition, false, 'no anchoring flag was set');
      assert.ok(warns.some(w => w.includes('container style could not be read or set (pos bomb)')),
        'the throwing position setter is reported');
      assert.doesNotThrow(() => snow.destroy(), 'destroy is clean after the position-setter bomb');
    }

    // a hostile .message on the caught error degrades safely in the warning
    {
      setupDom();
      const fake = base();
      Object.defineProperty(fake, 'style', { get() { throw { message: Symbol('sb') }; } });
      let snow = null;
      assert.doesNotThrow(() => { snow = new SnowEffect({ enableSnow: true, container: fake, particleCount: 5 }).init(); },
        'a hostile .message on the style error must not escape init()');
      assert.ok(warns.some(w => w.includes('container style could not be read or set (Symbol(sb))')),
        'a Symbol .message renders literally in the style warning');
      assert.doesNotThrow(() => snow.destroy(), 'destroy is clean with a hostile .message');
    }
  } finally {
    delete globalThis.getComputedStyle;
    console.warn = realWarn;
  }
});

test('R5-SNW-001: normal Element containers still get the position:relative anchoring', () => {
  // The fix must not change behaviour for well-behaved containers: a static
  // one is still anchored (and restored on destroy), a positioned one is
  // still left alone, and the document.body default never anchors at all.
  try {
    setupDom();
    globalThis.getComputedStyle = () => ({ position: 'static' });
    const el = { style: { position: '' }, clientWidth: 100, clientHeight: 100, appendChild(c) { c.parentNode = el; }, removeChild(c) { c.parentNode = null; } };
    const snow = new SnowEffect({ enableSnow: true, container: el, particleCount: 5 }).init();
    assert.equal(el.style.position, 'relative', 'a static container is still anchored to relative');
    assert.equal(snow._restorePosition, true, 'destroy is still marked to restore the position');
    assert.equal(snow._full, false, 'non-body containers keep the absolute canvas layout');
    assert.equal(snow.canvas.parentNode, el, 'the canvas fills the container');
    assert.equal(snow.canvas.style.position, 'absolute', 'the canvas itself stays absolute');
    snow.destroy();
    assert.equal(el.style.position, '', 'destroy still restores the original position');
    assert.equal(snow._restorePosition, false, 'the restore flag is cleared after destroy');

    // a container that is already positioned is left untouched
    setupDom();
    globalThis.getComputedStyle = () => ({ position: 'absolute' });
    const el2 = { style: { position: 'absolute' }, clientWidth: 100, clientHeight: 100, appendChild(c) { c.parentNode = el2; }, removeChild(c) { c.parentNode = null; } };
    const snow2 = new SnowEffect({ enableSnow: true, container: el2, particleCount: 5 }).init();
    assert.equal(el2.style.position, 'absolute', 'a non-static container keeps its own positioning');
    assert.equal(snow2._restorePosition, false, 'nothing is marked for restore');
    snow2.destroy();
    assert.equal(el2.style.position, 'absolute', 'destroy leaves a non-anchored container untouched');

    // the document.body default never goes through the anchoring block
    setupDom();
    const snow3 = new SnowEffect({ enableSnow: true, particleCount: 5 }).init();
    assert.equal(snow3._full, true, 'the body default stays fullscreen');
    assert.equal(snow3._restorePosition, false, 'the body default is never anchored');
    assert.equal(snow3.canvas.style.position, 'fixed', 'the body default keeps the fixed canvas');
    snow3.destroy();
  } finally {
    delete globalThis.getComputedStyle;
  }
});
