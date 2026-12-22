// src/lib/consent.ts
// Consent engine for Ixmiqora's privacy model (v1.1.0).
//
// DESIGN — honest by architecture:
// Ixmiqora is a LOCAL application. The server binds to 127.0.0.1 only, the app
// makes no third-party requests, and no data ever leaves the user's machine.
// There are no advertising or analytics cookies. What CAN be stored is:
//   a) preferences (settings, theme choice)      -> localStorage + SQLite
//   b) calculation history + recovery snapshots  -> localStorage + SQLite
//   c) uploaded background images                -> disk (STORAGE_DIR/uploads)
// The consent system gates exactly these three optional persistence surfaces.
// "Essential" (the service worker cache and security headers) is not a choice:
// it is required for the installed app to function and stores no user content.
//
// REGIME AWARENESS:
// The banner obeys the strictest rules of the user's detected regime. Region
// is derived OFFLINE from the browser timezone + language (no GeoIP service,
// no external calls). Unknown regions default to the strictest (opt-in) rule.

export type ConsentCategory = "essential" | "preferences" | "history" | "backgrounds";

export interface ConsentChoices {
  preferences: boolean;
  history: boolean;
  backgrounds: boolean;
}

export interface ConsentState {
  version: 1;
  decidedAt: string; // ISO timestamp
  regime: RegimeId;
  regionLabel: string;
  choices: ConsentChoices;
}

export const CONSENT_STORAGE_KEY = "calc.consent.v1";

/** The one category that is always on and never shown as a choice. */
export const ESSENTIAL_CATEGORY: ConsentCategory = "essential";

export type RegimeId =
  | "gdpr-eu"
  | "gdpr-uk"
  | "ccpa-us"
  | "lgpd-br"
  | "pipeda-ca"
  | "apppi-jp"
  | "pipl-cn"
  | "privacy-act-au"
  | "nlo-ch"
  | "general-strict";

export interface Regime {
  id: RegimeId;
  name: string;
  /** Short user-facing description of the governing law. */
  law: string;
  /** opt-in: optional storage needs explicit consent BEFORE it is written.
   *  opt-out-notice: a clear notice is shown; storage may proceed until the
   *  user opts out (still nothing leaves the device). */
  mode: "opt-in" | "opt-out-notice";
  /** User-facing summary of rights under this regime. */
  rights: string[];
  /** Timezones (prefix match) that map to this regime. */
  timezones: string[];
  /** navigator.language prefixes that map to this regime. */
  languages: string[];
}

