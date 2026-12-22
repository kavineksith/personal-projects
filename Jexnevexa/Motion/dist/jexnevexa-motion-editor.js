/*!
 * JexMotion Editor v2.0.6 — dev-only design panel for JexMotion.js scenes
 * Configure live, measure the effect, export the config. Dev-only by design.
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
    window.JexMotionEditor = lib;
  } else if (root) {
    root.JexMotionEditor = root.JexMotionEditor || lib;
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

/*!
 * JexMotion Editor v2.0.6 — ESM source
 * A drop-in design panel for JexMotion.js scenes. Tune every option live, watch
 * the effect in real time, measure performance, and export the config that
 * produced it.
 *
 * DESIGN GOALS
 *  - Drop into any HTML file alongside the engine: one <script> + one call.
 *  - Configure the user's own styles: presets, count, speed, flow, wind,
 *    colors, palette, custom SVG elements, renderer, performance.
 *  - Measure the effect: live HUD of fps, particle count, renderer, wind
 *    heading/strength and adaptive-quality scale.
 *  - Dev-only by design. The editor NEVER mounts in production unless it is
 *    explicitly and deliberately enabled. See `devMode` and `enabled`.
 *  - Security-first: opt-in activation, environment gating, no eval, no
 *    innerHTML of untrusted content, no network, validated config, scoped CSS.
 *
 * Copyright (c) 2026 Kavin Eksith
 * License: MIT (see LICENSE)
 *
 * Run `node scripts/build.mjs` to produce the UMD bundle
 * `dist/jexnevexa-motion-editor.js` that works as <script>, CommonJS and AMD.
 */

/* ==========================================================================
 *  Section 1 — environment + security helpers
 *
 *  The editor is a development tool. It must not run in production. Three
 *  independent gates must all pass before any UI is built:
 *
 *    1. `enabled` — caller passes `enabled: true` explicitly (default false).
 *    2. `devMode` — the runtime environment is recognised as development.
 *    3. the host page has a DOM (browser, not SSR).
 *
 *  If any gate fails, `create()` returns an inert stub with a `destroy()`
 *  no-op and logs a single, clear console message. No UI, no listeners, no
 *  DOM writes. The engine itself is unaffected.
 * ======================================================================== */

const EDITOR_VERSION = '2.0.6';

/** Dev-only query-param and global flag names (defence in depth). */
const DEV_QUERY = 'jex-motion-dev';
const DEV_GLOBAL = '__JEXMOTION_DEV__';

/**
 * Recognised development hostnames. A real production domain never matches.
 * `localhost`, the loopback IPs, the IPv6 loopback, and `.local` mDNS names
 * are treated as dev. `file:` pages (opened straight from disk) are dev too.
 */
const DEV_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

function isDevHost(loc) {
  if (!loc) return false;
  if (loc.protocol === 'file:') return true;
  const host = loc.hostname || '';
  if (DEV_HOSTS.has(host)) return true;
  if (host.endsWith('.local')) return true;
  // Vite/Webpack dev-server ports on a real hostname are still dev.
  if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return true;
  return false;
}

function hasDevQuery(loc) {
  if (!loc || !loc.search) return false;
  try {
    const sp = new URLSearchParams(loc.search);
    const v = sp.get(DEV_QUERY);
    return v === '1' || v === 'true' || v === '';
  } catch (e) { return false; }
}

function hasDevGlobal(g) {
  try { return g && g[DEV_GLOBAL] === true; } catch (e) { return false; }
}

/**
 * Resolve the dev-mode decision from the `devMode` option:
 *   'auto' (default) — dev if hostname is local, OR ?jex-motion-dev is present,
 *                      OR window.__JEXMOTION_DEV__ is true, OR Node is running
 *                      with NODE_ENV=development.
 *   true              — force dev (caller knows best; still needs `enabled`).
 *   false             — force production (editor stays inert even on localhost).
 *
 * Note: the `import.meta.env.DEV` bundler hint is intentionally NOT probed.
 * The editor ships as a UMD bundle (loaded via <script> and require()), and a
 * bare `import.meta` reference is a SyntaxError under CommonJS, so it would
 * break the CJS build. The four signals above already cover every realistic
 * development environment; a bundler dev flag can be surfaced by setting
 * `window.__JEXMOTION_DEV__ = true` in the bundler's define/config.
 */
function resolveDevMode(devMode, loc, g) {
  if (devMode === true) return true;
  if (devMode === false) return false;
  if (hasDevGlobal(g)) return true;
  if (hasDevQuery(loc)) return true;
  if (isDevHost(loc)) return true;
  try {
    if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'development') return true;
  } catch (e) { /* process is undefined in browsers */ }
  return false;
}

/**
 * Validate a single option value against a spec. Numbers are clamped to their
 * range; strings are trimmed and length-capped; booleans are coerced. Unknown
 * keys are dropped. This is the boundary between untrusted caller input and
 * the scene's `set()` patch — nothing the editor forwards to the engine can
 * be out of range or of the wrong type.
 */
function validate(spec, value) {
  if (spec.type === 'number') {
    const n = typeof value === 'number' ? value : parseFloat(value);
    if (!Number.isFinite(n)) return spec.default;
    return Math.max(spec.min, Math.min(spec.max, n));
  }
  if (spec.type === 'boolean') return !!value;
  if (spec.type === 'string') {
    const s = typeof value === 'string' ? value : String(value == null ? '' : value);
    return s.slice(0, spec.maxLen || 4096);
  }
  if (spec.type === 'select') {
    return spec.options.indexOf(value) !== -1 ? value : spec.default;
  }
  return spec.default;
}

/* ==========================================================================
 *  Section 2 — control specifications (the source of truth for the UI)
 *
 *  Every slider/select/switch is declared here with its id, label, the dotted
 *  patch path it maps to on the scene, its type, range and format. The UI is
 *  generated from this table so there is exactly one place to add a control.
 * ======================================================================== */

const PRESET_NAMES = ['sakura', 'summer', 'autumn', 'winter'];

const SPECS = {
  count:    { id: 'count',    label: 'Density',       path: 'count',             type: 'number', min: 0,   max: 400, step: 1,    default: 120, format: (v) => String(Math.round(v)) },
  speed:    { id: 'speed',    label: 'Fall speed',    path: 'speed.global',      type: 'number', min: 0,   max: 3,   step: 0.05, default: 1,   format: (v) => v.toFixed(2) + '×' },
  sway:     { id: 'sway',     label: 'Flutter',       path: 'flow.sway',         type: 'number', min: 0,   max: 2,   step: 0.05, default: 1,   format: (v) => v.toFixed(2) + '×' },
  tumble:   { id: 'tumble',   label: 'Tumble',        path: 'flow.tumble',       type: 'number', min: 0,   max: 2,   step: 0.05, default: 1,   format: (v) => v.toFixed(2) + '×' },
  wind:     { id: 'wind',     label: 'Strength',      path: 'wind.strength',     type: 'number', min: 0,   max: 90,  step: 1,    default: 24,  format: (v) => String(Math.round(v)) },
  gust:     { id: 'gust',     label: 'Gustiness',     path: 'wind.gust',         type: 'number', min: 0,   max: 1,   step: 0.01, default: 0.6, format: (v) => v.toFixed(2) },
  wander:   { id: 'wander',   label: 'Dir. wander',   path: 'wind.wander',       type: 'number', min: 0,   max: 1,   step: 0.01, default: 0.65,format: (v) => v.toFixed(2) },
  hue:      { id: 'hue',      label: 'Hue shift',     path: 'color.hue',         type: 'number', min: -180,max: 180, step: 1,    default: 0,   format: (v) => Math.round(v) + '°' },
  sat:      { id: 'sat',      label: 'Saturation',    path: 'color.saturation',  type: 'number', min: 0,   max: 2,   step: 0.02, default: 1,   format: (v) => v.toFixed(2) },
  bright:   { id: 'bright',   label: 'Brightness',    path: 'color.brightness',  type: 'number', min: 0.2, max: 1.6, step: 0.02, default: 1,   format: (v) => v.toFixed(2) },
  minfps:   { id: 'minfps',   label: 'Min FPS floor', path: 'performance.minFPS',type: 'number', min: 15,  max: 50,  step: 1,    default: 18,  format: (v) => String(Math.round(v)) },
  dpr:      { id: 'dpr',      label: 'DPR cap',       path: 'performance.dprMax',type: 'number', min: 1,   max: 3,   step: 0.5,  default: 2,   format: (v) => v.toFixed(1) },
};

