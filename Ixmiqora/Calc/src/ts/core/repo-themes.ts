// src/ts/core/repo-themes.ts
// Theme repository — the v2.0 port of v1.x theme-service.ts + theme-repo.ts,
// now running on the client's sql.js database.
//
// Single source of truth for built-in themes (CFG-05): the definitions live
// HERE and only here; every theme (built-in or custom) is applied at runtime
// as CSS custom properties from its stored configuration.
//
// Ported service rules (API-13/API-14/API-18/BUGFIX theme-crash):
//   - seeding only CREATES missing built-ins (never force-updates existing
//     rows, so user edits are not silently reverted and renames cannot
//     create duplicates);
//   - update() rejects built-in rows;
//   - importTheme with overwrite=true can no longer hijack a built-in;
//   - import-overwrite clears other isDefault rows;
//   - list/get return `configuration` as a PARSED object (DTO), never a JSON
//     string clients must hand-parse;
//   - only the {colors, sizing, fonts} subtree is persisted in the
//     configuration column (the v1.0.0 crash bug), and toThemeDto remains
//     defensive about legacy full-object rows.

import type { IxmiqoraDb } from "./db";
import { toThemeDto, type ThemeDto, type ThemeRowLike } from "./theme-dto";
import {
  themeConfigSchema,
  type ThemeConfig,
} from "./validation";

export type { ThemeDto };

/** Typed service errors so UI code can map them to messages. */
export class ThemeServiceError extends Error {
  constructor(
    readonly code: "not_found" | "built_in" | "conflict" | "invalid",
    message: string,
  ) {
    super(message);
    this.name = "ThemeServiceError";
  }
}

