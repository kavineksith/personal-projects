import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

import { create, init, PRESETS, registerPreset, version } from '../src/jexnevexa-motion.mjs';
import { create as createEditor, attachPresets, version as editorVersion } from '../src/jexnevexa-motion-editor.mjs';

const W = 800;
const H = 600;

/* Minimal 2D context: every method is a no-op, property writes succeed.
 * A Proxy fills in any missing method so the renderer never throws. */
function makeCtx() {
  const noop = () => {};
  const ctx = {
    canvas: null,
    fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '',
    lineWidth: 1, lineCap: '', lineJoin: '', globalAlpha: 1, globalCompositeOperation: 'source-over',
    filter: 'none',
    setTransform() {}, translate() {}, scale() {}, rotate() {}, save() {}, restore() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, rect() {}, fillRect() {},
    strokeRect() {}, fill() {}, stroke() {}, drawImage() {}, fillText() {}, measureText() { return { width: 10 }; },
    clearRect() {}, quadraticCurveTo() {}, bezierCurveTo() {}
  };
  return new Proxy(ctx, {
    get: (t, k) => (k in t ? t[k] : noop),
    set: (t, k, v) => { t[k] = v; return true; }
  });
}

/* A canvas element mock with a 2d context and a tiny bitmap. */
function makeCanvas() {
  return {
    tagName: 'CANVAS', nodeName: 'CANVAS', nodeType: 1,
    style: {}, width: 300, height: 150, parentNode: null,
    clientWidth: W, clientHeight: H,
    className: '',
    getContext: () => makeCtx(),
    setAttribute() {}, getAttribute() { return null; },
    getBoundingClientRect() { return { left: 0, top: 0, width: W, height: H, right: W, bottom: H }; },
    addEventListener() {}, removeEventListener() {},
    setPointerCapture() {}, releasePointerCapture() {},
    remove() {},
    appendChild() {}
  };
}

function makeDiv() {
  return {
    tagName: 'DIV', nodeName: 'DIV', nodeType: 1,
    style: {}, parentNode: null, childNodes: [],
    clientWidth: W, clientHeight: H,
    className: '',
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute(n, v) { (this.attrs = this.attrs || {})[n] = String(v); },
    getAttribute(n) { return this.attrs && n in this.attrs ? this.attrs[n] : null; },
    getBoundingClientRect() { return { left: 0, top: 0, width: W, height: H, right: W, bottom: H }; },
    addEventListener(type, fn) { (this._listeners = this._listeners || {})[type] = fn; },
    removeEventListener() {},
    setPointerCapture() {}, releasePointerCapture() {},
    appendChild(c) { c.parentNode = this; this.childNodes.push(c); return c; },
    insertBefore(c) { c.parentNode = this; this.childNodes.push(c); return c; },
    removeChild(c) { c.parentNode = null; const i = this.childNodes.indexOf(c); if (i !== -1) this.childNodes.splice(i, 1); return c; },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    remove() {}
  };
}

function setupDom() {
  const body = makeDiv();
  body.tagName = 'BODY';
  const head = makeDiv();
  head.tagName = 'HEAD';
  function createElement(tag) {
    if (tag === 'canvas') return makeCanvas();
    const n = makeDiv();
    n.tagName = n.nodeName = String(tag).toUpperCase();
    return n;
  }
  globalThis.document = {
    body, head, documentElement: { clientWidth: W, clientHeight: H },
    hidden: false,
    createElement,
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  // window = globalThis so window.innerWidth etc. resolve
  globalThis.window = globalThis;
  globalThis.innerWidth = W;
  globalThis.innerHeight = H;
  globalThis.devicePixelRatio = 1;
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.getComputedStyle = () => ({ position: 'static' });
  globalThis.matchMedia = () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {}
  });
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  globalThis.IntersectionObserver = class {
    observe() {} unobserve() {} disconnect() {}
  };
  globalThis.performance = globalThis.performance || { now: () => Date.now() };
  let rafId = 0;
  globalThis.requestAnimationFrame = (fn) => { rafId++; return rafId; };
  globalThis.cancelAnimationFrame = () => {};
  globalThis.location = { hostname: 'localhost', protocol: 'http:', search: '' };
  return body;
}

function makeScene(target, options = {}) {
  setupDom();
  return create(target || null, options);
}

/* ======================================================================
 *  Engine — static API
 * ==================================================================== */

test('exposes the public API and version', () => {
  setupDom();
  assert.equal(version, '2.0.6');
  assert.equal(typeof create, 'function');
  assert.equal(typeof init, 'function');
  assert.equal(typeof registerPreset, 'function');
});

test('built-in presets are present', () => {
  setupDom();
  for (const p of ['sakura', 'spring', 'summer', 'autumn', 'fall', 'winter']) {
    assert.ok(PRESETS[p], `preset "${p}" missing`);
  }
});

test('presets carry elements, palette, profile and wind', () => {
  setupDom();
  for (const name of ['sakura', 'summer', 'autumn', 'winter']) {
    const p = PRESETS[name];
    assert.ok(Array.isArray(p.elements) && p.elements.length, `${name}: elements`);
    assert.ok(Array.isArray(p.palette) && p.palette.length, `${name}: palette`);
    assert.ok(p.profile && p.profile.fall, `${name}: profile.fall`);
    assert.ok(p.wind && typeof p.wind.strength === 'number', `${name}: wind.strength`);
  }
});

test('registerPreset adds a reusable preset', () => {
  setupDom();
  registerPreset('test-custom', {
    elements: [{ svg: '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="currentColor"/></svg>' }],
    palette: ['#ff0000'], count: 5,
    profile: { fall: [10, 20], sway: [5, 10], swayFreq: [0.1, 0.3], tumble: [1, 2], spin: [0.1, 0.5], drag: 2 },
    wind: { direction: 90, strength: 10, gust: 0.3, wander: 0.5 }
  });
  assert.ok(PRESETS['test-custom']);
});

/* ======================================================================
 *  Engine — scene lifecycle
 * ==================================================================== */

test('create() returns a scene bound to a container', async () => {
  const body = setupDom();
  const scene = create(body, { preset: 'sakura', count: 30, autoStart: false });
  assert.equal(scene.container, body);
  assert.equal(scene.presetName, 'sakura');
  await scene.ready;
  assert.ok(Array.isArray(scene.layers), 'layers built after boot');
  assert.ok(scene.layers.length >= 1, 'at least one layer');
});

test('create() resolves a string selector', async () => {
  setupDom();
  const found = makeDiv();
  found.id = 'hero';
  document.querySelector = (sel) => sel === '#hero' ? found : null;
  const scene = create('#hero', { preset: 'winter', count: 10, autoStart: false });
  assert.equal(scene.container, found);
  await scene.ready;
});

test('create() throws on a missing container', () => {
  setupDom();
  document.querySelector = () => null;
  assert.throws(() => create('#nope', {}), /Container not found/);
});

test('scene boots with the right element count from a preset', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 40, autoStart: false });
  await scene.ready;
  assert.equal(scene.cfg.count, 40);
  assert.ok(scene.assets.defs.length >= 1, 'assets prepared');
});

test('destroy() tears the scene down', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 12, autoStart: false });
  await scene.ready;
  const layerCount = scene.layers.length;
  assert.ok(layerCount >= 1, 'scene had layers before destroy');
  scene.destroy();
  assert.equal(scene.destroyed, true);
  assert.equal(scene.bus.map.size, 0, 'event bus cleared');
});

test('set() applies a live patch (speed, count, wind)', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 20, autoStart: false });
  await scene.ready;
  scene.set({ speed: { global: 2 }, count: 50, wind: { strength: 40 } });
  assert.equal(scene.cfg.speed.global, 2);
  assert.equal(scene.cfg.count, 50);
  assert.equal(scene.cfg.wind.strength, 40);
});

test('set() accepts a dotted-path string', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 10, autoStart: false });
  await scene.ready;
  scene.set('wind.gust', 0.9);
  assert.equal(scene.cfg.wind.gust, 0.9);
});

test('setPalette() switches to custom colours', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 10, autoStart: false });
  await scene.ready;
  scene.setPalette(['#ff0000', '#00ff00', '#0000ff']);
  assert.equal(scene.cfg.color.mode, 'custom');
  assert.deepEqual(scene.cfg.color.palette, ['#ff0000', '#00ff00', '#0000ff']);
});

test('setSpeed() clamps to 0..10', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  await scene.ready;
  scene.setSpeed(50);
  assert.equal(scene.cfg.speed.global, 10);
  scene.setSpeed(-1);
  assert.equal(scene.cfg.speed.global, 0);
});

test('windTo() updates the wind field transition', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  await scene.ready;
  scene.windTo(90, { strength: 60, duration: 1 });
  assert.ok(scene.wind.transition, 'transition started');
  assert.equal(scene.wind.transition.toDir, 90);
  assert.equal(scene.wind.transition.toMag, 60);
});

test('burst() schedules particles without throwing', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  await scene.ready;
  assert.doesNotThrow(() => scene.burst(100, 100, { count: 8 }));
});

test('stats() reports fps, particles and renderer after boot', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 15, autoStart: false });
  await scene.ready;
  const s = scene.stats;
  assert.equal(typeof s.fps, 'number');
  assert.equal(typeof s.particles, 'number');
  assert.equal(typeof s.renderer, 'string');
  assert.ok(s.wind && typeof s.wind.direction === 'number');
});

test('events fire on the bus', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  await scene.ready;
  let fired = 0;
  const off = scene.on('adapt', () => fired++);
  scene.bus.emit('adapt', { scale: 0.9, fps: 25 });
  assert.equal(fired, 1);
  off();
  scene.bus.emit('adapt', {});
  assert.equal(fired, 1);
});

test('reduced motion freezes the loop when mode is freeze', async () => {
  setupDom();
  const realMatchMedia = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} });
  const scene = create(null, { preset: 'sakura', count: 10, autoStart: false });
  await scene.ready;
  assert.equal(scene._motionFrozen, true, 'motion should be frozen');
  assert.equal(scene.paused, true, 'paused should reflect freeze');
  scene.destroy();
  globalThis.matchMedia = realMatchMedia;
});

test('custom inline SVG element is accepted and sanitized', async () => {
  const scene = makeScene(null, {
    preset: 'sakura', count: 5, autoStart: false,
    elements: [{ svg: '<svg viewBox="0 0 10 10"><script>alert(1)</script><circle cx="5" cy="5" r="4" fill="currentColor"/></svg>' }]
  });
  await scene.ready;
  assert.ok(scene.assets.defs.length >= 1);
  // The sanitizer must have stripped the <script> block from the prepared markup.
  assert.ok(!/<script/i.test(scene.assets.defs[0].markup), 'script tag stripped');
});

