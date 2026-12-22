// src/ts/ui/themes-ui.ts
// Theme UI — port of ThemePicker (header dropdown), ThemesCategory (tabs),
// ThemeEditor (color pickers, sizing sliders, font inputs) and ThemeImporter
// (JSON file, schema-validated, overwrite switch). All writes go through the
// theme repository (built-ins protected) and are gated by the preferences
// consent category.

import { button, icon, esc } from "./components";
import { createThemeRepo, ThemeServiceError, type ThemeDto } from "../core/repo-themes";
import { themeConfigSchema, MAX_IMPORT_FILE_BYTES, type ThemeConfig, type ThemeConfiguration } from "../core/validation";
import type { IxmiqoraDb } from "../core/db";
import type { ThemeStore, ConsentStore } from "../stores";
import { toast } from "./toasts";
import { inputEl, labelEl } from "./components";
import { sliderEl } from "./components";
import { fieldEl } from "./components";
import { createTabs } from "./tabs";

const SAFE_SWATCH_COLOR_PATTERN =
  /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$|^rgba?\(\s*(?:\d{1,3}\s*,\s*){2}\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)$|^transparent$/i;

function swatchColor(t: ThemeDto): string {
  const raw = t.configuration?.colors?.background;
  if (typeof raw === "string" && SAFE_SWATCH_COLOR_PATTERN.test(raw.trim())) {
    return raw.trim();
  }
  return "#888";
}

/** The header quick-switcher (ThemePicker port). */
export function renderThemePicker(
  root: JQuery<HTMLElement>,
  themes: ThemeStore,
  consent: ConsentStore,
): void {
  const dropdown = $(
    `<div class="dropdown">
      <button type="button" class="btn btn--outline btn--sm" aria-label="Switch theme" aria-haspopup="menu" data-tip="Switch theme" data-tip-kbd="Alt+T">
        ${icon("palette-fill")}<span class="hide-on-xs theme-name"></span>
      </button>
    </div>`,
  );
  const trigger = dropdown.find("button");
  root.append(dropdown);

  const nameEl = dropdown.find(".theme-name");

  const render = () => {
    nameEl.text(themes.activeName() || "Light");
    trigger.attr(
      "aria-label",
      `Switch theme (current: ${themes.activeName() || "none"})`,
    );
  };
  render();
  themes.onChange(render);

  let menu: JQuery<HTMLElement> | null = null;
  const closeMenu = () => {
    menu?.remove();
    menu = null;
    trigger.attr("aria-expanded", "false");
  };
  const openMenu = () => {
    if (menu) return closeMenu();
    menu = $(`<div class="dropdown__menu" role="menu"></div>`);
    for (const t of themes.themes()) {
      // against the same color forms the theme schema accepts (hex / rgb() /
      // rgba() / "transparent") and escape at interpolation. Anything that
      // fails the check falls back to a neutral swatch instead of reaching
      // the attribute raw.
      const item = $(
        `<button type="button" class="dropdown__item" role="menuitemradio" aria-checked="${
          t.name === themes.activeName() ? "true" : "false"
        }" aria-label="Apply theme ${esc(t.name)}">
          <span class="dropdown__item__swatch" style="background: ${esc(swatchColor(t))}" aria-hidden="true"></span>
          <span class="dropdown__item__name"></span>
          ${t.name === themes.activeName() ? icon("check-lg") : ""}
        </button>`,
      );
      item.find(".dropdown__item__name").text(t.name);
      item.on("click", () => {
        themes.applyTheme(t.name);
        closeMenu();
      });
      menu!.append(item);
    }
    dropdown.append(menu);
    trigger.attr("aria-expanded", "true");
    // WAI-ARIA menu pattern: Escape closes and returns focus to the trigger.
    menu.on("keydown", (e: JQuery.KeyDownEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeMenu();
        trigger.trigger("focus");
      }
    });
  };
  trigger.on("click", openMenu);
  $(document).on("pointerdown", (e) => {
    if (menu && !dropdown[0]!.contains(e.target as Node)) closeMenu();
  });
  // Escape while focus is on the trigger itself also closes.
  trigger.on("keydown", (e: JQuery.KeyDownEvent) => {
    if (menu && e.key === "Escape") {
      e.preventDefault();
      closeMenu();
    }
  });
}