const SELECTS = {
  renderer: { id: 'renderer', label: 'Renderer', path: 'renderer', type: 'select', options: ['auto', 'dom', 'canvas'], default: 'auto' },
  reduced:  { id: 'reduced',  label: 'Reduced motion', path: 'performance.reducedMotion', type: 'select', options: ['freeze', 'dim', 'ignore'], default: 'freeze' },
};

const SWITCHES = {
  adaptive: { id: 'adaptive', label: 'Adaptive quality', path: 'performance.adaptive', type: 'boolean', default: true },
  bg:       { id: 'bg',       label: 'Background layer', path: 'layers.background.enabled', type: 'boolean', default: true },
};

/* ==========================================================================
 *  Section 3 — inlined, scoped stylesheet
 *
 *  Every rule is prefixed with `.jexnevexa-motion-editor` so the editor never clashes
 *  with the host page's own styles. The layout fixes the original playground
 *  dock's alignment and gap problems:
 *
 *   - panels use `align-items: start` so groups keep their natural height
 *     instead of stretching to the tallest in their row (no more gaps);
 *   - control rows use a two-column grid (label | value) so values always
 *     align regardless of label length;
 *   - groups, controls and the panel itself share one consistent gap token;
 *   - no inline styles anywhere — every visual is a class;
 *   - responsive: the panel collapses to a single column under 640px.
 * ======================================================================== */

