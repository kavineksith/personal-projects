// Behavioral tests: accordion id uniqueness and aria wiring (fake DOM).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FakeDocument, installGlobals } from './helpers/fake-dom.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'src', 'js');
const { initAccordions } = await import(join(src, 'components', 'accordion.js'));

// Build an accordion on the fake DOM: the root's querySelectorAll discovers
// the accordion, the accordion's discovers its triggers, and getTarget
// resolves each trigger's data-xvrlui-controls through the accordion's
// querySelector (bare-id semantics — same resolution order as getTarget).
function makeAccordion(doc) {
  const accordion = doc.createElement('div');
  accordion.setAttribute('data-xvrlui-accordion', 'single');
  const trigger = doc.createElement('button');
  trigger.setAttribute('data-xvrlui-accordion-trigger', '');
  trigger.setAttribute('aria-expanded', 'false');
  const panel = doc.createElement('div');
  accordion.append(trigger, panel);
  accordion.querySelectorAll = (sel) => (sel.includes('accordion-trigger') ? [trigger] : []);
  accordion.querySelector = (sel) => (sel === 'panel' ? panel : null);
  trigger.setAttribute('data-xvrlui-controls', 'panel');
  const root = doc.createElement('div');
  root.querySelectorAll = (sel) => (sel === '[data-xvrlui-accordion]' ? [accordion] : []);
  root.ownerDocument = doc;
  return { root, accordion, trigger, panel };
}

test('two accordions on one page generate no shared panel or trigger ids', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const a = makeAccordion(doc);
  const b = makeAccordion(doc);
  initAccordions(a.root, []);
  initAccordions(b.root, []);
  assert.ok(a.panel.id, 'panel A got an id');
  assert.ok(b.panel.id, 'panel B got an id');
  assert.notEqual(a.panel.id, b.panel.id, `panel ids differ (got ${a.panel.id} vs ${b.panel.id})`);
  assert.notEqual(a.trigger.id, b.trigger.id, 'trigger ids differ');
  assert.match(a.panel.id, /^xvrlui-accordion-panel-\d+-\d+$/, 'id keeps the xvrlui prefix format');
  assert.match(a.trigger.id, /^xvrlui-accordion-trigger-\d+-\d+$/, 'trigger id keeps the xvrlui prefix format');
});

test('accordion aria-controls points at its own panel and aria-labelledby back at its trigger', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const a = makeAccordion(doc);
  const b = makeAccordion(doc);
  initAccordions(a.root, []);
  initAccordions(b.root, []);
  assert.equal(a.trigger.getAttribute('aria-controls'), a.panel.id, 'aria-controls matches own panel id');
  assert.equal(b.trigger.getAttribute('aria-controls'), b.panel.id, 'second accordion wired to its own panel');
  assert.equal(a.panel.getAttribute('aria-labelledby'), a.trigger.id, 'panel labelled by its trigger');
  assert.equal(b.panel.getAttribute('aria-labelledby'), b.trigger.id, 'second panel labelled by its own trigger');
});

test('two triggers inside one accordion get distinct ids', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const accordion = doc.createElement('div');
  accordion.setAttribute('data-xvrlui-accordion', 'multiple');
  const triggers = [0, 1].map(() => {
    const trigger = doc.createElement('button');
    trigger.setAttribute('data-xvrlui-accordion-trigger', '');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('data-xvrlui-controls', 'panel');
    accordion.append(trigger);
    return trigger;
  });
  const panels = [0, 1].map(() => doc.createElement('div'));
  panels.forEach((p) => accordion.append(p));
  accordion.querySelectorAll = (sel) => (sel.includes('accordion-trigger') ? triggers : []);
  accordion.querySelector = (sel) => (sel === 'panel' ? panels[0] : null);
  const root = doc.createElement('div');
  root.querySelectorAll = (sel) => (sel === '[data-xvrlui-accordion]' ? [accordion] : []);
  root.ownerDocument = doc;
  initAccordions(root, []);
  assert.notEqual(triggers[0].id, triggers[1].id, 'intra-accordion ids also unique');
});

test('pre-existing integrator ids and aria-controls are preserved', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const { root, trigger, panel } = makeAccordion(doc);
  panel.id = 'custom-panel';
  doc._byId.set('custom-panel', panel);
  trigger.setAttribute('aria-controls', 'custom-panel');
  trigger.id = 'custom-trigger';
  initAccordions(root, []);
  assert.equal(trigger.getAttribute('aria-controls'), 'custom-panel', 'existing wiring untouched');
  assert.equal(panel.id, 'custom-panel', 'existing panel id untouched');
  assert.equal(panel.getAttribute('aria-labelledby'), 'custom-trigger');
});

test('accordion toggle flips aria-expanded and panel hidden state', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const { root, trigger, panel } = makeAccordion(doc);
  initAccordions(root, []);
  assert.equal(panel.hidden, true, 'collapsed initially (aria-expanded=false)');
  trigger.click();
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(panel.hidden, false);
  trigger.click();
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(panel.hidden, true);
});
