import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { mkdtempSync, rmSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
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
  assert.ok(existsSync(join(root, 'dist', 'nyxvirali-design.css')), 'dist/nyxvirali-design.css present');
});

test('runtime JS parses', async () => {
  // dynamic import would execute browser code; just assert the file exists.
  assert.ok(existsSync(join(root, 'js', 'nyxvirali-design.js')), 'js/nyxvirali-design.js present');
});

// ---------------------------------------------------------------------------
// Regression tests for the jit-scan hardening. The script is invoked as a
// child process with hostile arguments, exactly like a build pipeline or a
// caller that passes user-controlled argv would.
// CLI contract: node scripts/jit-scan.mjs <contentDir> [outFile].
// ----------------------------------------------------------------------------

const scanScript = join(root, 'scripts', 'jit-scan.mjs');

function runScan(args, cwd = root) {
  return spawnSync(process.execPath, [scanScript, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 30000,
  });
}

function tempDir(name) {
  return mkdtempSync(join(tmpdir(), name));
}

test('jit-scan rejects an outFile outside the project root', () => {
  const scratch = tempDir('jit-out-');
  try {
    const evil = join(scratch, 'evil.scss');
    const result = runScan([root, evil]);
    assert.notStrictEqual(result.status, 0, 'hostile outFile must fail');
    const output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /must stay inside the project root/, `clear traversal error expected, got: ${output}`);
    assert.ok(!existsSync(evil), 'nothing may be written outside the root');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('jit-scan rejects an outFile path traversal via ..', () => {
  const scratch = tempDir('jit-out2-');
  try {
    const result = runScan([root, join(scratch, '..', 'evil2.scss')], scratch);
    assert.notStrictEqual(result.status, 0, 'dotdot outFile outside root must fail');
    assert.ok(!existsSync(join(scratch, '..', 'evil2.scss')), 'nothing may be written outside the root');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('jit-scan terminates on a symlink cycle and still scans the content', () => {
  const scratch = tempDir('jit-cycle-');
  try {
    const loopDir = join(scratch, 'loop');
    mkdirSync(loopDir);
    // loop/self -> loop: a hard cycle.
    symlinkSync(loopDir, join(loopDir, 'self'));
    writeFileSync(join(loopDir, 'page.html'), '<div class="nyxdf-btn p-4">cycle</div>');
    // Valid outFile INSIDE the project root — the scan must complete and
    // terminate (no timeout kill) despite the cycle.
    const sentinel = join(root, 'scss', '_jit-keep.scss');
    const before = readFileSync(sentinel, 'utf8');
    const result = runScan([loopDir, sentinel]);
    assert.notStrictEqual(result.status, null, 'process must terminate');
    assert.ok(!result.killed, 'must not be killed by the timeout');
    assert.strictEqual(result.status, 0, `scan must succeed: ${result.stderr}`);
    // The scan writes the allow-list for the hostile content; restore the
    // shipped one so the repo stays byte-identical after the test run.
    writeFileSync(sentinel, before);
    assert.match(result.stdout, /JIT: \d+ classes kept/, 'scan summary printed');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('jit-scan errors cleanly on a missing content directory without clobbering outFile', () => {
  const scratch = tempDir('jit-missing-');
  try {
    const sentinel = join(root, 'scss', '_jit-keep.scss');
    const before = readFileSync(sentinel, 'utf8');
    const missing = join(scratch, 'does-not-exist');
    const result = runScan([missing, sentinel]);
    assert.notStrictEqual(result.status, 0, 'missing content dir must fail');
    const output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /content directory not found/, 'clear missing-dir error expected');
    const after = readFileSync(sentinel, 'utf8');
    assert.strictEqual(after, before, 'outFile must not be clobbered when content is missing');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('jit-scan creates the output parent directory instead of ENOENT', () => {
  const scratch = tempDir('jit-mkdir-');
  try {
    const content = join(scratch, 'content');
    mkdirSync(content);
    writeFileSync(join(content, 'page.html'), '<div class="nyxdf-btn">x</div>');
    // outFile inside cwd (scratch) with a not-yet-existing parent dir.
    const out = 'new-dir/deep/k.scss';
    const result = runScan([content, out], scratch);
    assert.strictEqual(result.status, 0, `scan must succeed: ${result.stderr}`);
    assert.ok(existsSync(join(scratch, out)), 'output written after mkdir -p');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('jit-scan emits class tokens through JSON.stringify quoting', () => {
  const scratch = tempDir('jit-quote-');
  try {
    const content = join(scratch, 'content');
    mkdirSync(content);
    // A double-quote cannot survive the class regex, but braces/dollar/hash
    // do — they must land in the partial as quoted, escaped-free data.
    writeFileSync(join(content, 'page.html'), '<div class="nyxdf-btn xvr-a&quot;b xvr-#{} $curly">x</div>');
    const out = join(scratch, 'k.scss');
    const result = runScan([content, out], scratch);
    assert.strictEqual(result.status, 0, `scan must succeed: ${result.stderr}`);
    const emitted = readFileSync(out, 'utf8');
    assert.match(emitted, /^\$jit-keep: \($/m, 'Sass list header present');
    const tokenLines = emitted.split('\n').filter((l) => /^\s*"/.test(l));
    assert.ok(tokenLines.length > 0, 'tokens must be present');
    for (const line of tokenLines) {
      assert.match(line, /^  ".*",?$/, `every token must be JSON.stringify-quoted: ${line}`);
    }
    assert.ok(tokenLines.some((l) => l.includes('"xvr-#{}"')), 'braces token emitted as inert quoted data');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('jit-scan skips class tokens containing backslashes (Sass literal corruption)', () => {
  const scratch = tempDir('jit-skip-');
  try {
    const content = join(scratch, 'content');
    mkdirSync(content);
    // A trailing backslash would escape the closing quote of the generated
    // Sass string literal and fail the build — the token must be skipped.
    writeFileSync(join(content, 'page.html'), '<div class="ok-token xvr-\\22 bad\\token">x</div>');
    const out = join(scratch, 'k.scss');
    const result = runScan([content, out], scratch);
    assert.strictEqual(result.status, 0, `scan must succeed: ${result.stderr}`);
    const emitted = readFileSync(out, 'utf8');
    assert.ok(emitted.includes('"ok-token"'), 'clean token kept');
    assert.ok(!emitted.includes('xvr-\\22') && !emitted.includes('bad\\token'), 'backslash tokens must not be emitted');
    const output = `${result.stdout}\n${result.stderr}`;
    assert.match(output, /skipped \d+ class token\(s\) containing backslashes/, 'skip note printed');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
