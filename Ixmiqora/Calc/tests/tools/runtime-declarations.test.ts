// tests/tools/runtime-declarations.test.ts
// covered by package.json "engines". The pinned-runtime CI pass found the
// mirror gate green on Node 24 while the repo's own CI leg (.nvmrc "20",
// matrix "20"/"22", build pin "20") failed — because engines excluded the
// runtimes the repo itself develops and tests on. Every other package in
// the portfolio declares engines ⊇ CI matrix ∪ .nvmrc; this test makes
// sure calc can never ship that contradiction again by FAILING whenever:
//   - the .nvmrc version, any ci.yml matrix leg, or the build-job pin
//     falls outside the engines range, or
//   - engines (or the pin files) use a range shape the checker cannot
//     parse — fail-conservative, exactly like the mirror gate.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Parse "X" | "X.Y" | "X.Y.Z" (with optional leading "v") into a 3-tuple. */
function parseVersion(raw: string): [number, number, number] {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(raw.trim());
  if (!m) throw new Error(`unparseable node version: ${JSON.stringify(raw)}`);
  return [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)];
}

function cmp(a: [number, number, number], b: [number, number, number]): number {
  return (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]);
}

/**
 * Satisfier for the engines range shapes this repo is allowed to declare:
 * "||"-separated comparators of the form ^X.Y.Z (covers >= X.Y.Z < X+1.0.0)
 * or >=X.Y.Z. Anything else throws — so a future exotic range cannot
 * silently pass this gate.
 */
function satisfies(version: [number, number, number], range: string): boolean {
  return range.split("||").some((disjunct) => {
    const token = disjunct.trim();
    const caret = /^\^(\d+)\.(\d+)\.(\d+)$/.exec(token);
    if (caret) {
      const lo: [number, number, number] = [Number(caret[1]), Number(caret[2]), Number(caret[3])];
      const hi: [number, number, number] = [lo[0] + 1, 0, 0];
      return cmp(version, lo) >= 0 && cmp(version, hi) < 0;
    }
    const gte = /^>=\s*(\d+)\.(\d+)\.(\d+)$/.exec(token);
    if (gte) {
      const lo: [number, number, number] = [Number(gte[1]), Number(gte[2]), Number(gte[3])];
      return cmp(version, lo) >= 0;
    }
    throw new Error(`engines token this checker cannot verify: ${JSON.stringify(token)}`);
  });
}

describe("R5-CALC-001 — declared runtimes must satisfy engines", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8"));
  const engines: string = pkg.engines?.node;
  const nvmrc: string = fs.readFileSync(path.join(REPO_ROOT, ".nvmrc"), "utf8").trim();
  const ciYml: string = fs.readFileSync(path.join(REPO_ROOT, ".github", "workflows", "ci.yml"), "utf8");

  // Every node runtime the repo declares for itself:
  // .nvmrc, every ci.yml matrix leg, every setup-node pin (e.g. the build job).
  const declared: string[] = [nvmrc];
  for (const m of ciYml.matchAll(/node(?:-version)?:\s*\[([^\]]*)\]/g)) {
    for (const leg of m[1].split(",")) {
      const v = leg.trim().replace(/^['"]|['"]$/g, "");
      if (v) declared.push(v);
    }
  }
  for (const m of ciYml.matchAll(/node-version:\s*['"]([^'"]+)['"]/g)) {
    declared.push(m[1]);
  }

  it("found the declared runtimes (checker sanity — fails if ci.yml shape changed)", () => {
    expect(declared.length).toBeGreaterThanOrEqual(2); // .nvmrc + at least one CI pin
    for (const d of declared) parseVersion(d); // all parseable, else the suite dies loud
  });

  it.each([...new Set(declared)].map((d) => [d]))("engines covers declared runtime %s", (raw) => {
    const v = parseVersion(String(raw));
    expect(
      satisfies(v, engines),
      `engines "${engines}" does not cover declared runtime "${raw}" — the repo's own CI would run unsupportedly`,
    ).toBe(true);
  });
});
