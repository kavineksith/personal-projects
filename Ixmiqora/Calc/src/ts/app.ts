// src/ts/app.ts — application bootstrap.
//
// Boot sequence (mirrors the v1.x provider tree, outermost first):
//   1. consent      (localStorage, synchronous — gates every persistence)
//   2. settings     (defaults + cached copy instantly; DB load when ready)
//   3. calculator   (reducer-backed state machine)
//   4. shell render (header, calculator card, panels)
//   5. sql.js DB    (async: themes seed, recovery restore, settings load)
//   6. keyboard, tooltips, service worker, online indicator
//
// Recovery (INT-01): newest snapshot wins — the localStorage copy and the DB
// snapshot are compared by their shared updatedAt ISO timestamp.
// Legacy migration (INT-05 remnant): a v1.x offline history queue in
// localStorage is imported into the local database once, then cleared.

import { IxmiqoraDb } from "./core/db";
import { createBrowserStorage } from "./core/persist-browser";
import { createThemeRepo, type ThemeDto } from "./core/repo-themes";
import { createHistoryRepo, createImageRepo } from "./core/repo-history-misc";
import { type CalculatorMode } from "./core/validation";
import { applyBehaviorSettings } from "../../engine/precision/decimal-config";
import {
  createConsentStore,
  createSettingsStore,
  createCalcStore,
  createThemeStore,
  bindSettingsDb,
  bindThemeDb,
  bindRecoveryDb,
  getLocalRecovery,
  getDbRecovery,
} from "./stores";
import { createAudio } from "./audio";
import { initKeyboard } from "./keyboard";
import { initToasts, toast } from "./ui/toasts";
import { initTooltips } from "./ui/tooltips";
import { renderCalculator, type Mode } from "./ui/calculator";
import { openHistorySheet } from "./ui/history";
import { openSettings, type CategoryId } from "./ui/settings-ui";
import { renderThemePicker } from "./ui/themes-ui";
import { renderConsentBanner } from "./ui/consent-banner";
import { applyBackgroundImage } from "./ui/background";

let db: IxmiqoraDb | null = null;
export const getDb = () => db;

function createImageRepoOrNull() {
  return db ? createImageRepo(db) : null;
}

function animate(targets: HTMLElement | HTMLElement[], props: Record<string, unknown>) {
  // anime.js (vendored v3 UMD global)
  if (typeof anime === "function") {
    anime({ targets, ...props });
  }
}

