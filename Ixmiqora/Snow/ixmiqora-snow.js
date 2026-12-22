(function (root, factory) {
  'use strict';
  var lib = factory();
  if (typeof define === 'function' && define.amd) {
    define([], function () { return lib; });
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = lib;
    module.exports.default = lib;
    module.exports.SnowEffect = lib;
  }
  if (typeof window !== 'undefined') {
    window.SnowEffect = lib;
  } else if (root) {
    root.SnowEffect = root.SnowEffect || lib;
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

/**
 * SnowEffect - A lightweight, low-resource canvas particle library
 * @version 2.0.6
 * @license MIT
 *
 * Design goals: tiny CPU / RAM / GPU footprint.
 *  - particles live in typed arrays (zero per-frame allocation, no GC churn)
 *  - every flake is a pre-rendered sprite blitted with drawImage (no per-frame
 *    path building or fillText)
 *  - time-based motion with an optional FPS cap
 *  - no work at all while stopped / destroyed
 */

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const FRAME_MS = 1000 / 60;
const MAX_DT_MS = 50; // clamp long gaps (tab restore, debugger pause)
const MAX_PARTICLES = 4000; // particleCount cap (~64KB typed arrays per 1000 particles)
const MAX_SPRITE_PX = 512; // offscreen sprite dimension cap per axis
const MAX_ITEMS = 64; // entries per array option (symbols / images / color / shape)
const MAX_SPRITES = 2048; // total offscreen sprite canvases per instance (items × steps)
// Total sprite pixel budget per instance: Σ w·h over every sprite canvas.
// 2048 canvases of 512×512 px would otherwise demand ~2.1 GB of RGBA
// backing; 64×1024×1024 px bounds it at ≈256 MB before allocation.
const MAX_SPRITE_PIXELS = 64 * 1024 * 1024;
// Per-entry cap for string `images` entries, counted in UTF-8 BYTES
// (what the docs promise as "64 KB"). Cleaning a URL costs three regex
// passes over its full length, and a long `data:` URL can be an entry
// that is never legitimately megabytes long. Longer entries are skipped
// with a warning (pass an <img> element for oversized inline data).
const MAX_IMAGE_SRC_LENGTH = 64 * 1024;
/* All caps are per instance. Deliberately creating thousands of instances to
   exhaust the host is declared out of scope in SECURITY.md. */

const SNOW_ON_DARK = '#ffffff';
const SNOW_ON_LIGHT = 'rgb(148, 163, 184)';
const DEFAULT_FONT =
  'system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

// Angles are in screen space: 0 = right, 90 = down, 180 = left, 270 = up.
const DIRECTIONS = {
  right: 0,
  'down-right': 45,
  down: 90,
  'down-left': 135,
  left: 180,
  'up-left': 225,
  up: 270,
  'up-right': 315,
  'left-to-right': 0,
  'top-to-bottom': 90,
  'right-to-left': 180,
  'bottom-to-top': 270
};

const hasDOM = () => typeof window !== 'undefined' && typeof document !== 'undefined';
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/* Stringify a hostile option value for a diagnostic message. Never
   throws: a Symbol, a revoked Proxy or an object whose
   toString/valueOf/Symbol.toPrimitive accessor throws must only degrade
   the diagnostic text, never the warn-and-default handling around it. */
const safeStr = (v) => {
  try {
    return typeof v === 'string' ? v : String(v);
  } catch (err) {
    return '<unstringifiable ' + typeof v + '>';
  }
};

const safeErrMsg = (err) => {
  try {
    if (err && err.message) return safeStr(err.message);
  } catch (err2) { /* hostile `message` getter / revoked Proxy */ }
  return 'unknown error';
};

/* Copy an array-valued option defensively. Never spreads (a hostile
   Symbol.isConcatSpreadable object must not materialise a huge array) and
   never trusts the array's own `slice`/`length` beyond one read: a Proxy
   over a real array passes `Array.isArray` but can lie about both, so the
   copy is a bounded own-loop over at most MAX_ITEMS element reads. Truncates
   to MAX_ITEMS with a warning, so huge arrays cannot freeze the tab for
   seconds or OOM it. A throwing `length` or element getter (a hostile
   Proxy or a redefined index accessor), or a Proxy revoked before use
   (IsArray itself throws), degrades to [v] with a warning instead of
   crashing the constructor. Non-arrays are wrapped as a single entry. */
const asList = (v) => {
  if (v == null) return [];
  try {
    if (!Array.isArray(v)) return [v];          // revoked Proxy throws here too
    const len = v.length;                        // read once — traps may lie
    const n = Math.min(len, MAX_ITEMS);           // bounded copy, ≤ MAX_ITEMS reads
    if (!Number.isInteger(n) || n < 0) throw new TypeError('array length is not a usable count');
    if (len > MAX_ITEMS) {
      console.warn('[SnowEffect] array option with ' + len +
        ' entries exceeds the cap of ' + MAX_ITEMS + '; truncated.');
    }
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      if (i in v) out[i] = v[i];                   // holes stay holes, like slice()
    }
    return out;
  } catch (err) {
    console.warn('[SnowEffect] Array option could not be read (' +
      safeErrMsg(err) + '); treating it as a single entry.');
    return [v];
  }
};

function utf8ByteLength(s) {
  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c < 0xd800 || c > 0xdfff) bytes += 3;
    else if (c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) { bytes += 4; i++; }  // well-formed pair
      else bytes += 3;                                      // lone high -> U+FFFD
    } else {
      bytes += 3;                                           // lone low -> U+FFFD
    }
  }
  return bytes;
}

/* Normalise a requested particle count into a safe integer 0..MAX_PARTICLES.
   Non-numbers fall back to the default; non-finite/negative/huge values are
   clamped with a warning instead of crashing or OOM-ing the host. */
