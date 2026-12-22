import { lstat, readdir, readFile, realpath, stat } from "node:fs/promises";
import { writeSink } from "./lib/sink-write.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cwd = process.cwd();
// Allow the output file inside either the package root or the invoking cwd
// (npm scripts run at the root; direct CLI use from a consumer project).
const allowedRoots = [root, cwd];
// Canonical (symlink-resolved) boundaries: every path that is actually READ
// is re-checked against these after realpath() — a lexical check alone is
// land in _jit-keep.scss). In-root symlinks (cycles included) still pass,
// because their canonical target is inside a canonical root.
const realAllowedRoots = [...new Set(
  (await Promise.all([root, cwd].map((base) => realpath(base).catch(() => null)))).filter(Boolean)
)];
const insideRealRoots = (real) =>
  realAllowedRoots.some((base) => real === base || real.startsWith(base + path.sep));
// The sink write itself is delegated to lib/sink-write.mjs: it anchors the
// write to an OPEN, verified directory descriptor and addresses every
// component through /proc/self/fd/<fd>/<name> (O_NOFOLLOW per component),
// then re-verifies post-write — WITH THE STILL-OPEN WRITE HANDLE and every
// anchored component fd, before they close, plus a path-based pass as
// belt-and-braces — that the file landed inside the roots, and fails LOUDLY
// 1.0.6 lstat component walk here was check-then-act — flipping an
// INTERMEDIATE directory to a symlink during the scan used to redirect
// the write outside the root with exit 0 + "Wrote …"; the 1.0.7
// path-based-only post-write verify was then beaten by a decoy swap —
// see lib/sink-write.mjs).

const config = (await import(path.join(root, "nyxvirali.config.mjs"))).default;
const supported = new Set(config.extensions ?? [".html", ".htm", ".js", ".mjs", ".ts", ".jsx", ".tsx", ".vue", ".svelte", ".php", ".md", ".mdx"]);
const ignored = new Set(config.ignore ?? ["node_modules", ".git", "dist", "coverage"]);

// Config content entries must stay inside the project root: an absolute path
// or a `../` traversal would let a config read (and tokenize) files outside
// the package — the same trust class as any build config, but guarded anyway.
// This is the LEXICAL check; the symlink-resolved re-check happens in
// collect() after stat() (see realAllowedRoots above).
function resolveInsideRoots(entry) {
  const target = path.resolve(root, String(entry));
  const boundary = allowedRoots.find((base) => target === base || target.startsWith(base + path.sep));
  if (!boundary) {
    throw new Error(`Nyxvirali JIT scan content path escapes the project root: ${entry} (resolved ${target}). Keep content entries inside the project.`);
  }
  return target;
}

// `insideRoots: false` is only used for the operator-typed CLI content
// directory (`node scripts/jit-scan.mjs <dir> [out]`), never for config data.
async function collect(entry, output, visited, insideRoots) {
  const target = insideRoots ? resolveInsideRoots(entry) : path.resolve(entry);
  let info;
  try { info = await stat(target); } catch { return output; }
  if (insideRoots) {
    // lexical check above does not follow symlinks, so an in-repo link to an
    // outside directory used to be scanned silently.
    let real;
    try { real = await realpath(target); } catch { return output; }
    if (!insideRealRoots(real)) {
      throw new Error(`Nyxvirali JIT scan content path escapes the project root via a symlink: ${entry} (resolved ${target}, real ${real}). Keep content entries inside the project.`);
    }
  }
  // Symlink-cycle guard: canonicalize every directory once and skip repeats,
  // so a `loop/self -> loop` symlink cannot recurse forever.
  if (info.isDirectory()) {
    const real = await realpath(target);
    if (visited.has(real)) return output;
    visited.add(real);
  }
  if (info.isFile()) {
    if (supported.has(path.extname(target))) output.push(target);
    return output;
  }
  if (!info.isDirectory()) return output;
  for (const item of await readdir(target, { withFileTypes: true })) {
    if (item.isDirectory() && ignored.has(item.name)) continue;
    await collect(path.join(target, item.name), output, visited, insideRoots);
  }
  return output;
}

const files = [];
const visited = new Set();
if (process.argv[2]) {
  // CLI form: node scripts/jit-scan.mjs <contentDir> [outFile] — scan an
  // explicit content directory (test/tooling entry point).
  const target = path.resolve(process.argv[2]);
  let info;
  try { info = await stat(target); } catch {
    // Missing content directory: error out WITHOUT touching the output file.
    throw new Error(`Nyxvirali JIT scan content directory not found: ${process.argv[2]}. Pass an existing directory, or edit content in nyxvirali.config.mjs.`);
  }
  if (!info.isDirectory()) {
    throw new Error(`Nyxvirali JIT scan content path is not a directory: ${process.argv[2]}.`);
  }
  await collect(target, files, visited, false);
} else {
  for (const entry of config.content ?? []) await collect(entry, files, visited, true);
}
const uniqueFiles = [...new Set(files)];
if (!uniqueFiles.length) {
  // Raised before anything is written, so a bad config can never clobber the
  // previously generated map with an empty one.
  throw new Error("Nyxvirali JIT scan found no content files. Add existing source files/directories to content in nyxvirali.config.mjs.");
}

