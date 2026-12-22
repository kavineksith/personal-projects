//
// mirrors": 17 CommonJS tsc outputs (engine/index.js, engine/{advanced,
// evaluator,parser,precision,tokenizer}/*.js, src/ts/core/validation.js)
// shipped next to the .ts sources again. Under "type": "module" Node treats
// those .js files as ESM, so vitest's resolver loaded them instead of the
// .ts sources and 11 of 16 suites failed with
// "ReferenceError: exports is not defined in ES module scope".
//
// This script fails (exit 1) if any compiled mirror of a .ts source is
// present again, so `npm test` / `npm run qa` can never silently pass with
// a tree that would break for everyone else. It is wired into "npm test".
//
// each demonstrated inert or fail-loud but hardening is cheap):
//   - extension matching is case-insensitive (`number-theory.JS` was
//     skipped before) and covers .mjs/.cjs emitted mirrors too;
//   - symlinks are treated as file entries (`Dirent.isFile()` is false for
//     symlinks, so a symlinked engine/index.js was skipped before — Node
//     ESM resolution follows it, so it must be flagged like a real file);
//   - tests/ is scanned as well (a tests/app/fake.test.js was invisible to
//     the gate before). tests/ is TypeScript-only — vitest's include is
//     tests/**/*.test.ts — so any *.test.js/*.spec.js there is a compiled
//     mirror or a dead file that can never load and only hides breakage.
//
// one was demonstrated inert or fail-loud on the shipped tree, and every one
// closes with a one-rule addition):
//   - .mts/.cts siblings count as mirror parents too: tsc and esbuild emit
//     foo.mjs from foo.mts (foo.cjs from foo.cts), but the sibling check
//     only ever looked for a .ts sibling, so a units2.mjs emitted next to a
//     units2.mts (no units2.ts) slipped through;
//   - ANY .js/.mjs/.cjs in tests/ is flagged, not just *.test/*.spec names —
//     tests/ is TypeScript-only by convention and vite resolves .mjs/.js
//     ahead of .ts, so even an innocently named helper is dead code at best;
//   - a DIRECTORY named like a mirror (foo.js/ next to foo.ts) is flagged —
//     Node ESM can never import a directory, so the name only mimics one;
//   - a dotfile whose whole name is the extension (".js", ".mjs", ".cjs") is
//     flagged — path.extname(".js") is "", so the old sibling check probed
//     for a ".js.ts" sibling that can never exist.
//
// inert on this JSX-free tree, closed in one line):
//   - .tsx/.jsx siblings count as mirror parents too: tsc (with --jsx) and
//     esbuild also emit foo.js from foo.tsx/foo.jsx, and vite's default
//     resolution order puts .js ahead of .jsx/.tsx — so a stale units4.js
//     next to a units4.tsx (no units4.ts) shadowed the source exactly like
//     the .mts case the v2.3.4 fix closed.
//
// caught by running this repo's own CI matrix on its pinned runtimes):
//   - the traversal used fs.readdirSync(base, {recursive:true}). That call
//     only follows directory symlinks from Node 22 on — on Node 20 (this
//     repo's .nvmrc AND its own CI matrix leg) a symlinked directory's
//     contents were invisible to the gate, so a compiled mirror hiding
//     behind one escaped it and the shipped regression test failed CI.
//     The walk is now explicit and runtime-agnostic: real directories and
//     symlinked directories are descended on every supported Node, with a
//     realpath-based seen-set so self-referential/cyclic links terminate.
//   - engines widened to `^20.0.0 || ^22.0.0 || ^24.0.0 || >=26.0.0`: it
//     previously excluded the very runtime (.nvmrc 20 / CI matrix
//     "20"/"22" / build pin "20") the repo itself develops and tests on —
//     the same contradiction, from the other side, that let the gate ship
//     green on Node 24 while failing its own CI. engines now covers every
//     runtime the repo declares, deterministically for the whole major
//     lines its moving CI pins resolve to (the old ^22.12.0 floor was
//     vitest's own devDependency requirement, not the app's), and
//     tests/tools/runtime-declarations.test.ts locks it in.
//
// Usage: node tools/check-mirrors.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Directories that hold TypeScript sources compiled by tsc/esbuild.
// (vendor/, assets/ and tools/ contain legitimate hand-written .js files
// with no .ts sibling — they are not scanned.)
const SOURCE_DIRS = ["engine", "src", "tests"];

