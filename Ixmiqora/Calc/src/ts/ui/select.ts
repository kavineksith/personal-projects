// src/ts/ui/select.ts
// The custom select — a styled trigger button + floating listbox, fully
// keyboard operable: arrows, Home/End, Enter/Space, Escape, type-ahead, with
// aria-activedescendant wiring. Used by Settings, History filters and the
// Advanced unit converters (the Radix Select surface from v1.x).

import { icon, esc } from "./components";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectHandle {
  el: JQuery<HTMLElement>;
  getValue(): string;
  setValue(v: string): void;
  /** Replace options + value in place (used when a category switch resets
   * the unit lists). */
  update(options: SelectOption[], value: string): void;
}

export function createSelect(opts: {
  ariaLabel?: string;
  options: SelectOption[];
  value: string;
  cls?: string;
  onChange: (value: string) => void;
}): SelectHandle {
  const state = {
    value: opts.value,
    options: opts.options.slice(),
    open: false,
    highlight: -1,
  };
  const listboxId = "lbox-" + Math.random().toString(36).slice(2, 9);

  const el = $(
    `<div class="select ${opts.cls ?? ""}">` +
      `<button type="button" class="select__trigger" aria-haspopup="listbox"${
        opts.ariaLabel ? ` aria-label="${esc(opts.ariaLabel)}"` : ""
      }>${icon("chevron-down")}</button>` +
      `</div>`,
  );
  const trigger = el.find(".select__trigger");
  const valueSpan = $(
    `<span class="select__value"></span>`,
  ).prependTo(trigger);

  let menu: JQuery<HTMLElement> | null = null;

  const labelFor = (value: string): string =>
    state.options.find((o) => o.value === value)?.label ?? value;

  const renderValue = () => {
    valueSpan.text(labelFor(state.value));
  };

  const closeMenu = (refocus = true) => {
    if (!menu) return;
    menu.remove();
    menu = null;
    state.open = false;
    state.highlight = -1;
    trigger.removeClass("is-open");
    trigger.attr("aria-expanded", "false");
    trigger.removeAttr("aria-activedescendant");
    if (refocus) trigger.trigger("focus");
  };

  const highlightOption = (index: number) => {
    if (!menu) return;
    const options = menu.children(".select-menu__option").toArray();
    if (options.length === 0) return;
    const clamped = ((index % options.length) + options.length) % options.length;
    state.highlight = clamped;
    options.forEach((o, i) => {
      o.classList.toggle("is-highlighted", i === clamped);
    });
    trigger.attr(
      "aria-activedescendant",
      String(options[clamped]!.getAttribute("id") ?? ""),
    );
    options[clamped]!.scrollIntoView({ block: "nearest" });
  };

  const choose = (index: number) => {
    const option = state.options[index];
    if (!option || option.disabled) return;
    state.value = option.value;
    renderValue();
    closeMenu();
    opts.onChange(state.value);
  };

  const openMenu = () => {
    if (menu) return;
    state.open = true;
    menu = $(
      `<div class="select-menu" role="listbox" id="${listboxId}" tabindex="-1"></div>`,
    );
    state.options.forEach((o, i) => {
      const opt = $(
        `<div class="select-menu__option${o.disabled ? " is-disabled" : ""}" role="option" id="${listboxId}-opt-${i}" aria-selected="${
          o.value === state.value ? "true" : "false"
        }">${esc(o.label)}<span class="select-menu__option__check">${icon("check-lg")}</span></div>`,
      );
      if (o.value === state.value) opt.addClass("is-selected");
      opt.on("click", () => choose(i));
      opt.on("mouseenter", () => highlightOption(i));
      menu!.append(opt);
    });
    el.append(menu);
    trigger.addClass("is-open");
    trigger.attr("aria-expanded", "true");

    // flip up when there is more room above (viewport-aware)
    const below = trigger[0]!.getBoundingClientRect().bottom;
    if (window.innerHeight - below < 180 && below > 180) {
      menu.addClass("select-menu--up");
    }

    const selected = state.options.findIndex((o) => o.value === state.value);
    highlightOption(selected >= 0 ? selected : 0);
    menu.trigger("focus");
  };

  trigger.on("click", () => {
    if (state.open) closeMenu();
    else openMenu();
  });

  trigger.on("keydown", (e: JQuery.KeyDownEvent) => {
    switch (e.key) {
      case "ArrowDown":
      case "ArrowUp":
        e.preventDefault();
        if (!state.open) {
          openMenu();
          break;
        }
        highlightOption(state.highlight + (e.key === "ArrowDown" ? 1 : -1));
        break;
      case "Home":
        if (state.open) {
          e.preventDefault();
          highlightOption(0);
        }
        break;
      case "End":
        if (state.open) {
          e.preventDefault();
          highlightOption(state.options.length - 1);
        }
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        if (state.open) choose(state.highlight);
        else openMenu();
        break;
      case "Escape":
        if (state.open) {
          e.preventDefault();
          closeMenu();
        }
        break;
      case "Tab":
        if (state.open) closeMenu(false);
        break;
      default:
        // type-ahead: jump to the first option starting with the key
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const ch = e.key.toLowerCase();
          const idx = state.options.findIndex((o) =>
            o.label.toLowerCase().startsWith(ch),
          );
          if (idx >= 0) {
            if (state.open) highlightOption(idx);
            else choose(idx);
          }
        }
    }
  });

  // close on outside click
  $(document).on("pointerdown", (e) => {
    if (state.open && !el[0]!.contains(e.target as Node)) closeMenu(false);
  });

  renderValue();

  return {
    el,
    getValue: () => state.value,
    setValue(v) {
      state.value = v;
      renderValue();
    },
    update(options, value) {
      state.options = options.slice();
      state.value = value;
      renderValue();
    },
  };
}
