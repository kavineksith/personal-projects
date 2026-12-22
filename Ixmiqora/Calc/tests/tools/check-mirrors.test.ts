// tests/tools/check-mirrors.test.ts
// Injected-fault regression battery for the compiled-mirror gate
// into a throwaway copy of the real tree and asserts the gate FAILS with
// exit 1 — plus clean-copy and false-positive controls asserting exit 0.
//     sources (no .ts sibling), stray non-test-named .js/.mjs/.cjs files in
//     the TypeScript-only tests/ tree, directories (and symlinks to
//     directories) named like compiled mirrors, and dotfiles whose whole
//     name is the mirror extension (".js", ".mjs", ".cjs").
//     (tsc --jsx and esbuild emit foo.js from foo.tsx/foo.jsx, and vite
//     resolves .js ahead of them) — units4.js next to units4.tsx (no .ts)
//     must be caught; a lone JSX source must stay clean.
//     of .ts sources, test-pattern files in tests/ (deep nesting included)
//     as throwaway scripts until now.
// The symlink cases skip (with a notice) on filesystems that forbid
// creating symlinks; they run everywhere else, including Linux CI.

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// The gate plus the three directories it scans — copying exactly these
// into a temp dir reproduces the gate's view of the real tree faithfully.
const COPY_DIRS = ["engine", "src", "tests", "tools"];

