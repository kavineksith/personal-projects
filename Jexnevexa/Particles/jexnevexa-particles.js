/*!
 * JexParticles v1.0.4
 * A tiny, dependency-free, low-resource particle field for the 2D canvas.
 * Supports custom icons: emoji, text glyphs, images, SVG, Path2D paths and
 * your own draw functions.
 *
 * Copyright (c) 2026 Kavin Eksith
 * License: MIT (see LICENSE)
 */
(function (root, factory) {
  /* Universal Module Definition: works as <script>, CommonJS and AMD. */
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.JexParticles = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

/*!
 * JexParticles v1.0.4 - ESM source
 * A tiny, dependency-free, low-resource particle field for the 2D canvas.
 *
 * This is the editable source. Run `node build.mjs` to produce the
 * UMD bundle `jexnevexa-particles.js` that works as <script>, CommonJS and AMD.
 *
 * Copyright (c) 2026 Kavin Eksith
 * License: MIT (see LICENSE)
 */


var VERSION = '1.0.4';
var TAU = Math.PI * 2;
var DEG = Math.PI / 180;
var BURST_CAP = 64;            // max simultaneous click-burst particles
var MAX_PARTICLES = 4000;      // hard cap for count/maxCount (typed-array safety)
var MAX_LINKS = 500;           // hard cap for links.maxLinks
var MIN_LINK_DIST = 1;         // floor for links.distance (grid-size sanity)
var MAX_LINK_CELLS = 1048576;  // hard cap for links spatial-grid cells (PART-004)
var MAX_BACKING = 8192;        // hard cap per canvas backing-store side, px (PART-014)
var MAX_SPECS = 64;            // hard cap for shape specs (PART-013)
var MAX_SPRITES = 256;         // hard cap for total sprites = specs x colors (PART-013)
var MAX_RENDER_ERRORS = 10;    // consecutive render errors before the loop stops (PART-006)
var MAX_TOTAL_ERRORS = 100;    // total render-error budget per run (R3-PART-105)
var MAX_MERGE_DEPTH = 64;     // config nesting budget for merge() (PART-007)
var DEFAULT_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Segoe UI Symbol",sans-serif';

/* Motion mode ids (numbers compare faster than strings in the hot loop). */
var M_DRIFT = 0, M_FALL = 1, M_RISE = 2, M_SWAY = 3, M_FLOW = 4;
var MODE_IDS = { drift: M_DRIFT, fall: M_FALL, rise: M_RISE, sway: M_SWAY, flow: M_FLOW };

/* ========================================================================
 *  Small utilities
 * ====================================================================== */

function now() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

/** True for plain `{}` objects only (not arrays, DOM nodes, images...). */
function isPlain(v) {
  return v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
}

var _MERGE_DEPTH_WARNED = false;

/**
 * Deep-merge `src` into `target` (mutates target). Plain objects are merged
 * recursively; arrays and everything else are replaced (arrays are copied).
 * Recursion carries a depth budget: absurdly nested configs (e.g. a hostile
 * data-jex-particles attribute) are cut off with a warning instead of
 * exhausting the call stack (PART-007).
 */
function merge(target, src) { return mergeInto(target, src, 0); }

function mergeInto(target, src, depth) {
  if (depth > MAX_MERGE_DEPTH) {
    if (!_MERGE_DEPTH_WARNED) {
      warn('Config nested deeper than ' + MAX_MERGE_DEPTH + ' levels was ignored.');
      _MERGE_DEPTH_WARNED = true;
    }
    return target;
  }
  for (var k in src) {
    if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
      warn('Ignored unsafe config key "' + k + '".');   // never merge through the prototype
      continue;
    }
    var v = src[k];
    if (isPlain(v)) {
      if (!isPlain(target[k])) target[k] = {};
      mergeInto(target[k], v, depth + 1);
    } else if (Array.isArray(v)) {
      target[k] = v.slice();
    } else if (v !== undefined) {
      target[k] = v;
    }
  }
  return target;
}

/** Warn once per message (used on hot paths like pick(), PART-008). */
var _WARNED_ONCE = {};
function warnOnce(msg) {
  if (_WARNED_ONCE[msg]) return;
  _WARNED_ONCE[msg] = 1;
  warn(msg);
}

function pick(v) {
  if (Array.isArray(v)) {
    var lo = +v[0], hi = +v[1];
    if (!isFinite(lo) || !isFinite(hi)) {
      warnOnce('Non-finite [min,max] range entries in the options were treated as 0.');
      return 0;
    }
    if (!(lo < hi)) return lo;            // guards single-value / inverted ranges
    return lo + Math.random() * (hi - lo);
  }
  if (typeof v === 'number') {
    if (isFinite(v)) return v;
  } else if (v != null) {
    var n = +v;                            // numeric strings keep working, as before
    if (isFinite(n)) return n;
  }
  warnOnce('Non-finite numeric option values were treated as 0.');
  return 0;
}

function maxOf(v) {
  if (Array.isArray(v)) { var a = +v[0], b = +v[1]; return (a > b ? a : b) || 0; }
  return +v || 0;
}

function showVal(v) {
  var s;
  try { s = String(v); } catch (e) { s = Object.prototype.toString.call(v); }
  return s.length > 64 ? s.slice(0, 61) + '...' : s;
}

function numOr(v, dflt, label, allowRange) {
  if (Array.isArray(v)) {
    if (allowRange) return v;
    warn('Invalid ' + label + ' ' + showVal(v) + ' was ignored (using the default).');
    return dflt;
  }
  if (typeof v === 'number') { if (isFinite(v)) return v; }
  else if (typeof v === 'string' && v.trim() !== '') {
    var n = +v;
    if (isFinite(n)) return n;
  }
  warn('Invalid ' + label + ' ' + showVal(v) + ' was ignored (using the default).');
  return dflt;
}

function warn(msg) {
  if (typeof console !== 'undefined' && console.warn) console.warn('[JexParticles] ' + msg);
}

/** Validate a user-supplied particle count: finite, >= 0, capped at MAX_PARTICLES. */
function safeCount(v, label) {
  var n = Math.round(+v);
  if (!isFinite(n) || n < 0) { warn('Invalid ' + label + ' ' + v + ' clamped to 0.'); return 0; }
  if (n > MAX_PARTICLES) { warn(label + ' ' + n + ' exceeds the ' + MAX_PARTICLES + ' cap and was clamped.'); return MAX_PARTICLES; }
  return n;
}

/** pixelRatio guard: non-finite -> 1, otherwise clamped to [0.25, 4]. */
function safeDpr(v) {
  if (!isFinite(v)) { warn('Invalid pixelRatio ' + v + ' ignored (using 1).'); return 1; }
  return clamp(v, 0.25, 4);
}

/**
 * Image source allowlist: http:, https:, blob:, relative / absolute paths and
 * protocol-relative URLs, plus data:image/ with a raster MIME type. Anything
 * else (javascript:, file:, vbscript:, data:text/html, data:image/svg+xml, ...)
 * is rejected. SVG stays available through the `svg:` shape option, where the
 * library builds the data URL itself: scripts never execute when an SVG is
 * loaded via <img>.src, and the string never reaches the DOM as markup.
 */
var IMAGE_SCHEME_RE = /^\s*([a-z][a-z0-9+.\-]*):/i;
var RASTER_DATA_RE = /^data:image\/(?:png|jpe?g|gif|webp|bmp|avif|heic|heif|x-icon)[;,]/i;

function isSafeImageURL(src) {
  var s = String(src)
    .replace(/[\t\n\r]/g, '')
    .replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, '');
  var m = IMAGE_SCHEME_RE.exec(s);
  if (!m) return true;                          // no scheme: relative or //host path
  var scheme = m[1].toLowerCase();
  return scheme === 'http' || scheme === 'https' || scheme === 'blob' ||
    (scheme === 'data' && RASTER_DATA_RE.test(s));
}