const BUILT_IN_THEMES: Array<{
  name: string;
  description: string;
  category: string;
  isDefault: boolean;
  configuration: ThemeConfig["configuration"];
}> = [
  // These values are THE single source of truth for the built-in themes.
  // They replicate exactly what v1.x theme-service.ts seeded (the rendered
  // look), and the client applies them as CSS variables at runtime — the same
  // mechanism used for custom themes. No other copy exists.
  {
    name: "Light",
    description: "Clean light theme",
    category: "official",
    isDefault: true,
    configuration: {
      colors: {
        primary: "#10b981",
        secondary: "#e2e8f0",
        background: "#f8fafc",
        button: "#ffffff",
        buttonHover: "#f1f5f9",
        // WCAG AA: white on #047857 = 5.48:1 (white on #10b981 was 2.54:1).
        operator: "#047857",
        operatorForeground: "#ffffff",
        memory: "#b45309",
        destructive: "#dc2626",
        display: "#0f172a",
        displayText: "#e2e8f0",
        text: "#0f172a",
        border: "#e2e8f0",
      },
      sizing: { cornerRadius: 16, buttonSize: 56, displaySize: 32, fontSize: 14, iconSize: 16, spacing: 8, blur: 0, transparency: 1, shadow: "0 4px 12px rgba(0,0,0,0.08)" },
      fonts: { fontFamily: "system-ui, sans-serif", fontWeight: 400, displayFontFamily: "ui-monospace, monospace" },
    },
  },
  {
    name: "Dark",
    description: "Dark theme for low-light use",
    category: "official",
    isDefault: false,
    configuration: {
      colors: {
        primary: "#10b981",
        secondary: "#475569",
        background: "#0f172a",
        button: "#1e293b",
        buttonHover: "#334155",
        operator: "#10b981",
        // WCAG AA: #04130d on #10b981 = 7.50:1.
        operatorForeground: "#04130d",
        memory: "#b45309",
        destructive: "#dc2626",
        display: "#020617",
        displayText: "#67e8f9",
        text: "#f1f5f9",
        border: "#334155",
      },
      sizing: { cornerRadius: 16, buttonSize: 56, displaySize: 32, fontSize: 14, iconSize: 16, spacing: 8, blur: 0, transparency: 1, shadow: "0 4px 12px rgba(0,0,0,0.4)" },
      fonts: { fontFamily: "system-ui, sans-serif", fontWeight: 400, displayFontFamily: "ui-monospace, monospace" },
    },
  },
  {
    name: "Midnight",
    description: "Deep midnight blue tones",
    category: "official",
    isDefault: false,
    configuration: {
      colors: {
        primary: "#14b8a6",
        secondary: "#334155",
        background: "#020617",
        button: "#0f172a",
        buttonHover: "#1e293b",
        operator: "#14b8a6",
        operatorForeground: "#03201d",
        memory: "#b45309",
        destructive: "#dc2626",
        display: "#020617",
        displayText: "#67e8f9",
        text: "#e2e8f0",
        border: "#1e293b",
      },
      sizing: { cornerRadius: 16, buttonSize: 56, displaySize: 32, fontSize: 14, iconSize: 16, spacing: 8, blur: 6, transparency: 0.95, shadow: "0 6px 20px rgba(2,6,23,0.5)" },
      fonts: { fontFamily: "system-ui, sans-serif", fontWeight: 400, displayFontFamily: "ui-monospace, monospace" },
    },
  },
  {
    name: "OLED Black",
    description: "True black for OLED displays",
    category: "official",
    isDefault: false,
    configuration: {
      colors: {
        primary: "#22c55e",
        secondary: "#262626",
        background: "#000000",
        button: "#0a0a0a",
        buttonHover: "#1a1a1a",
        operator: "#22c55e",
        operatorForeground: "#021c0a",
        // WCAG AA: white on #b45309 = 5.02:1 (was #eab308, 1.92:1).
        memory: "#b45309",
        destructive: "#dc2626",
        display: "#000000",
        displayText: "#22c55e",
        text: "#fafafa",
        border: "#262626",
      },
      sizing: { cornerRadius: 12, buttonSize: 56, displaySize: 32, fontSize: 14, iconSize: 16, spacing: 8, blur: 0, transparency: 1, shadow: "none" },
      fonts: { fontFamily: "system-ui, sans-serif", fontWeight: 400, displayFontFamily: "ui-monospace, monospace" },
    },
  },
  {
    name: "Classic Calculator",
    description: "Vintage calculator aesthetic",
    category: "official",
    isDefault: false,
    configuration: {
      colors: {
        primary: "#e07b00",
        secondary: "#c4b89a",
        background: "#d6c9a8",
        button: "#e6dcc0",
        buttonHover: "#e6dcc0",
        operator: "#e07b00",
        operatorForeground: "#1a1a1a",
        // WCAG AA: white on #7a6248 = 5.72:1 (was #8b7355, 4.49:1).
        memory: "#7a6248",
        destructive: "#a83232",
        display: "#1a1a1a",
        displayText: "#76e07b",
        text: "#1a1a1a",
        border: "#a8977a",
      },
      sizing: { cornerRadius: 8, buttonSize: 56, displaySize: 28, fontSize: 14, iconSize: 16, spacing: 4, blur: 0, transparency: 1, shadow: "0 2px 4px rgba(0,0,0,0.3)" },
      fonts: { fontFamily: "'Courier New', monospace", fontWeight: 700, displayFontFamily: "'Courier New', monospace" },
    },
  },
  {
    name: "Modern Glass",
    description: "Frosted glass effect",
    category: "official",
    isDefault: false,
    configuration: {
      colors: {
        primary: "#10b981",
        secondary: "#64748b",
        background: "#1e293b",
        button: "#334155",
        buttonHover: "#475569",
        // WCAG AA: white on #047857 = 5.48:1.
        operator: "#047857",
        operatorForeground: "#ffffff",
        memory: "#b45309",
        destructive: "#dc2626",
        display: "#0f172a",
        displayText: "#f1f5f9",
        text: "#f8fafc",
        border: "#475569",
      },
      sizing: { cornerRadius: 20, buttonSize: 56, displaySize: 32, fontSize: 14, iconSize: 16, spacing: 8, blur: 16, transparency: 0.7, shadow: "0 8px 32px rgba(2,6,23,0.3)" },
      fonts: { fontFamily: "system-ui, sans-serif", fontWeight: 400, displayFontFamily: "ui-monospace, monospace" },
    },
  },
  {
    name: "Liquid Glass",
    description: "Liquid glass with strong blur",
    category: "official",
    isDefault: false,
    configuration: {
      colors: {
        primary: "#a855f7",
        secondary: "#5b3bb3",
        background: "#1a103d",
        button: "#2d1b69",
        buttonHover: "#3b2480",
        operator: "#a855f7",
        operatorForeground: "#1a0a2e",
        memory: "#b45309",
        destructive: "#dc2626",
        display: "#1a0a2e",
        displayText: "#e9d5ff",
        text: "#f3e8ff",
        border: "#5b3bb3",
      },
      sizing: { cornerRadius: 24, buttonSize: 60, displaySize: 32, fontSize: 14, iconSize: 16, spacing: 8, blur: 24, transparency: 0.6, shadow: "0 12px 40px rgba(26,16,61,0.5)" },
      fonts: { fontFamily: "system-ui, sans-serif", fontWeight: 400, displayFontFamily: "ui-monospace, monospace" },
    },
  },
  {
    name: "Transparent",
    description: "Minimal transparent theme",
    category: "official",
    isDefault: false,
    configuration: {
      colors: {
        primary: "#10b981",
        secondary: "rgba(71,85,105,0.5)",
        background: "rgba(15,23,42,0.4)",
        button: "rgba(30,41,59,0.5)",
        buttonHover: "rgba(51,65,85,0.5)",
        // WCAG AA: white on #047857 = 5.48:1 (background is translucent dark).
        operator: "#047857",
        operatorForeground: "#ffffff",
        memory: "#b45309",
        destructive: "#dc2626",
        display: "rgba(2,6,23,0.7)",
        displayText: "#f8fafc",
        text: "#f8fafc",
        border: "rgba(71,85,105,0.5)",
      },
      sizing: { cornerRadius: 16, buttonSize: 56, displaySize: 32, fontSize: 14, iconSize: 16, spacing: 8, blur: 8, transparency: 0.4, shadow: "0 4px 12px rgba(0,0,0,0.2)" },
      fonts: { fontFamily: "system-ui, sans-serif", fontWeight: 400, displayFontFamily: "ui-monospace, monospace" },
    },
  },
  {
    name: "Minimal",
    description: "Stripped-down minimal design",
    category: "official",
    isDefault: false,
    configuration: {
      colors: {
        primary: "#171717",
        secondary: "#e5e5e5",
        background: "#fafafa",
        button: "#ffffff",
        buttonHover: "#f5f5f5",
        operator: "#171717",
        operatorForeground: "#ffffff",
        // WCAG AA: white on #525252 = 7.81:1 (was #a3a3a3, 2.52:1).
        memory: "#525252",
        destructive: "#dc2626",
        display: "#0a0a0a",
        displayText: "#fafafa",
        text: "#171717",
        border: "#e5e5e5",
      },
      sizing: { cornerRadius: 12, buttonSize: 56, displaySize: 32, fontSize: 14, iconSize: 16, spacing: 6, blur: 0, transparency: 1, shadow: "none" },
      fonts: { fontFamily: "system-ui, sans-serif", fontWeight: 400, displayFontFamily: "ui-monospace, monospace" },
    },
  },
  {
    name: "High Contrast",
    description: "Maximum contrast for accessibility",
    category: "official",
    isDefault: false,
    configuration: {
      colors: {
        primary: "#ffff00",
        secondary: "#ffffff",
        background: "#000000",
        button: "#000000",
        buttonHover: "#1a1a1a",
        operator: "#ffff00",
        operatorForeground: "#000000",
        // WCAG AA: black on cyan = 16.75:1, black on red = 5.25:1 (white fg
        // was 1.25:1 / 4.00:1).
        memory: "#00ffff",
        memoryForeground: "#000000",
        destructive: "#ff0000",
        destructiveForeground: "#000000",
        display: "#000000",
        displayText: "#ffffff",
        text: "#ffffff",
        border: "#ffffff",
      },
      sizing: { cornerRadius: 6, buttonSize: 60, displaySize: 34, fontSize: 16, iconSize: 18, spacing: 8, blur: 0, transparency: 1, shadow: "none" },
      fonts: { fontFamily: "system-ui, sans-serif", fontWeight: 700, displayFontFamily: "ui-monospace, monospace" },
    },
  },
];

