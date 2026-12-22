// src/ts/stores.ts
// Observable stores — the jQuery replacement for React Context + hooks.
// Each store holds state, notifies subscribers on change, and exposes the
// same behavioral contracts as the v1.x hooks (documented per store).

import {
  loadConsent,
  saveConsent,
  clearConsent,
  acceptAll,
  rejectAll,
  defaultChoicesFor,
  type ConsentState,
  type ConsentChoices,
  type Regime,
  type ConsentStorage,
} from "./core/consent";
import { DEFAULT_SETTINGS } from "./core/settings-defaults";
import type { Settings } from "./core/validation";
import { themeConfigToCssVars, applyThemeVars, type ThemeConfigurationLike } from "./core/theme-vars";
import { createThemeRepo, type ThemeDto } from "./core/repo-themes";
import type { IxmiqoraDb } from "./core/db";
import {
  createSettingsRepo,
  createRecoveryRepo,
  isValidSnapshot,
  type RecoveryPayload,
} from "./core/repo-misc";
import { settingsSchema } from "./core/validation";

// ---------------------------------------------------------------------------
// Consent store (port of useConsent — the outermost provider in v1.x)
// ---------------------------------------------------------------------------

function browserStorage(): ConsentStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export interface ConsentStore {
  consent(): ConsentState | null;
  regime(): Regime;
  decided(): boolean;
  allows(c: "preferences" | "history" | "backgrounds"): boolean;
  setChoices(choices: ConsentChoices): void;
  acceptAll(): void;
  rejectAll(): void;
  reset(): void;
  /** subscribe to any consent change (banner dismissal, privacy tab edits). */
  onChange(fn: () => void): () => void;
}