// Capture complete, literal Nyxvirali utility tokens. Arbitrary-value expressions and
// runtime-composed class names must be supplied in jitSafelist explicitly.
const utilityPattern = /(?:^|[^A-Za-z0-9_])((?:xvrl-[A-Za-z0-9_-]+)|(?:(?:hover|focus|active|rtl|ltr|motion-reduce|print):xvrl-[A-Za-z0-9_-]+))(?![A-Za-z0-9_-])/g;
const classes = new Set((config.jitSafelist ?? []).filter((value) => typeof value === "string"));
for (const file of uniqueFiles) {
  const source = await readFile(file, "utf8");
  for (const match of source.matchAll(utilityPattern)) classes.add(match[1]);
}
const sorted = [...classes].sort((a, b) => a.localeCompare(b));
// Tokens are emitted through JSON.stringify so any captured string is
// Sass-quoted with escapes — defense-in-depth on top of the allow-list regex
// (the consumer map is inert: scanned names only filter the fixed
// $xvrl-utilities map, they never become selectors).
const scss = [
  "// Generated by `npm run jit:scan`. Do not edit by hand.",
  "$xvrl-jit-keep: (",
  ...sorted.map((name) => `  ${JSON.stringify(name)},`),
  ") !default;",
  "",
].join("\n");
const outFile = process.argv[3] ? path.resolve(process.argv[3]) : path.join(root, "scss", "_jit-keep.scss");
const outBoundary = allowedRoots.find((base) => outFile === base || outFile.startsWith(base + path.sep));
if (!outBoundary) {
  throw new Error(`Nyxvirali JIT scan output file must stay inside the project root: ${process.argv[3]} (resolved ${outFile}).`);
}
// STATIC layers; the RACE is closed by the fd-anchored write in
// lib/sink-write.mjs (see above):
//   1. realpath containment: an existing sink (or ancestor) resolving
//      through a symlink chain outside the roots is rejected — this is the
//      existing-target rejection, and it also refuses a pre-planted
//      symlinked directory resolving outside;
//   2. strict component guard: NO symlink may appear anywhere in the sink
//      path below the allowed root — whether it resolves inside, outside
//      or nowhere at all. This rejects every STATIC link shape before any
//      write is attempted (dangling links included).
// The dynamic (TOCTOU) defense cannot be expressed by these path checks —
// any lstat-then-open sequence is raceable on non-final components, which
// to a verified directory fd + O_NOFOLLOW per component and re-verifies
// after writing (fail-loud, never silent success). Hardlink twins of the
// sink remain the adjudicated POSIX-inherent residual (same inode — a
// path-based guard cannot see them).
{
  let real = outFile;
  try { real = await realpath(outFile); } catch {
    // Not there yet (first run): verify the deepest existing ancestor instead.
    let dir = path.dirname(outFile);
    while (true) {
      try { real = await realpath(dir); break; } catch { if (dir === path.dirname(dir)) break; dir = path.dirname(dir); }
    }
  }
  if (!insideRealRoots(real)) {
    throw new Error(`Nyxvirali JIT scan output file escapes the project root via a symlink: ${process.argv[3]} (resolved ${outFile}, real ${real}).`);
  }
  let component = outFile;
  const components = [];
  while (component !== outBoundary && component !== path.dirname(component)) {
    components.unshift(component);
    component = path.dirname(component);
  }
  for (const part of components) {
    let info;
    try { info = await lstat(part); } catch { continue; } // not created yet (first run)
    if (info.isSymbolicLink()) {
      throw new Error(`Nyxvirali JIT scan output path must not be a symlink (component: ${part}); a link can redirect the write outside the project root: ${process.argv[3]} (resolved ${outFile}).`);
    }
  }
}
// Missing output directories are created (anchored, through the verified
// descriptor) inside writeSink; the write itself is fd-anchored and verified.
await writeSink(outFile, scss, {
  boundary: outBoundary,
  isInsideRoots: insideRealRoots,
  description: "Nyxvirali JIT scan output path",
});
console.log(`Scanned ${uniqueFiles.length} file(s); retained ${sorted.length} Nyxvirali utility token(s).`);
console.log(`Wrote ${path.relative(outBoundary, outFile)}. Run \`npm run build:jit\` to compile the on-demand utility bundle.`);
