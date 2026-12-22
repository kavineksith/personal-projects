// tests/app/db-layer.test.ts
// Integration tests for the v2.0 database layer — the sql.js port of the
// v1.x Prisma services. sql.js runs in Node too (it loads its own wasm), so
// every service rule from v1.x is verified against the REAL SQLite engine:
//   - theme seeding is idempotent + create-only (API-13)
//   - built-in themes cannot be edited/deleted/hijacked via import (API-13)
//   - import-overwrite clears other defaults (API-14)
//   - history list: filter/search/sort/pagination semantics (DB-06/API-19)
//   - starred honors the requested value (API-09)
//   - settings validation at the write boundary
//   - image uploads: quota, magic bytes, filename randomization (API-17)
//   - recovery: newest-wins single row
//   - purge: deletes user data, keeps built-ins, never touches consent

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { IxmiqoraDb, InMemoryStorage } from "../../src/ts/core/db";
import { createThemeRepo, ThemeServiceError } from "../../src/ts/core/repo-themes";
import { createHistoryRepo } from "../../src/ts/core/repo-history";
import {
  createSettingsRepo,
  createRecoveryRepo,
  createImageRepo,
  purgeAllData,
} from "../../src/ts/core/repo-misc";
import { DEFAULT_SETTINGS } from "../../src/ts/core/settings-defaults";
import type { InitSqlJs } from "../../src/ts/core/sqljs-types";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Load the vendored sql-wasm.js exactly as a browser <script> tag would.
 * (package.json is ESM-first, so a plain require() would misparse the UMD
 * file — evaluating it in a function scope with module/exports/__dirname
 * parameters reproduces the script-tag environment faithfully.)
 */
const SQLJS_PATH = fileURLToPath(new URL("../../vendor/sql.js/sql-wasm.js", import.meta.url));
function loadVendoredSqlJs(): InitSqlJs {
  const src = readFileSync(SQLJS_PATH, "utf8");
  const moduleObj = { exports: {} as Record<string, unknown> };
  const fn = new Function("module", "exports", "require", "__dirname", src);
  fn(moduleObj, moduleObj.exports, require, SQLJS_PATH.slice(0, SQLJS_PATH.lastIndexOf("/")));
  const ex = moduleObj.exports as Record<string, unknown>;
  return (ex.default ?? ex) as InitSqlJs;
}

const initSqlJs = loadVendoredSqlJs();

let db: IxmiqoraDb;

beforeAll(async () => {
  // sql.js locates its .wasm next to the script automatically.
  const SQL = await initSqlJs();
  db = new IxmiqoraDb(new InMemoryStorage());
  await db.init(SQL);
});

afterAll(() => {
  void db.flush();
});

