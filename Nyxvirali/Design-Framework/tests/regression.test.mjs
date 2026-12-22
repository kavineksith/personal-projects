import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const JIT_ENTRY = join(root, 'scss', 'nyxvirali-design.jit.scss');
const JIT_DIST = join(root, 'dist', 'nyxvirali-design.jit.css');

// ---------------------------------------------------------------------------
// and never clobber the shipped artifact when compilation fails.
// ---------------------------------------------------------------------------

test('build:jit compiles the JIT entry point and is byte-reproducible', () => {
  const before = readFileSync(JIT_DIST, 'utf8');
  const keep = readFileSync(join(root, 'scss', '_jit-keep.scss'), 'utf8');
  const result = spawnSync('npm', ['run', 'build:jit'], { cwd: root, encoding: 'utf8', timeout: 120000 });
  assert.strictEqual(result.status, 0, `build:jit must exit 0, got:\n${result.stdout}\n${result.stderr}`);
  const out = `${result.stdout}\n${result.stderr}`;
  assert.ok(!out.includes('Error:'), `no compiler error expected, got: ${out}`);
  const after = readFileSync(JIT_DIST, 'utf8');
  assert.ok(after.length > 100000, `JIT artifact must be real CSS (got ${after.length} bytes)`);
  assert.ok(after.includes('@layer'), 'JIT artifact must contain compiled CSS layers');
  // source + content must reproduce the committed artifact byte-for-byte.
  assert.strictEqual(after, before, 'dist/nyxvirali-design.jit.css must be reproducible from source');
  assert.strictEqual(readFileSync(join(root, 'scss', '_jit-keep.scss'), 'utf8'), keep,
    'scss/_jit-keep.scss must be reproducible from the repo content');
}, { timeout: 180000 });

test('a broken JIT entry never clobbers dist/nyxvirali-design.jit.css', () => {
  const before = readFileSync(JIT_DIST, 'utf8');
  const original = readFileSync(JIT_ENTRY, 'utf8');
  try {
    // Reproduce the shipped 1.0.3 defect: import the (renamed) module by its
    // old name so the sass step fails, then run the real build:jit script.
    writeFileSync(JIT_ENTRY, original.replace('@use "nyxvirali-design";', '@use "nyxvirali";'));
    const result = spawnSync('npm', ['run', 'build:jit'], { cwd: root, encoding: 'utf8', timeout: 120000 });
    assert.notStrictEqual(result.status, 0, 'build:jit must fail on a broken entry');
    const after = readFileSync(JIT_DIST, 'utf8');
    assert.strictEqual(after, before, 'the shipped JIT artifact must be untouched by a failed build');
    assert.ok(!after.includes('Error:'), 'no error-CSS page may be written to dist/');
  } finally {
    writeFileSync(JIT_ENTRY, original);
  }
}, { timeout: 180000 });

// ---------------------------------------------------------------------------
// framework abstracts via the documented load path.
// ---------------------------------------------------------------------------

const PLUGINS = [
  ['typography', '.prose'],
  ['forms', '.form-reset'],
  ['container-queries', '.container-query'],
  ['_template', '.nyxdf-text-shadow-sm'],
];

for (const [plugin, marker] of PLUGINS) {
  test(`packages/${plugin} compiles (load-path form)`, () => {
    const entry = join(root, 'packages', plugin, 'scss', '_index.scss');
    const result = spawnSync('npx', ['sass', '--load-path=scss', '--no-source-map', entry], {
      cwd: root, encoding: 'utf8', timeout: 60000,
    });
    assert.strictEqual(result.status, 0, `packages/${plugin} must compile:\n${result.stderr}`);
    assert.ok(result.stdout.length > 100, `packages/${plugin} must emit CSS (got ${result.stdout.length} bytes)`);
    assert.ok(result.stdout.includes(marker), `packages/${plugin} CSS must contain ${marker}`);
  });
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------

test('every consumed --nyxdf-* custom property is defined in dist', () => {
  const css = readFileSync(join(root, 'dist', 'nyxvirali-design.css'), 'utf8');
  const defined = new Set();
  for (const m of css.matchAll(/(--nyxdf-[a-z0-9-]+)\s*:/g)) defined.add(m[1]);
  const consumedNoFallback = new Set();
  for (const m of css.matchAll(/var\((--nyxdf-[a-z0-9-]+)\)/g)) consumedNoFallback.add(m[1]);
  assert.ok(defined.size > 50, `token definitions found (${defined.size})`);
  const missing = [...consumedNoFallback].filter((v) => !defined.has(v));
  assert.deepStrictEqual(missing, [],
    `consumed --nyxdf-* tokens without a definition and without a fallback: ${missing.join(', ')}`);
  // regression guard for the 1.0.3 rename bug: the tint token must exist and
  // be referenced by the nyxvirali colour utilities.
  assert.ok(defined.has('--nyxdf-tint'), '--nyxdf-tint must be defined');
  assert.ok(css.includes('var(--nyxdf-tint)'), '--nyxdf-tint must be consumed');
});

// ---------------------------------------------------------------------------
// the compiled dist (or the demo's own inline chrome styles).
// ---------------------------------------------------------------------------

test('every class in demo/index.html resolves against dist or the demo chrome CSS', () => {
  const html = readFileSync(join(root, 'demo', 'index.html'), 'utf8');
  const distCss = readFileSync(join(root, 'dist', 'nyxvirali-design.min.css'), 'utf8');
  const styleBlocks = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
  const haystack = `${distCss}\n${styleBlocks}`;

  const classTokens = new Set();
  for (const m of html.matchAll(/class="([^"]+)"/g)) {
    for (const c of m[1].split(/\s+/)) if (c) classTokens.add(c);
  }
  assert.ok(classTokens.size > 100, `demo classes extracted (${classTokens.size})`);

  const missing = [];
  for (const c of classTokens) {
    // CSS-escape every char outside the safe class-name set, then require the
    // selector to end at a token boundary (so .p-2 does not match .p-20).
    const cssEscaped = c.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`);
    const re = new RegExp(`\\.${cssEscaped.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`);
    if (!re.test(haystack)) missing.push(c);
  }
  assert.deepStrictEqual(missing, [], `demo classes with no rule in dist/ or the demo chrome CSS: ${missing.join(', ')}`);
});
