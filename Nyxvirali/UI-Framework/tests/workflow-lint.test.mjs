// ignore brackets inside quoted strings (valid YAML like `run: echo "Hello :)"`)
// while still failing on the real corruption class (`branches: ain, master]`,
// flow-collection syntax, and must not false-positive the gate either.
// an UNTERMINATED quote is quoted-scalar content, not a comment start, so a
// bracket after it must still fail the gate (conservative: corruption never
// hides), while a `#` inside a terminated quoted string passes normally.
// next character — `\"` does not close the span, so a valid escaped line
// closes at its true quote (the trailing `#` then becomes a comment) while
// a `\"` that swallows the intended closer leaves the span unterminated and
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkWorkflowText } from '../scripts/check-workflows.mjs';

const WORKFLOW = [
  'name: CI',
  'on:',
  '  push:',
  '    branches: [main, master]',
  'jobs:',
  '  build:',
  '    runs-on: ubuntu-latest',
  '    steps:',
  '      - run: echo "Hello :)"',
  "      - run: echo 'contains ] stray bracket'",
  '      - run: npm test'
];

test('valid YAML with unmatched brackets inside quoted strings passes the gate (R3-UIFW-007)', () => {
  assert.deepEqual(checkWorkflowText('ci.yml', [...WORKFLOW]), [],
    'brackets inside string values are not flow-collection syntax');
});

test('the `branches: ain, master]` corruption class still fails the gate (UIFW-008)', () => {
  const corrupted = WORKFLOW.map((line) => line.replace('branches: [main, master]', 'branches: ain, master]'));
  const failures = checkWorkflowText('ci.yml', corrupted);
  assert.ok(failures.length >= 1, 'corruption is flagged');
  assert.match(failures.join('\n'), /unbalanced '\]'/, 'the stray closer is reported');
});

test('an unclosed flow collection fails the gate', () => {
  const corrupted = WORKFLOW.map((line) => (line.includes('branches:') ? '    branches: [main, master' : line));
  const failures = checkWorkflowText('ci.yml', corrupted);
  assert.ok(failures.some((f) => f.includes("unclosed ']'")), 'unclosed bracket reported');
});

test('unmatched brackets inside `#` comments pass the gate (R4-UIFW-002)', () => {
  const withComments = [
    ...WORKFLOW,
    '      - run: echo hi # TODO ]',
    '      - run: echo hi # [wip',
    '    # release checklist: [build, test, deploy',
    '    branches: [main, master] # stable branches: [main, master]'
  ];
  assert.deepEqual(checkWorkflowText('ci.yml', withComments), [],
    'a bracket after a `#` comment marker is a comment, not flow-collection syntax');
});

test('a `#` inside a quoted string is stripped with the string — it never starts a comment', () => {
  // `echo "#tag"` is a quoted value; stripping comments before quotes would
  // treat `#tag"` as a comment start and could hide real corruption on the
  // rest of the line. The stray `]` outside the quoted span must stay flagged.
  const quoted = WORKFLOW.map((line) => (line.includes('npm test') ? '      - run: echo "#tag" ain, master]' : line));
  const failures = checkWorkflowText('ci.yml', quoted);
  assert.ok(failures.some((f) => /unbalanced '\]'/.test(f)),
    'corruption after an in-string `#` is still reported');
});

test('quoted spans are stripped before comments — a stray bracket outside the quoted value is still flagged', () => {
  // `'a # b'` is one quoted scalar containing ` # `; the trailing `]` is
  // outside it and must fail. (Stripping comments first would hide it.)
  const quoted = WORKFLOW.map((line) => (line.includes('npm test') ? "      - run: echo 'a # b' ]" : line));
  const failures = checkWorkflowText('ci.yml', quoted);
  assert.ok(failures.some((f) => /unbalanced '\]'/.test(f)),
    'the stray `]` after the quoted scalar is reported');
});

test('a `#` after an unterminated quote is quoted content, not a comment — brackets after it still fail (R4B-UIFW-001)', () => {
  // `- run: echo "unterminated # ]` has no closing quote, so the ` # ]` tail
  // is (possibly multi-line) quoted-scalar content, not a comment. The gate
  // keeps the rest of the line intact and FAILS — conservative, so real
  // corruption can never hide behind a `#` inside an unterminated quote
  // (the 1.0.6 comment strip wrongly passed this class; 1.0.5 failed it).
  const unterminated = [
    '      - run: echo "unterminated # ]',
    "      - run: echo 'unterminated # ]",
    '    branches: "ain, master] # see'
  ];
  for (const line of unterminated) {
    const lines = WORKFLOW.map((l) => (l.includes('npm test') ? line : l));
    const failures = checkWorkflowText('ci.yml', lines);
    assert.ok(failures.some((f) => /unbalanced '\]'/.test(f)),
      `the stray \`]\` after the unterminated quote is reported: ${line}`);
  }
});

