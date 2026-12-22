//
// Mirrors scripts/build-bundle.mjs: the generation logic is a pure exported
// function (buildCss) used by BOTH `npm run build:css` and
// tests/css-parity.test.mjs, so the parity gate compares the shipped bytes
// against the exact same regeneration the release build performs — a stale or
// hand-edited CSS artifact fails the suite exactly like a stale bundle.
//
// Byte compatibility: the 1.0.5 build ran the sass CLI
// (`sass --no-error-css --style=... --no-source-map src/scss/nyxui.scss <out>`);
// the CLI writes the compiled CSS followed by a final newline, while the sass
// JS API's result.css omits that newline — buildCss appends it, so the emitted
// bytes are identical to the previous CLI build (verified md5-identical
// against the 1.0.5 artifacts before this switch). A compile failure throws
// before any file is written, matching the CLI's --no-error-css behavior
// (error CSS was never written into dist).
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const ENTRY = 'src/scss/nyxui.scss';
const OUTPUTS = [
  ['dist/css/nyxui.css', 'expanded'],
  ['dist/css/nyxui.min.css', 'compressed']
];

// Pure regeneration (exported for tests/css-parity.test.mjs): returns the
// exact bytes `npm run build:css` writes, without touching the filesystem.
export function buildCss(rootDir = root) {
  return OUTPUTS.map(([file, style]) => ({
    file,
    style,
    css: sass.compile(join(rootDir, ENTRY), { style, sourceMap: false }).css + '\n'
  }));
}

const isCli = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  for (const { file, style, css } of buildCss()) {
    writeFileSync(join(root, file), css, 'utf8');
    console.log(`wrote ${file} (${style}, ${css.length} bytes)`);
  }
}
