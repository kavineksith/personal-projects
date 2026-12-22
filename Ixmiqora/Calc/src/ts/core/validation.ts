// src/ts/core/validation.ts
// Zod-free validation schemas for v2.0.0 (the static, serverless build).
//
// v1.x validated every payload with Zod on the Node.js server. v2.0 has no
// server, so validation moves fully client-side — still applied at every
// write boundary (history insert, theme save/import, settings persist, image
// upload, history import), never trusting DOM state.
//
// SEMANTIC PARITY with the original zod schemas is deliberate and pinned by
// tests/engine-contracts.test.ts:
//   - unknown keys are stripped (zod's default strip mode);
//   - a missing/undefined key with a .default() resolves to the default;
//   - a missing optional key resolves to undefined;
//   - a missing required key produces a "Required" issue;
//   - present values must satisfy the same ranges/enums/patterns;
//   - .parse() throws, .safeParse() returns a result object.
// Imported theme JSON is still NEVER executed — only validated as data.

// ---------------------------------------------------------------------------
// Mini schema framework (mirrors the small slice of zod's surface we used)
// ---------------------------------------------------------------------------

export interface ValidationIssue {
  path: string;
  message: string;
}

export type SafeResult<T> =
  | { success: true; data: T }
  | { success: false; error: { issues: ValidationIssue[] } };

export class ValidationError extends Error {
  readonly issues: ValidationIssue[];
  constructor(issues: ValidationIssue[]) {
    super(
      issues.length > 0
        ? `Validation failed: ${issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`
        : "Validation failed",
    );
    this.name = "ValidationError";
    this.issues = issues;
  }
}

export interface Schema<T> {
  parse(input: unknown): T;
  safeParse(input: unknown): SafeResult<T>;
}