function sanitize(o) {
  var d = null;                                     // defaults, built lazily on first reset
  function dflt() { return d || (d = defaults()); }
  if (!(o.drag >= 0)) { warn('Negative drag ' + o.drag + ' clamped to 0.'); o.drag = 0; }
  o.size = numOr(o.size, [3, 8], 'size', true);
  o.opacity = numOr(o.opacity, [0.35, 0.9], 'opacity', true);
  o.depth = numOr(o.depth, 0.5, 'depth');
  o.parallax = numOr(o.parallax, 0, 'parallax');
  if (o.zIndex != null) o.zIndex = numOr(o.zIndex, null, 'zIndex');
  var m = o.motion;
  if (!isPlain(m)) {
    if (m != null) warn('Invalid motion option reset to defaults.');
    m = o.motion = dflt().motion;
  }
  m.speed = numOr(m.speed, [8, 28], 'motion.speed', true);
  m.spread = numOr(m.spread, 20, 'motion.spread');
  if (!(m.angle === null || (typeof m.angle === 'number' && isFinite(m.angle)))) {
    if (m.angle != null) warn('Invalid motion.angle ' + String(m.angle) + ' was ignored (using the automatic direction).');
    m.angle = null;
  }
  m.sway = numOr(m.sway, 18, 'motion.sway');
  m.swayRate = numOr(m.swayRate, 1.2, 'motion.swayRate');
  m.scale = numOr(m.scale, 0.003, 'motion.scale');
  m.turn = numOr(m.turn, 1.5, 'motion.turn');
  var r = o.rotation;
  if (!isPlain(r)) {
    if (r != null) warn('Invalid rotation option reset to defaults.');
    r = o.rotation = dflt().rotation;
  }
  r.speed = numOr(r.speed, [-30, 30], 'rotation.speed', true);
  var tw = o.twinkle;
  if (!isPlain(tw)) {
    if (tw != null) warn('Invalid twinkle option reset to defaults.');
    tw = o.twinkle = dflt().twinkle;
  }
  tw.speed = numOr(tw.speed, [0.6, 1.6], 'twinkle.speed', true);
  tw.depth = numOr(tw.depth, 0.6, 'twinkle.depth');
  var pt = o.pointer;
  if (!isPlain(pt)) {
    if (pt != null) warn('Invalid pointer option reset to defaults.');
    o.pointer = defaults().pointer;
    pt = o.pointer;
  }
  var ps = +pt.strength;
  if (!isFinite(ps)) { warn('Invalid pointer.strength ' + pt.strength + ' reset to 1.'); pt.strength = 1; }   // PART-008
  var pr = +pt.radius;
  if (!isFinite(pr) || pr < 0) { warn('Invalid pointer.radius ' + pt.radius + ' reset to 120.'); pt.radius = 120; }
  var L = o.links;
  if (!isPlain(L)) {
    if (L != null) warn('Invalid links option reset to defaults.');
    o.links = defaults().links;
    L = o.links;
  }
  var ld = +L.distance;                                // local: `d` above is the lazy-defaults cache (R4-PAR-102)
  if (!isFinite(ld) || ld <= 0) { warn('Invalid links.distance ' + L.distance + ' reset to 90.'); L.distance = 90; }
  else if (ld < MIN_LINK_DIST) { warn('links.distance ' + ld + ' clamped to ' + MIN_LINK_DIST + '.'); L.distance = MIN_LINK_DIST; }
  var ml = Math.round(+L.maxLinks);
  if (!isFinite(ml) || ml < 0) { warn('Invalid links.maxLinks ' + L.maxLinks + ' clamped to 0.'); L.maxLinks = 0; return; }
  if (ml > MAX_LINKS) { warn('links.maxLinks ' + ml + ' capped at ' + MAX_LINKS + '.'); ml = MAX_LINKS; }
  L.maxLinks = ml;
}

/* ========================================================================
 *  Default options  (fresh object every call, so instances never share state)
 * ====================================================================== */

function defaults() {
  return {
    /* ---- layout / DOM ------------------------------------------------- */
    layer: 'behind',            // 'behind' | 'front'  (z-order relative to content)
    zIndex: null,               // override the computed z-index
    background: null,           // optional canvas fill colour (CSS colour)

    /* ---- amount ------------------------------------------------------- */
    count: 60,                  // number of particles
    density: 0,                 // if > 0: one particle per N CSS px^2 (overrides count)
    maxCount: 300,              // hard ceiling (also sizes the typed arrays)

    /* ---- appearance --------------------------------------------------- */
    shapes: ['circle'],         // see README "Shapes & custom icons"
    colors: ['#ffffff'],        // CSS colours; used by tinted shapes
    size: [3, 8],               // edge length in CSS px (number or [min,max])
    opacity: [0.35, 0.9],       // number or [min,max]
    depth: 0.5,                 // 0..1  far/near variation of size, speed, alpha
    parallax: 0,                // 0..~0.1  pointer-driven parallax (needs depth)
    rotation: { enable: false, speed: [-30, 30] },        // deg / second
    twinkle:  { enable: false, speed: [0.6, 1.6], depth: 0.6 },

    /* ---- movement ----------------------------------------------------- */
    motion: {
      mode: 'drift',            // 'drift' | 'fall' | 'rise' | 'sway' | 'flow'
      speed: [8, 28],           // px / second
      angle: null,              // degrees (0 = right, 90 = down); null = automatic
      spread: 20,               // +/- degrees of random variation (fall/rise/angle)
      sway: 18,                 // 'sway' mode: horizontal amplitude (px/s)
      swayRate: 1.2,            // 'sway' mode: oscillation speed (rad/s)
      scale: 0.003,             // 'flow' mode: field frequency (smaller = broader)
      turn: 1.5,                // 'flow' mode: how fast particles steer
      edge: 'wrap'              // 'wrap' | 'bounce' | 'none'
    },

    /* ---- interaction -------------------------------------------------- */
    pointer: { mode: 'none', radius: 120, strength: 1 },  // 'repel'|'attract'|'swirl'|'none'
    click:   { mode: 'none', count: 10, radius: 180, strength: 1 }, // 'burst'|'pulse'|'none'
    drag: 3,                    // how quickly interaction "kicks" fade (1/second)

    /* ---- link lines (optional, costs CPU) ------------------------------ */
    links: { enable: false, distance: 90, color: '#ffffff', opacity: 0.25, width: 1, maxLinks: 400 },

    /* ---- performance -------------------------------------------------- */
    fps: 60,                    // frame-rate cap (e.g. 30 for ambient effects)
    pixelRatio: 'auto',         // 'auto' or a number
    maxPixelRatio: 1.5,         // cap used by 'auto'
    respectReducedMotion: true, // draw one still frame if the OS asks for less motion
    pauseWhenHidden: true,      // stop when tab is hidden or canvas off-screen
    adaptive: { enable: true, budgetMs: 3, minRatio: 0.35 }
  };
}

/* ========================================================================
 *  Presets:  JexParticles.create('#el', { preset: 'snow' })
 *  Anything else you pass in options overrides the preset.
 * ====================================================================== */

var PRESETS = {
  snow: {
    shapes: ['circle'], colors: ['#ffffff'], density: 9000, size: [2, 6], opacity: [0.4, 0.95],
    motion: { mode: 'sway', speed: [14, 38], sway: 16, spread: 12 }, depth: 0.7
  },
  embers: {
    shapes: ['circle'], colors: ['#ff5e1a', '#ff9a3c', '#ffd27a'], density: 14000, size: [1.5, 4.5],
    opacity: [0.5, 1], motion: { mode: 'rise', speed: [20, 60], spread: 25 },
    twinkle: { enable: true, speed: [1, 3], depth: 0.7 }
  },
  fireflies: {
    shapes: ['circle'], colors: ['#f6ff8a', '#b6ff6a'], density: 22000, size: [3, 7], opacity: [0.5, 1],
    motion: { mode: 'flow', speed: [6, 18], scale: 0.002, turn: 1 },
    twinkle: { enable: true, speed: [0.5, 1.4], depth: 0.9 }
  },
  confetti: {
    shapes: ['square', 'triangle', 'circle', 'star'],
    colors: ['#ff4d6d', '#ffd166', '#06d6a0', '#4cc9f0', '#b980f7'],
    density: 20000, size: [7, 13], opacity: [0.8, 1],
    motion: { mode: 'fall', speed: [40, 90], spread: 15 },
    rotation: { enable: true, speed: [-180, 180] }
  },
  bubbles: {
    shapes: ['ring'], colors: ['#bfe9ff', '#ffffff'], density: 26000, size: [8, 28], opacity: [0.25, 0.7],
    motion: { mode: 'rise', speed: [12, 36], spread: 10 }, depth: 0.8
  }
};

/* ========================================================================
 *  Built-in shapes.
 *  Signature: fn(ctx, size, color)
 *  `ctx` is translated so (0,0) is the CENTRE of a `size` x `size` box and
 *  fillStyle/strokeStyle are already set to `color`. Draw inside +-size/2.
 *  Your own shapes (JexParticles.registerShape) use the exact same signature.
 * ====================================================================== */

