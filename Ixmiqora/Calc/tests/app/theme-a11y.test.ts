// tests/app/theme-a11y.test.ts
// WCAG AA contrast contract for the built-in themes + the per-theme
// memory/destructive foreground fields introduced in v2.1.1.
//
// These tests pin the contrast fixes so a future theme edit cannot
// silently reintroduce a failing pair: every built-in must pass
//   - text on background        >= 4.5:1 (normal text)
//   - displayText on display    >= 3.0:1 (large display digits)
//   - operator fg on operator   >= 4.5:1
//   - memory fg on memory        >= 4.5:1
//   - destructive fg on destructive >= 4.5:1
//   - text on button            >= 4.5:1
// (rgba() colors — the Transparent theme's translucent surfaces — are
//  backdrop-dependent by design and skipped; its solid button pairs are
//  still checked.)

import { describe, it, expect } from "vitest";
import { builtInThemes } from "../../src/ts/core/repo-themes";
import {
  themeConfigToCssVars,
  type ThemeConfigurationLike,
} from "../../src/ts/core/theme-vars";

function hexToRgb(h: string): [number, number, number] {
  const s = h.replace("#", "");
  return [
    parseInt(s.slice(0, 2), 16),
    parseInt(s.slice(2, 4), 16),
    parseInt(s.slice(4, 6), 16),
  ];
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(fg: string, bg: string): number {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const isHex = (v: string | undefined): v is string => !!v && /^#[0-9a-fA-F]{6}$/.test(v);

describe("built-in themes meet WCAG AA contrast", () => {
  const themes = builtInThemes();

  it("ships exactly the ten official themes", () => {
    expect(themes.length).toBe(10);
  });

  for (const t of themes) {
    it(`${t.name}: all solid color pairs pass`, () => {
      const c = t.configuration.colors as unknown as Record<string, string | undefined>;
      const pairs: Array<[string, string | undefined, string | undefined, number, string]> = [
        ["text on background", c.text, c.background, 4.5, "normal text"],
        ["displayText on display", c.displayText, c.display, 3.0, "large display digits"],
        ["operator", c.operatorForeground ?? "#ffffff", c.operator, 4.5, "button"],
        ["memory", c.memoryForeground ?? "#ffffff", c.memory, 4.5, "button"],
        ["destructive", c.destructiveForeground ?? "#ffffff", c.destructive, 4.5, "button"],
        ["text on button", c.text, c.button, 4.5, "normal text"],
      ];
      for (const [label, fg, bg, min, kind] of pairs) {
        if (!isHex(fg) || !isHex(bg)) continue; // rgba()/transparent: backdrop-dependent
        const ratio = contrast(fg, bg);
        expect.soft(ratio, `${t.name}: ${label} (${kind}) ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(min);
      }
    });
  }
});

describe("theme var mapping: per-theme memory/destructive foregrounds", () => {
  it("maps memoryForeground / destructiveForeground when present", () => {
    const vars = themeConfigToCssVars({
      colors: {
        background: "#ffffff",
        text: "#000000",
        button: "#eeeeee",
        operator: "#047857",
        display: "#111111",
        displayText: "#ffffff",
        memory: "#00ffff",
        memoryForeground: "#000000",
        destructive: "#ff0000",
        destructiveForeground: "#000000",
      },
    } as ThemeConfigurationLike);
    expect(vars["--calc-btn-memory-fg"]).toBe("#000000");
    expect(vars["--calc-btn-destructive-fg"]).toBe("#000000");
  });

  it("falls back to white when the optional fields are absent", () => {
    const vars = themeConfigToCssVars({
      colors: {
        background: "#ffffff",
        text: "#000000",
        button: "#eeeeee",
        operator: "#047857",
        display: "#111111",
        displayText: "#ffffff",
        memory: "#b45309",
        destructive: "#dc2626",
      },
    } as ThemeConfigurationLike);
    expect(vars["--calc-btn-memory-fg"]).toBe("#ffffff");
    expect(vars["--calc-btn-destructive-fg"]).toBe("#ffffff");
  });
});
