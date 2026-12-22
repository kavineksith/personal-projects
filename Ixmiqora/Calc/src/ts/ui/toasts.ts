// src/ts/ui/toasts.ts
// Ixmiqora's own toast notification system — the sonner replacement.
// Bottom-right stack, rich colors, close button, animate.css entrance/exit.

import { icon } from "./components";

export type ToastKind = "success" | "error" | "info";

const ICONS: Record<ToastKind, string> = {
  success: "check-circle-fill",
  error: "exclamation-triangle-fill",
  info: "info-circle-fill",
};

const AUTO_MS: Record<ToastKind, number> = {
  success: 4000,
  error: 6000,
  info: 4000,
};

let host: JQuery<HTMLElement> | null = null;

export function initToasts(hostEl: JQuery<HTMLElement>): void {
  host = hostEl;
}

function showToast(kind: ToastKind, message: string): void {
  if (!host) return;
  const el = $(
    `<div class="toast toast--${kind} animate__animated animate__fadeInUp animate__faster" role="status">` +
      `<span class="toast__icon">${icon(ICONS[kind])}</span>` +
      `<span class="toast__message"></span>` +
      `<button type="button" class="toast__close" aria-label="Dismiss notification">${icon("x")}</button>` +
      `</div>`,
  );
  el.find(".toast__message").text(message);

  const remove = () => {
    el.removeClass("animate__fadeInUp").addClass("animate__fadeOutDown");
    setTimeout(() => el.remove(), 200);
  };
  el.find(".toast__close").on("click", remove);
  host.append(el);
  // Cap the stack at 4 visible toasts.
  const toasts = host.children(".toast");
  if (toasts.length > 4) toasts.first().remove();
  setTimeout(remove, AUTO_MS[kind]);
}

export const toast = {
  success: (m: string) => showToast("success", m),
  error: (m: string) => showToast("error", m),
  info: (m: string) => showToast("info", m),
};