export const REGIMES: Record<RegimeId, Regime> = {
  "gdpr-eu": {
    id: "gdpr-eu",
    name: "European Union (GDPR)",
    law: "EU General Data Protection Regulation 2016/679 (GDPR) + ePrivacy Directive 2002/58/EC",
    mode: "opt-in",
    rights: [
      "Access — export everything the app stores about you (Settings → Privacy & Security → Export all data).",
      "Rectification — edit or re-import your exported data at any time.",
      "Erasure — delete all stored data in one action (Delete all my data).",
      "Restriction / objection — switch off any storage category; the app keeps working.",
      "Portability — machine-readable JSON export.",
      "Withdraw consent — change or reset your choices at any time; equal-effort Accept / Reject.",
    ],
    timezones: [
      "Europe/Vienna", "Europe/Brussels", "Europe/Sofia", "Europe/Zagreb", "Europe/Prague",
      "Europe/Copenhagen", "Europe/Tallinn", "Europe/Finland/Helsinki", "Europe/Paris",
      "Europe/Berlin", "Europe/Athens", "Europe/Budapest", "Europe/Dublin", "Europe/Rome",
      "Europe/Riga", "Europe/Vilnius", "Europe/Luxembourg", "Europe/Malta", "Europe/Amsterdam",
      "Europe/Warsaw", "Europe/Lisbon", "Europe/Bucharest", "Europe/Madrid", "Europe/Stockholm",
      "Arctic/Longyearbyen",
    ],
    languages: [],
  },
  "gdpr-uk": {
    id: "gdpr-uk",
    name: "United Kingdom (UK GDPR)",
    law: "Data Protection Act 2018 + UK GDPR",
    mode: "opt-in",
    rights: [
      "Access, rectification, erasure and portability — one click each in Settings → Privacy & Security.",
      "Restrict or object to any storage category at any time.",
      "Withdraw consent with equal effort to granting it (Reject all is as prominent as Accept all).",
    ],
    timezones: ["Europe/London", "Europe/Belfast", "Europe/Gibraltar"],
    languages: [],
  },
  "ccpa-us": {
    id: "ccpa-us",
    name: "United States (California)",
    law: "California Consumer Privacy Act as amended by the CPRA",
    mode: "opt-out-notice",
    rights: [
      "Know — the full data inventory is listed below and in Settings → Privacy & Security.",
      "Delete — Delete all my data removes every stored item.",
      "Correct — edit or re-import exported data.",
      "Opt out — every storage category can be switched off permanently.",
      "Non-discrimination — the calculator works identically with every choice.",
      "No sale / no sharing — Ixmiqora never sells or transmits personal data; there is nothing to opt out of.",
    ],
    timezones: ["America/Los_Angeles", "America/Tijuana"],
    languages: [],
  },
  "lgpd-br": {
    id: "lgpd-br",
    name: "Brazil",
    law: "Lei Geral de Proteção de Dados (LGPD), Law 13.709/2018",
    mode: "opt-in",
    rights: [
      "Confirmação e acesso — export everything stored (Settings → Privacy & Security).",
      "Correção, anonimização ou eliminação de dados — one click each.",
      "Portabilidade — JSON export.",
      "Revogação do consentimento — change your choices at any time.",
    ],
    timezones: ["America/Sao_Paulo", "America/Fortaleza", "America/Recife", "America/Bahia", "America/Manaus", "America/Cuiaba", "America/Belem", "America/Porto_Velho"],
    languages: ["pt-BR", "pt"],
  },
  "pipeda-ca": {
    id: "pipeda-ca",
    name: "Canada",
    law: "Personal Information Protection and Electronic Documents Act (PIPEDA)",
    mode: "opt-out-notice",
    rights: [
      "Access and correct your information — export and edit via Settings.",
      "Withdraw consent for any storage category at any time.",
      "Challenge compliance — the complete data inventory is documented in-app.",
    ],
    timezones: ["America/Toronto", "America/Vancouver", "America/Edmonton", "America/Winnipeg", "America/Halifax", "America/St_Johns", "America/Regina"],
    languages: [],
  },
  "apppi-jp": {
    id: "apppi-jp",
    name: "Japan",
    law: "Act on the Protection of Personal Information (APPI)",
    mode: "opt-out-notice",
    rights: [
      "Disclosure of retained data — the in-app inventory lists everything stored.",
      "Correction or suspension of use — switch any category off at any time.",
      "Erasure — Delete all my data, in one action.",
    ],
    timezones: ["Asia/Tokyo"],
    languages: ["ja"],
  },
  "pipl-cn": {
    id: "pipl-cn",
    name: "China",
    law: "Personal Information Protection Law (PIPL)",
    mode: "opt-in",
    rights: [
      "查阅、复制 — export everything stored (JSON).",
      "更正、删除 — one click each in Settings → Privacy & Security.",
      "撤回同意 — withdraw consent for any category at any time.",
      "解释说明 — the banner and settings page explain every purpose.",
    ],
    timezones: ["Asia/Shanghai", "Asia/Urumqi"],
    languages: ["zh-CN", "zh"],
  },
  "privacy-act-au": {
    id: "privacy-act-au",
    name: "Australia",
    law: "Privacy Act 1988 (Australian Privacy Principles)",
    mode: "opt-out-notice",
    rights: [
      "Access and correct your information — export and edit via Settings.",
      "Withdraw consent for any optional storage category.",
      "Delete everything — one action.",
    ],
    timezones: ["Australia/Sydney", "Australia/Melbourne", "Australia/Brisbane", "Australia/Adelaide", "Australia/Perth", "Australia/Hobart", "Australia/Darwin"],
    languages: [],
  },
  "nlo-ch": {
    id: "nlo-ch",
    name: "Switzerland",
    law: "Federal Act on Data Protection (nLPD/DPO, rev. 2023)",
    mode: "opt-in",
    rights: [
      "Access, rectification and erasure — one click each in Settings.",
      "Withdraw consent at any time; the app keeps working.",
    ],
    timezones: ["Europe/Zurich", "Europe/Busingen"],
    languages: [],
  },
  "general-strict": {
    id: "general-strict",
    name: "Other regions",
    law: "Strictest-common-denominator policy (treated as opt-in)",
    mode: "opt-in",
    rights: [
      "Export, correct or delete everything stored — one click each in Settings → Privacy & Security.",
      "Withdraw consent for any storage category at any time.",
      "No data ever leaves your device, regardless of region.",
    ],
    timezones: [],
    languages: [],
  },
};

