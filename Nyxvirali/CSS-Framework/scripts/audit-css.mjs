// dist/*.css artifact (not just the pretty-printed main file):
// - duplicate selectors within the same layer/scope
// - empty rules
// - properties with suspicious values
// - missing expected utility classes (full-build artifacts only)
// The scope extension matters: the minified / purged / jit artifacts are the
// ones consumers actually load, and a pipeline fault that corrupts only
import { readFile, readdir } from "node:fs/promises";
import postcss from "postcss";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(root, "dist");

// All shipped CSS artifacts are structurally audited. The completeness checks
// (expected utility classes, ratio/grid value bindings) apply only to the
// full-build artifacts: the jit bundle is filtered to scanned tokens, the
// purged bundle to used classes, and the RTL bundle intentionally contains
// only the logical-property overrides.
const FULL_ARTIFACTS = new Set(["nyxvirali.css", "nyxvirali.min.css"]);
// 1.0.5 existence check covered only nyxvirali.css, so deleting any of the
// other six left a green exit-0 gate over an incomplete dist — exactly the
// partial-build false-green the gate exists to catch.
const EXPECTED_ARTIFACTS = [
  "nyxvirali.css",
  "nyxvirali.min.css",
  "nyxvirali.rtl.css",
  "nyxvirali.rtl.min.css",
  "nyxvirali.jit.css",
  "nyxvirali.jit.min.css",
  "nyxvirali.purged.css",
];
const artifacts = (await readdir(distDir)).filter((f) => f.endsWith(".css")).sort();
const missing = EXPECTED_ARTIFACTS.filter((f) => !artifacts.includes(f));
if (missing.length) {
  console.error(`audit-css: FAIL (missing dist artifact(s): ${missing.join(", ")} — run the full \`npm run build\` + \`build:rtl\` + \`build:jit\` + \`build:purged\` chain first)`);
  process.exit(1);
}

// stage can leave the artifact PRESENT but EMPTY — the per-artifact scan
// below yields 0 selectors / 0 issues over an empty file and the gate used
// to stay green at exit 0, the exact partial-build false-green class the
// missing-file check exists to catch. Every shipped artifact must carry
// non-blank content; the loop below additionally requires real STYLE
// so a comment-only or whitespace-only stand-in fails too.
const contents = new Map();
const empty = [];
for (const file of EXPECTED_ARTIFACTS) {
  const css = await readFile(path.join(distDir, file), "utf8");
  contents.set(file, css);
  if (css.trim().length === 0) empty.push(file);
}
if (empty.length) {
  console.error(`audit-css: FAIL (empty dist artifact(s): ${empty.join(", ")} — a build stage produced no output; re-run the full \`npm run build\` + \`build:rtl\` + \`build:jit\` + \`build:purged\` chain)`);
  process.exit(1);
}

// Collapse whitespace runs that contain a newline (pretty-printed multi-line
// values, e.g. the wrapped `--xvrl-shadow-*` token definitions) to a single
// space, so only genuine same-line runs of 3+ spaces are flagged. This is a
// linear-time equivalent of the original `v.replace(/\s*\n\s*/g, " ")`:
// backtrack past the class quantifier — the scan stays O(n) for any input.
// Equivalence with the original semantics ("replace every whitespace run
// that contains a newline with one space, keep other runs verbatim") is
// fuzz-verified in tests/smoke.test.mjs.
function flattenNewlineRuns(v) {
  if (!v.includes("\n")) return v; // fast path: nothing to collapse
  return v
    .split(/(\s+)/)
    .map((part) => (part.length > 0 && /\s/.test(part[0]) && part.includes("\n") ? " " : part))
    .join("");
}

const report = [];
let totalIssues = 0;