/** Wrap a pure parse function in the zod-like parse/safeParse surface. */
function makeSchema<T>(
  parseFn: (input: unknown, issues: ValidationIssue[]) => T | undefined,
): Schema<T> {
  return {
    parse(input) {
      const issues: ValidationIssue[] = [];
      const out = parseFn(input, issues);
      if (issues.length > 0) throw new ValidationError(issues);
      return out as T;
    },
    safeParse(input) {
      const issues: ValidationIssue[] = [];
      const out = parseFn(input, issues);
      if (issues.length > 0) {
        return { success: false, error: { issues } };
      }
      return { success: true, data: out as T };
    },
  };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// -- leaf validators ---------------------------------------------------------

function str(
  opts: { min?: number; max?: number; pattern?: RegExp; patternMsg?: string; trim?: boolean } = {},
) {
  return (v: unknown, path: string, issues: ValidationIssue[]): string | undefined => {
    if (typeof v !== "string") {
      issues.push({ path, message: "Expected a string" });
      return undefined;
    }
    const s = opts.trim ? v.trim() : v;
    if (opts.min !== undefined && s.length < opts.min) {
      issues.push({ path, message: `Must be at least ${opts.min} character(s)` });
      return undefined;
    }
    if (opts.max !== undefined && s.length > opts.max) {
      issues.push({ path, message: `Must be at most ${opts.max} character(s)` });
      return undefined;
    }
    if (opts.pattern && !opts.pattern.test(s)) {
      issues.push({ path, message: opts.patternMsg ?? "Invalid format" });
      return undefined;
    }
    return s;
  };
}

function bool_() {
  return (v: unknown, path: string, issues: ValidationIssue[]): boolean | undefined => {
    if (typeof v !== "boolean") {
      issues.push({ path, message: "Expected a boolean" });
      return undefined;
    }
    return v;
  };
}

function num(opts: { min?: number; max?: number; int?: boolean; step?: number } = {}) {
  return (v: unknown, path: string, issues: ValidationIssue[]): number | undefined => {
    if (typeof v !== "number" || !Number.isFinite(v)) {
      issues.push({ path, message: "Expected a number" });
      return undefined;
    }
    if (opts.int && !Number.isInteger(v)) {
      issues.push({ path, message: "Expected an integer" });
      return undefined;
    }
    if (opts.min !== undefined && v < opts.min) {
      issues.push({ path, message: `Must be >= ${opts.min}` });
      return undefined;
    }
    if (opts.max !== undefined && v > opts.max) {
      issues.push({ path, message: `Must be <= ${opts.max}` });
      return undefined;
    }
    if (opts.step !== undefined) {
      const scaled = Math.round(v / opts.step);
      if (Math.abs(scaled * opts.step - v) > 1e-9) {
        issues.push({ path, message: `Must be a multiple of ${opts.step}` });
        return undefined;
      }
    }
    return v;
  };
}

function enumOf<T extends string>(allowed: readonly T[]) {
  return (v: unknown, path: string, issues: ValidationIssue[]): T | undefined => {
    if (typeof v !== "string" || !(allowed as readonly string[]).includes(v)) {
      issues.push({ path, message: `Must be one of: ${allowed.join(", ")}` });
      return undefined;
    }
    return v as T;
  };
}

// -- object composition -------------------------------------------------------

interface FieldDef<T> {
  v: (v: unknown, path: string, issues: ValidationIssue[]) => T | undefined;
  /** Value used when the key is missing/undefined (zod .default()). */
  def?: T;
  /** true = key may be absent with no default and no issue (zod .optional()). */
  optional?: boolean;
}

/**
 * Build an object. Mirrors zod's strip-mode: unknown keys are dropped, missing
 * keys with defaults resolve to the default, missing optional keys are
 * omitted, missing required keys produce a "Required" issue. All issues are
 * collected (zod collects every field's problem, not just the first).
 */
function pick<T extends Record<string, unknown>>(
  input: unknown,
  fields: { [K in keyof T]: FieldDef<T[K]> },
  issues: ValidationIssue[],
  basePath = "",
): T | undefined {
  if (!isPlainObject(input)) {
    issues.push({ path: basePath || "(root)", message: "Expected an object" });
    return undefined;
  }
  const out: Record<string, unknown> = {};
  let failed = false;
  for (const [key, def] of Object.entries<FieldDef<unknown>>(fields)) {
    const path = basePath ? `${basePath}.${key}` : key;
    const present = Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined;
    if (!present) {
      if (def.def !== undefined) {
        out[key] = def.def;
      } else if (!def.optional) {
        issues.push({ path, message: "Required" });
        failed = true;
      }
      continue;
    }
    const before = issues.length;
    const value = def.v(input[key], path, issues);
    if (issues.length > before) {
      failed = true; // issue recorded — keep scanning to collect all issues
    } else {
      out[key] = value;
    }
  }
  return failed ? undefined : (out as T);
}

// ---------------------------------------------------------------------------
// Expression / history schemas (port of lib/validation/expression.ts)
// ---------------------------------------------------------------------------

export const MAX_EXPRESSION_LENGTH = 500;

// Allow: digits, letters, + - * / ^ % ! ( ) , . < > and whitespace.
// < and > are part of the engine grammar (<< and >> shifts); the engine's
// tokenizer rejects every other use.
const EXPRESSION_PATTERN = /^[0-9a-zA-Z_+\-*/^%!(),.<>\s]+$/;

export const calculatorModes = ["standard", "scientific", "advanced"] as const;
export type CalculatorMode = (typeof calculatorModes)[number];
export type AngleUnitValue = "deg" | "rad" | null;

export const expressionSchema = makeSchema<string>((input, issues) =>
  str({
    min: 1,
    max: MAX_EXPRESSION_LENGTH,
    pattern: EXPRESSION_PATTERN,
    patternMsg: "Expression contains invalid characters",
    trim: true,
  })(input, "expression", issues),
);

export interface HistoryEntryInput {
  expression: string;
  result: string;
  mode: CalculatorMode;
  angleUnit?: AngleUnitValue;
  error?: string;
}

export const createHistoryEntrySchema = makeSchema<HistoryEntryInput>((input, issues) =>
  pick(
    input,
    {
      expression: { v: expressionField() },
      result: { v: str({ min: 1, max: 500 }) },
      mode: { v: enumOf(calculatorModes) },
      // nullable+optional (v1.x sent angleUnit: null for standard mode)
      angleUnit: {
        optional: true,
        v: (v, p, iss) => (v === null ? null : enumOf(["deg", "rad"] as const)(v, p, iss)),
      },
      // the v1.x export format carries `error: null` — accept it, normalize to
      // undefined (zod parity for string|undefined is kept on the parse result)
      error: {
        optional: true,
        v: (v, p, iss) => (v === null ? undefined : str({ max: 500 })(v, p, iss)),
      },
    },
    issues,
  ),
);

function expressionField() {
  return (v: unknown, p: string, iss: ValidationIssue[]) => {
    const r = expressionSchema.safeParse(v);
    if (r.success) return r.data;
    for (const i of r.error.issues) iss.push({ ...i, path: p });
    return undefined;
  };
}

export const evaluateRequestSchema = makeSchema<{
  expression: string;
  angleUnit: "deg" | "rad";
  mode: CalculatorMode;
}>((input, issues) =>
  pick(
    input,
    {
      expression: { v: expressionField() },
      angleUnit: { v: enumOf(["deg", "rad"] as const), def: "rad" as const },
      mode: { v: enumOf(calculatorModes), def: "standard" as const },
    },
    issues,
  ),
);

// ---------------------------------------------------------------------------
// Theme schemas (port of lib/validation/theme.ts)
// ---------------------------------------------------------------------------

const colorOrRgba = str({
  max: 80,
  pattern:
    /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$|^rgba?\([^)]+\)$|^transparent$/i,
  patternMsg: "Invalid color (must be hex, rgba(), or 'transparent')",
});

