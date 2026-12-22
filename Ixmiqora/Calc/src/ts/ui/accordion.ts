// src/ts/ui/accordion.ts
// The accordion component (Advanced mode sections, About lists) — port of the
// Radix Accordion surface: aria-expanded triggers, chevron rotation, one or
// many open at a time, animated content.

import { icon, esc } from "./components";

export interface AccordionItemDef {
  /** stable id (used in aria + persistence) */
  id: string;
  title: string;
  content: JQuery<HTMLElement>;
  open?: boolean;
}

export function createAccordion(
  items: AccordionItemDef[],
  opts: { multiple?: boolean } = {},
): JQuery<HTMLElement> {
  const root = $(`<div class="accordion" role="presentation"></div>`);
  const multiple = opts.multiple ?? true;

  for (const def of items) {
    const triggerId = `acc-trigger-${def.id}`;
    const panelId = `acc-panel-${def.id}`;
    const item = $(
      `<div class="accordion__item${def.open ? " is-open" : ""}"></div>`,
    );
    const trigger = $(
      `<button type="button" class="accordion__trigger" id="${triggerId}" aria-expanded="${
        def.open ? "true" : "false"
      }" aria-controls="${panelId}"><span class="accordion__title">${esc(
        def.title,
      )}</span>${icon("chevron-down")}</button>`,
    );
    const panel = $(
      `<div class="accordion__content" id="${panelId}" role="region" aria-labelledby="${triggerId}"></div>`,
    );
    panel.append(def.content);
    trigger.on("click", () => {
      const isOpen = item.hasClass("is-open");
      if (!multiple) {
        root.find(".accordion__item.is-open").removeClass("is-open");
        root
          .find(".accordion__trigger")
          .attr("aria-expanded", "false");
      }
      item.toggleClass("is-open", !isOpen);
      trigger.attr("aria-expanded", String(!isOpen));
    });
    item.append(trigger).append(panel);
    root.append(item);
  }
  return root;
}
