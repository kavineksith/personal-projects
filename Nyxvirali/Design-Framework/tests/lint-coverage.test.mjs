import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// ---------------------------------------------------------------------------
// repo root or under demo/) used to pass `npm run lint` silently. The gate
// now (a) globs root and demo/ explicitly and (b) runs
// scripts/check-scss-inventory.mjs, which fails if ANY .scss file in the
// repo is not matched by a lint glob — so the coverage boundary can only
// change loudly.
//
// so a .scss-named SYMLINK was invisible — a docs/linked.scss -> scss/real.scss
// escaped both stylelint and the inventory. Semantics (documented in the
// script header): coverage is decided BY PATH — a .scss-named non-directory
// entry must be matched by a lint glob at its own path, and a symlink at a
// covered path must additionally stat-resolve to a regular file (stylelint's
// globber follows such links, but silently skips the unresolvable ones).
// A covered TARGET therefore never covers an uncovered LINK.
//
// the 1.0.7 header claimed its contents are "inventoried at their real
// location" — false when that real location is outside the walked tree: a
// docs/pkglink -> ../node_modules/evilpkg{hidden.scss} hid hidden.scss from
// BOTH gates with `npm run lint` green (60 files "all covered"). The
// checker now resolves every directory symlink's realpath: inside the repo
// and outside node_modules/.git the contents really are inventoried at
// their real location (link stays silent); outside the repo or inside a
// skipped directory the contents are reachable nowhere and the link fails
// loudly, naming itself, its realpath, and why.
// ---------------------------------------------------------------------------

const LINT_GLOBS = ['scss/**/*.scss', 'packages/*/scss/**/*.scss', 'demo/**/*.scss', '*.scss'];

test('npm run lint covers scss/, packages/*/scss/, demo/ and the repo root', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const lint = pkg.scripts.lint;
  assert.ok(lint.startsWith('stylelint '), 'lint script must invoke stylelint');
  const globs = [...lint.split('&&')[0].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const g of LINT_GLOBS) {
    assert.ok(globs.includes(g), `lint globs must cover ${g} (got: ${globs.join(', ')})`);
  }
  assert.ok(lint.includes('scripts/check-scss-inventory.mjs'),
    'lint gate must run the scss-coverage inventory');
});

