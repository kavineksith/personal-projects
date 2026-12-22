#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const INTEGRITY = join(ROOT, 'js/integrity.js');
const BIN = /\.(wasm|woff2?|png|ico)$/;   // binary entries: hash raw bytes, no text normalization (in sync with js/integrity.js)

const src = readFileSync(INTEGRITY, 'utf8');

// The FILES manifest lives inside integrity.js — parse it so the two can never drift.
// (Line comments inside the manifest are stripped so it stays self-documenting.)
const filesMatch = src.match(/const FILES = \[([\s\S]*?)\];/);
if (!filesMatch) throw new Error('FILES manifest not found in js/integrity.js');
const files = filesMatch[1].replace(/\/\/[^\n]*/g, '')
  .split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);

const lines = [];
for (const f of files) {
  let hash;
  if (BIN.test(f)) {
    // Binary surface (e.g. vendor/sql.js/sql-wasm.wasm, a webfont, an icon): hash the raw bytes.
    hash = createHash('sha256').update(readFileSync(join(ROOT, f))).digest('hex');
  } else {
    let text = readFileSync(join(ROOT, f), 'utf8').replace(/\r\n?/g, '\n');   // line-ending normalization
    // Self-hash normalization — must match js/integrity.js's own normalizeSelf(): a file cannot
    // contain its own hash (embedding the BASELINE changes integrity.js's bytes), so its own
    // entry is blanked to the fixed placeholder 'SELF' on BOTH sides before hashing.
    if (f === 'js/integrity.js') text = text.replace(/^  'js\/integrity\.js': '[0-9a-f]{64}',?$/m, "  'js/integrity.js': 'SELF'");
    hash = createHash('sha256').update(text, 'utf8').digest('hex');
  }
  lines.push(`  '${f}': '${hash}'`);
}

const block =
  `const BASELINE = {\n${lines.join(',\n')}\n};\n`;

const BASELINE_RE = /const BASELINE = \{[\s\S]*?\};\n(?=\/\* END BASELINE \*\/)/;
if (!BASELINE_RE.test(src)) throw new Error('BASELINE block not found in js/integrity.js');
const next = src.replace(BASELINE_RE, block);
if (next === src) {
  // The regenerated block is byte-identical to the embedded one — the baseline is already
  // current. Not an error: a hoster who re-runs the generator without changing a covered
  // file must get a clean exit 0, not a failure (the old code conflated this with "block
  // not found" and exited 1). The fixed-point check below still runs to confirm.
  console.log('gen-integrity: BASELINE already current — no changes needed.');
} else {
  writeFileSync(INTEGRITY, next);
}

// The self-entry converges only iteratively: writing run N's hashes changes the very bytes that
// js/integrity.js's own hash is computed over (only the self line is normalized away). Re-hash
// until the embedded self-entry is a fixed point (normally 2 passes, bounded at 5).
for (let i = 0; i < 5; i++) {
  const cur = readFileSync(INTEGRITY, 'utf8');
  let selfText = cur.replace(/\r\n?/g, '\n')   // same line-ending normalization as the runtime
    .replace(/^  'js\/integrity\.js': '[0-9a-f]{64}',?$/m, "  'js/integrity.js': 'SELF'");
  const selfHash = createHash('sha256').update(selfText, 'utf8').digest('hex');
  const embedded = cur.match(/'js\/integrity\.js': '([0-9a-f]{64})'/)?.[1];
  if (embedded === selfHash) { console.log(`gen-integrity: self-hash fixed point reached after ${i + 1} pass(es)`); break; }
  writeFileSync(INTEGRITY, cur.replace(/^  'js\/integrity\.js': '[0-9a-f]{64}',?$/m, `  'js/integrity.js': '${selfHash}',`));
}

console.log(`gen-integrity: embedded ${files.length} SHA-256 hashes into js/integrity.js`);
for (const f of files) console.log('  ', f);