function poly(c, sides, r, rot) {
  c.beginPath();
  for (var i = 0; i < sides; i++) {
    var a = rot + (i / sides) * TAU;
    if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.closePath();
  c.fill();
}

var SHAPES = {
  circle:   function (c, s) { c.beginPath(); c.arc(0, 0, s * 0.45, 0, TAU); c.fill(); },
  ring:     function (c, s) { c.lineWidth = Math.max(1, s * 0.08); c.beginPath(); c.arc(0, 0, s * 0.4, 0, TAU); c.stroke(); },
  square:   function (c, s) { var h = s * 0.36; c.fillRect(-h, -h, h * 2, h * 2); },
  triangle: function (c, s) { poly(c, 3, s * 0.5, -Math.PI / 2); },
  diamond:  function (c, s) { poly(c, 4, s * 0.5, -Math.PI / 2); },
  hexagon:  function (c, s) { poly(c, 6, s * 0.46, 0); },
  plus:     function (c, s) { var l = s * 0.45, t = s * 0.14; c.fillRect(-l, -t, l * 2, t * 2); c.fillRect(-t, -l, t * 2, l * 2); },
  star: function (c, s) {
    var o = s * 0.5, n = s * 0.21;
    c.beginPath();
    for (var i = 0; i < 10; i++) {
      var r = i % 2 ? n : o, a = -Math.PI / 2 + i * Math.PI / 5;
      if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r); else c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath(); c.fill();
  },
  spark: function (c, s) {                      // four-point concave sparkle
    var r = s * 0.5;
    c.beginPath();
    c.moveTo(0, -r); c.quadraticCurveTo(0, 0, r, 0);
    c.quadraticCurveTo(0, 0, 0, r); c.quadraticCurveTo(0, 0, -r, 0);
    c.quadraticCurveTo(0, 0, 0, -r); c.fill();
  },
  heart: function (c, s) {
    var r = s * 0.45;
    c.beginPath();
    c.moveTo(0, r * 0.9);
    c.bezierCurveTo(-r * 1.3, r * 0.1, -r * 0.9, -r * 0.9, 0, -r * 0.35);
    c.bezierCurveTo(r * 0.9, -r * 0.9, r * 1.3, r * 0.1, 0, r * 0.9);
    c.fill();
  }
};

/** User-registered shapes live here (see JexParticles.registerShape). */
var REGISTRY = {};

/**
 * Module-level image cache: URL -> { img, ok, fail }.
 * Lets update()/setOptions reuse an already-decoded <img> instead of
 * re-fetching and re-decoding the same URL on every option change.
 */
var IMG_CACHE = {};

function getCachedImage(src) {
  var entry = IMG_CACHE[src];
  if (!entry) {
    var img = new Image();
    img.decoding = 'async';
    entry = IMG_CACHE[src] = { img: img, ok: false, fail: false, cbs: [], refs: 0 };
    img.onload = function () { entry.ok = true; for (var i = 0; i < entry.cbs.length; i++) entry.cbs[i](true); entry.cbs = []; };
    img.onerror = function () { entry.fail = true; for (var i = 0; i < entry.cbs.length; i++) entry.cbs[i](false); entry.cbs = []; };
    img.src = src;
  }
  return entry;
}

/* ========================================================================
 *  Shape-spec normalisation
 *
 *  Accepted forms in `options.shapes` (mix freely, add `weight` to bias):
 *    'circle'                          built-in or registered name
 *    '❄'  /  'Hi'                      any other string = text glyph / emoji
 *    { glyph:'🔥', font, weight }      glyph with options
 *    { image:'url' | <img> | canvas }  bitmap
 *    { svg:'<svg ...>...</svg>' }      inline SVG markup
 *    { path:'M0 0 ...', viewBox:24 }   SVG path data (Path2D)
 *    { draw:function(ctx,size,color){} }  your own renderer
 *    function(ctx,size,color){}        shorthand for { draw: fn }
 *  Common keys: weight, scale, colors (override), tint (bool).
 * ====================================================================== */

var EMOJI_RE = null;
try { EMOJI_RE = new RegExp('\\p{Extended_Pictographic}', 'u'); } catch (e) { /* old engine */ }

function isBitmapSource(s) {
  if (!s) return false;
  if (typeof ImageBitmap !== 'undefined' && s instanceof ImageBitmap) return true;
  if (typeof OffscreenCanvas !== 'undefined' && s instanceof OffscreenCanvas) return true;
  /* Only bitmap-bearing elements are valid image sources; a generic element
     (e.g. a <div>) would make ctx.drawImage throw later (PART-022). */
  return s.nodeType === 1 && (s.nodeName === 'IMG' || s.nodeName === 'CANVAS');
}

function normalizeSpec(input) {
  var spec = { kind: 'shape', name: 'circle', weight: 1, scale: 1, colors: null, tint: true };
  var s = input;

  if (typeof s === 'string') {
    if (SHAPES[s] || REGISTRY[s]) s = { shape: s };
    else s = { glyph: s };
  } else if (typeof s === 'function') {
    s = { draw: s };
  } else if (isBitmapSource(s)) {
    s = { image: s };
  } else if (s && s.nodeType === 1) {
    warn('Element is not a valid image source (use <img>, <canvas>, ImageBitmap or OffscreenCanvas); using circle.');   // PART-022
  }
  if (!s || typeof s !== 'object') { warn('Invalid shape spec ignored: ' + String(input)); return null; }

  if (s.weight != null) spec.weight = Math.max(0.0001, +s.weight || 1);
  if (s.scale != null) spec.scale = +s.scale || 1;
  if (Array.isArray(s.colors) && s.colors.length) spec.colors = s.colors.slice();

  if (s.glyph != null) {
    spec.kind = 'glyph';
    spec.glyph = String(s.glyph);
    spec.font = s.font || DEFAULT_FONT;
    spec.fontWeight = s.fontWeight || 'normal';
    /* Emoji keep their own colours; plain symbols/letters get tinted. */
    spec.tint = s.tint != null ? !!s.tint : !(EMOJI_RE && EMOJI_RE.test(spec.glyph));
  } else if (s.image != null || s.svg != null) {
    if (typeof s.image === 'string' && !isSafeImageURL(s.image)) {
      warn('Image URL rejected (scheme not allowed or non-raster data: URL): ' + s.image);
      return null;
    }
    spec.kind = 'image';
    spec.source = s.image != null
      ? s.image
      : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s.svg);
    spec.tint = !!s.tint;                       // images keep original colours by default
  } else if (s.path != null) {
    spec.kind = 'path';
    spec.path = String(s.path);
    spec.viewBox = +s.viewBox || 24;
  } else if (typeof s.draw === 'function') {
    spec.kind = 'draw';
    spec.draw = s.draw;
  } else if (s.shape != null) {
    var name = String(s.shape);
    var reg = REGISTRY[name];
    if (reg) { spec.kind = 'draw'; spec.draw = reg; }
    else if (SHAPES[name]) { spec.kind = 'shape'; spec.name = name; }
    else { warn('Unknown shape "' + name + '", using circle.'); }
  }
  return spec;
}

/* ========================================================================
 *  Target / DOM helpers
 * ====================================================================== */

function resolveTarget(t) {
  if (!t) return document.body;
  if (typeof t === 'string') {
    var el = document.querySelector(t);
    if (!el) throw new Error('JexParticles: target not found: ' + t);
    return el;
  }
  if (t.nodeType === 1) return t;
  throw new Error('JexParticles: target must be a selector, an element or a canvas.');
}

/* ========================================================================
 *  The JexParticles class
 * ====================================================================== */

/**
 * @param {string|Element|HTMLCanvasElement} [target]
 *        Selector or element to put the field in. A <canvas> is used as-is.
 *        Omit it (or pass document.body) for a full-viewport background.
 * @param {object} [options] See README for every option.
 */
