/*!
 * JexMotion.js v2.0.6 — wind-driven particle-weather engine
 * Sakura petals, maple leaves, snow, fireflies — or anything you can draw as SVG.
 * Zero dependencies · MIT License
 * https://github.com/kavineksith/personal-projects/tree/main/Jexnevexa/Motion
 */
(function (root, factory) {
  'use strict';
  var lib = factory();
  if (typeof define === 'function' && define.amd) {
    define([], function () { return lib; });
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = lib;
    module.exports.default = lib;
  }
  if (typeof window !== 'undefined') {
    window.JexMotion = lib;
  } else if (root) {
    root.JexMotion = root.JexMotion || lib;
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

/*!
 * JexMotion.js v2.0.6 — ESM source
 * A wind-driven particle-weather engine for the web. Sakura petals, maple
 * leaves, snow, fireflies — or anything you can draw as SVG. Zero dependencies.
 *
 * This is the editable source. Run `node scripts/build.mjs` to produce the
 * UMD bundle `dist/jexnevexa-motion.js` that works as <script>, CommonJS and AMD.
 *
 * Copyright (c) 2026 Kavin Eksith
 * License: MIT (see LICENSE)
 *
 * Repository layout note: the engine is intentionally consolidated into this
 * single ESM file so the build is a zero-dependency UMD wrapper (no bundler,
 * no transpiler, no CSS pipeline). The sections below were previously split
 * across utils/, core/, renderers/, elements/ and presets/ and are kept in
 * dependency order: math → rng → noise → color → svg → events → builtin
 * elements → pool → particle → physics → windfield → renderers → assets →
 * layer → engine → presets → scene → public API.
 */

/* ==========================================================================
 *  Section 1 — math helpers (allocation-free hot-path utilities)
 * ======================================================================== */

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => t * t * (3 - 2 * t);
const mix = lerp;

/** Shortest signed angular difference between two angles (radians), -PI..PI */
function angleDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** Lerp between two angles taking the shortest path around the circle. */
const lerpAngle = (a, b, t) => b + angleDiff(a, b) * t;

/** Random float in [min, max) from a uniform source `r` (0..1). */
const rand = (r, min, max) => min + r() * (max - min);

/** One-line warnings for hostile/degraded input (validated clamps etc.). */
const warn = (msg) => console.warn('[jex-motion] ' + msg);

/** Random integer in [min, max] inclusive. */
const randInt = (r, min, max) => Math.floor(min + r() * (max - min + 1));

/** Pick an item from an array using a uniform source `r`. */
const pick = (arr, r) => arr[Math.floor(r() * arr.length)];

/** Frame-rate independent exponential smoothing factor. */
const expo = (halfLife, dt) => 1 - Math.exp(-Math.LN2 * (dt / halfLife));

/** Convert radians to degrees. */
const radToDeg = (rad) => rad / DEG;

/** Convert degrees to radians. */
const degToRad = (deg) => deg * DEG;

/** Poisson-style wait time between events (seconds). mean = average interval. */
const poisson = (r, mean) => -Math.log(1 - r()) * mean;

/* ==========================================================================
 *  Section 2 — seeded RNG (mulberry32)
 * ======================================================================== */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Creates an RNG. Accepts a number, a string (hashed), or nothing (auto seed).
 * Returns a function() -> float in [0, 1).
 */
function createRng(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return mulberry32(seed);
  }
  if (typeof seed === 'string' && seed.length) {
    return mulberry32(hashString(seed));
  }
  return mulberry32((Math.random() * 0xffffffff) >>> 0);
}

/** Cheap deterministic string hash (FNV-1a-ish). */
function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* ==========================================================================
 *  Section 3 — 1D value noise (smooth, seeded, table-driven)
 * ======================================================================== */

const NOISE_TABLE_SIZE = 256;

class Noise1D {
  constructor(seed = 1) {
    const r = mulberry32(seed >>> 0 || 1);
    this.table = new Float32Array(NOISE_TABLE_SIZE);
    for (let i = 0; i < NOISE_TABLE_SIZE; i++) this.table[i] = r();
  }

  /** Smooth value noise sampled at position `x` (any float). Output 0..1. */
  at(x) {
    const t = ((x % NOISE_TABLE_SIZE) + NOISE_TABLE_SIZE) % NOISE_TABLE_SIZE;
    const i = Math.floor(t);
    const f = smoothstep(t - i);
    const a = this.table[i];
    const b = this.table[(i + 1) % NOISE_TABLE_SIZE];
    return lerp(a, b, f);
  }

  range(x, min, max) { return min + this.at(x) * (max - min); }
  signed(x, min, max) { return this.range(x, min, max); }
}

/** Multi-octave noise: stacked octaves give gusts a natural texture. */
class Fbm1D {
  constructor(seed = 1, octaves = 3) {
    this.layers = [];
    for (let o = 0; o < octaves; o++) {
      this.layers.push(new Noise1D((seed + o * 7919) >>> 0));
    }
    this.norm = 0;
    this.amps = [];
    let amp = 1;
    for (let o = 0; o < octaves; o++) {
      this.amps.push(amp);
      this.norm += amp;
      amp *= 0.5;
    }
  }

  at(x) {
    let sum = 0;
    let freq = 1;
    for (let i = 0; i < this.layers.length; i++) {
      sum += this.layers[i].at(x * freq) * this.amps[i];
      freq *= 2.03; // slightly off octave ratio avoids obvious periodicity
    }
    return sum / this.norm;
  }

  range(x, min, max) { return min + this.at(x) * (max - min); }
}

/** Ambient sine helper — circular, perfectly periodic motion (firefly drift). */
const sineDrift = (t, phase) => Math.sin(t * TAU + phase);

/* ==========================================================================
 *  Section 4 — color utilities (parse / convert / adjust / palette)
 * ======================================================================== */

const NAMED = {
  white: [255, 255, 255], black: [0, 0, 0], red: [255, 0, 0],
  green: [0, 128, 0], blue: [0, 0, 255], yellow: [255, 255, 0],
  orange: [255, 165, 0], pink: [255, 192, 203], purple: [128, 0, 128],
  gold: [255, 215, 0], cyan: [0, 255, 255], magenta: [255, 0, 255],
  gray: [128, 128, 128], grey: [128, 128, 128], silver: [192, 192, 192],
};

/** Parse any CSS-ish color to { r, g, b } 0..255. Returns null if unknown. */
function parseColor(input) {
  if (!input) return null;
  if (typeof input === 'object' && input.r != null) {
    return { r: clamp(input.r, 0, 255), g: clamp(input.g, 0, 255), b: clamp(input.b, 0, 255) };
  }
  const str = String(input).trim().toLowerCase();

  if (NAMED[str]) return { r: NAMED[str][0], g: NAMED[str][1], b: NAMED[str][2] };

  const hexMatch = str.match(/^#?([0-9a-f]{3,8})$/);
  if (hexMatch) {
    let h = hexMatch[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    if (h.length === 6 || h.length === 8) {
      return {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16),
      };
    }
  }

  const rgbMatch = str.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/);
  if (rgbMatch) return { r: +rgbMatch[1], g: +rgbMatch[2], b: +rgbMatch[3] };

  const hslMatch = str.match(/hsla?\(\s*([\d.-]+)(?:deg)?[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?/);
  if (hslMatch) return hslToRgb(+hslMatch[1], +hslMatch[2] / 100, +hslMatch[3] / 100);

  return null;
}

function rgbToHex({ r, g, b }) {
  const to = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  const d = max - min;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h *= 60;
  }
  return { h, s, l };
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return {
    r: Math.round(channel(h + 1 / 3) * 255),
    g: Math.round(channel(h) * 255),
    b: Math.round(channel(h - 1 / 3) * 255),
  };
}

/** Shift a color's hue by degrees, scale saturation and lightness. */
function adjustColor(color, { dh = 0, ds = 1, dl = 1 }) {
  const rgb = parseColor(color);
  if (!rgb) return null;
  const hsl = rgbToHsl(rgb);
  return hslToRgb(hsl.h + dh, clamp(hsl.s * ds, 0, 1), clamp(hsl.l * dl, 0, 1));
}

/**
 * Build a "natural" palette from a set of base colors: each base is expanded
 * with slight hue and lightness variance so particles never look cloned.
 */
function buildPalette(bases, size, rng) {
  if (!bases || !bases.length) return ['#ffffff'];
  const out = [];
  for (let i = 0; i < size; i++) {
    const base = bases[i % bases.length];
    const rgb = parseColor(base) || { r: 255, g: 255, b: 255 };
    const hsl = rgbToHsl(rgb);
    const h = hsl.h + (rng() - 0.5) * 10;
    const s = clamp(hsl.s * (0.9 + rng() * 0.2), 0, 1);
    const l = clamp(hsl.l + (rng() - 0.5) * 0.14, 0.03, 0.97);
    out.push(rgbToHex(hslToRgb(h, s, l)));
  }
  return out;
}

/** Mix two colors (t=0 -> a, t=1 -> b). */
function mixColors(a, b, t) {
  const ca = parseColor(a), cb = parseColor(b);
  if (!ca || !cb) return null;
  return { r: lerp(ca.r, cb.r, t), g: lerp(ca.g, cb.g, t), b: lerp(ca.b, cb.b, t) };
}

const hex = rgbToHex;

/* ==========================================================================
 *  Section 5 — SVG element preparation + sanitization
 * ======================================================================== */

const SVG_NS = 'http://www.w3.org/2000/svg';
// Two separate regexes: a stateless one for .test() and a global one for
// replaceAll-style recoloring (a /g flag would make .test() stateful).
const CURRENT_COLOR = /currentcolor/i;
const CURRENT_COLOR_ALL = /currentcolor/gi;

/**
 * Normalize an element definition.
 * Accepted inputs:
 *   - raw SVG string (starts with '<svg' or '<?xml')
 *   - a URL ending in .svg (fetched once, cached)
 *   - an object { svg | src | image, id, weight, tint }
 *   - an Element (rare; treated via outerHTML)
 */
function normalizeElement(def) {
  let rec;
  if (typeof def === 'string') {
    const trimmed = def.trim();
    rec = trimmed.startsWith('<svg') || trimmed.startsWith('<?xml')
      ? { svg: trimmed }
      : { src: trimmed };
  } else if (def && (def.svg || def.src || def.image)) {
    rec = { ...def };
    // A bare `image` value is the plausible-but-unsupported shape
    // ({ image: 'https://…png' } / { image: <img> }): without a `src` it
    // prepared to no markup and no type, and the DOM renderer wrote the
    // literal string "undefined" into the particle node. Normalize it to
    // the documented `src` form so it loads through the same scheme-checked
    if (rec.image != null && !rec.svg && !rec.src) {
      if (typeof rec.image === 'string') {
        rec.src = rec.image;
        rec.image = undefined;   // keep _loadImage reading rec.src, not string.src
      } else if (typeof rec.image === 'object' && typeof rec.image.src === 'string') {
        rec.src = rec.image.src;      // pre-loaded Image: reuse its URL
      }
    }
  } else if (typeof def === 'object' && def instanceof Element) {
    rec = { svg: def.outerHTML };
  } else {
    throw new TypeError('[jex-motion] Unsupported element definition: ' + typeof def);
  }
  rec.id = rec.id || ('el' + Math.random().toString(36).slice(2, 8));
  rec.weight = typeof rec.weight === 'number' && rec.weight > 0 ? rec.weight : 1;
  return rec;
}

/**
 * Prepare an inline SVG string for rendering: ensures viewBox, detects
 * currentColor usage, injects a pointer-events guard. Returns prepared rec.
 */
function prepareSvg(svgStr) {
  let markup = svgStr.trim();
  markup = markup
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  let vbMatch = markup.match(/viewBox\s*=\s*["']\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*["']/i);
  let vbW = 100, vbH = 100;
  if (vbMatch) {
    vbW = +vbMatch[3]; vbH = +vbMatch[4];
  } else {
    const wMatch = markup.match(/\bwidth\s*=\s*["']([\d.]+)/i);
    const hMatch = markup.match(/\bheight\s*=\s*["']([\d.]+)/i);
    if (wMatch && hMatch) { vbW = +wMatch[1]; vbH = +hMatch[1]; }
  }
  const aspect = vbW && vbH ? vbW / vbH : 1;

  if (!vbMatch) {
    markup = markup.replace(/<svg([^>]*)>/i, (m, attrs) =>
      `<svg${attrs} viewBox="0 0 ${vbW} ${vbH}">`);
  }
  // Strip fixed size attributes on the ROOT <svg> tag only.
  markup = markup.replace(/<svg([^>]*)>/i, (m, attrs) =>
    `<svg${attrs.replace(/\s(width|height)\s*=\s*["'][\d.]+(px)?["']/gi, '')}>`);

  const usesCurrentColor = CURRENT_COLOR.test(markup);

  if (!/pointer-events/i.test(markup)) {
    markup = markup.replace(/<svg([^>]*)>/i, (m, attrs) =>
      `<svg${attrs} style="pointer-events:none;overflow:visible">`);
  }

  return { markup, aspect, usesCurrentColor };
}

/** Replace currentColor tokens with a concrete color (canvas rasterization). */
function bakeSvgColor(markup, color) {
  const c = parseColor(color);
  const h = c ? rgbToHex(c) : '#ffffff';
  return markup.replace(CURRENT_COLOR_ALL, h);
}

/** Build a data URI for an SVG string. */
function svgToDataUri(markup) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup)
    .replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29');
}

/**
 * Strict allowlist sanitizer for user-supplied SVG. Only a known-safe set of
 * tags survives (svg/g/path/circle/rect/line/polyline/polygon/ellipse/defs/
 * linearGradient/radialGradient/stop/title); every other tag's markup is
 * dropped entirely (script, foreignObject, iframe, image, use, style,
 * animate, a, ...). All attributes are stripped except a numeric/length/
 * path-data whitelist, so `on*` handlers, href/xlink:href URIs and any
 * javascript: scheme can never reach the innerHTML sink in the DOM renderer.
 * Entity-decoded payloads are covered because decoding happens before the
 * tag walk (see decode pass).
 *
 * `radialGradient` is required by the built-in SNOW_DOT/FIREFLY/SPARK
 * elements (2.0.1 dropped it, rendering those particles invisible — it is
 * paint-server only: its only risky attribute is href/xlink:href, which the
 * attribute pass strips like on every other tag).
 */
const SVG_SAFE_TAGS = new Set([
  'svg', 'g', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon',
  'ellipse', 'defs', 'lineargradient', 'radialgradient', 'stop', 'title',
]);
const SVG_NUM_ATTRS = new Set([
  'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'x2', 'y1', 'y2',
  'width', 'height', 'cx1', 'cy1', 'fx', 'fy',
]);
const SVG_STYLE_ATTR_OK = new Set(['fill', 'stroke', 'opacity', 'fill-opacity', 'stroke-opacity', 'fill-rule', 'clip-rule', 'transform']);

const VALUE_URL_SCHEME_RE = /(?:javascript|vbscript|livescript|mocha)\s*:/i;
const VALUE_DATA_HTML_RE = /data\s*:\s*text\s*\/\s*html/i;

const VALUE_INERT_RE =
  /[\u0000-\u0020\u007F\u00A0\u00AD\u061C\u1680\u180E\u2000-\u200F\u2028\u2029\u202F\u205F\u2060\u2061-\u2064\u3000\uFE00-\uFE0F\uFEFF\u{E0000}-\u{E01EF}]/gu;

function decodeCssEscapes(v) {
  return String(v)
    .replace(/\\([0-9a-fA-F]{1,6})[\t\n\f\r ]?/g, (m, h) => {
      const cp = parseInt(h, 16);
      return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    })
    .replace(/\\([\s\S])/g, '$1');
}

function valueHasSchemeSmuggle(val) {
  const v = String(val);
  const probe = decodeCssEscapes(v).replace(VALUE_INERT_RE, '');
  if (VALUE_URL_SCHEME_RE.test(probe) || VALUE_DATA_HTML_RE.test(probe)) return true;
  const urlRe = /url\(\s*(?:'([^']*)'|"([^"]*)"|([^)]*))/gi;
  let m;
  while ((m = urlRe.exec(v)) !== null) {
    const payload = decodeCssEscapes(String(m[1] !== undefined ? m[1] : (m[2] !== undefined ? m[2] : (m[3] || ''))))
      .replace(VALUE_INERT_RE, '');
    if (VALUE_URL_SCHEME_RE.test(payload) || VALUE_DATA_HTML_RE.test(payload)) return true;
  }
  return false;
}

function sanitizeSvg(markup) {
  // Decode common entities first so encoded payloads (e.g. &lt;script&gt;)
  // are seen as real tags by the pass below and get dropped.
  let s = String(markup)
    .replace(/&#(\d+);?/g, (m, d) => String.fromCharCode(+d))
    .replace(/&#x([0-9a-f]+);?/gi, (m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

  // Walk tags: drop any element whose name is not in the safe set, and
  // rebuild the safe ones with only allowlisted attributes. Content between
  // tags is NOT preserved — this is element markup for decoration only, and
  // stray text (e.g. leaked CSS `@import`, decoded script text) must never
  // reach innerHTML. Only whitelisted tags' attributes carry the visual data.
  const keptTags = [];
  s = s.replace(/<\s*(\/?)\s*([a-zA-Z][\w:-]*)([^>]*)>/g, (m, close, name, attrs) => {
    const tag = name.toLowerCase();
    if (!SVG_SAFE_TAGS.has(tag)) return '';                 // drop markup entirely
    if (close) return `</${tag}>`;
    // Rebuild attributes from the raw text: keep only word-named attrs whose
    // value contains no '<' or quote-escaping hazards and is not a URI attr.
    const kept = [];
    const attrRe = /([a-zA-Z:][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)'|[^\s>]+)/g;
    let am;
    while ((am = attrRe.exec(attrs)) !== null) {
      const aname = am[1];
      const val = am[3] !== undefined ? am[3] : (am[4] !== undefined ? am[4] : am[2]);
      const bare = aname.toLowerCase().replace(/^xlink:/, '');
      if (/^on/i.test(bare)) continue;                     // event handler
      if (bare === 'href' || bare === 'src' || bare === 'xlink:href') continue;
      if (/[<>&]/.test(val)) continue;                      // markup smuggle
      // Scheme smuggle inside a VALUE (e.g. fill="url(javascript:…)"): paint
      // url() references are inert in browsers, but the sanitizer's promise
      // is that no javascript:/vbscript:/data:text/html scheme ever reaches
      // the innerHTML sink — in any attribute, not just href. The probe
      // covers url()-wrapped forms, control-char/whitespace-split schemes
      if (valueHasSchemeSmuggle(val)) continue;
      if (SVG_NUM_ATTRS.has(bare) && !/^[#a-zA-Z0-9.,%+\-\s]*$/.test(val)) continue;
      if (!SVG_NUM_ATTRS.has(bare) && !SVG_STYLE_ATTR_OK.has(bare) && !/^[\w-]+$/.test(bare)) continue;
      kept.push(`${aname}="${String(val).replace(/"/g, '&quot;')}"`);
    }
    return `<${tag}${kept.length ? ' ' + kept.join(' ') : ''}>`;
  });

  // Everything that is NOT a kept tag (stray text between tags, decoded
  // entities, dropped-element content) is removed: rebuild from kept tags only.
  const onlyTags = s.match(/<\/?[a-zA-Z][^>]*>/g) || [];
  s = onlyTags.join('');

  // Drop any stray leftovers between tags (comments, CDATA, doctypes).
  s = s.replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
       .replace(/<!DOCTYPE[^>]*>/gi, '');
  return s;
}

/* ==========================================================================
 *  Section 6 — tiny event bus
 * ======================================================================== */

class Bus {
  constructor() { this.map = new Map(); }

  on(name, fn) {
    if (typeof fn !== 'function') return () => {};
    let list = this.map.get(name);
    if (!list) { list = []; this.map.set(name, list); }
    list.push(fn);
    return () => this.off(name, fn);
  }

  once(name, fn) {
    const off = this.on(name, (a) => { off(); fn(a); });
    return off;
  }

  off(name, fn) {
    const list = this.map.get(name);
    if (!list) return;
    const i = list.indexOf(fn);
    if (i !== -1) list.splice(i, 1);
  }

  emit(name, payload) {
    const list = this.map.get(name);
    if (!list || !list.length) return;
    for (let i = 0; i < list.length; i++) {
      const fn = list[i];
      if (typeof fn === 'function') fn(payload);
    }
  }

  clear() { this.map.clear(); }
}

/* ==========================================================================
 *  Section 7 — built-in SVG elements (petal, maple, snowflake, firefly …)
 * ======================================================================== */

const PETAL = `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
  <path fill="currentColor" d="M16 1.8c6.9 0 12.4 4.7 12.4 11.1 0 7.5-5.9 14.3-11 17.7-.9.6-1.9.6-2.8 0-5.1-3.4-11-10.2-11-17.7C3.6 6.5 9.1 1.8 16 1.8z"/>
  <path fill="#ffffff" fill-opacity=".22" d="M16 4.6c4.9 0 8.7 3.2 8.7 7.6 0 5-3.9 9.9-7.4 12.4 1.2-4.6 1.6-8.4.6-12.2-.8-3-3-5.4-6.3-6.9 1.3-.6 2.8-.9 4.4-.9z"/>
</svg>`;

const PETAL_SMALL = `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
  <path fill="currentColor" d="M16 2.6c5.2 0 9.4 3.6 9.4 8.5 0 5.7-4.5 11-8.4 13.6-.7.4-1.4.4-2 0-3.9-2.6-8.4-7.9-8.4-13.6C6.6 6.2 10.8 2.6 16 2.6z"/>
  <path fill="#ffffff" fill-opacity=".18" d="M16 5c3.7 0 6.6 2.4 6.6 5.7 0 3.7-3.1 7.6-5.8 9.4.8-3.4 1-6.2.3-8.9-.6-2.2-2.2-4-4.6-5.1 1.1-.7 2.2-1.1 3.5-1.1z"/>
</svg>`;

const MAPLE = `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
  <path fill="currentColor" d="M16 1.5l1.7 3.2 3.2-1.4-.6 3.6 3.7-.5-1.9 3.3 3.6 1.1-3 2.3 2.6 2.6-4 .7 1.2 3.8-3.9-1.1-.5 4.1-3.1-2.7-1.1 3.6L16 21l-2.5 2.9-1.1-3.6-3.1 2.7-.5-4.1-3.9 1.1 1.2-3.8-4-.7 2.6-2.6-3-2.3 3.6-1.1-1.9-3.3 3.7.5-.6-3.6 3.2 1.4L16 1.5z"/>
  <path fill="#000000" fill-opacity=".12" d="M16 1.5l1.7 3.2 3.2-1.4-.6 3.6 3.7-.5-1.9 3.3 3.6 1.1-3 2.3 2.6 2.6-4 .7 1.2 3.8-3.9-1.1-.5 4.1-3.1-2.7-1.1 3.6L16 21z"/>
  <path stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none" d="M16 21.5c-.5 2.3-.6 4.6-.2 7.1.1.7.3 1.3.2 1.9"/>
</svg>`;

const LEAF = `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
  <path fill="currentColor" d="M16 2c7 1.6 12 7.4 12.4 14.9.3 5.2-2.5 9.6-7.4 12.2-3.6-3.2-7.1-6.9-9.5-11-2.4-4.2-3.5-8.5-3.1-12.6.1-.8 3-3.5 7.6-3.5z"/>
  <path fill="#ffffff" fill-opacity=".2" d="M16 4.6c5.5 1.3 9.4 6 9.7 11.9.2 4.1-2 7.6-5.8 9.7-2.8-2.6-5.6-5.5-7.5-8.7-1.9-3.3-2.8-6.7-2.4-9.9.1-.7 2.4-2.9 6-3z"/>
  <path stroke="currentColor" stroke-opacity=".55" stroke-width="1" fill="none" d="M6.4 15.5c6.6-1.8 13-5.5 17.9-11"/>
</svg>`;

const SNOWFLAKE = `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
  <g stroke="currentColor" stroke-width="1.7" stroke-linecap="round" fill="none">
    <path d="M16 3v26M5.1 9.5l21.8 13M26.9 9.5L5.1 22.5"/>
    <path d="M16 7.5l-3.2 3.2M16 7.5l3.2 3.2M16 24.5l-3.2-3.2M16 24.5l3.2-3.2"/>
    <path d="M8.5 13.8l4.4 1.2M8.5 18.2l1.2-4.4M23.5 13.8l-1.2 4.4M23.5 18.2l-4.4-1.2"/>
  </g>
</svg>`;

const SNOW_DOT = `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
  <radialGradient id="zf-sd" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="currentColor" stop-opacity=".95"/>
    <stop offset="70%" stop-color="currentColor" stop-opacity=".45"/>
    <stop offset="100%" stop-color="currentColor" stop-opacity="0"/>
  </radialGradient>
  <circle cx="16" cy="16" r="15" fill="url(#zf-sd)"/>
</svg>`;

const FIREFLY = `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
  <radialGradient id="zf-ff" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="currentColor" stop-opacity="1"/>
    <stop offset="18%" stop-color="currentColor" stop-opacity=".95"/>
    <stop offset="40%" stop-color="currentColor" stop-opacity=".6"/>
    <stop offset="70%" stop-color="currentColor" stop-opacity=".22"/>
    <stop offset="100%" stop-color="currentColor" stop-opacity="0"/>
  </radialGradient>
  <circle cx="16" cy="16" r="15" fill="url(#zf-ff)"/>
  <circle cx="16" cy="16" r="2.4" fill="#ffffff" fill-opacity=".95"/>
</svg>`;

const SPARK = `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
  <radialGradient id="zf-sp" cx="50%" cy="50%" r="50%">
    <stop offset="0%" stop-color="currentColor" stop-opacity=".9"/>
    <stop offset="45%" stop-color="currentColor" stop-opacity=".25"/>
    <stop offset="100%" stop-color="currentColor" stop-opacity="0"/>
  </radialGradient>
  <path fill="url(#zf-sp)" d="M16 2l3 11 11 3-11 3-3 11-3-11-11-3 11-3z"/>
</svg>`;

const BUILTIN = {
  petal:      { id: 'petal',      svg: PETAL,      baseSize: 26, weight: 3 },
  petalSmall: { id: 'petal-small', svg: PETAL_SMALL, baseSize: 20, weight: 2 },
  maple:      { id: 'maple',      svg: MAPLE,      baseSize: 26, weight: 3 },
  leaf:       { id: 'leaf',       svg: LEAF,       baseSize: 24, weight: 2 },
  snowflake:  { id: 'snowflake',  svg: SNOWFLAKE,  baseSize: 18, weight: 3 },
  snowDot:    { id: 'snow-dot',   svg: SNOW_DOT,   baseSize: 14, weight: 2 },
  firefly:    { id: 'firefly',    svg: FIREFLY,    baseSize: 17, weight: 4 },
  spark:      { id: 'spark',      svg: SPARK,      baseSize: 10, weight: 1 },
};

/* ==========================================================================
 *  Section 8 — fixed-capacity object pool (zero allocations in the loop)
 * ======================================================================== */

class Pool {
  constructor(factory, reset, initial = 0) {
    this.factory = factory;
    this.resetFn = reset;
    this.free = [];
    this.live = [];
    for (let i = 0; i < initial; i++) this.free.push(factory());
  }

  acquire() {
    const obj = this.free.length ? this.free.pop() : this.factory();
    this.live.push(obj);
    return obj;
  }

  release(obj) {
    const i = this.live.indexOf(obj);
    if (i !== -1) this.live.splice(i, 1);
    if (this.resetFn) this.resetFn(obj);
    this.free.push(obj);
  }

  get count() { return this.live.length; }

  flush() { while (this.live.length) this.release(this.live[this.live.length - 1]); }

  destroy() { this.free.length = 0; this.live.length = 0; }
}

/* ==========================================================================
 *  Section 9 — particle model + spawn randomization
 * ======================================================================== */

/** Create a blank particle (never in the render loop). */
function createParticle() {
  return {
    active: false,
    burst: false,
    elemId: null,
    color: '#ffffff',
    usesCurrentColor: false,
    hueShift: 0,
    node: null,
    sprite: null,
    x: 0, y: 0, w: 12, h: 12,
    vx: 0, vy: 0,
    fall: 50,
    exposure: 1,
    drag: 2,
    swayAmp: 0, swayFreq: 0.3, swayPhase: 0,
    rotX: 0, rotY: 0, rotZ: 0,
    rotXV: 0, rotYV: 0, rotZV: 0,
    life: 0, ttl: -1,
    opacity: 1, oBase: 1,
    pulseAmp: 0, pulseFreq: 0.8, pulsePhase: 0,
    fadeIn: 0, fadeOut: 0,
    hueFilter: '',
    _lastO: -1,
    _elem: null,
  };
}

function spawnParticle(p, L, prof, elem, color, rng, ctx) {
  const flow = ctx.flow || {};
  const swayMul = flow.sway != null ? flow.sway : 1;
  const tumbleMul = flow.tumble != null ? flow.tumble : 1;
  const speedMul = ctx.speedMul != null ? ctx.speedMul : 1;

  p.active = true;
  p.burst = false;
  p.elemId = elem.id;
  p.color = color;
  p.usesCurrentColor = !!elem.usesCurrentColor;
  p.hueShift = ctx.colorHue || 0;

  const s = rand(rng, L.scaleRange[0], L.scaleRange[1]);
  const wpx = elem.baseSize * s;
  p.w = wpx;
  p.h = wpx / (elem.aspect || 1);

  p.vx = 0;
  p.vy = 0;
  p.fall = rand(rng, prof.fall[0], prof.fall[1]) * speedMul;

  p.x = prof.ttl ? rand(rng, 0, L.W) : rand(rng, -L.margin, L.W + L.margin);
  if (ctx.spawn === 'top') {
    p.y = p.fall >= 0 ? -p.h - rand(rng, 0, 60) : L.H + p.h + rand(rng, 0, 60);
  } else {
    p.y = rand(rng, -40, L.H * 0.9);
  }
  p.exposure = L.depth * (0.75 + rng() * 0.5);
  p.drag = prof.drag;

  p.swayAmp = rand(rng, prof.sway[0], prof.sway[1]) * swayMul * s;
  // Hostile/partial presets may omit profile.swayFreq — default instead of
  // dereferencing undefined (crash every frame previously).
  const swayF = (prof.swayFreq && isFinite(+prof.swayFreq[0]) && isFinite(+prof.swayFreq[1]))
    ? prof.swayFreq : [0.16, 0.45];
  p.swayFreq = rand(rng, swayF[0], swayF[1]) * Math.sqrt(speedMul);
  p.swayPhase = rng() * TAU;

  p.rotX = rng() * TAU;
  p.rotY = rng() * TAU;
  p.rotZ = rng() * TAU;
  p.rotXV = rand(rng, prof.tumble[0], prof.tumble[1]) * tumbleMul * (rng() < 0.5 ? -1 : 1);
  p.rotYV = p.rotXV * 0.35 * (rng() < 0.5 ? -1 : 1);
  p.rotZV = rand(rng, prof.spin[0], prof.spin[1]) * tumbleMul * (rng() < 0.5 ? -1 : 1);

  p.oBase = rand(rng, L.opacityRange[0], L.opacityRange[1]);
  p.opacity = p.oBase;
  p.life = 0;
  p.ttl = prof.ttl ? rand(rng, prof.ttl[0], prof.ttl[1]) : -1;
  p.fadeIn = 0.35;
  p.fadeOut = prof.fadeOut != null ? prof.fadeOut : 0.9;

  p.pulseAmp = prof.pulseAmp || 0;
  p.pulseFreq = prof.pulseFreq ? rand(rng, prof.pulseFreq[0], prof.pulseFreq[1]) : 0;
  p.pulsePhase = rng() * TAU;

  return p;
}

/** Spawn a burst particle at (x, y) with outward + swirl velocity. */
function spawnBurst(p, x, y, prof, elem, color, rng, opts) {
  spawnParticle(p, {
    W: 0, H: 0,
    depth: 1,
    scaleRange: [opts.scaleMin || 0.7, opts.scaleMax || 1.2],
    opacityRange: [0.7, 1],
    margin: 0,
  }, prof, elem, color, rng, { flow: { sway: 0.4, tumble: 1.6 }, spawn: 'top', speedMul: 1 });

  p.x = x;
  p.y = y;
  p.burst = true;
  p.ttl = opts.ttl || rand(rng, 1.2, 2.2);

  const ang = rng() * TAU;
  const sp = rand(rng, opts.speedMin || 60, opts.speedMax || 260);
  p.vx = Math.cos(ang) * sp;
  p.vy = Math.sin(ang) * sp * 0.55 - rand(rng, 20, 90);
  p.swayAmp *= 0.4;
  return p;
}

/* ==========================================================================
 *  Section 10 — physics (semi-implicit Euler toward a target velocity)
 * ======================================================================== */

function integrate(p, dt, t, wind, scene) {
  const speed = scene.speedGlobal;
  const swayMul = scene.flow.sway;
  const tumbleMul = scene.flow.tumble;

  const wob = Math.sin(t * p.swayFreq * TAU + p.swayPhase) * p.swayAmp * swayMul;
  const tvx = wind.x * p.exposure + wob;
  const tvy = wind.y * p.exposure * 0.55 + p.fall * speed;

  const k = 1 - Math.exp(-p.drag * dt);
  p.vx += (tvx - p.vx) * k;
  p.vy += (tvy - p.vy) * k;
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  const boost = 0.55 + clamp(scene.gustPower, 0, 2.2) * 0.45;
  const b = boost * tumbleMul * speed;
  p.rotX += p.rotXV * b * dt;
  p.rotY += p.rotYV * 0.4 * b * dt;
  p.rotZ += p.rotZV * tumbleMul * speed * dt;

  if (p.ttl > 0) {
    p.life += dt;
    if (p.life >= p.ttl) { p.active = false; return; }
  }

  let o = p.oBase;
  if (p.pulseAmp > 0) {
    o *= 1 - p.pulseAmp * (0.5 + 0.5 * Math.sin(t * p.pulseFreq * TAU + p.pulsePhase));
  }
  if (p.ttl > 0) {
    if (p.fadeIn && p.life < p.fadeIn) o *= p.life / p.fadeIn;
    const remain = p.ttl - p.life;
    if (remain < p.fadeOut) o *= clamp(remain / p.fadeOut, 0, 1);
  }
  p.opacity = o;
}

function isOutside(p, W, H, margin) {
  return (
    p.y - p.h > H + margin * 2 ||
    p.y + p.h < -margin * 4 ||
    p.x - p.w > W + margin * 3 ||
    p.x + p.w < -margin * 3
  );
}

/* ==========================================================================
 *  Section 11 — the wind engine (base + wander + gusts + local impulses)
 * ======================================================================== */

const MAX_GUSTS = 4;
const MAX_IMPULSES = 10;

class WindField {
  constructor(cfg, rng, noiseSeed) {
    this.cfg = cfg;
    this.rng = rng;
    this.t = 0;

    this.baseDir = cfg.direction;
    this.baseMag = cfg.strength;
    this.wanderAmp = typeof cfg.wanderAmp === 'number' ? cfg.wanderAmp : 32;

    this.dir = this.baseDir;
    this.mag = this.baseMag;

    this.wander = new Fbm1D(noiseSeed, 3);
    this.wanderDirOffset = 0;
    this.wanderMagFactor = 1;

    this.gusts = [];
    this.gustTimer = this._initialGustDelay();

    this.transition = null;
    this.impulses = [];

    this.gx = 0;
    this.gy = 0;
    this.gustPower = 0;
  }

  _initialGustDelay() { return poisson(this.rng, 2.5) + 0.8; }

  update(dt, speedMul) {
    this.t += dt;
    const t = this.t;
    const c = this.cfg;

    if (this.transition) {
      const tr = this.transition;
      tr.age += dt;
      const k = smoothstep(clamp(tr.age / tr.dur, 0, 1));
      this.baseDir = lerpAngle(tr.fromDir, tr.toDir, k);
      this.baseMag = lerp(tr.fromMag, tr.toMag, k);
      if (tr.age >= tr.dur) this.transition = null;
    }

    const wander = clamp(c.wander, 0, 1);
    if (wander > 0 && !this.transition) {
      const nDir = this.wander.at(t * 0.07);
      this.wanderDirOffset = (nDir - 0.5) * 2 * this.wanderAmp * wander;
      const nMag = this.wander.at(t * 0.045 + 37.7);
      this.wanderMagFactor = lerp(0.7, 1.35, nMag) * (0.4 + 0.6 * wander);
    }

    const gustiness = clamp(c.gust, 0, 1);
    if (gustiness > 0) {
      this.gustTimer -= dt;
      if (this.gustTimer <= 0 && this.gusts.length < MAX_GUSTS) {
        const power = (0.55 + this.rng() * 0.9) * gustiness;
        const g = {
          age: 0,
          dur: 0.7 + this.rng() * 1.9,
          power,
          jog: (this.rng() - 0.5) * 46 * gustiness,
        };
        this.gusts.push(g);
        if (this.onGust) this.onGust(g);
        this.gustTimer = poisson(this.rng, 3.6 / (0.35 + gustiness));
      }
    }
    let gPower = 0, gJog = 0;
    for (let i = this.gusts.length - 1; i >= 0; i--) {
      const g = this.gusts[i];
      g.age += dt;
      if (g.age >= g.dur) { this.gusts.splice(i, 1); continue; }
      const x = g.age / g.dur;
      const env = x < 0.22
        ? smoothstep(x / 0.22)
        : Math.pow(1 - (x - 0.22) / 0.78, 1.4);
      gPower += env * g.power;
      gJog += env * g.jog;
    }
    this.gustPower = gPower;

    this.dir = this.baseDir + this.wanderDirOffset + gJog;
    this.mag = Math.max(0, this.baseMag * this.wanderMagFactor * (1 + gPower)) * (speedMul || 1);
    const rad = degToRad(this.dir);
    this.gx = Math.sin(rad) * this.mag;
    this.gy = -Math.cos(rad) * this.mag;

    for (let i = this.impulses.length - 1; i >= 0; i--) {
      const im = this.impulses[i];
      im.age += dt;
      if (im.age >= im.ttl) this.impulses.splice(i, 1);
    }

    if (!Number.isFinite(this.dir) || !Number.isFinite(this.mag)) {
      this.dir = this.baseDir || 0;
      this.mag = this.baseMag || 0;
      this.wanderDirOffset = 0;
      this.gusts.length = 0;
    }
  }

  sample(x, y, out) {
    let vx = this.gx, vy = this.gy;
    const list = this.impulses;
    for (let i = 0; i < list.length; i++) {
      const im = list[i];
      const dx = x - im.x, dy = y - im.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > im.r2) continue;
      const fall = Math.exp(-(d2 / im.r2) * 3.2);
      const env = 1 - im.age / im.ttl;
      const f = fall * env * im.power;
      vx += im.vx * f;
      vy += im.vy * f;
    }
    out.x = vx;
    out.y = vy;
    return out;
  }

  addImpulse(x, y, vx, vy, strength = 1, radius = 110) {
    if (this.impulses.length >= MAX_IMPULSES) this.impulses.shift();
    const cap = 260 * strength;
    const m = Math.hypot(vx, vy) || 1;
    const s = Math.min(m, cap) / m;
    this.impulses.push({
      x, y, vx: vx * s, vy: vy * s,
      r2: radius * radius, power: 0.9 + strength * 0.4,
      age: 0, ttl: 0.55,
    });
  }

  windTo(direction, strength, duration = 2.5) {
    this.transition = {
      fromDir: this.baseDir,
      toDir: direction == null ? this.baseDir : direction,
      fromMag: this.baseMag,
      toMag: strength == null ? this.baseMag : strength,
      age: 0, dur: Math.max(0.05, duration),
    };
  }

  setBase(direction, strength) {
    if (direction != null) this.baseDir = direction;
    if (strength != null) this.baseMag = strength;
  }

  snapshot() {
    return {
      direction: ((this.dir % 360) + 360) % 360,
      strength: this.mag,
      gust: this.gustPower,
      impulses: this.impulses.length,
    };
  }
}

/* ==========================================================================
 *  Section 12 — DOM renderer (compositor-only transform + opacity writes)
 * ======================================================================== */

class DomRenderer {
  constructor() {
    this.kind = 'dom';
    this.stage = null;
    this.nodes = new Map();
    this.freeNodes = [];
    this.hostW = 0;
    this.hostH = 0;
  }

  mount(host, layer) {
    const stage = document.createElement('div');
    stage.className = 'jexnevexa-motion-stage jexnevexa-motion-stage--' + layer.role;
    stage.setAttribute('aria-hidden', 'true');
    if (layer.role === 'background') stage.classList.add('jexnevexa-motion-stage--bg');
    host.appendChild(stage);
    this.stage = stage;
    return stage;
  }

  resize() { /* DOM stage auto-fills its host */ }
  begin() {}
  end() {}

  attach(p, elem, layer) {
    let node = this.nodes.get(p);
    if (!node) {
      node = this.freeNodes.length ? this.freeNodes.pop() : this._createNode(layer);
      this.nodes.set(p, node);
      this.stage.appendChild(node);
    }
    const binding = node.__binding;
    const wantKey = elem.id + '|' + (p.usesCurrentColor ? p.color : 'raw');
    if (binding !== wantKey) {
      if (elem.type === 'image') {
        // Build the image node with DOM APIs — never string-concat src into
        // innerHTML (attribute-injection hardening). src is scheme-checked
        // at element build time (isSafeAssetUrl); re-check here as belt and
        // braces so a hostile src can never land in an attribute verbatim.
        node.textContent = '';
        if (!isSafeAssetUrl(elem.src)) {
          warn('Image element rejected (unsupported URL scheme): ' + String(elem.src));
        } else {
          const doc = node.ownerDocument || (typeof document !== 'undefined' ? document : null);
          if (!doc) {
            warn('Image element skipped: no document available');
          } else {
            const img = doc.createElement('img');
            img.setAttribute('src', elem.src);
            img.setAttribute('alt', '');
            img.setAttribute('draggable', 'false');
            node.appendChild(img);
          }
        }
      } else {
        // elem.markup is already-sanitized SVG (strict allowlist sanitizer).
        node.innerHTML = elem.markup;
      }
      node.__binding = wantKey;
    }
    node.style.width = p.w + 'px';
    node.style.height = p.h + 'px';
    if (p.usesCurrentColor) {
      node.style.color = p.color;
      node.style.filter = '';
    } else {
      node.style.filter = p.hueFilter || '';
    }
    p.node = node;
  }

  update(p) {
    const node = p.node;
    if (!node) return;
    const x = p.x - p.w / 2;
    const y = p.y - p.h / 2;
    node.style.transform =
      'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)' +
      ' perspective(700px)' +
      ' rotateX(' + p.rotX.toFixed(3) + 'rad)' +
      ' rotateY(' + p.rotY.toFixed(3) + 'rad)' +
      ' rotateZ(' + p.rotZ.toFixed(3) + 'rad)';
    if (Math.abs(p.opacity - (p._lastO == null ? p.opacity + 1 : p._lastO)) > 0.015) {
      node.style.opacity = p.opacity.toFixed(3);
      p._lastO = p.opacity;
    }
  }

  release(p) {
    const node = this.nodes.get(p);
    if (!node) return;
    node.style.cssText = 'opacity:0;transform:translate3d(-9999px,-9999px,0)';
    node.innerHTML = '';
    node.__binding = null;
    node.remove();
    this.nodes.delete(p);
    this.freeNodes.push(node);
    p.node = null;
  }

  count() { return this.nodes.size; }

  destroy() {
    for (const node of this.nodes.values()) node.remove();
    for (const node of this.freeNodes) node.remove();
    this.nodes.clear();
    this.freeNodes.length = 0;
    if (this.stage) this.stage.remove();
    this.stage = null;
  }

  _createNode(layer) {
    const node = document.createElement('div');
    node.className = 'jexnevexa-motion-particle' +
      (layer.role === 'background' ? ' jexnevexa-motion-particle--soft' : '') +
      (layer.glow ? ' jexnevexa-motion-particle--glow' : '');
    node.__binding = null;
    return node;
  }
}

/* ==========================================================================
 *  Section 13 — canvas renderer (sprite-stamped, DPR-capped, fake-3D tumble)
 * ======================================================================== */

class CanvasRenderer {
  constructor(kind, cfg) {
    this.kind = 'canvas';
    this.cfg = cfg || {};
    this.stage = null;
    this.canvas = null;
    this.ctx = null;
    this.dpr = 1;
    this.W = 0;
    this.H = 0;
    this._lastAlpha = -1;
  }

  mount(host, layer) {
    const stage = document.createElement('div');
    stage.className = 'jexnevexa-motion-stage jexnevexa-motion-stage--' + layer.role;
    stage.setAttribute('aria-hidden', 'true');
    const canvas = document.createElement('canvas');
    canvas.className = 'jexnevexa-motion-canvas';
    stage.appendChild(canvas);
    host.appendChild(stage);
    this.stage = stage;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    if (layer.blend) {
      this._blend = layer.blend;
      this.ctx.globalCompositeOperation = layer.blend;
    }
    return stage;
  }

  resize(W, H) {
    this.W = W; this.H = H;
    const max = this.cfg.dprMax || 2;
    this.dpr = Math.min(window.devicePixelRatio || 1, max);
    this.canvas.width = Math.max(1, Math.round(W * this.dpr));
    this.canvas.height = Math.max(1, Math.round(H * this.dpr));
    this.canvas.style.width = W + 'px';
    this.canvas.style.height = H + 'px';
    if (this._blend) this.ctx.globalCompositeOperation = this._blend;
  }

  set blend(mode) {
    this._blend = mode;
    if (this.ctx) this.ctx.globalCompositeOperation = mode;
  }

  begin() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this._lastAlpha = -1;
    if (this._blend) ctx.globalCompositeOperation = this._blend;
  }

  end() { this.ctx.globalAlpha = 1; }

  attach(p, elem, layer, assets) {
    if (!elem) { p.sprite = null; return; }
    p.sprite = assets.sprite(
      elem,
      p.usesCurrentColor ? p.color : null,
      layer.blur,
      p.usesCurrentColor ? '' : (p.hueFilter || '')
    );
  }

  update(p) {
    const sprite = p.sprite;
    if (!sprite) return;
    const ctx = this.ctx;
    const cx = Math.cos(p.rotX);
    const cy = Math.cos(p.rotY);
    const cosZ = Math.cos(p.rotZ), sinZ = Math.sin(p.rotZ);
    const a = cosZ * cx, b = sinZ * cx, c = -sinZ * cy, d = cosZ * cy;
    const dpr = this.dpr;
    ctx.setTransform(a * dpr, b * dpr, c * dpr, d * dpr, p.x * dpr, p.y * dpr);
    if (Math.abs(p.opacity - this._lastAlpha) > 0.02) {
      ctx.globalAlpha = p.opacity;
      this._lastAlpha = p.opacity;
    }
    const box = sprite._box || { x: 0, y: 0, w: sprite.width, h: sprite.height };
    ctx.drawImage(sprite, box.x, box.y, box.w, box.h, -p.w / 2, -p.h / 2, p.w, p.h);
  }

  release(p) { p.sprite = null; }
  count() { return 0; }

  destroy() {
    if (this.stage) this.stage.remove();
    this.stage = null;
    this.canvas = null;
    this.ctx = null;
  }
}

/* ==========================================================================
 *  Section 14 — asset library (normalize, prepare, rasterize, cache sprites)
 * ======================================================================== */

const MASTER = 96;
const CACHE_LIMIT = 96;

function isRasterSrc(src) {
  return /^data:image\/(?:png|jpe?g|webp|gif|avif|bmp)/i.test(String(src))
    || /\.(png|jpe?g|webp|gif|avif|bmp)(\?|#|$)/i.test(String(src));
}

function isSafeAssetUrl(src) {
  const s = String(src);
  if (!s) return false;
  if (/[\u0000-\u001F]/.test(s)) return false;                // C0 smuggling (incl. \t\n\r)
  if (s.startsWith(' ') || s.endsWith(' ')) return false;    // trimmed-end smuggling
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(s);          // explicit scheme
  if (m) {
    const scheme = m[1].toLowerCase();
    if (scheme === 'http' || scheme === 'https' || scheme === 'blob') return true;
    if (scheme === 'data') {
      return /^data:image\/(?:png|jpe?g|webp|gif|avif|bmp|x-icon)[;,]/i.test(s);
    }
    return false;                                            // javascript:, file:, vbscript:, about:, ...
  }
  return true;                                               // relative or protocol-relative
}

class Assets {
  constructor(cfg) {
    this.defs = [];
    this.map = new Map();
    this.spriteCache = new Map();
    this.pending = new Map();
    this.cfg = cfg || {};
  }

  async prepare(defs) {
    // definition used to empty the library first and only then throw, so the
    // rejected prepare left a silently blank scene behind. Now a
    // normalization failure leaves the previous set untouched; failures
    // after the clear are rolled back by the callers via snapshot()/restore().
    const list = (defs && defs.length ? defs : []).map(normalizeElement);
    this.defs.length = 0;
    this.map.clear();
    // Generation token: a prepare that is overtaken (by another prepare or a
    // restore) stops writing — stragglers from a failed Promise.all can
    // never push into the winning state.
    const gen = (this._gen = (this._gen || 0) + 1);
    await Promise.all(list.map(async (rec) => {
      await this._prepareOne(rec);
      if (gen !== this._gen) return;
      // An element that prepared to neither SVG markup nor a loaded image
      // is invisible: drop it with a warning instead of letting the DOM
      // renderer write the literal string "undefined" into the particle
      if (!rec.markup && !rec.type) {
        warn('Element dropped — no usable SVG or image content: ' + String(rec.id));
        return;
      }
      this.defs.push(rec);
      this.map.set(rec.id, rec);
    }));
    if (gen === this._gen) this._recomputeWeights();
  }

  snapshot() {
    return this.defs.slice();
  }

  restore(snapshotDefs) {
    this._gen = (this._gen || 0) + 1;   // neutralize in-flight prepares
    this.defs = Array.isArray(snapshotDefs) ? snapshotDefs.slice() : [];
    this.map.clear();
    for (const rec of this.defs) this.map.set(rec.id, rec);
    this._recomputeWeights();
  }

  async _prepareOne(rec) {
    if (rec.src) {
      if (!isSafeAssetUrl(rec.src)) {
        warn('Element src rejected (unsupported URL scheme): ' + String(rec.src));
        rec.src = '';
      } else if (isRasterSrc(rec.src) || rec.image) {
        await this._loadImage(rec);
      } else {
        rec.svg = await this._fetchSvg(rec.src).catch((e) => {
          // Network-down / bad URL must never surface as an unhandled
          // rejection on the internal chain — degrade to no svg.
          warn('Failed to load SVG asset: ' + String(e && e.message || e));
          return '';
        });
        if (!rec.svg) rec.src = '';
      }
    }
    if (rec.svg) {
      const safe = sanitizeSvg(rec.svg);
      const prep = prepareSvg(safe);
      rec.markup = prep.markup;
      rec.aspect = prep.aspect;
      rec.usesCurrentColor = prep.usesCurrentColor;
      rec.type = 'svg';
    }
    rec.baseSize = typeof rec.baseSize === 'number' ? rec.baseSize : (this.cfg.baseSize || 24);
    return rec;
  }

  _recomputeWeights() {
    let total = 0;
    for (const d of this.defs) {
      if (!(d.weight > 0)) d.weight = 1;
      total += d.weight;
    }
    let acc = 0;
    this.cdf = this.defs.map((d) => { acc += d.weight / total; return acc; });
  }

  pick(rng) {
    const r = rng();
    let i = 0;
    while (i < this.cdf.length - 1 && r > this.cdf[i]) i++;
    // Hostile/partial presets can yield an empty defs list — never return
    // undefined into spawnParticle (it derefs elem.id unconditionally).
    return this.defs[i] || this.defs[this.defs.length - 1] || null;
  }

  byId(id) { return this.map.get(id); }

  sprite(elem, color, blur, filter) {
    if (!elem) return null;
    const key = elem.id + '|' + (color || '-') + '|' + (blur || 0) + '|' + (filter || '');
    const hit = this.spriteCache.get(key);
    if (hit) {
      this.spriteCache.delete(key);
      this.spriteCache.set(key, hit);
      return hit;
    }
    if (this.pending.has(key)) return null;
    this.pending.set(key, true);
    this._rasterize(elem, color, blur, filter)
      .then((cv) => {
        this.pending.delete(key);
        if (cv) {
          if (this.spriteCache.size >= CACHE_LIMIT) {
            const first = this.spriteCache.keys().next().value;
            this.spriteCache.delete(first);
          }
          this.spriteCache.set(key, cv);
        }
      })
      .catch(() => { this.pending.delete(key); });
    return null;
  }

  async _rasterize(elem, color, blur, filter) {
    let img;
    if (elem.type === 'image' && elem.image) {
      img = elem.image;
    } else {
      const markup = elem.usesCurrentColor && color
        ? bakeSvgColor(elem.markup, color)
        : elem.markup;
      const aspect = elem.aspect || 1;
      const rasterMarkup = markup.replace(/<svg([^>]*)>/i, (m, attrs) =>
        '<svg' + attrs + ' width="320" height="' + Math.round(320 / aspect) + '">');
      const uri = svgToDataUri(rasterMarkup);
      img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error('sprite raster failed'));
        im.src = uri;
      });
    }
    const aspect = elem.aspect || 1;
    const pad = Math.ceil((blur || 0) * 2 + 2);
    const cw = MASTER + pad * 2;
    const ch = Math.round((MASTER + pad * 2) / aspect);
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    cv._box = { x: pad, y: pad, w: MASTER, h: MASTER / aspect };
    const ctx = cv.getContext('2d');
    const cssFilter = [blur ? 'blur(' + blur + 'px)' : '', filter || ''].filter(Boolean).join(' ');
    if (cssFilter) {
      try { ctx.filter = cssFilter; } catch (e) { /* unsupported: degrade */ }
    }
    ctx.drawImage(img, pad, pad, MASTER, MASTER / aspect);
    try { ctx.filter = 'none'; } catch (e) { /* noop */ }
    return cv;
  }

  async addOne(def) {
    const rec = normalizeElement(def);
    await this._prepareOne(rec);
    if (!rec.markup && !rec.type) {
      warn('Element dropped — no usable SVG or image content: ' + String(rec.id));
      return null;
    }
    this.defs.push(rec);
    this.map.set(rec.id, rec);
    this._recomputeWeights();
    return rec.id;
  }

  removeOne(id) {
    const i = this.defs.findIndex((d) => d.id === id);
    if (i !== -1) {
      this.defs.splice(i, 1);
      this.map.delete(id);
      this._recomputeWeights();
    }
  }

  async _fetchSvg(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('[jex-motion] Failed to fetch SVG: ' + url);
    return res.text();
  }

  _loadImage(rec) {
    return new Promise((resolve) => {
      const src = rec.image ? rec.image.src : rec.src;
      if (!isSafeAssetUrl(src)) {
        warn('Image src rejected (unsupported URL scheme): ' + String(src));
        return resolve();
      }
      const im = new Image();
      im.onload = () => {
        rec.image = im;
        rec.aspect = im.naturalWidth / im.naturalHeight || 1;
        rec.type = 'image';
        rec.usesCurrentColor = false;
        resolve();
      };
      im.onerror = () => resolve();
      im.src = src;
    });
  }

  buildPalette(bases, size, rng) { return buildPalette(bases, size, rng); }

  destroy() {
    this.spriteCache.clear();
    this.pending.clear();
    this.map.clear();
    this.defs.length = 0;
  }
}

/* ==========================================================================
 *  Section 15 — layer (one depth plane: pool + renderer + profile)
 * ======================================================================== */

const WIND_OUT = { x: 0, y: 0 };

const MAX_COUNT = 8000;           // per-set cap on cfg.count
const MAX_LIVE_PER_LAYER = 8000;  // sustained cap on one layer's target
const MAX_SPAWN_PER_FRAME = 512;  // fill-path allocations per layer per frame

/** Clamp a caller-supplied `count` (warn + clamp, never throw). */
function clampCount(value, origin) {
  const n = Number(value);
  if (Number.isNaN(n)) {
    if (origin) warn('Invalid count (' + origin + '): ' + String(value) + ' — using 0.');
    return 0;
  }
  if (n > MAX_COUNT) {
    warn('count clamped to ' + MAX_COUNT + ' (requested ' + n + ')' + (origin ? ' from ' + origin : '') + '.');
    return MAX_COUNT;
  }
  return Math.round(Math.max(n, 0));
}

class Layer {
  constructor(opts, scene) {
    this.role = opts.role;
    this.scene = scene;
    this.opts = opts;
    this.destroyed = false;
    this.profile = opts.profile;
    this.blur = opts.blur || 0;
    this.glow = !!opts.glow;
    this.blend = opts.blend || null;
    this.depth = opts.depth;
    this.density = opts.density;
    this.scaleRange = opts.scaleRange;
    this.opacityRange = opts.opacityRange;
    this.target = 0;

    this.particles = [];
    this.pool = new Pool(createParticle, null, 8);
    this.margin = 40;
    this.spawnTimer = 0;
    this.filled = false;

    this.rendererKind = this._chooseRenderer(opts.renderer, scene);
    this.renderer = this.rendererKind === 'dom'
      ? new DomRenderer()
      : new CanvasRenderer(null, scene.cfg.performance);

    const host = scene.hostEl;
    this.renderer.mount(host, this);
    const stage = this.renderer.stage;
    stage.style.zIndex = String(opts.zIndex);
    if (scene.isBody) stage.classList.add('jexnevexa-motion-stage--fixed');
    this.renderer.resize(scene.W, scene.H);
  }

  _chooseRenderer(pref, scene) {
    if (pref === 'dom' || pref === 'canvas') return pref;
    const est = scene.cfg.count * this.density;
    return est <= scene.cfg.performance.domLimit ? 'dom' : 'canvas';
  }

  setBounds(W, H) { this.renderer.resize(W, H); }

  recomputeTarget() {
    // Density comes from preset/caller config, so the product is clamped:
    // a hostile density (or any stale huge count) can never push a layer's
    const t = Math.round(this.scene.cfg.count * this.density * this.scene.activeScale);
    this.target = Number.isFinite(t) ? clamp(t, 0, MAX_LIVE_PER_LAYER) : 0;
  }

  spawnOne(mode = 'area') {
    if (!this.scene.assets.defs.length) return null;
    const scene = this.scene;
    const p = this.pool.acquire();
    const elem = scene.assets.pick(scene.rng);
    const palette = scene.palette;
    const color = palette[Math.floor(scene.rng() * palette.length)];
    spawnParticle(p, {
      W: scene.W, H: scene.H,
      depth: this.depth,
      scaleRange: this.scaleRange,
      opacityRange: this.opacityRange,
      margin: this.margin,
    }, this.profile, elem, color, scene.rng, {
      flow: scene.cfg.flow,
      speedMul: scene.cfg.speed.global,
      spawn: mode,
      colorHue: scene.cfg.color.hue,
    });
    p._elem = elem;
    this._applyVisual(p);
    p._lastO = -1;
    this.renderer.attach(p, elem, this, scene.assets);
    this.particles.push(p);
    return p;
  }

  _applyVisual(p) {
    if (!p.usesCurrentColor) {
      const adj = this.scene.colorAdj;
      p.hueFilter = (adj.hue || adj.sat !== 1 || adj.bright !== 1)
        ? 'hue-rotate(' + adj.hue + 'deg) saturate(' + adj.sat + ') brightness(' + adj.bright + ')'
        : '';
    } else {
      p.hueFilter = '';
    }
  }

  spawnBurstAt(x, y, opts) {
    const scene = this.scene;
    if (this.destroyed) { warn('spawnBurstAt ignored: layer is destroyed'); return; }
    if (!isFinite(x) || !isFinite(y)) { warn('spawnBurstAt ignored: non-finite coordinates'); return; }
    // Resource-exhaustion caps: per-burst count and total live particles are
    // bounded so a hostile `count` (e.g. 1e9) can never exhaust memory.
    const MAX_BURST = 2000, MAX_LIVE = 8000;
    let n = opts && opts.count != null ? opts.count : 14;
    if (typeof n !== 'number' || !isFinite(n) || n <= 0) {
      warn('spawnBurstAt ignored: non-finite or negative count');
      return;
    }
    n = Math.min(Math.floor(n), MAX_BURST);
    const room = MAX_LIVE - this.particles.length;
    if (room < n) {
      if (room <= 0) { warn('spawnBurstAt clamped: live-particle cap reached'); return; }
      warn('spawnBurstAt clamped to live-particle cap (max ' + MAX_LIVE + ')');
      n = room;
    }
    for (let i = 0; i < n; i++) {
      const p = this.pool.acquire();
      const elem = scene.assets.pick(scene.rng);
      if (!elem) break;                    // empty defs (hostile preset) — nothing to draw
      const palette = scene.palette;
      const color = palette[Math.floor(scene.rng() * palette.length)];
      spawnBurst(p, x, y, this.profile, elem, color, scene.rng, opts || {});
      p._elem = elem;
      this._applyVisual(p);
      p._lastO = -1;
      this.renderer.attach(p, elem, this, scene.assets);
      this.particles.push(p);
    }
  }

  frame(dt, t, sceneCtx) {
    const r = this.renderer;
    const list = this.particles;
    const W = this.scene.W, H = this.scene.H, margin = this.margin;
    const wind = sceneCtx.wind;
    r.begin();
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      wind.sample(p.x, p.y, WIND_OUT);
      integrate(p, dt, t, WIND_OUT, sceneCtx);
      if (p.active && isOutside(p, W, H, p.ttl < 0 ? margin : 0)) {
        if (p.ttl < 0) this._respawn(p);
        else p.active = false;
      }
      if (!p.active) { this._kill(i); continue; }
      r.update(p);
    }
    this._maintain(dt, t);
    r.end();
  }

  _kill(i) {
    const p = this.particles[i];
    this.renderer.release(p);
    this.particles[i] = this.particles[this.particles.length - 1];
    this.particles.pop();
    this.pool.release(p);
  }

  _respawn(p) {
    const scene = this.scene;
    const elem = scene.assets.pick(scene.rng);
    if (!elem) { p.active = false; return; }  // empty defs — retire instead of crash
    const palette = scene.palette;
    const color = palette[Math.floor(scene.rng() * palette.length)];
    spawnParticle(p, {
      W: scene.W, H: scene.H,
      depth: this.depth,
      scaleRange: this.scaleRange,
      opacityRange: this.opacityRange,
      margin: this.margin,
    }, this.profile, elem, color, scene.rng, {
      flow: scene.cfg.flow,
      speedMul: scene.cfg.speed.global,
      spawn: 'top',
      colorHue: scene.cfg.color.hue,
    });
    p._elem = elem;
    this._applyVisual(p);
    p._lastO = -1;
    this.renderer.attach(p, elem, this, scene.assets);
  }

  _maintain(dt, t) {
    if (!this.filled) {
      if (t >= 1.4 || this.particles.length >= this.target) this.filled = true;
    }
    if (this.particles.length < this.target) {
      // a single frame allocate an unbounded number of particles.
      const budget = this.filled
        ? 2
        : Math.min(Math.ceil(this.target * dt / 1.4) + 1, MAX_SPAWN_PER_FRAME);
      const mode = this.filled
        ? (this.profile && this.profile.ttl ? 'area' : 'top')
        : 'area';
      for (let i = 0; i < budget && this.particles.length < this.target; i++) {
        this.spawnOne(mode);
      }
    } else if (this.particles.length > this.target) {
      const excess = this.particles.length - this.target;
      for (let i = 0; i < Math.min(excess, 2); i++) {
        this._kill(this.particles.length - 1);
      }
    }
  }

  refreshColors() {
    const scene = this.scene;
    const palette = scene.palette;
    for (const p of this.particles) {
      p.color = palette[Math.floor(scene.rng() * palette.length)];
      this._applyVisual(p);
      p._lastO = -1;
      this.renderer.attach(p, p._elem, this, scene.assets);
    }
  }

  refreshElements() {
    const scene = this.scene;
    for (const p of this.particles) {
      const elem = scene.assets.pick(scene.rng);
      if (!elem) continue;                 // empty defs (hostile preset) — skip
      p._elem = elem;
      p.elemId = elem.id;
      p.usesCurrentColor = !!elem.usesCurrentColor;
      const s = p.w / (p._elem.baseSize || 24);
      p.w = elem.baseSize * Math.max(0.2, s);
      p.h = p.w / (elem.aspect || 1);
      this._applyVisual(p);
      this.renderer.attach(p, elem, this, scene.assets);
    }
  }

  clearParticles() {
    for (let i = this.particles.length - 1; i >= 0; i--) this._kill(i);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.clearParticles();
    this.pool.destroy();
    this.renderer.destroy();
    this.particles.length = 0;
  }

  get info() {
    return {
      role: this.role,
      renderer: this.rendererKind,
      particles: this.particles.length,
      target: this.target,
      blur: this.blur,
    };
  }
}

/* ==========================================================================
 *  Section 16 — engine (the single shared rAF loop for all scenes)
 * ======================================================================== */

let sharedEngine = null;

class Engine {
  constructor(bus) {
    this.bus = bus;
    this.scenes = new Set();
    this.rafId = 0;
    this.running = false;
    this.last = 0;
    this.t = 0;
    this.fps = 0;
    this._fpsAcc = 0;
    this._fpsFrames = 0;
    this._hidden = false;
    this._tick = this._tick.bind(this);
    this._onVisibility = () => {
      this._hidden = document.hidden;
      if (!document.hidden) this.last = performance.now();
    };
  }

  add(scene) {
    this.scenes.add(scene);
    if (this.scenes.size === 1) this.start();
    // once when a page crosses the cap instead of silently skipping scenes.
    else if (this.scenes.size === 65) {
      warn('More than 64 live scenes: scenes beyond the cap animate intermittently. Destroy unused scenes.');
    }
  }
  remove(scene) { this.scenes.delete(scene); if (!this.scenes.size) this.stop(); }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    document.addEventListener('visibilitychange', this._onVisibility);
    this.rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    document.removeEventListener('visibilitychange', this._onVisibility);
  }

  _tick(now) {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this._tick);
    if (this._hidden) { this.last = now; return; }

    const dtRaw = (now - this.last) / 1000;
    this.last = now;
    const dt = clamp(dtRaw, 0, 0.05);
    this.t += dt;

    this._fpsAcc += dtRaw; this._fpsFrames++;
    if (this._fpsAcc >= 0.5) {
      this.fps = this._fpsFrames / this._fpsAcc;
      this._fpsAcc = 0; this._fpsFrames = 0;
    }

    let i = 0;
    for (const scene of this.scenes) {
      if (scene.paused || scene.destroyed) continue;
      scene.frame(dt, this.t);
      if (++i > 64) break;
    }
  }

  get hidden() { return this._hidden; }
}

/* ==========================================================================
 *  Section 17 — presets (sakura / summer / autumn / winter)
 * ======================================================================== */

const sakura = {
  name: 'sakura',
  title: 'Sakura — Spring',
  description: 'Cherry-blossom petals drifting through a mild spring breeze.',
  elements: [{ ...BUILTIN.petal }, { ...BUILTIN.petalSmall }],
  palette: ['#ffc0d0', '#ffa1bd', '#ff86ab', '#f9708f', '#ffd6e0'],
  count: 120,
  profile: {
    fall: [26, 54], sway: [14, 36], swayFreq: [0.16, 0.45],
    tumble: [1.1, 2.4], spin: [0.4, 1.5], drag: 2.1,
    ttl: null, fadeOut: 0.9, pulseAmp: 0,
  },
  layers: {
    background: { density: 0.42, blur: 1.6, depth: 0.45 },
    foreground: { density: 0.58, blur: 0, depth: 1 },
  },
  wind: { direction: 165, strength: 22, gust: 0.55, wander: 0.65 },
};

const summer = {
  name: 'summer',
  title: 'Fireflies — Summer',
  description: 'Pulsing fireflies drifting up through a warm summer night.',
  elements: [{ ...BUILTIN.firefly }, { ...BUILTIN.spark }],
  palette: ['#ffe97a', '#fff3b0', '#d7f79b', '#ffd23f'],
  count: 90,
  profile: {
    fall: [-14, -34], sway: [46, 110], swayFreq: [0.05, 0.13],
    tumble: [0.15, 0.45], spin: [0.15, 0.5], drag: 1.1,
    ttl: [7, 13], fadeOut: 2.2, pulseAmp: 0.65, pulseFreq: [0.35, 0.9],
  },
  layers: {
    background: { density: 0.4, blur: 2.2, depth: 0.4 },
    foreground: { density: 0.6, blur: 0, depth: 1, glow: true, blend: 'lighter' },
  },
  wind: { direction: 25, strength: 9, gust: 0.25, wander: 0.8 },
};

const autumn = {
  name: 'autumn',
  title: 'Maple — Autumn',
  description: 'Maple leaves tumbling through gusty, restless autumn wind.',
  elements: [{ ...BUILTIN.maple }, { ...BUILTIN.leaf }],
  palette: ['#ff9d4d', '#f2b13c', '#e05a33', '#c9411f', '#ffd07a'],
  count: 90,
  profile: {
    fall: [34, 68], sway: [22, 48], swayFreq: [0.2, 0.5],
    tumble: [1.9, 3.4], spin: [0.8, 2.3], drag: 1.7,
    ttl: null, fadeOut: 0.9, pulseAmp: 0,
  },
  layers: {
    background: { density: 0.4, blur: 1.8, depth: 0.45 },
    foreground: { density: 0.6, blur: 0, depth: 1 },
  },
  wind: { direction: 120, strength: 38, gust: 0.9, wander: 0.75 },
};

const winter = {
  name: 'winter',
  title: 'Snowfall — Winter',
  description: 'Snowflakes sinking slowly through cold, quiet air.',
  elements: [{ ...BUILTIN.snowflake }, { ...BUILTIN.snowDot }],
  palette: ['#ffffff', '#eef6ff', '#dbeaf7', '#f4faff'],
  count: 150,
  profile: {
    fall: [16, 34], sway: [10, 26], swayFreq: [0.08, 0.22],
    tumble: [0.15, 0.55], spin: [0.2, 0.7], drag: 2.6,
    ttl: null, fadeOut: 0.9, pulseAmp: 0,
  },
  layers: {
    background: { density: 0.5, blur: 2, depth: 0.4 },
    foreground: { density: 0.5, blur: 0, depth: 1 },
  },
  wind: { direction: 150, strength: 16, gust: 0.45, wander: 0.7 },
};

const PRESETS = { sakura, spring: sakura, summer, autumn, fall: autumn, winter };

function registerPreset(name, def) {
  PRESETS[name] = { ...def, name };
  return PRESETS[name];
}

/* ==========================================================================
 *  Section 18 — scene orchestrator (the public Scene class)
 * ======================================================================== */

const DEFAULTS = {
  preset: 'sakura',
  seed: null,
  count: 110,
  baseSize: 24,
  renderer: 'auto',
  elements: null,
  speed: { global: 1 },
  wind: { direction: 165, strength: 24, gust: 0.6, wander: 0.65, wanderAmp: 32 },
  flow: { sway: 1, tumble: 1 },
  color: { mode: 'auto', palette: null, hue: 0, saturation: 1, brightness: 1 },
  layers: {
    background: {
      enabled: true, density: 0.4, blur: 1.5, depth: 0.45,
      scaleRange: [0.45, 0.7], opacityRange: [0.4, 0.7],
    },
    foreground: {
      enabled: true, density: 0.6, blur: 0, depth: 1,
      scaleRange: [0.95, 1.45], opacityRange: [0.78, 1],
    },
  },
  interaction: { pointer: true, burst: true, radius: 110, force: 1 },
  performance: {
    targetFPS: 60, minFPS: 30, adaptive: true, dprMax: 2,
    pauseHidden: true, reducedMotion: 'freeze', domLimit: 160,
  },
  z: { background: -1, foreground: 1 },
  activeMonths: null,
  autoStart: true,
};

const CONTAINER_REFS = new WeakMap();

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function copyConfigValue(v) {
  // unguarded recursion threw `RangeError: Maximum call stack size exceeded`
  // on self-referential preset/options objects — input 2.0.3 accepted (the
  // cycle landed in an ignored cfg key by reference). Every array/plain
  // object is registered BEFORE its members are copied, so a back-reference
  // resolves to the corresponding member of the COPY instead of recursing.
  const copies = new Map();
  const copy = (val) => {
    if (Array.isArray(val)) {
      if (copies.has(val)) return copies.get(val);
      const arr = [];
      copies.set(val, arr);
      // `map` stays the iteration surface (Array.prototype or an own one),
      // so a hostile own-`map` that throws is still a synchronous,
      // caller-visible error — exactly the 2.0.4 designed shape.
      let i = 0;
      val.map((item) => { arr[i++] = copy(item); return undefined; });
      return arr;
    }
    if (val === null || typeof val !== 'object') return val;
    const proto = Object.getPrototypeOf(val);
    if (proto !== Object.prototype && proto !== null) return val;
    if (copies.has(val)) return copies.get(val);
    const out = {};
    copies.set(val, out);
    for (const key of Object.keys(val)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      out[key] = copy(val[key]);
    }
    return out;
  };
  return copy(v);
}

/** Re-write recorded (deep-copied) config values into a cfg object IN
 * PLACE, never replacing the object itself, so a rollback keeps cfg
 * identity while still undoing nested mutations made after the snapshot
 * (keys added since are removed). */
function restoreConfigValues(target, values) {
  // last-good cfg can itself contain a plain-object cycle — a cyclic
  // preset/options object is accepted and anchored by _markGood, and the
  // recorded cfgValues then carries the same cycle (the copy is
  // cycle-preserving). This unguarded mutual recursion overflowed the
  // stack on the back-reference (`RangeError: Maximum call stack size
  // exceeded`), aborting the preset-switch rollback mid-way so
  // presetName/wind/palette/elements were never restored and the FAILED
  // preset stayed live. `seen` maps every recorded object to the live
  // counterpart being (re)written, so a back-reference links that
  // counterpart instead of recursing — the cycle is restored exactly the
  // way the copy was made. Sharing is mirrored too: two slots that
  // pointed at one object at last-good point at the same (re)written
  // object again, never at two divergent duplicates.
  const seen = new Map();
  const walk = (t, v) => {
    seen.set(v, t);
    for (const key of Object.keys(t)) {
      if (!(key in v)) delete t[key];
    }
    for (const key of Object.keys(v)) {
      const val = v[key];
      if (Array.isArray(val)) {
        t[key] = val.slice();
      } else if (isPlainObject(val)) {
        if (seen.has(val)) {
          // Cycle back-edge (or shared sub-object): re-link the live
          // counterpart instead of recursing into it again.
          t[key] = seen.get(val);
        } else if (isPlainObject(t[key])) {
          walk(t[key], val);
        } else {
          // No live counterpart to rewrite (the failed switch left a
          // non-object here): plant the recorded value, matching the
          // pre-2.0.6 assign semantics. The planted object is its own
          // counterpart, so a second reference to it re-links here.
          t[key] = val;
          seen.set(val, val);
        }
      } else {
        t[key] = val;
      }
    }
  };
  walk(target, values);
}

function deepMerge(base, patch) {
  // alias the caller's array, so a post-set() mutation silently reconfigured
  // the live scene (and fed the broken-element paths).
  if (Array.isArray(patch)) return copyConfigValue(patch);
  if (!isPlainObject(base) || !isPlainObject(patch)) return patch;
  const out = { ...base };
  for (const key of Object.keys(patch)) {
    // Never merge prototype-shape keys: `out.__proto__ = …` goes through the
    // inherited setter and would reassign the merged object's prototype to
    // string into exactly such an own key.
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    out[key] = deepMerge(base[key], patch[key]);
  }
  return out;
}

function resolveContainer(target) {
  if (typeof document === 'undefined' || !document.body) {
    // create()/init() run in a non-DOM (SSR) environment.
    throw new TypeError('[jex-motion] create()/init() require a DOM environment (no `document` global). Call them in the browser only.');
  }
  if (!target || target === document.body) return { el: document.body, isBody: true };
  if (typeof target === 'string') {
    const found = document.querySelector(target);
    if (!found) throw new Error('[jex-motion] Container not found: ' + target);
    return { el: found, isBody: false };
  }
  // Duck-type an element node (nodeType 1) so the engine works in any
  // environment that provides a DOM-like host, not only where the global
  // `Element` constructor exists (e.g. Node test runners, jsdom-lite).
  if (target && (target.nodeType === 1 || typeof target.appendChild === 'function')) {
    return { el: target, isBody: false };
  }
  throw new Error('[jex-motion] Invalid container: ' + typeof target);
}

class Scene {
  constructor(target, options) {
    const userOpts = options || {};
    const presetName = userOpts.preset != null ? userOpts.preset : DEFAULTS.preset;
    let presetDef = typeof presetName === 'object' ? presetName : (PRESETS[presetName] || PRESETS.sakura);

    // degrade to the sakura defaults with a warning — deepMerge would have
    // discarded ALL defaults and crashed WindField on `cfg.direction`.
    if (presetDef != null && !isPlainObject(presetDef)) {
      warn('Unsupported preset definition (expected a preset name or plain object) — falling back to "sakura".');
      presetDef = PRESETS.sakura;
    }
    // (arrays and nested objects) so later caller-side mutation can never
    // flow into the scene. Opaque values (a `container` Element) are kept
    // by reference by copyConfigValue.
    this._presetDef = copyConfigValue(presetDef);
    this._userOpts = copyConfigValue(userOpts);

    this.presetName = typeof presetName === 'string' ? presetName : (presetName && presetName.name) || 'custom';
    this.cfg = deepMerge(DEFAULTS, presetDef || {});
    this.cfg = deepMerge(this.cfg, userOpts);
    // create(el, {count: 1e7}) must warn + clamp, never exhaust the heap.
    this.cfg.count = clampCount(this.cfg.count);

    const { el, isBody } = resolveContainer(userOpts.container || target || null);
    this.container = el;
    this.isBody = isBody;
    this.hostEl = el;

    this.bus = new Bus();
    this.destroyed = false;
    this._userPaused = false;
    this._motionFrozen = false;
    this._offscreen = false;
    this._stopped = false;
    this.activeScale = 1;
    this._adaptTimer = 0;
    this._recoverTimer = 0;
    this._lastWindEmit = { dir: -1, mag: -1, t: 0 };

    this.W = 0; this.H = 0;
    this._measure();

    this.rng = createRng(this.cfg.seed != null ? this.cfg.seed : undefined);

    this.wind = new WindField(this.cfg.wind, this.rng, Math.floor(this.rng() * 1e9));
    this.wind.onGust = (g) => {
      this.bus.emit('gust', { power: g.power, duration: g.dur, jog: g.jog });
    };

    this.colorAdj = {
      hue: this.cfg.color.hue || 0,
      sat: this.cfg.color.saturation != null ? this.cfg.color.saturation : 1,
      bright: this.cfg.color.brightness != null ? this.cfg.color.brightness : 1,
    };
    this.palette = [];

    const elemDefs = this.cfg.elements && this.cfg.elements.length
      ? this.cfg.elements
      : (this._presetDef && this._presetDef.elements) || [];
    this.assets = new Assets({ baseSize: this.cfg.baseSize });
    this.ready = this._boot(elemDefs, this._presetDef);

    if (!sharedEngine) sharedEngine = new Engine(null);
    this.engine = sharedEngine;
    if (this.cfg.activeMonths && Array.isArray(this.cfg.activeMonths)) {
      const month = new Date().getMonth() + 1;
      if (!this.cfg.activeMonths.includes(month)) {
        this._inactive = true;
        console.info('[jex-motion] Outside activeMonths ' + JSON.stringify(this.cfg.activeMonths) + ' — not auto-starting. Call start() to force.');
      }
    }
  }

  async _boot(elemDefs, presetDef) {
    await this.assets.prepare(elemDefs);
    if (this.destroyed) return;
    this._buildPalette(presetDef);
    this._buildLayers(presetDef);
    // preset/element switch later rolls back to the last state that fully
    // rendered, never to a half-switched intermediate.
    this._markGood();
    this._bindResize();
    this._bindPointer();
    this._bindVisibility();
    this._bindReducedMotion();
    if (this.cfg.autoStart && !this._inactive && !this._stopped) this.start();
    this._started = true;
    return this;
  }

  _whenReady(fn) {
    // rebuild here would mount fresh layers/stages into the host with no
    // cleanup path left (destroy() is idempotent and will not remove them).
    if (this.destroyed) { warn('set() ignored: scene is destroyed'); return; }
    if (this.layers) { fn(); return; }
    this.ready.then(() => { if (!this.destroyed && this.layers) fn(); }).catch(() => {});
  }

  _buildPalette(presetDef) {
    const c = this.cfg.color;
    let bases = c.palette && c.palette.length ? c.palette : (presetDef && presetDef.palette) || ['#ffd9e3'];
    if (c.mode === 'mono' && bases.length) bases = [bases[0]];
    const adj = this.colorAdj;
    const needsAdj = adj.hue || adj.sat !== 1 || adj.bright !== 1;
    if (needsAdj) {
      bases = bases
        .map((b) => adjustColor(b, { dh: adj.hue, ds: adj.sat, dl: adj.bright }))
        .filter(Boolean);
      if (!bases.length) bases = ['#ffffff'];
    }
    this.palette = this.assets.buildPalette(bases, 8, this.rng);
  }

  _buildLayers(presetDef) {
    const pl = (presetDef && presetDef.layers) || {};
    // sub-layer, ...) falls back to the default layer set with a warning —
    // previously this crashed on `cl.background.enabled`.
    if (!isPlainObject(this.cfg.layers) ||
        !isPlainObject(this.cfg.layers.background) ||
        !isPlainObject(this.cfg.layers.foreground)) {
      warn('Unsupported layers config — falling back to default layers.');
      this.cfg.layers = deepMerge({}, DEFAULTS.layers);
    }
    const cl = this.cfg.layers;
    this.layers = [];
    const bg = cl.background, fg = cl.foreground;
    if (bg.enabled) {
      this.layers.push(new Layer({
        role: 'background',
        density: bg.density, blur: (pl.background && pl.background.blur) != null ? pl.background.blur : bg.blur,
        depth: bg.depth, scaleRange: bg.scaleRange, opacityRange: bg.opacityRange,
        glow: false, blend: (pl.background && pl.background.blend) || null,
        renderer: this.cfg.renderer === 'auto' ? 'auto' : this.cfg.renderer,
        profile: this.cfg.profile, zIndex: this.cfg.z.background,
      }, this));
    }
    if (fg.enabled) {
      this.layers.push(new Layer({
        role: 'foreground',
        density: fg.density, blur: (pl.foreground && pl.foreground.blur) != null ? pl.foreground.blur : fg.blur,
        depth: fg.depth, scaleRange: fg.scaleRange, opacityRange: fg.opacityRange,
        glow: !!(pl.foreground && pl.foreground.glow), blend: (pl.foreground && pl.foreground.blend) || null,
        renderer: this.cfg.renderer === 'auto' ? 'auto' : this.cfg.renderer,
        profile: this.cfg.profile, zIndex: this.cfg.z.foreground,
      }, this));
    }
    for (const L of this.layers) L.recomputeTarget();
  }

  frame(dt, t) {
    if (this.paused || this._stopped || this.destroyed) return;
    const cfg = this.cfg;
    this.wind.update(dt, cfg.speed.global);
    const ctx = this._ctx || (this._ctx = { wind: this.wind, gustPower: 0, speedGlobal: 1, flow: cfg.flow });
    ctx.gustPower = this.wind.gustPower;
    ctx.speedGlobal = cfg.speed.global;
    ctx.flow = cfg.flow;
    for (const L of this.layers) L.frame(dt, t, ctx);
    this._adaptive(dt);
    this._windEvents(t);
  }

  _adaptive(dt) {
    const perf = this.cfg.performance;
    if (!perf.adaptive) return;
    this._adaptTimer += dt;
    if (this._adaptTimer < 1) return;
    this._adaptTimer = 0;
    const fps = this.engine.fps;
    if (fps > 0 && fps < perf.minFPS && this.activeScale > 0.25) {
      this.activeScale = Math.max(0.25, this.activeScale - 0.12);
      for (const L of this.layers) L.recomputeTarget();
      this.bus.emit('adapt', { scale: this.activeScale, fps });
    } else if (fps >= perf.targetFPS - 6 && this.activeScale < 1) {
      this._recoverTimer++;
      if (this._recoverTimer >= 4) {
        this._recoverTimer = 0;
        this.activeScale = Math.min(1, this.activeScale + 0.06);
        for (const L of this.layers) L.recomputeTarget();
        this.bus.emit('adapt', { scale: this.activeScale, fps });
      }
    }
    this.bus.emit('fps', { fps, particles: this.stats.particles });
  }

  _windEvents(t) {
    const w = this.wind;
    if (t - this._lastWindEmit.t < 0.25) return;
    const dir = w.dir, mag = w.mag;
    if (Math.abs(dir - this._lastWindEmit.dir) > 2.5 || Math.abs(mag - this._lastWindEmit.mag) > 2) {
      this._lastWindEmit = { dir, mag, t };
      this.bus.emit('wind', w.snapshot());
    }
  }

  start() {
    if (this.destroyed) return this;
    if (!this.layers) { this._whenReady(() => this._startBody()); return this; }
    this._startBody();
    return this;
  }

  _startBody() {
    this._stopped = false;
    this._userPaused = false;
    for (const L of this.layers) {
      if (L.renderer.stage) L.renderer.stage.style.visibility = '';
      L.recomputeTarget();
    }
    this.engine.add(this);
    this.bus.emit('start');
    return this;
  }

  stop() {
    this._stopped = true;
    if (this.layers) for (const L of this.layers) {
      L.clearParticles();
      if (L.renderer.stage) L.renderer.stage.style.visibility = 'hidden';
    }
    this.bus.emit('stop');
    return this;
  }

  toggle() { return this._stopped ? this.start() : this.stop(); }

  get paused() {
    return this._userPaused || this._motionFrozen || this._offscreen;
  }

  pause() { this._userPaused = true; this.bus.emit('pause'); return this; }
  resume() { this._userPaused = false; this.bus.emit('resume'); return this; }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.bus.emit('destroy');
    if (this._ro) this._ro.disconnect();
    if (this._io) this._io.disconnect();
    if (this._onResize) window.removeEventListener('resize', this._onResize);
    this._unbindPointer();
    if (this._rmMedia) this._rmMedia();
    this.engine.remove(this);
    if (this.layers) for (const L of this.layers) L.destroy();
    this.assets.destroy();
    this.bus.clear();
    // may strip the positioning class the others still need.
    const refs = (CONTAINER_REFS.get(this.container) || 1) - 1;
    if (refs <= 0) {
      CONTAINER_REFS.delete(this.container);
      this.container.classList.remove('jexnevexa-motion-container');
    } else {
      CONTAINER_REFS.set(this.container, refs);
    }
  }

  set(a, b) {
    let patch;
    if (typeof a === 'string') {
      patch = {};
      if (a.indexOf('.') >= 0) {
        const parts = a.split('.');
        let cur = patch;
        for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]] = {};
        cur[parts[parts.length - 1]] = b;
      } else {
        patch[a] = b;
      }
    } else {
      patch = a;
    }
    this._whenReady(() => this._applyPatch(patch));
    return this;
  }

  _applyPatch(patch) {
    // and wind field (the editor's season buttons rely on this).
    if (patch.preset != null) {
      const rest = { ...patch };
      delete rest.preset;
      // failed switch can re-apply it after the rollback instead of silently
      // reverting the caller's other keys.
      // here used to fire its own `_reElements()` in the same tick, and the
      // shared update token made the preset's `.then`/`.catch` stale: the
      // layers were never rebuilt and a broken preset failed completely
      // silently. The remainder is now applied inside the switch's
      // completion handlers, so one `set()` bumps the token exactly once.
      this._rePreset(patch.preset, rest);
      return;
    }
    this.cfg = deepMerge(this.cfg, patch);
    if (patch.count != null) this.cfg.count = clampCount(patch.count, 'set()');
    if (patch.wind) this.wind.setBase(this.cfg.wind.direction, this.cfg.wind.strength);
    if (patch.color || patch.palette) this._recolor();
    // preset's element set (the editor's Reset button).
    if (patch.elements) this._reElements();
    else if (patch.elements === null) {
      this.cfg.elements = null;
      this._reElements();
    }
    if (patch.count != null || patch.speed != null || patch.layers) {
      // the old Layer objects in place, so rebuild the layer set instead.
      if (patch.layers && this._layersEnabledPatch(patch.layers)) {
        this._rebuildLayers();
      } else {
        this._retarget();
      }
    }
    if (patch.performance && patch.performance.reducedMotion != null && this._rmApply) {
      this._rmApply();
    }
  }

  _layersEnabledPatch(p) {
    return !!(p && ((p.background && p.background.enabled != null) ||
                    (p.foreground && p.foreground.enabled != null)));
  }

  _markGood() {
    this._lastGood = {
      cfg: this.cfg,
      cfgValues: copyConfigValue(this.cfg),
      presetName: this.presetName,
      presetDef: this._presetDef,
      wind: this.wind,
      defs: this.assets.snapshot(),
    };
  }

  _nextUpdateToken() {
    this._tokenSeq = (this._tokenSeq || 0) + 1;
    const token = this._tokenSeq;
    this._updateToken = token;
    if (!this._inFlight) this._inFlight = new Set();
    this._inFlight.add(token);
    return token;
  }

  /** Delist a structural update's token once its prepare settled (both the
   * success and the failure handler run this FIRST, so handler order equals
   * settle order and the registry only ever holds genuinely pending
   * updates). */
  _settleUpdate(token) {
    if (this._inFlight) this._inFlight.delete(token);
  }

  _rePreset(nameOrDef, rest) {
    let def = (typeof nameOrDef === 'object' && nameOrDef !== null) ? nameOrDef : PRESETS[nameOrDef];
    if (def != null && !isPlainObject(def)) def = null;
    if (!def) {
      warn('Unknown preset: ' + String(nameOrDef) + ' — keeping the current preset.');
      // rest of the caller's set() call. The 2.0.5 rework made
      // _applyPatch hand the whole remainder to this switch, and this
      // early return silently dropped it (2.0.4 applied the non-preset
      // set() call are re-applied afterwards). The remainder is now
      // applied exactly as a plain (non-preset) set() would — through
      // _applyPatch, so the established apply/rollback/token machinery
      // still holds for it (one token bump if it carries `elements`,
      // settle handling, last-good rollback on failure) while the preset
      // itself is NOT changed: presetName and cfg.preset keep the
      // current values.
      if (rest && Object.keys(rest).length) {
        try {
          this._applyPatch({ ...rest });
        } catch (e) {
          warn('Could not re-apply the remaining set() keys: '
            + String((e && e.message) || e));
        }
      }
      return;
    }
    // caller's object (e.g. pushing into its `elements` array) can never
    // flow into the live config. A getter that throws surfaces here,
    // synchronously to the set() caller, before any scene state changes.
    def = copyConfigValue(def);
    // call, so a double-broken switch restored the first broken switch's
    // half-switched config and re-prepared its broken elements; and it
    // re-PREPARED the previous elements, so a network-down rollback
    // re-fetched them and blanked the scene. The prepared defs are now
    // restored directly, which also makes the rollback exception-safe.
    const good = this._lastGood;
    this._presetDef = def;
    if (typeof nameOrDef === 'string') this.presetName = nameOrDef;
    else if (def.name) this.presetName = def.name;
    // Re-create exactly as create(container, {preset: def, …originalOpts})
    // would: DEFAULTS + the new preset + the caller's original construction
    // options (minus the preset key), so element/profile/wind all reset.
    const baseOpts = { ...(this._userOpts || {}) };
    delete baseOpts.preset;
    this.cfg = deepMerge(deepMerge(DEFAULTS, def), baseOpts);
    this.cfg.preset = typeof nameOrDef === 'string' ? nameOrDef : (def.name || this.cfg.preset);
    this.cfg.count = clampCount(this.cfg.count);
    this.wind = new WindField(this.cfg.wind, this.rng, Math.floor(this.rng() * 1e9));
    this.wind.onGust = (g) => {
      this.bus.emit('gust', { power: g.power, duration: g.dur, jog: g.jog });
    };
    this._buildPalette(def);
    // assets.prepare is async; guard the late arrival against destroy and
    // against a later structural update (preset OR elements) overtaking this
    // one — the token is shared with _reElements so a failed elements update
    // can never roll back over an in-flight preset switch (and vice versa).
    const token = this._nextUpdateToken();
    const elemInput = this.cfg.elements && this.cfg.elements.length
      ? this.cfg.elements
      : (def.elements || []);
    this.assets.prepare(elemInput)
      .then(() => {
        this._settleUpdate(token);
        if (this.destroyed || token !== this._updateToken) return;
        // (e.g. the elements' URL is unreachable — the dropped-element warns
        // fired during prepare) would "succeed" with a blank scene. Treat a
        // complete loss as a failed switch so the previous scene is kept.
        if (!this.assets.defs.length && elemInput.length) {
          throw new Error('no usable elements (every element failed to load)');
        }
        this._rebuildLayers();
        // AFTER the switch settled (see _applyPatch) — the token was bumped
        // exactly once for this set(), so the remainder's own updates can
        // never overtake the switch's rebuild. _markGood() anchors the fully
        // applied preset state; an elements remainder re-anchors after its
        // own prepare settles.
        if (rest && Object.keys(rest).length) {
          try {
            this._applyPatch({ ...rest });
          } catch (e3) {
            warn('Could not re-apply the remaining set() keys: '
              + String((e3 && e3.message) || e3));
          }
        }
        this._markGood();
      })
      .catch((e) => {
        this._settleUpdate(token);
        // roll config/name/wind/palette/elements back to the last known-good
        // blank-and-switched.
        if (this.destroyed || token !== this._updateToken) return;
        warn('Preset switch failed — keeping the previous scene: '
          + String((e && e.message) || e));
        if (!good) return;
        // restoration step throws, warn and keep whatever was already
        // restored instead of surfacing a second rejection.
        // throwing step used to abort the whole try-block: with a cyclic
        // last-good cfg the unguarded restoreConfigValues recursion blew
        // the stack, so presetName/wind/palette/assets.restore never ran
        // and the scene stayed on the FAILED preset. Each step is now
        // individually guarded, so the remaining, independently-safe
        // assignments always run no matter which step fails; a failing
        // step is warned and skipped, never cascaded.
        let restoredAll = true;
        const step = (label, fn) => {
          try { fn(); } catch (e2) {
            restoredAll = false;
            warn('Could not restore the previous ' + label + ': '
              + String((e2 && e2.message) || e2));
          }
        };
        step('config', () => {
          this.cfg = good.cfg;
          // Undo nested mutations made after the snapshot (hostile getters
          // that fire while the switch is being prepared) while keeping the
          // cfg object identity.
          restoreConfigValues(this.cfg, good.cfgValues);
        });
        step('preset name', () => {
          this.presetName = good.presetName;
          this._presetDef = good.presetDef;
        });
        step('wind field', () => { this.wind = good.wind; });
        step('palette', () => { this._buildPalette(good.presetDef); });
        step('element set', () => { this.assets.restore(good.defs); });
        // switch must not silently revert them (set({preset: broken, count: 5})
        // keeps count 5 on the restored scene).
        if (rest && Object.keys(rest).length) {
          try {
            this._applyPatch({ ...rest });
          } catch (e3) {
            warn('Could not re-apply the remaining set() keys: '
              + String((e3 && e3.message) || e3));
          }
        }
        // restore the previous last-good anchor still describes the real
        // known-good state, so the NEXT failure rolls back to that instead
        // of anchoring a half-restored scene as "good".
        if (restoredAll) this._markGood();
      });
  }

  _rebuildLayers() {
    if (!this.layers) return;
    for (const L of this.layers) L.destroy();
    this._buildLayers(this._presetDef);
    if (this._stopped) {
      for (const L of this.layers) {
        if (L.renderer.stage) L.renderer.stage.style.visibility = 'hidden';
      }
    }
  }

  _recolor() {
    this.colorAdj = {
      hue: this.cfg.color.hue || 0,
      sat: this.cfg.color.saturation != null ? this.cfg.color.saturation : 1,
      bright: this.cfg.color.brightness != null ? this.cfg.color.brightness : 1,
    };
    this._buildPalette(null);
    for (const L of this.layers) L.refreshColors();
  }

  _reElements() {
    // floating promise, so a broken element definition surfaced as an
    // UNHANDLED REJECTION (crashing plain-Node hosts under the default
    // --unhandled-rejections=throw) with the scene silently blanked.
    // Warn, keep the previous elements, and let an overtaking update win
    // (the token is shared with _rePreset: a failed elements update never
    // rolls back over an in-flight preset switch).
    const token = this._nextUpdateToken();
    // call-time snapshot — a still-in-flight predecessor's prepare has
    // already cleared the live defs by the time a same-tick set() gets here,
    // so the call-time snapshot can be EMPTY (the interleaved repros used to
    // restore a blank scene under a "keeping the previous elements" warn).
    const rollbackDefs = this._lastGood ? this._lastGood.defs : this.assets.snapshot();
    // `cfg.elements` cleared (null) means "restore the preset's element set".
    const elemDefs = this.cfg.elements && this.cfg.elements.length
      ? this.cfg.elements
      : (this._presetDef && this._presetDef.elements) || [];
    this.assets.prepare(elemDefs)
      .then(() => {
        this._settleUpdate(token);
        if (this.destroyed || token !== this._updateToken) return;
        // load would "succeed" with a blank scene — treat the complete loss
        // as a failure and keep the previous elements.
        if (!this.assets.defs.length && elemDefs.length) {
          throw new Error('no usable elements (every element failed to load)');
        }
        for (const L of this.layers) L.refreshElements();
        this._markGood();
      })
      .catch((e) => {
        this._settleUpdate(token);
        if (this.destroyed || token !== this._updateToken) return;
        warn('Element update failed — keeping the previous elements: '
          + String((e && e.message) || e));
        // is still in flight, IT owns the scene — a failure here must not
        // roll back over its half-applied state (that is how the preset in
        // flight + broken elements interleave used to strand a mismatched
        // scene). Hand validity back to the newest still-in-flight update;
        // if that update fails too, its own handler rolls back to the same
        // last-good anchor.
        let older = -1;
        if (this._inFlight) {
          for (const t of this._inFlight) if (t < token && t > older) older = t;
        }
        if (older >= 0) {
          this._updateToken = older;
          return;
        }
        // restoring a snapshot never re-prepares, so it cannot fail on the
        // network or on hostile definitions.
        try {
          this.assets.restore(rollbackDefs);
        } catch (e2) {
          warn('Could not restore the previous element set: '
            + String((e2 && e2.message) || e2));
        }
      });
  }

  _retarget() {
    for (const L of this.layers) L.recomputeTarget();
  }

  setPalette(colors) {
    if (!Array.isArray(colors) || !colors.length) return this;
    return this.set({ color: { palette: colors, mode: 'custom' } });
  }

  setSpeed(multiplier) {
    return this.set({ speed: { global: clamp(multiplier, 0, 10) } });
  }

  setWind(o = {}) {
    const patch = {};
    if (o.direction != null) patch.direction = o.direction;
    if (o.strength != null) patch.strength = o.strength;
    if (o.gust != null) patch.gust = o.gust;
    if (o.wander != null) patch.wander = o.wander;
    return this.set({ wind: patch });
  }

  windTo(direction, opts = {}) {
    const { strength = null, duration = 2.5 } = opts;
    if (direction != null) this.cfg.wind.direction = direction;
    if (strength != null) this.cfg.wind.strength = strength;
    this.wind.windTo(direction, strength, duration);
    return this;
  }

  burst(x, y, opts = {}) {
    if (this.destroyed) { warn('burst ignored: scene is destroyed'); return this; }
    this._whenReady(() => {
      const fg = this.layers.find((L) => L.role === 'foreground') || this.layers[0];
      if (!fg) return;
      fg.spawnBurstAt(x, y, opts);
      this.wind.addImpulse(x, y, (this.rng() - 0.5) * 60, -70 * (opts.force || 1), 2.4, 170);
    });
    this.bus.emit('burst', { x, y, count: opts.count || 14 });
    return this;
  }

  async addElement(def) {
    await this.assets.addOne(def);
    return this;
  }

  removeElement(id) {
    this.assets.removeOne(id);
    return this;
  }

  setElements(defs) {
    return this.set({ elements: defs });
  }

  on(name, fn) { return this.bus.on(name, fn); }
  once(name, fn) { return this.bus.once(name, fn); }
  off(name, fn) { this.bus.off(name, fn); return this; }

  get stats() {
    let particles = 0;
    const layers = (this.layers || []).map((L) => { particles += L.particles.length; return L.info; });
    return {
      fps: this.engine.fps,
      particles,
      activeScale: this.activeScale,
      paused: this.paused,
      stopped: this._stopped,
      wind: this.wind ? this.wind.snapshot() : null,
      layers,
      renderer: [...new Set(layers.map((l) => l.renderer))].join('+'),
    };
  }

  _measure() {
    if (this.isBody) {
      this.W = window.innerWidth;
      this.H = window.innerHeight;
    } else {
      const rect = this.container.getBoundingClientRect();
      this.W = Math.max(1, rect.width);
      this.H = Math.max(1, rect.height);
    }
    this._rectDirty = true;
  }

  _bindResize() {
    if (this.isBody) {
      this._onResize = () => { this._measure(); this._relayout(); };
      window.addEventListener('resize', this._onResize, { passive: true });
    } else if ('ResizeObserver' in window) {
      this._ro = new ResizeObserver(() => { this._measure(); this._relayout(); });
      this._ro.observe(this.container);
    }
    if (getComputedStyle(this.container).position === 'static') {
      this.container.style.position = 'relative';
    }
    this.container.classList.add('jexnevexa-motion-container');
    // class until the LAST scene on it is destroyed.
    CONTAINER_REFS.set(this.container, (CONTAINER_REFS.get(this.container) || 0) + 1);
  }

  _relayout() {
    for (const L of this.layers) L.setBounds(this.W, this.H);
    this._rectDirty = true;
  }

  _bindPointer() {
    const inter = this.cfg.interaction;
    if (!inter.pointer && !inter.burst) return;
    const host = this.isBody ? window : this.container;
    this._lastPtr = null;

    this._onPointerMove = (e) => {
      if (!this.cfg.interaction.pointer || this.paused) return;
      const now = e.timeStamp || performance.now();
      const rect = this._rect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const last = this._lastPtr;
      this._lastPtr = { x, y, t: now };
      if (!last) return;
      const dt = (now - last.t) / 1000;
      if (dt <= 0 || dt > 0.12) return;
      const vx = (x - last.x) / dt;
      const vy = (y - last.y) / dt;
      const speed = Math.hypot(vx, vy);
      if (speed < 90) return;
      this.wind.addImpulse(x, y, vx * 0.32, vy * 0.32, this.cfg.interaction.force, this.cfg.interaction.radius);
    };

    this._onPointerDown = (e) => {
      if (!this.cfg.interaction.burst || this.paused) return;
      const rect = this._rect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.burst(x, y, { count: 12 + Math.floor(this.rng() * 6) });
    };

    host.addEventListener('pointermove', this._onPointerMove, { passive: true });
    host.addEventListener('pointerdown', this._onPointerDown, { passive: true });
    window.addEventListener('scroll', this._markRectDirty = () => { this._rectDirty = true; }, { passive: true });
  }

  _unbindPointer() {
    if (!this._onPointerMove) return;
    const host = this.isBody ? window : this.container;
    host.removeEventListener('pointermove', this._onPointerMove);
    host.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('scroll', this._markRectDirty);
  }

  _rect() {
    if (this._rectDirty || !this._rectCache) {
      this._rectCache = this.isBody
        ? { left: 0, top: 0, right: this.W, bottom: this.H }
        : this.container.getBoundingClientRect();
      this._rectDirty = false;
    }
    return this._rectCache;
  }

  _bindVisibility() {
    if (!('IntersectionObserver' in window) || this.isBody) return;
    this._io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        this._offscreen = en.intersectionRatio < 0.02;
      }
    }, { threshold: [0, 0.02] });
    this._io.observe(this.container);
  }

  _bindReducedMotion() {
    if (!('matchMedia' in window)) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => {
      const mode = this.cfg.performance.reducedMotion;
      if (!mq.matches || mode === 'ignore') {
        if (this._motionFrozen) { this._motionFrozen = false; }
        return;
      }
      if (mode === 'freeze') {
        this._motionFrozen = true;
        if (!this._staticRendered) this._renderStaticFrame();
      } else if (mode === 'dim' && !this._dimmed) {
        this._dimmed = true;
        this.cfg.count = Math.round(this.cfg.count * 0.35);
        this.cfg.speed.global *= 0.5;
        this._retarget();
      }
    };
    apply();
    this._rmApply = apply;
    if (mq.addEventListener) {
      mq.addEventListener('change', apply);
      this._rmMedia = () => mq.removeEventListener('change', apply);
    }
  }

  _renderStaticFrame() {
    this._staticRendered = true;
    for (const L of this.layers) {
      while (L.particles.length < L.target) L.spawnOne('area');
      L.frame(0.0001, 0, { wind: this.wind, gustPower: 0, speedGlobal: 0, flow: this.cfg.flow });
    }
  }
}

