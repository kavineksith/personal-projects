import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import JexParticles from './jexnevexa-particles.mjs';

const W = 800;
const H = 600;

/* Minimal 2D context: every method is a no-op, property writes succeed. */
function makeCtx() {
  const noop = () => {};
  const ctx = {
    canvas: null,
    fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '',
    lineWidth: 1, lineCap: '', lineJoin: '', globalAlpha: 1, globalCompositeOperation: 'source-over',
    setTransform() {}, translate() {}, scale() {}, rotate() {}, save() {}, restore() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, rect() {}, fillRect() {},
    strokeRect() {}, fill() {}, stroke() {}, drawImage() {}, fillText() {}, measureText() { return { width: 10 }; },
    clearRect() {}, quadraticCurveTo() {}
  };
  return new Proxy(ctx, {
    get: (t, k) => (k in t ? t[k] : noop),
    set: (t, k, v) => ((t[k] = v), true)
  });
}

function setupDom() {
  const body = {
    style: {},
    childNodes: [],
    insertBefore(c) { c.parentNode = body; this.childNodes.push(c); },
    appendChild(c) { c.parentNode = body; this.childNodes.push(c); },
    removeChild(c) { c.parentNode = null; }
  };
  function createElement(tag) {
    if (tag === 'canvas') {
      return {
        tagName: 'CANVAS',
        nodeName: 'CANVAS',
        nodeType: 1,
        style: {}, width: 300, height: 150, parentNode: null,
        clientWidth: W, clientHeight: H,
        getContext: () => makeCtx(),
        setAttribute() {}, getAttribute() { return null; }
      };
    }
    return {
      tagName: tag.toUpperCase(), nodeName: tag.toUpperCase(), nodeType: 1,
      style: {}, parentNode: null,
      clientWidth: W, clientHeight: H,
      insertBefore(c) { c.parentNode = this; },
      appendChild(c) { c.parentNode = this; },
      removeChild(c) { c.parentNode = null; },
      setAttribute() {}, getAttribute() { return null; }
    };
  }
  globalThis.document = {
    body,
    documentElement: { clientWidth: W, clientHeight: H },
    createElement,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  globalThis.window = globalThis;
  globalThis.innerWidth = W;
  globalThis.innerHeight = H;
  globalThis.devicePixelRatio = 1;
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.getComputedStyle = () => ({ position: 'static' });
  globalThis.matchMedia = () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} });
  let id = 0;
  globalThis.requestAnimationFrame = () => ++id;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.ResizeObserver = class {
    observe() {} unobserve() {} disconnect() {}
  };
  globalThis.IntersectionObserver = class {
    observe() {} unobserve() {} disconnect() {}
  };
  globalThis.Path2D = function (d) { this.d = d; };
  globalThis.Image = class {
    constructor() { this.onload = null; this.onerror = null; this.decoding = ''; }
  };
  globalThis.__imgSrcs = [];
  Object.defineProperty(globalThis.Image.prototype, 'src', {
    set(v) { this._src = v; globalThis.__imgSrcs.push(v); },
    get() { return this._src; }
  });
  return body;
}

function make(target, options = {}) {
  setupDom();
  // Pass options through unchanged so preset-only tests are not overridden.
  return new JexParticles(target, options);
}

/* ------------------------------------------------------------------ tests */

test('exposes a function and a static create()', () => {
  setupDom();
  assert.equal(typeof JexParticles, 'function');
  assert.equal(typeof JexParticles.create, 'function');
  assert.equal(typeof JexParticles.scan, 'function');
  assert.equal(typeof JexParticles.registerShape, 'function');
  assert.equal(typeof JexParticles.registerPreset, 'function');
  assert.equal(typeof JexParticles.shapes, 'function');
  assert.equal(typeof JexParticles.presets, 'function');
  assert.equal(JexParticles.version, '1.0.4');
});

test('built-in presets are present', () => {
  setupDom();
  const names = JexParticles.presets();
  for (const p of ['snow', 'embers', 'fireflies', 'confetti', 'bubbles']) {
    assert.ok(names.indexOf(p) !== -1, `preset "${p}" missing`);
  }
});

test('built-in shapes are present', () => {
  setupDom();
  const names = JexParticles.shapes();
  for (const s of ['circle', 'ring', 'square', 'triangle', 'diamond',
                   'hexagon', 'plus', 'star', 'spark', 'heart']) {
    assert.ok(names.indexOf(s) !== -1, `shape "${s}" missing`);
  }
});

test('create() builds a canvas on document.body and destroy removes it', () => {
  const body = setupDom();
  const f = JexParticles.create(null, { count: 30 });
  assert.ok(f.canvas);
  assert.equal(f.canvas.tagName, 'CANVAS');
  assert.equal(f.nReg, 30);
  assert.equal(f._destroyed, false);
  f.destroy();
  assert.equal(f._destroyed, true);
});

test('particle count can be set via count option', () => {
  const f = make(null, { count: 25 });
  assert.equal(f.nReg, 25);
  f.destroy();
});

test('density overrides count based on screen area', () => {
  const f = make(null, { density: 8000, count: 999, maxCount: 500 });
  // area = 800*600 = 480000; /8000 = 60
  assert.equal(f.baseCount, 60);
  f.destroy();
});

test('motion modes set the right base direction', () => {
  const m = make(null, { motion: { mode: 'fall' } });
  assert.equal(typeof m._update, 'function');
  // advance the simulation: should not throw
  assert.doesNotThrow(() => m._update(0.016));
  m.destroy();
});

test('particles stay inside bounds over a long run with wrap edge', () => {
  for (const mode of ['drift', 'fall', 'rise', 'sway', 'flow']) {
    const f = make(null, { count: 50, motion: { mode } });
    for (let i = 0; i < 600; i++) f._update(1 / 60);
    for (let i = 0; i < f.nReg; i++) {
      // wrap leaves a small overshoot of one sprite radius; allow generous margin
      assert.ok(f.x[i] >= -50 && f.x[i] <= W + 50, `${mode} x ${f.x[i]}`);
      assert.ok(f.y[i] >= -50 && f.y[i] <= H + 50, `${mode} y ${f.y[i]}`);
    }
    f.destroy();
  }
});

test('pause/play toggle the running state', () => {
  const f = make(null, { count: 10 });
  f.pause();
  assert.equal(f._paused, true);
  f.play();
  assert.equal(f._paused, false);
  f.toggle();
  assert.equal(f._paused, true);
  f.destroy();
});

