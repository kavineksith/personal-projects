// src/lib/theme-vars.ts
// INT-03 fix (Link 3): maps a theme configuration object from the API to the
// CSS custom properties the calculator UI consumes, and applies them to the
// document root. This is the ONLY place themes become pixels — built-in and
// custom themes follow the exact same path, so a custom theme finally renders.
//
// BUGFIX (theme crash): this function used to read config.colors.background
// (and every other field) unguarded. Any theme whose configuration was
// missing/partial (legacy rows, hand-edited DBs, older app versions) crashed
// React rendering with "Cannot read properties of undefined (reading
// 'background')" and left a blank page. Every field now has a fallback that
// mirrors the schema defaults in lib/validation/theme.ts, so a malformed
// theme degrades gracefully instead of taking the app down.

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

/**
 * What the API may hand us. All parts are optional: `configuration` can be
 * null on the wire (API-18 DTO) and older releases wrote rows whose
 * configuration was missing or partial — the renderer must survive all of it.
 */
export interface ThemeConfigurationLike {
  colors?: Partial<ThemeColors>;
  sizing?: Partial<ThemeSizing>;
  fonts?: Partial<ThemeFonts>;
}

// Fallbacks mirror the zod schema defaults in lib/validation/theme.ts.
const FALLBACK_COLORS = {
  primary: "#10b981",
  secondary: "#e2e8f0",
  background: "#f8fafc",
  button: "#ffffff",
  buttonHover: "#f1f5f9",
  operator: "#047857",
  operatorForeground: "#ffffff",
  // WCAG AA with the white foregrounds hard-coded below: 5.02:1 / 4.83:1.
  memory: "#b45309",
  destructive: "#dc2626",
  display: "#0f172a",
  displayText: "#e2e8f0",
  text: "#0f172a",
  border: "#e2e8f0",
} as const;

const FALLBACK_SIZING = {
  cornerRadius: 12,
  buttonSize: 56,
  displaySize: 32,
  fontSize: 14,
  iconSize: 16,
  spacing: 8,
  blur: 0,
  transparency: 1,
  shadow: "0 4px 12px rgba(0,0,0,0.15)",
} as const;

const FALLBACK_FONTS = {
  fontFamily: "'Inter', system-ui, sans-serif",
  fontWeight: 400,
  displayFontFamily: "'JetBrains Mono', monospace",
} as const;

/** Config -> CSS custom property map (the single rendering contract). */
export function themeConfigToCssVars(config: ThemeConfigurationLike | null | undefined): Record<string, string> {
  const c: Partial<ThemeColors> = config?.colors ?? {};
  const s: Partial<ThemeSizing> = config?.sizing ?? {};
  const f: Partial<ThemeFonts> = config?.fonts ?? {};
  const vars: Record<string, string> = {
    "--calc-bg": c.background ?? FALLBACK_COLORS.background,
    "--calc-surface": c.button ?? FALLBACK_COLORS.button,
    // Base button background uses the theme's button color (e.g. #ffffff in
    // Light); the dedicated hover variable below carries buttonHover.
    "--calc-btn": c.button ?? FALLBACK_COLORS.button,
    // Hover background for number/function keys. Falls back to a slightly
    // darkened button tint when the theme did not specify buttonHover.
    "--calc-btn-hover": c.buttonHover ?? FALLBACK_COLORS.buttonHover,
    "--calc-btn-operator": c.operator ?? FALLBACK_COLORS.operator,
    "--calc-btn-operator-fg": c.operatorForeground ?? FALLBACK_COLORS.operatorForeground,
    "--calc-btn-function": c.secondary ?? FALLBACK_COLORS.secondary,
    "--calc-btn-memory": c.memory ?? FALLBACK_COLORS.memory,
    "--calc-btn-memory-fg": c.memoryForeground ?? "#ffffff",
    "--calc-btn-destructive": c.destructive ?? FALLBACK_COLORS.destructive,
    "--calc-btn-destructive-fg": c.destructiveForeground ?? "#ffffff",
    "--calc-display-bg": c.display ?? FALLBACK_COLORS.display,
    "--calc-display-fg": c.displayText ?? FALLBACK_COLORS.displayText,
    "--calc-text": c.text ?? FALLBACK_COLORS.text,
    "--calc-accent": c.primary ?? FALLBACK_COLORS.primary,
    "--calc-accent-fg": c.operatorForeground ?? FALLBACK_COLORS.operatorForeground,
    "--calc-border": c.border ?? FALLBACK_COLORS.border,
    "--calc-radius": `${s.cornerRadius ?? FALLBACK_SIZING.cornerRadius}px`,
    "--calc-blur": `${s.blur ?? FALLBACK_SIZING.blur}px`,
    "--calc-transparency": String(s.transparency ?? FALLBACK_SIZING.transparency),
    "--calc-font": f.fontFamily ?? FALLBACK_FONTS.fontFamily,
    "--calc-display-font": f.displayFontFamily ?? FALLBACK_FONTS.displayFontFamily,
    "--calc-shadow": s.shadow ?? FALLBACK_SIZING.shadow,
  };
  return vars;
}

/** Apply (or clear) theme CSS variables on the document root. */
export function applyThemeVars(vars: Record<string, string> | null): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  // remove previously applied theme vars
  for (const name of Array.from(root.style)) {
    if (name.startsWith("--calc-")) root.style.removeProperty(name);
  }
  if (!vars) return;
  for (const [name, value] of Object.entries(vars)) {
    root.style.setProperty(name, value);
  }
}
