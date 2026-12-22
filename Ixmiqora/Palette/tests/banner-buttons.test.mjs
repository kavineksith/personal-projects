// Unit tests for the error-banner Retry/Reload button wiring (js/theme-boot.js + index.html).
// dead under the strict CSP (script-src has no 'unsafe-inline'); the buttons are now wired with
// addEventListener from js/theme-boot.js — which runs BEFORE the app boots, so they must work even
// when js/app.js itself fails to load (the #fatal case).
// Run via: npm test   (glob tests/*.test.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const html = readFileSync(new URL('index.html', ROOT), 'utf8');
const boot = readFileSync(new URL('js/theme-boot.js', ROOT), 'utf8');

test('PAL-009 regression: index.html carries no inline event handlers (CSP would block them)', () => {
  // Any inline on* handler is dead code under script-src 'self' 'wasm-unsafe-eval'.
  const inline = html.match(/\son[a-z]+\s*=/g) || [];
  assert.deepEqual(inline, [], `index.html must not contain inline event handlers, found: ${inline.join(', ')}`);
});

test('PAL-009 regression: the three banner buttons exist and are wired by theme-boot.js', () => {
  for (const id of ['fatal-retry', 'stale-reload', 'persist-fail-retry']) {
    assert.ok(html.includes(`id="${id}"`), `index.html must carry the ${id} button`);
    assert.ok(boot.includes(`'${id}'`), `js/theme-boot.js must wire the ${id} button`);
  }
  // The wiring must be addEventListener-based (not an inline handler), and must run even when the
  // rest of the app fails: theme-boot.js is the FIRST script in <head>.
  assert.ok(/addEventListener\('click'/.test(boot), 'buttons must be wired with addEventListener');
  const head = html.slice(0, html.indexOf('</head>'));
  const firstScript = head.match(/<script[^>]*src="([^"]+)"/);
  assert.equal(firstScript?.[1], 'js/theme-boot.js', 'theme-boot.js must be the first script in <head>');
});

test('PAL-009 behavior: evaluating theme-boot.js under a fake DOM wires reload handlers', () => {
  const wired = [];
  const reload = () => {};
  const buttons = { 'fatal-retry': {}, 'stale-reload': {}, 'persist-fail-retry': {} };
  for (const [id, b] of Object.entries(buttons)) b.addEventListener = (ev, fn) => wired.push([id, ev, fn]);
  globalThis.document = {
    cookie: '',
    readyState: 'complete',                       // wire() must run immediately (not wait for DOMContentLoaded)
    getElementById: id => buttons[id] || null,
    documentElement: { dataset: {} }
  };
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.location = { reload };
  // theme-boot.js is a classic script — evaluate it exactly like a <script src> would.
  new Function(boot)();
  assert.equal(wired.length, 3, `all three banner buttons must get listeners, wired=${wired.length}`);
  for (const [id, ev, fn] of wired) {
    assert.ok(buttons[id], `listener attached to the right button (${id})`);
    assert.equal(ev, 'click');
    assert.equal(typeof fn, 'function');
    // Clicking must call location.reload — the recovery action the CSP killed in v1.0.1.
    let reloaded = 0;
    globalThis.location = { reload: () => { reloaded++; } };
    fn();
    assert.equal(reloaded, 1, `${id} click must reload the page`);
  }
});
