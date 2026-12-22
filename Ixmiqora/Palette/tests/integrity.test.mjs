// Unit tests for the runtime integrity self-check (js/integrity.js) — v1.0.2 regression guards
// Run via: npm test   (glob tests/*.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('..', import.meta.url);
const src = readFileSync(new URL('js/integrity.js', ROOT), 'utf8');

// ---- parse the manifest + embedded baseline the same way gen-integrity.mjs does ----
const FILES = src.match(/const FILES = \[([\s\S]*?)\];/)[1].replace(/\/\/[^\n]*/g, '')
  .split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
const BASELINE = {};
for (const m of src.matchAll(/'([^']+)': '([0-9a-f]{64})'/g)) BASELINE[m[1]] = m[2];

test('PAL-001/R3-PAL-001 regression: the integrity manifest covers ALL runtime-loaded surfaces', () => {
  const required = [
    'js/app.js', 'js/integrity.js', 'js/theme-boot.js',                    // app modules
    'vendor/sql.js/sql-wasm.js', 'vendor/sql.js/sql-wasm.wasm',            // the SQL engine (runs first)
    'vendor/sortablejs/Sortable.min.js', 'vendor/html2canvas/html2canvas.min.js',
    'vendor/font-awesome/css/all.min.css', 'vendor/fonts/inter-jbmono.css', // vendored stylesheets
    'index.html', 'sw.js', 'css/app.css', 'manifest.json',                  // the document + SW + shell
    'vendor/font-awesome/webfonts/fa-solid-900.woff2',                     // the webfonts the stylesheets load
    'vendor/fonts/tDbv2o-flEEny0FZhsfKu5WU4zr3E_BX0PnT8RD8yKwBNntkaToggR7BYRbKPx_cwhsk.woff2',
    'icons/favicon.ico', 'icons/apple-touch-icon.png', 'icons/icon.svg',    // browser-requested surfaces
    'icons/maskable-512.png', 'icons/ixmiqora-palette-icon-1024.png'
  ];
  for (const f of required)
    assert.ok(FILES.includes(f), `FILES manifest must cover ${f} (PAL-001/R3-PAL-001)`);
  assert.equal(FILES.length, 63, `expected 63 covered files, got ${FILES.length}`);
});

// The served tree a deployment offers — must stay in sync with scripts/sync-public.mjs (the
// manifest is diffed against an ENUMERATION of the served tree, so a future file that is not
// added to FILES fails here instead of shipping silently uncovered.
test('R3-PAL-001 regression: every file a deployment serves is in the manifest (completeness)', () => {
  const SERVED_DIRS = ['js', 'css', 'vendor', 'icons'];
  const SERVED_FILES = ['index.html', 'sw.js', 'manifest.json'];
  const served = [...SERVED_FILES];
  const walk = d => readdirSync(new URL(d + '/', ROOT), { withFileTypes: true }).forEach(e => {
    if (e.isDirectory()) walk(d + '/' + e.name);
    else served.push(d + '/' + e.name);
  });
  SERVED_DIRS.forEach(walk);
  const uncovered = served.filter(f => !FILES.includes(f));
  assert.deepEqual(uncovered, [],
    'served but NOT hash-covered (R3-PAL-001) — add to FILES and run node scripts/gen-integrity.mjs: ' + uncovered.join(', '));
  const dead = FILES.filter(f => !served.includes(f));
  assert.deepEqual(dead, [], 'baselined but NOT served (dead manifest entries): ' + dead.join(', '));
  assert.equal(served.length, 63, `expected 63 served files, got ${served.length}`);
});

test('the embedded BASELINE has an entry for every manifest file (and vice versa)', () => {
  for (const f of FILES) assert.ok(BASELINE[f], `BASELINE missing entry for ${f}`);
  assert.equal(Object.keys(BASELINE).length, FILES.length);
});

test('the baseline matches the shipped bytes (regenerate with node scripts/gen-integrity.mjs)', () => {
  // Recompute every hash the exact way the runtime does: text files with CRLF/CR → LF
  // normalization + the 'SELF' placeholder for integrity.js itself; binary files
  // (.wasm/.woff2/.png/.ico — the BIN set shared with the runtime/generator/verify-dist) raw.
  const normalizeSelf = t => t.replace(/^  'js\/integrity\.js': '[0-9a-f]{64}',?$/m, "  'js/integrity.js': 'SELF'");
  for (const f of FILES) {
    const buf = readFileSync(new URL(f, ROOT));
    const hash = /\.(wasm|woff2?|png|ico)$/.test(f)
      ? createHash('sha256').update(buf).digest('hex')
      : createHash('sha256').update(normalizeSelf(buf.toString('utf8').replace(/\r\n?/g, '\n')), 'utf8').digest('hex');
    assert.equal(hash, BASELINE[f], `${f} does not match the baseline — run node scripts/gen-integrity.mjs`);
  }
});

test('PAL-013 regression: hashing tolerates CRLF/CR line-ending re-serves', () => {
  const file = 'js/undo.js';
  const original = readFileSync(new URL(file, ROOT), 'utf8');
  const crlf = original.replace(/\n/g, '\r\n');
  const cr = original.replace(/\n/g, '\r');
  const h = t => createHash('sha256').update(t.replace(/\r\n?/g, '\n'), 'utf8').digest('hex');
  assert.equal(h(crlf), BASELINE[file], 'a CRLF-converted file must still hash to its baseline entry');
  assert.equal(h(cr), BASELINE[file], 'a CR-converted file must still hash to its baseline entry');
});

