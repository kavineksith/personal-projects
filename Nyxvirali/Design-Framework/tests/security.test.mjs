// properties are "re-checked by the project's Node test suite (the
// framework-JS CSP/XSS-sink guard) on every build". These tests are that
// guard — each one maps to a documented claim:
//
//   - no `eval()` and no `new Function()`
//   - no `innerHTML`/`outerHTML`/`insertAdjacentHTML`, no
//     `document.write(ln)`, no dynamic `<script>`/`<style>`/`<iframe>`
//     injection (DOM construction uses the DOM API only)
//   - no inline event handlers emitted (the only ways to attach one from
//     script — markup sinks and `setAttribute("on…")` — are banned, and no
//     `javascript:` URLs exist)
//   - no runtime network APIs (`fetch`, `XMLHttpRequest`, `sendBeacon`,
//     `WebSocket`, `EventSource`)
//
// The runtime scan covers every `.js` file under `js/` — everything the
// npm tarball ships (files: ["js", …]) — so a sink cannot re-enter through
// the minified or bundle builds either.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUNTIME_FILES = readdirSync(join(root, 'js'))
  .filter((f) => f.endsWith('.js'))
  .sort();
const runtimeSources = RUNTIME_FILES.map((f) => [f, readFileSync(join(root, 'js', f), 'utf8')]);

test('the guard sees the shipped runtime files (js/*.js)', () => {
  // Non-vacuity: at minimum the documented runtime, its classic-script
  // bundle and the terser build must all be present and scanned.
  assert.ok(RUNTIME_FILES.includes('nyxvirali-design.js'), 'runtime source is scanned');
  assert.ok(RUNTIME_FILES.includes('nyxvirali-design.bundle.js'), 'bundle build is scanned');
  assert.ok(RUNTIME_FILES.includes('nyxvirali-design.min.js'), 'minified build is scanned');
  assert.ok(RUNTIME_FILES.length >= 3, `expected the shipped js/ files, got: ${RUNTIME_FILES.join(', ')}`);
});

test('runtime JS has no eval() and no new Function()', () => {
  for (const [file, src] of runtimeSources) {
    assert.doesNotMatch(src, /\beval\s*\(/, `${file}: eval() is banned (strict CSP has no unsafe-eval)`);
    assert.doesNotMatch(src, /new\s+Function\b/, `${file}: new Function() is banned (unsafe-eval)`);
  }
});

test('runtime JS has no HTML-injection sinks (innerHTML/insertAdjacentHTML/document.write/dynamic script)', () => {
  for (const [file, src] of runtimeSources) {
    assert.doesNotMatch(src, /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/,
      `${file}: markup sinks are banned — DOM must be built via createElement/appendChild/textContent`);
    assert.doesNotMatch(src, /document\.write(?:ln)?\s*\(/, `${file}: document.write() is banned`);
    assert.doesNotMatch(src, /createElement\(\s*['"](?:script|style|iframe|object|embed)['"]/i,
      `${file}: dynamic <script>/<style>/<iframe> injection is banned`);
    assert.doesNotMatch(src, /javascript\s*:/i, `${file}: javascript: URLs are banned`);
  }
});

test('runtime JS never attaches inline event handlers (setAttribute("on…"))', () => {
  // With markup sinks already banned above, setAttribute("on…") is the only
  // remaining script-side way to create an inline handler; ban it and the
  // strict-CSP claim ("no unsafe-inline needed for script handlers") holds.
  for (const [file, src] of runtimeSources) {
    assert.doesNotMatch(src, /setAttribute\(\s*['"]on[a-z]+['"]/i,
      `${file}: inline event-handler attributes must never be set (use addEventListener)`);
  }
});

test('runtime JS uses no network APIs', () => {
  for (const [file, src] of runtimeSources) {
    assert.doesNotMatch(src, /\bfetch\s*\(/, `${file}: fetch() is banned (no runtime network APIs)`);
    assert.doesNotMatch(src, /XMLHttpRequest/, `${file}: XMLHttpRequest is banned`);
    assert.doesNotMatch(src, /sendBeacon/, `${file}: sendBeacon is banned`);
    assert.doesNotMatch(src, /\bWebSocket\b/, `${file}: WebSocket is banned`);
    assert.doesNotMatch(src, /\bEventSource\b/, `${file}: EventSource is banned`);
  }
});

test('demo markup is free of inline event handlers and javascript: URLs', () => {
  // The component showcase is the page the QA probes serve under a real
  // Content-Security-Policy; its markup must stay handler-free (the demo's
  // own wiring script uses addEventListener — see demo/index.html).
  for (const file of ['demo/index.html', 'demo/vendor-loader.js']) {
    const src = readFileSync(join(root, file), 'utf8');
    const inlineHandler = src.match(/\son[a-z]+\s*=\s*["']/i);
    assert.ok(!inlineHandler, `${file}: no inline event handlers expected, found: ${inlineHandler?.[0]}`);
    assert.doesNotMatch(src, /javascript\s*:/i, `${file}: javascript: URLs are banned`);
  }
});