function JexParticles(target, options) {
  if (!(this instanceof JexParticles)) return new JexParticles(target, options);
  if (isPlain(target) && options === undefined) { options = target; target = null; }

  /* ---- options = defaults <- preset <- user ---- */
  var o = defaults();
  if (options && options.preset) {
    if (Object.prototype.hasOwnProperty.call(PRESETS, options.preset)) merge(o, PRESETS[options.preset]);   // own keys only (PART-012)
    else warn('Unknown preset "' + options.preset + '".');
  }
  if (options) merge(o, options);
  sanitize(o);
  this.o = o;

  this._destroyed = false;
  this._paused = false;
  this._running = false;
  this._inView = true;
  this._reduced = false;
  this._raf = 0;
  this._last = 0;
  this._t = 0;                       // simulation time in seconds
  this._quality = 1;                 // adaptive multiplier (0..1)
  this._ema = 0;                     // moving average of per-frame JS cost
  this._frames = 0;
  this._adCount = 0;
  this._fpsCount = 0; this._fpsClock = 0; this._fps = 0;
  this._pointer = { x: 0, y: 0, active: false };
  this._par = { x: 0, y: 0, init: false };
  this._rect = null; this._rectDirty = true;
  this._restore = [];                // [element, cssProperty, oldValue] to undo on destroy
  this._imgUrls = [];                // image URLs this instance pins in IMG_CACHE
  this._imgPending = [];             // URLs with a queued load callback (PART-011)
  this._errStreak = 0;               // consecutive render errors (PART-006)
  this._errTotal = 0;                // total render errors this run (R3-PART-105)
  this._broken = false;              // loop stopped by the error circuit breaker (PART-006)
  this._gridWarned = false;          // links-grid cap warned once (PART-004)
  this._backingWarned = false;       // backing-store clamp warned once (PART-014)
  this._boundFrame = this._frame.bind(this);

  var host = resolveTarget(target);
  try {
    this._mount(host);
    this.ctx = this.canvas.getContext('2d', this._ctxAttrs());
    if (!this.ctx) throw new Error('JexParticles: 2D canvas is not supported here.');

    this._measure(true);
    this._allocate();
    this._rebuild();
    this._observe();
    this._bind();
    this._render();                    // first (still) frame, even if never animated
    this._sync();
  } catch (err) {
    try { this.destroy(); }
    catch (e2) {
      warn('Cleanup after a failed construction threw: ' +
        (e2 && e2.message ? e2.message : e2) + ' (original error follows)');
    }
    throw err;
  }
}

var P = JexParticles.prototype;

/* ---------------------------------------------------------------------
 *  DOM setup
 * ------------------------------------------------------------------- */

P._setStyle = function (el, prop, value) {
  this._restore.push([el, prop, el.style[prop]]);
  el.style[prop] = value;
};

/**
 * Canvas 2D context attributes. `desynchronized: true` lets the browser
 * decouple canvas painting from the main thread where supported, trimming
 * input-to-pixel latency for interactive effects; it is a hint, ignored
 * where unsupported. `alpha: true` keeps the background transparent so the
 * page shows through (a `background` option fills it instead).
 */
P._ctxAttrs = function () {
  return { alpha: true, desynchronized: true };
};

P._mount = function (host) {
  var o = this.o;
  this._host = host;
  if (host.tagName === 'CANVAS') {
    this.canvas = host;
    this._ownCanvas = false;
    return;
  }
  var canvas = document.createElement('canvas');
  var fullscreen = host === document.body || host === document.documentElement;
  var s = canvas.style;
  s.position = fullscreen ? 'fixed' : 'absolute';
  s.left = '0'; s.top = '0';
  s.width = '100%'; s.height = '100%';
  s.display = 'block';
  s.pointerEvents = 'none';          // never steals clicks from your content
  s.zIndex = String(o.zIndex != null ? o.zIndex : (o.layer === 'front' ? 1 : -1));
  canvas.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('role', 'presentation');

  if (!fullscreen) {
    var cs = getComputedStyle(host);
    if (cs.position === 'static') this._setStyle(host, 'position', 'relative');
    /* isolation lets z-index:-1 sit above the host background but below its content */
    if (o.layer === 'behind') this._setStyle(host, 'isolation', 'isolate');
  }
  host.insertBefore(canvas, host.firstChild);
  this.canvas = canvas;
  this._ownCanvas = true;
};

P._measure = function (force) {
  var c = this.canvas, o = this.o;
  var w = c.clientWidth || c.width || 300;
  var h = c.clientHeight || c.height || 150;
  var dpr = o.pixelRatio === 'auto'
    ? safeDpr(Math.min(o.maxPixelRatio, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1)))
    : safeDpr(+o.pixelRatio || 1);
  var pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
  if (pw > MAX_BACKING || ph > MAX_BACKING || !isFinite(pw) || !isFinite(ph)) {
    /* A pathologically large host would request a browser-killing backing
       store; clamp the raster buffer and warn once (PART-014). CSS-space
       coordinates stay untouched - only the bitmap is bounded. */
    var bk = Math.min(MAX_BACKING / pw, MAX_BACKING / ph);
    if (!isFinite(bk) || bk <= 0) bk = 0;
    pw = Math.max(1, Math.round(pw * bk));
    ph = Math.max(1, Math.round(ph * bk));
    if (!this._backingWarned) {
      warn('Canvas is very large; the backing store was clamped to ' + MAX_BACKING + ' px per side.');
      this._backingWarned = true;
    }
  }
  var dprChanged = this.dpr !== dpr;
  if (force || c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
  var oldW = this.w, oldH = this.h;
  this.w = w; this.h = h; this.dpr = dpr;
  return { dprChanged: dprChanged, oldW: oldW, oldH: oldH };
};

/* ---------------------------------------------------------------------
 *  Memory: allocate everything once.
 * ------------------------------------------------------------------- */

P._allocate = function () {
  var o = this.o;
  this.maxCount = Math.max(1, Math.max(safeCount(o.maxCount, 'maxCount'), safeCount(o.count, 'count')));
  var n = this.total = this.maxCount + BURST_CAP;   // regular slots, then burst slots
  this.x = new Float32Array(n);  this.y = new Float32Array(n);
  this.vx = new Float32Array(n); this.vy = new Float32Array(n);   // base velocity
  this.ex = new Float32Array(n); this.ey = new Float32Array(n);   // interaction "kick"
  this.sz = new Float32Array(n); this.al = new Float32Array(n);
  this.rot = new Float32Array(n); this.vr = new Float32Array(n);
  this.ph = new Float32Array(n); this.tw = new Float32Array(n);
  this.dp = new Float32Array(n); this.spd = new Float32Array(n);
  this.ttl = new Float32Array(n); this.ttl0 = new Float32Array(n); // burst lifetimes
  this.sp = new Uint16Array(n);                                    // sprite index
  this.nReg = 0;
  this.grid = null;                                                // lazily built for links
};

/* ---------------------------------------------------------------------
 *  Sprites
 * ------------------------------------------------------------------- */

/** (Re)build specs, sprite atlas and particles. Called at start and on update(). */
P._rebuild = function () {
  var o = this.o, i;
  var list = Array.isArray(o.shapes) && o.shapes.length ? o.shapes : ['circle'];
  this.specs = [];
  var truncated = false;
  for (i = 0; i < list.length; i++) {
    if (this.specs.length >= MAX_SPECS) { truncated = true; break; }   // spec explosion cap (PART-013)
    var sp = normalizeSpec(list[i]);
    if (sp) this.specs.push(sp);
  }
  if (truncated) warn('shapes list capped at ' + MAX_SPECS + ' specs; extra entries ignored.');
  if (!this.specs.length) this.specs.push(normalizeSpec('circle'));

  this.cumW = []; this.totalW = 0;
  for (i = 0; i < this.specs.length; i++) {
    this.totalW += this.specs[i].weight;
    this.cumW.push(this.totalW);
  }
  this._buildSprites();
  for (i = 0; i < this.specs.length; i++) this._loadImage(this.specs[i]);

  this._computeBase();
  this.nReg = 0;
  for (i = this.maxCount; i < this.total; i++) this.ttl[i] = 0;
  this._applyCount();
};

P._spriteRes = function () {
  return clamp(Math.ceil(maxOf(this.o.size) * this.dpr), 16, 256);
};

/** Build `this.sprites` and `this.variants` (spec index -> sprite indices). */
P._buildSprites = function () {
  var res = this._spriteRes(), baseColors = this.o.colors && this.o.colors.length ? this.o.colors : ['#fff'];
  this.sprites = []; this.variants = [];
  var truncated = false;
  for (var s = 0; s < this.specs.length; s++) {
    var spec = this.specs[s];
    var colors = spec.colors || baseColors;
    var use = spec.tint ? colors : [colors[0]];       // untinted -> a single sprite
    var ids = [];
    for (var c = 0; c < use.length; c++) {
      if (this.sprites.length >= MAX_SPRITES) { truncated = true; break; }   // color explosion cap (PART-013)
      ids.push(this.sprites.length);
      this.sprites.push(this._makeSprite(spec, use[c], res));
    }
    if (!ids.length) {
      if (this.sprites.length < MAX_SPRITES) {        // degenerate spec: every spec keeps >= 1 sprite
        ids.push(this.sprites.length);
        this.sprites.push(this._makeSprite(spec, use[0], res));
      } else {
        ids.push(0);
      }
    }
    this.variants.push(ids);
  }
  if (truncated) warn('Total sprites capped at ' + MAX_SPRITES + '; extra shape/color variants ignored.');
};