function safeCount(v, fallback) {
  if (typeof v !== 'number') {
    if (v === undefined) return fallback;
    console.warn('[SnowEffect] particleCount must be a number; using ' + fallback + '.');
    return fallback;
  }
  if (!isFinite(v) || v < 0) {
    console.warn('[SnowEffect] particleCount ' + v + ' is not a usable value, clamped to 0.');
    return 0;
  }
  const n = Math.floor(v);
  if (n > MAX_PARTICLES) {
    console.warn('[SnowEffect] particleCount ' + v + ' exceeds the cap of ' + MAX_PARTICLES + ', clamped.');
    return MAX_PARTICLES;
  }
  return n;
}

/* Normalise an image source the way the WHATWG URL parser does before
   classifying its scheme: strip leading/trailing C0-and-space and remove
   control characters (tab, LF, CR, NUL, …) anywhere in the string. Without
   this, payloads like '\tjavascript:…' or 'java\0script:…' masquerade as
   relative URLs and reach the img.src sink. Returns the cleaned URL when
   its scheme is one we are willing to fetch — http(s), data, blob or
   scheme-less (relative / site-root / protocol-relative) — else null. */
function normalizeImageSrc(src) {
  if (typeof src !== 'string' || src === '') return null;
  const t = src
    .replace(/^[\x00-\x20\x7F]+/, '')
    .replace(/[\x00-\x20\x7F]+$/, '')
    .replace(/[\x00-\x1F\x7F]/g, '');
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(t);
  if (!m) return t; // relative, /root-relative, //host (protocol-relative)
  const scheme = m[1].toLowerCase();
  return (scheme === 'http' || scheme === 'https' || scheme === 'data' || scheme === 'blob') ? t : null;
}

/* Numeric option validation with the same warn-and-clamp pattern as
   safeCount: values that are not usable numbers (strings, objects, NaN,
   ±Infinity) fall back to the default with a warning instead of silently
   coercing; out-of-range values clamp with a warning. */
function safeNum(v, fallback, name, lo, hi) {
  if (v === undefined) return fallback;
  if (typeof v !== 'number' || !isFinite(v)) {
    console.warn('[SnowEffect] ' + name + ' must be a finite number; using ' + fallback + '.');
    return fallback;
  }
  if (lo !== undefined && (v < lo || v > hi)) {
    console.warn('[SnowEffect] ' + name + ' ' + v + ' is outside ' + lo + '..' + hi + ', clamped.');
    return clamp(v, lo, hi);
  }
  return v;
}

function resolveDirection(input) {
  const classic = { classic: true, ux: 0, uy: 1 };
  if (input == null) return classic;

  let deg;
  if (typeof input === 'number' && isFinite(input)) {
    deg = input;
  } else if (typeof input === 'string') {
    const key = input.trim().toLowerCase();
    if (key === 'classic') return classic;
    if (Object.prototype.hasOwnProperty.call(DIRECTIONS, key)) deg = DIRECTIONS[key];
  }

  if (deg === undefined) {
    // safeStr: a Symbol or a non-stringifiable Proxy must not turn the
    console.warn('[SnowEffect] Unknown direction "' + safeStr(input) + '", using "classic".');
    return classic;
  }

  const clean = (v) => (Math.abs(v) < 1e-9 ? 0 : v);
  return { classic: false, ux: clean(Math.cos(deg * DEG)), uy: clean(Math.sin(deg * DEG)) };
}

function toRange(size, fallback) {
  try {
    if (typeof size === 'number' && isFinite(size) && size > 0) return [size, size];
    if (Array.isArray(size) && size.length >= 2) {
      const a = num(size[0], NaN);
      const b = num(size[1], NaN);
      if (a > 0 && b > 0) return a <= b ? [a, b] : [b, a];
    }
  } catch (err) {
    // a revoked Proxy (IsArray throws) or a throwing length/element
    // accessor degrades to the default range like any other unusable size
  }
  if (size !== undefined) {
    console.warn('[SnowEffect] size must be a positive number or a min/max pair; using the default range.');
  }
  return fallback;
}

/* Clamp a [min, max] size range to the sprite-dimension budget. Scaled as a
   ratio so oversized ranges keep their proportions instead of collapsing. */
function clampSizeRange(range) {
  const hi = Math.max(range[0], range[1]);
  if (hi <= MAX_SPRITE_PX) return range;
  const k = MAX_SPRITE_PX / hi;
  const out = [range[0] * k, range[1] * k];
  console.warn('[SnowEffect] size ' + JSON.stringify(range) + ' clamped to ' + MAX_SPRITE_PX + 'px max per axis.');
  return out;
}

