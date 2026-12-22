// Catches the `branches: ain, master]` corruption class — a bracket that closes
// nothing on its line — plus missing top-level keys, without adding a YAML
// dependency. Quoted strings and `#` comments are stripped by a single
// quote-state-aware scan, so valid YAML with unmatched brackets inside string
// values (`run: echo "Hello :)"`) or inside comments (`- run: echo hi # TODO ]`,
// whether it is inside a quoted scalar and strips a `#` comment only when the
// `#` starts OUTSIDE quotes (at line start or after whitespace, per the YAML
// comment rule); a `#` inside a quoted value (`echo "#tag"`) never starts a
// comment, and a `#` embedded in a plain scalar without preceding whitespace
// (`a#b`) is scalar content and stays checked. An UNTERMINATED quote is treated
// conservatively: everything after the opening quote is kept intact — a `#`
// following it is quoted-scalar content, not a comment start, so any bracket
// after it is still checked and the line fails the gate rather than letting
// span and `\\` consumes its second backslash, so only a true `"` closes it — a
// valid escaped line (`echo "a \" b" # :)`) closes at the real quote and its
// `#` comment is stripped, while a `\"` that swallows the intended closer
// (`echo "a \" # ]`) leaves the span unterminated and that corner still fails
// backslash is NOT an escape in single-quoted spans (YAML escapes `''` there)
// or in plain scalars. Limitation: per-line bracket balance assumes no
// multi-line YAML flow collections and no multi-line quoted scalars, which
// unpaired apostrophe in plain-scalar prose with an unbalanced bracket in a
// trailing comment (`- name: Check it's ok # ]` — valid YAML) still fails the
// gate — the documented 1.0.5-doctrine fail-conservatism: better to fail valid
// YAML than let corruption hide behind a `#`.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const workflowsDir = join(dirname(fileURLToPath(import.meta.url)), '..', '.github', 'workflows');

// Returns one line with quoted-string spans and outside-quotes `#` comments
// removed, leaving exactly the characters the bracket check must balance.
// is inside a quoted scalar —
//   - a terminated quoted span is removed, so `"Hello :)"` and `'#tag'` are
//     never comment or flow syntax;
//   - a `#` at line start or after whitespace begins a comment ONLY when no
//     quote is open (the YAML rule), so `# TODO ]` prose is ignored but a `#`
//     inside a string value (`echo "#tag"`) cannot hide anything after it;
//   - a quote left unterminated at end-of-line keeps the rest of the line
//     intact (quoted-scalar content, not a comment), so a bracket after it is
//     still checked — the conservative direction: corruption never hides;
//   - inside a double-quoted span a backslash escapes the NEXT character
//     closes at its true `"`) and `\\` consumes its second backslash; a
//     backslash in a single-quoted span or plain scalar is plain content.
function stripQuotedAndCommented(line) {
  let code = '';
  let quote = null; // '"' or "'" while inside a quoted scalar
  let openIndex = -1; // where the currently-open quote started
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (quote === '"' && ch === '\\') {
        i++; // escaped char (R5-UIFW-002): `\"` cannot close the span, `\\` drops its pair
        continue;
      }
      if (ch === quote) quote = null; // span closed — its content is dropped
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      openIndex = i;
      continue;
    }
    if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]))) break; // comment: rest of line
    code += ch;
  }
  if (quote) code += line.slice(openIndex); // unterminated → keep the rest intact
  return code;
}

// Returns an array of failure strings for one workflow file's lines.
// Exported for tests/workflow-lint.test.mjs (true-positive and false-positive
// fixtures) — the gate must fail on real corruption and pass on valid YAML.
export function checkWorkflowText(file, lines) {
  const failures = [];
  lines.forEach((line, index) => {
    // Quoted spans and comments are removed by one quote-state-aware pass:
    // `"Hello :)"`/`'ain]'` are string contents, not flow-collection syntax
    // inside a double-quoted span `\"` is an escape, not a closer, so the
    const code = stripQuotedAndCommented(line);
    const pairs = { '[': ']', '{': '}', '(': ')' };
    const closers = new Set(Object.values(pairs));
    const stack = [];
    for (const ch of code) {
      if (pairs[ch]) stack.push(pairs[ch]);
      else if (closers.has(ch) && stack.pop() !== ch) {
        failures.push(`${file}:${index + 1} unbalanced '${ch}' — ${JSON.stringify(line.trim())}`);
        return;
      }
    }
    if (stack.length) failures.push(`${file}:${index + 1} unclosed '${stack.join("', '")}' — ${JSON.stringify(line.trim())}`);
  });
  const source = lines.join('\n');
  for (const key of ['name:', 'on:', 'jobs:']) {
    if (!new RegExp(`^${key}`, 'm').test(source)) failures.push(`${file}: missing top-level '${key}' key`);
  }
  return failures;
}

const isCli = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const files = readdirSync(workflowsDir).filter((file) => file.endsWith('.yml') || file.endsWith('.yaml'));
  if (!files.length) throw new Error('no workflow files found under .github/workflows');

  const failures = [];
  for (const file of files) {
    const lines = readFileSync(join(workflowsDir, file), 'utf8').split('\n');
    failures.push(...checkWorkflowText(file, lines));
  }

  if (failures.length) {
    console.error('workflow check failed:');
    for (const failure of failures) console.error(` - ${failure}`);
    process.exit(1);
  }
  console.log(`workflow check passed: ${files.join(', ')}`);
}