export function detectRegime(timezone: string, language: string): Regime {
  const tz = (timezone || "").toLowerCase();
  const lang = (language || "").toLowerCase();
  for (const r of Object.values(REGIMES)) {
    if (r.timezones.some((t) => tz === t.toLowerCase())) return r;
  }
  // Order matters: language checks after exact timezone hits.
  for (const r of Object.values(REGIMES)) {
    if (r.languages.some((l) => lang === l || lang.startsWith(l + "-"))) {
      // Only language-based regimes can be reached this way; a pt speaker in
      // Lisbon is GDPR, not LGPD — so require the language to be a strong
      // signal ONLY for regimes whose languages list is non-empty.
      return r;
    }
  }
  // Broad prefixes as a fallback (e.g. Europe/Paris variants).
  if (tz.startsWith("europe/")) {
    return tz.startsWith("europe/london") || tz.startsWith("europe/belfast")
      ? REGIMES["gdpr-uk"]
      : REGIMES["gdpr-eu"];
  }
  return REGIMES["general-strict"];
}

export function defaultChoicesFor(regime: Regime): ConsentChoices {
  // opt-in regimes: nothing optional is stored until the user says yes.
  // opt-out-notice regimes: storage proceeds (a clear notice is shown and can
  // be reversed at any time) — this mirrors e.g. CCPA's notice model.
  if (regime.mode === "opt-in") {
    return { preferences: false, history: false, backgrounds: false };
  }
  return { preferences: true, history: true, backgrounds: true };
}

export interface ConsentStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function loadConsent(
  storage: ConsentStorage | null,
  timezone: string,
  language: string,
): { state: ConsentState | null; regime: Regime } {
  const regime = detectRegime(timezone, language);
  if (!storage) return { state: null, regime };
  try {
    const raw = storage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return { state: null, regime };
    const parsed = JSON.parse(raw) as ConsentState;
    if (
      parsed &&
      parsed.version === 1 &&
      typeof parsed.decidedAt === "string" &&
      parsed.choices &&
      typeof parsed.choices.preferences === "boolean" &&
      typeof parsed.choices.history === "boolean" &&
      typeof parsed.choices.backgrounds === "boolean"
    ) {
      // Regime is re-derived on every load so a user who travels (or whose
      // system locale changes) gets the current regime's protections shown.
      return { state: { ...parsed, regime: regime.id, regionLabel: regime.name }, regime };
    }
  } catch {
    /* corrupt record — treat as undecided */
  }
  return { state: null, regime };
}

export function saveConsent(
  storage: ConsentStorage | null,
  state: ConsentState,
): void {
  if (!storage) return;
  try {
    storage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable (private mode) — consent works in-memory only */
  }
}

export function clearConsent(storage: ConsentStorage | null): void {
  if (!storage) return;
  try {
    storage.removeItem(CONSENT_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function acceptAll(): ConsentChoices {
  return { preferences: true, history: true, backgrounds: true };
}

export function rejectAll(): ConsentChoices {
  return { preferences: false, history: false, backgrounds: false };
}
