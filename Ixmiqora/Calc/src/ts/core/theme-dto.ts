// src/lib/theme-dto.ts
// Pure row -> DTO mapping for themes (no database imports, unit-testable).
//
// BUGFIX (theme crash — "Cannot read properties of undefined (reading
// 'background')"): every write path in theme-service used to store
// JSON.stringify(<whole ThemeConfig object>) into the Theme.configuration
// column, while this mapper (and the client) expect the {colors, sizing,
// fonts} subtree. The served `configuration` therefore had no `colors` key,
// and useThemes crashed on every theme application — for every user, on every
// fresh install (the built-ins are seeded at boot with the same wrong shape).
//
// The write paths now store the configuration subtree. This mapper is also
// defensive about rows written by older versions (v1.0.0 and earlier):
//   - a legacy full-object row ({name, description, …, configuration:{…}})
//     is unwrapped to its nested configuration subtree;
//   - anything that still does not validate against themeConfigurationSchema
//     is served as `configuration: null` so clients fall back to CSS defaults
//     instead of crashing.

import {
  themeConfigurationSchema,
  type ThemeConfiguration,
} from "./validation";

/** Structural shape of a Prisma Theme row (no prisma import needed here). */
export interface ThemeRowLike {
  id: string;
  name: string;
  description: string | null;
  isBuiltIn: boolean;
  isDefault: boolean;
  category: string;
  createdAt: Date;
  updatedAt: Date;
  configuration: string;
}

export interface ThemeDto {
  id: string;
  name: string;
  description: string | null;
  isBuiltIn: boolean;
  isDefault: boolean;
  category: string;
  createdAt: Date;
  updatedAt: Date;
  configuration: ThemeConfiguration | null;
}

/**
 * Unwrap legacy rows that stored the entire theme object
 * ({name, description, category, isDefault, configuration:{…}}) in the
 * configuration column. Returns the nested subtree when present.
 */
function unwrapLegacyShape(parsed: unknown): unknown {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return parsed;
  const obj = parsed as Record<string, unknown>;
  if (obj.colors === undefined && obj.configuration && typeof obj.configuration === "object") {
    return obj.configuration;
  }
  return parsed;
}

export function toThemeDto(row: ThemeRowLike): ThemeDto {
  let configuration: ThemeConfiguration | null = null;
  try {
    const parsed = unwrapLegacyShape(JSON.parse(row.configuration));
    const result = themeConfigurationSchema.safeParse(parsed);
    if (result.success) configuration = result.data;
    // Invalid shape -> configuration stays null (client falls back to CSS
    // defaults; a malformed row must never crash the list or the UI).
  } catch {
    configuration = null;
  }
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isBuiltIn: row.isBuiltIn,
    isDefault: row.isDefault,
    category: row.category,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    configuration,
  };
}
