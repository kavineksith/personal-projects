// scripts/build-bundle.mjs (`npm run build:js`). This suite asserts
// (a) the public API surface of the bundle matches src/js/nyxui.js, and
// (b) per-module CONTENT parity: every `─── bundled: <module> ───` section must
//     mirror its src/js source, so a stale module fails the suite (the 1.0.3
//     release shipped four pre-1.0.3 modules while a surface-only test stayed green), and
// (c) WHOLE-FILE parity: the shipped artifact must equal a fresh regeneration
//     byte-for-byte — including the generated IIFE prologue and window-exposure
//     `window.__R3_TAIL_PWNED = true` in the tail used to pass this suite green).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FakeDocument, installGlobals } from './helpers/fake-dom.mjs';
import { buildBundle } from '../scripts/build-bundle.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// The 12 modules embedded in the bundle, in bundle order.
const MODULES = [
  ['dom.js', 'core/dom.js'],
  ['toast.js', 'components/toast.js'],
  ['theme-manager.js', 'core/theme-manager.js'],
  ['dialog.js', 'components/dialog.js'],
  ['dropdown.js', 'components/dropdown.js'],
  ['tabs.js', 'components/tabs.js'],
  ['accordion.js', 'components/accordion.js'],
  ['popover.js', 'components/popover.js'],
  ['validation.js', 'forms/validation.js'],
  ['password.js', 'forms/password.js'],
  ['file-upload.js', 'forms/file-upload.js'],
  ['nyxui.js', 'core/nyxui.js']
];

const bundleSrc = readFileSync(join(root, 'dist', 'js', 'nyxui.bundle.js'), 'utf8');

// Split the bundle into its `─── bundled: <name> ───` sections.
function sectionsOf(source) {
  const parts = source.split(/^[ \t]*\/\/ ─── bundled: (.+?) ───[ \t]*$/m);
  const map = new Map();
  for (let i = 1; i < parts.length; i += 2) map.set(parts[i].trim(), parts[i + 1]);
  return map;
}

// Normalize a module for comparison: drop blank lines, drop import lines,
// strip the leading `export ` keyword, ignore indentation.
function normalize(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !/^import\s/.test(line))
    .map((line) => line.replace(/^export\s+/, ''))
    .join('\n');
}

const sections = sectionsOf(bundleSrc);

test('bundle contains exactly one section per embedded module', () => {
  for (const [name] of MODULES) {
    assert.ok(sections.has(name), `bundle has a ── bundled: ${name} ── section`);
  }
  assert.equal(sections.size, MODULES.length, 'no extra or unknown bundled sections');
});

test('bundle equals a fresh whole-file regeneration (prologue, sections and tail)', () => {
  // bodies. The generated prologue and the window-exposure tail — the lines
  // that assign the public globals — were unaudited, so executable code
  // injected there passed the suite while executing. Regenerate the bundle
  // in-test and require byte-for-byte equality of the WHOLE artifact.
  const regenerated = buildBundle(root);
  assert.equal(bundleSrc, regenerated,
    'dist/js/nyxui.bundle.js differs from a fresh regeneration (stale or hand-edited, incl. prologue/tail) — run: npm run build:js');
});

test('each bundled module mirrors its src/js source (content parity)', () => {
  for (const [name, rel] of MODULES) {
    const srcText = readFileSync(join(root, 'src', 'js', rel), 'utf8');
    // The last section also contains the window-exposure tail — cut it off.
    const bundledText = String(sections.get(name)).split('\n  // Expose the public API on window')[0];
    assert.equal(
      normalize(bundledText),
      normalize(srcText),
      `dist/js/nyxui.bundle.js embeds stale code for ${name} — run: npm run build:js`
    );
  }
});

test('bundle embeds the current round-1/round-2 security and a11y fixes', () => {
  assert.match(bundleSrc, /globalThis\.document \|\| null\)\?\.getElementById/, 'password.js no-document guard');
  assert.match(bundleSrc, /no document resolved for initDialogs/, 'dialog.js no-document warning');
  assert.match(bundleSrc, /instanceCount/, 'accordion.js per-instance unique ids');
  assert.match(bundleSrc, /const n = \+\+generatedTabId;/, 'tabs.js per-tab id counter (UIFW-007)');
  assert.match(bundleSrc, /let assigned = false;/, 'file-upload.js drop persistence guard (UIFW-006)');
});

installGlobals(new FakeDocument());

// Evaluate the IIFE bundle the way a browser would: it assigns
// NyxUI / NyxThemeManager / createThemeManager onto `window`.
const window = {};
const bundleFn = new Function('window', `${bundleSrc}; return { NyxUI: window.NyxUI, NyxThemeManager: window.NyxThemeManager, createThemeManager: window.createThemeManager };`);
const bundleApi = bundleFn(window);

const srcExports = await import(join(root, 'src', 'js', 'nyxui.js'));

test('bundle exposes the same NyxUI API surface as src/js', () => {
  assert.ok(bundleApi.NyxUI, 'window.NyxUI assigned by the bundle');
  for (const method of ['init', 'destroy', 'theme', 'toast']) {
    assert.equal(typeof bundleApi.NyxUI[method], 'function',
      `bundle NyxUI.${method} present (src exports it)`);
  }
  assert.equal(typeof bundleApi.NyxUI.version, 'string');
  assert.equal(bundleApi.NyxUI.version, srcExports.NyxUI.version,
    'bundle version constant matches src (bundle is generated — run: npm run build:js)');
});

test('bundle exposes NyxThemeManager and createThemeManager', () => {
  assert.equal(typeof bundleApi.NyxThemeManager, 'function');
  assert.equal(typeof bundleApi.createThemeManager, 'function');
  const tm = bundleApi.createThemeManager(new FakeDocument());
  assert.equal(tm.setTheme('dark'), 'dark', 'bundled theme manager functional');
});

test('bundle selector map covers the src component hooks', async () => {
  const srcDom = await import(join(root, 'src', 'js', 'core', 'dom.js'));
  // every SELECTOR entry referenced by the bundled controllers must exist verbatim
  for (const key of Object.keys(srcDom.SELECTOR)) {
    assert.ok(bundleSrc.includes(`'${srcDom.SELECTOR[key]}'`) || bundleSrc.includes(`"${srcDom.SELECTOR[key]}"`),
      `bundle contains the ${key} selector`);
  }
});

test('bundle NyxUI.init works on a detached root without a global document (no ReferenceError)', () => {
  const saved = globalThis.document;
  delete globalThis.document;
  try {
    const detached = new FakeDocument().createElement('div');
    detached.querySelectorAll = () => [];
    const api = bundleApi.NyxUI.init(detached); // regressed in 1.0.3 (UIFW-001)
    assert.equal(typeof api.destroy, 'function', 'init returned a usable api handle');
    api.destroy();
  } finally {
    if (saved !== undefined) globalThis.document = saved;
  }
});