const EDITOR_CSS = `
.jexnevexa-motion-editor{--ze-bg:rgba(24,18,32,.78);--ze-fg:#f5f1fa;--ze-mute:rgba(245,241,250,.62);--ze-accent:#ffb7c9;--ze-accent-2:#c9357f;--ze-line:rgba(255,255,255,.12);--ze-panel:rgba(255,255,255,.06);--ze-radius:14px;--ze-gap:12px;--ze-font:"Inter","Segoe UI",system-ui,-apple-system,sans-serif;--ze-mono:"JetBrains Mono","Cascadia Code",Consolas,monospace;position:fixed;z-index:2147483000;left:50%;bottom:16px;transform:translateX(-50%);width:min(880px,calc(100vw - 24px));max-height:min(78vh,640px);display:flex;flex-direction:column;background:var(--ze-bg);color:var(--ze-fg);font-family:var(--ze-font);font-size:13px;line-height:1.5;border-radius:var(--ze-radius);border:1px solid var(--ze-line);box-shadow:0 18px 48px -18px rgba(0,0,0,.55);backdrop-filter:blur(18px) saturate(1.3);-webkit-backdrop-filter:blur(18px) saturate(1.3);user-select:none}
.jexnevexa-motion-editor--collapsed{max-height:none}
.jexnevexa-motion-editor--right{left:auto;right:16px;bottom:16px;transform:none;width:min(360px,calc(100vw - 24px))}
.jexnevexa-motion-editor *{box-sizing:border-box}
.jexnevexa-motion-editor__bar{display:flex;align-items:center;gap:10px;padding:10px 14px;cursor:pointer;flex:none}
.jexnevexa-motion-editor__dot{width:8px;height:8px;border-radius:50%;background:#3fa66a;box-shadow:0 0 0 3px rgba(63,166,106,.25);flex:none}
.jexnevexa-motion-editor__dot--dev{background:var(--ze-accent-2);box-shadow:0 0 0 3px rgba(201,53,127,.25)}
.jexnevexa-motion-editor__title{font-weight:700;letter-spacing:.01em}
.jexnevexa-motion-editor__env{font-size:11px;color:var(--ze-mute);font-family:var(--ze-mono);padding:2px 8px;border:1px solid var(--ze-line);border-radius:999px;flex:none}
.jexnevexa-motion-editor__spacer{flex:1}
.jexnevexa-motion-editor__chev{transition:transform .2s ease;opacity:.6;flex:none;font-size:12px}
.jexnevexa-motion-editor--collapsed .jexnevexa-motion-editor__chev{transform:rotate(180deg)}
.jexnevexa-motion-editor__body{display:none;flex-direction:column;min-height:0;flex:1}
.jexnevexa-motion-editor--open .jexnevexa-motion-editor__body{display:flex}
.jexnevexa-motion-editor__tabs{display:flex;gap:2px;padding:0 10px;border-top:1px solid var(--ze-line);overflow-x:auto;scrollbar-width:none;flex:none}
.jexnevexa-motion-editor__tabs::-webkit-scrollbar{display:none}
.jexnevexa-motion-editor__tab{appearance:none;background:none;border:none;color:var(--ze-mute);font:inherit;font-weight:600;font-size:12.5px;padding:9px 12px;cursor:pointer;border-bottom:2px solid transparent;white-space:nowrap;transition:color .15s ease,border-color .15s ease}
.jexnevexa-motion-editor__tab:hover{color:var(--ze-fg)}
.jexnevexa-motion-editor__tab--active{color:#fff;border-bottom-color:var(--ze-accent)}
.jexnevexa-motion-editor__panels{padding:12px;overflow-y:auto;flex:1;scrollbar-width:thin}
.jexnevexa-motion-editor__panel{display:none}
.jexnevexa-motion-editor__panel--active{display:block}
.jexnevexa-motion-editor__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr));gap:var(--ze-gap);align-items:start}
.jexnevexa-motion-editor__group{display:flex;flex-direction:column;gap:10px;padding:12px;background:var(--ze-panel);border-radius:10px;border:1px solid var(--ze-line)}
.jexnevexa-motion-editor__group--full{grid-column:1/-1}
.jexnevexa-motion-editor__group-title{font-size:10.5px;text-transform:uppercase;letter-spacing:.12em;font-weight:700;color:var(--ze-mute);flex:none}
.jexnevexa-motion-editor__row{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:baseline}
.jexnevexa-motion-editor__label{font-weight:600;font-size:12.5px;color:var(--ze-fg)}
.jexnevexa-motion-editor__value{font-family:var(--ze-mono);font-size:11.5px;color:var(--ze-accent);font-variant-numeric:tabular-nums;text-align:right;min-width:3ch}
.jexnevexa-motion-editor__field{display:block;width:100%;font:inherit;font-size:12.5px;color:var(--ze-fg);background:rgba(255,255,255,.08);border:1px solid var(--ze-line);border-radius:8px;padding:7px 9px;outline:none}
.jexnevexa-motion-editor__field:focus-visible{border-color:var(--ze-accent);box-shadow:0 0 0 2px rgba(255,183,201,.3)}
.jexnevexa-motion-editor__field--area{font-family:var(--ze-mono);font-size:11.5px;min-height:84px;resize:vertical;white-space:pre}
.jexnevexa-motion-editor__select option{color:#1a1320}
.jexnevexa-motion-editor__range{-webkit-appearance:none;appearance:none;width:100%;height:20px;background:none;cursor:pointer;flex:none}
.jexnevexa-motion-editor__range::-webkit-slider-runnable-track{height:4px;border-radius:3px;background:rgba(255,255,255,.2)}
.jexnevexa-motion-editor__range::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;margin-top:-5px;border-radius:50%;background:var(--ze-accent);border:2px solid #241b2e;box-shadow:0 0 0 3px rgba(255,183,201,.2)}
.jexnevexa-motion-editor__range::-moz-range-track{height:4px;border-radius:3px;background:rgba(255,255,255,.2)}
.jexnevexa-motion-editor__range::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:var(--ze-accent);border:2px solid #241b2e}
.jexnevexa-motion-editor__switch{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;font-size:12.5px;font-weight:600;cursor:pointer}
.jexnevexa-motion-editor__switch input{position:absolute;opacity:0;width:0;height:0;pointer-events:none}
.jexnevexa-motion-editor__track{width:32px;height:18px;border-radius:999px;background:rgba(255,255,255,.18);position:relative;transition:background .2s ease}
.jexnevexa-motion-editor__track::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:transform .2s ease}
.jexnevexa-motion-editor__switch input:checked+.jexnevexa-motion-editor__track{background:var(--ze-accent-2)}
.jexnevexa-motion-editor__switch input:checked+.jexnevexa-motion-editor__track::after{transform:translateX(14px)}
.jexnevexa-motion-editor__seasons{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,140px),1fr));gap:8px;align-items:start}
.jexnevexa-motion-editor__season{appearance:none;border:1px solid var(--ze-line);background:rgba(255,255,255,.05);border-radius:10px;padding:10px;color:inherit;font:inherit;font-weight:600;font-size:12px;text-align:left;cursor:pointer;transition:transform .12s ease,border-color .12s ease,background .12s ease;display:flex;flex-direction:column;gap:2px}
.jexnevexa-motion-editor__season small{font-weight:400;opacity:.6;font-size:10.5px}
.jexnevexa-motion-editor__season:hover{transform:translateY(-1px);background:rgba(255,255,255,.09)}
.jexnevexa-motion-editor__season--active{border-color:var(--ze-accent);background:rgba(255,183,201,.14)}
.jexnevexa-motion-editor__btnrow{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.jexnevexa-motion-editor__btn{appearance:none;border:1px solid transparent;border-radius:999px;padding:8px 14px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;transition:transform .12s ease,background .15s ease;flex:none}
.jexnevexa-motion-editor__btn--primary{background:var(--ze-accent-2);color:#fff;border-color:var(--ze-accent-2)}
.jexnevexa-motion-editor__btn--primary:hover{transform:translateY(-1px)}
.jexnevexa-motion-editor__btn--ghost{background:rgba(255,255,255,.08);color:var(--ze-fg);border-color:var(--ze-line)}
.jexnevexa-motion-editor__btn--ghost:hover{background:rgba(255,255,255,.14)}
.jexnevexa-motion-editor__btn--sm{padding:6px 11px;font-size:11.5px}
.jexnevexa-motion-editor__file{position:relative;overflow:hidden}
.jexnevexa-motion-editor__file input{position:absolute;inset:0;opacity:0;cursor:pointer;font-size:0}
.jexnevexa-motion-editor__dial{display:flex;flex-direction:column;align-items:center;gap:8px;touch-action:none}
.jexnevexa-motion-editor__dial-face{position:relative;width:108px;height:108px;border-radius:50%;background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.09),rgba(255,255,255,.03) 70%),repeating-conic-gradient(rgba(255,255,255,.07) 0 1.2deg,transparent 1.2deg 30deg);border:1px solid var(--ze-line);cursor:grab}
.jexnevexa-motion-editor__dial-face:active{cursor:grabbing}
.jexnevexa-motion-editor__dial-face::after{content:"";position:absolute;top:50%;left:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:rgba(255,255,255,.85);box-shadow:0 0 8px rgba(255,183,201,.9)}
.jexnevexa-motion-editor__needle{position:absolute;inset:0;pointer-events:none}
.jexnevexa-motion-editor__needle::before{content:"";position:absolute;left:50%;top:8px;bottom:50%;width:3px;margin-left:-1.5px;border-radius:3px;background:linear-gradient(180deg,var(--ze-accent),transparent);box-shadow:0 0 10px rgba(255,183,201,.7);transform-origin:50% calc(200%/3)}
.jexnevexa-motion-editor__mark{position:absolute;font-size:9.5px;font-weight:700;color:var(--ze-mute)}
.jexnevexa-motion-editor__mark--n{top:6px;left:50%;transform:translateX(-50%)}
.jexnevexa-motion-editor__mark--e{right:8px;top:50%;transform:translateY(-50%)}
.jexnevexa-motion-editor__mark--s{bottom:6px;left:50%;transform:translateX(-50%)}
.jexnevexa-motion-editor__mark--w{left:8px;top:50%;transform:translateY(-50%)}
.jexnevexa-motion-editor__dial-auto{appearance:none;border:1px solid var(--ze-line);background:rgba(255,255,255,.08);color:var(--ze-fg);font:inherit;font-size:11px;font-weight:600;padding:5px 11px;border-radius:999px;cursor:pointer}
.jexnevexa-motion-editor__dial-auto--on{background:var(--ze-accent-2);border-color:var(--ze-accent-2)}
.jexnevexa-motion-editor__swatches{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.jexnevexa-motion-editor__swatch{width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.7);position:relative;overflow:hidden;flex:none}
.jexnevexa-motion-editor__swatch input{position:absolute;inset:0;width:100%;height:100%;border:none;cursor:pointer;opacity:0}
.jexnevexa-motion-editor__hud{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,90px),1fr));gap:8px;align-items:start}
.jexnevexa-motion-editor__stat{background:var(--ze-panel);border:1px solid var(--ze-line);border-radius:8px;padding:7px 9px}
.jexnevexa-motion-editor__stat-k{font-size:9.5px;text-transform:uppercase;letter-spacing:.1em;color:var(--ze-mute);font-weight:700}
.jexnevexa-motion-editor__stat-v{font-family:var(--ze-mono);font-size:14px;font-weight:700;color:var(--ze-accent);font-variant-numeric:tabular-nums;margin-top:1px}
.jexnevexa-motion-editor__note{margin:0;font-size:11px;color:var(--ze-mute);line-height:1.5}
.jexnevexa-motion-editor__code{font-family:var(--ze-mono);font-size:11px;background:rgba(0,0,0,.32);border:1px solid var(--ze-line);border-radius:8px;padding:8px 10px;white-space:pre-wrap;word-break:break-word;max-height:120px;overflow:auto}
.jexnevexa-motion-editor__badge{display:inline-block;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:.04em}
.jexnevexa-motion-editor__badge--ok{background:rgba(63,166,106,.25);color:#7ed99b}
.jexnevexa-motion-editor__badge--off{background:rgba(224,161,58,.22);color:#f0c674}
@media (max-width:640px){.jexnevexa-motion-editor{width:calc(100vw - 16px);max-height:70vh;bottom:8px}.jexnevexa-motion-editor--right{width:calc(100vw - 16px)}.jexnevexa-motion-editor__grid{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){.jexnevexa-motion-editor *,.jexnevexa-motion-editor *::before,.jexnevexa-motion-editor *::after{transition:none!important;animation:none!important}}
`;

