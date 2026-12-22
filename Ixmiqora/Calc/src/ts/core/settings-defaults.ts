// src/lib/settings-defaults.ts
// Plain, zod-free default settings values.
//
// BUGFIX (CSP / console error): this used to live in lib/validation/settings.ts
// and was computed with `schema.parse({})` at module load. The client hook
// useSettings value-imports DEFAULT_SETTINGS, which dragged the entire zod
// runtime into the browser bundle. Zod 4 probes JIT support at startup with
// `new Function("")` — blocked by our Content-Security-Policy
// (script-src 'self' 'unsafe-inline', no 'unsafe-eval'), which logged a CSP
// violation in the console on every page load (visible in Firefox as
// "Content-Security-Policy: The page's settings blocked a JavaScript eval").
//
// Defaults are now plain literals in this zod-free module; the schema module
// re-exports them, and `settingsSchema.parse({})` must stay deep-equal to
// DEFAULT_SETTINGS — enforced by the regression test in
// src/engine/__tests__/theme-shape.test.ts. Only import TYPES from
// lib/validation/settings.ts here (type imports are erased at build time and
// do not pull zod into the client graph).

import type { Settings } from "./validation";

export const DEFAULT_SETTINGS: Settings = {
  general: {
    angleUnit: "deg",
    defaultMode: "standard",
    thousandsSeparator: true,
    autoSaveHistory: true,
  },
  behavior: {
    repeatedEquals: true,
    implicitMultiplication: true,
    roundingMode: "ROUND_HALF_UP",
    displayPrecision: 12,
  },
  display: {
    appearance: "modern-digital",
    showExpressionLine: true,
    showPreviousResult: false,
    showTimestamp: false,
    sciNotation: "auto",
    // Global UI opacity knob (0.2–1). Multiplies the active theme's own
    // transparency on the calculator surface — pairs with the Transparent
    // theme for a fully see-through calculator.
    uiOpacity: 1,
  },
  audio: {
    enabled: true,
    volume: 0.5,
    clickSounds: true,
    errorSounds: true,
    resultSounds: false,
    ttsEnabled: false,
    ttsVoice: "",
    ttsRate: 1,
    ttsVolume: 1,
    ttsLanguage: "en-US",
  },
  accessibility: {
    reducedMotion: false,
    highContrast: false,
    largeText: false,
    announceResults: true,
  },
  privacy: {
    saveHistory: true,
    shareUsageAnalytics: false,
  },
};
