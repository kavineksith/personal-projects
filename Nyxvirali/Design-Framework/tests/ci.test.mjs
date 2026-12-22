import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// ---------------------------------------------------------------------------
// renamed `build` / `build:jit` / `build:plugins` script would have silently
// SKIPPED its step. These tests pin the workflow's contract:
//   - it must parse (a YAML-subset parser below — it throws on tabs,
//     broken indentation and key-less lines, and its strictness is itself
//     unit-tested right above the workflow assertions);
//   - every `npm run <script>` it invokes must exist in package.json;
//   - no step may be `--if-present`-gated;
//   - `npm test` runs last, ungated, on the Node 20 + 24 matrix.
// ---------------------------------------------------------------------------

// Minimal YAML-subset parser for GitHub workflow files as this repo writes
// them: nested mappings, "- " sequences (inline mapping items and
// continuations), quoted scalars, flow sequences ([a, 'b']) and full-line
// comments. Anything else — tabs, odd indentation, key-less mapping lines,
// trailing over-indented content — throws.
function parseWorkflow(text) {
  const lines = [];
  for (const raw of text.split(/\r?\n/)) {
    if (raw.includes('\t')) throw new Error(`tab character in workflow line: ${raw}`);
    if (raw.trim() === '' || /^\s*#/.test(raw)) continue;
    const indent = raw.length - raw.replace(/^ +/, '').length;
    if (indent % 2 !== 0) throw new Error(`indentation must be 2-space steps: ${raw}`);
    lines.push({ indent, raw });
  }

  let pos = 0;
  const KEY = /^([^:#\s]+):(?:\s+(.*))?$/;

  const parseScalar = (s) => {
    s = s.trim();
    if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
      return s.slice(1, -1);
    }
    return s;
  };
  const parseValue = (s) => {
    s = s.trim();
    if (s.startsWith('[') && s.endsWith(']')) {
      const inner = s.slice(1, -1).trim();
      return inner === '' ? [] : inner.split(',').map((item) => parseScalar(item));
    }
    if (s.startsWith('[') || s.endsWith(']')) throw new Error(`unbalanced flow sequence: ${s}`);
    return parseScalar(s);
  };

  const parseMapping = (indent) => {
    const obj = {};
    while (pos < lines.length && lines[pos].indent === indent) {
      if (lines[pos].raw.trimStart().startsWith('- ')) return obj;
      const m = lines[pos].raw.trimStart().match(KEY);
      if (!m) throw new Error(`unparseable mapping line: ${lines[pos].raw}`);
      pos += 1;
      if (m[2] !== undefined && m[2] !== '') {
        obj[m[1]] = parseValue(m[2]);
      } else if (pos < lines.length && lines[pos].indent > indent) {
        obj[m[1]] = parseBlock(lines[pos].indent);
      } else {
        obj[m[1]] = null;
      }
    }
    return obj;
  };

  const parseSequence = (indent) => {
    const items = [];
    while (pos < lines.length && lines[pos].indent === indent && lines[pos].raw.trimStart().startsWith('- ')) {
      const rest = lines[pos].raw.trimStart().slice(2);
      pos += 1;
      const m = rest.match(KEY);
      if (m) {
        // Inline mapping item ("- key: value"); further keys of the same
        // item live two columns deeper.
        const obj = {};
        if (m[2] !== undefined && m[2] !== '') {
          obj[m[1]] = parseValue(m[2]);
        } else if (pos < lines.length && lines[pos].indent > indent + 2) {
          obj[m[1]] = parseBlock(lines[pos].indent);
        } else {
          obj[m[1]] = null;
        }
        if (pos < lines.length && lines[pos].indent === indent + 2
            && !lines[pos].raw.trimStart().startsWith('- ')) {
          Object.assign(obj, parseMapping(indent + 2));
        }
        items.push(obj);
      } else {
        items.push(parseValue(rest));
      }
    }
    return items;
  };

  function parseBlock(indent) {
    if (pos < lines.length && lines[pos].raw.trimStart().startsWith('- ')) return parseSequence(indent);
    return parseMapping(indent);
  }

  const doc = parseBlock(0);
  if (pos < lines.length) throw new Error(`trailing content at line: ${lines[pos].raw}`);
  return doc;
}

test('the workflow parser rejects malformed YAML (non-vacuous)', () => {
  assert.throws(() => parseWorkflow('jobs:\n\t- run: x\n'), /tab character/);
  assert.throws(() => parseWorkflow('jobs:\n  build:\n    run npm test\n'), /unparseable mapping line/);
  assert.throws(() => parseWorkflow('jobs:\n  build:\n   odd: indent\n'), /2-space steps/);
  assert.throws(() => parseWorkflow('jobs:\n  build: x\n      orphan: y\n'), /trailing content/);
  // And it accepts the real subset shapes (flow lists, comments, nesting).
  const ok = parseWorkflow([
    'on:',
    '  push:',
    "    branches: [main, 'master']",
    'jobs:',
    '  test:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - run: npm test',
    '',
  ].join('\n'));
  assert.deepStrictEqual(ok.jobs.test.steps, [
    { uses: 'actions/checkout@v4' },
    { run: 'npm test' },
  ]);
  assert.deepStrictEqual(ok.on.push.branches, ['main', 'master']);
});

test('ci.yml parses and runs the full gate sequence ungated on Node 20 + 24', () => {
  const ciPath = join(root, '.github', 'workflows', 'ci.yml');
  const text = readFileSync(ciPath, 'utf8');
  // Comment lines are prose and may mention the flag; actual steps may not.
  const nonComment = text.split(/\r?\n/).filter((l) => !/^\s*#/.test(l)).join('\n');
  assert.ok(!nonComment.includes('--if-present'), 'no CI step may be --if-present-gated (R4-DFW-003)');

  const wf = parseWorkflow(text);
  const job = wf.jobs['build-and-test'];
  assert.ok(job, 'build-and-test job must exist');
  assert.deepStrictEqual(job.strategy.matrix['node-version'], ['20', '24'],
    'CI must keep testing both pinned runtimes');
  assert.strictEqual(job.strategy['fail-fast'], 'false');

  const runSteps = job.steps.filter((s) => s.run !== undefined).map((s) => s.run);
  assert.deepStrictEqual(runSteps, [
    'npm ci || npm install',
    'npm run lint',
    'npm run build',
    'npm run build:jit',
    'npm run build:plugins',
    'npm test',
  ], 'the gate sequence must stay complete, in order, with npm test last');
});

test('every workflow-referenced npm script exists in package.json', () => {
  const text = readFileSync(join(root, '.github', 'workflows', 'ci.yml'), 'utf8');
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const referenced = [...text.matchAll(/npm run ([\w:.-]+)/g)].map((m) => m[1]);
  assert.ok(referenced.length >= 4, 'expected the build/gate steps to be referenced');
  const missing = referenced.filter((name) => !(name in pkg.scripts));
  assert.deepStrictEqual(missing, [],
    `CI steps reference scripts that do not exist (would fail the job): ${missing.join(', ')}`);
  assert.ok('test' in pkg.scripts, 'npm test requires scripts.test');
});