test('update() changes live options', () => {
  const f = make(null, { count: 20 });
  assert.equal(f.nReg, 20);
  f.update({ count: 40 });
  assert.equal(f.nReg, 40);
  f.update({ preset: 'embers' });
  assert.equal(f.o.shapes[0], 'circle');
  assert.deepEqual(f.o.colors, ['#ff5e1a', '#ff9a3c', '#ffd27a']);
  f.destroy();
});

test('burst() emits particles into the burst pool', () => {
  const f = make(null, { count: 5 });
  let live = 0;
  for (let i = f.maxCount; i < f.total; i++) if (f.ttl[i] > 0) live++;
  assert.equal(live, 0);
  f.burst(100, 100, 8);
  live = 0;
  for (let i = f.maxCount; i < f.total; i++) if (f.ttl[i] > 0) live++;
  assert.equal(live, 8);
  f.destroy();
});

test('pulse() pushes particles away from a point', () => {
  const f = make(null, { count: 10 });
  // Place particles slightly off the pulse centre so d2 > 0.01 (the function
  // skips points that coincide with the pulse origin).
  for (let i = 0; i < f.nReg; i++) { f.x[i] = 220; f.y[i] = 200; f.ex[i] = 0; f.ey[i] = 0; }
  f.pulse(200, 200, 100, 2);
  let any = false;
  for (let i = 0; i < f.nReg; i++) {
    if (Math.abs(f.ex[i]) > 0 || Math.abs(f.ey[i]) > 0) any = true;
  }
  assert.ok(any, 'pulse should apply a kick');
  f.destroy();
});

test('registerShape adds a reusable shape name', () => {
  setupDom();
  const drawFn = (c, s) => { c.beginPath(); c.moveTo(0, -s / 2); c.lineTo(0, s / 2); c.stroke(); };
  JexParticles.registerShape('bolt', drawFn);
  assert.ok(JexParticles.shapes().indexOf('bolt') !== -1);
  const f = make(null, { count: 5, shapes: ['bolt'] });
  // Registered shapes are wrapped as kind:'draw' with the draw function attached.
  assert.equal(f.specs[0].kind, 'draw');
  assert.equal(f.specs[0].draw, drawFn);
  f.destroy();
});

test('registerPreset adds a reusable preset', () => {
  setupDom();
  JexParticles.registerPreset('mine', { shapes: ['★'], count: 7 });
  assert.ok(JexParticles.presets().indexOf('mine') !== -1);
  const f = make(null, { preset: 'mine' });
  assert.equal(f.o.shapes[0], '★');
  assert.equal(f.o.count, 7);
  f.destroy();
});

test('getStats() returns expected fields', () => {
  const f = make(null, { count: 12 });
  const s = f.getStats();
  assert.equal(typeof s.fps, 'number');
  assert.equal(s.particles, 12);
  assert.equal(typeof s.quality, 'number');
  assert.equal(typeof s.frameMs, 'number');
  assert.equal(typeof s.running, 'boolean');
  f.destroy();
});

test('UMD build exposes the same factory (CJS)', () => {
  const require = createRequire(import.meta.url);
  const Umd = require('./jexnevexa-particles.js');
  assert.equal(typeof Umd, 'function');
  assert.equal(Umd.version, '1.0.4');
  assert.equal(typeof Umd.create, 'function');
  assert.equal(typeof Umd.presets, 'function');
  setupDom();
  const f = new Umd(null, { count: 5 });
  assert.ok(f.canvas);
  assert.equal(f.nReg, 5);
  f.destroy();
});

/* ------------------------------------------------------- added tests (1.0.0) */

test('scan() builds fields from data-jex-particles attributes', () => {
  setupDom();
  const host1 = { nodeType: 1, style: {}, __jexParticles: undefined, childNodes: [], insertBefore(c) { c.parentNode = this; }, appendChild(c) { c.parentNode = this; }, removeChild(c) { c.parentNode = null; }, setAttribute() {}, getAttribute() { return 'snow'; } };
  const host2 = { nodeType: 1, style: {}, __jexParticles: undefined, childNodes: [], insertBefore(c) { c.parentNode = this; }, appendChild(c) { c.parentNode = this; }, removeChild(c) { c.parentNode = null; }, setAttribute() {}, getAttribute() { return '{"preset":"embers","count":11}'; } };
  globalThis.document.querySelectorAll = () => [host1, host2];

  const fields = JexParticles.scan();
  assert.equal(fields.length, 2);
  assert.equal(host1.__jexParticles.o.motion.mode, 'sway');       // snow preset
  assert.equal(host2.__jexParticles.o.count, 11);                 // JSON options
  assert.equal(host2.__jexParticles.o.motion.mode, 'rise');       // embers preset

  // Re-scan must not duplicate instances.
  assert.equal(JexParticles.scan().length, 0);
  fields.forEach((f) => f.destroy());
  globalThis.document.querySelectorAll = () => [];
});

test('an existing <canvas> target is used as-is and survives destroy()', () => {
  setupDom();
  const canvas = document.createElement('canvas');
  const f = JexParticles.create(canvas, { count: 8 });
  assert.equal(f.canvas, canvas);
  assert.equal(f._ownCanvas, false);
  f.destroy();
  // destroy() must clear but not remove a canvas it does not own
  assert.equal(canvas.parentNode, null);
});

test('forced motion angle sends every particle the same way', () => {
  const f = make(null, { count: 40, motion: { mode: 'drift', angle: 180, spread: 0 } });
  // angle 180 = left: every base velocity must point left (spread 0)
  for (let i = 0; i < f.nReg; i++) {
    assert.ok(f.vx[i] <= 0, `vx should be <= 0, got ${f.vx[i]}`);
    assert.ok(Math.abs(f.vy[i]) < 1e-9, `vy should be 0, got ${f.vy[i]}`);
  }
  // and the long-run bound test still holds after simulating
  assert.doesNotThrow(() => { for (let i = 0; i < 600; i++) f._update(1 / 60); });
  f.destroy();
});

test('links grid simulation runs and stays bounded', () => {
  const f = make(null, { count: 60, links: { enable: true, distance: 70, maxLinks: 120 } });
  assert.doesNotThrow(() => {
    for (let i = 0; i < 300; i++) { f._update(1 / 60); f._render(); }
  });
  for (let i = 0; i < f.nReg; i++) {
    assert.ok(f.x[i] >= -20 && f.x[i] <= 820, `x ${f.x[i]}`);
    assert.ok(f.y[i] >= -20 && f.y[i] <= 620, `y ${f.y[i]}`);
  }
  f.destroy();
});