for (const file of artifacts) {
  const css = contents.get(file);
  const parsed = postcss.parse(css);
  const full = FULL_ARTIFACTS.has(file);
  const issues = [];

  // that parses but carries no styles at all is a gutted build — the gate
  // asserts payload, not just presence. The 1.0.7 form of this check
  // accepted ANY at-rule, so an `@charset "utf-8";`-only file (zero
  // styles) passed green. Real style content is required now: at least one
  // Rule or Declaration ANYWHERE in the AST, or an @import at-rule (which
  // pulls real styles in). The walks recurse through wrapper at-rules
  // (@layer, @media, …), so a genuinely styled artifact passes while
  // @charset-only, empty-@container, comment-only and whitespace-only
  // stand-ins all fail.
  let hasRules = false;
  let hasDecls = false;
  let hasImport = false;
  parsed.walkRules(() => { hasRules = true; });
  parsed.walkDecls(() => { hasDecls = true; });
  parsed.walkAtRules("import", () => { hasImport = true; });
  if (!hasRules && !hasDecls && !hasImport) {
    issues.push("EMPTY artifact: no CSS rules or declarations found");
  }

  // 1. Duplicate selectors within the same layer/scope. Sass splits one rule
  // into several blocks when declarations follow a nested @media rule; those
  // splits have DISJOINT property sets and are harmless. Only flag selectors
  // that re-declare the same property (a real duplicate emission).
  const selectorProps = new Map(); // key -> array of Set(property)
  parsed.walkRules((rule) => {
    if (rule.parent.type !== "root" && rule.parent.name !== "layer") return;
    const layer = rule.parent.type === "atrule" ? `layer:${rule.parent.params}` : "root";
    const key = `${layer}|${rule.selector}`;
    const props = new Set(rule.nodes.filter((n) => n.type === "decl").map((n) => n.prop));
    if (!selectorProps.has(key)) selectorProps.set(key, []);
    selectorProps.get(key).push(props);
  });
  for (const [key, propSets] of selectorProps) {
    if (propSets.length < 2) continue;
    const all = [...propSets[0]];
    const repeated = all.filter((p) => propSets.every((s) => s.has(p)));
    if (repeated.length) issues.push(`DUPLICATE property re-emission (${repeated.join(", ")}): ${key}`);
  }

  // 2. Empty rules.
  parsed.walkRules((rule) => {
    if (rule.nodes.length === 0) issues.push(`EMPTY rule: ${rule.selector}`);
  });

  // 3. Suspicious property values.
  parsed.walkDecls((decl) => {
    const v = decl.value;
    if (/undefined|NaN|\bnull\b/.test(v)) issues.push(`BAD value: ${decl.prop}: ${v} in ${decl.parent.selector}`);
    if (v.includes("pxpx") || v.includes("remrem")) issues.push(`BAD unit: ${decl.prop}: ${v}`);
    const flat = flattenNewlineRuns(v);
    if (/\s{3,}/.test(flat)) issues.push(`ODD spacing: ${decl.prop}: ${flat} in ${decl.parent.selector}`);
  });

  if (full) {
    // 4. Expected utility completeness (every spacing step x side x property
    // x breakpoint). Matching is whitespace-tolerant so the same gate covers
    // the pretty and the minified build.
    const stripped = css.replace(/\s+/g, "");
    const has = (cls) => stripped.includes(`${cls}{`) || stripped.includes(`${cls},`);
    const mustHave = [];
    for (const step of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      for (const p of ["m", "p"]) {
        mustHave.push(`.${p}-${step}`);
        for (const side of ["x", "y", "t", "b", "s", "e"]) mustHave.push(`.${p}${side}-${step}`);
      }
      // `-0` utilities are intentionally omitted: a negative zero margin is
      // identical to `xvrl-m-0`, so step 0 skips the negative pass by design.
      if (step !== 0) {
        mustHave.push(`.m-n${step}`);
        for (const side of ["x", "y", "t", "b", "s", "e"]) mustHave.push(`.m${side}-n${step}`);
      }
    }
    for (const bp of ["sm", "md", "lg", "xl", "2xl"]) {
      mustHave.push(`.${bp}-mt-4`, `.${bp}-ps-2`, `.${bp}-mx-auto`, `.${bp}-p-3`, `.${bp}-mb-n4`);
    }
    mustHave.push(".m-auto", ".mx-auto", ".my-auto", ".ms-auto", ".me-auto", ".mt-auto", ".mb-auto");
    for (const m of mustHave) {
      const cls = `.xvrl-${m.slice(1)}`; // ".mt-4" -> ".xvrl-mt-4"
      if (!has(cls)) issues.push(`MISSING utility: ${cls}`);
    }

    // 5. Verify quoted ratio/grid values emitted verbatim (whitespace-tolerant:
    // cssnano writes `16/9`, the pretty build `16 / 9`).
    if (!/\.xvrl-ratio-16x9\s*\{[^{}]*aspect-ratio:\s*16\s*\/\s*9/.test(css)) issues.push("MISSING/BAD: .xvrl-ratio-16x9");
    if (!/\.xvrl-col-span-full\s*\{[^{}]*grid-column:\s*1\s*\/\s*-1/.test(css)) issues.push("MISSING/BAD: .xvrl-col-span-full");
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      if (!has(`.xvrl-grid-cols-${n}`)) issues.push(`MISSING: .xvrl-grid-cols-${n}`);
      if (!has(`.xvrl-col-span-${n}`)) issues.push(`MISSING: .xvrl-col-span-${n}`);
    }
  }

  // 6. Keyframes referenced by animations must exist (per artifact: a
  // reference may not be resolved by a different file than the one using it).
  const kfDefined = new Set();
  parsed.walkAtRules("keyframes", (r) => kfDefined.add(r.params));
  const kfUsed = new Set();
  parsed.walkDecls(/^animation(-name)?$/, (d) => {
    const name = d.prop === "animation-name" ? d.value : d.value.split(/\s+/)[0];
    if (name && !name.startsWith("none")) kfUsed.add(name);
  });
  for (const name of kfUsed) if (!kfDefined.has(name)) issues.push(`MISSING @keyframes: ${name}`);

  // 7. Custom property references must be defined (per artifact).
  const varsDefined = new Set();
  parsed.walkDecls(/^--/, (d) => varsDefined.add(d.prop));
  const varRefs = new Set();
  parsed.walkDecls((d) => {
    // Only flag var() references WITHOUT an inline fallback — tokens like
    // `var(--xvrl-progress, 0%)` are intentional public customization points.
    for (const m of d.value.matchAll(/var\((--[\w-]+)\s*(?:,|$|\))/g)) {
      if (!m[0].includes(",")) varRefs.add(m[1]);
    }
  });
  for (const v of varRefs) {
    if (!varsDefined.has(v)) issues.push(`UNDEFINED custom property referenced: ${v}`);
  }

  console.log(`${file}: ${selectorProps.size} selectors, ${varsDefined.size} custom properties defined, ${issues.length} issue(s)${full ? "" : " (structural)"}`);
  for (const issue of issues) console.log(`  - ${issue}`);
  report.push({ file, issues });
  totalIssues += issues.length;
}

console.log(`artifacts scanned: ${artifacts.length}, total issues: ${totalIssues}`);

// it. (The suite previously printed its findings and always exited 0 — a dead
// gate; and before 1.0.5 it only looked at dist/nyxvirali.css.)
if (totalIssues) {
  console.log("audit-css: FAIL (see issues above)");
  process.exit(1);
}
console.log("audit-css: OK");
