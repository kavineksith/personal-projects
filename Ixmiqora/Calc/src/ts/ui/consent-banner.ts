// src/ts/ui/consent-banner.ts
// Region-aware storage consent banner — port of ConsentBanner.tsx.
// Rules implemented (v1.1.0):
//   - shows until the user makes a choice (or after reset);
//   - "Reject all" is exactly as prominent / same effort as "Accept all";
//   - per-category switches in a "Customize" view; Essential is shown but
//     not switchable (the service worker — no user content);
//   - the regime line tells the user which law is honoured;
//   - never blocks using the calculator; non-modal, keyboard-accessible.

import { button, switchEl, esc } from "./components";
import { defaultChoicesFor, type ConsentChoices } from "../core/consent";
import type { ConsentStore } from "../stores";
import { openSettings, type CategoryId } from "./settings-ui";

const CATEGORY_INFO = [
  {
    id: "preferences" as const,
    title: "Preferences",
    blurb:
      "Settings, chosen theme and display options. Stored in your browser and the local database on this machine only.",
  },
  {
    id: "history" as const,
    title: "History & recovery",
    blurb:
      "Calculation history and crash-recovery snapshots, so you can resume where you left off. Kept only on this machine.",
  },
  {
    id: "backgrounds" as const,
    title: "Background images",
    blurb:
      "Images you upload for the page background. Stored only in this machine's private database.",
  },
];

export function renderConsentBanner(
  root: JQuery<HTMLElement>,
  consent: ConsentStore,
  openSettingsTab: (tab: CategoryId) => void,
): void {
  const render = () => {
    root.empty();
    if (consent.decided()) return;
    const regime = consent.regime();
    const optIn = regime.mode === "opt-in";
    const defaultLine = optIn
      ? "Off by default — nothing optional is stored until you allow it."
      : "On until you switch it off — you can change this at any time.";

    const banner = $(
      `<div class="consent-banner" role="region" aria-label="Storage and privacy consent">
        <div class="consent-banner__card">
          <div>
            <h2 class="consent-banner__title">Choose what Ixmiqora may store on this device</h2>
            <p class="consent-banner__text">Ixmiqora runs entirely in your browser — there is no server and no data is ever sent anywhere. Storage categories below are the only data this app can keep, and they exist only on this device. <span style="font-weight:500">${esc(regime.name)}:</span> ${esc(regime.law)}.</p>
            <p class="consent-banner__muted">${esc(defaultLine)}</p>
          </div>
          <div class="consent-banner__customize-slot"></div>
          <div class="consent-banner__actions"></div>
        </div>
      </div>`,
    );

    let customize = false;
    const current = consent.consent();
    const draft: ConsentChoices = current
      ? { ...current.choices }
      : defaultChoicesFor(regime);

    const customizeSlot = banner.find(".consent-banner__customize-slot");
    const actions = banner.find(".consent-banner__actions");

    const renderCustomize = () => {
      customizeSlot.empty();
      if (!customize) return;
      const box = $(
        `<div class="consent-banner__customize">
          <div class="consent-banner__category">
            <div class="consent-banner__category__text">
              <div class="consent-banner__category__title">Essential</div>
              <p class="consent-banner__category__blurb" style="font-size:0.75rem;opacity:0.7">Service worker cache. No user content. Always required for the installed app to work.</p>
            </div>
            ${switchEl({ checked: true, ariaLabel: "Essential (always on)", disabled: true }).prop("outerHTML")}
          </div>
        </div>`,
      );
      for (const c of CATEGORY_INFO) {
        const row = $(
          `<div class="consent-banner__category">
            <div class="consent-banner__category__text">
              <div class="consent-banner__category__title">${esc(c.title)}</div>
              <p class="consent-banner__category__blurb">${esc(c.blurb)}</p>
            </div>
          </div>`,
        );
        const sw = switchEl({ checked: draft[c.id], ariaLabel: `Allow ${c.title}` });
        sw.find("input").on("change", function () {
          draft[c.id] = this.checked;
        });
        row.append(sw);
        box.append(row);
      }
      customizeSlot.append(box);
    };

    const renderActions = () => {
      actions.empty();
      actions.append(
        button({ label: "Accept all", size: "sm" }).on("click", () => consent.acceptAll()),
        button({ label: "Reject all", variant: "outline", size: "sm" }).on("click", () =>
          consent.rejectAll(),
        ),
      );
      if (customize) {
        actions.append(
          button({ label: "Save my choices", variant: "outline", size: "sm" }).on(
            "click",
            () => consent.setChoices(draft),
          ),
        );
      } else {
        actions.append(
          button({ label: "Customize", variant: "ghost", size: "sm" }).on("click", () => {
            customize = true;
            renderCustomize();
            renderActions();
          }),
        );
      }
      actions.append(
        button({ label: "Learn more", variant: "ghost", size: "sm" }).on("click", () => {
          // NOT reset the saved consent choice (a previous "Reject all" used
          // to be silently erased, re-opening every storage gate under
          // opt-out-notice regimes). Only the explicit "Re-ask" button in
          // Settings → Privacy & Security resets the record.
          openSettingsTab("privacy");
        }),
      );
    };

    renderCustomize();
    renderActions();
    root.append(banner);
  };

  render();
  consent.onChange(render);
}
