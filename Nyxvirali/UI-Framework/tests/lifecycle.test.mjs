// so markup injected after the first call is wired. docs/JAVASCRIPT.md used to
// claim this was safe while the second init returned the cached api and never
// re-scanned, leaving injected components inert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FakeDocument, installGlobals } from './helpers/fake-dom.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'src', 'js');
const { NyxUI } = await import(join(src, 'core', 'nyxui.js'));

function makeRoot(doc) {
  const root = doc.createElement('div');
  root.ownerDocument = doc;
  root.querySelectorAll = () => [];
  return root;
}

// A tabs group "injected" into the root after the first init call.
function injectTabsGroup(root, doc) {
  const group = doc.createElement('div');
  group.setAttribute('data-xvrlui-tabs', '');
  const tab1 = doc.createElement('button');
  tab1.setAttribute('data-xvrlui-tab', 'a');
  const tab2 = doc.createElement('button');
  tab2.setAttribute('data-xvrlui-tab', 'b');
  const panel1 = doc.createElement('div');
  panel1.setAttribute('data-xvrlui-tab-panel', 'a');
  const panel2 = doc.createElement('div');
  panel2.setAttribute('data-xvrlui-tab-panel', 'b');
  group.append(tab1, tab2, panel1, panel2);
  group.querySelectorAll = (sel) => (String(sel).includes('tab-panel') ? [panel1, panel2] : [tab1, tab2]);
  root.querySelectorAll = (sel) => (sel === '[data-xvrlui-tabs]' ? [group] : []);
  return { group, tab1, tab2, panel1, panel2 };
}

test('init() called again after injecting markup wires the new markup (UIFW-019)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const root = makeRoot(doc);
  NyxUI.init(root);
  const { tab1, tab2, panel2 } = injectTabsGroup(root, doc);
  NyxUI.init(root); // re-scan: the injected tabs must now be bound
  assert.equal(tab1.getAttribute('aria-selected'), 'true', 'injected group initialized');
  tab2.fire('click');
  assert.equal(tab2.getAttribute('aria-selected'), 'true', 'injected tab 2 responds to clicks');
  assert.equal(panel2.hidden, false, 'injected panel 2 shown');
  assert.ok(tab1.id && tab2.id, 'generated ids assigned to the injected tabs');
});

test('repeated init() does not double-bind listeners', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const root = makeRoot(doc);
  NyxUI.init(root);
  const { tab2 } = injectTabsGroup(root, doc);
  NyxUI.init(root);
  NyxUI.init(root); // third scan of the same markup
  tab2.fire('click');
  assert.equal(tab2.getAttribute('aria-selected'), 'true', 'still functional after multiple re-scans');
  assert.equal((tab2.listeners.click || []).length, 1, 'exactly one click listener per element (no duplicates)');
});

test('a stale api handle cannot tear down a newer scan of the same root', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const root = makeRoot(doc);
  const first = NyxUI.init(root);
  injectTabsGroup(root, doc);
  const second = NyxUI.init(root);
  assert.notEqual(first, second, 're-scan produced a fresh api');
  first.destroy(); // stale handle — must be a no-op for the current scan
  const group = root.querySelectorAll('[data-xvrlui-tabs]')[0];
  const tab2 = group.children.filter((child) => child.tagName === 'BUTTON')[1];
  tab2.fire('click');
  assert.equal(tab2.getAttribute('aria-selected'), 'true', 'current scan still wired after stale destroy()');
  NyxUI.destroy(root); // real teardown removes the listeners
  assert.equal((tab2.listeners.click || []).length, 0, 'listeners removed on destroy');
});

test('destroy() then init() re-wires components (round trip)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const root = makeRoot(doc);
  NyxUI.init(root);
  const { tab2 } = injectTabsGroup(root, doc);
  NyxUI.init(root);
  NyxUI.destroy(root);
  tab2.fire('click');
  assert.notEqual(tab2.getAttribute('aria-selected'), 'true', 'no listeners after destroy');
  NyxUI.init(root);
  tab2.fire('click');
  assert.equal(tab2.getAttribute('aria-selected'), 'true', 're-init re-wired the tabs');
});
