// src/ts/ui/settings-ui.ts
// The Settings dialog — port of SettingsDialog.tsx + all 13 category
// components. Sidebar categories, dirty tracking, Save/Cancel/Reset-all,
// and the deep-link support the consent banner uses ("Learn more" opens the
// Privacy & Security tab).

import {
  button,
  icon,
  esc,
  switchEl,
  sliderEl,
  inputEl,
  labelEl,
  settingRow,
  fieldEl,
  sectionTitle,
  infoList,
  separator,
} from "./components";
import { openModal, type DialogHandle } from "./dialog";
import { createSelect } from "./select";
import { createTabs } from "./tabs";
import { createAccordion } from "./accordion";
import type { Settings, SettingsKey } from "../core/validation";
import type { IxmiqoraDb } from "../core/db";
import type { SettingsStore, ConsentStore, ThemeStore, CalcStore } from "../stores";
import { createHistoryRepo } from "../core/repo-history";
import {
  createImageRepo,
  createRecoveryRepo,
  purgeAllData,
  type StoredImage,
} from "../core/repo-misc";
import {
  historyImportSchema,
  MAX_IMAGE_COUNT,
  MAX_IMPORT_FILE_BYTES,
  MAX_TOTAL_STORAGE_BYTES,
} from "../core/validation";
import { SHORTCUTS } from "../keyboard";
import {
  APP_NAME,
  APP_VERSION,
  IXMIQORA_LICENSE,
  NOTICES_DISCLAIMER,
  NOT_USED_LIST,
  SYSTEM_COMPONENTS,
  THIRD_PARTY_GROUPS,
  PROJECT_DOCS,
} from "../core/notices";
import { toast } from "./toasts";
import { renderThemesCategory } from "./themes-ui";
import type { AudioController } from "../audio";
import { LS_KEYS } from "../privacy-keys";
import { applyBackgroundImage } from "./background";

export type CategoryId =
  | "general"
  | "behavior"
  | "display"
  | "themes"
  | "backgrounds"
  | "audio"
  | "accessibility"
  | "history"
  | "recovery"
  | "shortcuts"
  | "privacy"
  | "importexport"
  | "about";

const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: "general", label: "General" },
  { id: "behavior", label: "Calculator Behavior" },
  { id: "display", label: "Display" },
  { id: "themes", label: "Themes" },
  { id: "backgrounds", label: "Background Images" },
  { id: "audio", label: "Audio" },
  { id: "accessibility", label: "Accessibility" },
  { id: "history", label: "History" },
  { id: "recovery", label: "Data Recovery" },
  { id: "shortcuts", label: "Keyboard Shortcuts" },
  { id: "privacy", label: "Privacy & Security" },
  { id: "importexport", label: "Import & Export" },
  { id: "about", label: "About" },
];

export interface SettingsDialogDeps {
  db: () => IxmiqoraDb | null;
  settings: SettingsStore;
  consent: ConsentStore;
  themes: ThemeStore;
  calc: CalcStore;
  audio: AudioController;
  /** rerender the theme-dependent UI bits after purge */
  onDataPurged?: () => void;
}