/** Render one icon to a res x res canvas. Returns {c, r} or null (not ready). */
P._makeSprite = function (spec, color, res) {
  var cv = document.createElement('canvas');
  cv.width = cv.height = res;
  var c = cv.getContext('2d');
  c.translate(res / 2, res / 2);
  c.fillStyle = color; c.strokeStyle = color;
  c.lineJoin = 'round'; c.lineCap = 'round';

  switch (spec.kind) {
    case 'shape':
      SHAPES[spec.name](c, res, color);
      break;

    case 'draw':
      try { c.save(); spec.draw(c, res, color); c.restore(); }
      catch (e) { warn('Custom draw function threw: ' + e.message); }
      break;

    case 'path': {
      var k = (res * 0.9) / spec.viewBox;
      c.scale(k, k); c.translate(-spec.viewBox / 2, -spec.viewBox / 2);
      try { c.fill(new Path2D(spec.path)); } catch (e2) { warn('Invalid SVG path data.'); }
      break;
    }

    case 'glyph': {
      var px = res * 0.8;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = spec.fontWeight + ' ' + px + 'px ' + spec.font;
      var w = c.measureText(spec.glyph).width;
      if (w > res * 0.94) { px *= (res * 0.94) / w; c.font = spec.fontWeight + ' ' + px + 'px ' + spec.font; }
      c.fillText(spec.glyph, 0, px * 0.04);
      break;
    }

    case 'image': {
      var img = spec.el;
      if (!img || !spec.ready) return null;          // placeholder until it loads
      c.setTransform(1, 0, 0, 1, 0, 0);
      var iw = img.naturalWidth || img.width || res, ih = img.naturalHeight || img.height || res;
      var f = Math.min(res * 0.94 / iw, res * 0.94 / ih);
      try {
        c.drawImage(img, (res - iw * f) / 2, (res - ih * f) / 2, iw * f, ih * f);
      } catch (e3) {
        /* drawImage rejected the source (e.g. a non-bitmap element slipped
           through): fall back to the documented circle (PART-022). */
        warn('Image shape could not be drawn; using a circle instead.');
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.translate(res / 2, res / 2);
        c.beginPath(); c.arc(0, 0, res * 0.45, 0, TAU); c.fill();
        break;
      }
      if (spec.tint) {
        c.globalCompositeOperation = 'source-in';
        c.fillStyle = color; c.fillRect(0, 0, res, res);
      }
      break;
    }
  }
  return { c: cv, r: res };
};

/** Start loading an image spec (once). When ready, sprites are rebuilt. */
P._loadImage = function (spec) {
  if (spec.kind !== 'image' || spec.el || spec.failed) return;
  var self = this, src = spec.source;

  function ok() { spec.ready = true; if (!self._destroyed) { self._buildSprites(); self._render(); } }
  function fail() { spec.failed = true; spec.kind = 'shape'; spec.name = 'circle'; warn('Could not load image shape.'); if (!self._destroyed) { self._buildSprites(); self._render(); } }

  if (typeof src === 'string') {
    if (typeof Image === 'undefined') {              // SSR / minimal DOM shims (PART-009)
      warn('Image shapes are not supported here (no global Image constructor).');
      fail();
      return;
    }
    /* Reuse a decoded <img> from the module cache so update()/setOptions
       don't re-fetch the same URL on every option change. */
    var entry = getCachedImage(src);
    if (this._imgUrls.indexOf(src) === -1) { this._imgUrls.push(src); entry.refs++; }
    spec.el = entry.img;
    if (entry.ok) { spec.ready = true; this._buildSprites(); }
    else if (entry.fail) { fail(); return; }
    else if (this._imgPending.indexOf(src) === -1) {
      /* Queue at most ONE callback per (instance, URL): repeated update()
         calls with a still-pending image must not grow entry.cbs or fan out
         redundant rebuilds when it finally settles (PART-011). */
      this._imgPending.push(src);
      entry.cbs.push(function (succeeded) {
        if (self._destroyed) return;
        var ix = self._imgPending.indexOf(src);
        if (ix !== -1) self._imgPending.splice(ix, 1);
        if (succeeded) ok(); else fail();
      });
    }
  } else {
    spec.el = src;
    if (src.nodeName === 'IMG' && !(src.complete && src.naturalWidth)) {
      src.addEventListener('load', ok, { once: true });
      src.addEventListener('error', fail, { once: true });
    } else { spec.ready = true; this._buildSprites(); }
  }
};

/* ---------------------------------------------------------------------
 *  Particle population
 * ------------------------------------------------------------------- */

P._computeBase = function () {
  var o = this.o;
  var n = o.density > 0 ? Math.round((this.w * this.h) / o.density) : (o.count | 0);
  this.baseCount = clamp(safeCount(n, 'density-derived count'), 0, this.maxCount);
};

/** Grow/shrink the live particle count to baseCount * quality. */
P._applyCount = function () {
  var target = Math.round(this.baseCount * this._quality);
  if (this.baseCount > 0) target = Math.max(1, target);
  for (var i = this.nReg; i < target; i++) this._init(i);
  this.nReg = target;
};

/** Give slot `i` brand-new random properties (and a random position). */
P._init = function (i) {
  var o = this.o, m = o.motion;

  /* weighted pick of a shape, then a random colour variant of it */
  var r = Math.random() * this.totalW, s = 0;
  while (s < this.cumW.length - 1 && r > this.cumW[s]) s++;
  var ids = this.variants[s];
  this.sp[i] = ids[(Math.random() * ids.length) | 0];

  var dp = Math.random();
  var f = 1 - o.depth * (1 - dp) * 0.7;         // far particles: smaller, slower, fainter
  this.dp[i] = dp;
  this.sz[i] = pick(o.size) * f * this.specs[s].scale;
  this.al[i] = pick(o.opacity) * (1 - o.depth * (1 - dp) * 0.5);

  this.x[i] = Math.random() * this.w;
  this.y[i] = Math.random() * this.h;

  var mode = MODE_IDS[m.mode]; if (mode === undefined) mode = M_DRIFT;
  var base = typeof m.angle === 'number' ? m.angle
    : (mode === M_FALL || mode === M_SWAY) ? 90
    : mode === M_RISE ? 270 : null;
  var a = base === null ? Math.random() * TAU : (base + (Math.random() * 2 - 1) * m.spread) * DEG;
  var speed = pick(m.speed) * f;
  this.spd[i] = speed;
  this.vx[i] = Math.cos(a) * speed;
  this.vy[i] = Math.sin(a) * speed;
  this.ex[i] = 0; this.ey[i] = 0;

  this.rot[i] = o.rotation.enable ? Math.random() * TAU : 0;
  this.vr[i] = o.rotation.enable ? pick(o.rotation.speed) * DEG : 0;
  this.ph[i] = Math.random() * TAU;
  this.tw[i] = o.twinkle.enable ? pick(o.twinkle.speed) : 0;
  this.ttl[i] = 0; this.ttl0[i] = 0;
};

/* ---------------------------------------------------------------------
 *  Simulation step (hot loop: no allocation, locals cached)
 * ------------------------------------------------------------------- */