class SnowEffect {
  /**
   * @param {object} [options]
   * Original options (unchanged behaviour):
   * @param {boolean} [options.isDark=true]        white snow (true) or slate snow (false)
   * @param {number}  [options.particleCount=100]
   * @param {boolean} [options.enableSnow]         default: December only
   * @param {HTMLElement} [options.container]      default: document.body
   * @param {number}  [options.zIndex=9999]
   *
   * Opt-in customisation (all optional):
   * @param {string|number} [options.direction='classic']
   * @param {number} [options.speed=1]
   * @param {number} [options.sway=0.5]
   * @param {number|number[]} [options.size]       diameter in px, or [min, max]
   * @param {string|string[]} [options.shape='circle']
   * @param {string|string[]} [options.symbols]    text / emoji particles
   * @param {Array} [options.images]               image URLs / elements / canvases
   * @param {string|string[]} [options.color]
   * @param {number} [options.opacity]
   * @param {boolean|number} [options.rotation=false]
   * @param {number} [options.maxFps=60]           0 = uncapped
   * @param {number|'auto'} [options.pixelRatio=1]
   * @param {number} [options.sizeSteps=6]
   * @param {string} [options.fontFamily]
   * @param {boolean} [options.respectReducedMotion=true]
   */
  constructor(options = {}) {
    if (typeof options !== 'object' || options === null) {
      console.warn('[SnowEffect] options must be an object; using defaults.');
      options = {};
    }
    const o = options;

    // An explicitly passed null container usually means a failed
    // querySelector(); warn instead of silently going fullscreen. Any other
    // falsy non-null value ('', 0, false, NaN — e.g. an emptied variable or
    // a coerced lookup) is almost certainly the same mistake, so it warns
    // the same way instead of silently switching the layout to fullscreen.
    let container = o.container;
    if (container === undefined || container === null) {
      if (container === null) {
        console.warn('[SnowEffect] container is null (element not found?); ' +
          'pass a DOM Element or omit the option. Falling back to document.body.');
      }
      container = hasDOM() ? document.body : null;
    } else if (!container) {
      console.warn('[SnowEffect] container is not a DOM Element (got ' +
        typeof container + ' ' + JSON.stringify(safeStr(container)) +
        ' — failed lookup?); falling back to document.body.');
      container = hasDOM() ? document.body : null;
    }
    // enableSnow is strictly boolean: a truthy non-boolean (e.g. 'false')
    // must not silently enable the effect.
    let enableSnow;
    if (o.enableSnow === undefined) enableSnow = new Date().getMonth() === 11;
    else if (typeof o.enableSnow === 'boolean') enableSnow = o.enableSnow;
    else {
      console.warn('[SnowEffect] enableSnow must be a boolean; got ' +
        typeof o.enableSnow + ' — using false.');
      enableSnow = false;
    }
    if (o.rotation !== undefined && typeof o.rotation !== 'boolean' && typeof o.rotation !== 'number') {
      console.warn('[SnowEffect] rotation must be a boolean or a number; got ' + typeof o.rotation + '.');
    }

    this.options = {
      // --- original options -------------------------------------------------
      isDark: o.isDark !== undefined ? o.isDark : true,
      particleCount: safeCount(o.particleCount, 100),
      enableSnow,
      container,
      zIndex: o.zIndex || 9999,
      // --- opt-in customisation --------------------------------------------
      direction: o.direction !== undefined ? o.direction : 'classic',
      speed: o.speed !== undefined ? o.speed : 1,
      sway: o.sway !== undefined ? o.sway : 0.5,
      size: o.size,
      shape: o.shape || 'circle',
      symbols: o.symbols,
      images: o.images,
      color: o.color,
      opacity: o.opacity,
      rotation: o.rotation || false,
      maxFps: o.maxFps !== undefined ? o.maxFps : 60,
      pixelRatio: o.pixelRatio !== undefined ? o.pixelRatio : 1,
      sizeSteps: o.sizeSteps !== undefined ? o.sizeSteps : 6,
      fontFamily: o.fontFamily || DEFAULT_FONT,
      respectReducedMotion: o.respectReducedMotion !== undefined ? o.respectReducedMotion : true,
      // Resource-saving: stop the loop entirely when the tab is hidden or the
      // canvas is scrolled off-screen, so no CPU/GPU is spent on invisible snow.
      pauseWhenHidden: o.pauseWhenHidden !== undefined ? o.pauseWhenHidden : true,
      pauseWhenOffscreen: o.pauseWhenOffscreen !== undefined ? o.pauseWhenOffscreen : true
    };

    this.canvas = null;
    this.ctx = null;
    this.animationFrameId = null;
    this.angle = 0;
    this.width = 0;
    this.height = 0;
    this.isRunning = false;
    this.count = 0;

    this._cfg = null;
    this._items = [];
    this._sprites = [];
    this._imgs = {};
    this._dpr = 0;
    this._last = 0;
    this._full = true;
    this._resizeRaf = 0;
    this._ro = null;
    this._io = null;
    this._inView = true;
    this._hidden = false;
    this._reduced = false;
    this._systemPaused = false;     // true when hidden / off-screen / reduced-motion
    this._mql = null;
    this._restorePosition = false;
    this._destroyed = false;
    this._renderedStill = false;
    this._paused = false;           // true between pause() and resume()
    this._x = this._y = this._v = this._d = this._sp = this._rot = this._vr = null;

    this._configure();

    this._loop = (now) => {
      if (!this.isRunning) return;
      this.animationFrameId = requestAnimationFrame(this._loop);

      let dt = now - this._last;
      if (dt <= 0 || dt < this._cfg.minFrame - 1) return; // FPS cap
      this._last = now;
      if (dt > MAX_DT_MS) dt = MAX_DT_MS;

      this._step(dt / FRAME_MS);
      this._render();
    };

    this._onResize = () => {
      if (this._destroyed || !this.canvas || this._resizeRaf) return;
      if (typeof requestAnimationFrame !== 'function') { this._resize(); return; }
      this._resizeRaf = requestAnimationFrame(() => {
        this._resizeRaf = 0;
        this._resize();
      });
    };
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Initialize and start the snow effect
   */
  init() {
    if (!hasDOM() || this.canvas || !this.options.enableSnow) return this;

    // Re-initialising a destroyed instance rebuilds it completely — the
    // same contract as setOptions({ enableSnow: true }). No zombie state
    // may survive: _destroyed is cleared so _sync()/setOptions()/pause()/
    // resume()/start() all work again, and a stale manual pause cannot
    // freeze the rebuilt canvas.
    this._destroyed = false;
    this._paused = false;

    const container = this.options.container || document.body;
    if (!container) {
      console.error('[SnowEffect] No container available (is document.body ready?)');
      return this;
    }
    if (typeof container !== 'object' && typeof container !== 'function') {
      throw new TypeError(
        '[SnowEffect] container must be a DOM Element (or left unset for document.body); ' +
        'got ' + typeof container + ' ' + JSON.stringify(safeStr(container)) + '. ' +
        'Selecting by string selector is not supported.');
    }
    // The fail-fast messages below must not be turned into a different
    // (raw coercion) TypeError by a Symbol, a revoked Proxy or a hostile
    // accessor: read appendChild and the class tag defensively.
    let appendChild = null;
    try { appendChild = container.appendChild; } catch (err) { /* revoked Proxy */ }
    if (typeof appendChild !== 'function') {
      let tag = '[uninspectable]';
      try { tag = Object.prototype.toString.call(container); } catch (err) { /* throwing toStringTag */ }
      throw new TypeError(
        '[SnowEffect] container must be a DOM Element with appendChild; got ' +
        tag + '.');
    }
    this.options.container = container;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
    if (!ctx) {
      console.error('Failed to get canvas context');
      return this;
    }

    this._full = container === document.body || container === document.documentElement;

    const s = canvas.style;
    s.position = this._full ? 'fixed' : 'absolute';
    s.top = '0';
    s.left = '0';
    s.width = '100%';
    s.height = '100%';
    s.pointerEvents = 'none';
    s.zIndex = this.options.zIndex;
    canvas.setAttribute('aria-hidden', 'true');

    // no protection, and it runs BEFORE the guarded append below. In real
    // browsers getComputedStyle throws a TypeError for non-Element
    // at the append (a plain object with appendChild/style/clientWidth/
    // clientHeight) crashed init() HERE with a raw host error before the
    // guarded append was ever reached — the 2.0.5 document.body fallback
    // was unreachable for such containers in real browsers. A hostile
    // container.style getter or a throwing style.position setter (DOM-shim
    // shape) escaped the same way. Anchor defensively: on any throw, warn
    // and continue WITHOUT the anchoring — _restorePosition stays false so
    // destroy() never touches a hostile container's style — and the flow
    // proceeds to the guarded append path below. Normal Element containers
    // are unaffected: the anchoring still happens exactly as before.
    if (!this._full && typeof getComputedStyle === 'function') {
      try {
        if (getComputedStyle(container).position === 'static') {
          container.style.position = 'relative';
          this._restorePosition = true;
        }
      } catch (err) {
        console.warn('[SnowEffect] container style could not be read or set (' +
          safeErrMsg(err) + '); continuing without position:relative anchoring.');
        this._restorePosition = false;
      }
    }

    this.canvas = canvas;
    this.ctx = ctx;
    try {
      container.appendChild(canvas);
    } catch (err) {
      // A container object that passed the checks above can still throw
      // when appendChild is *called* (a hostile fake). Degrade to the
      // documented warn + document.body fallback — the same handling as a
      // failed container lookup — instead of letting a raw host error
      console.warn('[SnowEffect] container.appendChild threw (' + safeErrMsg(err) +
        '); falling back to document.body.');
      this.options.container = document.body;
      this._full = true;
      this._restorePosition = false;
      s.position = 'fixed';
      try {
        document.body.appendChild(canvas);
      } catch (err2) {
        console.error('[SnowEffect] Could not append the canvas to document.body either (' +
          safeErrMsg(err2) + '); continuing without a DOM parent.');
      }
    }

    this._dpr = 0;
    this._resize(true);
    this._initParticles();

    window.addEventListener('resize', this._onResize);
    if (!this._full && typeof ResizeObserver === 'function') {
      this._ro = new ResizeObserver(this._onResize);
      this._ro.observe(container);
    }

    /* ---- resource-saving observers (mirror Motefield's approach) ---- */
    // Pause the loop when the tab is hidden: zero CPU/GPU while the user
    // is looking elsewhere. This is the single biggest battery saving.
    if (this.options.pauseWhenHidden && typeof document !== 'undefined' &&
        typeof document.addEventListener === 'function') {
      this._onVisibility = () => {
        this._hidden = !!document.hidden;
        this._sync();
      };
      document.addEventListener('visibilitychange', this._onVisibility);
      this._hidden = !!document.hidden;
    }
    // Pause when the canvas is scrolled out of view (non-fullscreen only;
    // a fixed fullscreen canvas is always "visible" while the tab is open).
    if (this.options.pauseWhenOffscreen && !this._full && typeof IntersectionObserver === 'function') {
      this._io = new IntersectionObserver((entries) => {
        if (!entries || !entries.length) return; // real IO callbacks always deliver ≥ 1 entry
        const e = entries[entries.length - 1];
        this._inView = !!e.isIntersecting;
        this._sync();
      });
      this._io.observe(this.canvas);
    }
    // Live reduced-motion: respect the OS setting and react if the user
    // toggles it while the page is open. Draws a still frame when reduced.
    if (this.options.respectReducedMotion && typeof window.matchMedia === 'function') {
      this._mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      this._reduced = this._mql.matches;
      this._onMql = (e) => {
        this._reduced = e.matches;
        this._sync();
        if (this._reduced) this._render();   // refresh the still frame
      };
      if (this._mql.addEventListener) this._mql.addEventListener('change', this._onMql);
      else if (this._mql.addListener) this._mql.addListener(this._onMql);
    }

    this._sync();   // start (or stay still) based on visibility / motion prefs
    return this;
  }

  /**
   * Decide whether the animation loop should run, based on every
   * "should we animate?" condition. The loop truly stops (no rAF scheduled)
   * when the tab is hidden, the canvas is off-screen, or reduced motion is on.
   */
  _sync() {
    if (this._destroyed || !this.canvas) return this;
    const systemPaused = (this._hidden && this.options.pauseWhenHidden) ||
      (!this._inView && this.options.pauseWhenOffscreen) ||
      (this._reduced && this.options.respectReducedMotion);
    this._systemPaused = systemPaused;
    if (systemPaused) {
      if (this.isRunning) this.stop();
      else if (!this._renderedStill) { this._render(); this._renderedStill = true; }
    } else {
      if (this._renderedStill) this._renderedStill = false;
      if (!this.isRunning && !this._paused) this.start();
    }
    return this;
  }

  /**
   * Start the animation
   */
  start() {
    if (this.isRunning || !this.canvas || this._destroyed) return this;
    if (typeof requestAnimationFrame !== 'function') {
      // Degraded environments (e.g. non-visual test DOMs): draw one still
      console.warn('[SnowEffect] requestAnimationFrame is not available; drawing a still frame instead of animating.');
      if (!this._renderedStill) { this._render(); this._renderedStill = true; }
      return this;
    }
    this.isRunning = true;
    this._last = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.animationFrameId = requestAnimationFrame(this._loop);
    return this;
  }

  /**
   * Stop the animation (the canvas keeps the last frame)
   */
  stop() {
    this.isRunning = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    return this;
  }

  /**
   * Pause the animation (manual pause; the canvas keeps the last frame).
   * Idempotent: pausing an already-paused or destroyed instance is a no-op.
   */
  pause() {
    if (this._destroyed || this._paused) return this;
    this._paused = true;
    this.stop();
    return this;
  }

  /**
   * Resume the animation after pause(). No-op when already running or when
   * the effect was destroyed. A system-paused state (hidden tab, off-screen
   * canvas, reduced motion) is re-evaluated, never bypassed: the loop only
   * restarts when nothing else pauses it — exactly what _sync() decides.
   */
  resume() {
    if (this._destroyed) return this;
    if (!this._paused) return this;
    this._paused = false;
    if (!this.canvas) return this;
    this._sync();   // starts the loop only when no system pause applies
    return this;
  }

  /**
   * Update theme (dark/light mode)
   */
  setTheme(isDark) {
    this.options.isDark = isDark;
    if (this.canvas) {
      this._buildSprites();
      if (!this.isRunning) this._render();
    }
    return this;
  }

  /**
   * Change the direction at runtime (see `direction` option)
   */
  setDirection(direction) {
    return this.setOptions({ direction });
  }

  /**
   * Change options at runtime. `container` cannot be changed (destroy + recreate).
   */
  setOptions(partial = {}) {
    if (partial === null || typeof partial !== 'object') {
      console.warn('[SnowEffect] setOptions expects an options object; got ' +
        (partial === null ? 'null' : typeof partial) + ' — ignoring.');
      return this;
    }
    if (this._destroyed && !('enableSnow' in partial)) {
      console.warn('[SnowEffect] setOptions ignored on a destroyed instance.');
      return this;
    }
    if (this._destroyed && 'enableSnow' in partial) {
      // Re-enabling a destroyed instance rebuilds it from scratch, per the
      // documented "destroy + recreate" flow for late configuration changes.
      this._destroyed = false;
    }
    if (this._paused && 'enableSnow' in partial) {
      this._paused = false; // re-enabling implies resuming
    }
    for (const k in partial) {
      // Never merge dangerous or inherited keys: a JSON `__proto__` /
      // `constructor` / `prototype` key must not re-parent this.options.
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (!Object.prototype.hasOwnProperty.call(partial, k)) continue;
      if (partial[k] !== undefined && k !== 'container') this.options[k] = partial[k];
    }
    if ('particleCount' in partial) {
      this.options.particleCount = safeCount(this.options.particleCount, 100);
    }
    if ('enableSnow' in partial && typeof this.options.enableSnow !== 'boolean') {
      console.warn('[SnowEffect] enableSnow must be a boolean; got ' +
        typeof this.options.enableSnow + ' — using false.');
      this.options.enableSnow = false;
    }

    if ('enableSnow' in partial) {
      if (this.options.enableSnow && !this.canvas) return this.init();
      if (!this.options.enableSnow && this.canvas) {
        this.destroy();
        return this;
      }
    }
    if (!this.canvas) {
      this._configure();
      return this;
    }

    this._configure();
    this.canvas.style.zIndex = this.options.zIndex;

    const has = (...keys) => keys.some((k) => k in partial);
    const dprChanged = has('pixelRatio') && this._resolveDpr() !== this._dpr;

    if (dprChanged) this._resize(true); // rebuilds sprites
    else if (has('isDark', 'color', 'shape', 'symbols', 'images', 'size', 'sizeSteps', 'fontFamily')) {
      this._buildSprites();
    }
    if (has('particleCount', 'symbols', 'images', 'shape', 'color', 'size', 'sizeSteps', 'rotation')) {
      this._initParticles();
    }
    // Re-evaluate the run/pause decision (e.g. reduced-motion or pause flags changed).
    this._sync();
    if (!this.isRunning) this._render();
    return this;
  }

  /**
   * Rebuild sprites, e.g. after a custom web font has finished loading
   */
  refresh() {
    if (this.canvas) {
      this._buildSprites();
      if (!this.isRunning) this._render();
    }
    return this;
  }

  /**
   * Clean up and remove the effect
   */
  destroy() {
    this._destroyed = true;
    this.stop();

    if (typeof window !== 'undefined') window.removeEventListener('resize', this._onResize);
    if (this._ro) {
      this._ro.disconnect();
      this._ro = null;
    }
    if (this._io) {
      this._io.disconnect();
      this._io = null;
    }
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function' && this._onVisibility) {
      document.removeEventListener('visibilitychange', this._onVisibility);
      this._onVisibility = null;
    }
    if (this._mql) {
      if (this._mql.removeEventListener) this._mql.removeEventListener('change', this._onMql);
      else if (this._mql.removeListener) this._mql.removeListener(this._onMql);
      this._mql = null;
      this._onMql = null;
    }
    if (this._resizeRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._resizeRaf);
      this._resizeRaf = 0;
    }
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
    if (this._restorePosition && this.options.container) {
      this.options.container.style.position = '';
      this._restorePosition = false;
    }