/** The Themes settings category (Switch / Editor / Import tabs). */
export function renderThemesCategory(
  container: JQuery<HTMLElement>,
  deps: {
    db: () => IxmiqoraDb | null;
    themes: ThemeStore;
    consent: ConsentStore;
  },
): void {
  const { themes, consent } = deps;

  // ---- tab 1: quick switch ----
  const pickPane = $(
    `<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`,
  );
  const quick = $(`<div style="display:flex;flex-wrap:wrap;gap:0.5rem"></div>`);
  const rebuild = () => {
    quick.empty();
    for (const t of themes.themes()) {
      quick.append(
        button({ label: t.name, variant: t.name === themes.activeName() ? "default" : "outline", size: "sm" }).on(
          "click",
          () => themes.applyTheme(t.name),
        ),
      );
    }
  };
  rebuild();
  themes.onChange(rebuild);
  pickPane.append(`<p style="font-size:0.75rem;opacity:0.7">Quick switch:</p>`);
  pickPane.append(quick);
  pickPane.append(
    button({
      label: "Export all themes (JSON)",
      variant: "outline",
      size: "sm",
      icon: "download",
    }).on("click", () => {
      const db = deps.db();
      if (!db) return;
      const all = createThemeRepo(db).exportAll();
      const blob = new Blob([JSON.stringify(all, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ixmiqora-themes.json";
      a.click();
      URL.revokeObjectURL(url);
    }),
  );

  // ---- tab 2: editor ----
  const editorPane = buildThemeEditor(deps);

  // ---- tab 3: importer ----
  const importPane = buildThemeImporter(deps);

  container.append(
    createTabs([
      { id: "pick", label: "Switch", pane: pickPane, active: true },
      { id: "edit", label: "Editor", pane: editorPane },
      { id: "import", label: "Import", pane: importPane },
    ]),
  );
}

function buildThemeEditor(deps: {
  db: () => IxmiqoraDb | null;
  themes: ThemeStore;
  consent: ConsentStore;
}): JQuery<HTMLElement> {
  const DEFAULT_CONFIG: ThemeConfig = {
    name: "My Theme",
    description: "Custom theme",
    category: "personal",
    isDefault: false,
    configuration: {
      colors: {
        primary: "#10b981",
        secondary: "#475569",
        background: "#0f172a",
        button: "#1e293b",
        buttonHover: "#334155",
        operator: "#10b981",
        operatorForeground: "#04130d",
        memory: "#f59e0b",
        destructive: "#ef4444",
        display: "#020617",
        displayText: "#67e8f9",
        text: "#f1f5f9",
        border: "#334155",
      },
      sizing: {
        cornerRadius: 16,
        buttonSize: 56,
        displaySize: 32,
        fontSize: 14,
        iconSize: 16,
        spacing: 8,
        blur: 0,
        transparency: 1,
        shadow: "0 4px 12px rgba(0,0,0,0.4)",
      },
      fonts: {
        fontFamily: "system-ui, sans-serif",
        fontWeight: 400,
        displayFontFamily: "ui-monospace, monospace",
      },
    },
  };

  const state: { config: ThemeConfig } = { config: structuredClone(DEFAULT_CONFIG) };

  const root = $(
    `<div style="display:flex;flex-direction:column;gap:1rem"></div>`,
  );

  // name + description
  const nameInput = inputEl({ value: state.config.name, ariaLabel: "Theme name" });
  const descInput = inputEl({ value: state.config.description ?? "", ariaLabel: "Theme description" });
  root.append(
    $(`<div class="form-grid" style="grid-template-columns:1fr 1fr"></div>`)
      .append($(`<div></div>`).append(labelEl("Name")).append(nameInput))
      .append($(`<div></div>`).append(labelEl("Description")).append(descInput)),
  );

  // colors
  const COLOR_FIELDS: { key: keyof ThemeConfiguration["colors"]; label: string }[] = [
    { key: "background", label: "Background" },
    { key: "button", label: "Surface" },
    { key: "buttonHover", label: "Button" },
    { key: "operator", label: "Operator" },
    { key: "operatorForeground", label: "Operator text" },
    { key: "secondary", label: "Function" },
    { key: "memory", label: "Memory" },
    { key: "destructive", label: "Destructive" },
    { key: "display", label: "Display" },
    { key: "displayText", label: "Display text" },
    { key: "text", label: "Text" },
    { key: "primary", label: "Accent" },
    { key: "border", label: "Border" },
  ];
  const colorGrid = $(
    `<div><div style="font-size:0.75rem;font-weight:500;margin-bottom:0.25rem">Colours</div><div class="theme-color-grid"></div><p style="font-size:0.6875rem;opacity:0.6;margin-top:0.25rem">Non-hex values (rgba) can be edited via the exported JSON.</p></div>`,
  );
  const colorCells = colorGrid.find(".theme-color-grid");
  for (const f of COLOR_FIELDS) {
    const current = state.config.configuration.colors[f.key];
    const cell = $(
      `<div class="theme-color-grid__cell"><input type="color" class="theme-color-grid__swatch" aria-label="${f.label}" /><span style="font-size:0.75rem">${f.label}</span></div>`,
    );
    const swatch = cell.find("input");
    swatch.val(/^#[0-9a-fA-F]{6}$/.test(current ?? "") ? current! : "#888888");
    swatch.on("input", () => {
      state.config.configuration.colors[f.key] = swatch.val() as string;
    });
    colorCells.append(cell);
  }
  root.append(colorGrid);

  // sizing sliders
  const sliders: { key: keyof ThemeConfiguration["sizing"]; label: string; min: number; max: number; step: number }[] = [
    { key: "cornerRadius", label: "Corner radius", min: 0, max: 32, step: 1 },
    { key: "buttonSize", label: "Button size", min: 24, max: 96, step: 2 },
    { key: "blur", label: "Blur", min: 0, max: 40, step: 1 },
    { key: "transparency", label: "Transparency", min: 0.2, max: 1, step: 0.05 },
  ];
  for (const s of sliders) {
    const valueLabel = $(
      `<span style="font-size:0.75rem;font-weight:500">${s.label}: ${state.config.configuration.sizing[s.key]}${s.key === "transparency" ? "" : "px"}</span>`,
    );
    const slider = sliderEl({
      min: s.min,
      max: s.max,
      step: s.step,
      value: Number(state.config.configuration.sizing[s.key]),
      ariaLabel: s.label,
    });
    slider.on("input", () => {
      const sizing = state.config.configuration.sizing as unknown as Record<string, number>;
      sizing[s.key] = Number(slider.val());
      valueLabel.text(
        `${s.label}: ${slider.val()}${s.key === "transparency" ? "" : "px"}`,
      );
    });
    root.append(
      $(`<div style="display:flex;flex-direction:column;gap:0.25rem"></div>`).append(
        valueLabel,
        slider,
      ),
    );
  }

  // fonts
  const fontInput = inputEl({ value: state.config.configuration.fonts.fontFamily, ariaLabel: "UI font" });
  const displayFontInput = inputEl({
    value: state.config.configuration.fonts.displayFontFamily,
    ariaLabel: "Display font",
  });
  fontInput.on("input", () => (state.config.configuration.fonts.fontFamily = fontInput.val() as string));
  displayFontInput.on("input", () => (state.config.configuration.fonts.displayFontFamily = displayFontInput.val() as string));
  root.append(
    $(`<div class="form-grid" style="grid-template-columns:1fr 1fr"></div>`)
      .append($(`<div></div>`).append(labelEl("UI font")).append(fontInput))
      .append($(`<div></div>`).append(labelEl("Display font")).append(displayFontInput)),
  );

  // actions
  const actions = $(
    `<div style="display:flex;gap:0.5rem;flex-wrap:wrap"></div>`,
  );
  actions.append(
    button({ label: "Save theme" }).on("click", () => {
      if (!deps.consent.allows("preferences")) {
        toast.error(
          "Storing preferences is switched off \u2014 enable it in Settings \u2192 Privacy & Security to save custom themes.",
        );
        return;
      }
      const db = deps.db();
      if (!db) return;
      state.config.name = nameInput.val() as string || "My Theme";
      state.config.description = descInput.val() as string;
      try {
        createThemeRepo(db).create(state.config);
        toast.success(`Theme "${state.config.name}" saved`);
        deps.themes.load();
      } catch (e) {
        if (e instanceof ThemeServiceError) toast.error(e.message);
        else toast.error("Save failed");
      }
    }),
    button({ label: "Export JSON", variant: "outline" }).on("click", () => {
      const cfg = { ...state.config, name: nameInput.val() as string, description: descInput.val() as string };
      const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(cfg.name || "theme").replace(/\s+/g, "-").toLowerCase()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }),
  );
  root.append(actions);
  return root;
}

function buildThemeImporter(deps: {
  db: () => IxmiqoraDb | null;
  themes: ThemeStore;
  consent: ConsentStore;
}): JQuery<HTMLElement> {
  const root = $(
    `<div style="display:flex;flex-direction:column;gap:0.75rem"></div>`,
  );
  const overwrite = $(
    `<span class="switch"><input type="checkbox" class="switch__input" id="theme-import-overwrite" /><label class="switch__track" for="theme-import-overwrite"></label></span>`,
  );
  const input = $(
    `<input type="file" accept="application/json,.json" class="calc-input" style="padding-top:0.375rem;padding-bottom:0.375rem" aria-label="Import theme JSON file" />`,
  );
  root.append(
    $(`<div class="setting-row"><div class="setting-row__text"><div class="setting-row__text__label">Overwrite existing</div><div class="setting-row__text__hint">Replace a same-named custom theme instead of failing.</div></div></div>`)
      .find(".setting-row__control")
      .append(overwrite)
      .end(),
    input,
    $(`<p style="font-size:0.75rem;opacity:0.7">Theme JSON is schema-validated and never executed.</p>`),
  );

  input.on("change", async () => {
    const file = (input[0] as HTMLInputElement).files?.[0];
    if (!file) return;
    // block it when the Preferences consent category is off (same contract
    // as the gated "Save theme" button above and the upload path).
    if (!deps.consent.allows("preferences")) {
      toast.error(
        "Storing preferences is switched off \u2014 enable it in Settings \u2192 Privacy & Security to import themes.",
      );
      input.val("");
      return;
    }
    // would otherwise stall the main thread in file.text().
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      toast.error(`Theme file is too large (limit ${MAX_IMPORT_FILE_BYTES / (1024 * 1024)} MB)`);
      input.val("");
      return;
    }
    const db = deps.db();
    if (!db) return;
    try {
      const text = await file.text();
      const parsed = themeConfigSchema.safeParse(JSON.parse(text));
      if (!parsed.success) {
        toast.error("Invalid theme file");
        return;
      }
      const repo = createThemeRepo(db);
      repo.importTheme(
        parsed.data,
        (overwrite.find("input").prop("checked") as boolean) ?? false,
      );
      toast.success(`Theme "${parsed.data.name}" imported`);
      deps.themes.load();
    } catch (e) {
      if (e instanceof ThemeServiceError) toast.error(e.message);
      else toast.error("Invalid theme file");
    } finally {
      input.val("");
    }
  });
  return root;
}
