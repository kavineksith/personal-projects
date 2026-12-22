// tests/app/engine-contracts.test.ts
// The v2.0 replacement for v1.x api-contracts.test.ts + theme-shape.test.ts:
// the client-side validation layer must mirror the zod schemas exactly.

import { describe, it, expect } from "vitest";
import {
  themeConfigSchema,
  themeConfigurationSchema,
  settingsSchema,
  createHistoryEntrySchema,
  historyImportSchema,
  evaluateRequestSchema,
  expressionSchema,
  detectImageMime,
  sanitizeFilename,
  FilenameError,
} from "../../src/ts/core/validation";
import { DEFAULT_SETTINGS } from "../../src/ts/core/settings-defaults";
import { builtInThemes } from "../../src/ts/core/repo-themes";

describe("settings schema parity (v1.x theme-shape regression)", () => {
  it("each section's parse({}) deep-equals DEFAULT_SETTINGS (defaults parity)", () => {
    // The v1.x regression approach: every field carries its default, so a
    // skeleton of empty sections parses to the exact default literals.
    // (Top-level sections are required — same as the v1.x zod schema.)
    const full = settingsSchema.parse({
      general: {},
      behavior: {},
      display: {},
      audio: {},
      accessibility: {},
      privacy: {},
    });
    expect(full).toEqual(DEFAULT_SETTINGS);
  });

  it("strips unknown keys, keeps known ones", () => {
    const parsed = settingsSchema.parse({
      ...DEFAULT_SETTINGS,
      general: { ...DEFAULT_SETTINGS.general, defaultMode: "scientific" },
      bogus: { x: 1 },
    });
    expect((parsed as unknown as Record<string, unknown>).bogus).toBeUndefined();
    expect(parsed.general.defaultMode).toBe("scientific");
  });

  it("rejects out-of-range and wrong-typed values", () => {
    expect(
      settingsSchema.safeParse({ behavior: { displayPrecision: 21 } }).success,
    ).toBe(false);
    expect(
      settingsSchema.safeParse({ general: { angleUnit: "grad" } }).success,
    ).toBe(false);
    expect(
      settingsSchema.safeParse({ audio: { volume: "loud" } }).success,
    ).toBe(false);
  });

  it("uiOpacity: defaults to 1 and enforces the 0.2–1 range", () => {
    // v2.2.0 transparent-theme opacity knob: parse({}) deep-equality above
    // already pins the default; here the range contract is pinned explicitly.
    // (Top-level sections are required — same skeleton as the parity test.)
    const skeleton = {
      general: {},
      behavior: {},
      audio: {},
      accessibility: {},
      privacy: {},
    };
    expect(settingsSchema.parse({ ...skeleton, display: {} }).display.uiOpacity).toBe(1);
    expect(
      settingsSchema.parse({ ...skeleton, display: { uiOpacity: 0.2 } }).display
        .uiOpacity,
    ).toBe(0.2);
    expect(
      settingsSchema.parse({ ...skeleton, display: { uiOpacity: 1 } }).display
        .uiOpacity,
    ).toBe(1);
    expect(
      settingsSchema.safeParse({ display: { uiOpacity: 0.1 } }).success,
    ).toBe(false);
    expect(
      settingsSchema.safeParse({ display: { uiOpacity: 1.01 } }).success,
    ).toBe(false);
    expect(
      settingsSchema.safeParse({ display: { uiOpacity: "50%" } }).success,
    ).toBe(false);
  });
});

