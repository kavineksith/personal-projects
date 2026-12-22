//
// The bundle is a single IIFE that concatenates the 12 runtime modules with
// their import/export statements stripped (everything shares one scope).
// Run via `npm run build:js`. tests/bundle.test.mjs asserts (a) per-module
// content parity between each `─── bundled: <module> ───` section and src/js
// (localizes staleness) and (b) WHOLE-FILE parity against a fresh in-test
// generated too, so hand-injected code anywhere in the artifact fails the
// suite, not just inside a module section).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const MODULES = [
  ['dom.js', 'src/js/core/dom.js'],
  ['toast.js', 'src/js/components/toast.js'],
  ['theme-manager.js', 'src/js/core/theme-manager.js'],
  ['dialog.js', 'src/js/components/dialog.js'],
  ['dropdown.js', 'src/js/components/dropdown.js'],
  ['tabs.js', 'src/js/components/tabs.js'],
  ['accordion.js', 'src/js/components/accordion.js'],
  ['popover.js', 'src/js/components/popover.js'],
  ['validation.js', 'src/js/forms/validation.js'],
  ['password.js', 'src/js/forms/password.js'],
  ['file-upload.js', 'src/js/forms/file-upload.js'],
  ['nyxui.js', 'src/js/core/nyxui.js']
];

// Strip import/export syntax and indent the module body for the IIFE.
function transform(source, name) {
  const out = [];
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('import ')) {
      if (!trimmed.endsWith(';')) {
        throw new Error(`${name}: multi-line imports are not supported by the bundle transform`);
      }
      continue; // imports vanish: all bundled modules share one scope
    }
    const body = trimmed.replace(/^export\s+(?=(?:function|class|const|let)\b)/, '');
    out.push(body.length === 0 ? '' : `  ${body}`);
  }
  while (out.length && out.at(-1) === '') out.pop();
  if (!out.length) throw new Error(`${name}: empty module`);
  return out.join('\n');
}

// Pure regeneration (exported for the whole-file parity test in
// tests/bundle.test.mjs): returns the exact bytes `npm run build:js` writes,
// without touching the filesystem.
export function buildBundle(rootDir = root) {
  const sections = MODULES.map(([name, rel]) => {
    const source = readFileSync(join(rootDir, rel), 'utf8');
    return `  // ─── bundled: ${name} ───\n${transform(source, name)}`;
  });

  return [
    '// nyxvirali-ui-framework — dist bundle. GENERATED FILE, do not edit by hand.',
    '// Regenerate with `npm run build:js` (scripts/build-bundle.mjs). tests/bundle.test.mjs',
    '// asserts that every `─── bundled: <module> ───` section below mirrors src/js.',
    '',
    '(function () {',
    "  'use strict';",
    sections.join('\n\n\n'),
    '',
    '',
    '  // Expose the public API on window (Nyxvirali does not auto-init; the consumer',
    '  // must call NyxUI.init(document)). NyxUI already has static init/',
    '  // destroy/toast/theme methods — do not shadow them with the free-function wrappers.',
    '  if (typeof window !== \'undefined\') {',
    '    window.NyxUI = NyxUI;',
    '    window.NyxThemeManager = NyxThemeManager;',
    '    window.createThemeManager = createThemeManager;',
    '  }',
    '})();'
  ].join('\n') + '\n';
}

const isCli = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const bundle = buildBundle();
  writeFileSync(join(root, 'dist', 'js', 'nyxui.bundle.js'), bundle, 'utf8');
  console.log(`wrote dist/js/nyxui.bundle.js (${MODULES.length} modules, ${bundle.split('\n').length} lines)`);
}