test('a quoted `#` with no stray brackets passes the gate (R4B-UIFW-001 regression)', () => {
  // `echo "#tag"` is legitimate YAML: the `#` is inside a quoted string, so
  // it never starts a comment and the line has nothing to flag.
  const quoted = WORKFLOW.map((line) => (line.includes('npm test') ? '      - run: echo "#tag"' : line));
  assert.deepEqual(checkWorkflowText('ci.yml', quoted), [],
    'a `#` inside a quoted string is string content, not a comment');
});

test('a `\\"` inside a double-quoted scalar does not close it — the span closes at the true quote and the `#` comment is stripped (R5-UIFW-002)', () => {
  // `echo "a \" b" # :)` is valid YAML: the `\"` is an escaped quote INSIDE
  // the scalar, the span ends at the true closing quote, and `# :)` is a
  // comment. 1.0.7 had no escape rule: it closed the span at the `\"`, so the
  // true quote opened a spurious "unterminated" span whose kept content made
  // the `)` unbalanced — a false positive on valid YAML (a bracket in the
  // trailing comment behaves the same once the comment is real).
  for (const line of ['      - run: echo "a \\" b" # :)', '      - run: echo "a \\" b" # ]']) {
    const escaped = WORKFLOW.map((l) => (l.includes('npm test') ? line : l));
    assert.deepEqual(checkWorkflowText('ci.yml', escaped), [],
      `valid escaped line passes the gate: ${line}`);
  }
});

test('an escaped quote that swallows the intended closer keeps the corner failing (R5-UIFW-002)', () => {
  // `echo "a \" # ]` has no closing quote on the line (the `\"` is escaped),
  // so the ` # ]` tail is quoted-scalar content, not a comment — the gate
  // keeps the rest of the line intact and FAILS on the stray `]`. That is
  // (1.0.7 wrongly passed this line; 1.0.5 failed it).
  const escaped = WORKFLOW.map((l) => (l.includes('npm test') ? '      - run: echo "a \\" # ]' : l));
  const failures = checkWorkflowText('ci.yml', escaped);
  assert.ok(failures.some((f) => /unbalanced '\]'/.test(f)),
    'the stray `]` inside the unterminated escaped scalar is reported');
});

test('JSON-in-shell values with escaped quotes pass the gate (R5-UIFW-002)', () => {
  // `echo "{\"key\": 1}"` is one complete double-quoted scalar: both `\"`
  // are escapes, so the span survives to the true closing quote and the
  // `{`/`}` inside are string contents, not flow-collection syntax.
  const json = WORKFLOW.map((l) => (l.includes('npm test') ? '      - run: echo "{\\"key\\": 1}"' : l));
  assert.deepEqual(checkWorkflowText('ci.yml', json), [],
    'escaped quotes in a JSON-in-shell value do not close the scalar early');
});

test('an escaped quote mid-string keeps an unterminated corner failing (R5-UIFW-002)', () => {
  // `echo "a \" b # ]`: the `\"` mid-string is an escape, so the scalar
  // never closes on this line; the ` # ]` tail LOOKS like a comment but is
  // quoted-scalar content — the `]` must still be checked and the gate must
  // FAIL (conservative: corruption never hides; 1.0.5 failed this class).
  const escaped = WORKFLOW.map((l) => (l.includes('npm test') ? '      - run: echo "a \\" b # ]' : l));
  const failures = checkWorkflowText('ci.yml', escaped);
  assert.ok(failures.some((f) => /unbalanced '\]'/.test(f)),
    'the stray `]` after the unterminated escaped scalar is reported');
});

test('missing top-level keys fail the gate', () => {
  const failures = checkWorkflowText('ci.yml', ['  - run: echo hi']);
  for (const key of ['name:', 'on:', 'jobs:']) {
    assert.ok(failures.some((f) => f.includes(`missing top-level '${key}' key`)), `${key} required`);
  }
});