export function openSettings(
  deps: SettingsDialogDeps,
  initialTab: CategoryId = "general",
): void {
  const { settings, consent, themes } = deps;
  let active: CategoryId = initialTab;

  const panel = $(
    `<div class="dialog__panel settings-dialog" role="dialog" aria-label="Settings"></div>`,
  );
  const header = $(
    `<div class="dialog__header">
      <h2 class="dialog__title">${icon("gear")} Settings <span class="unsaved-chip" hidden>unsaved</span></h2>
      <button type="button" class="btn btn--ghost btn--icon" aria-label="Close settings" data-tip="Close settings">${icon("x-lg")}</button>
    </div>`,
  );
  const body = $(`<div class="settings-dialog__body"></div>`);
  const nav = $(
    `<nav class="settings-nav scroll-thin" aria-label="Settings categories"></nav>`,
  );
  const content = $(
    `<div class="settings-content scroll-thin"><div class="settings-content__inner"></div></div>`,
  );
  const footer = $(
    `<div class="dialog__footer">
      <button type="button" class="btn btn--ghost btn--sm" data-action="reset-all">Reset all to defaults</button>
      <div class="dialog__footer-actions">
        <button type="button" class="btn btn--outline btn--sm" data-action="cancel">Cancel</button>
        <button type="button" class="btn btn--sm" data-action="save">Save</button>
      </div>
    </div>`,
  );
  panel.append(header, body, footer);
  body.append(nav, content);

  const chip = header.find(".unsaved-chip");

  for (const c of CATEGORIES) {
    const item = $(
      `<button type="button" class="settings-nav__item" role="button">${esc(c.label)}</button>`,
    );
    item.on("click", () => {
      active = c.id;
      renderCategory();
    });
    nav.append(item);
  }

  const renderCategory = () => {
    nav.children().each(function () {
      const label = this.textContent ?? "";
      this.classList.toggle("is-active", label === CATEGORIES.find((c) => c.id === active)?.label);
    });
    const inner = content.find(".settings-content__inner");
    inner.empty();
    switch (active) {
      case "general": renderGeneral(inner); break;
      case "behavior": renderBehavior(inner); break;
      case "display": renderDisplay(inner); break;
      case "themes":
        renderThemesCategory(inner, deps);
        break;
      case "backgrounds": renderBackgrounds(inner); break;
      case "audio": renderAudio(inner); break;
      case "accessibility": renderAccessibility(inner); break;
      case "history": renderHistoryCat(inner); break;
      case "recovery": renderRecovery(inner); break;
      case "shortcuts": renderShortcuts(inner); break;
      case "privacy": renderPrivacy(inner); break;
      case "importexport": renderImportExport(inner); break;
      case "about": renderAbout(inner); break;
    }
  };

  // ---------- category builders (update() marks dirty; Save persists) -----

  const rowSwitch = (
    label: string,
    hint: string | undefined,
    get: (s: Settings) => boolean,
    set: (v: boolean) => void,
    aria: string,
  ) => {
    const sw = switchEl({ checked: get(settings.get()), ariaLabel: aria });
    sw.find("input").on("change", function () {
      set(this.checked);
      syncDirty();
    });
    return settingRow({ label, hint, control: sw });
  };

  const fieldSelect = (
    label: string,
    hint: string | undefined,
    options: { value: string; label: string }[],
    get: (s: Settings) => string,
    set: (v: string) => void,
    aria: string,
  ) => {
    const select = createSelect({
      ariaLabel: aria,
      options,
      value: get(settings.get()),
      onChange: (v) => {
        set(v);
        syncDirty();
      },
    });
    return fieldEl({ label, hint, control: select.el });
  };

  const renderGeneral = (inner: JQuery<HTMLElement>) => {
    inner.append(
      sectionTitle("General", "Default calculator behaviour."),
      fieldSelect(
        "Default mode",
        "Mode the calculator starts in.",
        [
          { value: "standard", label: "Standard" },
          { value: "scientific", label: "Scientific" },
          { value: "advanced", label: "Advanced" },
        ],
        (s) => s.general.defaultMode,
        (v) => settings.update("general", { defaultMode: v as "standard" }),
        "Default mode",
      ),
      fieldSelect(
        "Default angle unit",
        "Applied to trigonometric functions.",
        [
          { value: "rad", label: "Radians" },
          { value: "deg", label: "Degrees" },
        ],
        (s) => s.general.angleUnit,
        (v) => settings.update("general", { angleUnit: v as "deg" | "rad" }),
        "Default angle unit",
      ),
      rowSwitch(
        "Thousands separators",
        "Group integer digits: 1,234,567.89",
        (s) => s.general.thousandsSeparator,
        (v) => settings.update("general", { thousandsSeparator: v }),
        "Thousands separators",
      ),
      rowSwitch(
        "Auto-save calculations to history",
        "Store each result in your local history.",
        (s) => s.general.autoSaveHistory,
        (v) => settings.update("general", { autoSaveHistory: v }),
        "Auto-save calculations to history",
      ),
    );
  };

  const renderBehavior = (inner: JQuery<HTMLElement>) => {
    inner.append(
      sectionTitle("Calculator Behavior", "How the calculator reacts to input."),
      rowSwitch(
        "Repeat equals",
        'Pressing "=" again re-applies the last operation (5+3 = 8, = 11, \u2026).',
        (s) => s.behavior.repeatedEquals,
        (v) => settings.update("behavior", { repeatedEquals: v }),
        "Repeat equals",
      ),
      rowSwitch(
        "Implicit multiplication",
        'Allow "2 3", "2pi" and "2(3+1)" as multiplication.',
        (s) => s.behavior.implicitMultiplication,
        (v) => settings.update("behavior", { implicitMultiplication: v }),
        "Implicit multiplication",
      ),
      fieldSelect(
        "Rounding mode",
        "Applied to display rounding.",
        [
          { value: "ROUND_HALF_UP", label: "Half up (0.5 \u2192 1)" },
          { value: "ROUND_HALF_EVEN", label: "Half to even (bankers)" },
          { value: "ROUND_DOWN", label: "Truncate toward zero" },
        ],
        (s) => s.behavior.roundingMode,
        (v) => settings.update("behavior", { roundingMode: v as "ROUND_HALF_UP" }),
        "Rounding mode",
      ),
      fieldSelect(
        "Display precision",
        "Significant digits shown (1\u201320).",
        [6, 8, 10, 12, 15, 18, 20].map((n) => ({ value: String(n), label: String(n) })),
        (s) => String(s.behavior.displayPrecision),
        (v) => settings.update("behavior", { displayPrecision: Number(v) }),
        "Display precision",
      ),
    );
  };

  const renderDisplay = (inner: JQuery<HTMLElement>) => {
    // Global UI opacity slider (v2.2.0 — transparent theme support).
    // Previews live while dragging (settings.update notifies subscribers,
    // which re-applies --ui-opacity on <html>); Save persists, Cancel leaves
    // the in-memory edit behind like every other settings row.
    const opacityLabel = $(
      `<span style="font-size:0.875rem;font-weight:500">UI opacity: ${Math.round(
        settings.get().display.uiOpacity * 100,
      )}%</span>`,
    );
    const opacity = sliderEl({
      min: 0.2,
      max: 1,
      step: 0.05,
      value: settings.get().display.uiOpacity,
      ariaLabel: "UI opacity",
    });
    opacity.on("input", () => {
      settings.update("display", { uiOpacity: Number(opacity.val()) });
      opacityLabel.text(`UI opacity: ${Math.round(Number(opacity.val()) * 100)}%`);
      syncDirty();
    });

    inner.append(
      sectionTitle("Display", "How results are shown on the LCD."),
      fieldSelect(
        "Appearance",
        "Visual style of the result display.",
        [
          { value: "modern-digital", label: "Modern digital" },
          { value: "classic-lcd", label: "Classic LCD" },
          { value: "minimal", label: "Minimal" },
          { value: "custom", label: "Custom" },
        ],
        (s) => s.display.appearance,
        (v) => settings.update("display", { appearance: v as "modern-digital" }),
        "Display appearance",
      ),
      rowSwitch(
        "Show expression line",
        "Small line above the result.",
        (s) => s.display.showExpressionLine,
        (v) => settings.update("display", { showExpressionLine: v }),
        "Show expression line",
      ),
      rowSwitch(
        "Show timestamps in history",
        "Display when each entry was calculated.",
        (s) => s.display.showTimestamp,
        (v) => settings.update("display", { showTimestamp: v }),
        "Show timestamps in history",
      ),
      fieldSelect(
        "Scientific notation",
        "When to render results as 1.23e+15.",
        [
          { value: "auto", label: "Auto (very large/small only)" },
          { value: "always", label: "Always" },
          { value: "never", label: "Never" },
        ],
        (s) => s.display.sciNotation,
        (v) => settings.update("display", { sciNotation: v as "auto" }),
        "Scientific notation",
      ),
      fieldEl({
        label: opacityLabel,
        hint: "Fades the calculator surfaces. Combine with the Transparent theme for a see-through look.",
        control: opacity,
      }),
    );
  };

  const renderAudio = (inner: JQuery<HTMLElement>) => {
    inner.append(sectionTitle("Audio", "Click sounds and spoken results."));

    const volumeLabel = $(
      `<span style="font-size:0.875rem;font-weight:500">Volume: ${Math.round(
        settings.get().audio.volume * 100,
      )}%</span>`,
    );
    const volume = sliderEl({
      min: 0,
      max: 1,
      step: 0.05,
      value: settings.get().audio.volume,
      ariaLabel: "Audio volume",
    });
    volume.on("input", () => {
      settings.update("audio", { volume: Number(volume.val()) });
      volumeLabel.text(`Volume: ${Math.round(Number(volume.val()) * 100)}%`);
      syncDirty();
    });

    const rateLabel = $(
      `<span style="font-size:0.875rem;font-weight:500">TTS rate: ${settings.get().audio.ttsRate.toFixed(1)}\u00d7</span>`,
    );
    const rate = sliderEl({
      min: 0.5,
      max: 2,
      step: 0.1,
      value: settings.get().audio.ttsRate,
      ariaLabel: "Speech rate",
    });
    rate.on("input", () => {
      settings.update("audio", { ttsRate: Number(rate.val()) });
      rateLabel.text(`TTS rate: ${Number(rate.val()).toFixed(1)}\u00d7`);
      syncDirty();
    });

    const ttsVolLabel = $(
      `<span style="font-size:0.875rem;font-weight:500">TTS volume: ${Math.round(
        settings.get().audio.ttsVolume * 100,
      )}%</span>`,
    );
    const ttsVol = sliderEl({
      min: 0,
      max: 1,
      step: 0.05,
      value: settings.get().audio.ttsVolume,
      ariaLabel: "Speech volume",
    });
    ttsVol.on("input", () => {
      settings.update("audio", { ttsVolume: Number(ttsVol.val()) });
      ttsVolLabel.text(`TTS volume: ${Math.round(Number(ttsVol.val()) * 100)}%`);
      syncDirty();
    });

    const voiceInput = inputEl({
      value: settings.get().audio.ttsVoice,
      ariaLabel: "TTS voice name",
      placeholder: "System default",
      list: "tts-voices",
    });
    voiceInput.on("input", () => {
      settings.update("audio", { ttsVoice: voiceInput.val() as string });
      syncDirty();
    });
    const voiceList = $(
      `<datalist id="tts-voices"></datalist>`,
    );
    for (const v of deps.audio.voices()) {
      voiceList.append($(`<option value="${esc(v.name)}">${esc(`${v.name} (${v.lang})`)}</option>`));
    }

    const langInput = inputEl({
      value: settings.get().audio.ttsLanguage,
      ariaLabel: "TTS language",
    });
    langInput.on("input", () => {
      settings.update("audio", { ttsLanguage: langInput.val() as string });
      syncDirty();
    });

    inner.append(
      rowSwitch("Enable audio", "Master switch for all sounds.", (s) => s.audio.enabled, (v) => settings.update("audio", { enabled: v }), "Enable audio"),
      rowSwitch("Button click sounds", undefined, (s) => s.audio.clickSounds, (v) => settings.update("audio", { clickSounds: v }), "Button click sounds"),
      rowSwitch("Error sounds", undefined, (s) => s.audio.errorSounds, (v) => settings.update("audio", { errorSounds: v }), "Error sounds"),
      rowSwitch("Result sounds", undefined, (s) => s.audio.resultSounds, (v) => settings.update("audio", { resultSounds: v }), "Result sounds"),
      fieldEl({ label: volumeLabel, control: volume }),
      rowSwitch("Speak results (TTS)", "Read results aloud after evaluation.", (s) => s.audio.ttsEnabled, (v) => settings.update("audio", { ttsEnabled: v }), "Speak results"),
      fieldEl({ label: "TTS voice", hint: "Leave blank to use the default system voice for the language.", control: voiceInput }),
      voiceList,
      fieldEl({ label: "TTS language", hint: "e.g. en-US, zh-CN", control: langInput }),
      fieldEl({ label: rateLabel, control: rate }),
      fieldEl({ label: ttsVolLabel, control: ttsVol }),
    );
  };

  const renderAccessibility = (inner: JQuery<HTMLElement>) => {
    inner.append(
      sectionTitle("Accessibility", "WCAG 2.2 AA compliance options."),
      rowSwitch("Reduced motion", "Disables transitions and animations.", (s) => s.accessibility.reducedMotion, (v) => settings.update("accessibility", { reducedMotion: v }), "Reduced motion"),
      rowSwitch(
        "High contrast theme",
        "Switches to the black/yellow High Contrast theme.",
        (s) => s.accessibility.highContrast,
        (v) => {
          settings.update("accessibility", { highContrast: v });
          // INT-02: highContrast switches to the High Contrast built-in theme;
          // turning it off returns to the default Light theme.
          themes.applyTheme(v ? "High Contrast" : "Light");
        },
        "High contrast theme",
      ),
      rowSwitch("Large text", "Bumps the result font size.", (s) => s.accessibility.largeText, (v) => settings.update("accessibility", { largeText: v }), "Large text"),
      rowSwitch("Announce results (screen reader)", "Live region reads out each result.", (s) => s.accessibility.announceResults, (v) => settings.update("accessibility", { announceResults: v }), "Announce results"),
    );
  };

  const renderHistoryCat = (inner: JQuery<HTMLElement>) => {
    const clearAll = button({ label: "Clear all history", variant: "destructive" }).on(
      "click",
      () => {
        if (!window.confirm("Delete ALL history entries? This cannot be undone.")) return;
        const db = deps.db();
        if (!db) return;
        // API-07: explicit confirmation before the destructive call.
        createHistoryRepo(db).clearAll();
        toast.success("History cleared");
      },
    );
    inner.append(
      sectionTitle("History", "Manage stored calculation history."),
      clearAll,
      $(
        `<p style="font-size:0.75rem;opacity:0.7">History is stored in the local sql.js SQLite database on this device. Use the side panel to search, filter, sort, star, and reuse entries.</p>`,
      ),
    );
  };

  const renderRecovery = (inner: JQuery<HTMLElement>) => {
    inner.append(
      sectionTitle("Data Recovery", "Snapshots let you resume after a refresh or crash."),
    );
    const box = $(`<div></div>`);
    const render = () => {
      const db = deps.db();
      const latest = db ? createRecoveryRepo(db).getLatest() : null;
      box.empty();
      if (latest) {
        // UI-10: render the ACTUAL snapshot shape.
        const memoryEntries = Object.entries(latest.memory ?? {});
        box.append(
          $(`<div class="recovery-box">
            <div><span style="opacity:0.7">Expression:</span> <code></code></div>
            <div><span style="opacity:0.7">Result:</span> <code></code></div>
            <div><span style="opacity:0.7">Mode:</span> ${esc(latest.mode)}</div>
            <div><span style="opacity:0.7">Angle:</span> ${esc(latest.angleUnit)}</div>
            <div><span style="opacity:0.7">Memory:</span> ${
              memoryEntries.length === 0
                ? "empty"
                : memoryEntries.map(([k, v]) => `${esc(k)}=${esc(v)}`).join(", ")
            }</div>
            <div><span style="opacity:0.7">Saved:</span> ${esc(
              new Date(latest.updatedAt).toLocaleString(),
            )}</div>
          </div>`),
        );
        box.find("code").eq(0).text(latest.expression || "\u2014");
        box.find("code").eq(1).text(latest.result || "\u2014");
      } else {
        box.append(`<p style="font-size:0.875rem;opacity:0.7">No snapshot stored.</p>`);
      }
    };
    render();
    inner.append(
      box,
      $(
        `<div style="display:flex;gap:0.5rem;flex-wrap:wrap"></div>`,
      ).append(
        button({ label: "Refresh", variant: "outline" }).on("click", render),
        button({ label: "Clear snapshots", variant: "destructive" }).on("click", () => {
          const db = deps.db();
          if (!db) return;
          createRecoveryRepo(db).clear();
          try {
            localStorage.removeItem("calc.recovery");
          } catch { /* ignore */ }
          render();
          toast.success("Recovery snapshots cleared");
        }),
      ),
    );
  };

  const renderShortcuts = (inner: JQuery<HTMLElement>) => {
    inner.append(
      sectionTitle(
        "Keyboard Shortcuts",
        "Global bindings (ignored while typing in inputs).",
      ),
    );
    const table = $(
      `<table class="shortcuts-table"><tbody></tbody></table>`,
    );
    for (const s of SHORTCUTS) {
      table
        .find("tbody")
        .append(
          `<tr><td><span class="kbd">${esc(s.key)}</span></td><td style="opacity:0.8">${esc(s.action)}</td></tr>`,
        );
    }
    inner.append(table);
  };

  const renderBackgrounds = (inner: JQuery<HTMLElement>) => {
    inner.append(
      sectionTitle(
        "Background Images",
        `Upload PNG/JPEG/WebP/GIF (\u22645MB, \u22644000px, up to ${MAX_IMAGE_COUNT} images / 50MB). Stored in your private local database.`,
      ),
    );
    const fileInput = $(
      `<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="calc-input" style="padding-block:0.375rem" aria-label="Upload background image" />`,
    );
    const grid = $(`<div class="bg-images-grid"></div>`);
    let activeId: string | null = null;
    try {
      activeId = localStorage.getItem("calc.background");
    } catch { /* ignore */ }

    const load = () => {
      const db = deps.db();
      grid.empty();
      if (!db) return;
      const images = createImageRepo(db).list();
      if (images.length === 0) {
        grid.append(`<p style="font-size:0.75rem;opacity:0.7;grid-column:1/-1">No images uploaded yet.</p>`);
      }
      for (const img of images) {
        const stored = createImageRepo(db).get(img.id) as StoredImage;
        const cell = $(
          `<div class="bg-images-grid__cell">
            <img class="bg-images-grid__thumb" alt="${esc(img.originalName)}" />
            <div class="bg-images-grid__name"></div>
            <div class="bg-images-grid__meta">${img.width ?? "?"}\u00d7${img.height ?? "?"} \u00b7 ${(img.fileSize / 1024).toFixed(1)}KB</div>
            <div class="bg-images-grid__actions"></div>
          </div>`,
        );
        cell.find("img").attr("src", stored?.dataUrl ?? "");
        cell.find(".bg-images-grid__name").text(img.originalName);
        const actions = cell.find(".bg-images-grid__actions");
        actions.append(
          button({
            label: activeId === img.id ? "Active" : "Set",
            size: "sm",
            variant: activeId === img.id ? "default" : "outline",
          }).on("click", () => {
            activeId = img.id;
            try {
              localStorage.setItem("calc.background", img.id);
            } catch { /* ignore */ }
            applyBackgroundImage(db);
            load();
            toast.success("Background applied");
          }),
          button({ label: "Del", size: "sm", variant: "destructive" }).on("click", () => {
            createImageRepo(db!).remove(img.id);
            if (activeId === img.id) {
              activeId = null;
              try {
                localStorage.removeItem("calc.background");
              } catch { /* ignore */ }
              applyBackgroundImage(db);
            }
            load();
          }),
        );
        grid.append(cell);
      }
    };

    fileInput.on("change", async () => {
      const file = (fileInput[0] as HTMLInputElement).files?.[0];
      if (!file) return;
      if (!deps.consent.allows("backgrounds")) {
        toast.error(
          "Storing background images is switched off \u2014 enable it in Settings \u2192 Privacy & Security.",
        );
        fileInput.val("");
        return;
      }
      const db = deps.db();
      if (!db) return;
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        // decode dimensions client-side (the sharp step of v1.x)
        const dims = await imageDimensions(bytes);
        createImageRepo(db).upload(bytes, file.name, dims.width, dims.height);
        toast.success("Image uploaded");
        load();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Upload failed");
      } finally {
        fileInput.val("");
      }
    });

    inner.append(fileInput, grid);
    load();
  };

  const renderPrivacy = (inner: JQuery<HTMLElement>) => {
    inner.append(
      sectionTitle(
        "Privacy & Security",
        "Ixmiqora runs entirely in your browser — no server, no third-party requests, no data ever leaves this device.",
      ),
    );

    // ---- 1. Consent status ----
    const consentCard = $(
      `<div class="consent-card">
        <div style="display:flex;gap:0.75rem;align-items:flex-start">
          ${icon("cookie", "1.25rem")}
          <div style="display:flex;flex-direction:column;gap:0.25rem">
            <div style="font-size:0.875rem;font-weight:600">Storage consent</div>
            <p style="font-size:0.75rem;line-height:1.25rem;opacity:0.8"></p>
            <p style="font-size:0.75rem;opacity:0.7"></p>
          </div>
        </div>
      </div>`,
    );
    const renderConsentCard = () => {
      const regime = consent.regime();
      const c = consent.consent();
      consentCard.find("p").eq(0).html(
        `Region: <span style="font-weight:500">${esc(regime.name)}</span> \u00b7 ${esc(regime.law)}`,
      );
      consentCard.find("p").eq(1).text(
        c
          ? `Your choice (saved ${new Date(c.decidedAt).toLocaleString()}): ${
              c.choices.preferences ? "preferences allowed" : "preferences off"
            }, ${c.choices.history ? "history allowed" : "history off"}, ${
              c.choices.backgrounds ? "backgrounds allowed" : "backgrounds off"
            }.`
          : "No choice saved yet — the banner is showing, or storage follows your region's default.",
      );
      const switches = consentCard.find(".consent-switch-row");
      switches.remove();
      const mk = (
        label: string,
        hint: string,
        key: "preferences" | "history" | "backgrounds",
      ) => {
        const sw = switchEl({ checked: consent.allows(key), ariaLabel: `Allow ${label}` });
        sw.find("input").on("change", function () {
          consent.setChoices({
            preferences: consent.allows("preferences"),
            history: consent.allows("history"),
            backgrounds: consent.allows("backgrounds"),
            [key]: this.checked,
          });
          renderConsentCard();
        });
        return settingRow({ label, hint, control: sw }).addClass("consent-switch-row");
      };
      consentCard.append(
        separator(),
        mk("Preferences", "Settings, theme choice, display options — browser storage + local database.", "preferences"),
        mk("History & recovery snapshots", "Calculations you ran and crash-recovery state — local database only.", "history"),
        mk("Background images", "Images uploaded for the page background — this device's private database.", "backgrounds"),
        settingRow({
          label: "Save calculation history (setting)",
          hint: "Classic setting: unchecking also stops new history entries.",
          control: switchEl({
            checked: settings.get().privacy.saveHistory,
            ariaLabel: "Save calculation history",
          }).on("change", "input", function () {
            settings.update("privacy", { saveHistory: this.checked });
            syncDirty();
          }),
        }).addClass("consent-switch-row"),
      );
    };
    renderConsentCard();
    consentCard.append(
      $(
        `<div style="display:flex;flex-wrap:wrap;gap:0.5rem;padding-top:0.25rem"></div>`,
      ).append(
        button({ label: "Re-ask (reset choice)", variant: "outline", size: "sm" }).on(
          "click",
          () => {
            consent.reset();
            renderConsentCard();
            toast.info("Consent cleared — the banner will re-ask");
          },
        ),
      ),
    );
    inner.append(consentCard);

    // ---- 2. Data inventory ----
    const inventory = infoList();
    inventory.append(
      $(`<div style="font-weight:600">What data this app can collect</div>`),
      $(`<div style="display:grid;grid-template-columns:130px 1fr;gap:0.5rem 0.75rem">
        <span style="opacity:0.7">Expressions &amp; results</span><span>What you type and calculate. Stored only if History consent is on. Location: local SQLite database (this device).</span>
        <span style="opacity:0.7">Settings &amp; themes</span><span>Your preferences and theme choice. Stored only if Preferences consent is on. Location: browser localStorage + local SQLite.</span>
        <span style="opacity:0.7">Recovery snapshot</span><span>Last state (expression, mode, memory) to resume after a crash. Only with History consent. Location: localStorage + SQLite.</span>
        <span style="opacity:0.7">Background images</span><span>Files you upload. Only with Backgrounds consent. Location: this device's private database.</span>
        <span style="opacity:0.7">Analytics / ads</span><span style="font-weight:500">None. Ever. No third-party requests exist in this app.</span>
        <span style="opacity:0.7">Recipients</span><span>None — no data is transmitted anywhere; there is no server.</span>
        <span style="opacity:0.7">Retention</span><span>Until you delete it (see controls below). No auto-expiry.</span>
      </div>`),
    );
    inner.append(
      $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`).append(
        $(`<div style="font-size:0.875rem;font-weight:600">What data this app can collect</div>`),
        inventory,
      ),
    );

    // ---- 3. Rights ----
    const rights = infoList();
    rights.append(
      $(`<div style="font-weight:600">Your rights (${esc(consent.regime().name)})</div>`),
      $(`<ul style="list-style:disc;padding-left:1rem;display:flex;flex-direction:column;gap:0.375rem"></ul>`).append(
        consent.regime().rights.map((r) => $(`<li></li>`).text(r)),
      ),
    );
    inner.append(
      $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`).append(
        $(`<div style="font-size:0.875rem;font-weight:600">Your rights (${esc(consent.regime().name)})</div>`),
        rights,
      ),
    );

    // ---- 4. Data controls ----
    let purging = false;
    const onDeleteAll = () => {
      if (
        !window.confirm(
          "Delete ALL your data on this device?\n\nThis permanently removes: calculation history, recovery snapshots, uploaded background images, custom themes and saved settings. Built-in themes stay. Your consent choice is kept. This cannot be undone.",
        )
      )
        return;
      const db = deps.db();
      if (!db) return;
      purging = true;
      try {
        const counts = purgeAllData(db);
        for (const k of LS_KEYS) {
          try {
            localStorage.removeItem(k);
          } catch { /* ignore */ }
        }
        toast.success(
          `All data deleted (history, ${counts.recovery} snapshots, ${counts.images} images, ${counts.customThemes} custom themes, settings)`,
        );
        deps.onDataPurged?.();
        setTimeout(() => window.location.reload(), 900);
      } catch {
        toast.error("Failed to delete data");
      } finally {
        purging = false;
      }
    };
    const onExport = () => {
      const db = deps.db();
      if (!db) return;
      const exportData = {
        exportedAt: new Date().toISOString(),
        history: createHistoryRepo(db).exportHistory(),
        themes: (window as unknown as { __exportThemes?: () => unknown }).__exportThemes?.() ?? [],
      };
      const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ixmiqora-data-export.json";
      a.click();
      URL.revokeObjectURL(url);
      toast.info("Export includes history and themes");
    };
    inner.append(
      $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`).append(
        $(`<div style="font-size:0.875rem;font-weight:600">Data controls</div>`),
        $(
          `<div style="display:flex;flex-wrap:wrap;gap:0.5rem"></div>`,
        ).append(
          button({ label: "Export all data (JSON)", variant: "outline", size: "sm", icon: "download" }).on("click", onExport),
          button({ label: "Delete all my data", variant: "destructive", size: "sm", icon: "trash3" })
            .prop("disabled", purging)
            .on("click", onDeleteAll),
        ),
        $(
          `<p style="font-size:0.75rem;line-height:1.25rem;opacity:0.7">Export downloads everything stored about you in machine-readable JSON (history + themes). Delete removes history, snapshots, uploaded images, custom themes and settings from this device — then reloads.</p>`,
        ),
      ),
    );

    // ---- 5. Technical security facts ----
    const tech = infoList();
    tech.append(
      $(`<div style="display:flex;align-items:center;gap:0.5rem;font-weight:600">${icon("shield-check")} Technical safeguards</div>`),
      $(`<div><span style="opacity:0.7">Analytics:</span> none — no usage data is collected or sent anywhere.</div>`),
      $(`<div><span style="opacity:0.7">CSP:</span> default-src 'self' + wasm-unsafe-eval (sql.js WebAssembly) — see serve.mjs</div>`),
      $(`<div><span style="opacity:0.7">Server:</span> none — a fully static PWA; the database runs client-side</div>`),
      $(`<div><span style="opacity:0.7">Uploads:</span> magic-byte validated, quota-capped (200 images / 50MB)</div>`),
      $(`<div><span style="opacity:0.7">Theme import:</span> schema-validated JSON only — no code execution</div>`),
      $(`<div><span style="opacity:0.7">Data location:</span> everything stays in your local SQLite database and browser storage</div>`),
    );
    inner.append(tech);
  };

  const renderImportExport = (inner: JQuery<HTMLElement>) => {
    const fileInput = $(
      `<input type="file" accept="application/json,.json" style="display:none" aria-hidden="true" />`,
    );
    const onImport = async () => {
      const file = (fileInput[0] as HTMLInputElement).files?.[0];
      if (!file) return;
      // other — block it when the History & recovery consent category is off
      // (same contract as the gated upload path in the Backgrounds tab).
      if (!consent.allows("history")) {
        toast.error(
          "Storing history is switched off \u2014 enable it in Settings \u2192 Privacy & Security.",
        );
        fileInput.val("");
        return;
      }
      // would otherwise stall the main thread in file.text().
      if (file.size > MAX_IMPORT_FILE_BYTES) {
        toast.error(`History file is too large (limit ${MAX_IMPORT_FILE_BYTES / (1024 * 1024)} MB)`);
        fileInput.val("");
        return;
      }
      const db = deps.db();
      if (!db) return;
      try {
        const text = await file.text();
        const parsed = historyImportSchema.safeParse(JSON.parse(text));
        if (!parsed.success) {
          toast.error("Not a history export file");
          return;
        }
        const repo = createHistoryRepo(db);
        let imported = 0;
        for (const entry of parsed.data) {
          if (repo.importEntry(entry)) imported++;
        }
        toast.success(`Imported ${imported} history entries`);
      } catch {
        toast.error("Invalid JSON file");
      } finally {
        fileInput.val("");
      }
    };
    fileInput.on("change", onImport);

    const onExport = () => {
      const db = deps.db();
      if (!db) return;
      const history = createHistoryRepo(db).exportHistory();
      const blob = new Blob(
        [JSON.stringify({ exportedAt: new Date().toISOString(), history }, null, 2)],
        { type: "application/json" },
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ixmiqora-history-export.json";
      a.click();
      URL.revokeObjectURL(url);
    };

    inner.append(
      sectionTitle("Import & Export", "Backup or restore calculation history."),
      button({ label: "Export history (JSON)", icon: "download" }).on("click", onExport),
      button({ label: "Import history (JSON)", variant: "outline", icon: "upload" }).on(
        "click",
        () => fileInput.trigger("click"),
      ),
      fileInput,
      $(
        `<p style="font-size:0.75rem;opacity:0.7">Imported entries keep their original results and order (up to 100 per import). Export includes history and themes.</p>`,
      ),
    );
  };

  const renderAbout = (inner: JQuery<HTMLElement>) => {
    inner.append(
      sectionTitle("About", `${APP_NAME} — Precision Calculation Studio.`),
    );

    // identity card
    inner.append(
      $(`<div style="border:1px solid var(--border);border-radius:var(--radius-xl);padding:1rem;display:flex;flex-direction:column;gap:0.75rem">
        <div style="display:flex;align-items:center;gap:0.75rem">
          <img src="/icons/icon-128.png" alt="Ixmiqora logo" style="width:3rem;height:3rem;border-radius:var(--radius-md)" />
          <div>
            <div style="font-size:0.875rem;font-weight:600">${APP_NAME}</div>
            <div style="font-size:0.75rem;opacity:0.7">Version ${APP_VERSION} \u00b7 MIT License</div>
          </div>
        </div>
        <div style="font-size:0.75rem;line-height:1.5rem;display:flex;flex-direction:column;gap:0.25rem">
          <div><span style="opacity:0.7">Stack:</span> jQuery 3 \u00b7 custom SASS \u00b7 Bootstrap Icons \u00b7 sql.js (SQLite/WASM) \u00b7 animate.css + anime.js \u2014 fully static, offline-vendored</div>
          <div><span style="opacity:0.7">Math engine:</span> Pure-TS tokenizer + recursive-descent parser + AST evaluator (Decimal.js arithmetic)</div>
          <div><span style="opacity:0.7">Tests:</span> <code>npm test</code> — vitest suite (engine + regression + db layer + consent + notices)</div>
          <div><span style="opacity:0.7">Privacy:</span> local-first, zero telemetry, zero third-party requests; see Privacy &amp; Security tab</div>
        </div>
      </div>`),
    );

    // license
    const licenseBox = infoList();
    licenseBox.append(
      $(`<div style="display:flex;justify-content:space-between;gap:1rem">
        <span style="font-weight:500">${IXMIQORA_LICENSE.name} (${IXMIQORA_LICENSE.spdx})</span>
        <a href="/legal/LICENSE" target="_blank" rel="noopener noreferrer" style="font-size:0.75rem;text-decoration:underline;text-underline-offset:2px">Full document \u2197</a>
      </div>`),
      $(`<p style="opacity:0.8">${esc(IXMIQORA_LICENSE.summary)}</p>`),
      $(`<p style="opacity:0.6">${esc(IXMIQORA_LICENSE.copyrightLine)}</p>`),
    );
    const licenseAccordion = createAccordion(
      [
        {
          id: "license-text",
          title: "Read the full MIT License text",
          content: $(`<pre class="license-pre"></pre>`).text(IXMIQORA_LICENSE.fullText),
        },
      ],
      { multiple: false },
    );
    inner.append(
      $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`).append(
        sectionTitle("License", "Ixmiqora itself is free, open-source software."),
        licenseBox,
        licenseAccordion,
      ),
    );

    // third-party inventory
    const sysContent = $(
      `<div style="font-size:0.75rem;line-height:1.5rem;display:flex;flex-direction:column;gap:0.25rem"></div>`,
    );
    for (const s of SYSTEM_COMPONENTS) {
      sysContent.append(
        $(`<div><span style="font-weight:500">${esc(s.name)}</span><span style="opacity:0.7"> — ${esc(s.detail)}</span></div>`),
      );
    }
    sysContent.append(
      $(`<p style="font-size:0.6875rem;opacity:0.6;margin-top:0.5rem">These belong to your browser and operating system; Ixmiqora never modifies them.</p>`),
    );
    const nnContent = $(
      `<div style="font-size:0.75rem;line-height:1.5rem;display:flex;flex-direction:column;gap:0.25rem"></div>`,
    );
    for (const n of NOT_USED_LIST) {
      nnContent.append(
        $(`<div style="display:flex;justify-content:space-between;gap:0.75rem"><span style="font-weight:500">${esc(n.name)}</span><span style="opacity:0.7;text-align:right">${esc(n.instead)}</span></div>`),
      );
    }
    const groups = createAccordion(
      [
        ...THIRD_PARTY_GROUPS.map((g) => ({
        id: g.id,
        title: g.label,
        content: (() => {
          const content = $(
            `<div style="display:flex;flex-direction:column;gap:0.5rem"></div>`,
          );
          content.append($(`<p style="font-size:0.75rem;opacity:0.7">${esc(g.description)}</p>`));
          const list = $(`<ul style="display:flex;flex-direction:column;gap:0.375rem"></ul>`);
          for (const e of g.entries) {
            list.append(
              $(`<li class="thirdparty-entry">
                <div style="min-width:0">
                  <div style="font-size:0.875rem;font-weight:500;line-height:1.25rem">${esc(e.name)} <span style="opacity:0.6;font-weight:400">v${esc(e.version)}</span></div>
                  <div style="font-size:0.6875rem;line-height:1rem;opacity:0.7">${esc(e.note)}</div>
                </div>
                <div class="thirdparty-entry__meta">
                  <span class="thirdparty-entry__license">${esc(e.license)}</span>
                  <a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer" style="font-size:0.6875rem;text-decoration:underline;text-underline-offset:2px" aria-label="${esc(e.name)} website (opens in your browser)">website \u2197</a>
                </div>
              </li>`),
            );
          }
          content.append(list);
          return content;
        })(),
        open: g.id === "app",
        })),
        {
          id: "system",
          title: "Your system components Ixmiqora relies on",
          content: sysContent,
        },
        {
          id: "not-used",
          title: "Frequently asked about — NOT used in Ixmiqora",
          content: nnContent,
        },
      ],
      { multiple: true },
    );
    inner.append(
      $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`).append(
        sectionTitle("Third-Party Software", "Open-source components bundled with or used to build Ixmiqora."),
        $(`<p style="font-size:0.75rem;opacity:0.7">${esc(NOTICES_DISCLAIMER)}</p>`),
        groups,
      ),
    );

    // legal docs
    const docs = $(`<ul class="legal-doc-list"></ul>`);
    for (const d of PROJECT_DOCS) {
      docs.append(
        $(`<a href="/${esc(d.file)}" target="_blank" rel="noopener noreferrer">
          <span><span class="legal-doc-list__label">${esc(d.label)}</span><br /><span class="legal-doc-list__desc">${esc(d.description)}</span></span>
          <span class="legal-doc-list__open">open \u2197</span>
        </a>`),
      );
    }
    inner.append(
      $(`<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`).append(
        sectionTitle("Project Documents", "Technical references and license information."),
        docs,
      ),
      separator(),
      $(
        `<p style="font-size:0.75rem;line-height:1.25rem;opacity:0.7">All arithmetic is exact via Decimal.js. Transcendental functions (sin/cos/log/exp) use IEEE-754 doubles and carry ~15\u201316 significant digits of precision. </p>`,
      ),
    );
  };

  // ---------- dialog lifecycle --------------------------------------------

  const syncDirty = () => chip.prop("hidden", !settings.isDirty());

  let modal: DialogHandle;
  modal = openModal({
    panel,
    onClose: () => {
      /* cancelled — leave in-memory edits behind (v1.x Cancel) */
    },
  });

  header.find('[aria-label="Close settings"]').on("click", () => modal.close());
  footer.find('[data-action="cancel"]').on("click", () => modal.close());
  footer.find('[data-action="save"]').on("click", async () => {
    await settings.save();
    applySettingsToCalc();
    toast.success("Settings saved");
    modal.close();
  });
  footer.find('[data-action="reset-all"]').on("click", async () => {
    await settings.reset();
    applySettingsToCalc();
    renderCategory();
    syncDirty();
    toast.success("Settings reset to defaults");
  });

  const applySettingsToCalc = () => {
    const s = settings.get();
    deps.calc.dispatch({ type: "SET_ANGLE", unit: s.general.angleUnit });
    deps.calc.dispatch({
      type: "SYNC_ENGINE_OPTS",
      opts: {
        implicitMultiplication: s.behavior.implicitMultiplication,
        repeatedEquals: s.behavior.repeatedEquals,
        displayPrecision: s.behavior.displayPrecision,
        sciNotation: s.display.sciNotation,
        thousandsSeparator: s.general.thousandsSeparator,
      },
    });
  };

  syncDirty();
  renderCategory();
}

/** decode image dimensions in the browser (the sharp step of v1.x) */
function imageDimensions(
  bytes: Uint8Array,
): Promise<{ width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const blob = new Blob([bytes as unknown as BlobPart]);
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve({ width: null, height: null });
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
}