export interface ThemeColors {
  primary: string;
  secondary: string;
  background: string;
  button: string;
  buttonHover?: string;
  operator: string;
  operatorForeground?: string;
  memory?: string;
  memoryForeground?: string;
  destructive?: string;
  destructiveForeground?: string;
  display: string;
  displayText: string;
  text: string;
  border: string;
}

export interface ThemeSizing {
  cornerRadius: number;
  buttonSize: number;
  displaySize: number;
  fontSize: number;
  iconSize: number;
  spacing: number;
  blur: number;
  transparency: number;
  shadow: string;
}

export interface ThemeFonts {
  fontFamily: string;
  fontWeight: number;
  displayFontFamily: string;
}

export interface ThemeConfiguration {
  colors: ThemeColors;
  sizing: ThemeSizing;
  fonts: ThemeFonts;
}

export interface ThemeConfig {
  name: string;
  description?: string;
  configuration: ThemeConfiguration;
  category: "official" | "developer" | "community" | "personal";
  isDefault: boolean;
}

export const themeConfigurationSchema = makeSchema<ThemeConfiguration>((input, issues) => {
  if (!isPlainObject(input)) {
    issues.push({ path: "(root)", message: "Expected an object" });
    return undefined;
  }
  const colors = pick(
    input.colors,
    {
      primary: { v: colorOrRgba },
      secondary: { v: colorOrRgba },
      background: { v: colorOrRgba },
      button: { v: colorOrRgba },
      buttonHover: { v: colorOrRgba, optional: true },
      operator: { v: colorOrRgba },
      operatorForeground: { v: colorOrRgba, optional: true },
      memory: { v: colorOrRgba, optional: true },
      memoryForeground: { v: colorOrRgba, optional: true },
      destructive: { v: colorOrRgba, optional: true },
      destructiveForeground: { v: colorOrRgba, optional: true },
      display: { v: colorOrRgba },
      displayText: { v: colorOrRgba },
      text: { v: colorOrRgba },
      border: { v: colorOrRgba },
    },
    issues,
    "colors",
  );
  const sizing = pick(
    input.sizing,
    {
      cornerRadius: { v: num({ min: 0, max: 32 }), def: 12 },
      buttonSize: { v: num({ min: 24, max: 96 }), def: 56 },
      displaySize: { v: num({ min: 12, max: 48 }), def: 32 },
      fontSize: { v: num({ min: 10, max: 32 }), def: 14 },
      iconSize: { v: num({ min: 10, max: 32 }), def: 16 },
      spacing: { v: num({ min: 0, max: 16 }), def: 8 },
      blur: { v: num({ min: 0, max: 40 }), def: 0 },
      transparency: { v: num({ min: 0, max: 1 }), def: 1 },
      shadow: {
        v: str({ max: 200, pattern: CSS_SHADOW_PATTERN, patternMsg: "Shadow must be a plain CSS box-shadow value" }),
        def: "0 4px 12px rgba(0,0,0,0.15)",
      },
    },
    issues,
    "sizing",
  );
  const fonts = pick(
    input.fonts,
    {
      fontFamily: {
        v: str({ max: 200, pattern: CSS_FONT_STACK_PATTERN, patternMsg: "Font stack must be a comma-separated list of font names" }),
        def: "'Inter', system-ui, sans-serif",
      },
      fontWeight: { v: num({ min: 100, max: 900, step: 100 }), def: 400 },
      displayFontFamily: {
        v: str({ max: 200, pattern: CSS_FONT_STACK_PATTERN, patternMsg: "Font stack must be a comma-separated list of font names" }),
        def: "'JetBrains Mono', monospace",
      },
    },
    issues,
    "fonts",
  );
  if (issues.length > 0 || !colors || !sizing || !fonts) return undefined;
  return { colors, sizing, fonts };
});

