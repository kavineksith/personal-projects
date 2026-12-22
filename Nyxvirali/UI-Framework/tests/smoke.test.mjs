import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

test('package.json is valid JSON with required fields', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.name, 'name is set');
  assert.ok(pkg.version, 'version is set');
  assert.ok(pkg.license === 'MIT', 'license is MIT');
  assert.ok(pkg.description, 'description is set');
});

test('LICENSE file exists', () => {
  assert.ok(existsSync(join(root, 'LICENSE')), 'LICENSE present');
});

test('README exists', () => {
  assert.ok(existsSync(join(root, 'README.md')), 'README present');
});

test('core source directories exist', () => {
  assert.ok(existsSync(join(root, 'dist')), 'dist/ present');
});

test('main CSS bundle exists', () => {
  assert.ok(existsSync(join(root, 'dist', 'css', 'nyxui.css')), 'dist/css/nyxui.css present');
});

test('runtime JS entry exists', () => {
  assert.ok(existsSync(join(root, 'src', 'js', 'nyxui.js')), 'src/js/nyxui.js present');
});

test('optional jQuery adapter exists and parses', async () => {
  const mod = await import(join(root, 'src', 'js', 'adapters', 'jquery.js'));
  assert.equal(typeof mod.installJQueryAdapter, 'function');
});