    this.canvas = null;
    this.ctx = null;
    this._sprites = [];
    this._items = [];
    this._imgs = {};
    this._x = this._y = this._v = this._d = this._sp = this._rot = this._vr = null;
    this.count = 0;
    this.width = this.height = 0;
    this._dpr = 0;
    return this;
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  _configure() {
    const o = this.options;
    const dir = resolveDirection(o.direction);
    const hasArt = asList(o.symbols).length > 0 || asList(o.images).length > 0;
    const range = clampSizeRange(toRange(o.size, hasArt ? [12, 24] : [2, 8]));
    const steps = range[0] === range[1] ? 1 : clamp(Math.floor(safeNum(o.sizeSteps, 6, 'sizeSteps', 1, 12)), 1, 12);
    const rawFps = safeNum(o.maxFps, 60, 'maxFps');
    const maxFps = rawFps === 0 ? 0 : Math.max(1, rawFps);   // 0 = uncapped

    this._cfg = {
      classic: dir.classic,
      ux: dir.ux,
      uy: dir.uy,
      min: range[0],
      max: range[1],
      steps,
      margin: Math.max(10, Math.ceil(range[1] / 2) + 2),
      minFrame: maxFps > 0 ? 1000 / maxFps : 0,
      alpha: safeNum(o.opacity, hasArt ? 1 : 0.8, 'opacity', 0, 1),
      speed: Math.max(0, safeNum(o.speed, 1, 'speed')),
      sway: safeNum(o.sway, 0.5, 'sway'),
      rotate: !!o.rotation,
      spin: typeof o.rotation === 'number' ? o.rotation : 1
    };
  }