// Compiled-mirror extensions, in any casing (.js/.JS/.Js, .mjs, .cjs).
const MIRROR_EXT = /\.(?:[cm]?js)$/i;
// In tests/, a compiled/dead test mirror: vitest only loads *.test.ts.
const TEST_MIRROR = /\.(?:test|spec)\.[cm]?js$/i;
// Sibling spellings tsc/esbuild compile to .js/.mjs/.cjs: foo.ts, foo.mts
// (emits .mjs), foo.cts (emits .cjs) — and foo.tsx/foo.jsx (emit .js under
// tsc --jsx / esbuild; vite resolves .js ahead of them).
const MIRROR_SIBLINGS = [".ts", ".mts", ".cts", ".tsx", ".jsx"];

// v2.3.6: explicit, runtime-agnostic traversal. Yields {entry, full, isDir}
// for every entry — directories included, so mirror-named directories keep
// being flagged — and descends into real directories AND symlinked ones
// (which fs.readdirSync({recursive:true}) only follows from Node 22 on),
// guarded against symlink cycles by a per-walk set of already-visited
// realpaths. isDir follows symlinks via statSync exactly like the previous
// mirror-named-directory rule did.
function* walk(dir, seen) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return; // unreadable/unusable mid-walk: surface nothing, like before
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    let isDir = entry.isDirectory();
    if (entry.isSymbolicLink()) {
      try {
        isDir = fs.statSync(full).isDirectory();
      } catch {
        // broken link — handled by the file rules below
      }
    }
    yield { entry, full, isDir };
    if (isDir) {
      let real;
      try {
        real = fs.realpathSync(full);
      } catch {
        continue; // vanished mid-walk
      }
      if (seen.has(real)) continue; // self-referential / cyclic symlink
      seen.add(real);
      yield* walk(full, seen);
    }
  }
}

const offenders = [];
for (const dir of SOURCE_DIRS) {
  const base = path.join(root, dir);
  if (!fs.existsSync(base)) continue;
  const seen = new Set([fs.realpathSync(base)]);
  for (const { entry, full, isDir } of walk(base, seen)) {
    // file entries (a .js symlink is never legitimate in a source dir).
    if (!MIRROR_EXT.test(entry.name)) continue;
    const jsPath = full;
    const rel = path.relative(root, jsPath);
    // follows the link) — whose NAME mimics a compiled mirror. Node ESM
    // cannot import a directory, so such a name only mimics the mirror
    // that broke npm test.
    if (isDir) {
      offenders.push(
        `${rel}/ (directory with a compiled-mirror name — Node ESM cannot import a directory, so it can only mimic one. Rename it.)`,
      );
      continue;
    }
    if (!entry.isFile() && !entry.isSymbolicLink()) continue;
    const ext = path.extname(entry.name);
    // ".mjs", ".cjs") — path.extname() is "" for those, so the sibling
    // check below would probe for a ".js.ts" that can never exist.
    if (ext === "") {
      offenders.push(
        `${rel} (dotfile whose whole name is a mirror extension — no .ts/.tsx/.jsx/.mts/.cts sibling can exist for it. Remove it.)`,
      );
      continue;
    }
    // .cjs from .cts and .js from .tsx/.jsx, so every sibling spelling
    // counts as the mirror parent.
    const stem = jsPath.slice(0, jsPath.length - ext.length);
    const sibling = MIRROR_SIBLINGS.map((s) => stem + s).find((p) =>
      fs.existsSync(p),
    );
    if (sibling) {
      offenders.push(`${rel} (compiled mirror of ${path.relative(root, sibling)})`);
      continue;
    }
    // there, not just *.test/*.spec names (see header).
    if (dir === "tests") {
      offenders.push(
        TEST_MIRROR.test(entry.name)
          ? `${rel} (test file vitest can never load — include is tests/**/*.test.ts)`
          : `${rel} (stray JavaScript in the TypeScript-only tests/ tree — the vitest include is tests/**/*.test.ts and vite resolves .js/.mjs ahead of .ts; port it to .ts or remove it)`,
      );
    }
  }
}

if (offenders.length > 0) {
  console.error(
    "[check-mirrors] FAIL — compiled .js mirrors of TypeScript sources found " +
      "(they shadow the .ts files under vitest/Node ESM resolution and break `npm test`):",
  );
  for (const f of offenders.sort()) console.error("  " + f);
  console.error("Remove them (they are build artifacts; `tsc --noEmit` never needs to emit).");
  process.exit(1);
}

console.log(
  "[check-mirrors] OK — no compiled .js/.mjs/.cjs mirrors of TypeScript sources in engine/, src/ or tests/ " +
    "(any casing, symlinks included; .mts/.cts/.tsx/.jsx siblings, *.js-named directories, mirror-named dotfiles " +
    "and stray JavaScript in tests/ are all covered)",
);