function injectEditorStyles() {
  if (typeof document === 'undefined' || !document.head) return;
  if (typeof document.getElementById !== 'function') return;
  const existing = document.getElementById('jexnevexa-motion-editor-css');
  // injected" — a page element that merely clobbers the id (DOM clobbering)
  // must not silently suppress the editor's stylesheet.
  if (existing && String(existing.tagName || '').toUpperCase() === 'STYLE') return;
  const style = document.createElement('style');
  style.id = 'jexnevexa-motion-editor-css';
  style.textContent = EDITOR_CSS;
  document.head.appendChild(style);
}

/* ==========================================================================
 *  Section 4 — small DOM helpers (everything built via createElement; no
 *  innerHTML is ever used for untrusted content. Trusted static text uses
 *  textContent only.)
 * ======================================================================== */

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function setAttr(e, name, value) { e.setAttribute(name, value); }

/**
 * Merge a nested patch (from _patchFromKey) into an accumulating patch object.
 * Object.assign is WRONG here: it shallow-merges, so `{color:{hue}}` would be
 * silently clobbered by the next `{color:{saturation}}` — only the last
 * sub-key per group survived (the hue/sat/bright, wind and performance
 * controls were mutually exclusive placebo before 2.0.2).
 */
function mergePatch(target, src) {
  for (const key of Object.keys(src)) {
    const sv = src[key];
    const tv = target[key];
    if (sv && typeof sv === 'object' && !Array.isArray(sv) &&
        tv && typeof tv === 'object' && !Array.isArray(tv)) {
      mergePatch(tv, sv);
    } else {
      target[key] = sv;
    }
  }
  return target;
}

/* ==========================================================================
 *  Section 5 — the editor
 * ======================================================================== */

class JexMotionEditor {
  /**
   * @param {object} scene  a JexMotion scene (returned by JexMotion.create)
   * @param {object} [opts]
   *   - enabled   (boolean, default false) — MUST be true to mount. Security.
   *   - devMode   ('auto' | true | false, default 'auto') — environment gate.
   *   - position  ('bottom' | 'right', default 'bottom')
   *   - title     (string, default 'Jexnevexa Motion Designer')
   *   - hud       (boolean, default true) — show live stats panel
   *   - onExport  (function) — optional hook called with the exported config
   *   - palette   (string[]) — initial palette swatches (default: scene's)
   */
  constructor(scene, opts) {
    const o = opts || {};
    this.scene = scene;
    this.opts = o;
    this.title = typeof o.title === 'string' ? o.title.slice(0, 60) : 'Jexnevexa Motion Designer';
    this.position = o.position === 'right' ? 'right' : 'bottom';
    this.wantHud = o.hud !== false;
    this.onExport = typeof o.onExport === 'function' ? o.onExport : null;

    this._root = null;
    this._raf = 0;
    this._living = true;
    this._destroyed = false;
    this._disabled = false;
    this._state = this._snapshotScene();
    this._palette = Array.isArray(o.palette) ? o.palette.slice(0, 8) : (this._state.palette || []).slice(0, 8);
    this._applyPending = false;

    // --- gate 1: caller must explicitly opt in ------------------------------
    this.enabled = o.enabled === true;
    // --- gate 2: environment must be development ----------------------------
    const loc = (typeof window !== 'undefined' && window.location) ? window.location : null;
    this.isDev = resolveDevMode(o.devMode, loc, typeof window !== 'undefined' ? window : null);

    if (!this.enabled || !this.isDev) {
      this._refuseMount();
      return;
    }
    this.mount();
  }

