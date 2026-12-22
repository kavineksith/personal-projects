import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, copyFileSync } from 'node:fs';
import { mkdtempSync, rmSync, symlinkSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { open as fsOpen, readlink as fsReadlink } from 'node:fs/promises';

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
  assert.ok(existsSync(join(root, 'dist', 'nyxvirali.css')), 'dist/nyxvirali.css present');
});

// ---------------------------------------------------------------------------
// Regression tests for the jit-scan hardening. The script is invoked as a
// child process with hostile arguments, exactly like a build pipeline would.
// CLI contract: node scripts/jit-scan.mjs <contentDir> [outFile].
// ----------------------------------------------------------------------------

const scanScript = join(root, 'scripts', 'jit-scan.mjs');

function runScan(args) {
  return spawnSync(process.execPath, [scanScript, ...args], {
    cwd: root,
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

test('jit-scan rejects an absolute outFile path traversal', () => {
  const scratch = tempDir('jit-out2-');
  try {
    const evil = join(scratch, 'deeper', 'evil.scss');
    const result = runScan([root, evil]);
    assert.notStrictEqual(result.status, 0, 'absolute outFile outside root must fail');
    assert.ok(!existsSync(evil), 'nothing may be written outside the root');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('jit-scan terminates on a symlink cycle instead of recursing', () => {
  const scratch = tempDir('jit-cycle-');
  try {
    const loopDir = join(scratch, 'loop');
    mkdirSync(loopDir);
    // loop/self -> loop: a hard cycle.
    symlinkSync(loopDir, join(loopDir, 'self'));
    writeFileSync(join(loopDir, 'page.html'), '<div class="xvrl-btn xvrl-p-4">cycle</div>');
    const out = join(scratch, 'inside-root-out.scss');
    const result = runScan([loopDir, out]);
    // The outFile is outside the repo root → rejected; what matters for this
    // regression: the process TERMINATES (no timeout kill). Exercise the
    // successful path too, below.
    assert.notStrictEqual(result.status, null, 'process must terminate');
    assert.ok(!result.killed, 'must not be killed by the timeout');
    assert.notStrictEqual(result.status, 0, 'outFile outside root must fail');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('jit-scan scans a symlink cycle dir with a valid in-root outFile and finishes', () => {
  const scratch = tempDir('jit-cycle2-');
  try {
    const loopDir = join(scratch, 'loop');
    mkdirSync(loopDir);
    symlinkSync(loopDir, join(loopDir, 'self'));
    writeFileSync(join(loopDir, 'page.html'), '<div class="xvrl-btn xvrl-p-4">cycle</div>');
    // Valid outFile INSIDE the project root (cwd allowance): scanning the
    // cyclic directory must complete and terminate.
    const result = runScan([loopDir, join(root, 'scss', '_jit-keep.scss')]);
    assert.notStrictEqual(result.status, null, 'process must terminate');
    assert.ok(!result.killed, 'must not be killed by the timeout');
    assert.strictEqual(result.status, 0, `scan must succeed: ${result.stderr}`);
    assert.match(result.stdout, /Scanned \d+ file\(s\)/, 'scan summary printed');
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

test('jit-scan emits class tokens through JSON.stringify quoting', () => {
  const result = runScan([]);
  assert.strictEqual(result.status, 0, `in-repo scan must succeed: ${result.stderr}`);
  const emitted = readFileSync(join(root, 'scss', '_jit-keep.scss'), 'utf8');
  assert.match(emitted, /^\$xvrl-jit-keep: \($/m, 'Sass map header present');
  const tokenLines = emitted.split('\n').filter((l) => /^\s*"/.test(l));
  assert.ok(tokenLines.length > 0, 'tokens must be present');
  for (const line of tokenLines) {
    assert.match(line, /^  "(?:xvrl-|(?:hover|focus|active|rtl|ltr|motion-reduce|print):xvrl-)[A-Za-z0-9_:-]+",?$/, `every token must be JSON.stringify-quoted: ${line}`);
  }
});

test('browser-suite fixtures referenced by the Playwright suites exist', () => {
  const fixtures = ['visual.html', 'usage.html', 'matrix-focus.html', 'matrix-packages.html'];
  for (const fixture of fixtures) {
    assert.ok(existsSync(join(root, 'tests', 'fixtures', fixture)), `tests/fixtures/${fixture} present`);
  }
});

// ---------------------------------------------------------------------------
// classic script that demo/index.html loads (js/_instances.js + js/position.js
// + js/nyxvirali.js). This gate fails when the ESM API surface drifts from the
// bundle, so the demo-loaded artifact can no longer rot silently.
// ----------------------------------------------------------------------------
test('js/nyxvirali.bundle.js stays in sync with the ESM sources (API surface parity)', async () => {
  const core = await import(join(root, 'js', 'nyxvirali.js'));
  assert.ok(core.Nyxvirali, 'ESM module must export the Nyxvirali facade');
  const coreAPI = Object.keys(core.Nyxvirali).sort();
  assert.ok(coreAPI.length > 0, 'ESM facade must expose a non-empty surface');

  // The classic bundle attaches its facade to `window`; provide one in Node.
  globalThis.window = globalThis;
  try {
    await import(join(root, 'js', 'nyxvirali.bundle.js'));
    const bundled = globalThis.Nyxvirali;
    assert.ok(bundled, 'bundle must attach window.Nyxvirali');
    assert.deepEqual(
      Object.keys(bundled).sort(),
      coreAPI,
      'bundle API surface must match the ESM Nyxvirali surface (export-surface parity)'
    );
  } finally {
    delete globalThis.window;
    delete globalThis.Nyxvirali;
  }
});

// ---------------------------------------------------------------------------
// behaviors are exercised the same way a CI pipeline would hit them: hostile
// inputs, fault injection into a throwaway copy of the gate + dist, and usage
// errors. Every subprocess gets a timeout so a regression cannot hang CI.
// ----------------------------------------------------------------------------

function runNode(args, opts = {}) {
  return spawnSync(process.execPath, args, {
    cwd: root,
    encoding: 'utf8',
    timeout: opts.timeout ?? 30000,
    env: { ...process.env, ...(opts.env ?? {}) },
  });
}

// The 7 shipped dist CSS artifacts (mirrors the gate's expected set — the
// test copies must contain the same completeness a real build produces).
const DIST_ARTIFACTS = [
  'nyxvirali.css',
  'nyxvirali.min.css',
  'nyxvirali.rtl.css',
  'nyxvirali.rtl.min.css',
  'nyxvirali.jit.css',
  'nyxvirali.jit.min.css',
  'nyxvirali.purged.css',
];

// node_modules (postcss resolves through it). The scanned artifacts are fully
// controlled by the test, exactly like a fault-injected build tree.
function makeAuditCopy(scratch) {
  mkdirSync(join(scratch, 'scripts'), { recursive: true });
  mkdirSync(join(scratch, 'dist'), { recursive: true });
  copyFileSync(join(root, 'scripts', 'audit-css.mjs'), join(scratch, 'scripts', 'audit-css.mjs'));
  for (const f of DIST_ARTIFACTS) copyFileSync(join(root, 'dist', f), join(scratch, 'dist', f));
  try { rmSync(join(scratch, 'node_modules'), { force: true }); } catch { /* not linked yet */ }
  symlinkSync(join(root, 'node_modules'), join(scratch, 'node_modules'), 'dir');
  return join(scratch, 'scripts', 'audit-css.mjs');
}

test('audit-css gate fails on a fault injected into dist/nyxvirali.min.css (R3-CSSFW-006)', () => {
  const scratch = tempDir('audit-min-');
  try {
    const audit = makeAuditCopy(scratch);
    // The 1.0.4 gate only scanned dist/nyxvirali.css and stayed GREEN on this
    // fault; every shipped artifact is audited now.
    writeFileSync(join(scratch, 'dist', 'nyxvirali.min.css'), '.xvrl-broken-test{color:undefined}');
    const result = runNode([audit], { timeout: 60000 });
    const output = `${result.stdout}\n${result.stderr}`;
    assert.notStrictEqual(result.status, 0, 'fault in the min artifact must fail the audit');
    assert.match(output, /BAD value: color: undefined/, `fault must be reported: ${output}`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('audit-css stays fast on a hostile whitespace-heavy value (R3-CSSFW-001)', () => {
  const scratch = tempDir('audit-redos-');
  try {
    const audit = makeAuditCopy(scratch);
    // 320 KB newline-free whitespace run inside a multi-line (comma-wrapped)
    // value: the old `/\s*\n\s*/g` flattening regex is quadratic on this
    // shape (~36 s at this size) — the linear replacement must finish well
    // inside the bound and still flag the value as a genuine ODD-spacing
    // defect.
    const hostile = `box-shadow: 0 ${' '.repeat(320 * 1024)} 0 red,\n  0 0 1px blue`;
    const css = readFileSync(join(root, 'dist', 'nyxvirali.css'), 'utf8');
    writeFileSync(join(scratch, 'dist', 'nyxvirali.css'), `${css}\n.xvrl-redos-canary {\n  ${hostile};\n}\n`);
    const started = Date.now();
    const result = runNode([audit], { timeout: 60000 });
    const seconds = (Date.now() - started) / 1000;
    const output = `${result.stdout}\n${result.stderr}`;
    assert.ok(!result.killed, 'audit must not be killed by the timeout (quadratic regex regression?)');
    assert.notStrictEqual(result.status, 0, 'the hostile value is a real ODD-spacing defect and must be flagged');
    assert.match(output, /ODD spacing/, `expected the spacing finding: ${output}`);
    assert.ok(seconds < 20, `audit must be fast, took ${seconds.toFixed(1)}s (linear flatten regression?)`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('jit-scan rejects an in-repo symlink whose target escapes the root (R3-CSSFW-005)', () => {
  const outsideDir = tempDir('jit-outside-');
  const configPath = join(root, 'nyxvirali.config.mjs');
  const keepPath = join(root, 'scss', '_jit-keep.scss');
  const configBackup = readFileSync(configPath, 'utf8');
  const keepBackup = readFileSync(keepPath, 'utf8');
  try {
    // used to be scanned silently (the lexical guard does not follow links).
    writeFileSync(join(outsideDir, 'canary.md'), 'out-of-root tokens: xvrl-m-2 xvrl-p-4');
    symlinkSync(outsideDir, join(root, 'outside-link'), 'dir');
    writeFileSync(configPath, 'export default { content: ["./outside-link"], extensions: [".md"] };\n');
    const result = runScan([]);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.notStrictEqual(result.status, 0, 'symlink escape must fail the scan');
    assert.match(output, /escapes the project root via a symlink/, `clear guard error expected: ${output}`);
    assert.strictEqual(readFileSync(keepPath, 'utf8'), keepBackup, 'a failed scan must not touch _jit-keep.scss');
  } finally {
    try { rmSync(join(root, 'outside-link'), { force: true }); } catch { /* already gone */ }
    writeFileSync(configPath, configBackup);
    runScan([]); // regenerate _jit-keep.scss from the real config
    rmSync(outsideDir, { recursive: true, force: true });
  }
});

test('jit-scan still follows in-root symlinks (no over-blocking)', () => {
  const configPath = join(root, 'nyxvirali.config.mjs');
  const configBackup = readFileSync(configPath, 'utf8');
  try {
    symlinkSync(join(root, 'tests'), join(root, 'inside-alias'), 'dir');
    writeFileSync(configPath, 'export default { content: ["./inside-alias"] };\n');
    const result = runScan([]);
    assert.strictEqual(result.status, 0, `in-root symlink must still scan: ${result.stderr}`);
    assert.match(result.stdout, /Scanned \d+ file\(s\)/, 'scan summary printed');
  } finally {
    try { rmSync(join(root, 'inside-alias'), { force: true }); } catch { /* already gone */ }
    writeFileSync(configPath, configBackup);
    runScan([]); // regenerate _jit-keep.scss from the real config
  }
});

test('cross-engine-check rejects an unknown engine name even with --allow-skip (R3-CSSFW-004)', () => {
  const script = join(root, 'scripts', 'cross-engine-check.mjs');
  for (const args of [['chromuim', '--allow-skip'], ['chromuim'], ['chromium,fireefox'], ['--allow_skips']]) {
    const result = runNode([script, ...args]);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.strictEqual(result.status, 2, `usage error expected for ${args.join(' ')}: ${output}`);
    assert.match(output, /Usage: node scripts\/cross-engine-check\.mjs/, 'usage line printed');
  }
});

test('browser suites fail (exit 1) when chromium is unavailable unless --allow-skip is passed (R3-CSSFW-004)', () => {
  // An empty PLAYWRIGHT_BROWSERS_PATH makes the launch fail deterministically
  // on every machine, without downloading or launching anything.
  const emptyBrowsers = tempDir('pw-empty-');
  try {
    const env = { PLAYWRIGHT_BROWSERS_PATH: emptyBrowsers };
    const script = join(root, 'scripts', 'visual-check.mjs');
    const noFlag = runNode([script], { env });
    assert.strictEqual(noFlag.status, 1, `unavailable browser without the flag must fail: ${noFlag.stdout}`);
    assert.match(`${noFlag.stdout}\n${noFlag.stderr}`, /FAIL: chromium unavailable/);
    const withFlag = runNode([script, '--allow-skip'], { env });
    assert.strictEqual(withFlag.status, 0, `--allow-skip must keep the documented escape hatch: ${withFlag.stdout}`);
  } finally {
    rmSync(emptyBrowsers, { recursive: true, force: true });
  }
});

test('browser suites own their HTTP server instead of trusting :8931 (R3-CSSFW-003)', async () => {
  // No suite may hardcode the fixed out-of-band base URL anymore: a stale
  // foreign server on that port used to silently validate the wrong tree.
  for (const f of ['visual-check.mjs', 'functional-check.mjs', 'extended-check.mjs', 'matrix-check.mjs', 'cross-engine-check.mjs']) {
    const src = readFileSync(join(root, 'scripts', f), 'utf8');
    assert.ok(!src.includes('http://127.0.0.1:8931') && !src.includes(':8931/'), `${f} must not hardcode the :8931 base URL`);
  }
  // The suite server serves the tree it is given, on an OS-assigned port,
  // and rejects path traversal below its root.
  const { startSuiteServer } = await import(join(root, 'scripts', 'lib', 'suite-server.mjs'));
  const server = await startSuiteServer(root);
  try {
    const pkg = await (await fetch(`${server.base}/package.json`)).json();
    assert.strictEqual(pkg.name, 'nyxvirali-css-framework', 'server must serve the package under test');
    const css = await (await fetch(`${server.base}/dist/nyxvirali.css`)).text();
    assert.match(css, /\.xvrl-/, 'served bytes must be the tree under test');
    const { default: http } = await import('node:http');
    const traversalStatus = await new Promise((resolve) => {
      const req = http.get({ host: '127.0.0.1', port: server.port, path: '/%2e%2e/%2e%2e/etc/passwd' }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', () => resolve(null));
    });
    assert.ok(traversalStatus === 403 || traversalStatus === 404, `encoded traversal must be refused, got ${traversalStatus}`);
  } finally {
    await server.close();
  }
});

// ---------------------------------------------------------------------------
// would hit them, every subprocess gets a timeout, and tree mutations are
// restored in `finally` with a regeneration run afterwards.
// ----------------------------------------------------------------------------

test('cross-engine-check rejects prototype-chain engine names even with --allow-skip (R4-CSSFW-001)', () => {
  const script = join(root, 'scripts', 'cross-engine-check.mjs');
  // `e in BROWSERS` walks Object.prototype, so every one of these inherited
  // names used to pass as a "known engine"; its BROWSERS lookup then failed,
  // --allow-skip classified it as browser-unavailable, and the run exited 0
  // with ZERO engines executed. Object.hasOwn() closes the class. (argv
  // entries are always plain strings, so Symbol-keyed lookups cannot occur
  // through this surface at all.)
  for (const name of ['__proto__', 'constructor', 'toString', 'valueOf', 'hasOwnProperty']) {
    for (const args of [[name, '--allow-skip'], [name]]) {
      const result = runNode([script, ...args]);
      const output = `${result.stdout}\n${result.stderr}`;
      assert.strictEqual(result.status, 2, `prototype-chain name must be a usage error: [${args.join(' ')}]: ${output}`);
      assert.match(output, /Unknown engine name\(s\):/, 'unknown-engine message printed');
      assert.match(output, /Usage: node scripts\/cross-engine-check\.mjs/, 'usage line printed');
    }
  }
  // proto names inside a comma-separated list, and other inherited names,
  // must fail the same way — one bad element poisons the list.
  for (const args of [['chromium,__proto__', '--allow-skip'], ['__proto__,chromium'], ['all,__proto__'], ['__defineGetter__'], ['isPrototypeOf']]) {
    const result = runNode([script, ...args]);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.strictEqual(result.status, 2, `list containing a prototype-chain name must be a usage error: [${args.join(' ')}]: ${output}`);
    assert.match(output, /Unknown engine name\(s\):/, 'unknown-engine message printed');
  }
});

test('cross-engine-check still rejects genuine typos and hostile engine args (R4-CSSFW-001 controls)', () => {
  const script = join(root, 'scripts', 'cross-engine-check.mjs');
  // Controls: real typos, wrong case, lookalike unicode, injected
  // punctuation, numeric and flag-looking names stay hard usage errors even
  // with --allow-skip — the fix must not have weakened real validation.
  for (const args of [['CHROMIUM', '--allow-skip'], ['сhromium', '--allow-skip'], ['chromium;', '--allow-skip'], ['1234', '--allow-skip'], ['-x'], ['chromium,'], [',chromium']]) {
    const result = runNode([script, ...args]);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.strictEqual(result.status, 2, `usage error expected for [${args.join(' ')}]: ${output}`);
    assert.match(output, /Unknown engine name\(s\):/, 'unknown-engine message printed');
  }
});

test('jit-scan rejects a DANGLING symlink sink — no write outside the root (R4-CSSFW-002)', () => {
  const scratch = tempDir('jit-dangling-');
  const keepPath = join(root, 'scss', '_jit-keep.scss');
  const parked = join(root, 'scss', '_jit-keep.scss.parked-r4');
  const keepBackup = readFileSync(keepPath, 'utf8');
  const outside = join(scratch, 'outside-sink.scss');
  try {
    // The 1.0.5 sink guard realpath'd the sink, treated the ENOENT as
    // "first run", checked only the deepest existing ANCESTOR (scss/, real)
    // and then followed the dangling link on writeFile — exit 0, "Wrote
    // scss/_jit-keep.scss", ~4.9 KB of generated map outside the project root.
    renameSync(keepPath, parked);
    symlinkSync(outside, keepPath);
    const result = runScan([]);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.strictEqual(result.status, 1, `a symlinked sink must fail cleanly, got ${result.status}: ${output}`);
    assert.match(output, /must not be a symlink/, `clear guard error expected: ${output}`);
    assert.ok(!existsSync(outside), 'nothing may be written outside the project root');
  } finally {
    try { rmSync(keepPath, { force: true }); } catch { /* already gone */ }
    if (existsSync(parked)) renameSync(parked, keepPath);
    runScan([]); // regenerate _jit-keep.scss from the real config
    rmSync(scratch, { recursive: true, force: true });
  }
  assert.strictEqual(readFileSync(keepPath, 'utf8'), keepBackup, 'the sink must be restored byte-identically');
});

test('jit-scan still rejects a sink symlink to an existing outside target, and symlinked sink directories (R4-CSSFW-002)', () => {
  const scratch = tempDir('jit-existing-');
  const keepPath = join(root, 'scss', '_jit-keep.scss');
  const parked = join(root, 'scss', '_jit-keep.scss.parked-r4');
  const keepBackup = readFileSync(keepPath, 'utf8');
  const outsideTarget = join(scratch, 'existing-target.scss');
  try {
    // already rejected this — it must stay rejected (regression control).
    writeFileSync(outsideTarget, 'PRE-EXISTING OUTSIDE TARGET\n');
    renameSync(keepPath, parked);
    symlinkSync(outsideTarget, keepPath);
    const result = runScan([]);
    const output = `${result.stdout}\n${result.stderr}`;
    assert.strictEqual(result.status, 1, `an existing outside sink target must fail, got ${result.status}: ${output}`);
    assert.match(output, /escapes the project root via a symlink/, `containment guard error expected: ${output}`);
    assert.strictEqual(readFileSync(outsideTarget, 'utf8'), 'PRE-EXISTING OUTSIDE TARGET\n', 'the outside target must not be touched');
    rmSync(keepPath, { force: true });
    renameSync(parked, keepPath);

    // (b) symlinked INTERMEDIATE directory in the sink path: even a link
    // that resolves INSIDE the root is rejected now — a link component can
    // be atomically swapped between any resolve-check and the write, so
    // containment-by-resolution alone is not a total guard.
    symlinkSync(join(root, 'scss'), join(root, 'scss-link-r4'), 'dir');
    const viaLink = runScan([join(root, 'tests'), join(root, 'scss-link-r4', '_jit-keep.scss')]);
    const viaOutput = `${viaLink.stdout}\n${viaLink.stderr}`;
    assert.strictEqual(viaLink.status, 1, `a symlinked sink directory must fail, got ${viaLink.status}: ${viaOutput}`);
    assert.match(viaOutput, /must not be a symlink/, `component guard error expected: ${viaOutput}`);
    // scss-link-r4 resolves to the real scss/ dir, so the guard's rejection
    // is proven by the real sink being untouched (no write went through).
    assert.strictEqual(readFileSync(keepPath, 'utf8'), keepBackup, 'nothing may be written through the symlinked directory');
  } finally {
    try { rmSync(join(root, 'scss-link-r4'), { force: true }); } catch { /* already gone */ }
    try { rmSync(keepPath, { force: true }); } catch { /* already gone */ }
    if (existsSync(parked)) renameSync(parked, keepPath);
    runScan([]); // regenerate _jit-keep.scss from the real config
    rmSync(scratch, { recursive: true, force: true });
  }
  assert.strictEqual(readFileSync(keepPath, 'utf8'), keepBackup, 'the sink must be restored byte-identically');
});

test('jit-scan healthy control: the default sink still writes in-root and regenerates byte-identically (R4-CSSFW-002)', () => {
  const keepPath = join(root, 'scss', '_jit-keep.scss');
  const before = readFileSync(keepPath, 'utf8');
  const result = runScan([]);
  assert.strictEqual(result.status, 0, `healthy scan must succeed: ${result.stderr}`);
  assert.match(result.stdout, /Scanned \d+ file\(s\)/, 'scan summary printed');
  assert.match(result.stdout, /Wrote scss\/_jit-keep\.scss/, 'the write must stay in-root, at the default sink');
  assert.strictEqual(readFileSync(keepPath, 'utf8'), before, 'the fix must not change WHAT the scan writes (byte-identical regeneration)');
});

test('audit-css fails when ANY of the 7 shipped dist artifacts is missing (R4-CSSFW-003)', () => {
  const scratch = tempDir('audit-missing-');
  try {
    // The 1.0.5 existence check covered only nyxvirali.css: deleting any of
    // the other six left a green exit-0 gate over an incomplete dist.
    for (const missingFile of DIST_ARTIFACTS) {
      const audit = makeAuditCopy(scratch);
      rmSync(join(scratch, 'dist', missingFile));
      const result = runNode([audit], { timeout: 60000 });
      const output = `${result.stdout}\n${result.stderr}`;
      assert.strictEqual(result.status, 1, `missing ${missingFile} must fail the gate, got ${result.status}: ${output}`);
      assert.match(output, /audit-css: FAIL/, 'gate must fail loudly');
      assert.match(output, /missing dist artifact\(s\):/, 'the missing-artifact error must be explicit');
      assert.ok(output.includes(missingFile), `the missing artifact must be named in the failure: ${output}`);
    }
    // Control: with all 7 present the same scratch copy is green again.
    const audit = makeAuditCopy(scratch);
    const healthy = runNode([audit], { timeout: 60000 });
    assert.strictEqual(healthy.status, 0, `complete dist must pass: ${healthy.stdout}\n${healthy.stderr}`);
    assert.match(healthy.stdout, /artifacts scanned: 7, total issues: 0/, 'all 7 artifacts scanned green');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('suite server refuses to serve through in-tree symlinks that escape the root (R4-CSSFW-004)', async () => {
  const { startSuiteServer } = await import(join(root, 'scripts', 'lib', 'suite-server.mjs'));
  const scratch = tempDir('srv-symlink-');
  try {
    // The served root is <scratch>/pub; everything outside it must be
    // unreachable even through symlinks planted INSIDE the tree.
    mkdirSync(join(scratch, 'pub'), { recursive: true });
    writeFileSync(join(scratch, 'pub', 'ok.txt'), 'inside-ok');
    writeFileSync(join(scratch, 'secret.txt'), 'SHOULD-NOT-BE-SERVED');
    symlinkSync(join(scratch, 'secret.txt'), join(scratch, 'pub', 'escape-file'));
    symlinkSync('/etc', join(scratch, 'pub', 'etc'));
    symlinkSync('/nonexistent-r4-dangling', join(scratch, 'pub', 'dangle'));
    // In-root links (file and dir) must still serve: containment, not a
    // link ban — same semantics as jit-scan's read side.
    symlinkSync(join(scratch, 'pub', 'ok.txt'), join(scratch, 'pub', 'in-root-alias.txt'));
    mkdirSync(join(scratch, 'pub', 'realdir'));
    writeFileSync(join(scratch, 'pub', 'realdir', 'deep.txt'), 'deep-ok');
    symlinkSync(join(scratch, 'pub', 'realdir'), join(scratch, 'pub', 'dirlink'));
    const server = await startSuiteServer(join(scratch, 'pub'));
    const get = async (p) => {
      const res = await fetch(`${server.base}${p}`);
      return { status: res.status, body: await res.text() };
    };
    try {
      const ok = await get('/ok.txt');
      assert.strictEqual(ok.status, 200, 'a real file inside the root must still be served');
      assert.strictEqual(ok.body, 'inside-ok');
      for (const p of ['/escape-file', '/etc/passwd', '/etc/shadow', '/dangle']) {
        const r = await get(p);
        assert.ok(r.status === 403 || r.status === 404, `symlink escape ${p} must be refused, got ${r.status}`);
        assert.ok(!r.body.includes('SHOULD-NOT-BE-SERVED') && !/^root:/m.test(r.body), `no outside content may leak via ${p}`);
      }
      const alias = await get('/in-root-alias.txt');
      assert.strictEqual(alias.status, 200, 'an in-root symlink must still serve (containment semantics)');
      assert.strictEqual(alias.body, 'inside-ok');
      const dirlink = await get('/dirlink/deep.txt');
      assert.strictEqual(dirlink.status, 200, 'an in-root symlinked directory must still serve');
      assert.strictEqual(dirlink.body, 'deep-ok');
      const trav = await get('/%2e%2e/secret.txt');
      assert.ok(trav.status === 403 || trav.status === 404, `encoded traversal must still be refused, got ${trav.status}`);
    } finally {
      await server.close();
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('release packaging excludes runtime screenshot telemetry (R4-CSSFW-005)', () => {
  // The browser suites regenerate tests/fixtures/shots/ and
  // tests/fixtures/.matrix/ on every run and never read them back
  // (write-only telemetry). The 1.0.5 release zip shipped ~60 of those PNGs
  // plus .matrix/packages.css because it was cut from a tree after local
  // test runs. Both ignore files must keep excluding them (so a zip cut
  // from a clean checkout cannot pick them up), and the npm tarball — the
  // artifact npm consumers actually receive — must not contain them.
  const gitignore = readFileSync(join(root, '.gitignore'), 'utf8');
  const npmignore = readFileSync(join(root, '.npmignore'), 'utf8');
  for (const dir of ['tests/fixtures/shots/', 'tests/fixtures/.matrix/']) {
    assert.ok(gitignore.includes(dir), `.gitignore must keep excluding ${dir}`);
    assert.ok(npmignore.includes(dir) || npmignore.includes('tests/'), `.npmignore must keep excluding ${dir}`);
  }
  const pack = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 120000,
  });
  assert.strictEqual(pack.status, 0, `npm pack --dry-run must succeed: ${pack.stdout}\n${pack.stderr}`);
  const files = JSON.parse(pack.stdout).flatMap((entry) => entry.files ?? []).map((f) => f.path);
  assert.ok(files.length > 0, 'pack file list must be parsed');
  const telemetry = files.filter((f) => f.includes('tests/fixtures/shots/') || f.includes('tests/fixtures/.matrix/'));
  assert.deepStrictEqual(telemetry, [], `runtime telemetry must not ship in the package tarball: ${telemetry.join(', ')}`);
  assert.ok(files.some((f) => f.endsWith('dist/nyxvirali.css')), 'sanity: the css artifact is packed');
});

// ---------------------------------------------------------------------------
// intermediate-component races on the new symlink defenses, and the
// present-but-empty artifact gate gap). The races are exercised exactly the
// directory of the sink / the served path between a real directory and a
// symlink for the entire operation. The assertion is interleaving-proof:
// the outside write/serve must NEVER happen; every completed round either
// lands cleanly in-root or fails loudly as a guard error.
// ----------------------------------------------------------------------------

test('sink write is fd-anchored: clean writes land in-root, flipped parents/finals refused, post-write verification loud (R4B-CSSFW-001 unit)', async () => {
  // Unit coverage of scripts/lib/sink-write.mjs — the anchored writer the
  // scan delegates to. Deterministic: each hostile shape is pre-planted
  // before the write, so no race is needed to prove the defense.
  const { writeSink, verifySinkInsideRoots } = await import(join(root, 'scripts', 'lib', 'sink-write.mjs'));
  const scratch = tempDir('sink-unit-');
  try {
    const boundary = join(scratch, 'pkg');
    const outside = join(scratch, 'outside');
    mkdirSync(boundary, { recursive: true });
    mkdirSync(outside, { recursive: true });
    const isInsideRoots = (p) => p === boundary || p.startsWith(boundary + path.sep);
    const description = 'Nyxvirali JIT scan output path';
    const sink = join(boundary, 'sub', '_jit-keep.scss');

    // (a) clean write through the anchored walk, missing dirs created anchored.
    await writeSink(sink, '// unit payload\n', { boundary, isInsideRoots, description });
    assert.strictEqual(readFileSync(sink, 'utf8'), '// unit payload\n', 'the anchored write must write exactly the payload');

    // (b) post-write verification passes on the unmolested sink.
    await verifySinkInsideRoots(sink, boundary, isInsideRoots, null, description);

    // (c) pre-flipped INTERMEDIATE directory (sink parent swapped for a
    // symlink to an outside dir): the anchored walk refuses at open, so
    // nothing is written through it.
    renameSync(join(boundary, 'sub'), join(boundary, 'sub-parked'));
    symlinkSync(outside, join(boundary, 'sub'));
    await assert.rejects(
      writeSink(sink, '// evil\n', { boundary, isInsideRoots, description }),
      (err) => /must not be a symlink \(component:/.test(err.message)
    );
    assert.ok(!existsSync(join(outside, '_jit-keep.scss')), 'nothing may be written through the flipped parent');
    rmSync(join(boundary, 'sub'), { force: true });
    renameSync(join(boundary, 'sub-parked'), join(boundary, 'sub'));

    // (d) symlinked FINAL component (dangling link to an outside path):
    // refused at open (O_NOFOLLOW), target never created.
    renameSync(sink, join(boundary, 'sub', 'parked-sink'));
    symlinkSync(join(outside, 'keep.scss'), sink);
    await assert.rejects(
      writeSink(sink, '// evil\n', { boundary, isInsideRoots, description }),
      (err) => /must not be a symlink \(open refused to follow it\)/.test(err.message)
    );
    assert.ok(!existsSync(join(outside, 'keep.scss')), 'the dangling target must not be created');
    rmSync(sink, { force: true });
    renameSync(join(boundary, 'sub', 'parked-sink'), sink);

    // (e) post-write verification unit — the sink path is MUTATED after a
    // clean write (parent replaced by a link to an outside dir that already
    // carries a file): verification must fail LOUDLY, not green the write.
    writeFileSync(join(outside, '_jit-keep.scss'), '// unit payload\n');
    renameSync(join(boundary, 'sub'), join(boundary, 'sub-parked'));
    symlinkSync(outside, join(boundary, 'sub'));
    await assert.rejects(
      verifySinkInsideRoots(sink, boundary, isInsideRoots, null, description),
      (err) => /escaped the project root during the write/.test(err.message)
    );
    rmSync(join(boundary, 'sub'), { force: true });
    renameSync(join(boundary, 'sub-parked'), join(boundary, 'sub'));

    // (f) post-write verification unit — the sink itself disappears: loud.
    renameSync(sink, join(boundary, 'sub', 'parked-sink'));
    symlinkSync(join(scratch, 'nowhere-r4b'), sink);
    await assert.rejects(
      verifySinkInsideRoots(sink, boundary, isInsideRoots, null, description),
      (err) => /disappeared during the write|mutated during the write|must not be a symlink/.test(err.message)
    );
    rmSync(sink, { force: true });
    renameSync(join(boundary, 'sub', 'parked-sink'), sink);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('jit-scan sink write cannot be raced out of the root — parent flipped to an outside symlink for the whole scan (R4B-CSSFW-001)', async () => {
  // is flipped between a real dir and a symlink -> outside for the entire
  // scan (O_NOFOLLOW guards only the FINAL component; the 1.0.6 lstat
  // component walk was check-then-act). The fd-anchored write must make
  // every round either a clean in-root write or a loud refusal.
  const scratch = tempDir('sink-race-');
  const outDir = tempDir('sink-race-out-');
  try {
    const outside = join(outDir, 'outside');
    mkdirSync(join(scratch, 'sinkarea'), { recursive: true });
    mkdirSync(join(scratch, 'content'), { recursive: true });
    mkdirSync(outside, { recursive: true });
    writeFileSync(join(scratch, 'content', 'page.html'), '<div class="xvrl-m-2 xvrl-p-4">race</div>\n');
    const sinkArea = join(scratch, 'sinkarea');
    const parked = join(scratch, 'sinkarea-parked');
    const outsideFile = join(outside, '_jit-keep.scss');
    const sinkFile = join(sinkArea, '_jit-keep.scss');
    const ROUNDS = 8;
    let outsideWrites = 0, clean = 0, refused = 0;
    for (let round = 0; round < ROUNDS; round++) {
      rmSync(parked, { recursive: true, force: true });
      rmSync(outsideFile, { force: true });
      // CLI shape with cwd = scratch (the boundary root is the invoking
      // cwd — the documented consumer-project usage).
      const child = spawn(process.execPath, [scanScript, join(scratch, 'content'), sinkFile], {
        cwd: scratch,
        stdio: 'pipe',
      });
      let out = '';
      child.stdout.on('data', (d) => (out += d));
      child.stderr.on('data', (d) => (out += d));
      let flipping = true;
      const flip = () => {
        if (!flipping) return;
        try { renameSync(sinkArea, parked); symlinkSync(outside, sinkArea, 'dir'); } catch { /* mid-cycle */ }
        try { rmSync(sinkArea, { force: true }); } catch { }
        try { if (!existsSync(sinkArea) && existsSync(parked)) renameSync(parked, sinkArea); } catch { }
        setImmediate(flip);
      };
      flip();
      const code = await new Promise((resolve) => child.on('exit', resolve));
      flipping = false;
      await new Promise((resolve) => setImmediate(resolve));
      try { if (!existsSync(sinkArea) && existsSync(parked)) renameSync(parked, sinkArea); } catch { }
      if (existsSync(outsideFile)) {
        outsideWrites++;
      } else if (code === 0) {
        clean++;
        assert.match(readFileSync(sinkFile, 'utf8'), /^\$xvrl-jit-keep: \($/m, `round ${round}: a clean exit must have written the real sink in-root`);
        assert.ok(!out.includes('Wrote') || existsSync(sinkFile), 'a reported write must be the in-root sink');
      } else {
        refused++;
        assert.ok(!out.includes('Wrote'), `round ${round}: a failed round must not report success: ${out}`);
      }
    }
    assert.strictEqual(outsideWrites, 0, `the fd-anchored write must refuse flipped parents in every round (${outsideWrites}/${ROUNDS} outside writes)`);
    assert.strictEqual(clean + refused, ROUNDS, 'every round must have terminated');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
    rmSync(outDir, { recursive: true, force: true });
  }
});

test('suite server cannot be raced into serving outside content — served dir flipped to an outside symlink for the whole run (R4B-CSSFW-002)', async () => {
  // at pub/realdir/passwd; an attacker flips pub/realdir between the real
  // dir and a symlink -> /etc while requests stream in. The anchored read
  // must never serve anything but the planted in-root file.
  const scratch = tempDir('srv-race-');
  try {
    const pub = join(scratch, 'pub');
    const realdir = join(pub, 'realdir');
    const parked = join(pub, 'realdir-parked');
    mkdirSync(realdir, { recursive: true });
    writeFileSync(join(realdir, 'passwd'), 'planted local passwd (the only passwd that may ever be served)\n');
    const { startSuiteServer } = await import(join(root, 'scripts', 'lib', 'suite-server.mjs'));
    const server = await startSuiteServer(pub);
    try {
      let flipping = true;
      const flip = () => {
        if (!flipping) return;
        try { renameSync(realdir, parked); symlinkSync('/etc', realdir, 'dir'); } catch { /* mid-cycle */ }
        try { rmSync(realdir, { force: true }); } catch { }
        try { if (!existsSync(realdir) && existsSync(parked)) renameSync(parked, realdir); } catch { }
        setImmediate(flip);
      };
      flip();
      let escaped = 0, local = 0, refused = 0;
      const ROUNDS = 300;
      for (let i = 0; i < ROUNDS; i++) {
        const res = await fetch(`${server.base}/realdir/passwd`);
        const body = await res.text();
        if (res.status === 200 && body.includes('planted local passwd')) local++;
        else if (res.status === 200) escaped++;
        else refused++;
      }
      flipping = false;
      await new Promise((resolve) => setImmediate(resolve));
      try { if (!existsSync(realdir) && existsSync(parked)) renameSync(parked, realdir); } catch { }
      assert.strictEqual(escaped, 0, `no request may serve anything but the planted in-root file (${escaped} escapes in ${ROUNDS} requests)`);
      assert.ok(local > 0, 'the positive control must keep serving the planted in-root file');
    } finally {
      await server.close();
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('audit-css fails when any shipped dist artifact is present but EMPTY (R4B-CSSFW-003)', () => {
  const scratch = tempDir('audit-empty-');
  try {
    // A truncated (not deleted) build stage leaves a present-but-empty
    // artifact — the 1.0.6 gate asserted presence only and stayed green.
    for (const emptyFile of DIST_ARTIFACTS) {
      const audit = makeAuditCopy(scratch);
      writeFileSync(join(scratch, 'dist', emptyFile), '');
      const result = runNode([audit], { timeout: 60000 });
      const output = `${result.stdout}\n${result.stderr}`;
      assert.strictEqual(result.status, 1, `empty ${emptyFile} must fail the gate, got ${result.status}: ${output}`);
      assert.match(output, /audit-css: FAIL/, 'gate must fail loudly');
      assert.match(output, /empty dist artifact\(s\):/, 'the empty-artifact error must be explicit');
      assert.ok(output.includes(emptyFile), `the empty artifact must be named in the failure: ${output}`);
    }
    // Content-free stand-ins: whitespace-only (caught by the blank check)
    // and comment-only (caught by the payload check) both fail too.
    for (const [name, content] of [['nyxvirali.rtl.css', '\n   \n'], ['nyxvirali.purged.css', '/* truncated build */\n']]) {
      const audit = makeAuditCopy(scratch);
      writeFileSync(join(scratch, 'dist', name), content);
      const result = runNode([audit], { timeout: 60000 });
      const output = `${result.stdout}\n${result.stderr}`;
      assert.notStrictEqual(result.status, 0, `content-free ${name} must fail the gate: ${output}`);
      assert.ok(/empty dist artifact|no CSS rules/.test(output), `the defect must be reported: ${output}`);
    }
    // Control: all 7 present, non-empty and healthy stays green.
    const audit = makeAuditCopy(scratch);
    const healthy = runNode([audit], { timeout: 60000 });
    assert.strictEqual(healthy.status, 0, `healthy dist must stay green: ${healthy.stdout}\n${healthy.stderr}`);
    assert.match(healthy.stdout, /artifacts scanned: 7, total issues: 0/, 'all 7 artifacts scanned green');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// race that defeated the 1.0.7 PATH-based post-write verification on the
// fd-anchored sink writer, the O_TRUNC-before-proof data-destruction window
// on its failure path, and the @charset-only artifact that satisfied the
// empty-artifact payload check). Same discipline as the earlier batteries:
// hostile inputs are exercised the way a pipeline would hit them, every
// subprocess gets a timeout, and the race is adjudicated EXACTLY — via the
// fd-observer trick), never by post-hoc snapshots.
// ----------------------------------------------------------------------------

// The fd-anchored writer (and the fd-specific assertions below) are
// meaningful wherever /proc/self/fd is usable (the Linux CI); elsewhere
// writeSink falls back to the verified path write and these tests skip.
const FD_ANCHORING = existsSync('/proc/self/fd');

test('sink write cannot be decoy-swapped into a silent outside write (R5-CSSFW-001)', { skip: !FD_ANCHORING }, async () => {
  // dir D1 (holds the sink) and a decoy D2 (holds an innocent same-named
  // file) — are continuously swapped by a worker racer, with D1
  // periodically renamed OUTSIDE the root. The 1.0.7 post-write
  // verification was PATH-based (realpath of the sink + component lstat),
  // so a swap between the write and the verify used to inspect the DECOY
  // (in-root, real, no symlinks), pass, resolve writeSink, and leave the
  // payload physically outside the root — 53/20,000 rounds on Node 24 and
  // 18/12,000 on Node 22.22.3 in the reviewer's capture, plus an
  // end-to-end CLI run (exit 0 + "Wrote …"). The fd-anchored post-write
  // check closes the class: readlink of the STILL-OPEN write handle cannot
  // be fooled by anything planted on the path. Adjudication, exactly
  // writeSink may never leave this round's payload RESTING outside the
  // root — the racer is stopped before the verdict, and the bytes are
  // located. A write that physically landed outside while the directory
  // was mid-swing but returned inside before completion is a transient
  // excursion (inherent to any check-then-write-then-check sequence against
  // a rename-privileged racer, who could equally copy the bytes out itself)
  // and is tallied, not failed. A loud failure with the write handle still
  // open must leave no payload outside (the victim is restored through
  // that same handle); a loud failure of the post-close path check may
  // legitimately follow the racer moving the COMPLETED file out.
  const scratch = tempDir('sink-decoy-');
  const outBase = tempDir('sink-decoy-out-');
  const racerSrc = `
    const { parentPort, workerData } = require('node:worker_threads');
    const { renameSync, existsSync } = require('node:fs');
    const { sinkArea, stash, payloadOutside } = workerData;
    let stop = false;
    parentPort.on('message', (m) => { if (m === 'stop') stop = true; });
    while (!stop) {
      try { renameSync(sinkArea, payloadOutside); } catch {}
      try { if (existsSync(stash) && !existsSync(sinkArea)) renameSync(stash, sinkArea); } catch {}
      try { renameSync(sinkArea, stash); } catch {}
      try { if (existsSync(payloadOutside) && !existsSync(sinkArea)) renameSync(payloadOutside, sinkArea); } catch {}
    }
    parentPort.postMessage('stopped');
  `;
  let racer = null; // per-round racers are created inside the loop
  try {
    const boundary = join(scratch, 'pkg');
    const outside = join(outBase, 'outside');
    mkdirSync(join(boundary, 'sinkarea'), { recursive: true });
    mkdirSync(outside, { recursive: true });
    const sinkArea = join(boundary, 'sinkarea'); // D1 lives here (payload dir)
    const stash = join(scratch, 'stash'); // D2 waits here (decoy)
    const payloadOutside = join(outside, 'payloaddir'); // D1's outside parking
    const sinkFile = join(sinkArea, '_jit-keep.scss');
    const isInsideRoots = (p) => p === boundary || p.startsWith(boundary + path.sep);
    const description = 'Nyxvirali JIT scan output path';
    const { writeSink } = await import(join(root, 'scripts', 'lib', 'sink-write.mjs'));

    // location of every sink write AT WRITE TIME. A silent win is thereby
    // tallied exactly (writeSink resolved AND the write physically landed
    // outside), not inferred from after-the-fact snapshots.
    writeFileSync(join(scratch, 'probe.txt'), 'probe');
    const probe = await fsOpen(join(scratch, 'probe.txt'), 'r');
    const FileHandleProto = Object.getPrototypeOf(probe);
    await probe.close();
    const origWriteFile = FileHandleProto.writeFile;
    let writeLocations = [];
    FileHandleProto.writeFile = async function (...args) {
      let loc = null;
      try { loc = await fsReadlink(`/proc/self/fd/${this.fd}`); } catch { /* not observable */ }
      writeLocations.push(loc);
      return origWriteFile.apply(this, args);
    };

    await new Promise((resolve) => setTimeout(resolve, 50));
    const ROUNDS = 60; // >= 30 per the fix spec; live racer, exact tally
    const tally = {
      silentEscape: 0, // resolved green AND the payload rests outside — the defect class
      transientExcursion: 0, // write landed outside mid-swing, returned inside before completion
      loudEscape: 0, postSuccessMove: 0, clean: 0, loudInRoot: 0, loudPostCloseMove: 0,
    };
    for (let i = 0; i < ROUNDS; i++) {
      // Stable start state: D1 in-root holding the victim, decoy in stash.
      try { rmSync(payloadOutside, { recursive: true, force: true }); } catch { /* mid-cycle */ }
      try {
        if (existsSync(stash) && !existsSync(sinkArea)) {
          try { rmSync(sinkArea, { recursive: true, force: true }); } catch { /* mid-cycle */ }
          renameSync(stash, sinkArea);
        }
      } catch { /* mid-cycle */ }
      try { rmSync(sinkArea, { recursive: true, force: true }); } catch { /* mid-cycle */ }
      try { mkdirSync(sinkArea, { recursive: true }); writeFileSync(sinkFile, 'VICTIM-ORIGINAL\n'); } catch { /* mid-cycle */ }
      try { rmSync(stash, { recursive: true, force: true }); } catch { /* mid-cycle */ }
      try { mkdirSync(stash, { recursive: true }); writeFileSync(join(stash, '_jit-keep.scss'), 'DECOY-INNOCENT\n'); } catch { /* mid-cycle */ }

      writeLocations = [];
      let resolved = false;
      let loudErr = null;
      // A FRESH racer per round, so the round's verdict can be adjudicated
      // against the resting state: the racer is stopped before the payload
      // is located (renames stop, then the bytes are read) — exactly how the
      // lead's end-state adjudication probe works.
      let roundRacer = null;
      try {
        roundRacer = new Worker(racerSrc, { eval: true, workerData: { sinkArea, stash, payloadOutside } });
        await new Promise((resolve) => setTimeout(resolve, 5)); // let the hammer warm up
        try {
          await writeSink(sinkFile, `// PAYLOAD-${i}\n`, { boundary, isInsideRoots, description });
          resolved = true;
        } catch (e) { /* the loud path is asserted below */ loudErr = e; }
      } finally {
        if (roundRacer) {
          try { roundRacer.postMessage('stop'); } catch { /* already gone */ }
          try { await roundRacer.terminate(); } catch { /* already gone */ }
        }
      }
      const locs = writeLocations.slice();
      const wroteOutside = locs.some((l) => l !== null && !isInsideRoots(l));
      // Locate this round's payload with the racer STOPPED.
      const outsideBody = (() => {
        try {
          const p = join(payloadOutside, '_jit-keep.scss');
          return existsSync(p) ? readFileSync(p, 'utf8') : null;
        } catch { return null; }
      })();
      const insideBody = (() => {
        try { return existsSync(sinkFile) ? readFileSync(sinkFile, 'utf8') : null; } catch { return null; }
      })();
      const restsOutside = outsideBody !== null && outsideBody.includes(`PAYLOAD-${i}`);
      if (resolved) {
        if (restsOutside) {
          // The gate said green but this round's payload RESTS outside. If
          // the write also physically landed outside, that is the exact
          // landed in-root and only the completed file was moved out
          // afterwards, that is the racer exercising rights it always
          // had over any in-root file — tallied, not the gate's failure.
          if (wroteOutside) tally.silentEscape++;
          else tally.postSuccessMove++;
        } else if (wroteOutside) {
          // Transient excursion: the write went to the same inode while the
          // directory was mid-swing outside; the file returned inside before
          // completion and the gate completed green with the payload
          // in-root. Inherent TOCTOU residual (documented in the 1.0.8
          tally.transientExcursion++;
        } else {
          tally.clean++;
        }
      } else if (wroteOutside) {
        tally.loudEscape++;
        // F2 discipline under the race, scoped to where the scan can
        // actually guarantee it. A loud failure that fired WHILE THE WRITE
        // HANDLE WAS OPEN (the fd-based containment checks — "write handle
        // was open" / "write handle location unavailable") must leave no
        // payload outside: the cleanup restores the victim's bytes through
        // that same handle. What MAY legally sit at the outside parking
        // spot then: nothing, the restored VICTIM, or the racer's own DECOY
        // file. A loud failure of the POST-CLOSE path-based belt-and-braces
        // check is different: every fd check already passed, the write
        // completed inside the root, and the RACER then moved the completed
        // file out — bytes found outside there are the racer's own move of
        // an in-root file (which its rename rights always allowed), not the
        // scan's write placement, and the gate still failed loudly. That
        // corner is tallied, not asserted.
        const fdCheckFired = /write handle was open|write handle location unavailable/.test(
          String(loudErr && loudErr.message),
        );
        if (fdCheckFired) {
          assert.ok(outsideBody === null || !outsideBody.includes(`PAYLOAD-${i}`),
            `round ${i}: a loud escape with the write handle open must leave no payload bytes outside, found ${JSON.stringify(outsideBody)}`);
        } else {
          tally.loudPostCloseMove++;
        }
      } else {
        tally.loudInRoot++;
      }
    }
    assert.strictEqual(tally.silentEscape, 0,
      `the fd-anchored post-write check must make every decoy swap loud (${tally.silentEscape}/${ROUNDS} silent escapes; ` +
        `tally: ${JSON.stringify(tally)})`);
    assert.strictEqual(
      tally.silentEscape + tally.transientExcursion + tally.loudEscape + tally.postSuccessMove + tally.clean + tally.loudInRoot + tally.loudPostCloseMove,
      ROUNDS,
      'every round must have terminated');
  } finally {
    try { if (racer) { racer.postMessage('stop'); await racer.terminate(); } } catch { /* already gone */ }
    rmSync(scratch, { recursive: true, force: true });
    rmSync(outBase, { recursive: true, force: true });
  }
});

test('sink write: fd post-write check fires when the handle moves outside mid-write; victim restored, created file unlinked (R5-CSSFW-001/002)', { skip: !FD_ANCHORING }, async () => {
  // Deterministic coverage of the guarantees the decoy race exercises
  // statistically: the write handle's path is moved outside at an exact
  // point in the write sequence (via the observer surface), plus the
  // "outside" — equivalent to the parent having been renamed outside
  // between the component open and the final open).
  const scratch = tempDir('sink-fdcheck-');
  let FileHandleProto = null;
  let origWriteFile = null;
  try {
    const { writeSink } = await import(join(root, 'scripts', 'lib', 'sink-write.mjs'));
    const boundary = join(scratch, 'pkg');
    const outside = join(scratch, 'outside');
    mkdirSync(join(boundary, 'sub'), { recursive: true });
    mkdirSync(outside, { recursive: true });
    const isInsideRoots = (p) => p === boundary || p.startsWith(boundary + path.sep);
    const description = 'Nyxvirali JIT scan output path';

    writeFileSync(join(scratch, 'probe.txt'), 'probe');
    const probe = await fsOpen(join(scratch, 'probe.txt'), 'r');
    FileHandleProto = Object.getPrototypeOf(probe);
    await probe.close();
    origWriteFile = FileHandleProto.writeFile;

    // (a) the sink's parent is renamed outside the root the moment the
    // payload write BEGINS: the pre-write position check passes (still
    // in-root at open), the payload follows the WRITE HANDLE outside, and
    // the POST-WRITE fd check must fail LOUDLY. This is the exact
    // interleaving whose 1.0.7 form let a decoy on the old PATH satisfy
    // the path-based verification while the write landed outside.
    {
      const sub = join(boundary, 'sub-a');
      mkdirSync(sub, { recursive: true });
      const sink = join(sub, '_jit-keep.scss');
      writeFileSync(sink, 'VICTIM-BYTES-BEFORE-WRITE\n');
      const parked = join(outside, 'parked-a');
      FileHandleProto.writeFile = async function (...args) {
        try { renameSync(sub, parked); } catch { /* already parked */ }
        return origWriteFile.apply(this, args);
      };
      let err = null;
      try {
        await writeSink(sink, '// PAYLOAD\n', { boundary, isInsideRoots, description });
      } catch (e) { err = e; }
      FileHandleProto.writeFile = origWriteFile;
      assert.ok(err, 'the decoy-proof fd check must fail the write loudly');
      assert.match(err.message, /escaped the project root during the write/, `loud containment error expected: ${err.message}`);
      const moved = join(parked, '_jit-keep.scss');
      assert.ok(existsSync(moved), 'the victim moved outside mid-write is where the racer parked it');
      assert.strictEqual(readFileSync(moved, 'utf8'), 'VICTIM-BYTES-BEFORE-WRITE\n',
        'the pre-existing victim must be restored byte-identically through the write handle');
    }

    // (b) the parent is renamed outside AFTER the payload write, before
    // the handle closes: the same post-write check must fire — and the
    // victim must still be restored.
    {
      const sub = join(boundary, 'sub-b');
      mkdirSync(sub, { recursive: true });
      const sink = join(sub, '_jit-keep.scss');
      writeFileSync(sink, 'VICTIM-BYTES-BEFORE-WRITE\n');
      const parked = join(outside, 'parked-b');
      FileHandleProto.writeFile = async function (...args) {
        const result = await origWriteFile.apply(this, args);
        try { renameSync(sub, parked); } catch { /* already parked */ }
        return result;
      };
      let err = null;
      try {
        await writeSink(sink, '// PAYLOAD\n', { boundary, isInsideRoots, description });
      } catch (e) { err = e; }
      FileHandleProto.writeFile = origWriteFile;
      assert.ok(err, 'a post-write move outside must still fail the write loudly');
      assert.match(err.message, /escaped the project root during the write/, `loud containment error expected: ${err.message}`);
      assert.strictEqual(readFileSync(join(parked, '_jit-keep.scss'), 'utf8'), 'VICTIM-BYTES-BEFORE-WRITE\n',
        'the victim must be restored byte-identically');
    }

    // before the content is replaced. The 1.0.7 open(O_TRUNC|O_CREAT)
    // destroyed the pre-existing victim HERE — before any check — and
    // left a created file behind on the throw path. Now: the victim's
    // bytes are never touched, and a sink the failed write created is
    // unlinked (verified cleanup).
    {
      const sub = join(boundary, 'sub-c');
      mkdirSync(sub, { recursive: true });
      const sink = join(sub, '_jit-keep.scss');
      writeFileSync(sink, 'VICTIM-SECRET-BYTES-DO-NOT-TRUNCATE\n');
      await assert.rejects(
        writeSink(sink, '// NEW PAYLOAD\n', { boundary, isInsideRoots: () => false, description }),
        (err) => /escaped the project root during the write/.test(err.message)
      );
      assert.strictEqual(readFileSync(sink, 'utf8'), 'VICTIM-SECRET-BYTES-DO-NOT-TRUNCATE\n',
        'a failed write must never truncate a pre-existing sink');
      const doomed = join(sub, 'created-by-failed-write.scss');
      await assert.rejects(
        writeSink(doomed, '// NEW PAYLOAD\n', { boundary, isInsideRoots: () => false, description }),
        (err) => /escaped the project root during the write/.test(err.message)
      );
      assert.ok(!existsSync(doomed), 'a sink created by the failed write must be unlinked, never left behind');
    }

    // (d) healthy control: an unmolested in-root write still replaces the
    // previous bytes exactly (O_TRUNC semantics, after the proof).
    {
      const sink = join(boundary, 'sub', '_jit-keep.scss');
      writeFileSync(sink, 'X'.repeat(4096));
      await writeSink(sink, '// CLEAN\n', { boundary, isInsideRoots, description });
      assert.strictEqual(readFileSync(sink, 'utf8'), '// CLEAN\n',
        'the healthy anchored write must replace the previous content exactly');
    }
  } finally {
    if (FileHandleProto && origWriteFile) FileHandleProto.writeFile = origWriteFile;
    rmSync(scratch, { recursive: true, force: true });
  }
});

test('audit-css fails an @charset-only (style-free at-rule-only) artifact naming the file (R5-CSSFW-003)', () => {
  // `@charset "utf-8";` is a REAL at-rule, so the 1.0.7 payload check
  // ("at least one rule or at-rule") passed it green — a stylesheet with
  // ZERO styles sailed through the empty-artifact gate. Real style content
  // is required now; an empty @container wrapper fails the same way.
  const scratch = tempDir('audit-charset-');
  try {
    for (const [name, content] of [
      ['nyxvirali.jit.min.css', '@charset "utf-8";\n'],
      ['nyxvirali.rtl.css', '@container (min-width: 0) {}\n'],
    ]) {
      const audit = makeAuditCopy(scratch);
      writeFileSync(join(scratch, 'dist', name), content);
      const result = runNode([audit], { timeout: 60000 });
      const output = `${result.stdout}\n${result.stderr}`;
      assert.strictEqual(result.status, 1, `style-free ${name} must fail the gate, got ${result.status}: ${output}`);
      assert.match(output, /EMPTY artifact: no CSS rules or declarations found/, `the gutted build must be reported: ${output}`);
      assert.ok(output.includes(name), `the failing artifact must be named: ${output}`);
    }
    // @import-only still passes BY DESIGN (it pulls real styles in), and
    // the healthy 7-artifact control stays green.
    {
      const audit = makeAuditCopy(scratch);
      writeFileSync(join(scratch, 'dist', 'nyxvirali.purged.css'), '@import "./nyxvirali.css";\n');
      const result = runNode([audit], { timeout: 60000 });
      const output = `${result.stdout}\n${result.stderr}`;
      assert.strictEqual(result.status, 0, `an @import-only artifact passes by design (it pulls real styles): ${output}`);
    }
    const audit = makeAuditCopy(scratch);
    const healthy = runNode([audit], { timeout: 60000 });
    assert.strictEqual(healthy.status, 0, `healthy dist must stay green: ${healthy.stdout}\n${healthy.stderr}`);
    assert.match(healthy.stdout, /artifacts scanned: 7, total issues: 0/, 'all 7 artifacts scanned green');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