P._update = function (dt) {
  var o = this.o, m = o.motion;
  var x = this.x, y = this.y, vx = this.vx, vy = this.vy, ex = this.ex, ey = this.ey;
  var rot = this.rot, vr = this.vr, ph = this.ph, sz = this.sz, spd = this.spd, ttl = this.ttl;
  var W = this.w, H = this.h, t = (this._t += dt);
  var mode = MODE_IDS[m.mode]; if (mode === undefined) mode = M_DRIFT;
  var edge = m.edge, wrap = edge === 'wrap', bounce = edge === 'bounce';
  var rotate = o.rotation.enable;

  /* per-frame constants for specific modes */
  var swayAmp = m.sway, swayRate = m.swayRate;
  var fs = m.scale, turn = Math.min(1, m.turn * dt), t1 = t * 0.35, t2 = t * 0.27;
  var decay = 1 - Math.min(1, o.drag * dt);

  /* pointer interaction constants */
  var pt = this._pointer, pm = o.pointer.mode;
  var usePointer = pt.active && pm !== 'none';
  var px = pt.x, py = pt.y, pr = o.pointer.radius, pr2 = pr * pr;
  var pk = 900 * o.pointer.strength * dt;
  var pRepel = pm === 'repel', pAttract = pm === 'attract', pSwirl = pm === 'swirl';

  var cap = this.maxCount, n = this.nReg, total = this.total, i, from, to, pass;

  for (pass = 0; pass < 2; pass++) {
    from = pass ? cap : 0;
    to = pass ? total : n;
    for (i = from; i < to; i++) {
      if (pass) {                               // burst slot: skip dead, age live
        if (ttl[i] <= 0) continue;
        ttl[i] -= dt;
        if (ttl[i] <= 0) { ttl[i] = 0; continue; }
      }

      var bvx = vx[i], bvy = vy[i];

      if (mode === M_FLOW && !pass) {
        /* cheap analytic "noise": two trig calls steer each particle */
        var a = (Math.sin(x[i] * fs + t1) + Math.cos(y[i] * fs * 1.17 - t2)) * 1.5707963;
        bvx += (Math.cos(a) * spd[i] - bvx) * turn;
        bvy += (Math.sin(a) * spd[i] - bvy) * turn;
        vx[i] = bvx; vy[i] = bvy;
      } else if (mode === M_SWAY && !pass) {
        bvx += Math.sin(t * swayRate + ph[i]) * swayAmp;
      }

      if (usePointer && !pass) {
        var dx = x[i] - px, dy = y[i] - py, d2 = dx * dx + dy * dy;
        if (d2 < pr2 && d2 > 0.01) {
          var d = Math.sqrt(d2), fall = 1 - d / pr;
          var k = fall * fall * pk / d;
          if (pRepel) { ex[i] += dx * k; ey[i] += dy * k; }
          else if (pAttract) {
            var soft = Math.min(1, d / (pr * 0.25));      // avoid collapsing onto the cursor
            ex[i] -= dx * k * soft; ey[i] -= dy * k * soft;
          } else if (pSwirl) { ex[i] += -dy * k; ey[i] += dx * k; }
        }
      }

      x[i] += (bvx + ex[i]) * dt;
      y[i] += (bvy + ey[i]) * dt;
      ex[i] *= decay; ey[i] *= decay;
      if (rotate) rot[i] += vr[i] * dt;

      if (!pass) {                              // edge handling for regular particles
        var mg = sz[i] * 0.5 + 2;
        if (wrap) {
          if (x[i] < -mg) x[i] = W + mg; else if (x[i] > W + mg) x[i] = -mg;
          if (y[i] < -mg) y[i] = H + mg; else if (y[i] > H + mg) y[i] = -mg;
        } else if (bounce) {
          if ((x[i] < mg && (vx[i] + ex[i]) < 0) || (x[i] > W - mg && (vx[i] + ex[i]) > 0)) { vx[i] = -vx[i]; ex[i] = -ex[i]; }
          if ((y[i] < mg && (vy[i] + ey[i]) < 0) || (y[i] > H - mg && (vy[i] + ey[i]) > 0)) { vy[i] = -vy[i]; ey[i] = -ey[i]; }
        }
      }
    }
  }

  /* parallax follows the pointer smoothly (or eases back to centre) */
  if (o.parallax > 0) {
    var par = this._par, tx = usePointer || pt.active ? pt.x : W / 2, ty = usePointer || pt.active ? pt.y : H / 2;
    if (!par.init) { par.x = W / 2; par.y = H / 2; par.init = true; }
    var e = Math.min(1, dt * 3);
    par.x += (tx - par.x) * e; par.y += (ty - par.y) * e;
  }
};

/* ---------------------------------------------------------------------
 *  Rendering
 * ------------------------------------------------------------------- */

P._render = function () {
  if (this._destroyed) return;                   // destroyed: arrays are gone, draw nothing
  var ctx = this.ctx, o = this.o, dpr = this.dpr, W = this.w, H = this.h;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  if (o.background) { ctx.fillStyle = o.background; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); }

  if (o.links.enable) this._drawLinks();

  var sprites = this.sprites, sp = this.sp, x = this.x, y = this.y, sz = this.sz, al = this.al;
  var rot = this.rot, ph = this.ph, tw = this.tw, dp = this.dp, ttl = this.ttl, ttl0 = this.ttl0;
  var rotate = o.rotation.enable, twinkle = o.twinkle.enable, tdepth = o.twinkle.depth, t = this._t;
  var par = o.parallax > 0 && !o.links.enable;           // parallax is skipped when links are on
  var ox = 0, oy = 0, pf = o.parallax;
  if (par) { ox = (this._par.init ? this._par.x : W / 2) - W / 2; oy = (this._par.init ? this._par.y : H / 2) - H / 2; }
  var cap = this.maxCount, n = this.nReg, total = this.total, i, from, to, pass;

  for (pass = 0; pass < 2; pass++) {
    from = pass ? cap : 0;
    to = pass ? total : n;
    for (i = from; i < to; i++) {
      var a = al[i];
      if (pass) {
        if (ttl[i] <= 0) continue;
        var life = ttl[i] / (ttl0[i] * 0.6);          // fade over the last 60% of life
        if (life < 1) a *= life;
      }
      if (twinkle && tw[i]) a *= 1 - tdepth * (0.5 + 0.5 * Math.sin(t * tw[i] + ph[i]));
      if (a < 0.004) continue;

      var spr = sprites[sp[i]];
      if (!spr) continue;                              // image still loading

      var k = (sz[i] * dpr) / spr.r;
      var px = x[i], py = y[i];
      if (par) { px += ox * pf * dp[i] * -1; py += oy * pf * dp[i] * -1; }
      px *= dpr; py *= dpr;

      ctx.globalAlpha = a > 1 ? 1 : a;
      if (rotate) {
        var c = Math.cos(rot[i]) * k, s = Math.sin(rot[i]) * k;
        ctx.setTransform(c, s, -s, c, px, py);
      } else {
        ctx.setTransform(k, 0, 0, k, px, py);
      }
      ctx.drawImage(spr.c, -spr.r / 2, -spr.r / 2);
    }
  }
  ctx.globalAlpha = 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
};

/* ---------------------------------------------------------------------
 *  Link lines (optional). Uniform grid => near-linear neighbour search.
 *  Lines are batched into 3 alpha buckets = 3 stroke() calls per frame.
 * ------------------------------------------------------------------- */

var NX = [1, -1, 0, 1], NY = [0, 1, 1, 1];   // forward neighbour cells (each pair visited once)