describe("theme schema parity (v1.x themeConfigSchema)", () => {
  const validConfig = {
    name: "Test",
    description: "d",
    category: "personal",
    isDefault: false,
    configuration: {
      colors: {
        primary: "#10b981",
        secondary: "#e2e8f0",
        background: "#f8fafc",
        button: "#ffffff",
        operator: "#10b981",
        display: "#0f172a",
        displayText: "#e2e8f0",
        text: "#0f172a",
        border: "#e2e8f0",
      },
      sizing: {},
      fonts: {},
    },
  };

  it("applies sizing/font defaults and passes a minimal config", () => {
    const parsed = themeConfigSchema.parse(validConfig);
    expect(parsed.configuration.sizing.cornerRadius).toBe(12);
    expect(parsed.configuration.sizing.transparency).toBe(1);
    expect(parsed.configuration.fonts.fontFamily).toBe("'Inter', system-ui, sans-serif");
    expect(parsed.configuration.fonts.fontWeight).toBe(400);
  });

  it("accepts rgba()/transparent colors but rejects bad ones", () => {
    const cfg = JSON.parse(JSON.stringify(validConfig));
    cfg.configuration.colors.background = "rgba(15,23,42,0.4)";
    expect(themeConfigSchema.safeParse(cfg).success).toBe(true);
    cfg.configuration.colors.background = "javascript:void(0)";
    expect(themeConfigSchema.safeParse(cfg).success).toBe(false);
  });

  it("requires the mandatory colors; optional ones stay undefined", () => {
    const r = themeConfigurationSchema.safeParse({
      colors: { primary: "#fff" },
      sizing: {},
      fonts: {},
    });
    expect(r.success).toBe(false); // missing required colors
    const ok = themeConfigurationSchema.safeParse(validConfig.configuration);
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.colors.buttonHover).toBeUndefined();
      expect(ok.data.colors.operatorForeground).toBeUndefined();
    }
  });

  it("rejects theme names that are empty or too long", () => {
    const cfg = JSON.parse(JSON.stringify(validConfig));
    cfg.name = "";
    expect(themeConfigSchema.safeParse(cfg).success).toBe(false);
    cfg.name = "x".repeat(81);
    expect(themeConfigSchema.safeParse(cfg).success).toBe(false);
  });

  // background color into a style attribute. The UI validates the value
  // against this exact union before interpolation (themes-ui.ts
  // SAFE_SWATCH_COLOR_PATTERN) — hex, rgb()/rgba() numeric, "transparent".
  // A schema-valid color MUST pass the swatch check, and injection-style
  // values MUST fail it.
  it("every schema-valid color form passes the swatch color check (S-1)", () => {
    const SWATCH = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$|^rgba?\(\s*(?:\d{1,3}\s*,\s*){2}\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)$|^transparent$/i;
    const good = [
      "#0f172a", "#fff", "#ffff", "#12345678", "#F8FAFC",
      "rgba(0,0,0,0.15)", "rgb(10, 20, 30)", "rgba(255, 255, 255, 1)",
      "transparent",
    ];
    for (const c of good) expect(SWATCH.test(c)).toBe(true);
    const bad = [
      "javascript:alert(1)", "red url(x)", "foo;bar", "#12345",
      "rgb(1,2)", "rgba(a,b,c)", "rgb(999,999,999,9)", "url(x)",
      "expression(alert(1))", ";</style><script>",
    ];
    for (const c of bad) expect(SWATCH.test(c)).toBe(false);
    // every built-in theme background must render (schema-valid themes).
    for (const t of builtInThemes()) {
      const bg = t.configuration.colors.background;
      expect(SWATCH.test(bg)).toBe(true);
    }
  });
});

describe("expression + history schema parity (v1.x expression.ts)", () => {
  it("rejects empty, too long, or invalid characters", () => {
    expect(expressionSchema.safeParse("").success).toBe(false);
    expect(
      expressionSchema.safeParse("x".repeat(501)).success,
    ).toBe(false);
    // < and > are part of the grammar (<< >> shifts — API-06); a script tag
    // passes the CHARACTER filter and is rejected by the tokenizer instead.
    expect(expressionSchema.safeParse("<script>").success).toBe(true);
    expect(expressionSchema.safeParse('1+2"; drop').success).toBe(false);
  });

  it("allows the engine grammar (incl. << and >> shifts)", () => {
    expect(expressionSchema.safeParse("1<<2").success).toBe(true);
    expect(expressionSchema.safeParse("logb(8, 2)").success).toBe(true);
    expect(expressionSchema.safeParse("2pi").success).toBe(true);
  });

  it("history entries: mode is validated (API-02), angleUnit nullable", () => {
    expect(
      createHistoryEntrySchema.safeParse({
        expression: "1+1",
        result: "2",
        mode: "<b>x</b>",
      }).success,
    ).toBe(false);
    expect(
      createHistoryEntrySchema.safeParse({
        expression: "1+1",
        result: "2",
        mode: "standard",
        angleUnit: null,
      }).success,
    ).toBe(true);
  });

  it("history import accepts bare arrays and {history: []} files (≤100)", () => {
    const entry = { expression: "1+1", result: "2", mode: "standard" };
    expect(historyImportSchema.safeParse([entry]).success).toBe(true);
    expect(historyImportSchema.safeParse({ history: [entry] }).success).toBe(true);
    expect(historyImportSchema.safeParse({ nope: 1 }).success).toBe(false);
    expect(
      historyImportSchema.safeParse(new Array(101).fill(entry)).success,
    ).toBe(false);
  });

  it("evaluate requests default to rad/standard", () => {
    const r = evaluateRequestSchema.parse({ expression: "1+1" });
    expect(r).toEqual({ expression: "1+1", angleUnit: "rad", mode: "standard" });
  });
});

describe("image validation parity (v1.x image.ts)", () => {
  it("detects magic bytes for PNG/JPEG/GIF/WebP", () => {
    expect(detectImageMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(detectImageMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectImageMime(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39]))).toBe("image/gif");
    expect(
      detectImageMime(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])),
    ).toBe("image/webp");
    // RIFF but not WEBP
    expect(
      detectImageMime(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45])),
    ).toBeNull();
    expect(detectImageMime(new TextEncoder().encode("not an image"))).toBeNull();
  });

  it("sanitizes filenames (strips unsafe chars) and rejects path-like input (S-3)", () => {
    expect(sanitizeFilename("photo <1>.png")).toBe("photo__1_.png");
    expect(sanitizeFilename("holiday pic.jpg")).toBe("holiday_pic.jpg");
    expect(() => sanitizeFilename("../../etc/passwd")).toThrow(FilenameError);
    expect(() => sanitizeFilename("..\\..\\x")).toThrow(FilenameError);
    expect(() => sanitizeFilename("C:\\temp\\photo.png")).toThrow(FilenameError);
    expect(() => sanitizeFilename("..")).toThrow(FilenameError);
  });
});