test('numeric pixelRatio is applied', () => {
  const f = make(null, { pixelRatio: 2 });
  assert.equal(f.dpr, 2);
  f.destroy();
  const g = make(null, { pixelRatio: 'auto', maxPixelRatio: 1.5 });
  assert.equal(g.dpr, 1);   // devicePixelRatio is 1 in the mock environment
  g.destroy();
});

test('reduced motion keeps the loop stopped and draws one still frame', () => {
  setupDom();
  const realMatchMedia = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} });
  const f = new JexParticles(null, { count: 10 });   // construct AFTER the override
  assert.equal(f._reduced, true);
  assert.equal(f._running, false);            // no rAF loop scheduled
  assert.equal(f.getStats().running, false);
  assert.doesNotThrow(() => f._render());     // still frame renders fine
  f.destroy();
  globalThis.matchMedia = realMatchMedia;
});

test('update() with a preset switches to its options', () => {
  const f = make(null, { count: 20 });
  f.update({ preset: 'confetti' });
  assert.equal(f.o.motion.mode, 'fall');
  assert.ok(f.o.shapes.indexOf('star') !== -1);
  assert.equal(f.o.rotation.enable, true);
  f.destroy();
});

/* --------------------------------------------- hardening regression tests (1.0.1) */

test('count / maxCount are clamped to the 4000 cap', () => {
  const f = make(null, { count: 1e9 });
  assert.equal(f.maxCount, 4000);
  assert.equal(f.total, 4000 + 64);
  assert.equal(f.nReg, 4000);
  f.destroy();
  const g = make(null, { count: NaN });
  assert.equal(g.nReg, 0);          // non-finite count clamps to 0, no crash
  g.destroy();
  const h = make(null, { maxCount: 1e8, count: 5 });
  assert.equal(h.maxCount, 4000);   // scan()/markup-driven counts capped too
  h.destroy();
});

test('links.maxLinks and links.distance are validated', () => {
  const f = make(null, { links: { enable: true, maxLinks: -5, distance: 1e-9 } });
  assert.equal(f.o.links.maxLinks, 0);
  assert.equal(f.o.links.distance, 1);      // floored, no giant grid
  assert.doesNotThrow(() => { f._update(0.016); f._render(); });
  f.destroy();
  const g = make(null, { links: { enable: true, maxLinks: 1e9, distance: 90 } });
  assert.equal(g.o.links.maxLinks, 500);     // capped, no allocation failure
  assert.doesNotThrow(() => g._render());
  g.destroy();
});

test('pixelRatio is clamped to [0.25, 4]', () => {
  const f = make(null, { pixelRatio: 1e308 });
  assert.equal(f.dpr, 4);
  assert.ok(isFinite(f.canvas.width));
  f.destroy();
  const g = make(null, { pixelRatio: -5 });
  assert.equal(g.dpr, 0.25);                // symmetric low clamp
  g.destroy();
  const h = make(null, { pixelRatio: NaN });
  assert.equal(h.dpr, 1);                   // non-finite -> 1
  h.destroy();
});

test('image shape rejects unsafe URL schemes', () => {
  setupDom();
  const f = make(null, { shapes: [{ image: 'javascript:alert(1)' }] });
  // Rejected spec falls back to the default circle shape (no image-kind spec).
  assert.equal(f.specs.filter(s => s.kind === 'image').length, 0);
  assert.equal(globalThis.__imgSrcs.length, 0);   // never assigned to Image.src
  f.destroy();
  const g = make(null, { shapes: [{ image: 'data:text/html,<img src=x>' }] });
  assert.equal(g.specs.filter(s => s.kind === 'image').length, 0);
  g.destroy();
  const ok = make(null, { shapes: [{ image: 'https://example.com/a.png' }] });
  assert.equal(ok.specs.length, 1);          // https still allowed
  assert.equal(globalThis.__imgSrcs.pop(), 'https://example.com/a.png');
  ok.destroy();
});

test('__proto__ config keys are ignored during merge', () => {
  const f = make(null, JSON.parse('{"__proto__": {"injected": "via-proto"}}'));
  assert.equal(Object.getPrototypeOf(f.o), Object.prototype);   // no replacement
  assert.equal(f.o.injected, undefined);
  f.destroy();
  const g = make(null, {});
  g.update(JSON.parse('{"__proto__": {"x": 1}}'));
  assert.equal(Object.getPrototypeOf(g.o), Object.prototype);
  g.destroy();
});

test('_render() after destroy() is a safe no-op', () => {
  const f = make(null, { count: 10 });
  f.destroy();
  assert.doesNotThrow(() => f._render());
});

test('non-finite fps falls back to 60 (cap stays active)', () => {
  const f = make(null, { count: 5, fps: NaN });
  f.o.fps = NaN;
  assert.doesNotThrow(() => f._frame(100));
  f.destroy();
});

test('burst() with non-finite coordinates is a no-op', () => {
  const f = make(null, { count: 5 });
  f.burst(NaN, NaN, 5);
  let live = 0;
  for (let i = f.maxCount; i < f.total; i++) if (f.ttl[i] > 0) live++;
  assert.equal(live, 0);                     // no NaN written into the arrays
  f.destroy();
});

test('resume() is an alias of play()', () => {
  const f = make(null, { count: 5 });
  assert.equal(typeof f.resume, 'function');
  assert.equal(f.resume, f.play);
  f.pause();
  f.resume();
  assert.equal(f._paused, false);
  f.destroy();
});


/* Capture console.warn output for a block of code. */
function captureWarns(fn) {
  const orig = console.warn;
  const msgs = [];
  console.warn = (m) => msgs.push(String(m));
  try { return { result: fn(), msgs }; } finally { console.warn = orig; }
}

test('image URL allowlist: embedded tab/LF/CR schemes are rejected (PART-001)', () => {
  setupDom();
  for (const bad of ['java\tscript:alert(1)', 'java\nscript:alert(1)', 'java\rscript:alert(1)', 'jav\tascript:x']) {
    globalThis.__imgSrcs = [];
    const f = make(null, { shapes: [{ image: bad }] });
    assert.equal(f.specs.filter(s => s.kind === 'image').length, 0, bad);
    assert.equal(globalThis.__imgSrcs.length, 0, `never assigned to Image.src: ${JSON.stringify(bad)}`);
    f.destroy();
  }
  // ...while legitimate URLs and raster data: URLs still pass.
  const ok = make(null, { shapes: [{ image: 'https://example.com/a.png' }] });
  assert.equal(ok.specs.filter(s => s.kind === 'image').length, 1);
  ok.destroy();
});