test('init() scans data-jex-motion attributes', () => {
  setupDom();
  const host = makeDiv();
  host.getAttribute = (name) => name === 'data-jex-motion' ? 'sakura' : name === 'data-jex-motion-count' ? '40' : null;
  globalThis.document.querySelectorAll = (sel) => sel === '[data-jex-motion]' ? [host] : [];
  const scenes = init();
  assert.equal(scenes.length, 1);
  assert.ok(host.__jexMotion, 'scene stored on the element');
});

/* ======================================================================
 *  Engine — UMD build equivalence
 * ==================================================================== */

test('UMD build exposes the engine (CJS + global)', () => {
  const require = createRequire(import.meta.url);
  const Umd = require('../dist/jexnevexa-motion.js');
  assert.equal(typeof Umd, 'object');
  assert.equal(Umd.version, '2.0.6');
  assert.equal(typeof Umd.create, 'function');
  assert.equal(typeof Umd.init, 'function');
  assert.ok(Umd.PRESETS && Umd.PRESETS.sakura);
  setupDom();
  // The UMD default export is the jexnevexa-motion namespace object.
  assert.equal(globalThis.JexMotion, Umd);
});

/* ======================================================================
 *  Editor — environment gating (the security core)
 * ==================================================================== */

test('editor version is 2.0.6', () => {
  assert.equal(editorVersion, '2.0.6');
});

test('editor is inert when enabled is not true (even in dev)', () => {
  setupDom();
  // devMode forced true so only the `enabled` gate is under test.
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  const ed = createEditor(scene, { devMode: true });
  assert.equal(ed.isMounted(), false);
  assert.equal(ed.getConfig(), null);
  assert.doesNotThrow(() => ed.destroy());
});

test('editor is inert in production even when enabled is true', () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  // Force production: devMode false.
  globalThis.location = { hostname: 'example.com', protocol: 'https:', search: '' };
  const ed = createEditor(scene, { enabled: true, devMode: false });
  assert.equal(ed.isMounted(), false);
  assert.equal(ed.getConfig(), null);
  assert.doesNotThrow(() => ed.destroy());
});

test('editor is inert on a production hostname with devMode auto', () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  globalThis.location = { hostname: 'example.com', protocol: 'https:', search: '' };
  const ed = createEditor(scene, { enabled: true, devMode: 'auto' });
  assert.equal(ed.isMounted(), false);
});

test('editor mounts on localhost with enabled:true and devMode auto', () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  globalThis.location = { hostname: 'localhost', protocol: 'http:', search: '' };
  const ed = createEditor(scene, { enabled: true, devMode: 'auto' });
  assert.equal(ed.isMounted(), true);
  assert.ok(ed.getConfig(), 'config available once mounted');
  ed.destroy();
});

test('editor mounts on a real hostname when ?jex-motion-dev is present', () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  globalThis.location = { hostname: 'example.com', protocol: 'https:', search: '?jex-motion-dev=1' };
  const ed = createEditor(scene, { enabled: true });
  assert.equal(ed.isMounted(), true);
  ed.destroy();
});

test('editor mounts when devMode is forced true regardless of hostname', () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  globalThis.location = { hostname: 'example.com', protocol: 'https:', search: '' };
  const ed = createEditor(scene, { enabled: true, devMode: true });
  assert.equal(ed.isMounted(), true);
  ed.destroy();
});

test('editor mounts on file: protocol (opened from disk)', () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  globalThis.location = { hostname: '', protocol: 'file:', search: '' };
  const ed = createEditor(scene, { enabled: true });
  assert.equal(ed.isMounted(), true);
  ed.destroy();
});

test('editor mounts when window.__JEXMOTION_DEV__ is true', () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  globalThis.location = { hostname: 'example.com', protocol: 'https:', search: '' };
  globalThis.__JEXMOTION_DEV__ = true;
  const ed = createEditor(scene, { enabled: true });
  assert.equal(ed.isMounted(), true);
  ed.destroy();
  delete globalThis.__JEXMOTION_DEV__;
});

test('editor never creates DOM when refused (no panel in document.body)', () => {
  const body = setupDom();
  globalThis.location = { hostname: 'example.com', protocol: 'https:', search: '' };
  const before = body.childNodes ? body.childNodes.length : 0;
  const scene = create(body, { preset: 'sakura', count: 5, autoStart: false });
  createEditor(scene, { enabled: true, devMode: false });
  const after = body.childNodes ? body.childNodes.length : 0;
  assert.equal(after, before, 'no DOM nodes added when editor is refused');
});

/* ======================================================================
 *  Editor — config + security
 * ==================================================================== */

test('editor getConfig reflects the scene state', () => {
  const scene = makeScene(null, { preset: 'winter', count: 80, autoStart: false });
  globalThis.location = { hostname: 'localhost', protocol: 'http:', search: '' };
  const ed = createEditor(scene, { enabled: true });
  const cfg = ed.getConfig();
  assert.equal(cfg.preset, 'winter');
  assert.equal(cfg.count, 80);
  ed.destroy();
});

test('editor validates SVG input (rejects non-SVG strings)', () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  globalThis.location = { hostname: 'localhost', protocol: 'http:', search: '' };
  const ed = createEditor(scene, { enabled: true });
  const internal = ed._ed;
  // Non-SVG input is rejected without touching the scene.
  internal._applySvg('hello world');
  assert.equal(internal._state.elements, null);
  // Valid SVG is accepted (the engine sanitizes it on setElements).
  internal._applySvg('<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="currentColor"/></svg>');
  assert.ok(Array.isArray(internal._state.elements));
  ed.destroy();
});

test('editor rejects oversized SVG input (> 8 KB)', () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  globalThis.location = { hostname: 'localhost', protocol: 'http:', search: '' };
  const ed = createEditor(scene, { enabled: true });
  const big = '<svg viewBox="0 0 10 10">' + '<circle cx="5" cy="5" r="1"/>'.repeat(600) + '</svg>';
  ed._ed._applySvg(big);
  assert.equal(ed._ed._state.elements, null, 'oversized SVG rejected');
  ed.destroy();
});

test('editor attachPresets wires the preset table', () => {
  setupDom();
  assert.doesNotThrow(() => attachPresets(PRESETS));
});

/* ======================================================================
 *  Editor — UMD build equivalence
 * ==================================================================== */

test('editor UMD build exposes the API (CJS + global)', () => {
  const require = createRequire(import.meta.url);
  const Umd = require('../dist/jexnevexa-motion-editor.js');
  assert.equal(typeof Umd, 'object');
  assert.equal(Umd.version, '2.0.6');
  assert.equal(typeof Umd.create, 'function');
  assert.equal(typeof Umd.attachPresets, 'function');
  assert.equal(globalThis.JexMotionEditor, Umd);
});

/* ======================================================================
 *  Wind field — internal behaviour (deterministic, no DOM)
 * ==================================================================== */

test('wind field updates and samples a vector', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 5, autoStart: false });
  await scene.ready;
  const out = { x: 0, y: 0 };
  scene.wind.update(0.016, 1);
  scene.wind.sample(100, 100, out);
  assert.ok(Number.isFinite(out.x) && Number.isFinite(out.y));
});

test('wind snapshot is bounded to 0..360 degrees', async () => {
  const scene = makeScene(null, { preset: 'autumn', count: 5, autoStart: false });
  await scene.ready;
  for (let i = 0; i < 60; i++) scene.wind.update(0.05, 1);
  const snap = scene.wind.snapshot();
  assert.ok(snap.direction >= 0 && snap.direction < 360);
  assert.ok(snap.strength >= 0);
});

/* ======================================================================
 *  2.0.1 security regression tests
 * ==================================================================== */

/* DOM shim whose nodes record innerHTML writes (for sanitizer checks). */
function setupRecordingDom() {
  const body = makeDiv();
  body.tagName = 'BODY';
  const innerLog = [];
  const mkNode = () => {
    const n = makeDiv();
    let html = '';
    Object.defineProperty(n, 'innerHTML', {
      get: () => html,
      set(v) { html = String(v); innerLog.push(String(v)); }
    });
    Object.defineProperty(n, 'textContent', {
      get: () => html,
      set(v) { html = String(v); }
    });
    Object.defineProperty(n, 'ownerDocument', {
      get: () => globalThis.document
    });
    return n;
  };
  globalThis.document = {
    body, head: makeDiv(),
    documentElement: { clientWidth: W, clientHeight: H },
    hidden: false,
    createElement: (t) => {
      if (t === 'canvas') return makeCanvas();
      const n = mkNode();
      n.tagName = n.nodeName = String(t).toUpperCase();
      return n;
    },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}, removeEventListener: () => {}
  };
  globalThis.window = globalThis;
  globalThis.innerWidth = W; globalThis.innerHeight = H;
  globalThis.devicePixelRatio = 1;
  globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
  globalThis.getComputedStyle = () => ({ position: 'static' });
  globalThis.matchMedia = () => ({
    matches: false, addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}
  });
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  globalThis.performance = globalThis.performance || { now: () => Date.now() };
  globalThis.requestAnimationFrame = () => 1; globalThis.cancelAnimationFrame = () => {};
  return { body, innerLog };
}

test('sanitizeSvg strips the 7 known bypass payloads', async () => {
  const { innerLog } = setupRecordingDom();
  const payloads = [
    '<svg><iframe src="https://evil.example/x"></iframe></svg>',
    '<svg><use href="data:image/svg+xml;base64,PHN2Zz48c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+PC9zdmc+"/></svg>',
    '<svg><image href="javascript:alert(1)"></image></svg>',
    '<svg><style>@import url(evil.css);</style></svg>',
    '<svg><animate href="#x" attributeName="y"></animate></svg>',
    '<svg><a href="javascript:alert(1)"><circle r="9"/></a></svg>',
    '<svg>&lt;script&gt;alert(1)&lt;/script&gt;</svg>',
  ];
  for (const p of payloads) {
    const scene = create(null, { preset: 'sakura', count: 1, autoStart: false,
      elements: [{ svg: p, weight: 1 }] });
    await scene.ready;
    scene.burst(400, 300, { count: 1 });
    await Promise.resolve();
  }
  const joined = innerLog.join('\n').toLowerCase();
  for (const banned of ['iframe', 'use href', 'image href', '@import', 'animate href',
                        'href="javascript', '<script', 'alert(1)']) {
    assert.ok(!joined.includes(banned), `payload leaked into innerHTML: ${banned}\nlog:\n${joined}`);
  }
  // Safe content must survive: circle markup still renders.
  const { innerLog: log2 } = setupRecordingDom();
  const scene2 = create(null, { preset: 'sakura', count: 1, autoStart: false,
    elements: [{ svg: '<svg><circle cx="6" cy="6" r="6" fill="#fff"/></svg>', weight: 1 }] });
  await scene2.ready;
  scene2.burst(400, 300, { count: 1 });
  await Promise.resolve();
  assert.ok(log2.some(h => h.includes('circle')), 'safe SVG was stripped');
});