  /**
   * Log a single, clear message and become an inert stub. No DOM, no
   * listeners, no writes to the scene. The engine keeps running untouched.
   */
  _refuseMount() {
    this._disabled = true;
    const why = !this.enabled ? 'not enabled (pass `enabled: true`)' : 'production environment (devMode is off)';
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[JexMotionEditor] Inert: ' + why + '. The editor is dev-only and never mounts in production.');
    }
  }

  /** Inert-stub destroy for the refused-mount case. */
  inertDestroy() {}

  /* --- public lifecycle -------------------------------------------------- */

  /** Build the panel and wire it to the scene. Called once at construction. */
  mount() {
    if (this._root || this._disabled || this._destroyed) return this;
    if (!this.scene || typeof this.scene.set !== 'function') {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[JexMotionEditor] No valid scene provided.');
      }
      this._disabled = true;
      return this;
    }
    injectEditorStyles();

    this._root = el('div', 'jexnevexa-motion-editor jexnevexa-motion-editor--open');
    if (this.position === 'right') this._root.classList.add('jexnevexa-motion-editor--right');
    this._root.setAttribute('role', 'dialog');
    this._root.setAttribute('aria-label', this.title);

    this._root.appendChild(this._buildBar());
    const body = el('div', 'jexnevexa-motion-editor__body');
    body.appendChild(this._buildTabs());
    this._panelsWrap = el('div', 'jexnevexa-motion-editor__panels');
    this._panels = {};
    ['seasons', 'motion', 'color', 'elements', 'perf'].forEach((k) => {
      const p = el('div', 'jexnevexa-motion-editor__panel');
      if (k === 'seasons') p.classList.add('jexnevexa-motion-editor__panel--active');
      p.appendChild(this['_buildPanel_' + k]());
      this._panels[k] = p;
      this._panelsWrap.appendChild(p);
    });
    body.appendChild(this._panelsWrap);
    this._root.appendChild(body);

    if (typeof document !== 'undefined' && document.body) {
      document.body.appendChild(this._root);
    }
    this._syncSeasonUI();
    if (this.wantHud) this._startHud();
    return this;
  }

  /** Tear down: remove DOM, cancel rAF, drop references. */
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._stopHud();
    clearTimeout(this._toastTimer);   // pending toast must not fire after destroy
    this._toastTimer = null;
    if (this._root && this._root.parentNode) this._root.parentNode.removeChild(this._root);
    this._root = null;
    this._panels = null;
    this.scene = null;
    this.onExport = null;
  }

  /** Temporarily hide the editor without destroying it (re-enable with show()). */
  hide() { if (this._root) this._root.style.display = 'none'; return this; }
  show() { if (this._root) this._root.style.display = ''; return this; }

  /** Read the current effective config as a plain object (for export). */
  getConfig() {
    const s = this._state;
    return {
      preset: s.preset,
      count: s.count,
      renderer: s.renderer,
      layers: { background: { enabled: s.bg } },
      speed: { global: s.speed },
      flow: { sway: s.sway, tumble: s.tumble },
      color: { hue: s.hue, saturation: s.sat, brightness: s.bright, palette: this._palette.slice() },
      wind: { strength: s.wind, gust: s.gust, wander: s.wander, direction: s.direction },
      performance: { adaptive: s.adaptive, minFPS: s.minfps, dprMax: s.dpr, reducedMotion: s.reduced },
      interaction: { pointer: true, burst: true, radius: 110, force: 1 },
      // a copied config must reproduce the same visuals on re-import.
      // (null = the scene auto-seeded; exporting null is truthful.)
      seed: (this.scene && this.scene.cfg && this.scene.cfg.seed != null)
        ? this.scene.cfg.seed
        : null,
    };
  }

  /* --- bar + tabs -------------------------------------------------------- */

  _buildBar() {
    const bar = el('div', 'jexnevexa-motion-editor__bar');
    bar.appendChild(el('span', 'jexnevexa-motion-editor__dot jexnevexa-motion-editor__dot--dev'));
    bar.appendChild(el('span', 'jexnevexa-motion-editor__title', this.title));
    const env = el('span', 'jexnevexa-motion-editor__env', 'DEV');
    bar.appendChild(env);
    bar.appendChild(el('span', 'jexnevexa-motion-editor__spacer'));
    bar.appendChild(el('span', 'jexnevexa-motion-editor__chev', '▾'));
    bar.addEventListener('click', () => this._toggle());
    return bar;
  }

  _toggle() {
    if (!this._root) return;
    const open = this._root.classList.toggle('jexnevexa-motion-editor--open');
    this._root.classList.toggle('jexnevexa-motion-editor--collapsed', !open);
  }

  _buildTabs() {
    const tabs = el('div', 'jexnevexa-motion-editor__tabs');
    const items = [
      ['seasons', 'Seasons'], ['motion', 'Motion & wind'],
      ['color', 'Colors'], ['elements', 'Elements'], ['perf', 'Engine'],
    ];
    items.forEach(([key, label], i) => {
      const t = el('button', 'jexnevexa-motion-editor__tab' + (i === 0 ? ' jexnevexa-motion-editor__tab--active' : ''), label);
      t.setAttribute('type', 'button');
      t.setAttribute('role', 'tab');
      t.addEventListener('click', () => {
        this._root.querySelectorAll('.jexnevexa-motion-editor__tab').forEach((x) => x.classList.remove('jexnevexa-motion-editor__tab--active'));
        t.classList.add('jexnevexa-motion-editor__tab--active');
        Object.values(this._panels).forEach((p) => p.classList.remove('jexnevexa-motion-editor__panel--active'));
        this._panels[key].classList.add('jexnevexa-motion-editor__panel--active');
      });
      tabs.appendChild(t);
    });
    return tabs;
  }

  /* --- seasons panel ----------------------------------------------------- */

  _buildPanel_seasons() {
    const grid = el('div', 'jexnevexa-motion-editor__grid');
    const g1 = el('div', 'jexnevexa-motion-editor__group jexnevexa-motion-editor__group--full');
    g1.appendChild(el('div', 'jexnevexa-motion-editor__group-title', 'Preset'));
    const seasons = el('div', 'jexnevexa-motion-editor__seasons');
    const titles = { sakura: 'Sakura', summer: 'Fireflies', autumn: 'Maple', winter: 'Snowfall' };
    const subs = { sakura: 'petals · spring', summer: 'glow · summer', autumn: 'leaves · autumn', winter: 'flakes · winter' };
    PRESET_NAMES.forEach((p) => {
      const b = el('button', 'jexnevexa-motion-editor__season', titles[p]);
      b.setAttribute('type', 'button');
      b.setAttribute('data-preset', p);
      b.appendChild(el('small', null, subs[p]));
      b.addEventListener('click', () => this._onSeason(p));
      seasons.appendChild(b);
    });
    g1.appendChild(seasons);
    grid.appendChild(g1);
    grid.appendChild(this._buildGroup('Population', [this._buildSlider('count')]));
    const rg = el('div', 'jexnevexa-motion-editor__group');
    rg.appendChild(el('div', 'jexnevexa-motion-editor__group-title', 'Renderer'));
    // NOTE: the Renderer <select> was removed in 2.0.1 — the renderer kind is
    // fixed when each layer is constructed (canvas vs DOM per layer role), so
    // the control was inert and misleading; the background-layer switch below
    // rebuilds the layer set live (spec comes from SWITCHES).
    rg.appendChild(this._buildSwitch('bg'));
    grid.appendChild(rg);
    return grid;
  }

  /* --- motion panel ------------------------------------------------------ */

  _buildPanel_motion() {
    const grid = el('div', 'jexnevexa-motion-editor__grid');
    grid.appendChild(this._buildGroup('Tempo', ['speed', 'sway', 'tumble'].map((k) => this._buildSlider(k))));
    grid.appendChild(this._buildGroup('Wind', ['wind', 'gust', 'wander'].map((k) => this._buildSlider(k))));
    grid.appendChild(this._buildGroup('Heading', [this._buildDial()]));
    return grid;
  }

  /* --- color panel ------------------------------------------------------- */

  _buildPanel_color() {
    const grid = el('div', 'jexnevexa-motion-editor__grid');
    grid.appendChild(this._buildGroup('Global grade', ['hue', 'sat', 'bright'].map((k) => this._buildSlider(k))));
    grid.appendChild(this._buildPaletteGroup());
    return grid;
  }

  _buildPaletteGroup() {
    const g = el('div', 'jexnevexa-motion-editor__group');
    g.appendChild(el('div', 'jexnevexa-motion-editor__group-title', 'Palette'));
    const sw = el('div', 'jexnevexa-motion-editor__swatches');
    this._swatchHost = sw;
    this._renderSwatches();
    g.appendChild(sw);
    const live = this._buildSwitch({ id: 'applyPalette', label: 'Apply live', path: null, type: 'boolean', default: true });
    g.appendChild(live);
    const applyBtn = el('button', 'jexnevexa-motion-editor__btn jexnevexa-motion-editor__btn--ghost jexnevexa-motion-editor__btn--sm', 'Apply palette');
    applyBtn.setAttribute('type', 'button');
    applyBtn.addEventListener('click', () => this._applyPalette());
    g.appendChild(applyBtn);
    return g;
  }

  _renderSwatches() {
    if (!this._swatchHost) return;
    this._swatchHost.textContent = '';
    const colors = this._palette.length ? this._palette : ['#ffffff'];
    colors.slice(0, 8).forEach((c, i) => {
      const span = el('span', 'jexnevexa-motion-editor__swatch');
      span.style.background = c;
      const input = el('input');
      input.setAttribute('type', 'color');
      input.setAttribute('value', c);
      input.setAttribute('aria-label', 'Palette colour ' + (i + 1));
      input.addEventListener('input', () => {
        this._palette[i] = input.value;
        span.style.background = input.value;
        if (this._switchState('applyPalette')) this._applyPalette();
      });
      span.appendChild(input);
      this._swatchHost.appendChild(span);
    });
  }

  _applyPalette() {
    const colors = this._palette.filter(Boolean);
    if (colors.length && this.scene && typeof this.scene.setPalette === 'function') {
      this.scene.setPalette(colors);
    }
  }

  /* --- elements panel ---------------------------------------------------- */

  _buildPanel_elements() {
    const grid = el('div', 'jexnevexa-motion-editor__grid');
    const g = el('div', 'jexnevexa-motion-editor__group jexnevexa-motion-editor__group--full');
    g.appendChild(el('div', 'jexnevexa-motion-editor__group-title', 'Your own element'));
    const ta = el('textarea', 'jexnevexa-motion-editor__field jexnevexa-motion-editor__field--area');
    ta.setAttribute('id', 'ze-svg');
    ta.setAttribute('spellcheck', 'false');
    ta.setAttribute('placeholder', 'Paste any SVG (best: fill="currentColor")…');
    ta.setAttribute('maxlength', '8192');
    this._svgInput = ta;
    g.appendChild(ta);
    const row = el('div', 'jexnevexa-motion-editor__btnrow');
    const apply = el('button', 'jexnevexa-motion-editor__btn jexnevexa-motion-editor__btn--primary jexnevexa-motion-editor__btn--sm', 'Apply');
    apply.setAttribute('type', 'button');
    apply.addEventListener('click', () => this._applySvg(ta.value));
    row.appendChild(apply);
    const fileWrap = el('label', 'jexnevexa-motion-editor__btn jexnevexa-motion-editor__btn--ghost jexnevexa-motion-editor__btn--sm jexnevexa-motion-editor__file', 'Upload .svg');
    const file = el('input');
    file.setAttribute('type', 'file');
    file.setAttribute('accept', '.svg,image/svg+xml');
    file.addEventListener('change', (e) => this._onSvgFile(e));
    fileWrap.appendChild(file);
    row.appendChild(fileWrap);
    const reset = el('button', 'jexnevexa-motion-editor__btn jexnevexa-motion-editor__btn--ghost jexnevexa-motion-editor__btn--sm', 'Reset');
    reset.setAttribute('type', 'button');
    reset.addEventListener('click', () => this._resetSvg());
    row.appendChild(reset);
    g.appendChild(row);
    grid.appendChild(g);

    const tips = el('div', 'jexnevexa-motion-editor__group');
    tips.appendChild(el('div', 'jexnevexa-motion-editor__group-title', 'Element tips'));
    tips.appendChild(el('p', 'jexnevexa-motion-editor__note',
      'SVGs that use fill="currentColor" recolor perfectly with the palette and hue slider. ' +
      'Fixed fills keep their colours; hue-rotate is approximated. ' +
      'Element weight and baseSize are configurable via { svg, weight, baseSize }.'));
    grid.appendChild(tips);

    const samples = el('div', 'jexnevexa-motion-editor__group');
    samples.appendChild(el('div', 'jexnevexa-motion-editor__group-title', 'Sample to try'));
    const heart = el('button', 'jexnevexa-motion-editor__btn jexnevexa-motion-editor__btn--ghost jexnevexa-motion-editor__btn--sm', '♥ heart');
    heart.setAttribute('type', 'button');
    heart.addEventListener('click', () => this._loadSample('heart'));
    const star = el('button', 'jexnevexa-motion-editor__btn jexnevexa-motion-editor__btn--ghost jexnevexa-motion-editor__btn--sm', '★ star');
    star.setAttribute('type', 'button');
    star.addEventListener('click', () => this._loadSample('star'));
    const sr = el('div', 'jexnevexa-motion-editor__btnrow');
    sr.appendChild(heart); sr.appendChild(star);
    samples.appendChild(sr);
    grid.appendChild(samples);
    return grid;
  }

  _applySvg(text) {
    // Defence in depth: only accept strings that look like SVG markup. The
    // engine's own sanitizeSvg strips <script>, on* handlers and javascript:
    // URIs before the markup reaches the DOM renderer, so this is a second
    // gate, not the only one.
    const t = String(text || '').trim().replace(/^<\?xml[\s\S]*?\?>\s*/, '');
    if (!t.startsWith('<svg')) {
      this._toast('That does not look like SVG markup.');
      return;
    }
    if (t.length > 8192) {
      this._toast('SVG is too large (8 KB max).');
      return;
    }
    this._state.elements = [{ svg: t, weight: 1 }];
    if (this.scene && typeof this.scene.setElements === 'function') {
      this.scene.setElements(this._state.elements);
    }
    this._toast('Custom element applied.');
  }

  _onSvgFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 8192) { this._toast('SVG file too large (8 KB max).'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      if (this._svgInput) this._svgInput.value = text;
      this._applySvg(text);
    };
    reader.onerror = () => this._toast('Could not read the file.');
    reader.readAsText(file);
  }

  _resetSvg() {
    this._state.elements = null;
    if (this.scene) {
      // clears the override and reloads the current preset's element set —
      // `undefined` was skipped by the patcher and the reset was cosmetic.
      this.scene.set({ elements: null });
    }
    if (this._svgInput) this._svgInput.value = '';
    this._toast('Preset elements restored.');
  }

  _loadSample(name) {
    const SAMPLES = {
      heart: '<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M16 28.2c-.7 0-1.4-.2-2-.7C6.9 22.4 2 18 2 12.4 2 7.9 5.4 4.5 9.7 4.5c2.6 0 4.9 1.3 6.3 3.4 1.4-2.1 3.7-3.4 6.3-3.4C26.6 4.5 30 7.9 30 12.4c0 5.6-4.9 10-12 15.1-.6.5-1.3.7-2 .7z"/></svg>',
      star: '<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M16 2l3.7 10.3L30 13.6l-8 7 2.6 10.4L16 25.4l-8.6 5.6L10 20.6l-8-7 10.3-1.3z"/></svg>',
    };
    const s = SAMPLES[name];
    if (!s) return;
    if (this._svgInput) this._svgInput.value = s;
    this._applySvg(s);
  }

  /* --- engine / perf panel ----------------------------------------------- */

  _buildPanel_perf() {
    const grid = el('div', 'jexnevexa-motion-editor__grid');
    const qg = el('div', 'jexnevexa-motion-editor__group');
    qg.appendChild(el('div', 'jexnevexa-motion-editor__group-title', 'Quality'));
    qg.appendChild(this._buildSwitch('adaptive'));
    qg.appendChild(this._buildSlider('minfps'));
    qg.appendChild(this._buildSlider('dpr'));
    grid.appendChild(qg);

    const ag = el('div', 'jexnevexa-motion-editor__group');
    ag.appendChild(el('div', 'jexnevexa-motion-editor__group-title', 'Accessibility'));
    ag.appendChild(this._buildSelect('reduced'));
    grid.appendChild(ag);

    const xg = el('div', 'jexnevexa-motion-editor__group');
    xg.appendChild(el('div', 'jexnevexa-motion-editor__group-title', 'Export'));
    const copy = el('button', 'jexnevexa-motion-editor__btn jexnevexa-motion-editor__btn--primary jexnevexa-motion-editor__btn--sm', 'Copy current config');
    copy.setAttribute('type', 'button');
    copy.addEventListener('click', () => this._copyConfig());
    xg.appendChild(copy);
    xg.appendChild(el('p', 'jexnevexa-motion-editor__note',
      'One rAF loop drives every scene · pooled particles (no GC churn) · compositor-only properties · DPR-capped canvases · pause when hidden.'));
    grid.appendChild(xg);

    if (this.wantHud) {
      const hg = el('div', 'jexnevexa-motion-editor__group jexnevexa-motion-editor__group--full');
      hg.appendChild(el('div', 'jexnevexa-motion-editor__group-title', 'Live measurement'));
      hg.appendChild(this._buildHud());
      grid.appendChild(hg);
    }
    return grid;
  }

  _buildHud() {
    const wrap = el('div', 'jexnevexa-motion-editor__hud');
    this._hud = {};
    const stats = [
      ['fps', 'FPS'], ['count', 'Particles'], ['renderer', 'Renderer'],
      ['wind', 'Wind'], ['scale', 'Quality'],
    ];
    stats.forEach(([key, label]) => {
      const s = el('div', 'jexnevexa-motion-editor__stat');
      s.appendChild(el('div', 'jexnevexa-motion-editor__stat-k', label));
      const v = el('div', 'jexnevexa-motion-editor__stat-v', '—');
      this._hud[key] = v;
      s.appendChild(v);
      wrap.appendChild(s);
    });
    return wrap;
  }

  _startHud() {
    if (this._raf || !this.scene) return;
    const tick = () => {
      if (this._destroyed || !this.scene) return;
      let s;
      try { s = this.scene.stats; } catch (e) { s = null; }
      if (s) {
        this._hud.fps.textContent = String(Math.round(s.fps || 0));
        this._hud.count.textContent = String(s.particles || 0);
        this._hud.renderer.textContent = s.renderer || '—';
        const w = s.wind || {};
        this._hud.wind.textContent = Math.round(w.direction || 0) + '° @ ' + Math.round(w.strength || 0);
        this._hud.scale.textContent = Math.round((s.activeScale || 1) * 100) + '%';
      }
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  _stopHud() {
    if (this._raf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._raf);
    }
    this._raf = 0;
  }

  /* --- shared control builders ------------------------------------------ */

  _buildGroup(title, children) {
    const g = el('div', 'jexnevexa-motion-editor__group');
    g.appendChild(el('div', 'jexnevexa-motion-editor__group-title', title));
    children.forEach((c) => g.appendChild(c));
    return g;
  }

  _buildSlider(key) {
    const spec = SPECS[key];
    const wrap = el('div', null);
    const row = el('div', 'jexnevexa-motion-editor__row');
    row.appendChild(el('span', 'jexnevexa-motion-editor__label', spec.label));
    const val = el('span', 'jexnevexa-motion-editor__value', spec.format(this._state[key] != null ? this._state[key] : spec.default));
    row.appendChild(val);
    wrap.appendChild(row);
    const input = el('input', 'jexnevexa-motion-editor__range');
    input.setAttribute('type', 'range');
    input.setAttribute('min', String(spec.min));
    input.setAttribute('max', String(spec.max));
    input.setAttribute('step', String(spec.step));
    input.setAttribute('aria-label', spec.label);
    input.value = String(this._state[key] != null ? this._state[key] : spec.default);
    input.addEventListener('input', () => {
      const v = validate(spec, parseFloat(input.value));
      this._state[key] = v;
      val.textContent = spec.format(v);
      this._scheduleApply();
    });
    wrap.appendChild(input);
    return wrap;
  }

  _buildSelect(key) {
    const spec = SELECTS[key];
    const wrap = el('div', null);
    const row = el('div', 'jexnevexa-motion-editor__row');
    row.appendChild(el('span', 'jexnevexa-motion-editor__label', spec.label));
    wrap.appendChild(row);
    const sel = el('select', 'jexnevexa-motion-editor__field jexnevexa-motion-editor__select');
    spec.options.forEach((opt) => {
      const o = el('option', null, opt);
      o.setAttribute('value', opt);
      if (opt === (this._state[key] != null ? this._state[key] : spec.default)) o.setAttribute('selected', 'selected');
      sel.appendChild(o);
    });
    sel.addEventListener('change', () => {
      const v = validate(spec, sel.value);
      this._state[key] = v;
      // renderer and background layer are structural — rebuild the scene.
      if (key === 'renderer' || key === 'reduced') {
        this.scene.set(this._patchFromKey(key, v));
      } else {
        this._scheduleApply();
      }
    });
    wrap.appendChild(sel);
    return wrap;
  }

  _buildSwitch(spec) {
    // id, a visible label and a wired change branch (a bare string used to
    // leave spec.id undefined, rendering an empty label and disconnecting
    // the `layers.background.enabled` / `performance.adaptive` patches).
    if (typeof spec === 'string') {
      spec = SWITCHES[spec] || { id: spec, label: spec, path: null, type: 'boolean', default: false };
    }
    const label = el('label', 'jexnevexa-motion-editor__switch');
    label.appendChild(el('span', 'jexnevexa-motion-editor__label', spec.label));
    const input = el('input');
    input.setAttribute('type', 'checkbox');
    const checked = this._switchState(spec.id);
    if (checked) input.setAttribute('checked', 'checked');
    label.appendChild(input);
    const track = el('span', 'jexnevexa-motion-editor__track');
    label.appendChild(track);
    input.addEventListener('change', () => {
      this._setSwitchState(spec.id, input.checked);
      if (spec.id === 'bg') {
        // structural: rebuild
        this.scene.set({ layers: { background: { enabled: input.checked } } });
      } else if (spec.id === 'applyPalette') {
        if (input.checked) this._applyPalette();
      } else {
        this._scheduleApply();
      }
    });
    return label;
  }

  _switchState(id) {
    if (id === 'applyPalette') return this._state.applyPalette !== false;
    if (this._state[id] != null) return !!this._state[id];
    const src = SPECS[id] || SWITCHES[id];
    return src ? !!src.default : false;
  }

  _setSwitchState(id, v) { this._state[id] = v; }

  _buildDial() {
    const dial = el('div', 'jexnevexa-motion-editor__dial');
    const face = el('div', 'jexnevexa-motion-editor__dial-face');
    const needle = el('div', 'jexnevexa-motion-editor__needle');
    face.appendChild(needle);
    face.appendChild(this._mark('n', 'N'));
    face.appendChild(this._mark('e', 'E'));
    face.appendChild(this._mark('s', 'S'));
    face.appendChild(this._mark('w', 'W'));
    this._needle = needle;
    dial.appendChild(face);
    const auto = el('button', 'jexnevexa-motion-editor__dial-auto jexnevexa-motion-editor__dial-auto--on', '⟳ living wind');
    auto.setAttribute('type', 'button');
    auto.setAttribute('aria-pressed', 'true');
    auto.addEventListener('click', () => {
      this._living = !this._living;
      auto.classList.toggle('jexnevexa-motion-editor__dial-auto--on', this._living);
      auto.setAttribute('aria-pressed', String(this._living));
      this.scene.set({ wind: { wander: this._living ? this._state.wander : 0 } });
    });
    dial.appendChild(auto);
    this._setNeedle(this._state.direction || 0);
    face.addEventListener('pointerdown', (e) => this._onDialDown(e, face));
    return dial;
  }

  _mark(dir, text) {
    return el('span', 'jexnevexa-motion-editor__mark jexnevexa-motion-editor__mark--' + dir, text);
  }

  _setNeedle(deg) {
    if (this._needle) this._needle.style.transform = 'rotate(' + deg + 'deg)';
  }

  _onDialDown(e, face) {
    try { face.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
    const move = (ev) => {
      const r = face.getBoundingClientRect();
      const dx = ev.clientX - (r.left + r.width / 2);
      const dy = ev.clientY - (r.top + r.height / 2);
      const deg = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
      this._setNeedle(deg);
      this._state.direction = deg;
      if (this.scene && typeof this.scene.windTo === 'function') {
        this.scene.windTo(deg, { duration: 0.9 });
      }
    };
    move(e);
    face.addEventListener('pointermove', move);
    face.addEventListener('pointerup', () => {
      face.removeEventListener('pointermove', move);
    }, { once: true });
  }

  /* --- scene sync -------------------------------------------------------- */

  _snapshotScene() {
    const s = {
      preset: 'sakura', count: 120, renderer: 'auto', bg: true,
      speed: 1, sway: 1, tumble: 1,
      wind: 24, gust: 0.6, wander: 0.65, direction: 165,
      hue: 0, sat: 1, bright: 1,
      adaptive: true, minfps: 18, dpr: 2, reduced: 'freeze',
      applyPalette: true, elements: null, palette: [],
    };
    if (this.scene && this.scene.cfg) {
      const c = this.scene.cfg;
      s.count = c.count; s.renderer = c.renderer; s.speed = c.speed && c.speed.global;
      s.sway = c.flow && c.flow.sway; s.tumble = c.flow && c.flow.tumble;
      s.wind = c.wind && c.wind.strength; s.gust = c.wind && c.wind.gust;
      s.wander = c.wind && c.wind.wander; s.direction = c.wind && c.wind.direction;
      s.hue = c.color && c.color.hue; s.sat = c.color && c.color.saturation;
      s.bright = c.color && c.color.brightness;
      s.adaptive = c.performance && c.performance.adaptive;
      s.minfps = c.performance && c.performance.minFPS;
      s.dpr = c.performance && c.performance.dprMax;
      s.reduced = c.performance && c.performance.reducedMotion;
      s.bg = c.layers && c.layers.background && c.layers.background.enabled;
      s.palette = (c.color && c.color.palette) || [];
      s.preset = this.scene.presetName || 'sakura';
    }
    return s;
  }

  _syncSeasonUI() {
    if (!this._root) return;
    this._root.querySelectorAll('.jexnevexa-motion-editor__season').forEach((b) => {
      b.classList.toggle('jexnevexa-motion-editor__season--active', b.getAttribute('data-preset') === this._state.preset);
    });
    // sync sliders to the preset's physics
    const p = this._presetDef();
    if (p && p.wind) {
      this._syncSlider('wind', p.wind.strength);
      this._syncSlider('gust', p.wind.gust);
      this._syncSlider('wander', p.wind.wander);
      this._state.wind = p.wind.strength;
      this._state.gust = p.wind.gust;
      this._state.wander = p.wind.wander;
      this._state.direction = p.wind.direction;
      this._setNeedle(p.wind.direction);
    }
    this._palette = (p && p.palette) ? p.palette.slice(0, 8) : this._palette;
    this._renderSwatches();
  }

  _syncSlider(key, v) {
    const spec = SPECS[key];
    if (!spec) return;
    const input = this._root.querySelector('input[type="range"][aria-label="' + spec.label + '"]');
    if (input) input.value = String(v);
  }

  _presetDef() {
    if (!this.scene || !this.scene.cfg) return null;
    const name = this._state.preset;
    // The scene's preset is merged into cfg; we read the original from the registry.
    try {
      const presets = (typeof PRESETS_REF !== 'undefined') ? PRESETS_REF : null;
      if (presets && presets[name]) return presets[name];
    } catch (e) { /* PRESETS_REF may not be set in UMD standalone */ }
    return null;
  }

  _onSeason(preset) {
    if (this._state.preset === preset) return;
    this._state.preset = preset;
    this._state.elements = null;
    this._syncSeasonUI();
    // Scene.set({preset}) rebuilds the config, elements, palette, layers and
    // the wind field from the preset (2.0.1 only wrote the dead cfg.preset
    // key, so elements/profile never switched).
    if (this.scene && typeof this.scene.set === 'function') {
      this.scene.set({ preset });
      // The swatch strip mirrors the new preset's palette (best effort:
      // needs attachPresets in the standalone UMD scenario; the scene's own
      // palette already switched engine-side regardless).
      const p = this._presetDef();
      if (p && p.palette) {
        this._palette = p.palette.slice(0, 8);
        this._renderSwatches();
      }
    }
  }

  _patchFromKey(key, value) {
    // SWITCHES must resolve here too: its keys (adaptive, bg) previously
    // produced an empty patch (SPECS/SELECTS don't know them).
    const spec = SPECS[key] || SELECTS[key] || SWITCHES[key];
    if (!spec || !spec.path) return {};
    const parts = spec.path.split('.');
    const patch = {};
    let cur = patch;
    for (let i = 0; i < parts.length - 1; i++) { cur = cur[parts[i]] = {}; }
    cur[parts[parts.length - 1]] = value;
    return patch;
  }

  _scheduleApply() {
    if (this._applyPending) return;
    this._applyPending = true;
    requestAnimationFrame(() => {
      this._applyPending = false;
      if (!this.scene || this._destroyed) return;
      const patch = {};
      ['count', 'speed', 'sway', 'tumble', 'wind', 'gust', 'wander', 'hue', 'sat', 'bright', 'minfps', 'dpr', 'adaptive', 'reduced'].forEach((k) => {
        const spec = SPECS[k] || SWITCHES[k] || SELECTS[k];
        if (!spec || this._state[k] == null) return;
        mergePatch(patch, this._patchFromKey(k, this._state[k]));
      });
      if (Object.keys(patch).length) this.scene.set(patch);
    });
  }

  _copyConfig() {
    const cfg = this.getConfig();
    const text = JSON.stringify(cfg, null, 2);
    const done = () => { this._toast('Config copied to clipboard'); if (this.onExport) this.onExport(cfg); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => this._fallbackCopy(text, done));
    } else {
      this._fallbackCopy(text, done);
    }
  }

  _fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'absolute';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* noop */ }
    document.body.removeChild(ta);
    done();
  }

  _toast(msg) {
    if (typeof console !== 'undefined' && console.info) console.info('[JexMotionEditor] ' + msg);
    // Lightweight, non-blocking: a transient status line inside the bar env badge.
    if (!this._root) return;
    const env = this._root.querySelector('.jexnevexa-motion-editor__env');
    if (!env) return;
    const prev = env.textContent;
    env.textContent = msg.slice(0, 32);
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { if (env) env.textContent = prev; }, 1800);
  }
}