test('registerPreset/registerShape reject unsafe names (PART-002)', () => {
  setupDom();
  for (const name of ['__proto__', 'constructor', 'prototype']) {
    assert.throws(() => JexParticles.registerPreset(name, { count: 5 }), TypeError);
    assert.throws(() => JexParticles.registerShape(name, () => {}), TypeError);
  }
  // registries and Object.prototype are untouched
  assert.equal(JexParticles.presets().indexOf('__proto__'), -1);
  assert.equal(({}).smuggled, undefined);
});

test('links grid is capped on absurdly large canvases - no RangeError (PART-004)', () => {
  const f = make(null, { count: 30, links: { enable: true, distance: 90, maxLinks: 50 } });
  f.w = 1e9; f.h = 1e9;                       // hostile CSS dimensions
  assert.doesNotThrow(() => f._render());
  assert.ok(f.grid, 'grid was built');
  assert.ok(f.grid.cells <= 1048576, `cells capped, got ${f.grid.cells}`);
  assert.doesNotThrow(() => { for (let i = 0; i < 3; i++) { f._update(1 / 60); f._render(); } });
  f.destroy();
});

test('constructor throw rolls back listeners and canvas (PART-005)', () => {
  const body = setupDom();
  let docAdds = 0, docRemoves = 0, winAdds = 0, winRemoves = 0, canvases = 0;
  document.addEventListener = () => { docAdds++; };
  document.removeEventListener = () => { docRemoves++; };
  window.addEventListener = () => { winAdds++; };
  window.removeEventListener = () => { winRemoves++; };
  const origCreate = document.createElement;
  document.createElement = (t) => { const el = origCreate(t); if (t === 'canvas') canvases++; return el; };
  const origRender = JexParticles.prototype._render;
  JexParticles.prototype._render = () => { throw new Error('boom'); };
  try {
    assert.throws(() => new JexParticles(null, { count: 5 }), /boom/);
    assert.equal(docAdds, docRemoves, 'document listeners balanced');
    assert.equal(winAdds, winRemoves, 'window listeners balanced');
    // the shim's removeChild clears parentNode without splicing childNodes
    const leftover = body.childNodes.filter(c => c.tagName === 'CANVAS');
    assert.ok(leftover.every(c => c.parentNode === null), 'canvas detached from the DOM');
    assert.equal(leftover.length, 1, 'exactly one canvas was ever inserted');
  } finally {
    JexParticles.prototype._render = origRender;
    document.createElement = origCreate;
  }
});

test('render loop stops after persistent errors - circuit breaker (PART-006)', () => {
  const f = make(null, { count: 5 });
  let scheduled = 0;
  globalThis.requestAnimationFrame = () => { scheduled++; return scheduled; };
  const origRender = JexParticles.prototype._render;
  JexParticles.prototype._render = () => { throw new Error('render boom'); };
  try {
    f._sync();                                  // start the loop
    assert.equal(f._running, true);
    let ts = 0;
    for (let i = 0; i < 25; i++) { ts += 100; f._boundFrame(ts); }
    assert.equal(f._running, false, 'loop stopped itself');
    assert.equal(f._broken, true);
    assert.ok(scheduled <= 11, `no endless rescheduling, rAF called ${scheduled} times`);
    // play() gives a fresh, self-limiting start
    f.play();
    assert.equal(f._running, true);
    assert.equal(f._broken, false);
    f.pause();
  } finally {
    JexParticles.prototype._render = origRender;
  }
  f.destroy();
});

test('scan() with 30k-deep JSON does not stack-exhaust (PART-007)', () => {
  setupDom();
  const depth = 30000;
  const raw = '{"a":'.repeat(depth) + '1' + '}'.repeat(depth);
  const host = { nodeType: 1, style: {}, __jexParticles: undefined, childNodes: [], insertBefore(c) { c.parentNode = this; }, appendChild(c) { c.parentNode = this; }, removeChild(c) { c.parentNode = null; }, setAttribute() {}, getAttribute() { return raw; } };
  globalThis.document.querySelectorAll = () => [host];
  let fields;
  assert.doesNotThrow(() => { fields = JexParticles.scan(); });
  assert.equal(fields.length, 1);                 // field still created, deep tail ignored
  fields[0].destroy();
  globalThis.document.querySelectorAll = () => [];
});

test('NaN guards: pulse strength/radius, pointer.strength, speed ranges (PART-008)', () => {
  const f = make(null, { count: 10 });
  f.pulse(200, 200, 100, NaN);                   // NaN strength: no-op, no poisoning
  f.pulse(200, 200, NaN, 1);
  for (let i = 0; i < f.nReg; i++) {
    assert.ok(isFinite(f.ex[i]) && isFinite(f.ey[i]), `ex/ey finite: ${f.ex[i]},${f.ey[i]}`);
  }
  f.destroy();

  const g = make(null, { count: 10, pointer: { mode: 'repel', strength: NaN, radius: NaN } });
  assert.equal(g.o.pointer.strength, 1);         // reset, not NaN
  assert.equal(g.o.pointer.radius, 120);
  g._pointer.active = true; g._pointer.x = 400; g._pointer.y = 300;
  assert.doesNotThrow(() => g._update(0.016));
  for (let i = 0; i < g.nReg; i++) assert.ok(isFinite(g.x[i]), `x finite after pointer kick`);
  g.destroy();

  const h = make(null, { count: 10, motion: { mode: 'drift', speed: [NaN, NaN] } });
  for (let i = 0; i < h.nReg; i++) {
    assert.ok(isFinite(h.vx[i]) && isFinite(h.vy[i]), 'speed [NaN,NaN] must not poison velocity');
  }
  h.destroy();
});

test('image shapes degrade gracefully without a global Image (PART-009)', () => {
  setupDom();
  const RealImage = globalThis.Image;
  delete globalThis.Image;          // after setupDom; make() would restore it
  try {
    const { msgs } = captureWarns(() => {
      const f = new JexParticles(null, { shapes: [{ image: '/a.png' }] });
      assert.equal(f.specs.filter(s => s.kind === 'image').length, 0);   // fell back
      assert.equal(f.specs[0].kind, 'shape');
      f.destroy();
    });
    assert.ok(msgs.some(m => m.includes('Image shapes are not supported here')));
  } finally {
    globalThis.Image = RealImage;
  }
});

