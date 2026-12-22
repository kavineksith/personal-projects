// src/ts/ui/background.ts
// Background image feature: apply the selected upload as the page background
// (the v1.1.0 fix that made uploaded images actually display). The image
// bytes live in the private local database; the chosen id in localStorage.

import { createImageRepo } from "../core/repo-misc";
import type { IxmiqoraDb } from "../core/db";

export function getBackgroundId(): string | null {
  try {
    return localStorage.getItem("calc.background");
  } catch {
    return null;
  }
}

export function applyBackgroundImage(db: IxmiqoraDb | null): void {
  const page = $("#calc-page");
  page.removeClass("has-background");
  page.css("background-image", "");
  const backgroundId = getBackgroundId();
  if (!backgroundId || !db) return;
  const stored = createImageRepo(db).get(backgroundId);
  if (!stored) return;
  page.addClass("has-background");
  // A translucent tint keeps the UI readable over any photo.
  page.css({
    backgroundImage: `linear-gradient(to bottom, rgba(255,255,255,0.88), rgba(255,255,255,0.94)), url(${stored.dataUrl})`,
  });
}
