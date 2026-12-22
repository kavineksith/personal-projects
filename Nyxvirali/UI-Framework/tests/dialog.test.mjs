// plus dialog open/close wiring on the fake DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FakeElement, FakeDocument, installGlobals } from './helpers/fake-dom.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'src', 'js');
const { initDialogs } = await import(join(src, 'components', 'dialog.js'));
const { NyxUI } = await import(join(src, 'core', 'nyxui.js'));

test('initDialogs does not throw on a stub root with no global document (dialog.js:5)', () => {
  const savedDoc = globalThis.document;
  delete globalThis.document;
  try {
    const stubRoot = new FakeElement('div');
    stubRoot.ownerDocument = undefined; // detached element: ownerDocument missing
    stubRoot.querySelectorAll = () => [];
    const cleanups = [];
    initDialogs(stubRoot, cleanups); // must not throw ReferenceError
    assert.ok(Array.isArray(cleanups), 'initialization degraded to a no-op');
  } finally {
    if (savedDoc !== undefined) globalThis.document = savedDoc;
  }
});

test('initDialogs with no ownerDocument and no global document still wires a native dialog', () => {
  const savedDoc = globalThis.document;
  delete globalThis.document;
  try {
    const dlg = new FakeElement('dialog');
    dlg.querySelectorAll = () => [];
    const root = new FakeElement('div');
    root.querySelectorAll = (sel) => (sel.includes('dialog') ? [dlg] : []);
    root.ownerDocument = undefined;
    const cleanups = [];
    initDialogs(root, cleanups);
    assert.equal(typeof dlg.__nyxuiDialog?.open, 'function', 'dialog API still wired');
    // native dialog path does not need the doc; showModal/closed natively
    dlg.__nyxuiDialog.open(); // no trigger → opener falls back to doc.activeElement (doc is null here, guarded)
    assert.equal(dlg.open, true, 'native dialog opened via showModal');
    dlg.__nyxuiDialog.close();
    assert.equal(dlg.open, false);
  } finally {
    if (savedDoc !== undefined) globalThis.document = savedDoc;
  }
});

test('initDialogs wires open/close and focus restoration on a fallback (non-native) dialog', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const dlg = new FakeElement('div');
  dlg.showModal = undefined; // no showModal → fallback (non-native) path
  dlg.querySelectorAll = () => [];
  const opener = new FakeElement('button');
  const root = new FakeElement('div');
  root.querySelectorAll = (sel) => (sel === '[data-xvrlui-dialog]' ? [dlg] : (sel.includes('dialog-open') ? [opener] : []));
  root.ownerDocument = doc;
  dlg.ownerDocument = doc;
  opener.setAttribute('data-xvrlui-dialog-open', 'fallback-dialog');
  doc._byId.set('fallback-dialog', dlg);
  const cleanups = [];
  initDialogs(root, cleanups);
  assert.equal(dlg.hidden, true, 'fallback dialog hidden before open');
  opener.click(); // dialog open trigger
  assert.equal(dlg.hidden, false, 'fallback dialog unhidden');
  assert.equal(dlg.getAttribute('aria-hidden'), 'false');
  const closer = new FakeElement('button');
  closer.setAttribute('data-xvrlui-dialog-close', '');
  closer.closest = () => closer; // click handler resolves closers via closest()
  dlg.fire('click', { target: closer });
  assert.equal(dlg.hidden, true, 'closed via [data-xvrlui-dialog-close]');
});

// global document used to throw `TypeError: Cannot read properties of null
// (reading 'nodeType')` (getTarget dereferenced the null resolved doc). The
// throwing") must hold at this call site too.
function detachDialogMarkup() {
  const dlg = new FakeElement('dialog');
  dlg.querySelectorAll = () => [];
  const opener = new FakeElement('button');
  opener.setAttribute('data-xvrlui-dialog-open', '#ssr-dialog');
  const root = new FakeElement('div');
  root.ownerDocument = undefined; // detached element: no document anywhere
  root.querySelectorAll = (sel) => (sel === '[data-xvrlui-dialog]' ? [dlg] : (sel.includes('dialog-open') ? [opener] : []));
  return { dlg, opener, root };
}

test('initDialogs degrades (warn + skip) with a dialog-open trigger and no document (R3-UIFW-001)', () => {
  const savedDoc = globalThis.document;
  const savedWarn = console.warn;
  const warnings = [];
  console.warn = (msg) => { warnings.push(String(msg)); };
  delete globalThis.document;
  try {
    const { opener, root } = detachDialogMarkup();
    const cleanups = [];
    initDialogs(root, cleanups); // must not throw
    assert.ok(Array.isArray(cleanups), 'initialization degraded gracefully');
    assert.ok(warnings.some((w) => w.includes('no document resolved for initDialogs')),
      'degradation warning is visible');
    assert.equal((opener.listeners.click || []).length, 0,
      'DOM-dependent trigger wiring skipped when no document resolves');
  } finally {
    console.warn = savedWarn;
    if (savedDoc !== undefined) globalThis.document = savedDoc;
  }
});

test('NyxUI.init does not throw on a detached root with dialog markup and no document (R3-UIFW-001)', () => {
  const savedDoc = globalThis.document;
  const savedWarn = console.warn;
  console.warn = () => {};
  delete globalThis.document;
  try {
    const { root } = detachDialogMarkup();
    const api = NyxUI.init(root); // full crash surface: initDialogs runs inside init
    assert.equal(typeof api.destroy, 'function', 'init returned a usable api handle');
    api.destroy();
  } finally {
    console.warn = savedWarn;
    if (savedDoc !== undefined) globalThis.document = savedDoc;
  }
});