export const themeConfigSchema = makeSchema<ThemeConfig>((input, issues) => {
  if (!isPlainObject(input)) {
    issues.push({ path: "(root)", message: "Expected an object" });
    return undefined;
  }
  const name = str({ min: 1, max: 80 })(input.name, "name", issues);
  const description =
    input.description === undefined || input.description === null
      ? ""
      : str({ max: 500 })(input.description, "description", issues) ?? "";
  const configuration = themeConfigurationSchema.safeParse(input.configuration);
  if (!configuration.success) {
    for (const i of configuration.error.issues) {
      issues.push({ ...i, path: `configuration.${i.path}` });
    }
  }
  const category = enumOf(["official", "developer", "community", "personal"] as const)(
    input.category === undefined || input.category === null ? "personal" : input.category,
    "category",
    issues,
  );
  const isDefault =
    input.isDefault === undefined || input.isDefault === null
      ? false
      : bool_()(input.isDefault, "isDefault", issues);
  if (issues.length > 0 || !name || !configuration.success || category === undefined || isDefault === undefined) {
    return undefined;
  }
  return { name, description, configuration: configuration.data, category, isDefault };
});

// ---------------------------------------------------------------------------
// Settings schemas (port of lib/validation/settings.ts)
// ---------------------------------------------------------------------------

export interface GeneralSettings {
  angleUnit: "deg" | "rad";
  defaultMode: CalculatorMode;
  thousandsSeparator: boolean;
  autoSaveHistory: boolean;
}
export interface BehaviorSettings {
  repeatedEquals: boolean;
  implicitMultiplication: boolean;
  roundingMode: "ROUND_HALF_UP" | "ROUND_DOWN" | "ROUND_HALF_EVEN";
  displayPrecision: number;
}
export interface DisplaySettings {
  appearance: "classic-lcd" | "modern-digital" | "minimal" | "custom";
  showExpressionLine: boolean;
  showPreviousResult: boolean;
  showTimestamp: boolean;
  sciNotation: "auto" | "always" | "never";
  /** Global UI opacity (0.2–1); multiplies the theme's own transparency. */
  uiOpacity: number;
}
export interface AudioSettings {
  enabled: boolean;
  volume: number;
  clickSounds: boolean;
  errorSounds: boolean;
  resultSounds: boolean;
  ttsEnabled: boolean;
  ttsVoice: string;
  ttsRate: number;
  ttsVolume: number;
  ttsLanguage: string;
}
export interface AccessibilitySettings {
  reducedMotion: boolean;
  highContrast: boolean;
  largeText: boolean;
  announceResults: boolean;
}
export interface PrivacySettings {
  saveHistory: boolean;
  shareUsageAnalytics: boolean;
}
export interface Settings {
  general: GeneralSettings;
  behavior: BehaviorSettings;
  display: DisplaySettings;
  audio: AudioSettings;
  accessibility: AccessibilitySettings;
  privacy: PrivacySettings;
}