  _resolveDpr() {
    const pr = this.options.pixelRatio;
    const raw = pr === 'auto' ? Math.min(window.devicePixelRatio || 1, 2) : num(pr, 1);
    return clamp(raw, 0.25, 4);
  }

  _resize(force) {
    if (!this.canvas) return;
    const container = this.options.container;
    const w = this._full
      ? document.documentElement.clientWidth || window.innerWidth
      : container.clientWidth;
    const h = this._full ? window.innerHeight : container.clientHeight;
    const dpr = this._resolveDpr();

    if (!force && w === this.width && h === this.height && dpr === this._dpr) return;

    const ow = this.width;
    const oh = this.height;
    const dprChanged = dpr !== this._dpr;

    this.width = w;
    this.height = h;
    this._dpr = dpr;

    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (ow && oh && this._x) {
      const fx = w / ow;
      const fy = h / oh;
      for (let i = 0; i < this.count; i++) {
        this._x[i] *= fx;
        this._y[i] *= fy;
      }
    }

    if (dprChanged || !this._sprites.length) this._buildSprites();
    if (!this.isRunning) this._render();
  }

  _makeItems() {
    const o = this.options;
    const colors = o.color ? asList(o.color) : [o.isDark ? SNOW_ON_DARK : SNOW_ON_LIGHT];
    const items = [];

    const seen = new Set();
    const seenRaw = new Set();
    asList(o.images).forEach((src) => {
      try {
        if (typeof src === 'string') {
          // Per-entry byte cap: cleaning a URL costs three regex passes over
          // its full length, so a megabyte-long string is a main-thread stall
          // multiplier, not a legitimate image URL. The cap counts UTF-8
          // bytes (64 KB, as documented); the cheap code-unit pre-check
          // rejects oversized strings before the byte loop ever runs.
          if (src.length > MAX_IMAGE_SRC_LENGTH || utf8ByteLength(src) > MAX_IMAGE_SRC_LENGTH) {
            console.warn('[SnowEffect] image src of ' + src.length +
              ' characters exceeds the cap of ' + MAX_IMAGE_SRC_LENGTH +
              ' UTF-8 bytes; skipping (pass an <img> element for oversized inline data).');
            return;
          }
          // Dedupe the raw string BEFORE cleaning: 64 references to one URL
          // must pay for (at most) one cleaning pass.
          if (seenRaw.has(src)) return;
          seenRaw.add(src);
          const clean = normalizeImageSrc(src);
          if (clean === null) {
            console.warn('[SnowEffect] Blocked image src "' + src + '" (scheme not allowed); skipping.');
            return;
          }
          if (seen.has(clean)) return;   // one sprite set per unique URL
          seen.add(clean);
          items.push({ type: 'image', src: clean });
        } else {
          if (seen.has(src)) return;     // …and per unique element / canvas
          seen.add(src);
          items.push({ type: 'image', src });
        }
      } catch (err) {
        console.warn('[SnowEffect] Skipping an unusable image entry: ' + safeErrMsg(err));
      }
    });
    asList(o.symbols).forEach((text) => {
      try {
        items.push({ type: 'text', text: String(text) });
      } catch (err) {
        console.warn('[SnowEffect] Skipping an unusable symbol entry: ' + safeErrMsg(err));
      }
    });

    if (!items.length) {
      let shapes = asList(o.shape || 'circle');
      if (shapes.length === 1 && colors.length > 1) shapes = colors.map(() => shapes[0]);
      shapes.forEach((shape) => items.push({ type: 'shape', shape }));
    }
    items.forEach((it, i) => {
      it.color = colors[i % colors.length];
    });
    return items;
  }