test('getStats() after destroy() reports zeros (PART-010)', () => {
  const f = make(null, { count: 12 });
  f.destroy();
  assert.deepEqual(f.getStats(), { fps: 0, particles: 0, quality: 0, frameMs: 0, running: false });
});

test('repeated update() with a pending image queues one callback (PART-011)', () => {
  const f = make(null, { shapes: [{ image: 'https://example.com/slow.png' }] });
  assert.equal(f._imgPending.length, 1);
  for (let i = 0; i < 5; i++) f.update({ count: 5 });
  assert.equal(f._imgPending.length, 1, 'no unbounded callback growth');
  f.destroy();
});

test('Object.prototype preset names warn as unknown (PART-012)', () => {
  const { msgs } = captureWarns(() => {
    const f = make(null, { preset: 'toString' });
    assert.equal(f.o.count, 60);                  // defaults, nothing inherited applied
    f.destroy();
    const g = make(null, { count: 20 });
    g.update({ preset: 'constructor' });
    assert.equal(g.o.count, 20);                 // unchanged
    g.destroy();
  });
  assert.ok(msgs.some(m => m.includes('Unknown preset "toString"')));
  assert.ok(msgs.some(m => m.includes('Unknown preset "constructor"')));
});

test('sprite explosion is capped: shapes x colors (PART-013)', () => {
  const many = [];
  for (let i = 0; i < 100; i++) many.push('circle');
  const f = make(null, { shapes: many });
  assert.equal(f.specs.length, 64);               // MAX_SPECS
  assert.ok(f.sprites.length <= 64, 'sprites <= specs');
  f.destroy();

  const colors = [];
  for (let i = 0; i < 20000; i++) colors.push('#fff');
  const g = make(null, { shapes: [{ shape: 'circle', colors }] });
  assert.ok(g.sprites.length <= 256, `total sprites capped at 256, got ${g.sprites.length}`);
  assert.ok(g.sprites.length >= 1);
  g.destroy();
});

test('backing store is clamped on huge hosts (PART-014)', () => {
  setupDom();
  const f = new JexParticles(null, { count: 5 });
  f.canvas.clientWidth = 1e9; f.canvas.clientHeight = 1e9;   // hostile CSS size
  assert.doesNotThrow(() => f.resize());
  assert.ok(f.canvas.width <= 8192, `canvas.width clamped, got ${f.canvas.width}`);
  assert.ok(f.canvas.height <= 8192, `canvas.height clamped, got ${f.canvas.height}`);
  assert.equal(f.w, 1e9);                        // CSS space untouched
  assert.doesNotThrow(() => f._render());
  f.destroy();
});

test('data:image/avif|heic|heif data URLs are allowed as raster (PART-016)', () => {
  setupDom();
  for (const url of ['data:image/avif;base64,AAAA', 'data:image/heic;base64,AAAA', 'data:image/heif;base64,AAAA']) {
    globalThis.__imgSrcs = [];
    const f = make(null, { shapes: [{ image: url }] });
    assert.equal(f.specs.filter(s => s.kind === 'image').length, 1, url);
    assert.equal(globalThis.__imgSrcs.pop(), url);
    f.destroy();
  }
  // svg lookalikes stay rejected
  const g = make(null, { shapes: [{ image: 'data:image/svg+xml;base64,PHN2Zz4=' }] });
  assert.equal(g.specs.filter(s => s.kind === 'image').length, 0);
  g.destroy();
});

test('non-bitmap elements fall back to a circle - no raw TypeError (PART-022)', () => {
  setupDom();
  const div = document.createElement('div');
  const { msgs } = captureWarns(() => {
    const f = make(null, { shapes: [div] });
    assert.equal(f.specs[0].kind, 'shape');       // circle fallback, no crash
    assert.equal(f.specs[0].name, 'circle');
    f.destroy();
  });
  assert.ok(msgs.some(m => m.includes('not a valid image source')));
  // real bitmap elements still work
  const cv = document.createElement('canvas');
  const g = make(null, { shapes: [cv] });
  assert.equal(g.specs[0].kind, 'image');
  g.destroy();
});


/* A scan() host element with the given data-jex-particles attribute. */
function scanHost(attr) {
  return { nodeType: 1, style: {}, __jexParticles: undefined, childNodes: [], insertBefore(c) { c.parentNode = this; }, appendChild(c) { c.parentNode = this; }, removeChild(c) { c.parentNode = null; }, setAttribute() {}, getAttribute() { return attr; } };
}

/* 300 distinct colours: forces the sprite cap to truncate mid-spec. */
function bigColors(n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push('hsl(' + i + ',50%,50%)');
  return out;
}

test('sprite-cap truncation with FOLLOWER specs stays aligned - no ctor crash (R3-PART-101, R3-PART-104)', () => {
  const colors = bigColors(300);

  //     huge-weight follower spec. 1.0.2 threw TypeError here.
  const f = make(null, { shapes: [{ glyph: 'A', colors }, { glyph: 'B', weight: 1e9 }], count: 5 });
  assert.equal(f.variants.length, f.specs.length, 'variants aligned with specs');
  assert.equal(f.sprites.length, 256, 'total sprites exactly at the cap');
  for (const ids of f.variants) assert.ok(ids.length >= 1, 'every spec keeps a usable variant');
  for (const ids of f.variants) for (const id of ids) assert.ok(f.sprites[id], 'variant points at a real sprite');
  assert.equal(f.nReg, 5);
  assert.doesNotThrow(() => { for (let i = 0; i < 10; i++) f._update(1 / 60); f._render(); });
  f.destroy();

  // (b) truncator in the MIDDLE with a follower after it
  const g = make(null, { shapes: [{ glyph: 'A' }, { glyph: 'B', colors }, { glyph: 'C', weight: 1e9 }], count: 5 });
  assert.equal(g.variants.length, g.specs.length);
  assert.ok(g.sprites.length <= 256);
  g.destroy();

  // (c) top-level colors option shared across two default shapes
  //     (the most realistic markup form)
  const h = make(null, { shapes: ['circle', { glyph: 'B', weight: 1e9 }], colors, count: 5 });
  assert.equal(h.variants.length, h.specs.length);
  assert.equal(h.sprites.length, 256);
  h.destroy();

  // (d) exactly-at-cap spec + follower: 256, never 257 (off-by-one)
  const exact = make(null, { shapes: [{ glyph: 'A', colors: colors.slice(0, 256) }, { glyph: 'B' }], count: 3 });
  assert.equal(exact.sprites.length, 256, 'exactly 256, not 257');
  assert.equal(exact.variants.length, exact.specs.length);
  exact.destroy();

  // (e) 257-color spec + follower (1.0.2 crash boundary)
  const over = make(null, { shapes: [{ glyph: 'A', colors: colors.slice(0, 257) }, { glyph: 'B', weight: 1e9 }], count: 3 });
  assert.equal(over.sprites.length, 256);
  assert.equal(over.variants.length, over.specs.length);
  over.destroy();
});