// ---- verifyIntegrity() under a fake DOM (import the real module) ----
async function runVerify({ csp, scripts = [], secure = true } = {}) {
  globalThis.window = { isSecureContext: secure };
  globalThis.location = { origin: 'https://app.example' };
  globalThis.document = {
    querySelectorAll: sel => sel === 'script[src]' ? scripts : [],
    querySelector: sel => sel.includes('Content-Security') ? { content: csp } : null,
    getElementById: () => null,
    createElement: () => ({ style: {}, setAttribute() {}, append() {}, appendChild() {} }),
    documentElement: { appendChild() {} }
  };
  const { verifyIntegrity } = await import(new URL('js/integrity.js', ROOT));
  return verifyIntegrity();
}

const OFFICIAL = readFileSync(new URL('index.html', ROOT), 'utf8')
  .match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];

test('verifyIntegrity accepts the official CSP and script set', async () => {
  const scripts = [
    { src: 'js/theme-boot.js' }, { src: 'vendor/sql.js/sql-wasm.js' },
    { src: 'vendor/sortablejs/Sortable.min.js' }, { src: 'vendor/html2canvas/html2canvas.min.js' },
    { src: 'js/app.js' }
  ];
  const r = await runVerify({ csp: OFFICIAL, scripts });
  assert.deepEqual(r.issues, [], `official page must be clean, got: ${r.issues.join(' | ')}`);
  assert.equal(r.ok, true);
});

test('PAL-003 regression: CSP with unsafe-eval (or any extra quoted token) is rejected', async () => {
  const withEval = OFFICIAL.replace("script-src 'self' 'wasm-unsafe-eval'", "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'");
  const r = await runVerify({ csp: withEval });
  assert.equal(r.ok, false);
  assert.ok(r.issues.some(i => i.includes('script-src')), 'unsafe-eval must be rejected');
});

test('PAL-003 regression: CSP with unsafe-inline is rejected', async () => {
  const withInline = OFFICIAL.replace("script-src 'self' 'wasm-unsafe-eval'", "script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline'");
  const r = await runVerify({ csp: withInline });
  assert.equal(r.ok, false);
  assert.ok(r.issues.some(i => i.includes('script-src')));
});

test('PAL-002 regression: an added same-origin script is an issue', async () => {
  const scripts = [{ src: 'js/app.js' }, { src: '/evil.js' }];   // same-origin extra script
  const r = await runVerify({ csp: OFFICIAL, scripts });
  assert.equal(r.ok, false);
  assert.ok(r.issues.some(i => i.includes('unexpected same-origin script')), 'an added same-origin script must be flagged');
});

test('PAL-002 regression: a cross-origin script is an issue (round-1 behavior preserved)', async () => {
  const r = await runVerify({ csp: OFFICIAL, scripts: [{ tagName: 'SCRIPT', src: 'https://cdn.example/evil.js' }] });
  assert.equal(r.ok, false);
  assert.ok(r.issues.some(i => i.includes('external')));
});

test('sub-path deployments are not false-flagged (path-suffix script matching)', async () => {
  const scripts = [{ src: '/ixmiqora/js/app.js' }, { src: '/ixmiqora/vendor/sql.js/sql-wasm.js' }];
  const r = await runVerify({ csp: OFFICIAL, scripts });
  assert.deepEqual(r.issues, [], `sub-path script set must be clean, got: ${r.issues.join(' | ')}`);
});

test('R3-PAL-002 regression: a loose duplicate script-src can no longer pass the assertion', async () => {
  // last-wins parser saw only the strict one and reported ok. First-wins must catch it.
  const dup = OFFICIAL + "; script-src 'self' 'wasm-unsafe-eval' https://evil.example; script-src 'self' 'wasm-unsafe-eval'";
  const r = await runVerify({ csp: dup });
  assert.equal(r.ok, false, 'duplicate script-src (loose first, strict last) must be rejected');
  assert.ok(r.issues.some(i => i.includes('listed more than once')),
    `the duplicate itself must be flagged, got: ${r.issues.join(' | ')}`);
});

test('R3-PAL-002 regression: a strict-first/loose-last duplicate is still flagged', async () => {
  const dup = OFFICIAL + "; script-src 'self' 'wasm-unsafe-eval' https://evil.example";
  const r = await runVerify({ csp: dup });
  assert.equal(r.ok, false);
  assert.ok(r.issues.some(i => i.includes('listed more than once')));
});

test('R3-PAL-002 regression: style-src/font-src/worker-src/manifest-src loosened are rejected', async () => {
  for (const [name, official, loose] of [
    ['style-src', "style-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline' https://evil.example"],
    ['font-src', "font-src 'self' data:", "font-src 'self' data: https://evil.example"],
    ['worker-src', "worker-src 'self'", "worker-src 'self' https://evil.example"],
    ['manifest-src', "manifest-src 'self'", "manifest-src 'self' https://evil.example"]
  ]) {
    const r = await runVerify({ csp: OFFICIAL.replace(official, loose) });
    assert.equal(r.ok, false, `${name} with an added external source must be rejected`);
    assert.ok(r.issues.some(i => i.includes(name)), `${name} issue must name the directive`);
  }
});

test('R3-PAL-002 regression: default-src/object-src/base-uri with extra sources are rejected', async () => {
  for (const [name, official, loose] of [
    ['default-src', "default-src 'self'", "default-src 'self' https://evil.example"],
    ['object-src', "object-src 'none'", "object-src 'none' https://evil.example"],
    ['base-uri', "base-uri 'self'", "base-uri 'self' https://evil.example"]
  ]) {
    const r = await runVerify({ csp: OFFICIAL.replace(official, loose) });
    assert.equal(r.ok, false, `${name} with an extra source must be rejected (containment-only before)`);
    assert.ok(r.issues.some(i => i.includes(name)));
  }
});