test('burst() count is capped and non-finite counts are a no-op', async () => {
  const { body } = setupRecordingDom();
  const scene = create(null, { preset: 'sakura', count: 3, autoStart: false });
  await scene.ready;
  const fg = scene.layers.find((L) => L.role === 'foreground') || scene.layers[0];
  let warned = 0;
  const origWarn = console.warn; console.warn = () => { warned++; };
  try {
    fg.spawnBurstAt(400, 300, { count: 1e9 });
    assert.ok(fg.particles.length <= 8000, 'live-particle cap violated');
    const before = fg.particles.length;
    fg.spawnBurstAt(NaN, 300, { count: 5 });   // non-finite coords -> no-op
    fg.spawnBurstAt(400, 300, { count: 'x' }); // non-number count -> no-op
    assert.equal(fg.particles.length, before);
    assert.ok(warned >= 2, 'clamps should warn');
  } finally { console.warn = origWarn; }
});

test('resize listener is removed on destroy (added == removed)', async () => {
  const body = setupRecordingDom().body;
  let added = 0, removed = 0;
  const add = globalThis.addEventListener, rem = globalThis.removeEventListener;
  globalThis.addEventListener = (t) => { if (t === 'resize') added++; };
  globalThis.removeEventListener = (t) => { if (t === 'resize') removed++; };
  try {
    for (let i = 0; i < 25; i++) {
      const scene = create(null, { preset: 'sakura', count: 2, autoStart: false });
      await scene.ready;
      scene.destroy();
    }
    assert.equal(added, removed, `resize listener leak: +${added - removed}`);
  } finally {
    globalThis.addEventListener = add; globalThis.removeEventListener = rem;
  }
});

test('hostile preset without profile.swayFreq no longer crashes', async () => {
  setupRecordingDom();
  const hostile = { name: 'hostile', profile: { fall: [10, 20] } }; // no swayFreq
  registerPreset('hostile-check', hostile);
  const scene = create(null, { preset: 'hostile-check', count: 4, autoStart: false });
  await scene.ready;
  scene.burst(100, 100, { count: 2 });
  await Promise.resolve();
  assert.ok(Array.isArray(scene.layers));
});

test('burst()/destroy() are safe after destroy (idempotent)', async () => {
  const { body } = setupRecordingDom();
  const scene = create(null, { preset: 'sakura', count: 2, autoStart: false });
  await scene.ready;
  scene.destroy();
  scene.destroy();                                    // idempotent
  assert.doesNotThrow(() => scene.burst(10, 10, { count: 3 }));
});

test('image element with javascript: src is rejected before load', async () => {
  const { body } = setupRecordingDom();
  let imgSrcAssigned = '';
  globalThis.Image = class { set src(v) { imgSrcAssigned = String(v); } get src() { return imgSrcAssigned; } };
  try {
    const scene = create(null, { preset: 'sakura', count: 1, autoStart: false,
      elements: [{ image: 'javascript:alert(1)', weight: 1 }] });
    await scene.ready;
    assert.notEqual(imgSrcAssigned, 'javascript:alert(1)');
  } finally { delete globalThis.Image; }
});

test('DOM image attach builds nodes with setAttribute (no string-concat src)', async () => {
  const { innerLog } = setupRecordingDom();
  // Image stub: records every src assignment and "loads" synchronously.
  let loaded = '';
  globalThis.Image = class {
    set src(v) { loaded = String(v); this.naturalWidth = 32; this.naturalHeight = 32; if (this.onload) this.onload(); }
    get src() { return loaded; }
  };
  try {
    const scene = create(null, { preset: 'sakura', count: 1, autoStart: false,
      renderer: 'dom', elements: [{ image: 'https://example.com/leaf.png', weight: 1 }] });
    await scene.ready;
    assert.equal(scene.assets.defs.length, 1);
    assert.equal(scene.assets.defs[0].type, 'image');
    assert.equal(loaded, 'https://example.com/leaf.png');
    scene.burst(100, 100, { count: 1 });
    await Promise.resolve(); await Promise.resolve();
    // Real regression assertion (was a vacuous `assert.ok(true)` in 2.0.1):
    // no innerHTML write may contain <img markup or the literal "undefined".
    assert.ok(innerLog.length >= 0);
    for (const html of innerLog) {
      assert.ok(!/<img/i.test(html), 'img markup leaked into innerHTML: ' + html);
      assert.ok(!String(html).includes('undefined'), 'literal "undefined" written into innerHTML: ' + html);
    }
    scene.destroy();
  } finally { delete globalThis.Image; }
});


test('count is clamped on create/set/data-attribute paths (MOT-001)', async () => {
  setupRecordingDom();
  let warned = 0;
  const origWarn = console.warn; console.warn = () => { warned++; };
  try {
    // Constructor path: 1e9 must boot clamped (used to FATAL-OOM in 1.8 s).
    const scene = create(null, { preset: 'sakura', count: 1e9, autoStart: false });
    await scene.ready;
    assert.equal(scene.cfg.count, 8000, 'cfg.count must clamp to the cap');
    for (const L of scene.layers) assert.ok(L.target <= 8000, 'layer target cap');
    // The fill path stays bounded: 40 frames never approach the old cliff.
    for (let i = 0; i < 40; i++) scene.frame(0.05, i * 0.05);
    const live = scene.layers.reduce((a, L) => a + L.particles.length, 0);
    assert.ok(live <= 8000, 'live particles must stay under the cap, got ' + live);
    scene.destroy();
    // Live-patch path.
    const s2 = create(null, { preset: 'sakura', count: 3, autoStart: false });
    await s2.ready;
    s2.set({ count: 1e7 });
    await Promise.resolve(); await Promise.resolve();
    assert.equal(s2.cfg.count, 8000, 'set({count}) must clamp');
    for (const L of s2.layers) assert.ok(L.target <= 8000);
    s2.destroy();
    // Data-attribute path.
    const node = makeDiv();
    node.getAttribute = (n) => n === 'data-jex-motion' ? 'sakura'
      : n === 'data-jex-motion-count' ? '10000000' : null;
    globalThis.document.querySelectorAll = (sel) => sel === '[data-jex-motion]' ? [node] : [];
    const scenes = init();
    globalThis.document.querySelectorAll = () => [];
    await scenes[0].ready;
    assert.equal(scenes[0].cfg.count, 8000, 'data-jex-motion-count must clamp');
    for (const L of scenes[0].layers) assert.ok(L.target <= 8000);
    scenes[0].destroy();
    assert.ok(warned >= 3, 'clamped counts must warn (got ' + warned + ')');
    // Normal counts behave identically.
    const s3 = create(null, { preset: 'sakura', count: 40, autoStart: false });
    await s3.ready;
    assert.equal(s3.cfg.count, 40);
    s3.destroy();
  } finally { console.warn = origWarn; }
});