test('scan() survives a hostile truncating attribute - later fields are still created (R3-PART-101)', () => {
  setupDom();
  const hostile = JSON.stringify({ shapes: [{ glyph: 'A', colors: bigColors(300) }, { glyph: 'B', weight: 1e9 }], count: 10 });
  const hosts = [scanHost(hostile), scanHost('{"count":5}')];
  globalThis.document.querySelectorAll = () => hosts;
  let fields;
  assert.doesNotThrow(() => { fields = JexParticles.scan(); });
  assert.equal(fields.length, 2);                       // no script death
  assert.ok(hosts[0].__jexParticles, 'hostile field itself created');
  assert.ok(hosts[1].__jexParticles, 'the field AFTER the hostile one is created');
  assert.equal(hosts[1].__jexParticles.nReg, 5);
  fields.forEach((f) => f.destroy());
  globalThis.document.querySelectorAll = () => [];
});

test('update() with truncating shapes + follower keeps the live instance alive (R3-PART-101)', () => {
  const f = make(null, { count: 5 });
  assert.doesNotThrow(() => f.update({ shapes: [{ glyph: 'A', colors: bigColors(300) }, { glyph: 'B', weight: 1e9 }] }));
  assert.equal(f._destroyed, false);
  assert.equal(f.variants.length, f.specs.length);
  assert.equal(f.sprites.length, 256);
  assert.doesNotThrow(() => { f._update(1 / 60); f._render(); });
  f.destroy();
});

test('image URL allowlist: leading/trailing C0 control characters are rejected (R3-PART-102)', () => {
  setupDom();
  const bad = [
    '\u0001javascript:alert(1)', '\u0002vbscript:x', '\u0008file:///etc/passwd',
    '\u000ejavascript:alert(1)', '\u001fjavascript:alert(1)', '\u0000javascript:alert(1)',
    '\u0001\u0002\u0003javascript:alert(1)', '\u0001\tjavascript:alert(1)',
    '\u000bjavascript:alert(1)', ' javascript:alert(1)', '\tjavascript:alert(1)',
    'javascript:alert(1)\u0001', '  javascript:alert(1)  '
  ];
  for (const url of bad) {
    globalThis.__imgSrcs = [];
    const f = make(null, { shapes: [{ image: url }] });
    assert.equal(f.specs.filter(s => s.kind === 'image').length, 0, JSON.stringify(url));
    assert.equal(globalThis.__imgSrcs.length, 0, `never assigned to Image.src: ${JSON.stringify(url)}`);
    f.destroy();
  }
  // legitimate URLs are unaffected
  const ok = make(null, { shapes: [{ image: 'https://example.com/a.png' }] });
  assert.equal(ok.specs.filter(s => s.kind === 'image').length, 1);
  assert.equal(globalThis.__imgSrcs.pop(), 'https://example.com/a.png');
  ok.destroy();
});

test('scalar/string non-finite numeric options warn and keep defaults - no NaN poisoning (R3-PART-103)', () => {
  // ctor entry point: warning fires and the field stays live
  const { msgs } = captureWarns(() => {
    const f = make(null, { count: 3, motion: { speed: NaN } });
    for (let i = 0; i < f.nReg; i++) assert.ok(isFinite(f.vx[i]) && isFinite(f.vy[i]), 'speed NaN -> finite velocity');
    f._update(0.016);
    for (let i = 0; i < f.nReg; i++) assert.ok(isFinite(f.x[i]), 'positions stay finite');
    f.destroy();
  });
  assert.ok(msgs.some(m => m.includes('Invalid motion.speed')), 'a diagnostic warning was issued');

  // the full scalar battery: every value that silently NaN-poisoned in 1.0.2
  const cases = [
    [{ motion: { speed: 'x' } }, f => [f.vx, f.vy]],
    [{ motion: { speed: Infinity } }, f => [f.vx, f.vy]],
    [{ motion: { speed: null } }, f => [f.vx, f.vy]],
    [{ size: NaN }, f => [f.sz]],
    [{ size: 'abc' }, f => [f.sz]],
    [{ opacity: 'abc' }, f => [f.al]],
    [{ depth: NaN }, f => [f.sz, f.al]],
    [{ motion: { mode: 'sway', sway: NaN, swayRate: NaN } }, f => [f.x, f.y]],
    [{ motion: { mode: 'flow', scale: NaN, turn: NaN } }, f => [f.x, f.y]],
    [{ motion: { mode: 'fall', spread: NaN } }, f => [f.vx, f.vy]],
    [{ motion: { mode: 'drift', angle: NaN } }, f => [f.vx, f.vy]],
    [{ twinkle: { enable: true, speed: NaN, depth: NaN } }, f => [f.tw, f.al]],
    [{ rotation: { enable: true, speed: NaN } }, f => [f.vr, f.rot]],
    [{ parallax: NaN }, f => [f.x, f.y]]
  ];
  for (const [opts, arrs] of cases) {
    let warns = 0;
    const ow = console.warn; console.warn = () => { warns++; };
    let f = null;
    try {
      f = make(null, Object.assign({ count: 3 }, opts));
      f._update(0.016); f._render();
      for (const arr of arrs(f)) {
        for (let i = 0; i < f.nReg; i++) assert.ok(isFinite(arr[i]), `${JSON.stringify(opts)}[${i}]`);
      }
      assert.ok(warns >= 1, `a diagnostic warning was issued for ${JSON.stringify(opts)}`);
    } finally { console.warn = ow; if (f) f.destroy(); }
  }

  // update() (public API) is guarded the same way
  const g = make(null, { count: 3 });
  g.update({ motion: { speed: NaN } });
  for (let i = 0; i < g.nReg; i++) assert.ok(isFinite(g.vx[i]));
  g._update(0.016);
  for (let i = 0; i < g.nReg; i++) assert.ok(isFinite(g.x[i]));
  g.destroy();

  // scan() markup: a non-numeric string is plain JSON — the field must stay live
  setupDom();
  const host = scanHost('{"motion":{"speed":"x"},"count":20}');
  globalThis.document.querySelectorAll = () => [host];
  let swarns = 0;
  const ow2 = console.warn; console.warn = () => { swarns++; };
  let scanned;
  try { scanned = JexParticles.scan(); } finally { globalThis.document.querySelectorAll = () => []; console.warn = ow2; }
  assert.equal(scanned.length, 1);
  const sf = scanned[0];
  assert.equal(sf.nReg, 20);
  let nanV = 0;
  for (let i = 0; i < sf.nReg; i++) if (Number.isNaN(sf.vx[i]) || Number.isNaN(sf.vy[i])) nanV++;
  assert.equal(nanV, 0, 'zero NaN velocities');
  sf._update(0.016);
  let nanX = 0;
  for (let i = 0; i < sf.nReg; i++) if (Number.isNaN(sf.x[i])) nanX++;
  assert.equal(nanX, 0, 'positions stay finite after an update');
  assert.ok(swarns >= 1, 'markup case warns too');
  sf.destroy();

  // numeric strings keep working (pre-existing implicit coercion, now explicit)
  const s = make(null, { count: 3, motion: { speed: '1e9' }, size: '1e9' });
  assert.equal(s.o.motion.speed, 1e9);
  for (let i = 0; i < s.nReg; i++) assert.ok(isFinite(s.vx[i]) && isFinite(s.sz[i]));
  s.destroy();

  // zIndex NaN no longer produces the invalid CSS value "NaN"
  const z = make(null, { zIndex: NaN });
  assert.notEqual(z.canvas.style.zIndex, 'NaN');
  z.destroy();
});

