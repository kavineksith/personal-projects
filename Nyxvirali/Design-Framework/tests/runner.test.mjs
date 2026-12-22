import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// ---------------------------------------------------------------------------
// RECURSIVELY (tests/sub/**) and must cover *.test.cjs / *.test.js in
// addition to *.test.mjs. A failing test in a subdirectory used to be
// silently skipped while `npm test` stayed green. Every scenario below runs
// the REAL runner (copied verbatim into a scratch tree, because the runner
// resolves tests/ relative to its own location) against a synthetic tests/
// tree and asserts on its exit code and output.
// ---------------------------------------------------------------------------

const runnerSource = readFileSync(join(root, 'scripts', 'run-tests.mjs'), 'utf8');

function scratchRepo() {
  const scratch = mkdtempSync(join(tmpdir(), 'nyxdf-runner-'));
  mkdirSync(join(scratch, 'scripts'));
  // The runner resolves root = <its dir>/.. and tests/ under that root.
  writeFileSync(join(scratch, 'scripts', 'run-tests.mjs'), runnerSource);
  // .test.js files load as ESM only where a package says so — mirror the
  // real repo's `"type": "module"`.
  writeFileSync(join(scratch, 'package.json'), '{"name":"runner-scratch","type":"module"}\n');
  return scratch;
}

// A synthetic passing test file that records its execution: one marker file
// per execution, named <key>#<pid>. If the same physical file is ever run
// twice (a double-run bug), two markers with the same key appear.
function passingTest(key, markersDir) {
  return [
    'import { test } from "node:test";',
    'import assert from "node:assert/strict";',
    `import { writeFileSync } from "node:fs";`,
    `test(${JSON.stringify(`marker ${key}`)}, () => {`,
    `  writeFileSync(${JSON.stringify(join(markersDir, `${key}#`))} + process.pid, "run");`,
    '  assert.ok(true);',
    '});',
    '',
  ].join('\n');
}

function failingTest() {
  return [
    'import { test } from "node:test";',
    'import assert from "node:assert/strict";',
    'test("deliberate failure", () => { assert.equal(1, 2); });',
    '',
  ].join('\n');
}

// Spawn the runner the way `npm test` does, from a clean-ish environment:
// strip the outer suite's NODE_TEST_CONTEXT so the scratch `node --test`
// behaves exactly like a top-level CI invocation.
function runRunner(scratch) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, [join(scratch, 'scripts', 'run-tests.mjs')], {
    cwd: scratch,
    encoding: 'utf8',
    timeout: 120000,
    env,
  });
}

function markerKeys(markersDir) {
  return readdirSync(markersDir).map((m) => m.split('#')[0]).sort();
}

