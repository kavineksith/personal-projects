#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const BIN = /\.(wasm|woff2?|png|ico)$/;   // in sync with js/integrity.js and scripts/gen-integrity.mjs

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('verify-dist: FAIL — dist/index.html missing. Run `npm run build` first.');
  process.exit(1);
}

// The manifest + baseline, parsed from the SHIPPED dist/js/integrity.js (not the source).
const src = readFileSync(join(DIST, 'js/integrity.js'), 'utf8');
const files = src.match(/const FILES = \[([\s\S]*?)\];/)[1].replace(/\/\/[^\n]*/g, '')
  .split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
const baseline = {};
for (const m of src.matchAll(/'([^']+)': '([0-9a-f]{64})'/g)) baseline[m[1]] = m[2];

let ok = 0;
const bad = [];
for (const f of files) {
  const p = join(DIST, f);
  if (!existsSync(p)) { bad.push({ f, why: 'missing from dist/' }); continue; }
  let hash;
  if (BIN.test(f)) hash = createHash('sha256').update(readFileSync(p)).digest('hex');
  else {
    let text = readFileSync(p, 'utf8').replace(/\r\n?/g, '\n');
    if (f === 'js/integrity.js') text = text.replace(/^  'js\/integrity\.js': '[0-9a-f]{64}',?$/m, "  'js/integrity.js': 'SELF'");
    hash = createHash('sha256').update(text, 'utf8').digest('hex');
  }
  if (hash === baseline[f]) ok++;
  else bad.push({ f, why: `sha256 mismatch (expected ${baseline[f]}, got ${hash})` });
}
console.log(`verify-dist: integrity baseline over dist/: ${ok}/${files.length} match, ${bad.length} mismatch`);
for (const b of bad) console.log('  BROKEN', b.f, '—', b.why);

// Deploy-critical files (the URLs a hoster must serve with 200).
const PROBES = ['index.html', 'js/app.js', 'js/theme-boot.js', 'vendor/sql.js/sql-wasm.js',
  'vendor/sql.js/sql-wasm.wasm', 'vendor/sortablejs/Sortable.min.js', 'vendor/html2canvas/html2canvas.min.js',
  'sw.js', 'css/app.css', 'manifest.json', 'icons/icon.svg'];
const missing = PROBES.filter(p => !existsSync(join(DIST, p)));
console.log(`verify-dist: probe files present: ${PROBES.length - missing.length}/${PROBES.length}` + (missing.length ? ` (missing: ${missing.join(', ')})` : ''));

// dist/ is the exact tree a deployment serves, so walk it and diff against the manifest.
const uncovered = [];
const walkDist = dir => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walkDist(p);
    else if (!files.includes(relative(DIST, p).split(sep).join('/'))) uncovered.push(p);
  }
};
walkDist(DIST);
if (uncovered.length)
  console.log(`verify-dist: uncovered served files: ${uncovered.length} (e.g. ${uncovered.slice(0, 3).map(p => relative(DIST, p)).join(', ')}${uncovered.length > 3 ? ', …' : ''}) — add them to the FILES manifest and regenerate (node scripts/gen-integrity.mjs)`);
else
  console.log('verify-dist: completeness — every served dist/ file is in the integrity manifest.');

if (bad.length || missing.length || uncovered.length) {
  console.error('verify-dist: FAIL — the built image would NOT boot past the integrity self-check.');
  process.exit(1);
}
console.log('verify-dist: OK — dist/ is a bootable, byte-faithful app image.');