let work = ""; // throwaway copy root
// Can we create symlinks here? (Forbidden in some sandboxes/Windows setups —
// the symlink battery cases then skip with a notice, everywhere else they
// run.) Probed once at import time, because it.skipIf() evaluates its
// condition during collection, before beforeAll runs.
const canSymlink = (() => {
  try {
    const probeDir = fs.mkdtempSync(path.join(os.tmpdir(), "cm-symlink-probe-"));
    fs.symlinkSync(probeDir, path.join(probeDir, "self"));
    fs.rmSync(probeDir, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
})();

/** Run the shipped gate inside the throwaway copy. */
function runGate(): { status: number | null; output: string } {
  const r = spawnSync(process.execPath, [path.join(work, "tools", "check-mirrors.mjs")], {
    encoding: "utf8",
    timeout: 30_000, // the gate is fast; a hang must fail, not stall the suite
  });
  return { status: r.status, output: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

/** Write a file into the copy; returns an undo function. */
function injectFile(rel: string, content = "var injected = 1;\n"): () => void {
  const p = path.join(work, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
  return () => {
    fs.rmSync(p, { force: true });
  };
}

/** Create a directory inside the copy (optionally with a sibling file). */
function injectDir(rel: string, siblingRel?: string): () => void {
  const p = path.join(work, rel);
  fs.mkdirSync(p, { recursive: true });
  const undoSibling = siblingRel ? injectFile(siblingRel) : () => undefined;
  return () => {
    fs.rmSync(p, { recursive: true, force: true });
    undoSibling();
  };
}

/** Create a symlink inside the copy; undo removes only the link. */
function injectSymlink(rel: string, target: string): () => void {
  const p = path.join(work, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.symlinkSync(target, p);
  return () => {
    fs.rmSync(p, { force: true });
  };
}

/** Assert the gate rejects the tree (exit 1) and explains why. */
function expectRejected(offenderRel: string, msgPart?: string): void {
  const { status, output } = runGate();
  expect(status, `gate output:\n${output}`).toBe(1);
  expect(output).toContain("FAIL — compiled");
  expect(output).toContain(offenderRel);
  if (msgPart) expect(output).toContain(msgPart);
}

/** Assert the gate accepts the tree (exit 0) with no offender lines. */
function expectClean(): void {
  const { status, output } = runGate();
  expect(status, `gate output:\n${output}`).toBe(0);
  expect(output).toContain("[check-mirrors] OK");
  expect(output).not.toContain("FAIL");
}

beforeAll(() => {
  work = fs.mkdtempSync(path.join(os.tmpdir(), "check-mirrors-battery-"));
  for (const dir of COPY_DIRS) {
    fs.cpSync(path.join(REPO_ROOT, dir), path.join(work, dir), { recursive: true });
  }
});

afterAll(() => {
  if (work) fs.rmSync(work, { recursive: true, force: true });
});

describe("R4-CALC-001 — .mts/.cts siblings count as mirror parents", () => {
  it("flags a .mjs emitted next to a .mts source (no .ts sibling)", () => {
    const undoMts = injectFile("engine/parser/units2.mts", "export const m = 1;\n");
    const undoMjs = injectFile("engine/parser/units2.mjs", "export const m = 1;\n");
    try {
      expectRejected("engine/parser/units2.mjs", "compiled mirror of engine/parser/units2.mts");
    } finally {
      undoMjs();
      undoMts();
    }
  });

  it("flags a .cjs emitted next to a .cts source", () => {
    const undoCts = injectFile("engine/parser/units3.cts", "export const c = 1;\n");
    const undoCjs = injectFile("engine/parser/units3.cjs", "var c = 1;\n");
    try {
      expectRejected("engine/parser/units3.cjs", "compiled mirror of engine/parser/units3.cts");
    } finally {
      undoCjs();
      undoCts();
    }
  });
});

describe("R4B-CALC-001 — .tsx/.jsx siblings count as mirror parents", () => {
  it("flags a .js emitted next to a .tsx source (no .ts sibling) — re-audit repro", () => {
    const undoTsx = injectFile("engine/parser/units4.tsx", "export const x = 1;\n");
    const undoJs = injectFile("engine/parser/units4.js", "var x = 1;\n");
    try {
      expectRejected("engine/parser/units4.js", "compiled mirror of engine/parser/units4.tsx");
    } finally {
      undoJs();
      undoTsx();
    }
  });

  it("flags a .js emitted next to a .jsx source (no .ts sibling)", () => {
    const undoJsx = injectFile("engine/parser/units5.jsx", "export const x = 1;\n");
    const undoJs = injectFile("engine/parser/units5.js", "var x = 1;\n");
    try {
      expectRejected("engine/parser/units5.js", "compiled mirror of engine/parser/units5.jsx");
    } finally {
      undoJs();
      undoJsx();
    }
  });

  it("accepts lone .tsx/.jsx sources that emitted no mirror (no false positive)", () => {
    const undoTsx = injectFile("engine/parser/units6.tsx", "export const x = 1;\n");
    const undoJsx = injectFile("engine/parser/units7.jsx", "export const x = 1;\n");
    try {
      expectClean();
    } finally {
      undoJsx();
      undoTsx();
    }
  });
});

describe("R4-CALC-001 — stray JavaScript in the TypeScript-only tests/ tree", () => {
  it("flags a non-test-named .js helper in tests/ (no .ts sibling)", () => {
    const undo = injectFile("tests/helpers/plain.js");
    try {
      expectRejected("tests/helpers/plain.js", "stray JavaScript in the TypeScript-only tests/");
    } finally {
      undo();
    }
  });

  it("flags a non-test-named .mjs helper in tests/", () => {
    const undo = injectFile("tests/helpers/util.mjs", "export const u = 1;\n");
    try {
      expectRejected("tests/helpers/util.mjs", "stray JavaScript in the TypeScript-only tests/");
    } finally {
      undo();
    }
  });

  it("flags a non-test-named .cjs helper in tests/", () => {
    const undo = injectFile("tests/helpers/legacy.cjs");
    try {
      expectRejected("tests/helpers/legacy.cjs", "stray JavaScript in the TypeScript-only tests/");
    } finally {
      undo();
    }
  });
});

describe("R4-CALC-001 — directories named like compiled mirrors", () => {
  it("flags a foo.js/ directory next to a foo.ts file", () => {
    const undo = injectDir("engine/foo.js", "engine/foo.ts");
    try {
      expectRejected("engine/foo.js/", "directory with a compiled-mirror name");
    } finally {
      undo();
    }
  });

  it("flags a foo.js/ directory even without any sibling", () => {
    const undo = injectDir("engine/legacy.js");
    try {
      expectRejected("engine/legacy.js/", "directory with a compiled-mirror name");
    } finally {
      undo();
    }
  });

  it.skipIf(!canSymlink)("flags a symlink to a directory named linkdir.js", () => {
    const undo = injectSymlink("engine/linkdir.js", path.join(work, "engine", "advanced"));
    try {
      expectRejected("engine/linkdir.js/", "directory with a compiled-mirror name");
    } finally {
      undo();
    }
  });
});

describe("R4-CALC-001 — dotfiles whose whole name is the extension", () => {
  it("flags a bare engine/.js dotfile", () => {
    const undo = injectFile("engine/.js");
    try {
      expectRejected("engine/.js", "dotfile whose whole name is a mirror extension");
    } finally {
      undo();
    }
  });

  it("flags a bare engine/.mjs dotfile", () => {
    const undo = injectFile("engine/.mjs");
    try {
      expectRejected("engine/.mjs", "dotfile whose whole name is a mirror extension");
    } finally {
      undo();
    }
  });

  it("flags a bare engine/.cjs dotfile", () => {
    const undo = injectFile("engine/.cjs");
    try {
      expectRejected("engine/.cjs", "dotfile whose whole name is a mirror extension");
    } finally {
      undo();
    }
  });
});

describe("R3-CALC-002 — hardening regressions (shipped lock-in)", () => {
  it("flags a plain compiled .js mirror of a .ts source (v2.3.1 regression class)", () => {
    const undo = injectFile("engine/index.js", "exports.x = 1;\n");
    try {
      expectRejected("engine/index.js", "compiled mirror of engine/index.ts");
    } finally {
      undo();
    }
  });

  it("flags casing variants of a mirror extension (.Js/.jS/.MJS/.CJS)", () => {
    const undo1 = injectFile("engine/advanced/number-theory.Js");
    const undo2 = injectFile("engine/index.jS");
    const undo3 = injectFile("engine/parser/parser.MJS", "export const p = 1;\n");
    const undo4 = injectFile("src/ts/core/validation.CJS");
    try {
      const { status, output } = runGate();
      expect(status, `gate output:\n${output}`).toBe(1);
      expect(output).toContain("engine/advanced/number-theory.Js");
      expect(output).toContain("engine/index.jS");
      expect(output).toContain("engine/parser/parser.MJS");
      expect(output).toContain("src/ts/core/validation.CJS");
    } finally {
      undo4();
      undo3();
      undo2();
      undo1();
    }
  });

  it("flags a *.test.js in tests/ with its dedicated never-loadable message", () => {
    const undo = injectFile("tests/app/fake.test.js", 'import { test } from "vitest";\n');
    try {
      expectRejected("tests/app/fake.test.js", "test file vitest can never load");
    } finally {
      undo();
    }
  });

  it("flags a *.spec.cjs in tests/", () => {
    const undo = injectFile("tests/foo.spec.cjs");
    try {
      expectRejected("tests/foo.spec.cjs", "test file vitest can never load");
    } finally {
      undo();
    }
  });

  it("flags a test mirror deep in tests/ subdirectories", () => {
    const undo = injectFile("tests/deep/a/b/c/nested.test.js");
    try {
      expectRejected("tests/deep/a/b/c/nested.test.js", "test file vitest can never load");
    } finally {
      undo();
    }
  });

  it("flags a test-pattern mirror whose sibling is a .mts (not .ts) file", () => {
    const undoMts = injectFile("tests/engine/legacy-suite.test.mts", "export const t = 1;\n");
    const undoMjs = injectFile("tests/engine/legacy-suite.test.mjs", "export const t = 1;\n");
    try {
      expectRejected(
        "tests/engine/legacy-suite.test.mjs",
        "compiled mirror of tests/engine/legacy-suite.test.mts",
      );
    } finally {
      undoMjs();
      undoMts();
    }
  });

  it.skipIf(!canSymlink)("flags a symlinked mirror whose target lies outside the scan", () => {
    const undoPayload = injectFile("package.json", '{ "private": true }\n');
    const undoLink = injectSymlink("engine/index.js", path.join(work, "package.json"));
    try {
      expectRejected("engine/index.js", "compiled mirror of engine/index.ts");
    } finally {
      undoLink();
      undoPayload();
    }
  });

  it.skipIf(!canSymlink)("flags a broken symlink that has a .ts sibling", () => {
    const undoTs = injectFile("engine/evaluator.ts", "export const e = 1;\n");
    const undoLink = injectSymlink("engine/evaluator.js", path.join(work, "no-such-payload.js"));
    try {
      expectRejected("engine/evaluator.js", "compiled mirror of engine/evaluator.ts");
    } finally {
      undoLink();
      undoTs();
    }
  });

  it.skipIf(!canSymlink)("traverses a symlinked directory and flags the mirror inside it", () => {
    const outside = path.join(work, "outside");
    fs.mkdirSync(outside, { recursive: true });
    fs.writeFileSync(path.join(outside, "x.js"), "var x = 1;\n");
    fs.writeFileSync(path.join(outside, "x.ts"), "export const x = 1;\n");
    const undo = injectSymlink("engine/outside-link", outside);
    try {
      expectRejected("engine/outside-link/x.js", "compiled mirror of engine/outside-link/x.ts");
    } finally {
      undo();
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  it.skipIf(!canSymlink)("a self-referential directory symlink neither hangs nor crashes", () => {
    const undo = injectSymlink("engine/loop", path.join(work, "engine"));
    try {
      const { status, output } = runGate();
      expect(status, `gate output:\n${output}`).toBe(0);
    } finally {
      undo();
    }
  });
});

describe("no false positives on legitimate files", () => {
  it("accepts a hand-written .mjs in src/ that has no .ts sibling", () => {
    const undo = injectFile("src/ts/scratch-helper.mjs", 'export const note = "legit";\n');
    try {
      expectClean();
    } finally {
      undo();
    }
  });

  it("accepts non-code assets next to the sources", () => {
    const undo = injectFile("src/ts/data.json", '{ "k": 1 }\n');
    try {
      expectClean();
    } finally {
      undo();
    }
  });
});

describe("clean control", () => {
  it("the untouched throwaway copy of the real tree passes", () => {
    expectClean();
  });
});