test('builtin preset elements survive sanitization round-trip (MOT-005)', async () => {
  const { innerLog } = setupRecordingDom();
  for (const name of ['sakura', 'summer', 'autumn', 'winter']) {
    const scene = create(null, { preset: name, count: 2, autoStart: false });
    await scene.ready;
    assert.ok(scene.assets.defs.length >= 1, name + ': elements prepared');
    for (const def of PRESETS[name].elements) {
      const prepared = scene.assets.byId(def.id);
      assert.ok(prepared, name + '/' + def.id + ' missing from prepared assets');
      assert.ok(prepared.markup && prepared.markup.startsWith('<svg'), name + '/' + def.id + ' markup');
      // Every url(#id) paint reference must resolve to a gradient id that
      // survived the sanitizer (2.0.1 dropped radialGradient → dangling refs).
      const refs = [...prepared.markup.matchAll(/url\(#([\w-]+)\)/g)].map((m) => m[1]);
      for (const id of refs) {
        assert.ok(prepared.markup.includes('id="' + id + '"'),
          name + '/' + def.id + ': gradient id ' + id + ' lost by sanitizer');
      }
      if (/<radialGradient/i.test(def.svg)) {
        assert.ok(/<radialgradient/i.test(prepared.markup),
          name + '/' + def.id + ': radialGradient dropped by sanitizer');
      }
    }
    scene.destroy();
  }
  // Render visibility restored in the DOM renderer: the sanitized gradient
  // markup reaches the innerHTML sink with its ids intact.
  const scene = create(null, { preset: 'summer', count: 1, autoStart: false, renderer: 'dom' });
  await scene.ready;
  scene.burst(10, 10, { count: 2 });
  await Promise.resolve(); await Promise.resolve();
  const joined = innerLog.join('');
  assert.ok(/<radialgradient/i.test(joined), 'radialGradient markup never reached the DOM sink');
  // Pick-agnostic sink check (suite stabilization, 2.0.6): the burst draws
  // whatever assets.pick() returns on the UNSEEDED rng — summer is firefly
  // (weight 4) + spark (weight 1), and two spark picks happened often
  // enough (~1 run in 16, measured on 2.0.5 and 2.0.6 alike) to flake the
  // old `id="zf-ff"` literal. The property under test is that every
  // MOUNTED gradient kept a resolvable id, whichever element was drawn.
  const sinkRefs = [...joined.matchAll(/url\(#([\w-]+)\)/g)].map((m) => m[1]);
  assert.ok(sinkRefs.length > 0, 'no gradient paint reference reached the DOM sink');
  for (const id of sinkRefs) {
    assert.ok(joined.includes('id="' + id + '"'),
      'gradient id ' + id + ' lost at the DOM sink');
  }
  scene.destroy();
});

test('wrong-typed preset values degrade with a warning, not a crash (MOT-006/007)', async () => {
  setupRecordingDom();
  let warned = 0;
  const origWarn = console.warn; console.warn = () => { warned++; };
  try {
    // preset: [] used to crash: TypeError in WindField (cfg.direction of undefined).
    const a = create(null, { preset: [], count: 5, autoStart: false });
    await a.ready;
    assert.ok(Array.isArray(a.layers) && a.layers.length === 2, 'scene must boot');
    assert.equal(a.cfg.wind.direction, 165, 'DEFAULTS must survive the bad preset');
    a.destroy();
    // preset: {layers:'x'} used to crash: TypeError in _buildLayers (.enabled).
    const b = create(null, { preset: { layers: 'x' }, count: 5, autoStart: false });
    await b.ready;
    assert.ok(Array.isArray(b.layers) && b.layers.length === 2, 'default layers restored');
    b.destroy();
    // layers:{background:null} — same crash class.
    const c = create(null, { layers: { background: null }, count: 3, autoStart: false });
    await c.ready;
    assert.ok(Array.isArray(c.layers) && c.layers.length === 2);
    c.destroy();
    assert.ok(warned >= 3, 'each fallback must warn (got ' + warned + ')');
  } finally { console.warn = origWarn; }
});

test('isSafeAssetUrl rejects control-char/whitespace scheme smuggling (MOT-002)', async () => {
  setupRecordingDom();
  const fetched = [];
  globalThis.fetch = async (url) => {
    fetched.push(String(url));
    return { ok: true, text: async () => '<svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="4" fill="#f00"/></svg>' };
  };
  try {
    const smuggled = [
      'java\tscript:alert(1)', 'java\0script:alert(1)', 'java\nscript:alert(1)',
      ' javascript:alert(1)', '\tjavascript:alert(1)', '\njavascript:alert(1)',
    ];
    for (const evil of smuggled) {
      const scene = create(null, { preset: 'sakura', count: 1, autoStart: false,
        elements: [{ src: evil, weight: 1 }] });
      await scene.ready;
      assert.equal(scene.assets.defs.length, 0, 'smuggled scheme must not load: ' + JSON.stringify(evil));
      scene.destroy();
    }
    assert.equal(fetched.length, 0, 'no fetch may fire for smuggled schemes');
    // Safe control still loads through the same path.
    const ok = create(null, { preset: 'sakura', count: 1, autoStart: false,
      elements: [{ src: 'https://example.com/ok.svg', weight: 1 }] });
    await ok.ready;
    assert.equal(ok.assets.defs.length, 1);
    assert.deepEqual(fetched, ['https://example.com/ok.svg']);
    ok.destroy();
  } finally { delete globalThis.fetch; }
});

test('deepMerge skips __proto__/constructor/prototype keys (MOT-004)', async () => {
  setupRecordingDom();
  const scene = create(null, { count: 2, autoStart: false });
  await scene.ready;
  scene.set(JSON.parse('{"__proto__":{"polluted":"viaSet"}}'));
  scene.set('constructor.prototype.polluted', 'z');
  assert.equal(({}).polluted, undefined, 'global pollution');
  assert.equal(Object.getPrototypeOf(scene.cfg), Object.prototype,
    'merged cfg prototype must stay Object.prototype');
  scene.destroy();
  // init() data-attribute JSON variant.
  const node = makeDiv();
  node.getAttribute = (n) => n === 'data-jex-motion-options'
    ? '{"__proto__":{"polluted":"viaJSON"},"count":3}' : null;
  globalThis.document.querySelectorAll = (sel) => sel === '[data-jex-motion]' ? [node] : [];
  init();
  globalThis.document.querySelectorAll = () => [];
  assert.equal(({}).polluted, undefined, 'global pollution via init() JSON');
});

test('create() without a DOM throws a clean TypeError (MOT-012)', () => {
  setupDom();
  const doc = globalThis.document;
  delete globalThis.document;
  try {
    assert.throws(
      () => create(null, {}),
      (e) => e instanceof TypeError && /DOM environment/.test(e.message)
    );
  } finally {
    globalThis.document = doc;
  }
});

test('Layer.destroy sets the destroyed flag; spawnBurstAt warns after destroy (MOT-013)', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 3, autoStart: false });
  await scene.ready;
  const layer = scene.layers[0];
  assert.equal(layer.destroyed, false);
  scene.destroy();
  assert.equal(layer.destroyed, true, 'Layer.destroy must set the flag');
  let warned = 0;
  const origWarn = console.warn; console.warn = () => { warned++; };
  try {
    layer.spawnBurstAt(10, 10, { count: 5 });
    assert.equal(warned, 1, 'the destroyed-guard must now fire');
    assert.equal(layer.particles.length, 0);
  } finally { console.warn = origWarn; }
});

test('shared container keeps its class until the last scene is destroyed (MOT-023)', async () => {
  setupRecordingDom();
  const host = makeDiv();
  const cls = new Set();
  host.classList = {
    add: (c) => cls.add(c), remove: (c) => cls.delete(c),
    toggle() {}, contains: (c) => cls.has(c),
  };
  const s1 = create(host, { count: 2, autoStart: false });
  const s2 = create(host, { count: 2, autoStart: false });
  await Promise.all([s1.ready, s2.ready]);
  assert.ok(cls.has('jexnevexa-motion-container'), 'container class added');
  s1.destroy();
  assert.ok(cls.has('jexnevexa-motion-container'), 'class stripped while a sibling scene is still active');
  s2.destroy();
  assert.ok(!cls.has('jexnevexa-motion-container'), 'class removed with the last scene');
});

test('layers.background.enabled patch rebuilds the layer set (MOT-008, core side)', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 10, autoStart: false });
  await scene.ready;
  assert.equal(scene.layers.length, 2);
  scene.set({ layers: { background: { enabled: false } } });
  assert.equal(scene.cfg.layers.background.enabled, false);
  assert.equal(scene.layers.length, 1, 'background layer must be torn down');
  assert.equal(scene.layers[0].role, 'foreground');
  scene.set({ layers: { background: { enabled: true } } });
  assert.equal(scene.layers.length, 2, 'background layer must come back');
  scene.destroy();
});

test('editor switches have labels, state and working wiring (MOT-008, editor side)', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 6, autoStart: false });
  await scene.ready;
  globalThis.location = { hostname: 'localhost', protocol: 'http:', search: '' };
  const ed = createEditor(scene, { enabled: true });
  const internal = ed._ed;
  const labels = [];
  const boxes = [];
  (function walk(n) {
    if (!n) return;
    const cn = String(n.className || '');
    if (n.tagName === 'SPAN' && /__label$/.test(cn) && /__switch/.test(n.parentNode && String(n.parentNode.className || ''))) {
      labels.push(n.textContent);
    }
    if (n.tagName === 'INPUT' && n.attrs && n.attrs.type === 'checkbox') boxes.push(n);
    (n.childNodes || []).forEach(walk);
  })(internal._root);
  assert.ok(labels.includes('Background layer'), 'bg switch label missing: ' + JSON.stringify(labels));
  assert.ok(labels.includes('Adaptive quality'), 'adaptive switch label missing: ' + JSON.stringify(labels));
  assert.ok(boxes.length >= 3, 'bg/adaptive/applyPalette switches must exist');
  const bgBox = boxes.find((b) => b.parentNode && b._listeners && b._listeners.change
    && String(b.parentNode.childNodes[0] && b.parentNode.childNodes[0].textContent) === 'Background layer');
  assert.ok(bgBox, 'the Background-layer switch must be wired');
  assert.equal(bgBox.attrs.checked, 'checked', 'bg switch initial state must be true');
  // Flip the switch through its real change handler.
  bgBox.checked = false;
  bgBox._listeners.change();
  await Promise.resolve(); await Promise.resolve();
  assert.equal(scene.cfg.layers.background.enabled, false, 'switch must reach the engine');
  assert.equal(scene.layers.length, 1, 'engine must rebuild the layer set');
  ed.destroy();
  scene.destroy();
});

test('editor season switch rebuilds the scene with the new preset (MOT-009)', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 4, autoStart: false });
  await scene.ready;
  globalThis.location = { hostname: 'localhost', protocol: 'http:', search: '' };
  attachPresets(PRESETS);
  const ed = createEditor(scene, { enabled: true });
  const before = scene.assets.defs.map((d) => d.id).sort().join(',');
  assert.ok(before.includes('petal'), 'sakura elements before switch');
  ed._ed._onSeason('winter');
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  const after = scene.assets.defs.map((d) => d.id).sort().join(',');
  assert.equal(after, 'snow-dot,snowflake', 'elements must switch to the winter preset');
  assert.deepEqual(scene.cfg.profile.fall, [16, 34], 'motion profile must switch');
  assert.equal(scene.cfg.wind.strength, 16, 'wind tuning must switch');
  assert.equal(scene.presetName, 'winter');
  ed.destroy();
  scene.destroy();
});

test('editor Reset restores the preset elements (MOT-010)', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 3, autoStart: false, renderer: 'dom' });
  globalThis.location = { hostname: 'localhost', protocol: 'http:', search: '' };
  const ed = createEditor(scene, { enabled: true });
  const before = scene.assets.defs.map((d) => d.id).sort().join(',');
  ed._ed._applySvg('<svg viewBox="0 0 8 8"><rect x="0" y="0" width="8" height="8" fill="currentColor"/></svg>');
  await Promise.resolve(); await Promise.resolve();
  const afterApply = scene.assets.defs.map((d) => d.id).sort().join(',');
  assert.notEqual(afterApply, before, 'custom element applied');
  ed._ed._resetSvg();
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  const afterReset = scene.assets.defs.map((d) => d.id).sort().join(',');
  assert.equal(afterReset, before, 'reset must restore the preset element set');
  ed.destroy();
  scene.destroy();
});

test('editor handle exposes hide()/show() (MOT-015)', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 3, autoStart: false });
  globalThis.location = { hostname: 'localhost', protocol: 'http:', search: '' };
  const ed = createEditor(scene, { enabled: true });
  assert.equal(typeof ed.hide, 'function');
  assert.equal(typeof ed.show, 'function');
  assert.doesNotThrow(() => { ed.hide(); ed.show(); });
  assert.equal(ed.isMounted(), true);
  ed.destroy();
  scene.destroy();
});

test('editor apply patch keeps every sub-key per group (scheduleApply merge)', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 3, autoStart: false });
  await scene.ready;
  globalThis.location = { hostname: 'localhost', protocol: 'http:', search: '' };
  const ed = createEditor(scene, { enabled: true });
  const internal = ed._ed;
  // The old Object.assign merge kept only the LAST sub-key per group
  // (performance.adaptive was always clobbered by performance.reducedMotion).
  const captured = [];
  const origSet = scene.set.bind(scene);
  scene.set = (patch) => { captured.push(patch); return origSet(patch); };
  // Drive the real rAF apply with a synthetic frame pump.
  let rafFn = null;
  const origRaf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (fn) => { rafFn = fn; return 1; };
  try {
    internal._state.hue = 90;
    internal._state.sat = 0.5;
    internal._state.adaptive = false;
    internal._scheduleApply();
    assert.ok(rafFn, 'apply must be scheduled on rAF');
    rafFn();
    assert.equal(captured.length, 1, 'one patch per apply frame');
    const patch = captured[0];
    assert.equal(patch.color.hue, 90, 'color.hue must survive the merge');
    assert.equal(patch.color.saturation, 0.5, 'color.saturation must survive the merge');
    assert.equal(patch.performance.adaptive, false, 'performance.adaptive must survive the merge');
    assert.equal(patch.performance.reducedMotion, 'freeze', 'reducedMotion must still be present');
  } finally {
    globalThis.requestAnimationFrame = origRaf;
    ed.destroy();
    scene.destroy();
  }
});