function rowToThemeRowLike(row: Record<string, unknown>): ThemeRowLike {
  return {
    id: String(row.id),
    name: String(row.name),
    description: row.description === null ? null : String(row.description),
    isBuiltIn: Number(row.is_built_in) === 1,
    isDefault: Number(row.is_default) === 1,
    category: String(row.category),
    createdAt: new Date(String(row.created_at)),
    updatedAt: new Date(String(row.updated_at)),
    configuration: String(row.configuration),
  };
}

export interface ThemeRepo {
  /** Seed built-ins once (creates only — never mutates existing rows). */
  seedBuiltIns(): void;
  /** Cheap guard: seed only when the table is empty. */
  ensureSeeded(): void;
  list(): ThemeDto[];
  get(id: string): ThemeDto | null;
  create(config: ThemeConfig): ThemeDto;
  update(id: string, config: ThemeConfig): ThemeDto;
  delete(id: string): { deleted: string };
  importTheme(payload: unknown, overwrite: boolean): ThemeDto;
  exportAll(): ThemeDto[];
}

export function createThemeRepo(db: IxmiqoraDb): ThemeRepo {
  const repo: ThemeRepo = {
    seedBuiltIns() {
      // API-13: ONLY create missing built-ins.
      db.transaction(() => {
        for (const t of BUILT_IN_THEMES) {
          const existing = db.get("SELECT id FROM themes WHERE name = ?", [t.name]);
          if (existing) continue;
          // BUGFIX (theme crash): store ONLY the {colors, sizing, fonts} subtree.
          db.run(
            `INSERT INTO themes (id, name, description, configuration, is_default, is_built_in, category, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
            [
              db.newId(),
              t.name,
              t.description,
              JSON.stringify(t.configuration),
              t.isDefault ? 1 : 0,
              t.category,
              db.nowIso(),
              db.nowIso(),
            ],
          );
        }
      });
    },

    ensureSeeded() {
      const row = db.get("SELECT COUNT(*) AS n FROM themes");
      if (!row || Number(row.n) === 0) {
        repo.seedBuiltIns();
        return;
      }
      // Upgrade path: existing installs keep whatever they were first seeded
      // with. Official themes are user-protected (never editable), so any
      // built-in whose shipped configuration changed (e.g. WCAG contrast
      // fixes) is safely refreshed in place. Custom themes are never touched.
      db.transaction(() => {
        for (const t of BUILT_IN_THEMES) {
          const existing = db.get(
            "SELECT id, configuration, description FROM themes WHERE name = ? AND is_built_in = 1",
            [t.name],
          );
          if (!existing) continue;
          const config = JSON.stringify(t.configuration);
          if (
            existing.configuration === config &&
            existing.description === t.description
          ) {
            continue;
          }
          db.run(
            "UPDATE themes SET configuration = ?, description = ?, updated_at = ? WHERE id = ?",
            [config, t.description, db.nowIso(), existing.id as string],
          );
        }
      });
      // A fresh install after a DB purge may be missing rows (e.g. a theme
      // added in a later release while other custom rows exist): fill gaps.
      repo.seedBuiltIns();
    },

    list() {
      return db
        .all("SELECT * FROM themes ORDER BY is_built_in DESC, name COLLATE NOCASE ASC")
        .map((r) => toThemeDto(rowToThemeRowLike(r)));
    },

    get(id) {
      const row = db.get("SELECT * FROM themes WHERE id = ?", [id]);
      return row ? toThemeDto(rowToThemeRowLike(row)) : null;
    },

    create(config) {
      const valid = themeConfigSchema.parse(config);
      const existing = db.get("SELECT id FROM themes WHERE name = ?", [valid.name]);
      if (existing) {
        throw new ThemeServiceError(
          "conflict",
          `A theme named '${valid.name}' already exists`,
        );
      }
      const id = db.newId();
      const now = db.nowIso();
      if (valid.isDefault) {
        db.run("UPDATE themes SET is_default = 0 WHERE is_default = 1");
      }
      db.run(
        `INSERT INTO themes (id, name, description, configuration, is_default, is_built_in, category, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`,
        [
          id,
          valid.name,
          valid.description ?? null,
          JSON.stringify(valid.configuration),
          valid.isDefault ? 1 : 0,
          valid.category,
          now,
          now,
        ],
      );
      return repo.get(id)!;
    },

    update(id, config) {
      const valid = themeConfigSchema.parse(config);
      const existing = db.get("SELECT * FROM themes WHERE id = ?", [id]);
      if (!existing) throw new ThemeServiceError("not_found", "Theme not found");
      // API-13: built-in themes are immutable.
      if (Number(existing.is_built_in) === 1) {
        throw new ThemeServiceError("built_in", "Built-in themes cannot be edited");
      }
      if (valid.name !== String(existing.name)) {
        const nameClash = db.get("SELECT id FROM themes WHERE name = ?", [valid.name]);
        if (nameClash) {
          throw new ThemeServiceError(
            "conflict",
            `A theme named '${valid.name}' already exists`,
          );
        }
      }
      if (valid.isDefault) {
        db.run("UPDATE themes SET is_default = 0 WHERE is_default = 1 AND id <> ?", [id]);
      }
      db.run(
        `UPDATE themes SET name = ?, description = ?, configuration = ?, is_default = ?, category = ?, updated_at = ? WHERE id = ?`,
        [
          valid.name,
          valid.description ?? null,
          JSON.stringify(valid.configuration),
          valid.isDefault ? 1 : 0,
          valid.category,
          db.nowIso(),
          id,
        ],
      );
      return repo.get(id)!;
    },

    delete(id) {
      const existing = db.get("SELECT * FROM themes WHERE id = ?", [id]);
      if (!existing) throw new ThemeServiceError("not_found", "Theme not found");
      if (Number(existing.is_built_in) === 1) {
        throw new ThemeServiceError("built_in", "Built-in themes cannot be deleted");
      }
      db.run("DELETE FROM themes WHERE id = ?", [id]);
      return { deleted: id };
    },

    importTheme(payload, overwrite) {
      const parsed = themeConfigSchema.safeParse(payload);
      if (!parsed.success) {
        throw new ThemeServiceError(
          "invalid",
          `Invalid theme configuration: ${parsed.error.issues.map((i) => i.message).join("; ")}`,
        );
      }
      const valid = parsed.data;
      const existing = db.get("SELECT * FROM themes WHERE name = ?", [valid.name]);
      if (existing && !overwrite) {
        throw new ThemeServiceError(
          "conflict",
          `A theme named '${valid.name}' already exists. Set overwrite=true to replace.`,
        );
      }
      if (existing) {
        // API-13: overwrite must not be able to hijack a built-in theme.
        if (Number(existing.is_built_in) === 1) {
          throw new ThemeServiceError(
            "built_in",
            `Cannot overwrite the built-in theme '${valid.name}'`,
          );
        }
        // API-14: clear other defaults on the update path.
        db.run("UPDATE themes SET is_default = 0 WHERE is_default = 1 AND id <> ?", [
          String(existing.id),
        ]);
        db.run(
          `UPDATE themes SET description = ?, configuration = ?, is_default = ?, category = ?, updated_at = ? WHERE id = ?`,
          [
            valid.description ?? null,
            JSON.stringify(valid.configuration),
            valid.isDefault ? 1 : 0,
            valid.category,
            db.nowIso(),
            String(existing.id),
          ],
        );
        return repo.get(String(existing.id))!;
      }
      const id = db.newId();
      const now = db.nowIso();
      if (valid.isDefault) {
        db.run("UPDATE themes SET is_default = 0 WHERE is_default = 1");
      }
      db.run(
        `INSERT INTO themes (id, name, description, configuration, is_default, is_built_in, category, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`,
        [
          id,
          valid.name,
          valid.description ?? null,
          JSON.stringify(valid.configuration),
          valid.isDefault ? 1 : 0,
          valid.category,
          now,
          now,
        ],
      );
      return repo.get(id)!;
    },

    exportAll() {
      return repo.list();
    },
  };
  return repo;
}

/** The full built-in definitions (read-only) — used by the a11y test suite
 *  to verify WCAG contrast of every shipped theme. */
export function builtInThemes(): ReadonlyArray<{
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly isDefault: boolean;
  readonly configuration: ThemeConfig["configuration"];
}> {
  return BUILT_IN_THEMES;
}