test('the scss-coverage inventory passes on this repo (no uncovered .scss file)', () => {
  const result = spawnSync(process.execPath, [join(root, 'scripts', 'check-scss-inventory.mjs')], {
    cwd: root,
    encoding: 'utf8',
    timeout: 60000,
  });
  assert.strictEqual(result.status, 0,
    `every repo .scss file must be covered by the lint globs, got:\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /all covered by the lint globs/, 'inventory summary printed');
});

test('an uncovered .scss file fails the inventory (non-vacuous)', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'nyxdf-lintcov-'));
  const checker = join(scratch, 'scripts', 'check-scss-inventory.mjs');
  try {
    mkdirSync(join(scratch, 'scripts'));
    writeFileSync(checker, readFileSync(join(root, 'scripts', 'check-scss-inventory.mjs'), 'utf8'));
    // Same lint script shape as the real package.json.
    const lintScript = `stylelint ${LINT_GLOBS.map((g) => `'${g}'`).join(' ')} && node scripts/check-scss-inventory.mjs`;
    writeFileSync(join(scratch, 'package.json'), JSON.stringify({ name: 'lintcov-scratch', scripts: { lint: lintScript } }));

    // Covered locations: scss/, packages/*/scss/ (any depth), demo/ (any
    // depth, including nested), and the repo root.
    mkdirSync(join(scratch, 'scss'), { recursive: true });
    mkdirSync(join(scratch, 'packages', 'typography', 'scss', 'deep'), { recursive: true });
    mkdirSync(join(scratch, 'demo', 'sub'), { recursive: true });
    writeFileSync(join(scratch, 'scss', 'a.scss'), '$a: 1;\n');
    writeFileSync(join(scratch, 'packages', 'typography', 'scss', 'deep', 'b.scss'), '$b: 1;\n');
    writeFileSync(join(scratch, 'demo', 'c.scss'), '$c: 1;\n');
    writeFileSync(join(scratch, 'demo', 'sub', 'd.scss'), '$d: 1;\n');
    writeFileSync(join(scratch, 'root-level.scss'), '$e: 1;\n');
    let result = spawnSync(process.execPath, [checker], { cwd: scratch, encoding: 'utf8', timeout: 60000 });
    assert.strictEqual(result.status, 0, `all-covered tree must pass, got:\n${result.stdout}\n${result.stderr}`);

    // Uncovered locations must fail loudly: a stray stylesheet anywhere
    // else (docs/, assets/) is invisible to the lint gate without this.
    mkdirSync(join(scratch, 'docs'), { recursive: true });
    mkdirSync(join(scratch, 'assets'), { recursive: true });
    writeFileSync(join(scratch, 'docs', 'evil.scss'), '$x: 1;\n');
    writeFileSync(join(scratch, 'assets', 'evil.scss'), '$x: 1;\n');
    result = spawnSync(process.execPath, [checker], { cwd: scratch, encoding: 'utf8', timeout: 60000 });
    assert.notStrictEqual(result.status, 0, 'an uncovered .scss file must fail the inventory');
    const output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /docs\/evil\.scss/, 'the uncovered file must be named');
    assert.match(output, /assets\/evil\.scss/, 'every uncovered file must be named');
    assert.ok(!output.includes('root-level.scss'), 'root-level scss is covered by the *.scss glob');
    assert.ok(!output.includes('demo/sub/d.scss'), 'nested demo scss is covered');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

// lint-script shape as the real package.json and one covered .scss file.
function makeSymlinkScratch() {
  const scratch = mkdtempSync(join(tmpdir(), 'nyxdf-lintsym-'));
  mkdirSync(join(scratch, 'scripts'));
  writeFileSync(join(scratch, 'scripts', 'check-scss-inventory.mjs'),
    readFileSync(join(root, 'scripts', 'check-scss-inventory.mjs'), 'utf8'));
  const lintScript = `stylelint ${LINT_GLOBS.map((g) => `'${g}'`).join(' ')} && node scripts/check-scss-inventory.mjs`;
  writeFileSync(join(scratch, 'package.json'), JSON.stringify({ name: 'lintsym-scratch', scripts: { lint: lintScript } }));
  mkdirSync(join(scratch, 'scss'), { recursive: true });
  writeFileSync(join(scratch, 'scss', 'real.scss'), '$a: 1;\n');
  return scratch;
}

const runChecker = (scratch) =>
  spawnSync(process.execPath, [join(scratch, 'scripts', 'check-scss-inventory.mjs')],
    { cwd: scratch, encoding: 'utf8', timeout: 60000 });

test('a .scss-named SYMLINK outside every lint glob fails the inventory loudly (R4B-DFW-001)', () => {
  const scratch = makeSymlinkScratch();
  try {
    mkdirSync(join(scratch, 'docs'), { recursive: true });
    symlinkSync('../scss/real.scss', join(scratch, 'docs', 'linked.scss'));
    let result = runChecker(scratch);
    assert.notStrictEqual(result.status, 0, 'a symlinked .scss outside every glob must fail the inventory');
    let output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /docs\/linked\.scss/, 'the uncovered symlink must be named');

    // A dangling symlink must fail too, whatever its intended target was.
    symlinkSync('../scss/nope.scss', join(scratch, 'docs', 'broken.scss'));
    result = runChecker(scratch);
    assert.notStrictEqual(result.status, 0, 'a dangling .scss symlink must fail the inventory');
    output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /docs\/linked\.scss/, 'the uncovered symlink must still be named');
    assert.match(output, /docs\/broken\.scss/, 'the dangling symlink must be named');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('a .scss-named symlink AT a covered path passes, but only if it stat-resolves to a file (R4B-DFW-001 semantics)', () => {
  const scratch = makeSymlinkScratch();
  try {
    mkdirSync(join(scratch, 'demo'), { recursive: true });
    // Covered path (demo/**) + resolvable target: stylelint's globber follows
    // the link and lints the target's content, so the inventory passes.
    symlinkSync('../scss/real.scss', join(scratch, 'demo', 'linked.scss'));
    symlinkSync('scss/real.scss', join(scratch, 'rootlink.scss'));
    let result = runChecker(scratch);
    assert.strictEqual(result.status, 0,
      `covered-path symlinks must pass, got:\n${result.stdout}\n${result.stderr}`);

    // Covered path but unresolvable (broken): stylelint's globber silently
    // skips such links, so the inventory must fail loudly instead.
    symlinkSync('../scss/nope.scss', join(scratch, 'demo', 'broken.scss'));
    result = runChecker(scratch);
    assert.notStrictEqual(result.status, 0, 'a broken .scss symlink at a covered path must fail the inventory');
    const output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /demo\/broken\.scss/, 'the broken symlink must be named');
    assert.ok(!output.includes('demo/linked.scss'), 'the resolvable covered-path symlink stays covered');
    assert.ok(!output.includes('rootlink.scss'), 'the root-level covered symlink stays covered');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('a DIRECTORY symlink into node_modules/ or outside the repo fails the inventory loudly (R5-DFW-002)', () => {
  const scratch = makeSymlinkScratch();
  try {
    // — hidden.scss is matched by no lint glob at the link's path AND never
    // walked at the target's path (node_modules/ is skipped), yet 1.0.7's
    // inventory reported "all covered". It must fail loudly now.
    mkdirSync(join(scratch, 'docs'), { recursive: true });
    mkdirSync(join(scratch, 'node_modules', 'evilpkg'), { recursive: true });
    writeFileSync(join(scratch, 'node_modules', 'evilpkg', 'hidden.scss'), '$x: 1;\n');
    symlinkSync('../node_modules/evilpkg', join(scratch, 'docs', 'pkglink'), 'dir');
    let result = runChecker(scratch);
    assert.notStrictEqual(result.status, 0, 'a directory symlink into node_modules/ must fail the inventory');
    let output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /docs\/pkglink/, 'the escaping directory symlink must be named');
    assert.match(output, /node_modules/, 'the message must say why (realpath inside node_modules/)');
    assert.match(output, /neither linted nor inventoried/, 'the message must state the both-gates escape');
    assert.ok(!output.includes('hidden.scss'), 'the hidden file itself stays unwalked (the link is the violation)');

    // Same escape when the realpath is outside the repository entirely:
    // nothing under the link can ever be reached by the walk.
    const outside = mkdtempSync(join(tmpdir(), 'nyxdf-lintdir-out-'));
    mkdirSync(join(outside, 'evilsrc'), { recursive: true });
    writeFileSync(join(outside, 'evilsrc', 'evil.scss'), '$evil: 1;\n');
    symlinkSync(join(outside, 'evilsrc'), join(scratch, 'docs', 'extlink'), 'dir');
    result = runChecker(scratch);
    assert.notStrictEqual(result.status, 0, 'a directory symlink out of the repo must fail the inventory');
    output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /docs\/pkglink/, 'the node_modules escape is still named');
    assert.match(output, /docs\/extlink/, 'the outside-repo escape must be named too');
    assert.match(output, /outside this repository/, 'the message must say why (realpath outside the repo)');
    rmSync(outside, { recursive: true, force: true });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('a DIRECTORY symlink whose target is inside the walked tree stays silent — its contents are counted at their real location (R5-DFW-002)', () => {
  const scratch = makeSymlinkScratch();
  try {
    // scss/inner-link -> scss/subdir: the walk reaches scss/subdir/inner.scss
    // at its real (covered) location, so the link is not an escape. A chain
    // (chain-link -> inner-link -> subdir) resolves to the same realpath and
    // stays silent too.
    mkdirSync(join(scratch, 'scss', 'subdir'));
    writeFileSync(join(scratch, 'scss', 'subdir', 'inner.scss'), '$i: 1;\n');
    symlinkSync('subdir', join(scratch, 'scss', 'inner-link'), 'dir');
    symlinkSync('inner-link', join(scratch, 'scss', 'chain-link'), 'dir');
    const result = runChecker(scratch);
    assert.strictEqual(result.status, 0,
      `a walked-target directory symlink must pass, got:\n${result.stdout}\n${result.stderr}`);
    // real.scss + subdir/inner.scss — counted at their REAL location, not
    // through the links (a traversal would double-count or loop).
    assert.match(result.stdout, /2 \.scss file\(s\), all covered/,
      'inner.scss is inventoried at scss/subdir, not through the links');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('a symlinked-directory LOOP terminates the walk instead of hanging it (R5-DFW-002)', () => {
  const scratch = makeSymlinkScratch();
  try {
    // scss/loop-a -> scss/loop-b -> scss/loop-a: neither link resolves to a
    // real location, so nothing can hide behind the cycle — the walk must
    // simply terminate (no ELOOP crash, no infinite recursion).
    symlinkSync('loop-b', join(scratch, 'scss', 'loop-a'), 'dir');
    symlinkSync('loop-a', join(scratch, 'scss', 'loop-b'), 'dir');
    const result = runChecker(scratch);
    assert.strictEqual(result.status, 0,
      `a cyclic directory-symlink pair must terminate cleanly, got:\n${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /1 \.scss file\(s\), all covered/, 'the real file is still inventoried');
  } finally {
    // Remove the links before the recursive cleanup so nothing ever follows
    // the cycle while deleting.
    rmSync(join(scratch, 'scss', 'loop-a'), { force: true });
    rmSync(join(scratch, 'scss', 'loop-b'), { force: true });
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('an in-repo DIRECTORY symlink into .git/ (a skipped directory) fails loudly (R5-DFW-002)', () => {
  const scratch = makeSymlinkScratch();
  try {
    // The realpath is inside the repo but inside .git/, which the walk never
    // enters — the link is the only route to its contents, exactly like the
    // node_modules case, even though the link itself sits at a covered path.
    mkdirSync(join(scratch, '.git', 'hooks'), { recursive: true });
    writeFileSync(join(scratch, '.git', 'hooks', 'hook.scss'), '$h: 1;\n');
    symlinkSync('../.git', join(scratch, 'scss', 'gitlink'), 'dir');
    const result = runChecker(scratch);
    assert.notStrictEqual(result.status, 0, 'a directory symlink into .git/ must fail the inventory');
    const output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /scss\/gitlink/, 'the .git-pointing directory symlink must be named');
    assert.match(output, /\.git/, 'the message must name the skipped realpath location');
    assert.match(output, /neither linted nor inventoried/, 'the message must state the both-gates escape');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