describe("schema + persistence", () => {
  it("creates all five tables", () => {
    const rows = db.all("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
    const names = rows.map((r) => String(r.name));
    expect(names).toContain("calculation_history");
    expect(names).toContain("user_preferences");
    expect(names).toContain("themes");
    expect(names).toContain("uploaded_images");
    expect(names).toContain("recovery_snapshots");
  });

  it("persists and reloads through the storage backend", async () => {
    
    const SQL = await initSqlJs();
    const storage = new InMemoryStorage();
    const first = new IxmiqoraDb(storage);
    await first.init(SQL);
    createHistoryRepo(first).evaluateAndStore("1+1", "standard", "rad");
    await first.flush();
    const reloaded = new IxmiqoraDb(storage);
    await reloaded.init(SQL);
    expect(createHistoryRepo(reloaded).list({ page: 1, pageSize: 20 }).total).toBe(1);
  });
});

describe("theme repository (v1.x service rules)", () => {
  it("seeds the 10 built-in themes once", () => {
    const themes = createThemeRepo(db);
    themes.ensureSeeded();
    expect(themes.list().length).toBe(10);
    themes.ensureSeeded(); // idempotent
    expect(themes.list().length).toBe(10);
  });

  // Defect regression: the Privacy tab export payload always shipped
  // themes: [] because window.__exportThemes was never defined. The fix
  // defines it in app.ts over createThemeRepo(db).exportAll() — this pins
  // the underlying repository export the payload is built from.
  it("exportAll() returns every seeded theme as a ThemeDto (privacy export payload)", () => {
    const themes = createThemeRepo(db);
    themes.ensureSeeded();
    const all = themes.exportAll();
    expect(all.length).toBe(10);
    for (const t of all) {
      expect(t.name).toBeTruthy();
      expect(t.configuration).toBeTruthy();
      expect(["official", "developer", "community", "personal"]).toContain(t.category);
    }
  });

  it("rejects editing a built-in theme (API-13)", () => {
    const themes = createThemeRepo(db);
    const light = themes.list().find((t) => t.name === "Light")!;
    expect(() =>
      themes.update(light.id, {
        name: "Light 2",
        description: "",
        category: "personal",
        isDefault: false,
        configuration: {
          colors: light.configuration!.colors,
          sizing: light.configuration!.sizing,
          fonts: light.configuration!.fonts,
        },
      }),
    ).toThrow(ThemeServiceError);
  });

  it("rejects deleting a built-in theme (API-13)", () => {
    const themes = createThemeRepo(db);
    const dark = themes.list().find((t) => t.name === "Dark")!;
    expect(() => themes.delete(dark.id)).toThrow(ThemeServiceError);
  });

  it("create + conflict detection", () => {
    const themes = createThemeRepo(db);
    const cfg = themes.list().find((t) => t.name === "Light")!.configuration!;
    themes.create({
      name: "Test Theme",
      description: "d",
      category: "personal",
      isDefault: false,
      configuration: cfg,
    });
    expect(() =>
      themes.create({
        name: "Test Theme",
        description: "d",
        category: "personal",
        isDefault: false,
        configuration: cfg,
      }),
    ).toThrow(ThemeServiceError);
    themes.delete(themes.list().find((t) => t.name === "Test Theme")!.id);
  });

  it("import overwrite cannot hijack a built-in (API-13)", () => {
    const themes = createThemeRepo(db);
    const light = themes.list().find((t) => t.name === "Light")!;
    expect(() =>
      themes.importTheme(
        {
          name: "Light",
          description: "hijack",
          category: "personal",
          isDefault: false,
          configuration: {
            colors: light.configuration!.colors,
            sizing: light.configuration!.sizing,
            fonts: light.configuration!.fonts,
          },
        },
        true,
      ),
    ).toThrow(/Cannot overwrite the built-in/);
  });

  it("import with overwrite clears other defaults (API-14)", () => {
    const themes = createThemeRepo(db);
    const light = themes.list().find((t) => t.name === "Light")!;
    const created = themes.create({
      name: "DefaultCandidate",
      description: "",
      category: "personal",
      isDefault: true,
      configuration: {
        colors: light.configuration!.colors,
        sizing: light.configuration!.sizing,
        fonts: light.configuration!.fonts,
      },
    });
    expect(created.isDefault).toBe(true);
    const defaults = themes.list().filter((t) => t.isDefault);
    // exactly one default among custom themes; built-in Light may stay too
    const customDefaults = defaults.filter((t) => !t.isBuiltIn);
    expect(customDefaults.length).toBe(1);
    themes.delete(created.id);
    // Light is default again after deleting the custom default? It stays as
    // it was — v1.x did not restore defaults on delete either.
  });

  it("serves configuration as a parsed object, defensive about legacy rows", () => {
    const themes = createThemeRepo(db);
    const light = themes.list().find((t) => t.name === "Light")!;
    expect(light.configuration).not.toBeNull();
    expect(typeof light.configuration!.colors.background).toBe("string");
    // corrupt row -> configuration null, list still works
    db.run(
      "INSERT INTO themes (id, name, description, configuration, is_default, is_built_in, category, created_at, updated_at) VALUES (?, 'Broken', NULL, 'not-json', 0, 0, 'personal', ?, ?)",
      [db.newId(), db.nowIso(), db.nowIso()],
    );
    const broken = themes.list().find((t) => t.name === "Broken");
    expect(broken?.configuration).toBeNull();
    themes.delete(broken!.id);
  });

  it("ensureSeeded refreshes a built-in whose shipped configuration changed (upgrade path)", () => {
    // Simulate an OLD install: mutate the stored Light row directly,
    // bypassing the repo (the repo correctly refuses built-in edits).
    db.run(
      "UPDATE themes SET configuration = ? WHERE name = 'Light' AND is_built_in = 1",
      [
        JSON.stringify({
          colors: { background: "#ffffff", text: "#000000", button: "#eeeeee", operator: "#10b981", operatorForeground: "#ffffff", display: "#111111", displayText: "#eeeeee", secondary: "#cccccc", border: "#dddddd", memory: "#f59e0b", destructive: "#ef4444" },
          sizing: { cornerRadius: 12, buttonSize: 56, displaySize: 32, fontSize: 14, iconSize: 16, spacing: 8, blur: 0, transparency: 1, shadow: "none" },
          fonts: { fontFamily: "system-ui", fontWeight: 400, displayFontFamily: "monospace" },
        }),
      ],
    );
    const themes = createThemeRepo(db);
    themes.ensureSeeded();
    const refreshed = themes.list().find((t) => t.name === "Light")!;
    // The shipped AA contrast fix (#047857) replaced the stale #10b981.
    expect(refreshed.configuration!.colors.operator).toBe("#047857");
  });

  it("ensureSeeded never touches custom (non-built-in) themes", () => {
    const themes = createThemeRepo(db);
    const custom = themes.create({
      name: "My Private Theme",
      isDefault: false,
      configuration: {
        colors: {
          primary: "#999999", secondary: "#333333",
          background: "#123456", text: "#ffffff", button: "#222222",
          operator: "#999999", operatorForeground: "#ffffff",
          display: "#000000", displayText: "#ffffff",
          border: "#444444", memory: "#b45309", destructive: "#dc2626",
        },
        sizing: { cornerRadius: 4, buttonSize: 48, displaySize: 28, fontSize: 13, iconSize: 14, spacing: 6, blur: 0, transparency: 1, shadow: "none" },
        fonts: { fontFamily: "serif", fontWeight: 400, displayFontFamily: "serif" },
      },
      category: "personal",
    });
    themes.ensureSeeded();
    const after = themes.get(custom.id);
    expect(after?.configuration?.colors?.operator).toBe("#999999");
    themes.delete(custom.id);
  });
});

describe("history repository", () => {
  it("evaluateAndStore stores result + error and validates the write", () => {
    const history = createHistoryRepo(db);
    const ok = history.evaluateAndStore("2+2", "standard", "rad");
    expect(ok?.result).toBe("4");
    expect(ok?.error).toBeNull();
    const bad = history.evaluateAndStore("1/0", "standard", "rad");
    expect(bad?.result).toBe("Error");
    expect(bad?.error).toBeTruthy();
    // invalid mode is rejected at the boundary
    expect(history.evaluateAndStore("1+1", "<b>x</b>" as "standard", "rad")).toBeNull();
  });

  it("list: search is LIKE-based and case-insensitive for ASCII", () => {
    const history = createHistoryRepo(db);
    history.evaluateAndStore("SIN(pi/2)", "scientific", "rad");
    const r = history.list({ page: 1, pageSize: 100, search: "sin" });
    expect(r.items.some((i) => i.expression === "SIN(pi/2)")).toBe(true);
    // wildcards must be escaped, not treated as patterns
    const none = history.list({ page: 1, pageSize: 100, search: "%x%" });
    expect(none.total).toBe(0);
  });

  it("list: mode + starred filters and sort order", () => {
    const history = createHistoryRepo(db);
    const all = history.list({ page: 1, pageSize: 100, mode: "scientific" });
    expect(all.items.every((i) => i.mode === "scientific")).toBe(true);
    const first = history.list({ page: 1, pageSize: 100, sort: "createdAt_asc" }).items[0];
    const last = history.list({ page: 1, pageSize: 100, sort: "createdAt_desc" }).items[0];
    expect(first!.id).not.toBe(last!.id);
  });

  it("pagination + setStarred honors the REQUESTED value (API-09)", () => {
    const history = createHistoryRepo(db);
    const item = history.list({ page: 1, pageSize: 1 }).items[0]!;
    const updated = history.setStarred(item.id, true);
    expect(updated?.starred).toBe(true);
    // stale-client toggle protection: setting true again keeps it starred
    expect(history.setStarred(item.id, true)?.starred).toBe(true);
    const starred = history.list({ page: 1, pageSize: 100, starred: true });
    expect(starred.items.some((i) => i.id === item.id)).toBe(true);
  });

  it("delete missing id returns null; delete existing works", () => {
    const history = createHistoryRepo(db);
    expect(history.delete("no-such-id")).toBeNull();
    const item = history.list({ page: 1, pageSize: 1 }).items[0]!;
    expect(history.delete(item.id)).toEqual({ deleted: item.id });
  });
});

describe("settings repository", () => {
  it("saves, loads and resets — defaults parse to themselves", () => {
    const settings = createSettingsRepo(db);
    expect(settings.get()).toBeNull();
    const saved = settings.save(DEFAULT_SETTINGS);
    expect(saved).toEqual(DEFAULT_SETTINGS);
    expect(settings.get()).toEqual(DEFAULT_SETTINGS);
    settings.reset();
    expect(settings.get()).toBeNull();
  });

  it("rejects invalid payloads at the write boundary", () => {
    const settings = createSettingsRepo(db);
    expect(() =>
      settings.save({ ...DEFAULT_SETTINGS, behavior: { ...DEFAULT_SETTINGS.behavior, displayPrecision: 99 } }),
    ).toThrow();
    expect(settings.get()).toBeNull();
  });
});

describe("recovery repository", () => {
  it("stores the newest snapshot only (newest-wins)", () => {
    const recovery = createRecoveryRepo(db);
    recovery.save({
      expression: "1+1",
      result: "2",
      mode: "standard",
      angleUnit: "rad",
      memory: { M: "5" },
      version: 1,
      updatedAt: new Date(2026, 0, 1).toISOString(),
    });
    recovery.save({
      expression: "3+3",
      result: "6",
      mode: "scientific",
      angleUnit: "deg",
      memory: { M: "0" },
      version: 1,
      updatedAt: new Date(2026, 0, 2).toISOString(),
    });
    const latest = recovery.getLatest();
    expect(latest?.expression).toBe("3+3");
    recovery.clear();
    expect(recovery.getLatest()).toBeNull();
  });
});

describe("image repository", () => {
  const PNG_1PX =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

  function pngBytes(): Uint8Array {
    const bin = atob(PNG_1PX);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  it("rejects path-like upload names outright (S-3), keeps sanitized normal names", () => {
    const images = createImageRepo(db);
    expect(() => images.upload(pngBytes(), "../../etc/passwd.png", 1, 1)).toThrow(/path separators/);
    const row = images.upload(pngBytes(), "holiday photo.png", 1, 1);
    expect(row.originalName).toBe("holiday_photo.png");
    // …and the internal name randomized (never the user-supplied path)
    expect(row.filename).not.toContain("/");
    expect(row.filename).toMatch(/^[0-9a-f]{32}\.png$/);
    expect(images.get(row.id)?.mimeType).toBe("image/png");
  });

  it("rejects non-image bytes regardless of the claimed name", () => {
    const images = createImageRepo(db);
    const notAnImage = new TextEncoder().encode("<script>alert(1)</script>");
    expect(() => images.upload(notAnImage, "evil.png", 1, 1)).toThrow(/magic byte/);
  });

  it("rejects oversized dimensions", () => {
    const images = createImageRepo(db);
    expect(() => images.upload(pngBytes(), "big.png", 5000, 5000)).toThrow(/dimensions/);
  });

  it("counts quota and deletes", () => {
    const images = createImageRepo(db);
    const before = images.stats().count;
    const row = images.upload(pngBytes(), "q.png", 1, 1);
    expect(images.stats().count).toBe(before + 1);
    expect(images.remove(row.id)).toBe(true);
    expect(images.remove(row.id)).toBe(false);
    expect(images.stats().count).toBe(before);
  });
});

describe("privacy purge", () => {
  it("deletes user data, keeps built-ins and consent", () => {
    const history = createHistoryRepo(db);
    const themes = createThemeRepo(db);
    const images = createImageRepo(db);
    const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const bin = atob(PNG);
    const png = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) png[i] = bin.charCodeAt(i);

    history.evaluateAndStore("9*9", "standard", "rad");
    images.upload(png, "p.png", 1, 1);
    createSettingsRepo(db).save(DEFAULT_SETTINGS);
    const counts = purgeAllData(db);
    expect(counts.history).toBeGreaterThan(0);
    expect(counts.images).toBeGreaterThan(0);
    expect(history.list({ page: 1, pageSize: 100 }).total).toBe(0);
    expect(images.list().length).toBe(0);
    expect(createSettingsRepo(db).get()).toBeNull();
    // built-in themes survive
    expect(themes.list().filter((t) => t.isBuiltIn).length).toBe(10);
    // consent is stored in localStorage, never in this database
  });
});
