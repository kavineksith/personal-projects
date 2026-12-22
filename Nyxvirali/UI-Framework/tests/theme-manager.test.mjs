// built-in/custom themes, unregister behavior.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FakeDocument, FakeElement, installGlobals } from './helpers/fake-dom.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'src', 'js');
const { NyxThemeManager } = await import(join(src, 'core', 'theme-manager.js'));

function freshManager() {
  const doc = new FakeDocument();
  installGlobals(doc);
  return { doc, el: doc.documentElement, tm: new NyxThemeManager(doc) };
}

test('getTheme returns the default when the stored attribute value is unknown', () => {
  const { el, tm } = freshManager();
  el.setAttribute('data-xvrlui-theme', '<script>alert(1)</script>');
  assert.equal(tm.getTheme(), 'visual-qr', 'hostile attribute value not echoed back');
  el.setAttribute('data-xvrlui-theme', 'not-a-theme');
  assert.equal(tm.getTheme(), 'visual-qr', 'unknown-but-well-formed value also falls back');
});

test('getTheme returns the stored value when it is a real theme (built-in or registered)', () => {
  const { el, tm } = freshManager();
  el.setAttribute('data-xvrlui-theme', 'dark');
  assert.equal(tm.getTheme(), 'dark');
  tm.registerTheme('oceanic', { primary: '#06d6a0' });
  el.setAttribute('data-xvrlui-theme', 'oceanic');
  assert.equal(tm.getTheme(), 'oceanic');
});

test('registerTheme rejects injection-shaped palette values', () => {
  const { tm } = freshManager();
  assert.throws(() => tm.registerTheme('evil', { primary: 'red;position:fixed' }), TypeError);
  assert.throws(() => tm.registerTheme('evil', { primary: 'javascript:alert(1)' }), TypeError);
  assert.throws(() => tm.registerTheme('evil', { primary: 'url(javascript:x)' }), TypeError);
  assert.throws(() => tm.registerTheme('evil', { 'background: url(x)': '#fff' }), TypeError);
  assert.throws(() => tm.registerTheme('evil', ['#fff']), TypeError, 'array palettes rejected');
});

test('registerTheme accepts valid colors and applies them via CSS custom properties', () => {
  const { el, tm } = freshManager();
  tm.registerTheme('brand', { primary: '#06d6a0' });
  tm.setTheme('brand');
  assert.equal(el.getAttribute('data-xvrlui-theme'), 'brand');
  assert.equal(el.style._props['--xvrlui-color-primary'], '#06d6a0');
});

test('setTheme rejects unknown/invalid names and protects built-ins', () => {
  const { tm } = freshManager();
  assert.throws(() => tm.setTheme('<script>'), TypeError);
  assert.throws(() => tm.setTheme('a b c'), TypeError);
  assert.throws(() => tm.setTheme(42), TypeError);
  assert.throws(() => tm.setTheme('nope'), RangeError, 'unknown theme name');
  assert.throws(() => tm.registerTheme('dark', { primary: '#fff' }), RangeError, 'built-in override blocked');
  assert.equal(tm.setTheme('dark'), 'dark', 'valid built-in works');
});

test('unregisterTheme refuses built-ins and resets an active custom theme', () => {
  const { tm } = freshManager();
  assert.equal(tm.unregisterTheme('dark'), false, 'built-in cannot be unregistered');
  tm.registerTheme('sunset', { primary: '#f97316' });
  tm.setTheme('sunset');
  assert.equal(tm.unregisterTheme('sunset'), true);
  assert.equal(tm.getTheme(), 'visual-qr', 'fell back to the default theme');
});

test('listThemes reports built-ins plus registered customs', () => {
  const { tm } = freshManager();
  tm.registerTheme('brand', { primary: '#06d6a0' });
  assert.deepEqual(tm.listThemes(), ['visual-qr', 'dark', 'ocean', 'brand']);
});