function markerExecutionCounts(markersDir) {
  const counts = new Map();
  for (const m of readdirSync(markersDir)) {
    const key = m.split('#')[0];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function declaredFiles(output) {
  const m = output.match(/(\d+) test file\(s\): (.*)$/m);
  assert.ok(m, `runner must declare its file list, got:\n${output}`);
  return { declared: Number(m[1]), list: m[2].split(', ') };
}

test('discovery is recursive, sorted, and covers .cjs/.js, spaces, duplicate basenames and symlinks', () => {
  const scratch = scratchRepo();
  const markers = join(scratch, 'markers');
  const tests = join(scratch, 'tests');
  try {
    mkdirSync(markers);
    mkdirSync(join(tests, 'sub', 'nested', 'deeper'), { recursive: true });
    writeFileSync(join(tests, 'a.test.mjs'), passingTest('flat', markers));
    writeFileSync(join(tests, 'dup.test.mjs'), passingTest('dup-root', markers));
    writeFileSync(join(tests, 'legacy.test.cjs'), [
      'const { test } = require("node:test");',
      'const assert = require("node:assert/strict");',
      `const { writeFileSync } = require("node:fs");`,
      `test("marker cjs", () => {`,
      `  writeFileSync(${JSON.stringify(join(markers, 'cjs#'))} + process.pid, "run");`,
      '  assert.ok(true);',
      '});',
      '',
    ].join('\n'));
    writeFileSync(join(tests, 'esm.test.js'), passingTest('js', markers));
    writeFileSync(join(tests, 'with space.test.mjs'), passingTest('space', markers));
    writeFileSync(join(tests, 'sub', 'dup.test.mjs'), passingTest('dup-sub', markers));
    writeFileSync(join(tests, 'sub', 'nested', 'deeper', 'deep.test.cjs'), [
      'const { test } = require("node:test");',
      'const assert = require("node:assert/strict");',
      `const { writeFileSync } = require("node:fs");`,
      `test("marker deep", () => {`,
      `  writeFileSync(${JSON.stringify(join(markers, 'deep#'))} + process.pid, "run");`,
      '  assert.ok(true);',
      '});',
      '',
    ].join('\n'));
    // link.test.mjs points at a.test.mjs: the SAME physical file — it must
    // not run twice, so no second marker for "flat" may ever appear.
    symlinkSync(join(tests, 'a.test.mjs'), join(tests, 'sub', 'link.test.mjs'));
    // alias/ is a second path into sub/ — the tree under it must be walked
    // exactly once (realpath dedupe), never double-run.
    symlinkSync(join(tests, 'sub'), join(tests, 'alias'));
    // loop/ points back at tests/ itself — discovery must terminate.
    symlinkSync(tests, join(tests, 'loop'));

    const result = runRunner(scratch);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.strictEqual(result.status, 0, `green tree must exit 0, got:\n${output}`);

    const { declared, list } = declaredFiles(output);
    // 7 unique physical test files: flat, dup-root, cjs, js, space, dup-sub,
    // deep. The symlinked copies add nothing (realpath dedupe).
    assert.strictEqual(declared, 7, `exactly 7 test files must be discovered, got: ${list.join(', ')}`);
    assert.deepStrictEqual(list, [...list].sort(), 'discovered list must be sorted (deterministic)');
    assert.strictEqual(new Set(list).size, list.length, 'no file may be listed twice');

    const keys = markerKeys(markers);
    assert.deepStrictEqual(
      keys,
      ['cjs', 'deep', 'dup-root', 'dup-sub', 'flat', 'js', 'space'],
      'every discovered file (and only those) must execute exactly once',
    );
    for (const [key, count] of markerExecutionCounts(markers)) {
      assert.strictEqual(count, 1, `test file ${key} ran ${count}x — double-run regression`);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('a FAILING test in a tests/ subdirectory fails the whole run', () => {
  const scratch = scratchRepo();
  try {
    mkdirSync(join(scratch, 'tests', 'sub'), { recursive: true });
    writeFileSync(join(scratch, 'tests', 'keep.test.mjs'), passingTest('keep', join(scratch, 'markers')));
    mkdirSync(join(scratch, 'markers'));
    writeFileSync(join(scratch, 'tests', 'sub', 'nested-failure.test.mjs'), failingTest());
    const result = runRunner(scratch);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.notStrictEqual(result.status, 0, 'a nested failing test must fail npm test');
    assert.match(output, /nested-failure\.test\.mjs/, 'the nested test file must actually run');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('a FAILING *.test.cjs at the top level fails the whole run', () => {
  const scratch = scratchRepo();
  try {
    mkdirSync(join(scratch, 'tests'));
    writeFileSync(join(scratch, 'tests', 'legacy-failure.test.cjs'), [
      'const { test } = require("node:test");',
      'const assert = require("node:assert/strict");',
      'test("cjs deliberate failure", () => { assert.equal(1, 2); });',
      '',
    ].join('\n'));
    const result = runRunner(scratch);
    assert.notStrictEqual(result.status, 0, 'a failing .test.cjs must fail npm test');
    const output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /legacy-failure\.test\.cjs/, 'the .test.cjs file must actually run');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('a test file that fails to LOAD (syntax error) fails the whole run', () => {
  const scratch = scratchRepo();
  try {
    mkdirSync(join(scratch, 'tests'));
    writeFileSync(join(scratch, 'tests', 'broken.test.mjs'), 'this is !!! not valid javascript\n');
    const result = runRunner(scratch);
    assert.notStrictEqual(result.status, 0, 'a test file that cannot load must fail npm test');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('a broken symlink named like a test file is a loud error', () => {
  const scratch = scratchRepo();
  try {
    mkdirSync(join(scratch, 'tests'));
    symlinkSync('/nonexistent/target.test.mjs', join(scratch, 'tests', 'dangling.test.mjs'));
    const result = runRunner(scratch);
    assert.notStrictEqual(result.status, 0, 'a broken test symlink must fail npm test');
    const output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /broken test symlink dangling\.test\.mjs/, 'clear error naming the link');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('a tests/ tree with no test files refuses to run (empty-suite guard)', () => {
  const scratch = scratchRepo();
  try {
    mkdirSync(join(scratch, 'tests'));
    writeFileSync(join(scratch, 'tests', 'helper.mjs'), 'export const helper = 1;\n');
    writeFileSync(join(scratch, 'tests', 'README.md'), 'not a test\n');
    const result = runRunner(scratch);
    assert.strictEqual(result.status, 1, 'an empty suite must exit 1');
    const output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /refusing to run an empty suite/, 'loud empty-suite error');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('a missing tests/ directory is a loud error', () => {
  const scratch = scratchRepo();
  try {
    const result = runRunner(scratch);
    assert.strictEqual(result.status, 1, 'a missing tests/ dir must exit 1');
    const output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /cannot read .*tests/, 'loud cannot-read error');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('only-nested suites run their files (recursion is not mistaken for empty)', () => {
  const scratch = scratchRepo();
  const markers = join(scratch, 'markers');
  try {
    mkdirSync(markers);
    mkdirSync(join(scratch, 'tests', 'unit'), { recursive: true });
    writeFileSync(join(scratch, 'tests', 'unit', 'only.test.mjs'), passingTest('only', markers));
    const result = runRunner(scratch);
    assert.strictEqual(result.status, 0, `an all-nested suite must run its files, got:\n${result.stdout}\n${result.stderr}`);
    assert.deepStrictEqual(markerKeys(markers), ['only'], 'the nested file must have executed');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