/* ==========================================================================
 *  Section 19 — inlined base stylesheet (injected once, zero CSS file)
 *
 *  The DOM renderer needs a handful of positioning rules. Rather than ship a
 *  separate CSS file (and a build pipeline to produce it), the compiled rules
 *  are inlined here and injected as a single <style> tag the first time the
 *  module loads in a browser. Canvas-only scenes never touch the DOM renderer
 *  but the style tag is harmless and tiny.
 * ======================================================================== */

const JEXMOTION_CSS = `:root{--jexnevexa-motion-bg-z:-1;--jexnevexa-motion-fg-z:1;--jexnevexa-motion-bg-blur:1.5px;--jexnevexa-motion-bg-dim:0.85;--jexnevexa-motion-perspective:700px}
.jexnevexa-motion-container{}
.jexnevexa-motion-stage{position:absolute;inset:0;overflow:visible;pointer-events:none;user-select:none;-webkit-user-select:none;touch-action:pan-y}
.jexnevexa-motion-stage--background{z-index:var(--jexnevexa-motion-bg-z,-1)}
.jexnevexa-motion-stage--foreground{z-index:var(--jexnevexa-motion-fg-z,1)}
.jexnevexa-motion-stage--fixed{position:fixed;top:0;right:0;bottom:0;left:0}
.jexnevexa-motion-stage[hidden]{display:none}
.jexnevexa-motion-particle{position:absolute;top:0;left:0;pointer-events:none;user-select:none;transform-origin:50% 50%;backface-visibility:visible;transform:translate3d(-9999px,-9999px,0)}
.jexnevexa-motion-particle>svg,.jexnevexa-motion-particle>img{display:block;width:100%;height:100%}
.jexnevexa-motion-particle--soft{filter:blur(var(--jexnevexa-motion-bg-blur,1.5px));opacity:var(--jexnevexa-motion-bg-dim,0.85)}
.jexnevexa-motion-particle--glow{mix-blend-mode:screen}
.jexnevexa-motion-canvas{display:block;position:absolute;top:0;left:0}
.jexnevexa-motion-theme--sakura{--jexnevexa-motion-bg-blur:1.6px;--jexnevexa-motion-bg-dim:0.8}
.jexnevexa-motion-theme--summer{--jexnevexa-motion-bg-blur:2.2px;--jexnevexa-motion-bg-dim:0.75;--jexnevexa-motion-perspective:780px}
.jexnevexa-motion-theme--autumn{--jexnevexa-motion-bg-blur:1.8px;--jexnevexa-motion-bg-dim:0.82}
.jexnevexa-motion-theme--winter{--jexnevexa-motion-bg-blur:2px;--jexnevexa-motion-bg-dim:0.7;--jexnevexa-motion-perspective:780px}
@media (prefers-reduced-motion:reduce){.jexnevexa-motion-stage,.jexnevexa-motion-particle,.jexnevexa-motion-particle--soft{animation:none!important;transition:none!important}.jexnevexa-motion-particle--soft{filter:none}}`;

