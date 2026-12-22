// src/ts/ui/tabs.ts
// Small tab component (the Themes category: Switch / Editor / Import) —
// the Radix Tabs surface, keyboard-operable via arrow keys.

import { esc } from "./components";

export interface TabDef {
  id: string;
  label: string;
  pane: JQuery<HTMLElement>;
  active?: boolean;
}

export function createTabs(tabs: TabDef[]): JQuery<HTMLElement> {
  const root = $(`<div class="tabs"></div>`);
  const list = $(
    `<div class="tabs__list" role="tablist" aria-label="Sections"></div>`,
  );
  const activate = (id: string, focus = false) => {
    list.children().each(function () {
      const on = this.getAttribute("data-tab") === id;
      this.classList.toggle("is-active", on);
      this.setAttribute("aria-selected", String(on));
      this.tabIndex = on ? 0 : -1;
    });
    root.children(".tabs__panel").each(function () {
      $(this).toggleClass("is-active", this.getAttribute("data-panel") === id);
    });
    if (focus) list.children(`[data-tab="${id}"]`).trigger("focus");
  };

  tabs.forEach((t, i) => {
    const trigger = $(
      `<button type="button" class="tabs__trigger" role="tab" data-tab="${t.id}" aria-selected="${
        t.active ? "true" : "false"
      }" tabindex="${t.active ? 0 : -1}">${esc(t.label)}</button>`,
    );
    trigger.on("click", () => activate(t.id));
    trigger.on("keydown", (e: JQuery.KeyDownEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const dir = e.key === "ArrowRight" ? 1 : -1;
        const next = tabs[(i + dir + tabs.length) % tabs.length]!;
        activate(next.id, true);
      }
    });
    list.append(trigger);
    const panel = $(
      `<div class="tabs__panel${t.active ? " is-active" : ""}" role="tabpanel" data-panel="${t.id}"></div>`,
    );
    panel.append(t.pane);
    root.append(panel);
  });
  root.prepend(list);
  return root;
}
