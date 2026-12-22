#!/usr/bin/env node
//
// `npm run lint` passes explicit globs to stylelint, so a .scss file that
// appears OUTSIDE those globs is never linted — silently. This script makes
// that impossible to miss: it derives the covered locations from the lint
// globs in package.json (single source of truth — change the globs and the
// inventory follows) and fails loudly if any .scss file in the repo is not
// matched by at least one of them.
//
// like stylelint's globber decides what to lint:
//   * Every NON-DIRECTORY entry named *.scss — regular file, symlink, or
//     anything else — must be matched by a lint glob at its own walked
//     path.
//   * A .scss-named symlink OUTSIDE every glob FAILS even when its target
//     is covered: the target is linted at its own path, but the link's path
//     is never handed to stylelint, so the link itself would be silently
//     unlinted. Fix it by moving the link under a covered location,
//     extending the globs, or deleting the link.
//   * A .scss-named symlink AT a covered path must stat-resolve (i.e.
//     following the link) to a regular file: stylelint 16 / fast-glob
//     follows such links and lints their content, but silently SKIPS links
//     it cannot stat as a file (broken, cyclic, or pointing at a directory),
//     so those fail loudly here instead.
//
// symlinked directory, so the 1.0.7 claim "their contents are inventoried
// at their real location" is true ONLY when that real location is itself
// walked. The walk now resolves every directory symlink's realpath and
// decides reachability of the contents:
//   * realpath INSIDE the repo and OUTSIDE every skipped directory
//     (node_modules/, .git/) → the walk reaches the contents at their real
//     location, so the link stays silent — current behavior, now truthful.
//   * realpath OUTSIDE the repo or INSIDE a skipped directory → nothing
//     under the link's path matches a lint glob and the walk never reaches
//     the target's path either, so .scss files there are invisible to BOTH
//     gates (in 1.0.7 a docs/pkglink -> ../node_modules/evilpkg hid
//     hidden.scss while `npm run lint` stayed exit 0) → the link FAILS
//     loudly, naming itself, its realpath, and why.
//   * Unresolvable links (broken, cyclic) are not entered by anyone and can
//     hide nothing: non-.scss-named ones stay silent, .scss-named ones are
//
// Exit 0: every .scss entry is covered. Exit 1: uncovered entries listed.
import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// Fully resolved repo root. Symlink containment below compares realpaths on
// both sides — comparing a resolved link target against the unresolved
// `root` would misjudge every target as outside the repo whenever an
// ancestor of the checkout is itself a symlink (e.g. macOS /tmp).
const realRoot = realpathSync(root);

function fatal(message) {
  console.error(`scss-inventory: ${message}`);
  process.exit(1);
}

// --- 1. Which locations does the lint gate cover? --------------------------
// Parse the stylelint glob arguments out of the `lint` script (the part
// before `&&`), e.g. stylelint 'scss/**/*.scss' '*.scss' && node …
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const lint = pkg.scripts && pkg.scripts.lint;
if (typeof lint !== 'string' || !lint.startsWith('stylelint ')) {
  fatal(`cannot parse scripts.lint in package.json — expected a stylelint invocation`);
}
const stylelintPart = lint.split('&&')[0];
const globs = [...stylelintPart.matchAll(/'([^']+)'/g)].map((m) => m[1]);
if (globs.length === 0) {
  fatal(`no stylelint globs found in scripts.lint: ${JSON.stringify(lint)}`);
}

// Glob matching with fast-glob (stylelint's globber) semantics for the
// subset of syntax the lint globs use: '**' matches zero or more whole path
// segments, '*' matches within one segment and never a leading dot.
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function segmentMatches(patternSegment, name) {
  if (!patternSegment.includes('*')) return patternSegment === name;
  if (name.startsWith('.')) return false; // '*' never matches a hidden name
  const re = new RegExp(`^${patternSegment.split('*').map(escapeRe).join('.*')}$`);
  return re.test(name);
}

function globMatches(pattern, segments) {
  if (pattern.length === 0) return segments.length === 0;
  if (pattern[0] === '**') {
    // '**' matches zero or more whole segments — but, like fast-glob's
    // dot:false default, it never traverses INTO a dot-directory.
    for (let skip = 0; skip <= segments.length; skip++) {
      if (skip > 0 && segments[skip - 1].startsWith('.')) return false;
      if (globMatches(pattern.slice(1), segments.slice(skip))) return true;
    }
    return false;
  }
  if (segments.length === 0) return false;
  if (!segmentMatches(pattern[0], segments[0])) return false;
  return globMatches(pattern.slice(1), segments.slice(1));
}

const globSegments = globs.map((g) => g.split('/'));

// --- 2. Every .scss file in the repo must be covered ------------------------
const SKIP_DIRS = new Set(['node_modules', '.git']); // third-party / vcs metadata