test('string image elements load as src and never render "undefined" (MOT-011)', async () => {
  const { innerLog } = setupRecordingDom();
  let loaded = '';
  globalThis.Image = class {
    set src(v) { loaded = String(v); this.naturalWidth = 32; this.naturalHeight = 32; if (this.onload) this.onload(); }
    get src() { return loaded; }
  };
  try {
    const scene = create(null, { preset: 'sakura', count: 1, autoStart: false, renderer: 'dom',
      elements: [{ image: 'https://example.com/leaf.png', weight: 1 }] });
    await scene.ready;
    assert.equal(loaded, 'https://example.com/leaf.png', '{image:string} must load like {src}');
    assert.equal(scene.assets.defs[0].type, 'image');
    scene.burst(10, 10, { count: 1 });
    await Promise.resolve(); await Promise.resolve();
    for (const html of innerLog) {
      assert.ok(!String(html).includes('undefined'), 'literal "undefined" in sink: ' + html);
    }
    scene.destroy();
    // An element that prepares to nothing is dropped with a warning.
    let warned = 0;
    const origWarn = console.warn; console.warn = () => { warned++; };
    const s2 = create(null, { preset: 'sakura', count: 1, autoStart: false,
      elements: [{ src: 'data:text/html,evil', weight: 1 }] });
    await s2.ready;
    assert.equal(s2.assets.defs.length, 0, 'unusable element dropped');
    assert.ok(warned >= 1, 'drop must warn');
    console.warn = origWarn;
    s2.destroy();
  } finally { delete globalThis.Image; }
});


test('sanitizer drops url()-wrapped and split-scheme attribute values (R3-MOT-001)', async () => {
  const { innerLog } = setupRecordingDom();
  // the sanitized markup (the value check must look INSIDE url(...) and
  // strip control chars before the scheme test).
  const evilFills = [
    'url(data:text/html,alert(1))',
    'url(java\tscript:alert(1))',
    'url(java\nscript:alert(1))',
    'url( data:text/html,alert(1) )',
    'url("data:text/html,alert(1)")',
    'URL(DATA:TEXT/HTML,alert(1))',
    'url(javascript\t:alert(1))',
    'url(vb\tscript:alert(1))',
    'url(url(javascript:alert(1)))',
  ];
  for (const fill of evilFills) {
    const scene = create(null, { preset: 'sakura', count: 1, autoStart: false,
      elements: [{ svg: `<svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="4" fill="${fill}"/></svg>`, weight: 1 }] });
    await scene.ready;
    const markup = scene.assets.defs[0].markup;
    assert.ok(!/javascript:|vbscript:|data:text\/html/i.test(markup),
      'scheme smuggle survived inside fill value: ' + JSON.stringify(fill) + ' -> ' + markup);
    scene.destroy();
  }
  // Safe paint values must survive the probe: url(#id) references and
  const grad = '<svg viewBox="0 0 8 8"><defs><radialGradient id="zf-t"><stop offset="0%" stop-color="currentColor"/></radialGradient></defs><circle cx="4" cy="4" r="4" fill="url(#zf-t)"/></svg>';
  const scene = create(null, { preset: 'summer', count: 2, autoStart: false, renderer: 'dom' });
  await scene.ready;
  scene.burst(10, 10, { count: 2 });
  await Promise.resolve(); await Promise.resolve();
  const joined = innerLog.join('');
  assert.ok(/<radialgradient/i.test(joined), 'builtin radialGradient must still reach the sink');
  scene.destroy();
  const scene2 = create(null, { preset: 'sakura', count: 1, autoStart: false, renderer: 'dom',
    elements: [{ svg: grad, weight: 1 }] });
  await scene2.ready;
  assert.ok(scene2.assets.defs[0].markup.includes('url(#zf-t)'), 'safe url(#id) paint value was stripped');
  scene2.destroy();
});

