#!/usr/bin/env node
// Portable test-runner shim for `npm test`.
//
//   node --test 'tests/*.test.mjs'
// The quoted glob is expanded by Node's own test runner, which only supports
// glob arguments since Node 21. On the project's pinned runtimes (Node 20 —
// see .nvmrc and .github/workflows/ci.yml — and Node 18 per `engines`) the
// runner received the literal path `tests/*.test.mjs`, matched no file, and
// exited 1 with ZERO tests executed, so CI could never go green. A bare
// directory argument (`node --test tests/`) is also not portable: current
// Node treats it as a literal test file and fails with `test failed`.
//
// Enumerating the test files here and passing them to `node --test`
// explicitly behaves identically on every supported Node (18/20/21+).
//
// level of tests/, so a test at tests/sub/foo.test.mjs (or any *.test.cjs)
// was silently skipped while `npm test` stayed green. Discovery is now:
//  - RECURSIVE: every subdirectory under tests/ is walked (any depth);
//  - *.test.mjs, *.test.cjs and *.test.js are all discovered — `node --test`
//    loads explicitly-passed files of any extension (.js as ESM here because
//    package.json has `"type": "module"`);
//  - DETERMINISTIC: directory entries are read sorted and the final list is
//    sorted by tests/-relative path, so the same tree always yields the
//    same run order;
//  - NO DOUBLE-RUNS: symlinked directories are walked exactly once (a
//    realpath guard stops cycles and re-entered trees) and a file reachable
//    through several paths is scheduled exactly once (realpath dedupe);
//  - LOUD: a test file that cannot be resolved (e.g. a broken symlink
//    named *.test.*) is a hard error — a test that fails to LOAD must fail
//    the run, never silently skip (node --test also exits non-zero when an
//    explicit file has a syntax error, verified on Node 20 and 24).
//
// Guarantees (unchanged from 1.0.5):
//  - every discovered test file runs, on Node 18, 20 and 21+ alike;
//  - a missing or empty tests/ tree is a hard error — a test run that
//    executes nothing must never look green;
//  - the child's exit status is propagated, so failing tests fail `npm test`.
import { readdirSync, realpathSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const testsDir = join(root, 'tests');

// A "test file" is any *.test.mjs / *.test.cjs / *.test.js under tests/.
const TEST_FILE = /\.test\.(mjs|cjs|js)$/;

const files = []; // tests/-relative paths, sorted before use
const walkedDirs = new Set(); // realpaths of directories already walked
const scheduled = new Set(); // realpaths of test files already scheduled

function fatal(message) {
  console.error(`run-tests: ${message}`);
  process.exit(1);
}

function scheduleFile(fullPath, relPath) {
  if (!TEST_FILE.test(relPath)) return; // not a test file
  let real;
  try {
    real = realpathSync(fullPath);
  } catch (err) {
    fatal(`cannot resolve test file ${relPath}: ${err.message}`);
  }
  if (scheduled.has(real)) return; // same physical file via another path
  scheduled.add(real);
  files.push(relPath);
}

function descend(fullPath, relPath) {
  // Walk a directory once per physical location: realpath dedupe stops
  // symlink cycles (tests/loop -> tests/) and double-walks of a tree that
  // is reachable through several links.
  let real;
  try {
    real = realpathSync(fullPath);
  } catch (err) {
    fatal(`cannot read ${fullPath}: ${err.message}`);
  }
  if (walkedDirs.has(real)) return;
  walkedDirs.add(real);
  let entries;
  try {
    entries = readdirSync(fullPath, { withFileTypes: true });
  } catch (err) {
    fatal(`cannot read ${fullPath}: ${err.message}`);
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const entryRel = relPath === '' ? entry.name : `${relPath}/${entry.name}`;
    const entryFull = join(fullPath, entry.name);
    if (entry.isDirectory()) {
      descend(entryFull, entryRel);
    } else if (entry.isSymbolicLink()) {
      // Follow the link once. A linked directory is walked like a real one;
      // a linked file is scheduled like a real one. A link that claims to
      // be a test file but resolves nowhere is a loud error, not a skip.
      let st;
      try {
        st = statSync(entryFull); // follows the link
      } catch (err) {
        if (TEST_FILE.test(entry.name)) {
          fatal(`broken test symlink ${entryRel}: ${err.message}`);
        }
        continue;
      }
      if (st.isDirectory()) descend(entryFull, entryRel);
      else if (st.isFile()) scheduleFile(entryFull, entryRel);
    } else if (entry.isFile()) {
      scheduleFile(entryFull, entryRel);
    }
    // Anything else (fifo, socket, …) is not a loadable test file; ignore.
  }
}

descend(testsDir, '');

if (files.length === 0) {
  fatal(`no *.test.{mjs,cjs,js} files found under ${testsDir} — refusing to run an empty suite`);
}

files.sort();

console.error(`run-tests: node ${process.version} — ${files.length} test file(s): ${files.join(', ')}`);

const result = spawnSync(process.execPath, ['--test', ...files.map((f) => join(testsDir, f))], {
  cwd: root,
  stdio: 'inherit',
});

if (result.error) {
  console.error(`run-tests: failed to launch the test runner: ${result.error.message}`);
  process.exit(1);
}
// status is null when the runner itself was killed; that must fail too.
process.exit(result.status ?? 1);
