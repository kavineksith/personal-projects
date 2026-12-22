// regression (duplicate panel ids when tabs mix integrator-provided and
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FakeDocument, installGlobals } from './helpers/fake-dom.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'src', 'js');
const { initTabs } = await import(join(src, 'components', 'tabs.js'));

function makeTabs(doc, { presetTab2Id } = {}) {
  const group = doc.createElement('div');
  group.setAttribute('data-xvrlui-tabs', '');
  const tab1 = doc.createElement('button');
  tab1.setAttribute('data-xvrlui-tab', 'a');
  const tab2 = doc.createElement('button');
  tab2.setAttribute('data-xvrlui-tab', 'b');
  if (presetTab2Id) tab2.id = presetTab2Id;
  const panel1 = doc.createElement('div');
  panel1.setAttribute('data-xvrlui-tab-panel', 'a');
  const panel2 = doc.createElement('div');
  panel2.setAttribute('data-xvrlui-tab-panel', 'b');
  group.append(tab1, tab2, panel1, panel2);
  group.querySelectorAll = (sel) => (String(sel).includes('tab-panel') ? [panel1, panel2] : [tab1, tab2]);
  const root = doc.createElement('div');
  root.append(group);
  root.querySelectorAll = () => [group];
  return { group, tab1, tab2, panel1, panel2, root, cleanups: [] };
}

test('mixed integrator-provided and generated tab ids yield unique panel ids (UIFW-007)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const { tab1, tab2, panel1, panel2, root, cleanups } = makeTabs(doc, { presetTab2Id: 'custom-tab-id' });
  initTabs(root, cleanups);
  assert.ok(panel1.id, 'panel 1 generated an id');
  assert.ok(panel2.id, 'panel 2 generated an id even though its tab has a preset id');
  assert.notEqual(panel1.id, panel2.id, `panel ids must be unique (got ${panel1.id} vs ${panel2.id})`);
  assert.equal(tab2.getAttribute('aria-controls'), panel2.id, 'aria-controls wired to its own panel');
  assert.equal(tab2.id, 'custom-tab-id', 'preset tab id untouched');
  assert.equal(panel2.getAttribute('aria-labelledby'), 'custom-tab-id', 'aria-labelledby back at its own tab');
});

test('two id-less tabs get distinct generated tab and panel ids', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const { tab1, tab2, panel1, panel2, root, cleanups } = makeTabs(doc);
  initTabs(root, cleanups);
  assert.notEqual(panel1.id, panel2.id, 'panel ids unique');
  assert.notEqual(tab1.id, tab2.id, 'tab ids unique');
  assert.match(tab1.id, /^xvrlui-tab-\d+$/, 'generated tab id format');
  assert.match(panel1.id, /^xvrlui-tabpanel-\d+$/, 'generated panel id format');
  assert.equal(tab1.getAttribute('aria-controls'), panel1.id);
  assert.equal(tab2.getAttribute('aria-controls'), panel2.id);
});

test('two separate tab groups never share generated ids', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const first = makeTabs(doc);
  const second = makeTabs(doc);
  initTabs(first.root, first.cleanups);
  initTabs(second.root, second.cleanups);
  const ids = [first.panel1.id, first.panel2.id, second.panel1.id, second.panel2.id];
  assert.equal(new Set(ids).size, ids.length, `all four panel ids distinct: ${ids.join(', ')}`);
});

test('first tab is selected by default and clicks activate a tab', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const { tab1, tab2, panel1, panel2, root, cleanups } = makeTabs(doc);
  initTabs(root, cleanups);
  assert.equal(tab1.getAttribute('aria-selected'), 'true', 'first tab selected');
  assert.equal(panel1.hidden, false);
  assert.equal(panel2.hidden, true, 'second panel hidden initially');
  tab2.fire('click');
  assert.equal(tab2.getAttribute('aria-selected'), 'true');
  assert.equal(panel2.hidden, false);
  assert.equal(panel1.hidden, true);
});

test('ArrowRight moves selection to the next tab (roving tabindex)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const { tab1, tab2, root, cleanups } = makeTabs(doc);
  initTabs(root, cleanups);
  tab1.fire('keydown', { key: 'ArrowRight' });
  assert.equal(tab2.getAttribute('aria-selected'), 'true', 'second tab activated');
  assert.ok(tab2._focused, 'focus moved to the activated tab');
});
