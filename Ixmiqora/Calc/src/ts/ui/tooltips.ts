// src/ts/ui/tooltips.ts
// The custom tooltip system (NEW in v2.0): every interactive element can
// carry data-tip (+ optional data-tip-kbd for a keyboard-shortcut hint).
//
// Behavior:
//   - shows on hover AND on keyboard focus (aria-describedby wiring);
//   - touch: a tap shows the tooltip for ~1.4s without blocking the tap;
//   - flips above/below the target based on remaining viewport height;
//   - Escape hides it; it never steals pointer events.

const SHOW_DELAY = 350;
const HIDE_DELAY = 120;

let el: JQuery<HTMLElement> | null = null;
let showTimer: ReturnType<typeof setTimeout> | null = null;
let hideTimer: ReturnType<typeof setTimeout> | null = null;
let current: HTMLElement | null = null;
let currentId: string | null = null;

export function initTooltips(tooltipEl: JQuery<HTMLElement>): void {
  el = tooltipEl;
  const root = $(document); // delegated bindings for ANY element (incl. dynamic)

  const show = (target: HTMLElement) => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (showTimer) clearTimeout(showTimer);
    showTimer = setTimeout(() => {
      const tip = target.getAttribute("data-tip");
      if (!tip || !el) return;
      current = target;
      el.empty();
      el.append(document.createTextNode(tip));
      const kbd = target.getAttribute("data-tip-kbd");
      if (kbd) {
        el.append(
          `<span class="tooltip-el__shortcut" aria-hidden="true"></span>`,
        );
        const shortcut = el.find(".tooltip-el__shortcut");
        for (const key of kbd.split("+")) {
          shortcut.append(`<kbd>${key.trim()}</kbd>`);
        }
      }
      el.addClass("is-visible");
      el.attr("aria-hidden", "false");

      // position: prefer above; flip below near the viewport top.
      const rect = target.getBoundingClientRect();
      el.css({ left: "0px", top: "0px" }); // reset before measuring
      const tw = el.outerWidth() ?? 0;
      const th = el.outerHeight() ?? 0;
      const margin = 8;
      let left = rect.left + rect.width / 2 - tw / 2;
      left = Math.max(margin, Math.min(left, window.innerWidth - tw - margin));
      const above = rect.top - th - margin;
      const top =
        above >= margin
          ? above
          : rect.bottom + margin;
      el.css({ left: `${Math.round(left)}px`, top: `${Math.round(top)}px` });

      if (!currentId) {
        currentId = "tooltip-active";
        el.attr("id", currentId);
      }
      target.setAttribute("aria-describedby", currentId);
    }, SHOW_DELAY);
  };

  const hide = () => {
    if (showTimer) {
      clearTimeout(showTimer);
      showTimer = null;
    }
    hideTimer = setTimeout(() => {
      if (!el) return;
      el.removeClass("is-visible");
      el.attr("aria-hidden", "true");
      if (current) current.removeAttribute("aria-describedby");
      current = null;
    }, HIDE_DELAY);
  };

  // Delegated binding — works for dynamically created elements too. (mouseenter
  // doesn't bubble; mouseover does, which makes document-level delegation work.)
  root
    .on("mouseover", "[data-tip]", function (this: HTMLElement) {
      show(this);
    })
    .on("mouseout", "[data-tip]", hide)
    .on("focusin", "[data-tip]", function (this: HTMLElement) {
      show(this);
    })
    .on("focusout", "[data-tip]", hide);

  // Touch: brief tap tooltip without blocking the tap itself.
  root.on(
    "touchstart",
    "[data-tip]",
    function (this: HTMLElement) {
      show(this);
      setTimeout(hide, 1400);
    },
  );

  $(document).on("keydown", (e: JQuery.KeyDownEvent) => {
    if (e.key === "Escape") {
      if (showTimer) clearTimeout(showTimer);
      hide();
    }
  });

  // Hide when scrolling (fixed-position tooltip would drift otherwise).
  window.addEventListener(
    "scroll",
    () => {
      if (current) hide();
    },
    { passive: true, capture: true },
  );
}