  _buildSprites() {
    const { min, max, steps } = this._cfg;
    const items = this._makeItems();

    // Bound the TOTAL number of offscreen sprite canvases (items × steps)
    // AND the total pixel area they cover (Σ w·h over every canvas).
    // MAX_SPRITE_PX bounds each canvas; these two bounds together cap the
    // RGBA backing any options object can demand at ≈256 MB, because the
    // count cap alone still allowed 2048 × 512² px ≈ 2.1 GB.
    const dpr = this._dpr || 1;
    let perItemPx = 0;
    for (let b = 0; b < steps; b++) {
      const size = min + ((b + 0.5) / steps) * (max - min);
      const px = Math.min(MAX_SPRITE_PX, Math.max(1, Math.ceil(size * dpr)));
      perItemPx += px * px;
    }
    const maxByCount = Math.max(1, Math.floor(MAX_SPRITES / steps));
    const maxByPixels = perItemPx > 0
      ? Math.max(1, Math.floor(MAX_SPRITE_PIXELS / perItemPx))
      : maxByCount;
    const maxItems = Math.min(maxByCount, maxByPixels);
    if (items.length > maxByCount) {
      console.warn('[SnowEffect] ' + (items.length * steps) + ' sprites requested ' +
        '(items × sizeSteps) exceeds the cap of ' + MAX_SPRITES + '; items truncated.');
    }
    if (items.length > maxByPixels) {
      console.warn('[SnowEffect] Total sprite area exceeds the budget: ' + items.length +
        ' item types × ~' + (perItemPx / 1048576).toFixed(1) + ' MPx of sprites each is beyond ' +
        'the ' + (MAX_SPRITE_PIXELS / 1048576) + ' MPx per-instance budget; items truncated to ' +
        maxByPixels + '. Reduce size, sizeSteps or pixelRatio to keep more item types.');
    }
    // Truncating _items itself keeps every sprite index valid: particles are
    // only assigned to item types that actually have sprites.
    this._items = items.length > maxItems ? items.slice(0, maxItems) : items;

    const sprites = [];
    for (let i = 0; i < this._items.length; i++) {
      let itemFailed = false;
      for (let b = 0; b < steps; b++) {
        const size = min + ((b + 0.5) / steps) * (max - min);
        try {
          sprites.push(this._makeSprite(this._items[i], size));
        } catch (err) {
          // A hostile entry (e.g. an object with a throwing naturalWidth
          // getter) must not crash init(); null sprites are skipped at
          // render time.
          if (!itemFailed) {
            itemFailed = true;
            console.warn('[SnowEffect] Skipping an item whose sprite could not be built: ' +
              safeErrMsg(err));
          }
          sprites.push(null);
        }
      }
    }
    this._sprites = sprites;
  }

