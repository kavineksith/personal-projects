// Zero-dependency build: wraps the ESM sources into UMD bundles.
// Run:  node scripts/build.mjs
//
// Inputs:
//   src/jexnevexa-motion.mjs         (ESM source, ends with `export { ... }`)
//   src/jexnevexa-motion-editor.mjs  (ESM source, ends with `export { ... }`)
// Outputs:
//   dist/jexnevexa-motion.js         (UMD bundle, global `JexMotion`)
//   dist/jexnevexa-motion-editor.js  (UMD bundle, global `JexMotionEditor`)
//
// Each output is unminified and usable as a plain <script>, as a CommonJS
// module (require('./dist/jexnevexa-motion.js')), or as an AMD module. No bundler, no
// transpiler, no CSS pipeline — just Node's fs and a string wrapper.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, 'dist');
mkdirSync(dist, { recursive: true });

// Single source of truth for the version string: package.json. The banners,
// runtime constants and type headers must never drift apart again (they said
// v2.0.0 while the package shipped 2.0.1).
const VERSION = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

const exportLine = /^export \{[^}]*\};?\s*$/m;

/**
 * Wrap an ESM body in a UMD shim.
 * @param {string} body     source with the trailing `export {...}` line removed
 * @param {string} globalName  the property name to expose on `window`/`self`
 * @param {string} banner    header comment for the output file
 */
function wrapUmd(body, globalName, banner) {
  return `${banner}
(function (root, factory) {
  'use strict';
  var lib = factory();
  if (typeof define === 'function' && define.amd) {
    define([], function () { return lib; });
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = lib;
    module.exports.default = lib;
  }
  if (typeof window !== 'undefined') {
    window.${globalName} = lib;
  } else if (root) {
    root.${globalName} = root.${globalName} || lib;
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

${body}

  return ${globalName === 'JexMotion' ? 'jexMotion' : 'JexMotionEditorAPI'};
}));
`;
}

function buildOne(srcPath, outName, globalName, banner) {
  const src = readFileSync(join(root, 'src', srcPath), 'utf8');
  if (!exportLine.test(src)) {
    throw new Error('Expected a trailing `export { ... }` line in ' + srcPath);
  }
  const body = src.replace(exportLine, '').trimEnd();
  const umd = wrapUmd(body, globalName, banner);
  writeFileSync(join(dist, outName), umd);
  console.log('Built ' + outName + ' (' + Buffer.byteLength(umd) + ' bytes, unminified)');
}

const engineBanner = `/*!
 * JexMotion.js v${VERSION} — wind-driven particle-weather engine
 * Sakura petals, maple leaves, snow, fireflies — or anything you can draw as SVG.
 * Zero dependencies · MIT License
 * https://github.com/kavineksith/personal-projects/tree/main/Jexnevexa/Motion
 */`;

const editorBanner = `/*!
 * JexMotion Editor v${VERSION} — dev-only design panel for JexMotion.js scenes
 * Configure live, measure the effect, export the config. Dev-only by design.
 * Zero dependencies · MIT License
 * https://github.com/kavineksith/personal-projects/tree/main/Jexnevexa/Motion
 */`;

buildOne('jexnevexa-motion.mjs', 'jexnevexa-motion.js', 'JexMotion', engineBanner);
buildOne('jexnevexa-motion-editor.mjs', 'jexnevexa-motion-editor.js', 'JexMotionEditor', editorBanner);

console.log('Build complete ->', dist);