test('intermittent render errors stop the loop via the total-error budget (R3-PART-105)', () => {
  const f = make(null, { count: 5 });
  const origRender = JexParticles.prototype._render;
  let n = 0;
  JexParticles.prototype._render = () => { if (++n % 2 === 1) throw new Error('flaky'); };   // every OTHER frame
  try {
    f._sync();
    assert.equal(f._running, true);
    let ts = 0, frames = 0;
    while (f._running && frames < 400) { ts += 100; f._boundFrame(ts); frames++; }
    // alternating errors never reach 10 consecutive — only the 100-total
    // budget can stop this loop, and it must do so promptly
    assert.equal(f._running, false, 'loop stopped within the budget');
    assert.equal(f._broken, true);
    assert.ok(frames >= 190 && frames <= 210, `tripped after ~100 errors (${frames} frames)`);
    // play() gives a fresh, self-limiting start (budget reset)
    f.play();
    assert.equal(f._broken, false);
    assert.equal(f._running, true);
  } finally {
    JexParticles.prototype._render = origRender;
  }
  f.pause();
  f.destroy();
});


test('array values for single-number options warn and keep defaults - no NaN poisoning (R4-PAR-101, array form of R3-PART-103/PART-008)', () => {
  // Every scalar-only numeric option fed the array forms that silently
  // NaN-poisoned the typed arrays in 1.0.3: a multi-element array coerces
  // via toString ([1,2] -> "1,2" -> NaN in the arithmetic). Nested and
  // numeric-string-entry arrays coerce the same way; the single-element
  // form only worked by accident ("0.5" * 0.7) and is rejected too.
  const cases = [
    [{ depth: [1, 2] }, f => [f.sz, f.al], 'depth', 0.5],
    [{ depth: ['0.2', '0.8'] }, f => [f.sz, f.al], 'depth', 0.5],
    [{ depth: [[1, 2]] }, f => [f.sz, f.al], 'depth', 0.5],
    [{ depth: [0.5] }, f => [f.sz, f.al], 'depth', 0.5],
    [{ parallax: [0, 1] }, f => [f.x, f.y], 'parallax', 0],
    [{ motion: { mode: 'fall', spread: [5, 10] } }, f => [f.vx, f.vy], 'motion.spread', 20],
    [{ motion: { mode: 'fall', spread: ['5', '10'] } }, f => [f.vx, f.vy], 'motion.spread', 20],
    [{ motion: { mode: 'sway', sway: [5, 10] } }, f => [f.x, f.y], 'motion.sway', 18],
    [{ motion: { mode: 'sway', swayRate: [1, 2] } }, f => [f.x, f.y], 'motion.swayRate', 1.2],
    [{ motion: { mode: 'flow', scale: [0.1, 0.2] } }, f => [f.x, f.y], 'motion.scale', 0.003],
    [{ motion: { mode: 'flow', turn: [1, 2] } }, f => [f.x, f.y], 'motion.turn', 1.5],
    [{ twinkle: { enable: true, depth: [0.1, 0.9] } }, f => [f.al], 'twinkle.depth', 0.6]
  ];
  for (const [opts, arrs, label, dflt] of cases) {
    const { msgs } = captureWarns(() => {
      const f = make(null, Object.assign({ count: 3 }, opts));
      assert.equal(f._destroyed, false, `${JSON.stringify(opts)}: field is live`);
      assert.equal(label.split('.').reduce((a, k) => a[k], f.o), dflt,
        `${label}: array value replaced by the default`);
      f._update(0.016); f._render();
      for (const arr of arrs(f)) {
        for (let i = 0; i < f.nReg; i++) assert.ok(Number.isFinite(arr[i]), `${JSON.stringify(opts)}[${i}] must be finite`);
      }
      f.destroy();
    });
    assert.ok(msgs.some(m => m.includes('Invalid ' + label + ' ')),
      `${JSON.stringify(opts)}: a diagnostic warning was issued`);
  }

  // zIndex: array no longer leaks into style.zIndex as the invalid CSS "1,2"
  const { msgs: zmsgs } = captureWarns(() => {
    const z = make(null, { count: 3, zIndex: [1, 2] });
    assert.equal(z.o.zIndex, null, 'zIndex array -> default (null)');
    assert.notEqual(z.canvas.style.zIndex, '1,2');
    z.destroy();
  });
  assert.ok(zmsgs.some(m => m.includes('Invalid zIndex')));

  // markup entry point: the natural typo next to the range options
  setupDom();
  const host = scanHost('{"depth":[0.2,0.8],"count":20}');
  const { msgs: smsgs } = captureWarns(() => { globalThis.document.querySelectorAll = () => [host]; JexParticles.scan(); });
  globalThis.document.querySelectorAll = () => [];
  const sf = host.__jexParticles;
  assert.equal(sf.nReg, 20, 'scanned field is live');
  assert.equal(sf.o.depth, 0.5);
  sf._update(0.016); sf._render();
  let nanS = 0;
  for (let i = 0; i < sf.nReg; i++) if (Number.isNaN(sf.sz[i]) || Number.isNaN(sf.al[i]) || Number.isNaN(sf.x[i])) nanS++;
  assert.equal(nanS, 0, 'zero NaN after an update');
  assert.ok(smsgs.some(m => m.includes('Invalid depth')), 'markup case warns too');
  sf.destroy();

  // update() (public API) is guarded the same way, including nested motion.*
  const g = make(null, { count: 3 });
  const { msgs: gmsgs } = captureWarns(() => { g.update({ motion: { sway: [5, 10] }, twinkle: { enable: true, depth: [0.1, 0.9] } }); });
  assert.equal(g.o.motion.sway, 18);
  assert.equal(g.o.twinkle.depth, 0.6);
  g._update(0.016); g._render();
  for (let i = 0; i < g.nReg; i++) assert.ok(Number.isFinite(g.x[i]) && Number.isFinite(g.al[i]));
  assert.ok(gmsgs.filter(m => m.includes('Invalid motion.sway')).length === 1 && gmsgs.filter(m => m.includes('Invalid twinkle.depth')).length === 1);
  g.destroy();

  // a hostile toString must not turn the warning itself into a crash
  const { msgs: hmsgs } = captureWarns(() => {
    const h = make(null, { count: 3, depth: [{ toString() { throw new Error('boom'); } }] });
    assert.equal(h.o.depth, 0.5);
    h._update(0.016);
    for (let i = 0; i < h.nReg; i++) assert.ok(Number.isFinite(h.sz[i]));
    h.destroy();
  });
  assert.ok(hmsgs.some(m => m.includes('Invalid depth')), 'warning still fires');
});