  _getImage(src) {
    let img = src;
    if (typeof src === 'string') {
      const clean = normalizeImageSrc(src);
      if (clean === null) return null; // rejected upstream too; belt & braces
      img = this._imgs[clean];
      if (!img) {
        img = new Image();
        img.onerror = () => console.warn('[SnowEffect] Could not load image: ' + clean);
        img.src = clean;
        this._imgs[clean] = img;
      }
    }
    if (!img) return null;
    if (img.complete === false || img.naturalWidth === 0) {
      if (img.addEventListener && !img._snowWatch) {
        img._snowWatch = true;
        img.addEventListener('load', () => this.refresh(), { once: true });
      }
      return null;
    }
    return img;
  }

  _makeSprite(item, sizeCss) {
    const dpr = this._dpr || 1;
    let px = Math.max(1, Math.ceil(sizeCss * dpr));
    if (px > MAX_SPRITE_PX) {
      px = MAX_SPRITE_PX;
      console.warn('[SnowEffect] Sprite size clamped to ' + MAX_SPRITE_PX + 'px per axis.');
    }
    const half = px / 2;
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const g = c.getContext('2d');
    if (!g) return null;   // null sprites are skipped by _render
    g.fillStyle = item.color;

    if (item.type === 'shape') {
      g.beginPath();
      if (item.shape === 'square') {
        g.rect(0, 0, px, px);
      } else if (item.shape === 'diamond') {
        g.moveTo(half, 0);
        g.lineTo(px, half);
        g.lineTo(half, px);
        g.lineTo(0, half);
        g.closePath();
      } else if (item.shape === 'star') {
        for (let k = 0; k < 10; k++) {
          const rad = k % 2 === 0 ? half : half * 0.45;
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          const x = half + Math.cos(a) * rad;
          const y = half + Math.sin(a) * rad;
          if (k) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.closePath();
      } else {
        g.arc(half, half, half, 0, TAU);
      }
      g.fill();
    } else if (item.type === 'text') {
      g.font = Math.max(1, Math.round(px * 0.8)) + 'px ' + this.options.fontFamily;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(item.text, half, half + px * 0.04);
    } else {
      const img = this._getImage(item.src);
      if (!img) return null;
      const iw = img.naturalWidth || img.videoWidth || img.width;
      const ih = img.naturalHeight || img.videoHeight || img.height;
      if (!iw || !ih) return null;
      const scale = Math.min(px / iw, px / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      g.drawImage(img, (px - dw) / 2, (px - dh) / 2, dw, dh);
    }

    const w = px / dpr;
    return { c, w, h: w / 2 };
  }

  _initParticles() {
    const n = safeCount(this.options.particleCount, 0);
    const { steps, rotate, spin } = this._cfg;
    const items = Math.max(1, this._items.length);

    /* If the count changed but nothing else structural did (the common case
       when dragging a count slider), grow or shrink the existing arrays in
       place instead of throwing away and re-randomising every flake. This
       removes the visible "respawn flash" and the per-tick reallocation. */
    const prev = this.count;
    const sameShape = this._x && this._x.length === prev &&
      this._v && this._v.length === prev;
    const onlyCountChanged = sameShape &&
      this._lastInitItems === items && this._lastInitSteps === steps &&
      this._lastInitRotate === rotate;

    this.count = n;
    if (onlyCountChanged && n !== prev) {
      this._x = this._resizeArr(this._x, n, (i) => Math.random() * this.width);
      this._y = this._resizeArr(this._y, n, (i) => Math.random() * this.height);
      this._v = this._resizeArr(this._v, n, (i) => 1 + 3 * Math.random());
      this._d = this._resizeArr(this._d, n, (i) => Math.random() * TAU);
      this._sp = this._resizeArrUint16(this._sp, n, () => {
        const t = Math.random();
        return ((Math.random() * items) | 0) * steps + Math.min(steps - 1, (t * steps) | 0);
      });
      if (rotate) {
        this._rot = this._rot ? this._rot : new Float32Array(n);
        this._vr = this._vr ? this._vr : new Float32Array(n);
        this._rot = this._resizeArr(this._rot, n, (i) => Math.random() * TAU);
        this._vr = this._resizeArr(this._vr, n, (i) => (Math.random() - 0.5) * 0.08 * spin);
      } else {
        this._rot = this._vr = null;
      }
    } else {
      this._x = new Float32Array(n);
      this._y = new Float32Array(n);
      this._v = new Float32Array(n); // speed class 1..4 (bigger = faster, like the original radius)
      this._d = new Float32Array(n); // phase
      this._sp = new Uint16Array(n); // sprite index
      this._rot = rotate ? new Float32Array(n) : null;
      this._vr = rotate ? new Float32Array(n) : null;

      for (let i = 0; i < n; i++) {
        const t = Math.random();
        this._x[i] = Math.random() * this.width;
        this._y[i] = Math.random() * this.height;
        this._v[i] = 1 + 3 * t;
        this._d[i] = Math.random() * TAU;
        this._sp[i] = ((Math.random() * items) | 0) * steps + Math.min(steps - 1, (t * steps) | 0);
        if (rotate) {
          this._rot[i] = Math.random() * TAU;
          this._vr[i] = (Math.random() - 0.5) * 0.08 * spin;
        }
      }
    }
    this._lastInitItems = items;
    this._lastInitSteps = steps;
    this._lastInitRotate = rotate;
  }

  /** Grow/shrink a Float32Array, keeping existing values and seeding new slots. */
  _resizeArr(arr, n, seed) {
    if (arr.length === n) return arr;
    const out = new Float32Array(n);
    const copy = Math.min(arr.length, n);
    for (let i = 0; i < copy; i++) out[i] = arr[i];
    for (let i = copy; i < n; i++) out[i] = seed(i);
    return out;
  }

  /** Grow/shrink a Uint16Array, keeping existing values and seeding new slots. */
  _resizeArrUint16(arr, n, seed) {
    if (arr && arr.length === n) return arr;
    const out = new Uint16Array(n);
    const copy = arr ? Math.min(arr.length, n) : 0;
    for (let i = 0; i < copy; i++) out[i] = arr[i];
    for (let i = copy; i < n; i++) out[i] = seed(i);
    return out;
  }

  /**
   * Advance the simulation. `k` = elapsed time in 60fps-frame units.
   */
  _step(k) {
    const n = this.count;
    if (!n || !this._x) return;

    const cfg = this._cfg;
    const w = this.width;
    const h = this.height;
    const m = cfg.margin;
    const x = this._x;
    const y = this._y;
    const v = this._v;
    const d = this._d;

    this.angle += 0.01 * k;
    const a = this.angle;
    const sinA = Math.sin(a);
    const sp = cfg.speed * k;
    const across = sinA * cfg.sway * sp;

    if (cfg.classic) {
      // Original flow: fall straight down, sway sideways, 2/3 respawn on top, 1/3 from the sides.
      for (let i = 0; i < n; i++) {
        y[i] += (Math.cos(a + d[i]) + 1 + v[i] * 0.5) * sp;
        x[i] += across;

        if (x[i] > w + m || x[i] < -m || y[i] > h) {
          if (i % 3 > 0) {
            x[i] = Math.random() * w;
            y[i] = -m;
          } else {
            y[i] = Math.random() * h;
            x[i] = sinA > 0 ? -m : w + m;
          }
        }
      }
    } else {
      const ux = cfg.ux;
      const uy = cfg.uy;
      const px = -uy; // perpendicular (sway axis)
      const py = ux;
      const ax = Math.abs(ux);
      const ay = Math.abs(uy);
      const pHorizontalEdge = (ay * w) / (ay * w + ax * h); // chance to re-enter via top/bottom edge

      for (let i = 0; i < n; i++) {
        const along = (Math.cos(a + d[i]) + 1 + v[i] * 0.5) * sp;
        x[i] += ux * along + px * across;
        y[i] += uy * along + py * across;

        if (x[i] > w + m || x[i] < -m || y[i] > h + m || y[i] < -m) {
          if (Math.random() < pHorizontalEdge) {
            x[i] = Math.random() * w;
            y[i] = uy > 0 ? -m : h + m;
          } else {
            y[i] = Math.random() * h;
            x[i] = ux > 0 ? -m : w + m;
          }
        }
      }
    }

    if (cfg.rotate) {
      const rot = this._rot;
      const vr = this._vr;
      for (let i = 0; i < n; i++) rot[i] += vr[i] * k;
    }
  }

  _render() {
    const ctx = this.ctx;
    if (!ctx || !this._x) return;

    ctx.clearRect(0, 0, this.width, this.height);
    ctx.globalAlpha = this._cfg.alpha;

    const n = this.count;
    const x = this._x;
    const y = this._y;
    const spr = this._sp;
    const sprites = this._sprites;

    if (!this._cfg.rotate) {
      for (let i = 0; i < n; i++) {
        const s = sprites[spr[i]];
        if (s) ctx.drawImage(s.c, x[i] - s.h, y[i] - s.h, s.w, s.w);
      }
    } else {
      const dpr = this._dpr;
      const rot = this._rot;
      for (let i = 0; i < n; i++) {
        const s = sprites[spr[i]];
        if (!s) continue;
        const cos = Math.cos(rot[i]) * dpr;
        const sin = Math.sin(rot[i]) * dpr;
        ctx.setTransform(cos, sin, -sin, cos, x[i] * dpr, y[i] * dpr);
        ctx.drawImage(s.c, -s.h, -s.h, s.w, s.w);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
}

  return SnowEffect;
}));