/* A reference to the engine's PRESETS, set by JexMotionEditor.attachPresets()
 * so the editor can read preset palettes without a hard import (the editor
 * ships as a standalone UMD bundle). This is NOT automatic: wire it manually
 * in every setup — `attachPresets(JMotion.PRESETS)` (see README). Without it
 * the editor's swatch strip cannot mirror a preset's palette after a season
 * switch (the scene itself still switches engine-side). */
let PRESETS_REF = null;

/* ==========================================================================
 *  Section 6 — static API + exports
 * ======================================================================== */

/**
 * Create an editor for a scene. Returns the editor if it mounted, or an inert
 * stub (with a no-op destroy) if it was refused. Either way the call is safe.
 *
 * @param {object} scene   a JexMotion scene (JexMotion.create(...))
 * @param {object} [opts]  see the constructor for every option
 */
function create(scene, opts) {
  const ed = new JexMotionEditor(scene, opts);
  // If the editor refused to mount (prod / not enabled), return a stub whose
  // destroy() is a no-op so callers can always chain .destroy() safely.
  if (ed._disabled) {
    return { destroy: () => ed.inertDestroy(), isMounted: () => false, getConfig: () => null };
  }
  // documented lifecycle (they existed on the class but were unreachable).
  return {
    destroy: () => ed.destroy(),
    isMounted: () => !ed._destroyed,
    getConfig: () => ed.getConfig(),
    hide: () => ed.hide(),
    show: () => ed.show(),
    _ed: ed,
  };
}

/** Wire the engine's PRESETS table into the editor (for preset palette lookups). */
function attachPresets(presets) { PRESETS_REF = presets; }

/** The editor's own version string. */
const editorVersion = EDITOR_VERSION;

const JexMotionEditorAPI = { version: editorVersion, create, attachPresets, JexMotionEditor };

  return JexMotionEditorAPI;
}));