function reducedMotion(): boolean {
  return (
    document.documentElement.getAttribute("data-reduce-motion") === "true" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

$(() => {
  // ---- year in the footer ----
  $("#footer-year").text(String(new Date().getFullYear()));

  // ---- stores (order matters: consent -> settings -> calc -> themes) ----
  const consent = createConsentStore();
  const settings = createSettingsStore(consent);
  const calc = createCalcStore(settings);
  const themes = createThemeStore(consent);
  const audio = createAudio(() => settings.get().audio);

  const announce = (message: string) => {
    $("#live-region").text(message);
  };

  // ---- toasts + tooltips ----
  initToasts($("#toast-host"));
  initTooltips($("#tooltip"));

  // ---- shell ----
  const themePickerRoot = $("#theme-picker-root");
  renderThemePicker(themePickerRoot, themes, consent);

  const openSettingsDialog = (tab?: CategoryId) => openSettings(
    {
      db: getDb,
      settings,
      consent,
      themes,
      calc,
      audio,
      onDataPurged: () => applyBackgroundImage(getDb()),
    },
    tab ?? "general",
  );

  const openHistoryPanel = () => {
    if (!db) {
      toast.error("Database is still starting — try again in a moment");
      return;
    }
    openHistorySheet({ db: getDb, calc, settings });
  };

  $("#btn-open-history").on("click", openHistoryPanel);
  $("#btn-open-settings").on("click", () => openSettingsDialog());

  // v1.1.0: the consent banner's "Learn more" opens the Privacy tab.
  window.addEventListener("ixmiqora:open-settings", () => openSettingsDialog("privacy"));
  renderConsentBanner($("#consent-root"), consent, (tab) => openSettingsDialog(tab));

  // ---- online / offline indicator ----
  const updateOnline = () => {
    const badge = $("#online-badge");
    const online = navigator.onLine;
    badge
      .toggleClass("online-badge--online", online)
      .toggleClass("online-badge--offline", !online)
      .attr("aria-label", online ? "Online" : "Offline");
    $("#online-badge-text").text(online ? "Online" : "Offline");
    badge.find("i")
      .toggleClass("bi-wifi", online)
      .toggleClass("bi-wifi-off", !online);
  };
  window.addEventListener("online", updateOnline);
  window.addEventListener("offline", updateOnline);
  updateOnline();

  // ---- calculator ----
  renderCalculator($("#calculator-root"), {
    calc,
    settings,
    consent,
    audio,
    db: getDb,
    announce,
    animate,
    reducedMotion,
  });

  // ---- keyboard shortcuts (v1.x keys + v2.0 app keys) ----
  initKeyboard(calc, {
    openHistory: openHistoryPanel,
    openSettings: (tab) => openSettingsDialog((tab as CategoryId) ?? "general"),
    focusThemePicker: () => themePickerRoot.find("button").first().trigger("focus"),
    setMode: (mode: Mode) => calc.dispatch({ type: "SET_MODE", mode }),
  });

  // ---- settings -> engine + display ----
  const applySettings = () => {
    const s = settings.get();
    calc.dispatch({ type: "SET_ANGLE", unit: s.general.angleUnit });
    calc.dispatch({
      type: "SYNC_ENGINE_OPTS",
      opts: {
        implicitMultiplication: s.behavior.implicitMultiplication,
        repeatedEquals: s.behavior.repeatedEquals,
        displayPrecision: s.behavior.displayPrecision,
        sciNotation: s.display.sciNotation,
        thousandsSeparator: s.general.thousandsSeparator,
      },
    });
    applyBehaviorSettings(s.behavior.roundingMode);
  };
  settings.onChange(applySettings);
  applySettings();

  // ---- database boot (sql.js, persisted to IndexedDB) ----
  void (async () => {
    if (typeof initSqlJs !== "function") {
      toast.error("The database engine failed to load — the calculator still works.");
      return;
    }
    try {
      const storage = createBrowserStorage((tier) => {
        if (tier === "memory") {
          toast.error(
            "Storage is unavailable (private mode?) — data will only last this session.",
          );
        }
      });
      const instance = new IxmiqoraDb(storage, {
        onCorruptStore: () =>
          toast.error("The stored database was corrupt — a fresh one was created."),
      });
      await instance.init(await initSqlJs({ locateFile: (f) => `/vendor/sql.js/${f}` }));
      db = instance;
      bindSettingsDb(db);
      bindThemeDb(db);
      bindRecoveryDb(db);

      // Defect fix: the Privacy tab's "Export all data (JSON)" reads
      // window.__exportThemes (settings-ui.ts) — it was never defined, so
      // the payload always carried themes: []. Define it here, next to the
      // DB bind it depends on, returning the same ThemeDto[] the theme
      // repository's exportAll() produces.
      (window as unknown as { __exportThemes?: () => ThemeDto[] }).__exportThemes =
        () => {
          try {
            return createThemeRepo(db!).exportAll();
          } catch {
            return [];
          }
        };

      // themes: seed built-ins, list, and apply the persisted/default choice
      themes.load();
      if (!themes.themes().some((t) => t.name === themes.activeName())) {
        themes.applyTheme(themes.activeName() || "Light");
      } else {
        themes.applyTheme(themes.activeName());
      }

      // settings: DB is the source of truth once available
      await settings.refresh();
      applySettings();

      // recovery: newest snapshot wins (INT-01)
      const local = getLocalRecovery();
      const fromDb = getDbRecovery();
      const ts = (p: { updatedAt?: string } | null) =>
        p?.updatedAt ? (Number.isNaN(Date.parse(p.updatedAt)) ? 0 : Date.parse(p.updatedAt)) : 0;
      let winner: typeof local | typeof fromDb = null;
      if (local && ts(local) >= ts(fromDb)) winner = local;
      else if (fromDb) winner = fromDb;
      if (winner) {
        calc.dispatch({
          type: "LOAD_EXPRESSION",
          expression: winner.expression,
          result: winner.result,
        });
        if (
          winner.mode === "scientific" ||
          winner.mode === "advanced" ||
          winner.mode === "standard"
        ) {
          calc.dispatch({ type: "SET_MODE", mode: winner.mode });
        }
        if (winner.angleUnit === "deg" || winner.angleUnit === "rad") {
          calc.dispatch({ type: "SET_ANGLE", unit: winner.angleUnit });
        }
        // INT-01 fix: memory is part of the snapshot — restore it.
        const mem = winner.memory?.M ?? "0";
        if (mem && mem !== "0") calc.dispatch({ type: "SET_MEMORY", value: mem });
      }

      // legacy v1.x offline queue migration (one time, then cleared)
      try {
        const raw = localStorage.getItem("calc.history.queue");
        if (raw) {
          const queue = JSON.parse(raw) as Array<{
            expression: string;
            mode: string;
            angleUnit: string;
          }>;
          if (Array.isArray(queue) && queue.length > 0 && consent.allows("history")) {
            const repo = createHistoryRepo(db);
            for (const item of queue) {
              if (typeof item?.expression !== "string") continue;
              // L-7 fix: validate the mode against the known union instead
              // of casting blindly — a crafted queue entry must not write a
              // non-enum mode string into history rows.
              const mode: CalculatorMode =
                item.mode === "scientific" || item.mode === "advanced"
                  ? item.mode
                  : "standard";
              const angleUnit =
                item.angleUnit === "deg" || item.angleUnit === "rad"
                  ? item.angleUnit
                  : "rad";
              repo.evaluateAndStore(item.expression, mode, angleUnit);
            }
          }
          localStorage.removeItem("calc.history.queue");
        }
      } catch {
        /* corrupt queue — drop it */
      }

      // background image (v1.1.0: uploads finally display)
      applyBackgroundImage(db);

      // flush the database when leaving the page
      window.addEventListener("pagehide", () => void db?.flush());
    } catch (e) {
      toast.error("The local database failed to start — running without persistence.");
      console.error(e);
    }
  })();

  // ---- service worker (offline shell) ----
  if ("serviceWorker" in navigator) {
    const registerSw = () => {
      navigator.serviceWorker.register("/sw.js").then((reg) => {
        // A new worker is waiting to activate. Tell it to skip waiting so it
        // takes control immediately (which then fires controllerchange below).
        reg.waiting?.postMessage("SKIP_WAITING");
        reg.addEventListener("updatefound", () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && reg.waiting) {
              reg.waiting.postMessage("SKIP_WAITING");
            }
          });
        });
      }).catch(() => {
        // SW registration is best-effort; ignore failures.
      });
    };
    // When a new worker takes control (after skipWaiting), reload once so the
    // user immediately sees the freshly cached CSS/JS — no second manual
    // reload needed. Guarded so it only fires for an actual controller swap,
    // not the very first install (where there is no previous controller).
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    });
    // register immediately when the page already finished loading (late
    // boot), otherwise on the load event.
    if (document.readyState === "complete") registerSw();
    else window.addEventListener("load", registerSw);
  }
});