// are "inventoried at their real location" only when that real location is
// itself walked (inside the repo, outside every SKIP_DIR); otherwise the
// link is the only route to them and it is recorded as an escape. The
// realpath is resolved once here, so chains of directory symlinks (and any
// loop that statSync somehow tolerated) cannot smuggle a target past this.
function recordDirLink(linkPath, entryRel, escapes) {
  let real;
  try {
    real = realpathSync(linkPath);
  } catch (err) {
    // Unresolvable despite stat-ing as a directory: its contents can be
    // inventoried nowhere, so never let it pass silently.
    escapes.push({
      rel: entryRel.join('/'),
      real: '<unresolvable>',
      why: `realpath cannot be resolved (${err.code ?? err.message}), so its contents can never be inventoried`,
    });
    return;
  }
  const rel = relative(realRoot, real);
  const insideRepo = rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel));
  const skipSeg = rel === '' ? null : rel.split(sep).find((s) => SKIP_DIRS.has(s));
  if (insideRepo && !skipSeg) return; // contents ARE reached at their real location
  escapes.push({
    rel: entryRel.join('/'),
    real,
    why: skipSeg
      ? `realpath is inside ${skipSeg}/, which this inventory never walks, so the link is the ONLY route to its contents`
      : 'realpath is outside this repository, which this inventory never walks, so the link is the ONLY route to its contents',
  });
}

function walk(dir, relSegments, found, dirEscapes) {
  const entries = readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const entryRel = [...relSegments, entry.name];
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name), entryRel, found, dirEscapes);
      continue;
    }
    // including symlinks, which readdir(withFileTypes) reports as
    // isSymbolicLink() (not isFile()), so an isFile()-only check never saw
    // them and a .scss-named link in an uncovered dir escaped the gate.
    // (.scss-named links keep these by-path rules even when they point at a
    // handles them first and hands off nothing.)
    if (entry.name.endsWith('.scss')) {
      found.push({ rel: entryRel.join('/'), segments: entryRel, nonFile: !entry.isFile() });
      continue;
    }
    // never traversed (readdir(withFileTypes) reports it as isSymbolicLink(),
    // not isDirectory(), so the branch above never sees it), and the 1.0.7
    // header claimed its contents are "inventoried at their real location"
    // — false whenever that real location is outside the walked tree. A
    // docs/pkglink -> ../node_modules/evilpkg{hidden.scss} therefore hid a
    // stylesheet from BOTH gates with `npm run lint` exit 0. Decide per
    // realpath: walked real location → silent; unreachable (outside the
    // repo, or inside a SKIP_DIR) → recorded as an escape and failed loudly.
    if (entry.isSymbolicLink()) {
      let target = null;
      try {
        target = statSync(join(dir, entry.name)); // follows the link chain
      } catch {
        target = null; // broken or cyclic: nothing real can hide behind it
      }
      if (target && target.isDirectory()) {
        recordDirLink(join(dir, entry.name), entryRel, dirEscapes);
      }
    }
  }
}

const found = [];
const dirEscapes = []; // R5-DFW-002: directory symlinks whose contents no gate reaches
try {
  walk(root, [], found, dirEscapes);
} catch (err) {
  fatal(`cannot read the repo tree: ${err.message}`);
}

const uncovered = [];
for (const f of found) {
  if (!globSegments.some((p) => globMatches(p, f.segments))) {
    uncovered.push({ rel: f.rel, why: f.nonFile ? 'symlink — its path matches no lint glob; a covered target does not cover the link itself' : null });
    continue;
  }
  if (!f.nonFile) continue;
  // Covered path, but a non-regular entry: stylelint's globber follows
  // links it can stat as files and lints them, and silently skips the rest
  // (broken, cyclic, directory targets) — those must fail loudly here.
  let lintable = false;
  try {
    lintable = statSync(join(root, f.rel)).isFile();
  } catch {
    lintable = false;
  }
  if (!lintable) {
    uncovered.push({ rel: f.rel, why: 'symlink — broken, cyclic, or not a regular file, so stylelint would silently skip it' });
  }
}

if (uncovered.length > 0) {
  console.error(`scss-inventory: ${uncovered.length} .scss file(s) are NOT covered by the lint globs in package.json (scripts.lint):`);
  for (const f of uncovered) console.error(`  - ${f.rel}${f.why ? ` (${f.why})` : ''}`);
  console.error('Extend the lint globs or move the files — a stylesheet, regular or symlinked, must never be invisible to `npm run lint`.');
}

// BOTH gates at once — fail it with its own wording, not the glob wording.
if (dirEscapes.length > 0) {
  console.error(`scss-inventory: ${dirEscapes.length} symlinked director${dirEscapes.length === 1 ? 'y' : 'ies'} can hide .scss files from BOTH gates:`);
  for (const d of dirEscapes) console.error(`  - ${d.rel} -> ${d.real} (${d.why})`);
  console.error('Remove these directory symlinks or point them inside the walked tree (inside the repo, outside node_modules/ and .git/) — a .scss file reachable only through one is neither linted nor inventoried.');
}

if (uncovered.length > 0 || dirEscapes.length > 0) process.exit(1);

console.log(`scss-inventory: ${found.length} .scss file(s), all covered by the lint globs (${globs.join(', ')})`);