P._drawLinks = function () {
  var L = this.o.links, D = L.distance, n = this.nReg;
  if (n < 2 || D <= 0) return;
  var cols = Math.ceil(this.w / D) + 1, rows = Math.ceil(this.h / D) + 1, cells = cols * rows;
  if (!isFinite(cells)) return;                    // pathological dimensions: skip links this frame
  if (cells > MAX_LINK_CELLS) {
    /* Huge canvas: raise the cell size so the grid stays bounded (PART-004).
       Links then connect particles within the raised distance; maxLinks
       still caps the drawn segment count. */
    D = Math.ceil(D * Math.sqrt(cells / MAX_LINK_CELLS));
    cols = Math.ceil(this.w / D) + 1; rows = Math.ceil(this.h / D) + 1; cells = cols * rows;
    while (cells > MAX_LINK_CELLS) {               // rounding safety: double until it fits
      D *= 2;
      cols = Math.ceil(this.w / D) + 1; rows = Math.ceil(this.h / D) + 1; cells = cols * rows;
    }
    if (!this._gridWarned) {
      warn('Canvas is very large; the links grid distance was raised to ' + Math.round(D) + ' px so the spatial grid stays bounded.');
      this._gridWarned = true;
    }
  }
  var D2 = D * D;
  var g = this.grid;
  if (!g || g.cells < cells || g.next.length < this.total) {
    try {
      g = this.grid = {
        cells: cells,
        head: new Int32Array(cells),
        next: new Int32Array(this.total),
        seg: [new Float32Array(L.maxLinks * 4), new Float32Array(L.maxLinks * 4), new Float32Array(L.maxLinks * 4)]
      };
    } catch (e) {                                   // allocation refused: render without links
      warn('Links skipped: the spatial grid could not be allocated.');
      this.grid = null;
      return;
    }
  }
  var head = g.head, next = g.next, x = this.x, y = this.y, i, j, c;
  head.fill(-1, 0, cells);
  for (i = 0; i < n; i++) {
    var cx = Math.min(cols - 1, Math.max(0, (x[i] / D) | 0)), cy = Math.min(rows - 1, Math.max(0, (y[i] / D) | 0));
    c = cy * cols + cx; next[i] = head[c]; head[c] = i;
  }

  var cnt = [0, 0, 0], total = 0, max = Math.min(L.maxLinks, g.seg[0].length / 4), seg = g.seg;
  function test(a, b) {
    var dx = x[a] - x[b], dy = y[a] - y[b], d2 = dx * dx + dy * dy;
    if (d2 >= D2) return;
    var bk = d2 < D2 * 0.33 ? 0 : (d2 < D2 * 0.66 ? 1 : 2), arr = seg[bk], p = cnt[bk] * 4;
    if (p + 4 > arr.length) return;
    arr[p] = x[a]; arr[p + 1] = y[a]; arr[p + 2] = x[b]; arr[p + 3] = y[b];
    cnt[bk]++; total++;
  }

  outer:
  for (var gy = 0; gy < rows; gy++) {
    for (var gx = 0; gx < cols; gx++) {
      c = gy * cols + gx;
      for (i = head[c]; i !== -1; i = next[i]) {
        for (j = next[i]; j !== -1; j = next[j]) test(i, j);
        for (var q = 0; q < 4; q++) {
          var nx = gx + NX[q], ny = gy + NY[q];
          if (nx < 0 || nx >= cols || ny >= rows) continue;
          for (j = head[ny * cols + nx]; j !== -1; j = next[j]) test(i, j);
        }
        if (total >= max) break outer;
      }
    }
  }

  var ctx = this.ctx, alphas = [1, 0.6, 0.28];
  ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  ctx.strokeStyle = L.color; ctx.lineWidth = L.width; ctx.lineCap = 'round';
  for (var b = 0; b < 3; b++) {
    if (!cnt[b]) continue;
    ctx.globalAlpha = L.opacity * alphas[b];
    ctx.beginPath();
    var arr = seg[b];
    for (var s = 0, e = cnt[b] * 4; s < e; s += 4) { ctx.moveTo(arr[s], arr[s + 1]); ctx.lineTo(arr[s + 2], arr[s + 3]); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
};

/* ---------------------------------------------------------------------
 *  Main loop
 * ------------------------------------------------------------------- */

P._frame = function (ts) {
  if (!this._running) return;

  var interval = 1000 / (isFinite(this.o.fps) && this.o.fps > 0 ? this.o.fps : 60);
  var elapsed = ts - this._last;
  if (elapsed >= interval - 1) {                   // frame-rate cap: skip early ticks
    this._last = ts;
    var dt = Math.min(elapsed, 50) / 1000;         // clamp so a stall never teleports particles

    var t0 = now();
    try {
      this._update(dt);
      this._render();
      this._errStreak = 0;
    } catch (e) {
      this._errStreak++; this._errTotal++;
      if (this._errStreak >= MAX_RENDER_ERRORS || this._errTotal >= MAX_TOTAL_ERRORS) {
        warn('Animation stopped after ' + (this._errStreak >= MAX_RENDER_ERRORS
          ? MAX_RENDER_ERRORS + ' consecutive'
          : MAX_TOTAL_ERRORS + ' intermittent') + ' render errors: ' + (e && e.message ? e.message : e));
        this._broken = true;
        this._sync();
        return;                                    // do NOT schedule another frame
      }
    }
    var work = now() - t0;

    /* stats */
    this._fpsCount++;
    if (ts - this._fpsClock >= 1000) { this._fps = Math.round(this._fpsCount * 1000 / (ts - this._fpsClock)); this._fpsCount = 0; this._fpsClock = ts; }

    /* adaptive quality (ignores the first ~1.5s while the JIT warms up) */
    this._ema += (work - this._ema) * 0.1;
    var ad = this.o.adaptive;
    if (ad.enable && ++this._frames > 90 && ++this._adCount >= 45) {
      this._adCount = 0;
      if (this._ema > ad.budgetMs && this._quality > ad.minRatio) {
        this._quality = Math.max(ad.minRatio, this._quality * 0.85); this._applyCount();
      } else if (this._ema < ad.budgetMs * 0.45 && this._quality < 1) {
        this._quality = Math.min(1, this._quality * 1.08 + 0.01); this._applyCount();
      }
    }
  }
  this._raf = requestAnimationFrame(this._boundFrame);   // scheduled AFTER the work (PART-006)
};

/** Start or stop the loop depending on every "should we animate?" condition. */
P._sync = function () {
  if (this._destroyed) return;
  var o = this.o;
  var hidden = o.pauseWhenHidden && (document.hidden || !this._inView);
  var reduced = o.respectReducedMotion && this._reduced;
  var should = !this._paused && !this._broken && !hidden && !reduced;

  if (should && !this._running) {
    this._running = true;
    this._last = now(); this._fpsClock = this._last; this._fpsCount = 0;
    this._raf = requestAnimationFrame(this._boundFrame);
  } else if (!should && this._running) {
    this._running = false;
    cancelAnimationFrame(this._raf); this._raf = 0;
  }
};

/* ---------------------------------------------------------------------
 *  Observers & events
 * ------------------------------------------------------------------- */

P._observe = function () {
  var self = this, rafId = 0;

  if (typeof ResizeObserver !== 'undefined') {
    this._ro = new ResizeObserver(function () {
      if (rafId) return;                               // coalesce bursts into one per frame
      rafId = requestAnimationFrame(function () { rafId = 0; self.resize(); });
    });
    this._ro.observe(this.canvas);
  } else {
    this._onWinResize = function () { self.resize(); };
    window.addEventListener('resize', this._onWinResize);
  }

  if (typeof IntersectionObserver !== 'undefined') {
    this._io = new IntersectionObserver(function (entries) {
      self._inView = entries[entries.length - 1].isIntersecting;
      self._rectDirty = true;
      self._sync();
    });
    this._io.observe(this.canvas);
  }

  this._onVis = function () { self._sync(); };
  document.addEventListener('visibilitychange', this._onVis);

  if (window.matchMedia) {
    this._mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    this._reduced = this._mql.matches;
    this._onMql = function (e) { self._reduced = e.matches; self._sync(); self._render(); };
    if (this._mql.addEventListener) this._mql.addEventListener('change', this._onMql);
    else if (this._mql.addListener) this._mql.addListener(this._onMql);
  }
};

/** Attach pointer listeners ONLY if interaction is enabled. */
P._bind = function () {
  this._unbind();
  var o = this.o, self = this;
  if (o.pointer.mode === 'none' && o.click.mode === 'none') return;

  function locate(e) {
    if (self._rectDirty || !self._rect) { self._rect = self.canvas.getBoundingClientRect(); self._rectDirty = false; }
    var r = self._rect;
    if (!r.width || !r.height) return false;
    var x = (e.clientX - r.left) * (self.w / r.width), y = (e.clientY - r.top) * (self.h / r.height);
    var inside = x >= 0 && y >= 0 && x <= self.w && y <= self.h;
    self._pointer.active = inside;
    if (inside) { self._pointer.x = x; self._pointer.y = y; }
    return inside;
  }

  this._h = {
    move:  function (e) { locate(e); },
    down:  function (e) {
      if (!locate(e)) return;
      var c = o.click;
      if (c.mode === 'burst') self.burst(self._pointer.x, self._pointer.y, c.count);
      else if (c.mode === 'pulse') self.pulse(self._pointer.x, self._pointer.y, c.radius, c.strength);
    },
    up:    function (e) { if (e.pointerType === 'touch' || e.pointerType === 'pen') self._pointer.active = false; },
    leave: function () { self._pointer.active = false; },
    dirty: function () { self._rectDirty = true; }
  };
  var h = this._h, passive = { passive: true };
  window.addEventListener('pointermove', h.move, passive);
  window.addEventListener('pointerdown', h.down, passive);
  window.addEventListener('pointerup', h.up, passive);
  window.addEventListener('pointercancel', h.leave, passive);
  window.addEventListener('blur', h.leave);
  document.addEventListener('mouseleave', h.leave);
  window.addEventListener('scroll', h.dirty, { passive: true, capture: true });
};

P._unbind = function () {
  var h = this._h; if (!h) return;
  window.removeEventListener('pointermove', h.move);
  window.removeEventListener('pointerdown', h.down);
  window.removeEventListener('pointerup', h.up);
  window.removeEventListener('pointercancel', h.leave);
  window.removeEventListener('blur', h.leave);
  document.removeEventListener('mouseleave', h.leave);
  window.removeEventListener('scroll', h.dirty, true);
  this._h = null;
};

/* ========================================================================
 *  Public API
 * ====================================================================== */

/** Pause animation (the loop stops completely; zero CPU). */
P.pause = function () { this._paused = true; this._sync(); return this; };

P.play = function () { this._paused = false; this._broken = false; this._errStreak = 0; this._errTotal = 0; this._sync(); return this; };

/** Alias of play() — matches the resume() wording in API.md / MIGRATION.md. */
P.resume = P.play;

/** Toggle between pause() and play(). */
P.toggle = function () { return this._paused ? this.play() : this.pause(); };

/**
 * Re-measure the canvas. Called automatically via ResizeObserver; call it
 * manually only if you resize the canvas in a way the browser can't observe.
 */
P.resize = function () {
  if (this._destroyed) return this;
  var info = this._measure(false);
  this._rectDirty = true;
  if (info.oldW && info.oldH && (info.oldW !== this.w || info.oldH !== this.h)) {
    var kx = this.w / info.oldW, ky = this.h / info.oldH;
    for (var i = 0; i < this.nReg; i++) { this.x[i] *= kx; this.y[i] *= ky; }
  }
  if (info.dprChanged) this._buildSprites();
  this._computeBase();
  this._applyCount();
  this._render();
  return this;
};

/**
 * Change options on the fly (deep-merged into the current ones).
 * Rebuilds sprites and particles, keeps the canvas and pause state.
 * @param {object} partial
 */
P.update = function (partial) {
  if (this._destroyed || !partial) return this;
  var o = this.o;
  /* Snapshot interaction config before merge so we only rebind listeners
     when pointer/click actually changed (avoids tearing down and re-adding
     seven window listeners on every unrelated option change). */
  var pm = o.pointer.mode, cm = o.click.mode;
  if (partial.preset) {
    if (Object.prototype.hasOwnProperty.call(PRESETS, partial.preset)) merge(o, PRESETS[partial.preset]);   // own keys only (PART-012)
    else warn('Unknown preset "' + partial.preset + '".');
  }
  merge(o, partial);
  sanitize(o);
  this._quality = 1;
  this._errStreak = 0;
  this._errTotal = 0;
  this._broken = false;              // a config change gives the loop a fresh start (PART-006)
  if ((o.maxCount | 0) > this.maxCount || (o.count | 0) > this.maxCount) this._allocate();
  this._measure(true);
  this._rebuild();
  if (o.pointer.mode !== pm || o.click.mode !== cm) this._bind();
  this._render();
  this._sync();
  return this;
};

/**
 * Emit a burst of particles from a point (CSS px, relative to the canvas).
 * Uses a small fixed pool, so spamming it can never leak memory.
 * @param {number} x @param {number} y @param {number} [count=10]
 */
P.burst = function (x, y, count) {
  if (this._destroyed) return this;
  if (!isFinite(x) || !isFinite(y)) { warn('Invalid burst coordinates ignored.'); return this; }
  count = count == null ? 10 : count;
  var start = this.maxCount, end = this.total, made = 0;
  for (var i = start; i < end && made < count; i++) {
    if (this.ttl[i] > 0) continue;
    this._init(i);
    var a = Math.random() * TAU, v = 80 + Math.random() * 140;
    this.x[i] = x; this.y[i] = y;
    this.vx[i] = 0; this.vy[i] = 0;
    this.ex[i] = Math.cos(a) * v; this.ey[i] = Math.sin(a) * v;
    this.sz[i] *= 1 + Math.random() * 0.3;
    this.al[i] = Math.max(this.al[i], 0.6);
    this.ttl[i] = this.ttl0[i] = 0.9 + Math.random() * 0.6;
    made++;
  }
  if (!this._running) this._render();
  return this;
};

/**
 * Shockwave: push regular particles away from a point.
 * @param {number} x @param {number} y @param {number} [radius=180] @param {number} [strength=1]
 */
P.pulse = function (x, y, radius, strength) {
  if (this._destroyed) return this;
  if (!isFinite(x) || !isFinite(y)) { warn('Invalid pulse coordinates ignored.'); return this; }
  if (radius == null) radius = 180;
  if (strength == null) strength = 1;
  if (!isFinite(radius) || radius <= 0) { warn('Invalid pulse radius ' + radius + ' ignored.'); return this; }
  if (!isFinite(strength)) { warn('Invalid pulse strength ' + strength + ' ignored.'); return this; }   // NaN must never poison ex/ey (PART-008)
  var r2 = radius * radius;
  for (var i = 0; i < this.nReg; i++) {
    var dx = this.x[i] - x, dy = this.y[i] - y, d2 = dx * dx + dy * dy;
    if (d2 >= r2 || d2 < 0.01) continue;
    var d = Math.sqrt(d2), f = (1 - d / radius) * 420 * strength / d;
    this.ex[i] += dx * f; this.ey[i] += dy * f;
  }
  return this;
};

/** @returns {{fps:number, particles:number, quality:number, frameMs:number, running:boolean}} */
P.getStats = function () {
  if (this._destroyed) return { fps: 0, particles: 0, quality: 0, frameMs: 0, running: false };   // PART-010
  return {
    fps: this._fps, particles: this.nReg, quality: Math.round(this._quality * 100) / 100,
    frameMs: Math.round(this._ema * 100) / 100, running: this._running
  };
};

/** Stop everything, remove listeners, remove the canvas (if we created it). */
P.destroy = function () {
  if (this._destroyed) return;
  this._running = false;
  cancelAnimationFrame(this._raf);
  this._destroyed = true;
  this._unbind();
  if (this._ro) this._ro.disconnect();
  if (this._io) this._io.disconnect();
  if (this._onWinResize) window.removeEventListener('resize', this._onWinResize);
  if (this._onVis) document.removeEventListener('visibilitychange', this._onVis);
  if (this._mql) {
    if (this._mql.removeEventListener) this._mql.removeEventListener('change', this._onMql);
    else if (this._mql.removeListener) this._mql.removeListener(this._onMql);
  }
  if (this._ownCanvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
  else if (this.ctx) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  for (var i = this._restore.length - 1; i >= 0; i--) this._restore[i][0].style[this._restore[i][1]] = this._restore[i][2];
  this._restore = [];
  if (this._host && this._host.__jexParticles === this) delete this._host.__jexParticles;
  /* Drop the IMG_CACHE entries only this instance pinned; URLs still in use
     by other instances stay cached, and pending callbacks are released. */
  for (var u = 0; u < this._imgUrls.length; u++) {
    var entry = IMG_CACHE[this._imgUrls[u]];
    if (entry && --entry.refs <= 0) { entry.cbs = []; delete IMG_CACHE[this._imgUrls[u]]; }
  }
  this._imgUrls = null;
  this._imgPending = null;
  this.sprites = this.specs = this.variants = this.grid = null;
  this.x = this.y = this.vx = this.vy = this.ex = this.ey = this.sz = this.al = null;
  this.rot = this.vr = this.ph = this.tw = this.dp = this.spd = this.ttl = this.ttl0 = this.sp = null;
};

/* ========================================================================
 *  Static API
 * ====================================================================== */

JexParticles.version = VERSION;

/** Same as `new JexParticles(target, options)`. */
JexParticles.create = function (target, options) { return new JexParticles(target, options); };

/**
 * Register a reusable shape by name.
 * @param {string} name
 * @param {function(CanvasRenderingContext2D, number, string)} drawFn
 *        (ctx, size, color); ctx origin is the centre of the box.
 */
JexParticles.registerShape = function (name, drawFn) {
  if (typeof name !== 'string' || typeof drawFn !== 'function') throw new TypeError('registerShape(name, drawFn)');
  if (name === '__proto__' || name === 'constructor' || name === 'prototype') throw new TypeError('registerShape: unsafe name "' + name + '".');   // PART-002
  REGISTRY[name] = drawFn;
};

/** Add or replace a preset. */
JexParticles.registerPreset = function (name, options) {
  if (typeof name !== 'string') throw new TypeError('registerPreset(name, options)');
  if (name === '__proto__' || name === 'constructor' || name === 'prototype') throw new TypeError('registerPreset: unsafe name "' + name + '".');   // PART-002
  PRESETS[name] = merge({}, options);
};

/** Names of built-in shapes and presets (handy for demos/UI). */
JexParticles.shapes = function () { return Object.keys(SHAPES).concat(Object.keys(REGISTRY)); };
JexParticles.presets = function () { return Object.keys(PRESETS); };

/**
 * Auto-create fields from markup:
 *   <div data-jex-particles="snow"></div>
 *   <div data-jex-particles='{"preset":"embers","count":40}'></div>
 * @param {ParentNode} [rootEl=document]
 * @returns {JexParticles[]}
 */
JexParticles.scan = function (rootEl) {
  var out = [], nodes = (rootEl || document).querySelectorAll('[data-jex-particles]');
  for (var i = 0; i < nodes.length; i++) {
    var el = nodes[i];
    if (el.__jexParticles) continue;
    var raw = el.getAttribute('data-jex-particles'), opts = {};
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        /* Only accept a plain options object; a bare number/string/true
           that happens to be valid JSON is treated as a preset name. */
        opts = isPlain(parsed) ? parsed : { preset: String(raw).trim() };
      } catch (e) { opts = { preset: raw.trim() }; }
    }
    el.__jexParticles = new JexParticles(el, opts);
    out.push(el.__jexParticles);
  }
  return out;
};

  return JexParticles;
}));