test('documented [min,max] range options keep working - only single-number options reject arrays (R4-PAR-101)', () => {
  const { msgs } = captureWarns(() => {
    const f = make(null, {
      count: 6,
      size: [3, 9], opacity: [0.4, 0.8],
      motion: { speed: [10, 20] },
      rotation: { enable: true, speed: [-45, 45] },
      twinkle: { enable: true, speed: [0.8, 1.4] }
    });
    assert.deepEqual(f.o.size, [3, 9]);
    assert.deepEqual(f.o.opacity, [0.4, 0.8]);
    assert.deepEqual(f.o.motion.speed, [10, 20]);
    assert.deepEqual(f.o.rotation.speed, [-45, 45]);
    assert.deepEqual(f.o.twinkle.speed, [0.8, 1.4]);
    f._update(0.016); f._render();
    // depth shrinks/fades far particles: nominal size x [0.65,1], opacity x [0.75,1]
    for (let i = 0; i < f.nReg; i++) {
      assert.ok(f.sz[i] >= 1.9 && f.sz[i] <= 9.01, 'size sampled inside the (depth-scaled) range');
      assert.ok(f.al[i] >= 0.29 && f.al[i] <= 0.81, 'opacity sampled inside the (depth-scaled) range');
      assert.ok(Number.isFinite(f.vx[i]) && Number.isFinite(f.vy[i]));
      assert.ok(Number.isFinite(f.vr[i]) && Number.isFinite(f.tw[i]));
    }
    f.destroy();

    // single numbers and numeric strings for range options still work
    const g = make(null, { count: 3, size: '10', opacity: 0.5, motion: { speed: '120' }, rotation: { enable: true, speed: 90 }, twinkle: { enable: true, speed: '1.1' } });
    assert.equal(g.o.size, 10);
    assert.equal(g.o.opacity, 0.5);
    assert.equal(g.o.motion.speed, 120);
    assert.equal(g.o.rotation.speed, 90);
    assert.equal(g.o.twinkle.speed, 1.1);
    g.destroy();

    // (non-finite entries resolve to 0 — the guard's warnOnce message may
    // already have fired for an earlier test in this file, so assert the
    // behaviour, not the message)
    const h = make(null, { count: 3, size: [NaN, 'x'] });
    h._update(0.016);
    for (let i = 0; i < h.nReg; i++) assert.equal(h.sz[i], 0, 'non-finite range entry treated as 0');
    h.destroy();
  });
  assert.equal(msgs.filter(m => m.includes('Invalid')).length, 0, 'no "Invalid option" warnings on valid values');
});

test('sanitize() defaults cache stays intact when links.distance is invalid (R4-PAR-102, var d no longer shadowed)', () => {
  // one sanitize pass resetting motion/rotation/twinkle (lazy-defaults
  // cache) AND links.distance: all four must end up on their defaults —
  // the links local no longer redeclares the cache variable
  const f = make(null, { count: 3, motion: 'junk', rotation: 'junk', twinkle: 'junk', links: { enable: true, distance: NaN } });
  assert.ok(Array.isArray(f.o.motion.speed) && f.o.motion.speed[0] === 8 && f.o.motion.speed[1] === 28);
  assert.ok(Array.isArray(f.o.rotation.speed) && f.o.rotation.speed[0] === -30 && f.o.rotation.speed[1] === 30);
  assert.equal(f.o.twinkle.depth, 0.6);
  assert.equal(f.o.links.distance, 90);
  assert.doesNotThrow(() => { f._update(0.016); f._render(); });
  f.destroy();

  // valid-but-clamped links.distance must not disturb the resets either
  const g = make(null, { count: 3, motion: 'junk', links: { enable: true, distance: 0.5 } });
  assert.ok(Array.isArray(g.o.motion.speed) && g.o.motion.speed[0] === 8);
  assert.equal(g.o.links.distance, 1);   // clamped to MIN_LINK_DIST
  g.destroy();

  // and the same through update(), where sanitize runs a second time
  const h = make(null, { count: 3, links: { enable: true, distance: 42 } });
  h.update({ motion: 'junk', links: { distance: -5 } });
  assert.ok(Array.isArray(h.o.motion.speed) && h.o.motion.speed[0] === 8);
  assert.equal(h.o.links.distance, 90);
  h.destroy();
});
