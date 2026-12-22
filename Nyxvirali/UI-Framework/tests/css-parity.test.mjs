// tests/bundle.test.mjs) and the two compiled stylesheets. This suite gates the
// CSS artifacts and the dist directory itself:
//   (a) dist/css/nyxui.css and dist/css/nyxui.min.css must equal a fresh
//       in-test sass regeneration byte-for-byte (whole file: head, body and
//       tail), and
//   (b) dist/ must contain EXACTLY the three shipped artifacts, as regular
//       files — an injected extra file, a renamed/missing artifact or a
//       symlinked entry fails the suite, because package.json's `files` list
//       ships the whole dist/ directory to consumers.
// Before 1.0.6 nothing compared the shipped CSS against a fresh build, so
// hostile or stale CSS passed `npm test` green (while `npm run verify`
// silently overwrote the maintainer's tree — the shipped archive could keep
// the bad bytes; the same incident class as the 1.0.3 bundle drift).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildCss } from '../scripts/build-css.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// The three shipped artifacts, relative to dist/ (must stay in sync with
// package.json `files` + the build scripts; the manifest test below enforces
// this set against the real directory contents).
const SHIPPED = ['css/nyxui.css', 'css/nyxui.min.css', 'js/nyxui.bundle.js'];

test('dist/css/nyxui.css equals a fresh whole-file sass regeneration (R4-UIFW-001)', () => {
  const regenerated = buildCss(root).find(({ file }) => file === 'dist/css/nyxui.css');
  const shipped = readFileSync(join(root, 'dist', 'css', 'nyxui.css'), 'utf8');
  assert.equal(shipped, regenerated.css,
    'dist/css/nyxui.css differs from a fresh regeneration (stale or hand-edited, incl. head/tail) — run: npm run build:css');
});

test('dist/css/nyxui.min.css equals a fresh whole-file sass regeneration (compressed)', () => {
  const regenerated = buildCss(root).find(({ file }) => file === 'dist/css/nyxui.min.css');
  const shipped = readFileSync(join(root, 'dist', 'css', 'nyxui.min.css'), 'utf8');
  assert.equal(shipped, regenerated.css,
    'dist/css/nyxui.min.css differs from a fresh regeneration (stale or hand-edited, incl. head/tail) — run: npm run build:css');
});

test('dist contains exactly the three shipped artifacts — no extra files, none missing', () => {
  const expected = new Set(SHIPPED);
  const found = new Set();
  const walk = (rel) => {
    for (const entry of readdirSync(join(root, 'dist', rel), { withFileTypes: true })) {
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(child);
      else found.add(child); // symlinks/special entries count as files: only regular files are expected
    }
  };
  walk('');
  const extra = [...found].filter((f) => !expected.has(f));
  const missing = [...expected].filter((f) => !found.has(f));
  assert.equal(extra.length, 0,
    `unmanifested files in dist/ would ship to consumers (package.json files list ships dist): ${extra.join(', ')}`);
  assert.equal(missing.length, 0, `shipped artifact(s) missing from dist/: ${missing.join(', ')}`);
});

test('dist artifacts are regular files (no symlinks or special entries)', () => {
  for (const rel of SHIPPED) {
    const st = lstatSync(join(root, 'dist', rel));
    assert.ok(st.isFile(),
      `dist/${rel} is not a regular file (${st.isSymbolicLink() ? 'symlink' : 'special entry'}) — the release build writes regular files; run: npm run build`);
  }
});