function injectStyles() {
  if (typeof document === 'undefined' || !document.head) return;
  if (typeof document.getElementById !== 'function') return;
  const existing = document.getElementById('jex-motion-css');
  // injected". A page element that merely clobbers the id (DOM clobbering)
  // must not silently suppress the engine's stylesheet.
  if (existing && String(existing.tagName || '').toUpperCase() === 'STYLE') return;
  const style = document.createElement('style');
  style.id = 'jex-motion-css';
  style.textContent = JEXMOTION_CSS;
  document.head.appendChild(style);
}

injectStyles();

/* ==========================================================================
 *  Section 20 — public API
 * ======================================================================== */

const version = '2.0.6';

function create(target, options) {
  return new Scene(target, options);
}

/**
 * Declarative bootstrap: <div data-jex-motion="sakura" data-jex-motion-count="120">
 * Scans a root (document by default) and creates one scene per element.
 */
function init(root = document) {
  const nodes = root.querySelectorAll('[data-jex-motion]');
  const scenes = [];
  nodes.forEach((node) => {
    if (node.__jexMotion) { scenes.push(node.__jexMotion); return; }
    let opts = {};
    const json = node.getAttribute('data-jex-motion-options');
    if (json) {
      try { opts = JSON.parse(json); } catch (e) {
        console.warn('[jex-motion] Invalid data-jex-motion-options JSON');
      }
    }
    const preset = node.getAttribute('data-jex-motion') || undefined;
    const count = node.getAttribute('data-jex-motion-count');
    const countOpt = {};
    if (count != null && count !== '') {
      // hostile or malformed value warns and clamps instead of slipping an
      // unbounded target into the constructor.
      const n = +count;
      if (!Number.isFinite(n)) {
        console.warn('[jex-motion] Invalid data-jex-motion-count: ' + String(count));
      } else {
        countOpt.count = clampCount(n, 'data-jex-motion-count');
      }
    }
    const scene = create(node, {
      ...opts,
      ...(preset && preset !== 'true' ? { preset } : {}),
      ...countOpt,
    });
    node.__jexMotion = scene;
    scenes.push(scene);
  });
  return scenes;
}

const jexMotion = { version, create, init, Scene, PRESETS, registerPreset };

  return jexMotion;
}));