export function createConsentStore(): ConsentStore {
  let state: ConsentState | null = null;
  let regime: Regime;
  let hydrated = false;
  const listeners = new Set<() => void>();

  const notify = () => listeners.forEach((fn) => fn());

  // v1.x hydrated in useEffect; v2 runs after DOMContentLoaded, so do it now.
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  const lang = navigator.language ?? "";
  const loaded = loadConsent(browserStorage(), tz, lang);
  state = loaded.state;
  regime = loaded.regime;
  hydrated = true;

  const allows = (c: "preferences" | "history" | "backgrounds"): boolean => {
    if (!state) {
      // No decision yet: opt-in regimes withhold optional storage;
      // opt-out-notice regimes proceed until an explicit choice.
      return regime.mode === "opt-out-notice" ? defaultChoicesFor(regime)[c] : false;
    }
    return state.choices[c];
  };

  return {
    consent: () => state,
    regime: () => regime,
    decided: () => hydrated && state !== null,
    allows,
    setChoices(choices) {
      state = {
        version: 1,
        decidedAt: new Date().toISOString(),
        regime: regime.id,
        regionLabel: regime.name,
        choices,
      };
      saveConsent(browserStorage(), state);
      notify();
    },
    acceptAll() {
      this.setChoices(acceptAll());
    },
    rejectAll() {
      this.setChoices(rejectAll());
    },
    reset() {
      clearConsent(browserStorage());
      state = null;
      notify();
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

// ---------------------------------------------------------------------------
// Settings store (port of useSettings — one shared instance for the app)
// ---------------------------------------------------------------------------

export interface SettingsStore {
  get(): Settings;
  loaded(): boolean;
  dirty(): boolean;
  /** Replace a section (marks dirty). */
  update<K extends keyof Settings>(section: K, value: Partial<Settings[K]>): void;
  /** Persist to DB (+ localStorage cache when consent allows). */
  save(next?: Settings): Promise<void>;
  /** Load from DB once available (localStorage cache first for instant boot). */
  refresh(): Promise<void>;
  /** Reset to defaults (erasure is NEVER consent-gated). */
  reset(): Promise<void>;
  isDirty(): boolean;
  clearDirty(): void;
  onChange(fn: (s: Settings) => void): () => void;
}

const SETTINGS_LS_KEY = "calc.settings";

export function createSettingsStore(consent: ConsentStore): SettingsStore {
  let settings: Settings = structuredClone(DEFAULT_SETTINGS);
  let isLoaded = false;
  let isDirty = false;
  const listeners = new Set<(s: Settings) => void>();

  const notify = () => listeners.forEach((fn) => fn(settings));

  const persistCache = (s: Settings) => {
    // Consent gate: only CACHE settings when the preferences category is
    // allowed (this write is a persistence surface like any other).
    if (!consent.allows("preferences")) return;
    try {
      localStorage.setItem(SETTINGS_LS_KEY, JSON.stringify(s));
    } catch {
      /* ignore */
    }
  };

  const store: SettingsStore = {
    get: () => settings,
    loaded: () => isLoaded,
    dirty: () => isDirty,
    isDirty: () => isDirty,
    clearDirty() {
      isDirty = false;
    },
    update(section, value) {
      settings = {
        ...settings,
        [section]: { ...settings[section], ...value },
      } as Settings;
      isDirty = true;
      notify();
    },
    async save(next) {
      settings = next ?? settings;
      isDirty = false;
      persistCache(settings);
      notify();
      if (!consent.allows("preferences")) return; // in-memory only this session
      if (dbForSettings) {
        try {
          createSettingsRepo(dbForSettings).save(settings);
        } catch {
          /* validation error — UI validated beforehand */
        }
      }
    },
    async refresh() {
      if (!isLoaded) {
        // instant boot from the consent-cached copy (v1.x did the same).
        // path uses — a corrupt/old-version or hand-edited cache falls back
        // to defaults instead of flowing undefined section fields into
        // app state (e.g. displayPrecision → NaN paths in formatResult).
        try {
          const cached = localStorage.getItem(SETTINGS_LS_KEY);
          if (cached) {
            const parsed = settingsSchema.safeParse(JSON.parse(cached));
            if (parsed.success) settings = parsed.data;
          }
        } catch {
          /* ignore */
        }
      }
      if (dbForSettings) {
        try {
          const stored = createSettingsRepo(dbForSettings).get();
          if (stored) settings = stored;
        } catch {
          /* keep cached */
        }
      }
      isLoaded = true;
      notify();
    },
    async reset() {
      settings = structuredClone(DEFAULT_SETTINGS);
      isDirty = false;
      notify();
      persistCache(settings);
      if (dbForSettings) createSettingsRepo(dbForSettings).reset();
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return store;
}

/** Set once the async DB boot finishes (see app.ts). */
let dbForSettings: IxmiqoraDb | null = null;
export function bindSettingsDb(db: IxmiqoraDb): void {
  dbForSettings = db;
}

// ---------------------------------------------------------------------------
// Calculator store (the reducer wrapper around reduceCalc)
// ---------------------------------------------------------------------------

import {
  reduceCalc,
  INITIAL_CALC_STATE,
  computePreview,
  type CalcState,
  type CalcAction,
  type CalcMode,
} from "./calc/state";

export interface CalcStore {
  get(): CalcState;
  dispatch(action: CalcAction): void;
  /** Live preview {value,error} | null (LcdDisplay secondary line). */
  preview(): { value: string; error: string | null } | null;
  onChange(fn: (s: CalcState) => void): () => void;
}

export function createCalcStore(settings: SettingsStore): CalcStore {
  let state: CalcState = structuredClone(INITIAL_CALC_STATE);
  const listeners = new Set<(s: CalcState) => void>();

  return {
    get: () => state,
    dispatch(action) {
      state = reduceCalc(state, action);
      listeners.forEach((fn) => fn(state));
    },
    preview() {
      const s = settings.get();
      return computePreview(state, {
        implicitMultiplication: s.behavior.implicitMultiplication,
        displayPrecision: s.behavior.displayPrecision,
        sciNotation: s.display.sciNotation,
        thousandsSeparator: s.general.thousandsSeparator,
      });
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

// ---------------------------------------------------------------------------
// Theme store (port of useThemes + theme application)
// ---------------------------------------------------------------------------

export const THEME_KEY = "calc.theme";
const THEME_VARS_KEY = "calc.theme.vars";

export interface ThemeStore {
  themes(): ThemeDto[];
  activeName(): string;
  applyTheme(name: string): void;
  /** (Re)load themes from the DB. */
  load(): void;
  onChange(fn: () => void): () => void;
}

let dbForThemes: IxmiqoraDb | null = null;
export function bindThemeDb(db: IxmiqoraDb): void {
  dbForThemes = db;
}

export function createThemeStore(consent: ConsentStore): ThemeStore {
  let themes: ThemeDto[] = [];
  let active = "";
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((fn) => fn());

  const applyToDocument = (name: string, config: ThemeConfigurationLike | null) => {
    document.documentElement.setAttribute("data-theme", name);
    const vars = config ? themeConfigToCssVars(config) : null;
    applyThemeVars(vars);
    // Consent gate: with preferences off, the theme applies for this session
    // only — nothing is written to the browser.
    if (!consent.allows("preferences")) return;
    try {
      localStorage.setItem(THEME_KEY, name);
      if (vars) localStorage.setItem(THEME_VARS_KEY, JSON.stringify(vars));
      else localStorage.removeItem(THEME_VARS_KEY);
    } catch {
      /* storage full/blocked — theme still applies for this session */
    }
  };

  const store: ThemeStore = {
    themes: () => themes,
    activeName: () => active,
    load() {
      if (!dbForThemes) return;
      try {
        const repo = createThemeRepo(dbForThemes);
        repo.ensureSeeded();
        themes = repo.list();
      } catch {
        return;
      }
      // keep the saved choice; fall back to the default; then first.
      if (!themes.some((t) => t.name === active)) {
        const def = themes.find((t) => t.isDefault) ?? themes[0];
        active = def?.name ?? "Light";
      }
      notify();
    },
    applyTheme(name) {
      active = name;
      const theme = themes.find((t) => t.name === name);
      if (themes.length > 0) {
        applyToDocument(name, theme?.configuration ?? null);
      } else if (consent.allows("preferences")) {
        try {
          localStorage.setItem(THEME_KEY, name);
        } catch {
          /* ignore */
        }
      }
      notify();
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };

  // restore saved selection (vars already applied by the inline head script).
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) active = saved;
  } catch {
    /* ignore */
  }
  return store;
}

// ---------------------------------------------------------------------------
// Recovery store (port of useRecovery — newest-wins single snapshot)
// ---------------------------------------------------------------------------

let dbForRecovery: IxmiqoraDb | null = null;
export function bindRecoveryDb(db: IxmiqoraDb): void {
  dbForRecovery = db;
}

export const RECOVERY_LS_KEY = "calc.recovery";

export function getLocalRecovery(): RecoveryPayload | null {
  try {
    const raw = localStorage.getItem(RECOVERY_LS_KEY);
    if (!raw) return null;
    // (repo-misc.getLatest) — a hostile/corrupt calc.recovery value must not
    // dispatch arbitrary payloads into the state machine.
    const parsed: unknown = JSON.parse(raw);
    return isValidSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function getDbRecovery(): RecoveryPayload | null {
  if (!dbForRecovery) return null;
  return createRecoveryRepo(dbForRecovery).getLatest();
}

export function writeRecoverySnapshot(payload: RecoveryPayload, allowPersist: boolean): void {
  if (!allowPersist) return; // consent gate — no snapshot anywhere
  try {
    localStorage.setItem(RECOVERY_LS_KEY, JSON.stringify(payload));
  } catch {
    /* ignore */
  }
  if (dbForRecovery) createRecoveryRepo(dbForRecovery).save(payload);
}

export function clearRecoverySnapshots(allowClear = true): void {
  if (!allowClear) return;
  try {
    localStorage.removeItem(RECOVERY_LS_KEY);
  } catch {
    /* ignore */
  }
  if (dbForRecovery) createRecoveryRepo(dbForRecovery).clear();
}

export type { CalcState, CalcAction, CalcMode, RecoveryPayload };
