// Behavioral tests: toast rendering — textContent path (no HTML injection),
// variant whitelist, dismissible/close button, live-region role.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FakeDocument, installGlobals } from './helpers/fake-dom.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'src', 'js');
const { showToast } = await import(join(src, 'components', 'toast.js'));

test('toast message is rendered as text, never HTML (hostile markup stays literal)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const payload = '<img src=x onerror=alert(1)>';
  const { element } = showToast(payload, { document: doc, duration: 0 });
  assert.ok(element.textContent.startsWith(payload), 'markup landed verbatim in a text node');
  assert.ok(element.children.every((c) => c.tagName === 'BUTTON'), 'no element children parsed out of the message (close button only)');
});

test('toast variant is pattern-validated; hostile variant drops the modifier class', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const ok = showToast('m', { document: doc, variant: 'success', duration: 0 });
  assert.equal(ok.element.className, 'xvrlui-toast xvrlui-toast--success');
  const hostile = showToast('m', { document: doc, variant: '"><script>alert(1)</script>', duration: 0 });
  assert.equal(hostile.element.className, 'xvrlui-toast', 'only the base class survives');
});

test('toast duration is clamped to the setTimeout ceiling (UIFW-012)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const delays = [];
  const originalSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, delay) => { delays.push(delay); return originalSetTimeout(fn, 0); };
  try {
    const huge = showToast('m', { document: doc, duration: 1e308, dismissible: false });
    assert.equal(delays[0], 2 ** 31 - 1, 'a finite-but-huge duration is clamped to 2^31-1 ms');
    huge.dismiss();
    const negative = showToast('m', { document: doc, duration: -5, dismissible: false });
    assert.equal(negative.element.parentNode !== null, true, 'negative duration renders without a timer');
    negative.dismiss();
  } finally {
    globalThis.setTimeout = originalSetTimeout;
  }
});

test('toast closeLabel is textContent and close button dismisses', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const label = '<b>Dismiss</b>';
  const { element, dismiss } = showToast('m', { document: doc, closeLabel: label, duration: 0 });
  const close = element.children.find((c) => c.tagName === 'BUTTON');
  assert.ok(close, 'close button rendered (dismissible defaults to true)');
  assert.equal(close.textContent, label, 'label is literal text');
  dismiss();
  assert.equal(element.parentNode, null, 'toast removed from the region');
});

test('toast assertive option switches role between status and alert', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  assert.equal(showToast('m', { document: doc, duration: 0 }).element.getAttribute('role'), 'status');
  assert.equal(showToast('m', { document: doc, assertive: true, duration: 0 }).element.getAttribute('role'), 'alert');
});

test('toast without any document available throws a clear error (no crash-by-ReferenceError)', () => {
  const savedDoc = globalThis.document;
  delete globalThis.document;
  try {
    assert.throws(() => showToast('m', { duration: 0 }), /requires a document body/);
  } finally {
    if (savedDoc !== undefined) globalThis.document = savedDoc;
  }
});
