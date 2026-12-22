// src/ts/ui/dialog.ts
// Modal infrastructure — the Radix Dialog/Sheet replacement.
// Focus trap, Escape to close, overlay click, focus restoration on close,
// body scroll lock, animate.css entrances. Keyboard-complete per WAI-ARIA
// APG dialog pattern.

export interface DialogHandle {
  close: () => void;
  isOpen: () => boolean;
}

let openCount = 0;

/**
 * Open a modal. `panel` is appended into an overlay; `opts.onClose` runs on
 * every close path. Only one dialog can be open at a time (Radix parity).
 */
export function openModal(opts: {
  panel: JQuery<HTMLElement>;
  onClose?: () => void;
  entrance?: "zoom" | "slide-right";
  labelledBy?: string;
}): DialogHandle {
  if (openCount > 0) {
    // Replace the current modal (matches the v1.x dialog switching behavior).
    $(".ixmiqora-modal-root").trigger("ixmiqora:force-close");
  }
  openCount++;

  const prevFocus = document.activeElement as HTMLElement | null;
  const root = $(
    `<div class="ixmiqora-modal-root" role="presentation"></div>`,
  );
  const overlay = $(`<div class="dialog-overlay"></div>`);
  const wrap =
    opts.entrance === "slide-right"
      ? $(`<div class="sheet" role="presentation"></div>`)
      : $(`<div class="dialog" role="presentation"></div>`);
  const panel = opts.panel;

  panel.attr("role", "dialog");
  panel.attr("aria-modal", "true");
  if (opts.labelledBy) panel.attr("aria-labelledby", opts.labelledBy);

  if (opts.entrance === "slide-right") {
    panel.addClass("animate__animated animate__faster animate__fadeInRight");
    overlay.addClass("animate__animated animate__faster animate__fadeIn");
  } else {
    panel.addClass("animate__animated animate__faster animate__zoomIn");
  }

  wrap.append(panel);
  root.append(overlay).append(wrap);
  $(document.body).append(root);

  // Body scroll lock.
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    openCount--;

    const finish = () => {
      root.remove();
      document.body.style.overflow = prevOverflow;
      opts.onClose?.();
      prevFocus?.focus?.();
    };
    if (opts.entrance === "slide-right") {
      panel
        .removeClass("animate__fadeInRight")
        .addClass("animate__fadeOutRight");
    } else {
      panel.removeClass("animate__zoomIn").addClass("animate__fadeOut");
    }
    overlay.removeClass("animate__fadeIn").addClass("animate__fadeOut");
    setTimeout(finish, 180);
  };

  root.on("ixmiqora:force-close", close);
  overlay.on("click", close);

  // Focus the panel; trap Tab within it.
  panel
    .find(
      "[autofocus], button:not([disabled]), [href], input:not([disabled]), select, [tabindex]:not([tabindex='-1'])",
    )
    .first()
    .trigger("focus");

  root.on("keydown", (e: JQuery.KeyDownEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === "Tab") {
      const focusables = panel
        .find<HTMLElement>(
          "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
        )
        .filter(":visible")
        .toArray();
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement as HTMLElement;
      if (e.shiftKey && (active === first || !panel[0]!.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  return {
    close,
    isOpen: () => !closed,
  };
}
