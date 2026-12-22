// src/lib/__tests__/consent.test.ts
// Unit tests for the consent engine (v1.1.0).

import { describe, it, expect } from "vitest";
import {
  detectRegime,
  defaultChoicesFor,
  loadConsent,
  saveConsent,
  clearConsent,
  acceptAll,
  rejectAll,
  CONSENT_STORAGE_KEY,
  type ConsentStorage,
} from "../../src/ts/core/consent";

function memoryStorage(): ConsentStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

describe("detectRegime", () => {
  it("maps EU timezones to gdpr-eu (opt-in)", () => {
    expect(detectRegime("Europe/Berlin", "en-US").id).toBe("gdpr-eu");
    expect(detectRegime("Europe/Paris", "fr-FR").id).toBe("gdpr-eu");
  });
  it("maps London to gdpr-uk, not gdpr-eu", () => {
    expect(detectRegime("Europe/London", "en-GB").id).toBe("gdpr-uk");
  });
  it("maps Brazil via timezone and via pt-BR language", () => {
    expect(detectRegime("America/Sao_Paulo", "pt-BR").id).toBe("lgpd-br");
    expect(detectRegime("America/Chicago", "pt-BR").id).toBe("lgpd-br");
  });
  it("a pt-BR speaker in Lisbon is GDPR, not LGPD (timezone wins)", () => {
    expect(detectRegime("Europe/Lisbon", "pt-BR").id).toBe("gdpr-eu");
  });
  it("maps US Pacific to ccpa-us (opt-out notice)", () => {
    expect(detectRegime("America/Los_Angeles", "en-US").id).toBe("ccpa-us");
    expect(detectRegime("America/Los_Angeles", "en-US").mode).toBe("opt-out-notice");
  });
  it("maps Japan via timezone, China via timezone and language", () => {
    expect(detectRegime("Asia/Tokyo", "en-US").id).toBe("apppi-jp");
    expect(detectRegime("Asia/Shanghai", "zh-CN").id).toBe("pipl-cn");
    expect(detectRegime("America/Chicago", "zh-CN").id).toBe("pipl-cn");
  });
  it("maps Canada, Australia, Switzerland", () => {
    expect(detectRegime("America/Toronto", "en-CA").id).toBe("pipeda-ca");
    expect(detectRegime("Australia/Sydney", "en-AU").id).toBe("privacy-act-au");
    expect(detectRegime("Europe/Zurich", "de-CH").id).toBe("nlo-ch");
  });
  it("falls back to Europe/ prefix → gdpr-eu for unmapped European zones", () => {
    expect(detectRegime("Europe/Paris", "en-US").id).toBe("gdpr-eu");
  });
  it("unknown regions default to the strictest (opt-in)", () => {
    const r = detectRegime("Indian/Antananarivo", "mg-MG");
    expect(r.id).toBe("general-strict");
    expect(r.mode).toBe("opt-in");
  });
});

describe("defaultChoicesFor", () => {
  it("opt-in regimes: everything optional off", () => {
    expect(defaultChoicesFor(detectRegime("Europe/Berlin", "de-DE"))).toEqual({
      preferences: false,
      history: false,
      backgrounds: false,
    });
  });
  it("opt-out-notice regimes: optional storage on until reversed", () => {
    expect(defaultChoicesFor(detectRegime("America/Los_Angeles", "en-US"))).toEqual({
      preferences: true,
      history: true,
      backgrounds: true,
    });
  });
});

describe("acceptAll / rejectAll", () => {
  it("acceptAll is all-true", () => {
    expect(acceptAll()).toEqual({
      preferences: true,
      history: true,
      backgrounds: true,
    });
  });
  it("rejectAll is all-false", () => {
    expect(rejectAll()).toEqual({
      preferences: false,
      history: false,
      backgrounds: false,
    });
  });
});

describe("loadConsent / saveConsent round-trip", () => {
  it("round-trips a decision and re-derives the current regime", () => {
    const s = memoryStorage();
    const now = new Date().toISOString();
    saveConsent(s, {
      version: 1,
      decidedAt: now,
      regime: "gdpr-eu",
      regionLabel: "European Union (GDPR)",
      choices: { preferences: true, history: false, backgrounds: false },
    });
    const { state, regime } = loadConsent(s, "Europe/Berlin", "de-DE");
    expect(regime.id).toBe("gdpr-eu");
    expect(state).not.toBeNull();
    expect(state?.choices.preferences).toBe(true);
    expect(state?.choices.history).toBe(false);
    expect(state?.decidedAt).toBe(now);
  });
  it("returns null state for empty storage", () => {
    const s = memoryStorage();
    const { state } = loadConsent(s, "Europe/Berlin", "de-DE");
    expect(state).toBeNull();
  });
  it("treats corrupt records as undecided", () => {
    const s = memoryStorage();
    s.map.set(CONSENT_STORAGE_KEY, "{not json");
    const { state } = loadConsent(s, "Europe/Berlin", "de-DE");
    expect(state).toBeNull();
  });
  it("treats wrong-version / malformed records as undecided", () => {
    const s = memoryStorage();
    s.map.set(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ version: 2, decidedAt: "x", choices: "nope" }),
    );
    const { state } = loadConsent(s, "Europe/Berlin", "de-DE");
    expect(state).toBeNull();
  });
  it("null storage behaves as undecided (private mode)", () => {
    const { state, regime } = loadConsent(null, "Europe/Berlin", "de-DE");
    expect(state).toBeNull();
    expect(regime.id).toBe("gdpr-eu");
  });
});

describe("clearConsent", () => {
  it("removes the record", () => {
    const s = memoryStorage();
    saveConsent(s, {
      version: 1,
      decidedAt: new Date().toISOString(),
      regime: "gdpr-eu",
      regionLabel: "European Union (GDPR)",
      choices: rejectAll(),
    });
    expect(s.map.has(CONSENT_STORAGE_KEY)).toBe(true);
    clearConsent(s);
    expect(s.map.has(CONSENT_STORAGE_KEY)).toBe(false);
  });
});
