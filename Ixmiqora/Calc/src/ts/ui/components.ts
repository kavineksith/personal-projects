// src/ts/ui/components.ts
// jQuery component builders shared by every UI module (the shadcn/ui
// equivalents). All markup is built from static templates — no user input
// is ever interpolated without escaping (see esc()).

export type BtnVariant =
  | "default"
  | "destructive"
  | "outline"
  | "ghost";
export type BtnSize = "default" | "sm" | "icon";

export interface BtnOptions {
  variant?: BtnVariant;
  size?: BtnSize;
  icon?: string; // bootstrap-icons class suffix, e.g. "gear"
  label?: string; // visible text
  ariaLabel?: string;
  id?: string;
  cls?: string;
  disabled?: boolean;
  tip?: string;
  tipKbd?: string;
  data?: Record<string, string>;
}

/** Escape text for HTML interpolation (defense-in-depth for DB-sourced
 * strings like history expressions and filenames). */
export function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** <i class="bi bi-x" aria-hidden="true"></i> — Bootstrap Icon. */
export function icon(name: string, cls = ""): string {
  return `<i class="bi bi-${name} ${cls}" aria-hidden="true"></i>`;
}

export function button(o: BtnOptions): JQuery<HTMLElement> {
  const variant = o.variant ? ` btn--${o.variant}` : "";
  const size = o.size && o.size !== "default" ? ` btn--${o.size}` : "";
  const iconHtml = o.icon ? icon(o.icon) : "";
  const label = o.label ? `<span>${esc(o.label)}</span>` : "";
  const data = Object.entries(o.data ?? {})
    .map(([k, v]) => ` data-${k}="${esc(v)}"`)
    .join("");
  const tip = o.tip ? ` data-tip="${esc(o.tip)}"` : "";
  const tipKbd = o.tipKbd ? ` data-tip-kbd="${esc(o.tipKbd)}"` : "";
  const el = $(
    `<button type="button" class="btn${variant}${size} ${o.cls ?? ""}"${o.id ? ` id="${o.id}"` : ""}${
      o.ariaLabel ? ` aria-label="${esc(o.ariaLabel)}"` : ""
    }${o.disabled ? " disabled" : ""}${tip}${tipKbd}${data}>${iconHtml}${label}</button>`,
  );
  return el;
}

/** The capsule switch (shadcn Switch equivalent). */
export function switchEl(opts: {
  checked: boolean;
  ariaLabel: string;
  id?: string;
  disabled?: boolean;
}): JQuery<HTMLElement> {
  const id = opts.id ?? "sw-" + Math.random().toString(36).slice(2, 9);
  return $(
    `<span class="switch"><input type="checkbox" class="switch__input" id="${id}"${
      opts.checked ? " checked" : ""
    }${opts.disabled ? " disabled" : ""} aria-label="${esc(opts.ariaLabel)}" />` +
      `<label class="switch__track" for="${id}"></label></span>`,
  );
}

/** Native range input, shadcn-styled (see _components.scss). */
export function sliderEl(opts: {
  min: number;
  max: number;
  step: number;
  value: number;
  ariaLabel: string;
}): JQuery<HTMLElement> {
  return $(
    `<input type="range" class="slider" min="${opts.min}" max="${opts.max}" step="${opts.step}" value="${opts.value}" aria-label="${esc(opts.ariaLabel)}" />`,
  );
}

/** Form label. */
export function labelEl(text: string, forId?: string): JQuery<HTMLElement> {
  return $(
    `<label class="field-label"${forId ? ` for="${forId}"` : ""}>${esc(text)}</label>`,
  );
}

/** Text input. */
export function inputEl(opts: {
  value: string;
  ariaLabel?: string;
  id?: string;
  placeholder?: string;
  type?: string;
  list?: string;
}): JQuery<HTMLElement> {
  return $(
    `<input class="calc-input" type="${opts.type ?? "text"}"${opts.id ? ` id="${opts.id}"` : ""}${
      opts.ariaLabel ? ` aria-label="${esc(opts.ariaLabel)}"` : ""
    }${opts.placeholder ? ` placeholder="${esc(opts.placeholder)}"` : ""}${
      opts.list ? ` list="${opts.list}"` : ""
    } value="${esc(opts.value)}" />`,
  );
}

/** A calculator key (the raised physical button). */
export function calcKey(opts: {
  label: string;
  ariaLabel: string;
  variant?: "number" | "operator" | "function" | "memory" | "destructive";
  cls?: string;
  tipKbd?: string;
  tip?: string;
  data?: Record<string, string>;
}): JQuery<HTMLElement> {
  const variant = opts.variant ? `variant-${opts.variant}` : "variant-number";
  const data = Object.entries(opts.data ?? {})
    .map(([k, v]) => ` data-calc-${k}="${esc(v)}"`)
    .join("");
  const tip = opts.tip ?? opts.ariaLabel;
  return $(
    `<button type="button" class="calc-key ${variant} ${opts.cls ?? ""}" aria-label="${esc(
      opts.ariaLabel,
    )}" data-tip="${esc(tip)}"${opts.tipKbd ? ` data-tip-kbd="${esc(opts.tipKbd)}"` : ""}${data}><span>${opts.label}</span></button>`,
  );
}

/** Setting row: label+hint left, control right (port of shared.tsx SettingRow). */
export function settingRow(opts: {
  label: string;
  hint?: string;
  control: JQuery<HTMLElement>;
}): JQuery<HTMLElement> {
  const row = $(
    `<div class="setting-row"><div class="setting-row__text"><div class="setting-row__text__label">${esc(
      opts.label,
    )}</div>${opts.hint ? `<div class="setting-row__text__hint">${esc(opts.hint)}</div>` : ""}</div><div class="setting-row__control"></div></div>`,
  );
  row.find(".setting-row__control").append(opts.control);
  return row;
}

/** Stacked field: label above, control, hint below (port of shared.tsx Field). */
export function fieldEl(opts: {
  label: string | JQuery<HTMLElement>;
  hint?: string;
  control: JQuery<HTMLElement>;
}): JQuery<HTMLElement> {
  const field = $(
    `<div class="setting-field"><div class="setting-field__label-slot"></div><div class="setting-field__control"></div>${
      opts.hint ? `<p class="setting-field__hint">${esc(opts.hint)}</p>` : ""
    }</div>`,
  );
  const labelSlot = field.find(".setting-field__label-slot");
  if (opts.label instanceof jQuery) {
    labelSlot.replaceWith(opts.label);
  } else {
    labelSlot.replaceWith($(`<span>${esc(opts.label)}</span>`));
  }
  field.find(".setting-field__control").append(opts.control);
  return field;
}

/** Section heading (port of shared.tsx SectionTitle). */
export function sectionTitle(title: string, description?: string): JQuery<HTMLElement> {
  return $(
    `<div class="section-title"><h3 class="section-title__heading">${esc(title)}</h3>${
      description ? `<p class="section-title__desc">${esc(description)}</p>` : ""
    }</div>`,
  );
}

/** Bordered fact box (port of shared.tsx InfoList). */
export function infoList(): JQuery<HTMLElement> {
  return $(`<div class="info-list"></div>`);
}

export function separator(): JQuery<HTMLElement> {
  return $(`<div class="setting-separator" aria-hidden="true"></div>`);
}

/** Prettify raw engine tokens for display: * → ×, / → ÷ (real calculator
 * glyphs). + and - are left alone so exponents like 1e-5 stay readable. */
export function prettyExpr(s: string): string {
  return s.replace(/\*/g, "\u00d7").replace(/\//g, "\u00f7");
}
