// tests/app/notices.test.ts
// Third-party inventory kept-in-sync guarantees (port of v1.x notices.test.ts,
// re-targeted at the v2.0 vendor folder):
//   1. every runtime library in vendor/ appears in the "shipped" group;
//   2. every entry carries a name, version, SPDX license and https URL;
//   3. every shipped entry's license file actually exists in vendor/;

import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  THIRD_PARTY_GROUPS,
  NOT_USED_LIST,
  IXMIQORA_LICENSE,
} from "../../src/ts/core/notices";
import { APP_VERSION } from "../../src/ts/core/notices";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

describe("third-party notices inventory (v2.0)", () => {
  it("every entry carries name, exact version, SPDX license and https url", () => {
    for (const group of THIRD_PARTY_GROUPS) {
      for (const e of group.entries) {
        expect(e.name.length, `${group.id}/${e.name} name`).toBeGreaterThan(0);
        expect(e.version, `${group.id}/${e.name} version`).toMatch(/^[\d.x()\- a-z]+$/i);
        expect(e.license, `${group.id}/${e.name} license`).toMatch(/^[A-Za-z0-9.\- ]+$/);
        expect(e.url, `${group.id}/${e.name} url`).toMatch(/^https:\/\//);
      }
    }
    // real toolchain (esbuild "0.25.x" vs ^0.28.2, Vitest "2.x" vs ^5.1.2)
    // because a format-only check cannot see it. Pin whatever precision an
    // entry claims (major, or major.minor) to package.json's declared range.
    const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as {
      devDependencies: Record<string, string>;
    };
    const build = THIRD_PARTY_GROUPS.find((g) => g.id === "build")!;
    const toDep: Record<string, string> = {
      TypeScript: "typescript",
      esbuild: "esbuild",
      "Dart Sass (npm sass)": "sass",
      Vitest: "vitest",
      "@types/jquery": "@types/jquery",
    };
    for (const e of build.entries) {
      const dep = toDep[e.name];
      expect(dep, `${e.name} must map to a devDependency`).toBeDefined();
      const claimed = /^(\d+)(?:\.(\d+))?/.exec(e.version);
      const declared = /^[\^~]?(\d+)\.(\d+)/.exec(pkg.devDependencies[dep] ?? "");
      expect(claimed, `${e.name} version must start with a number`).not.toBeNull();
      expect(declared, `${dep} must have a numeric range in package.json`).not.toBeNull();
      expect(claimed![1], `${e.name} major must match ${pkg.devDependencies[dep]}`).toBe(declared![1]);
      if (claimed![2] !== undefined) {
        expect(
          claimed![2],
          `${e.name} minor must match ${pkg.devDependencies[dep]}`,
        ).toBe(declared![2]);
      }
    }
  });

  it("the runtime vendor libraries are all declared as shipped", () => {
    const shipped = THIRD_PARTY_GROUPS.find((g) => g.shipped)!.entries;
    const names = JSON.stringify(shipped);
    for (const lib of ["jQuery", "Bootstrap Icons", "sql.js", "animate.css", "anime.js", "decimal.js"]) {
      expect(names, `shipped inventory must list ${lib}`).toContain(lib);
    }
    // SQLite is called out explicitly (embedded in sql.js)
    expect(names).toContain("SQLite");
  });

  it("every shipped entry's license file exists in the vendor folder", () => {
    const shipped = THIRD_PARTY_GROUPS.find((g) => g.shipped)!.entries;
    for (const e of shipped) {
      if (e.licenseFile) {
        expect(
          existsSync(path.join(root, e.licenseFile)),
          `${e.licenseFile} must exist`,
        ).toBe(true);
      }
    }
  });

  it("the vendored sql.js + jquery builds exist", () => {
    for (const f of [
      "vendor/sql.js/sql-wasm.js",
      "vendor/sql.js/sql-wasm.wasm",
      "vendor/jquery/jquery.min.js",
      "vendor/bootstrap-icons/bootstrap-icons.min.css",
      "vendor/bootstrap-icons/fonts/bootstrap-icons.woff2",
      "vendor/animate-css/animate.min.css",
      "vendor/anime-js/anime.min.js",
      "vendor/decimal-js/decimal.mjs",
    ]) {
      expect(existsSync(path.join(root, f)), `${f} must be vendored`).toBe(true);
    }
  });

  it("states the stack switch honestly (jQuery/Sass/sql.js in, React/Next/Prisma out)", () => {
    const notUsed = NOT_USED_LIST.map((n) => n.name).join(", ");
    expect(notUsed).toContain("React");
    expect(notUsed).toContain("Next.js");
    expect(notUsed).toContain("Prisma");
    expect(notUsed).toContain("Zod");
    expect(notUsed).toContain("Tailwind");
  });

  it("carries the MIT license text with the upstream copyright", () => {
    expect(IXMIQORA_LICENSE.spdx).toBe("MIT");
    expect(IXMIQORA_LICENSE.fullText).toContain("Copyright (c) 2026 Kavin Eksith");
  });

  it("APP_VERSION is a 2.x semantic version (the v2.0 stack switch)", () => {
    expect(APP_VERSION).toMatch(/^2\.\d+\.\d+$/);
  });
});