export const ALL_SETTINGS_KEYS = [
  "general",
  "behavior",
  "display",
  "audio",
  "accessibility",
  "privacy",
] as const;

export type SettingsKey = (typeof ALL_SETTINGS_KEYS)[number];

export const settingsSchema = makeSchema<Settings>((input, issues) => {
  if (!isPlainObject(input)) {
    issues.push({ path: "(root)", message: "Expected an object" });
    return undefined;
  }
  const general = pick(
    input.general,
    {
      angleUnit: { v: enumOf(["deg", "rad"] as const), def: "deg" as const },
      defaultMode: { v: enumOf(calculatorModes), def: "standard" as const },
      thousandsSeparator: { v: bool_(), def: true },
      autoSaveHistory: { v: bool_(), def: true },
    },
    issues,
    "general",
  );
  const behavior = pick(
    input.behavior,
    {
      repeatedEquals: { v: bool_(), def: true },
      implicitMultiplication: { v: bool_(), def: true },
      roundingMode: {
        v: enumOf(["ROUND_HALF_UP", "ROUND_DOWN", "ROUND_HALF_EVEN"] as const),
        def: "ROUND_HALF_UP" as const,
      },
      displayPrecision: { v: num({ int: true, min: 1, max: 20 }), def: 12 },
    },
    issues,
    "behavior",
  );
  const display = pick(
    input.display,
    {
      appearance: {
        v: enumOf(["classic-lcd", "modern-digital", "minimal", "custom"] as const),
        def: "modern-digital" as const,
      },
      showExpressionLine: { v: bool_(), def: true },
      showPreviousResult: { v: bool_(), def: false },
      showTimestamp: { v: bool_(), def: false },
      sciNotation: { v: enumOf(["auto", "always", "never"] as const), def: "auto" as const },
      uiOpacity: { v: num({ min: 0.2, max: 1 }), def: 1 },
    },
    issues,
    "display",
  );
  const audio = pick(
    input.audio,
    {
      enabled: { v: bool_(), def: true },
      volume: { v: num({ min: 0, max: 1 }), def: 0.5 },
      clickSounds: { v: bool_(), def: true },
      errorSounds: { v: bool_(), def: true },
      resultSounds: { v: bool_(), def: false },
      ttsEnabled: { v: bool_(), def: false },
      ttsVoice: { v: str(), def: "" },
      ttsRate: { v: num({ min: 0.5, max: 2 }), def: 1 },
      ttsVolume: { v: num({ min: 0, max: 1 }), def: 1 },
      ttsLanguage: { v: str(), def: "en-US" },
    },
    issues,
    "audio",
  );
  const accessibility = pick(
    input.accessibility,
    {
      reducedMotion: { v: bool_(), def: false },
      highContrast: { v: bool_(), def: false },
      largeText: { v: bool_(), def: false },
      announceResults: { v: bool_(), def: true },
    },
    issues,
    "accessibility",
  );
  const privacy = pick(
    input.privacy,
    {
      saveHistory: { v: bool_(), def: true },
      shareUsageAnalytics: { v: bool_(), def: false },
    },
    issues,
    "privacy",
  );
  if (issues.length > 0 || !general || !behavior || !display || !audio || !accessibility || !privacy) {
    return undefined;
  }
  return { general, behavior, display, audio, accessibility, privacy };
});

// ---------------------------------------------------------------------------
// History import file schema (the v1.x PUT /api/history body, client-side)
// ---------------------------------------------------------------------------