test('failed preset switch warns and keeps the previous scene (R3-MOT-002)', async () => {
  setupRecordingDom();
  let warned = 0;
  const warns = [];
  const origWarn = console.warn; console.warn = (m) => { warned++; warns.push(String(m)); };
  try {
    const scene = create(null, { preset: 'sakura', count: 4, autoStart: false });
    await scene.ready;
    const beforeIds = scene.assets.defs.map((d) => d.id).sort().join(',');
    const beforeCfg = scene.cfg;
    const beforeWind = scene.cfg.wind.strength;
    const beforeLayerCount = scene.layers.length;
    // prepare() rejects: unsupported element definition
    scene.set({ preset: { name: 'broken', elements: [{ foo: 1 }] } });
    scene.ready.catch(() => {});
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    const afterIds = scene.assets.defs.map((d) => d.id).sort().join(',');
    assert.ok(warns.some((w) => /Preset switch failed/.test(w)),
      'the failed switch must warn, not stay silent (got: ' + JSON.stringify(warns) + ')');
    assert.equal(afterIds, beforeIds, 'previous element set must be restored, not a blank scene');
    assert.equal(scene.cfg, beforeCfg, 'the previous config object must be rolled back');
    assert.equal(scene.cfg.wind.strength, beforeWind, 'wind tuning must be rolled back');
    assert.equal(scene.presetName, 'sakura', 'presetName must be rolled back');
    assert.equal(scene.layers.length, beforeLayerCount, 'layer set must stay intact');
    // The scene still works: a good switch after the failed one still applies.
    scene.set({ preset: 'winter' });
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    const ids2 = scene.assets.defs.map((d) => d.id).sort().join(',');
    assert.equal(ids2, 'snow-dot,snowflake', 'a good switch after a failed one must work');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('set() after destroy is a warned no-op that mounts nothing (R3-MOT-003)', async () => {
  setupRecordingDom();
  const host = makeDiv();
  const scene = create(host, { preset: 'sakura', count: 4, autoStart: false });
  await scene.ready;
  assert.ok(host.childNodes.length >= 1, 'stages mounted while live');
  scene.destroy();
  const afterDestroy = host.childNodes.length;
  let warned = 0;
  const origWarn = console.warn; console.warn = () => { warned++; };
  try {
    // Structural patch post-destroy: used to mount a zombie layer/stage.
    scene.set({ layers: { background: { enabled: false } } });
    scene.set('layers.background.enabled', true);
    scene.set({ count: 50 });
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(host.childNodes.length, afterDestroy, 'no new stage may mount on a destroyed scene');
    assert.equal(scene.layers.filter((L) => !L.destroyed).length, 0, 'no zombie (live) layers may exist');
    assert.ok(warned >= 1, 'post-destroy set() must warn');
    assert.equal(scene.cfg.count, 4, 'post-destroy set() must not mutate cfg');
  } finally { console.warn = origWarn; }
});

test('isSafeAssetUrl keeps space-containing relative URLs (R3-MOT-004)', async () => {
  setupRecordingDom();
  const imgSrcs = [];
  globalThis.Image = class {
    set src(v) { imgSrcs.push(String(v)); this.naturalWidth = 32; this.naturalHeight = 32; if (this.onload) this.onload(); }
    get src() { return imgSrcs[imgSrcs.length - 1] || ''; }
  };
  try {
    // Unencoded relative paths with spaces worked in 2.0.1, were wrongly
    // dropped by 2.0.2's blanket space rejection.
    const scene = create(null, { preset: 'sakura', count: 1, autoStart: false,
      elements: [{ src: 'my image.png', weight: 1 }, { src: 'a b/rel.png', weight: 1 }] });
    await scene.ready;
    assert.equal(scene.assets.defs.length, 2, 'space-containing relative URLs must load');
    assert.deepEqual(imgSrcs, ['my image.png', 'a b/rel.png']);
    scene.destroy();
    // Security properties intact: scheme smuggling still rejected.
    const smuggled = ['java\tscript:alert(1)', ' javascript:alert(1)', '\njavascript:alert(1)', 'javascript\0:alert(1)'];
    for (const evil of smuggled) {
      const s = create(null, { preset: 'sakura', count: 1, autoStart: false,
        elements: [{ src: evil, weight: 1 }] });
      await s.ready;
      assert.equal(s.assets.defs.length, 0, 'smuggled scheme must still be rejected: ' + JSON.stringify(evil));
      s.destroy();
    }
  } finally { delete globalThis.Image; }
});

test('editor getConfig() exports the scene seed (R3-MOT-005)', async () => {
  const scene = makeScene(null, { preset: 'sakura', count: 3, autoStart: false, seed: 'my-seed-123' });
  await scene.ready;
  globalThis.location = { hostname: 'localhost', protocol: 'http:', search: '' };
  const ed = createEditor(scene, { enabled: true });
  const cfg = ed.getConfig();
  assert.equal(cfg.seed, 'my-seed-123', 'the scene seed must be exported, not a hardcoded string');
  ed.destroy();
  scene.destroy();
  // An auto-seeded scene exports null (the truthful config value).
  const scene2 = makeScene(null, { preset: 'sakura', count: 3, autoStart: false });
  await scene2.ready;
  const ed2 = createEditor(scene2, { enabled: true });
  assert.equal(ed2.getConfig().seed, null);
  ed2.destroy();
  scene2.destroy();
});


/* A minimal Element global so normalizeElement's `def instanceof Element`
 * branch is well-defined while exercising the designed TypeError path. */
function withStubElement(fn) {
  const orig = globalThis.Element;
  globalThis.Element = class StubEl { constructor() { this.nodeName = 'DIV'; } };
  try { return fn(); } finally {
    if (orig === undefined) delete globalThis.Element; else globalThis.Element = orig;
  }
}

/** Flush microtasks + a couple of timer turns so async prepares settle. */
const settle = async (n = 4) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };

/** Sanitize one custom SVG and return the prepared markup of element 0. */
async function sanitizeMarkup(svg) {
  const scene = create(null, { count: 1, autoStart: false, elements: [{ svg, weight: 1 }] });
  await scene.ready.catch(() => {});
  const markup = (scene.assets.defs[0] && scene.assets.defs[0].markup) || '';
  scene.destroy();
  return markup;
}

/** Decode CSS backslash escapes the way a CSS tokenizer would (mirror of the
 * sanitizer probe) for asserting on the sink bytes. */
const cssUnescapeForTest = (v) => String(v)
  .replace(/\\([0-9a-fA-F]{1,6})(\s?)/g, (m, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/\\(.)/g, '$1');

const CIRCLE_FILLED = (fill) =>
  `<svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="4" fill="${fill}"/></svg>`;
const BROKEN_PRESET = (name) => ({ name, elements: [{ foo: 1 }] });

test('live set({elements:[broken]}) warns and keeps the previous elements (R4-MOT-001)', async () => {
  setupRecordingDom();
  const warns = [];
  const origWarn = console.warn; console.warn = (m) => { warns.push(String(m)); };
  try {
    const scene = create(null, { preset: 'sakura', count: 4, autoStart: false });
    await scene.ready;
    const beforeIds = scene.assets.defs.map((d) => d.id).sort().join(',');
    // The B5 sequence: this used to be a floating promise -> unhandled
    // rejection (Node default config exits 1) + silently blanked scene.
    withStubElement(() => scene.set({ elements: [{ foo: 1 }] }));
    await settle();
    assert.ok(warns.some((w) => /Element update failed — keeping the previous elements/.test(w)),
      'the failed element update must warn (got: ' + JSON.stringify(warns) + ')');
    assert.equal(scene.assets.defs.map((d) => d.id).sort().join(','), beforeIds,
      'previous element set must be kept, not a blank scene');
    assert.ok(scene.assets.defs.length > 0, 'scene must not be blank');
    // Mixed [valid, broken] behaves all-or-nothing the same way.
    scene.set({ elements: ['<svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="4"/></svg>', { foo: 9 }] });
    await settle();
    assert.equal(scene.assets.defs.map((d) => d.id).sort().join(','), beforeIds,
      'mixed valid+broken array must also keep the previous elements');
    // A valid update after failures still applies (scene not wedged).
    scene.set({ elements: [{ svg: CIRCLE_FILLED('#abc'), weight: 1 }] });
    await settle();
    assert.equal(scene.assets.defs.length, 1, 'a valid element update after failures must apply');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('constructor broken elements still reject via ready — catchable, unchanged (R4-MOT-001)', async () => {
  setupRecordingDom();
  const scene = withStubElement(() =>
    create(null, { count: 2, autoStart: false, elements: [{ foo: 1 }] }));
  await assert.rejects(scene.ready, (e) =>
    /Unsupported element definition/.test(e && e.message));
  // The live-patch path on a booted scene is the warned no-op above; both
  // behaviors coexist by design.
});

test('sanitizer rejects CSS-backslash-escaped schemes inside url() (R4-MOT-002)', async () => {
  setupRecordingDom();
  const escapes = [
    'url(java\\script:alert(1))',                    // \s -> s
    'url(\\6a avascript:alert(1))',                  // hex escape + consumed space
    "url('\\6a avascript:alert(1)')",                // quoted payload
    'url(\\6A avascript:alert(1))',                  // uppercase hex
    'url(data\\:text/html,x)',                       // escaped colon
    'url(java\\script\\:alert(1))',                  // both
    'url(\\6a\\61\\76\\61\\73\\63\\72\\69\\70\\74\\3a alert(1))', // full hex
    'url(url(\\6a avascript:alert(1)))',             // nested wrapper + escape
    'url(java\\2028 script:alert(1))',                // escape that DECODES to a separator (MOT-002 x MOT-004)
    'fill:u\\72 l(javascript:alert(1))',              // escaped scheme word start
  ];
  for (const fill of escapes) {
    const markup = await sanitizeMarkup(CIRCLE_FILLED(fill));
    assert.ok(!/fill="/.test(markup),
      'CSS-escaped scheme must be dropped, got: ' + JSON.stringify(fill) + ' -> ' + markup);
    assert.ok(!/(?:javascript|vbscript|livescript|mocha)\s*:|data\s*:\s*text\s*\/\s*html/i
      .test(cssUnescapeForTest(markup)),
      'no CSS-decodable scheme may remain in the sink: ' + markup);
  }
  // Safe paint values containing no escapes survive untouched.
  for (const safe of ['url(#zf-grad)', 'url(#a b)', '#ff0000', 'red']) {
    const markup = await sanitizeMarkup(CIRCLE_FILLED(safe));
    assert.ok(markup.includes('fill="'), 'safe paint value was stripped: ' + safe + ' -> ' + markup);
  }
});

test('sanitizer strips unicode-separator-split schemes (R4-MOT-004)', async () => {
  setupRecordingDom();
  const splits = ['\u2028', '\u2029', '\u00A0', '\u200B', '\uFEFF', '\u3000', '\u202F', '\u2060'];
  for (const sep of splits) {
    const fill = 'url(java' + sep + 'script:alert(1))';
    const markup = await sanitizeMarkup(CIRCLE_FILLED(fill));
    assert.ok(!/fill="/.test(markup),
      'unicode separator (' + sep.codePointAt(0).toString(16) + ') scheme must be dropped: ' + markup);
  }
  for (const sep of splits) {
    const fill = 'data' + sep + ':text/html,x';
    const markup = await sanitizeMarkup(CIRCLE_FILLED(fill));
    assert.ok(!/fill="/.test(markup),
      'unicode separator in data: scheme must be dropped: ' + markup);
  }
});

test('double-broken preset switch rolls back to the last good scene (R4-MOT-003 B2)', async () => {
  setupRecordingDom();
  const warns = [];
  const origWarn = console.warn; console.warn = (m) => { warns.push(String(m)); };
  try {
    const scene = create(null, { preset: 'sakura', count: 4, autoStart: false });
    await scene.ready;
    const idsBefore = scene.assets.defs.map((d) => d.id).sort().join(',');
    const cfgBefore = scene.cfg;
    const windBefore = scene.cfg.wind.strength;
    withStubElement(() => {
      scene.set({ preset: BROKEN_PRESET('brokenA') });
      scene.set({ preset: BROKEN_PRESET('brokenB') });
    });
    await settle();
    // Both prepares reject: the rollback target must be the last GOOD scene,
    // not brokenA's half-switched config with brokenA's broken elements.
    assert.ok(warns.some((w) => /Preset switch failed — keeping the previous scene/.test(w)),
      'the failed switch must warn (got: ' + JSON.stringify(warns) + ')');
    assert.equal(scene.assets.defs.map((d) => d.id).sort().join(','), idsBefore,
      'double-broken switch must restore the good element set, not blank');
    assert.equal(scene.cfg, cfgBefore, 'the good config object must be rolled back');
    assert.equal(scene.cfg.wind.strength, windBefore, 'wind tuning must be rolled back');
    assert.equal(scene.presetName, 'sakura', 'presetName must be rolled back');
    // Recovery: a good switch after the double failure still applies.
    scene.set({ preset: 'winter' });
    await settle();
    assert.equal(scene.assets.defs.map((d) => d.id).sort().join(','), 'snow-dot,snowflake',
      'a good switch after the double-broken one must work');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('mixed-key patch on a failing preset switch is re-applied after rollback (R4-MOT-003 B3)', async () => {
  setupRecordingDom();
  const origWarn = console.warn; console.warn = () => {};
  try {
    const scene = create(null, { preset: 'sakura', count: 4, autoStart: false });
    await scene.ready;
    withStubElement(() => scene.set({ preset: BROKEN_PRESET('broken'), count: 5 }));
    await settle();
    assert.equal(scene.cfg.count, 5,
      'the explicit count:5 must survive the failed switch (was silently reverted to ' + scene.cfg.count + ')');
    assert.ok(scene.assets.defs.length > 0, 'previous elements must be kept');
    assert.equal(scene.presetName, 'sakura', 'presetName must be rolled back');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('network-down rollback keeps the fetched previous scene — no re-fetch (R4-MOT-003 B7)', async () => {
  setupRecordingDom();
  const fetched = [];
  globalThis.fetch = async (url) => {
    fetched.push(String(url));
    return { ok: true, text: async () => '<svg viewBox="0 0 8 8"><circle cx="4" cy="4" r="4" fill="#fff"/></svg>' };
  };
  const origWarn = console.warn; console.warn = () => {};
  try {
    const scene = withStubElement(() =>
      create(null, { count: 2, autoStart: false, elements: [{ src: 'http://remote.example/x.svg', weight: 1 }] }));
    await scene.ready;
    const idsBefore = scene.assets.defs.map((d) => d.id).join(',');
    assert.equal(fetched.length, 1, 'boot fetches the remote SVG exactly once');
    // Network goes down, then the switch fails: the rollback must restore the
    // PREPARED defs directly — re-fetching would blank the scene.
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
    withStubElement(() => scene.set({ preset: BROKEN_PRESET('broken7') }));
    await settle();
    assert.equal(scene.assets.defs.map((d) => d.id).join(','), idsBefore,
      'the previous (remotely fetched) element set must be restored, not re-fetched');
    assert.equal(fetched.length, 1, 'the rollback must not re-fetch over the network');
    scene.destroy();
  } finally {
    console.warn = origWarn;
    delete globalThis.fetch;
  }
});

test('preset/element arrays are copied into cfg, never shared (R4-MOT-005)', async () => {
  setupRecordingDom();
  const origWarn = console.warn; console.warn = () => {};
  try {
    // Constructor path: mutating the caller's options array post-create must
    // not flow into a later preset switch.
    const arr = [{ svg: CIRCLE_FILLED('#111'), weight: 1 }];
    const scene = create(null, { count: 2, autoStart: false, elements: arr });
    arr.push({ foo: 2 });
    await scene.ready;
    assert.notEqual(scene.cfg.elements, arr, 'cfg.elements must be a copy of the caller array');
    assert.equal((scene.cfg.elements || []).length, 1, 'caller-side push must not flow in');
    // Live preset switch: same isolation for the preset's elements.
    const mut = { name: 'mut', elements: [{ svg: CIRCLE_FILLED('#222'), weight: 1 }] };
    withStubElement(() => scene.set({ preset: mut }));
    mut.elements.push({ foo: 1 });
    await settle();
    assert.notEqual(scene.cfg.elements, mut.elements, 'preset elements must be copied');
    assert.equal((scene.cfg.elements || []).length, 1, 'caller-side push after the switch must not flow in');
    // The null sentinel restores the preset's ORIGINAL (unmutated) elements.
    scene.set({ elements: null });
    await settle();
    assert.equal(scene.assets.defs.length, 1,
      'set({elements:null}) must prepare the preset\'s original element set');
    // Live elements patch: same isolation.
    const arr2 = [{ svg: CIRCLE_FILLED('#333'), weight: 1 }];
    scene.set({ elements: arr2 });
    arr2.push({ foo: 3 });
    await settle();
    assert.notEqual(scene.cfg.elements, arr2, 'elements patch must be copied');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('repeated failed element sets stay warned, non-blank and recoverable (rollback hardening)', async () => {
  setupRecordingDom();
  const warns = [];
  const origWarn = console.warn; console.warn = (m) => { warns.push(String(m)); };
  try {
    const scene = create(null, { preset: 'sakura', count: 2, autoStart: false });
    await scene.ready;
    const idsBefore = scene.assets.defs.map((d) => d.id).sort().join(',');
    // Three broken updates in a row: only the newest may win the rollback.
    withStubElement(() => {
      scene.set({ elements: [{ foo: 1 }] });
      scene.set({ elements: [{ foo: 2 }] });
      scene.set({ elements: [{ foo: 3 }] });
    });
    await settle();
    assert.equal(warns.filter((w) => /Element update failed/.test(w)).length, 1,
      'exactly the newest failed update may warn (overtaken ones skip): ' + JSON.stringify(warns));
    assert.equal(scene.assets.defs.map((d) => d.id).sort().join(','), idsBefore,
      'the previous elements survive repeated failures');
    // A broken elements update immediately followed by a preset switch: the
    // preset switch must win cleanly (no cross-path rollback).
    warns.length = 0;
    withStubElement(() => {
      scene.set({ elements: [{ foo: 4 }] });
      scene.set({ preset: 'winter' });
    });
    await settle();
    assert.equal(scene.assets.defs.map((d) => d.id).sort().join(','), 'snow-dot,snowflake',
      'an overtaking preset switch must apply cleanly after a failed elements update');
    // set() during destroy: no warn storm, no restore, no throw.
    const destroyedWarns = warns.length;
    withStubElement(() => scene.set({ elements: [{ foo: 5 }] }));
    scene.destroy();
    await settle();
    assert.equal(scene.assets.defs.length, 0, 'destroyed scene stays empty');
    assert.ok(warns.length - destroyedWarns >= 0, 'destroy interleaving must not explode');
    // Scene was destroyed above; the run continues (process alive).
  } finally { console.warn = origWarn; }
});

test('a preset whose getters throw surfaces synchronously to the set() caller (rollback hardening)', async () => {
  setupRecordingDom();
  const scene = create(null, { preset: 'sakura', count: 2, autoStart: false });
  await scene.ready;
  const idsBefore = scene.assets.defs.map((d) => d.id).sort().join(',');
  const cfgBefore = scene.cfg;
  // Hostile getter inside the preset def: must surface synchronously (the
  // caller sees their own error), with the scene untouched.
  assert.throws(
    () => withStubElement(() => scene.set({ preset: { name: 'getter', get elements() { throw new Error('boom-getter'); } } })),
    /boom-getter/);
  await settle();
  assert.equal(scene.assets.defs.map((d) => d.id).sort().join(','), idsBefore,
    'elements stay intact after the getter throw');
  assert.equal(scene.cfg, cfgBefore, 'cfg stays intact after the getter throw');
  scene.destroy();
});


test('combined set({preset, elements}) rebuilds the layers and composes both halves (R4B-MOT-002)', async () => {
  setupRecordingDom();
  const origWarn = console.warn; console.warn = () => {};
  try {
    const scene = create(null, { preset: 'sakura', count: 4, autoStart: false });
    await scene.ready;
    // Reference: a plain winter switch (its layer signature).
    scene.set({ preset: 'winter' });
    await settle();
    const refBg = scene.layers.find((L) => L.role === 'background');
    const winterRef = { density: refBg.density, blur: refBg.blur };
    scene.set({ preset: 'sakura' });
    await settle();
    const sakuraLayers = scene.layers.slice();
    // The combined form on the same scene: the preset half must rebuild the
    // layers (the shared update token used to leave the preset's .then stale,
    // so the live Layer objects stayed the OLD preset's).
    scene.set({ preset: 'winter', elements: [{ svg: CIRCLE_FILLED('#666'), weight: 1 }] });
    await settle();
    const bg = scene.layers.find((L) => L.role === 'background');
    assert.equal(bg.density, winterRef.density,
      'combined switch must apply the preset layer density (live layer, not just cfg)');
    assert.equal(bg.blur, winterRef.blur,
      'combined switch must apply the preset layer blur');
    assert.ok(!scene.layers.some((L) => sakuraLayers.includes(L)),
      'the Layer objects must be rebuilt, not the previous preset\'s stale set');
    assert.equal(scene.cfg.preset, 'winter');
    assert.equal(scene.presetName, 'winter');
    // The elements half must compose after the switch's prepare settles.
    assert.equal(scene.assets.defs.length, 1,
      'the caller elements of a combined patch must be applied');
    assert.equal(scene.cfg.elements.length, 1,
      'cfg.elements must carry the caller elements after the combined patch');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('combined set({preset: broken, elements}) warns, rolls back and re-applies the elements (R4B-MOT-002)', async () => {
  setupRecordingDom();
  const warns = [];
  const origWarn = console.warn; console.warn = (m) => { warns.push(String(m)); };
  try {
    const scene = create(null, { preset: 'sakura', count: 4, autoStart: false });
    await scene.ready;
    const windBefore = scene.cfg.wind.strength;
    const densityBefore = scene.cfg.layers.background.density;
    // A broken preset riding in a combined patch used to fail with ZERO
    // diagnostics (its .catch was made stale by the elements half's token).
    withStubElement(() => scene.set({
      preset: {
        name: 'brokenX',
        wind: { strength: 55 },
        layers: { background: { density: 0.9, blur: 9, depth: 0.9, enabled: true } },
        elements: [{ foo: 9 }],
      },
      elements: [{ svg: CIRCLE_FILLED('#777'), weight: 1 }],
    }));
    await settle();
    assert.ok(warns.some((w) => /Preset switch failed — keeping the previous scene/.test(w)),
      'the failed preset half must warn (got: ' + JSON.stringify(warns) + ')');
    assert.equal(scene.cfg.wind.strength, windBefore,
      'the broken preset\'s wind must be rolled back (was silently kept)');
    assert.equal(scene.cfg.layers.background.density, densityBefore,
      'the broken preset\'s layers config must be rolled back');
    assert.equal(scene.presetName, 'sakura', 'presetName must roll back');
    // The non-preset half still composes onto the restored scene (B3 rule).
    assert.equal(scene.assets.defs.length, 1,
      'the caller elements of the combined patch must be re-applied after the rollback');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('self-referential preset/options objects are accepted without RangeError (R4B-MOT-003)', async () => {
  setupRecordingDom();
  const origWarn = console.warn; console.warn = () => {};
  try {
    const scene = create(null, { preset: 'sakura', count: 2, autoStart: false });
    await scene.ready;
    // 2.0.3 accepted this input (the cycle landed in an ignored cfg key);
    // the unguarded deep copy used to throw RangeError synchronously.
    const cyc = { name: 'cyc', elements: [{ svg: CIRCLE_FILLED('#888'), weight: 1 }] };
    cyc.self = cyc;
    let threw = null;
    try { scene.set({ preset: cyc }); } catch (e) { threw = e && e.constructor.name; }
    assert.equal(threw, null, 'a cyclic preset must not throw from set() (got ' + threw + ')');
    await settle();
    assert.equal(scene.assets.defs.length, 1, 'the cyclic preset\'s usable elements must apply');
    // The copy preserves the cycle (structuredClone semantics): the
    // back-reference resolves inside the COPY, not to the caller's object.
    assert.equal(scene._presetDef.self, scene._presetDef,
      'the self-reference must be re-linked to the private copy');
    assert.notEqual(scene._presetDef, cyc, 'the scene must keep its own copy');
    // Constructor path: cyclic options object, same acceptance.
    const opts = { count: 2, autoStart: false };
    opts.extra = opts;
    let ctorThrew = null;
    let scene2 = null;
    try { scene2 = create(null, opts); await scene2.ready; } catch (e) { ctorThrew = e && e.constructor.name; }
    assert.equal(ctorThrew, null, 'cyclic construction options must not throw (got ' + ctorThrew + ')');
    assert.ok(scene2 && scene2.assets.defs.length > 0, 'the cyclic-options scene must boot');
    scene.destroy();
    scene2.destroy();
  } finally { console.warn = origWarn; }
});

test('interleaved set({elements}) during an in-flight update never blanks the scene (R4B-MOT-001)', async () => {
  setupRecordingDom();
  const warns = [];
  const origWarn = console.warn; console.warn = (m) => { warns.push(String(m)); };
  try {
    const scene = create(null, { preset: 'sakura', count: 4, autoStart: false });
    await scene.ready;
    // X1a: a valid elements update still in flight when a broken one lands
    // in the same tick. The rollback used to restore the EMPTY call-time
    // snapshot (the in-flight prepare had already cleared the live defs).
    withStubElement(() => {
      scene.set({ elements: [{ svg: CIRCLE_FILLED('#0f0'), weight: 1 }] });  // in flight
      scene.set({ elements: [{ foo: 1 }] });                                 // broken, same tick
    });
    await settle();
    assert.ok(scene.assets.defs.length > 0,
      'interleaved failed elements update must not blank the scene (defs=' +
      JSON.stringify(scene.assets.defs.map((d) => d.id)) + ')');
    assert.ok(warns.some((w) => /Element update failed — keeping the previous elements/.test(w)),
      'the failed update must still warn (got: ' + JSON.stringify(warns) + ')');
    // X2: a preset switch in flight when the broken elements update lands —
    // the switch must complete cleanly, not be rolled back over.
    warns.length = 0;
    withStubElement(() => {
      scene.set({ preset: 'winter' });          // prepare clears defs synchronously
      scene.set({ elements: [{ foo: 3 }] });    // same tick, broken
    });
    await settle();
    assert.equal(scene.assets.defs.map((d) => d.id).sort().join(','), 'snow-dot,snowflake',
      'the in-flight preset switch must win cleanly (got ' +
      JSON.stringify(scene.assets.defs.map((d) => d.id)) + ')');
    assert.ok(scene.cfg.preset === 'winter' && scene.presetName === 'winter',
      'the winning switch\'s config must be live');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('sanitizer strips the extended invisible code points outside the round-4 set (R4B-MOT-004)', async () => {
  setupRecordingDom();
  const splits = [
    ['soft hyphen', '\u00AD'],
    ['function application', '\u2061'],
    ['invisible times', '\u2062'],
    ['invisible separator', '\u2063'],
    ['invisible plus', '\u2064'],
    ['variation selector-1', '\uFE00'],
    ['variation selector-16', '\uFE0F'],
    ['language tag char', '\u{E0001}'],
    ['tag space', '\u{E0020}'],
    ['tag cancel', '\u{E007F}'],
  ];
  for (const [name, sep] of splits) {
    const fill = 'url(java' + sep + 'script:alert(1))';
    const markup = await sanitizeMarkup(CIRCLE_FILLED(fill));
    assert.ok(!/fill="/.test(markup),
      name + ' (' + sep.codePointAt(0).toString(16) + ') split scheme must be dropped: ' + markup);
  }
  for (const [name, sep] of splits) {
    const fill = 'data' + sep + ':text/html,x';
    const markup = await sanitizeMarkup(CIRCLE_FILLED(fill));
    assert.ok(!/fill="/.test(markup),
      name + ' split data: scheme must be dropped: ' + markup);
  }
  for (const sep of ['\u2028', '\u200B', '\uFEFF', '\u3000']) {
    const markup = await sanitizeMarkup(CIRCLE_FILLED('url(java' + sep + 'script:alert(1))'));
    assert.ok(!/fill="/.test(markup), 'previously covered separators stay stripped');
  }
  for (const safe of ['url(#zf-grad)', '#ff0000', 'red', 'url(#a b)']) {
    const markup = await sanitizeMarkup(CIRCLE_FILLED(safe));
    assert.ok(markup.includes('fill="'), 'safe paint value was stripped: ' + safe + ' -> ' + markup);
  }
});


test('set({preset: <unknown name>, count}) warns and still applies the count (R5-MOT-A)', async () => {
  setupRecordingDom();
  const warns = [];
  const origWarn = console.warn; console.warn = (m) => { warns.push(String(m)); };
  try {
    const scene = create(null, { preset: 'sakura', count: 4, autoStart: false });
    await scene.ready;
    // 2.0.4 applied the non-preset keys of the call; 2.0.5 handed the whole
    // remainder to the switch and dropped it on the unknown-preset early
    // return (cfg.count stayed 4).
    scene.set({ preset: 'nope', count: 7 });
    await settle();
    assert.ok(warns.some((w) => /Unknown preset: nope/.test(w)),
      'the unknown preset must warn (got: ' + JSON.stringify(warns) + ')');
    assert.equal(scene.cfg.count, 7,
      'the non-preset keys of the same set() call must still be applied');
    assert.equal(scene.presetName, 'sakura', 'the preset itself is NOT changed');
    assert.equal(scene.cfg.preset, 'sakura', 'cfg.preset is NOT changed');
    assert.ok(scene.assets.defs.length > 0, 'the scene keeps its elements');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('set({preset: <unknown name>, elements}) warns and still applies the elements (R5-MOT-A)', async () => {
  setupRecordingDom();
  const warns = [];
  const origWarn = console.warn; console.warn = (m) => { warns.push(String(m)); };
  try {
    const scene = create(null, { preset: 'sakura', count: 4, autoStart: false });
    await scene.ready;
    withStubElement(() => scene.set({
      preset: 'nope',
      elements: [{ svg: CIRCLE_FILLED('#222'), weight: 1 }],
    }));
    await settle();
    assert.ok(warns.some((w) => /Unknown preset: nope/.test(w)),
      'the unknown preset must warn (got: ' + JSON.stringify(warns) + ')');
    assert.equal(scene.assets.defs.length, 1,
      'the caller elements of the same set() call must be applied');
    assert.equal((scene.cfg.elements || []).length, 1, 'cfg.elements must carry the caller elements');
    assert.equal(scene.presetName, 'sakura', 'the preset itself is NOT changed');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('wrong-typed preset values keep the same remainder guarantees (R5-MOT-A)', async () => {
  setupRecordingDom();
  const warns = [];
  const origWarn = console.warn; console.warn = (m) => { warns.push(String(m)); };
  try {
    const scene = create(null, { preset: 'sakura', count: 4, autoStart: false });
    await scene.ready;
    // A wrong-typed value (number) rides the same unknown-preset path.
    scene.set({ preset: 42, count: 7 });
    await settle();
    assert.ok(warns.some((w) => /Unknown preset: 42/.test(w)),
      'the wrong-typed preset must warn (got: ' + JSON.stringify(warns) + ')');
    assert.equal(scene.cfg.count, 7, 'the remainder must be applied (preset: 42)');
    assert.equal(scene.presetName, 'sakura', 'presetName must be untouched (preset: 42)');
    // A null preset never enters the switch path (patch.preset != null): it
    // merges like a plain patch, so the remainder is applied there too.
    warns.length = 0;
    scene.set({ preset: null, count: 9 });
    await settle();
    assert.equal(scene.cfg.count, 9, 'the remainder must be applied (preset: null)');
    // An empty-object preset is a VALID (empty) custom preset — its
    // remainder travels through the normal switch completion handler.
    scene.set({ preset: {}, count: 11 });
    await settle();
    assert.equal(scene.cfg.count, 11, 'the remainder must be applied (preset: {})');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('a failed switch on a cyclic last-good preset completes the full rollback (R5-MOT-B)', async () => {
  setupRecordingDom();
  const warns = [];
  const origWarn = console.warn; console.warn = (m) => { warns.push(String(m)); };
  try {
    const scene = create(null, { preset: 'sakura', count: 4, autoStart: false });
    await scene.ready;
    // Anchor a last-good cfg that contains a plain-object cycle (the shipped
    // short of the failed switch).
    const cyc = {
      name: 'cyc',
      wind: { strength: 5 },
      palette: ['#010203'],
      elements: [{ svg: CIRCLE_FILLED('#444'), weight: 1 }],
    };
    cyc.self = cyc;
    scene.set({ preset: cyc });
    await settle();
    assert.equal(scene.presetName, 'cyc', 'the cyclic preset must be live');
    const cfgBefore = scene.cfg;
    const windFieldBefore = scene.wind;
    const defBefore = scene._presetDef;
    const layersBefore = scene.layers;
    const idsBefore = scene.assets.defs.map((d) => d.id).sort().join(',');
    // Watch the palette bases so the rollback rebuild is observable.
    const basesSeen = [];
    const origBuild = scene.assets.buildPalette;
    scene.assets.buildPalette = (bases, size, rng) => {
      basesSeen.push(bases.slice());
      return origBuild.call(scene.assets, bases, size, rng);
    };
    // The next failed switch used to blow the stack inside the rollback
    // (unguarded restoreConfigValues recursion on the recorded cycle), so
    // presetName/wind/palette/elements were never restored.
    withStubElement(() => scene.set({ preset: { name: 'bad', elements: [{ foo: 1 }] } }));
    await settle();
    scene.assets.buildPalette = origBuild;
    assert.ok(warns.some((w) => /Preset switch failed — keeping the previous scene/.test(w)),
      'the failed switch must warn (got: ' + JSON.stringify(warns) + ')');
    assert.ok(!warns.some((w) => /Could not restore/.test(w)),
      'the rollback must complete without a restore failure (got: ' + JSON.stringify(warns) + ')');
    assert.equal(scene.presetName, 'cyc', 'presetName must be rolled back');
    assert.equal(scene.cfg, cfgBefore, 'the good config object must be rolled back');
    assert.equal(scene.cfg.preset, 'cyc', 'cfg.preset must be rolled back');
    assert.equal(scene.cfg.wind.strength, 5, 'the wind tuning must be rolled back');
    assert.equal(scene.wind, windFieldBefore, 'the wind FIELD object must be rolled back');
    assert.equal(scene._presetDef, defBefore, 'the preset definition must be rolled back');
    assert.equal(scene.assets.defs.map((d) => d.id).sort().join(','), idsBefore,
      'the prepared element definitions must be restored');
    assert.equal(scene.layers, layersBefore, 'the live layer set must be intact');
    assert.deepEqual(basesSeen[basesSeen.length - 1], ['#010203'],
      'the palette must be rebuilt from the good preset\'s palette');
    // The cyclic shape survives the anchor → restore round-trip.
    assert.equal(scene.cfg.self, scene._presetDef, 'cfg still points at the private preset copy');
    assert.equal(scene.cfg.self.self, scene.cfg.self, 'the cycle must be preserved, not recursed');
    assert.equal(scene._presetDef.self, scene._presetDef, 'the preset copy stays self-referential');
    // The scene is still fully functional after the cyclic rollback.
    scene.set({ count: 9 });
    assert.equal(scene.cfg.count, 9, 'set() must keep working on the restored scene');
    scene.set({ preset: 'winter' });
    await settle();
    assert.equal(scene.assets.defs.map((d) => d.id).sort().join(','), 'snow-dot,snowflake',
      'a good switch after the cyclic rollback must work');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('cyclic constructor options survive a failed switch the same way (R5-MOT-B)', async () => {
  setupRecordingDom();
  const warns = [];
  const origWarn = console.warn; console.warn = (m) => { warns.push(String(m)); };
  try {
    // The cycle rides the construction OPTIONS this time, so the booted
    // last-good cfg (and its recorded copy) is cyclic from the start.
    const opts = { count: 2, autoStart: false };
    opts.extra = opts;
    const scene = create(null, opts);
    await scene.ready;
    const cfgBefore = scene.cfg;
    const windFieldBefore = scene.wind;
    const idsBefore = scene.assets.defs.map((d) => d.id).sort().join(',');
    withStubElement(() => scene.set({ preset: { name: 'bad2', elements: [{ foo: 1 }] } }));
    await settle();
    assert.ok(warns.some((w) => /Preset switch failed/.test(w)),
      'the failed switch must warn (got: ' + JSON.stringify(warns) + ')');
    assert.ok(!warns.some((w) => /Could not restore/.test(w)),
      'the rollback must complete without a restore failure (got: ' + JSON.stringify(warns) + ')');
    assert.equal(scene.presetName, 'sakura', 'presetName must be rolled back');
    assert.equal(scene.cfg, cfgBefore, 'the good config object must be rolled back');
    assert.equal(scene.wind, windFieldBefore, 'the wind field must be rolled back');
    assert.equal(scene.assets.defs.map((d) => d.id).sort().join(','), idsBefore,
      'the prepared element definitions must be restored');
    assert.equal(scene.cfg.extra.extra, scene.cfg.extra,
      'the options cycle must be restored, not recursed');
    // Still functional.
    scene.set({ count: 12 });
    assert.equal(scene.cfg.count, 12, 'set() must keep working on the restored scene');
    scene.destroy();
  } finally { console.warn = origWarn; }
});

test('the unknown-preset remainder rides the update-token machinery (R5-MOT-A interleaving)', async () => {
  setupRecordingDom();
  const warns = [];
  const origWarn = console.warn; console.warn = (m) => { warns.push(String(m)); };
  try {
    const scene = create(null, { preset: 'sakura', count: 4, autoStart: false });
    await scene.ready;
    // X2 shape with an unknown preset in the second slot: the remainder's
    // own _reElements bumps the token exactly once and must back off to
    // the still-in-flight winter switch, not roll back over it.
    withStubElement(() => {
      scene.set({ preset: 'winter' });                        // in flight
      scene.set({ preset: 'nope', elements: [{ foo: 1 }] }); // unknown + broken
    });
    await settle();
    assert.ok(warns.some((w) => /Unknown preset: nope/.test(w)),
      'the unknown preset must warn (got: ' + JSON.stringify(warns) + ')');
    assert.ok(warns.some((w) => /Element update failed — keeping the previous elements/.test(w)),
      'the broken elements remainder must warn through its own update (got: ' + JSON.stringify(warns) + ')');
    assert.equal(scene.cfg.preset, 'winter', 'the in-flight switch must own the config');
    assert.equal(scene.presetName, 'winter', 'the in-flight switch must own presetName');
    assert.equal(scene.assets.defs.map((d) => d.id).sort().join(','), 'snow-dot,snowflake',
      'the in-flight preset switch must win cleanly (got ' +
      JSON.stringify(scene.assets.defs.map((d) => d.id)) + ')');
    scene.destroy();
  } finally { console.warn = origWarn; }
});
