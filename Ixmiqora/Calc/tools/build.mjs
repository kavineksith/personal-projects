// tools/build.mjs — esbuild bundler for the TypeScript app.
//
// - bundles src/ts/app.ts (+ engine + core + UI) into ONE classic script
//   (IIFE) loaded by index.html via <script defer>;
// - globals stay external: jquery, anime, initSqlJs (script-tag vendored);
// - "decimal.js" resolves to the OFFLINE VENDOR copy (the same file used by
//   the vitest suite), so the shipped arithmetic code is the tested code.

import { build, context } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const config = {
  entryPoints: [path.join(root, "src/ts/app.ts")],
  bundle: true,
  outfile: path.join(root, "assets/js/app.js"),
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  minify: true,
  sourcemap: false,
  legalComments: "inline",
  alias: {
    // the engine's single external dependency — vendored, never from npm
    "decimal.js": path.join(root, "vendor/decimal-js/decimal.mjs"),
  },
  // NOTE: jQuery ($), anime and initSqlJs are used as script-tag globals
  // (types via @types/jquery and globals.d.ts) — nothing to mark external.
  banner: {
    js: "/* Ixmiqora v2.3.5 — compiled from TypeScript. $ / jQuery, anime and initSqlJs are the vendored script-tag globals. */",
  },
};

if (process.argv.includes("--watch")) {
  const ctx = await context(config);
  await ctx.watch();
  console.log("[esbuild] watching src/ts…");
} else {
  const result = await build(config);
  console.log(
    `[esbuild] built assets/js/app.js — ${result.errors.length} errors, ${result.warnings.length} warnings`,
  );
  process.exit(result.errors.length > 0 ? 1 : 0);
}