export interface HistoryImportFileEntry {
  expression: string;
  result: string;
  mode: CalculatorMode;
  angleUnit?: AngleUnitValue;
  error?: string | null;
}

/** Accepts either a bare array or an export file ({history: [...]}) — the same
 * shapes the v1.x import endpoint accepted. Max 100 entries per import. */
export const historyImportSchema = makeSchema<HistoryImportFileEntry[]>((input, issues) => {
  let entries: unknown[];
  if (Array.isArray(input)) {
    entries = input as unknown[];
  } else if (isPlainObject(input) && Array.isArray(input.history)) {
    entries = input.history as unknown[];
  } else {
    issues.push({ path: "(root)", message: "Not a history export file" });
    return undefined;
  }
  if (entries.length > 100) {
    issues.push({ path: "(root)", message: "Too many entries (max 100 per import)" });
    return undefined;
  }
  const out: HistoryImportFileEntry[] = [];
  for (let i = 0; i < entries.length; i++) {
    const r = createHistoryEntrySchema.safeParse(entries[i]);
    if (!r.success) {
      for (const iss of r.error.issues) issues.push({ ...iss, path: `[${i}].${iss.path}` });
      continue;
    }
    out.push({
      expression: r.data.expression,
      result: r.data.result,
      mode: r.data.mode,
      angleUnit: r.data.angleUnit ?? null,
      error: r.data.error ?? null,
    });
  }
  if (issues.length > 0) return undefined;
  return out;
});

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5MB

const CSS_SHADOW_PATTERN = /^(?!.*url\()[a-zA-Z0-9 .,%()#-]+$/i; // no url() — parens stay legal for rgba()/rgb()/hsl()
const CSS_FONT_STACK_PATTERN = /^[a-zA-Z0-9 ,.'"-]+$/;

// ---------------------------------------------------------------------------
// Image upload constraints (port of lib/validation/image.ts)
// ---------------------------------------------------------------------------

export const ALLOWED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
] as const;
export const ALLOWED_IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp", ".gif"] as const;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
export const MAX_IMAGE_DIMENSION = 4000;
export const MAX_IMAGE_PIXELS = 16_000_000;
export const MAX_IMAGE_COUNT = 200;
export const MAX_TOTAL_STORAGE_BYTES = 50 * 1024 * 1024;

export const FILE_SIGNATURES: Record<string, { offset: number; bytes: number[] }> = {
  "image/png": { offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47] },
  "image/jpeg": { offset: 0, bytes: [0xff, 0xd8, 0xff] },
  "image/jpg": { offset: 0, bytes: [0xff, 0xd8, 0xff] },
  "image/webp": { offset: 0, bytes: [0x52, 0x49, 0x46, 0x46] },
  "image/gif": { offset: 0, bytes: [0x47, 0x49, 0x46, 0x38] },
};

/** Detect actual file type from raw bytes; returns MIME or null.
 * NEVER trust the client-provided MIME type. */
export function detectImageMime(bytes: Uint8Array): string | null {
  for (const [mime, sig] of Object.entries(FILE_SIGNATURES)) {
    if (bytes.length < sig.offset + sig.bytes.length) continue;
    let match = true;
    for (let i = 0; i < sig.bytes.length; i++) {
      if (bytes[sig.offset + i] !== sig.bytes[i]) {
        match = false;
        break;
      }
    }
    if (match) {
      if (mime === "image/webp") {
        if (bytes.length >= 12) {
          const tag = String.fromCharCode(...Array.from(bytes.slice(8, 12)));
          if (tag !== "WEBP") continue;
        }
      }
      return mime;
    }
  }
  return null;
}

export function sanitizeFilename(name: string): string {
  if (typeof name !== "string" || name.length === 0) {
    throw new FilenameError("Filename must be a non-empty string");
  }
  if (/[\\/]/.test(name) || name.split(/[\\/]/).includes("..")) {
    throw new FilenameError(
      "Filename must not contain path separators or '..' segments",
    );
  }
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, "_");
  return cleaned.slice(0, 200) || "uploaded";
}

export class FilenameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FilenameError";
  }
}
