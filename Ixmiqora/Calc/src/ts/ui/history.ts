// src/ts/ui/history.ts
// The history side panel — port of v1.x HistoryPanel + HistoryItem.
//
// Carried-over fixes:
//   UI-05  search is debounced (350ms) — no request per keystroke;
//   API-07 "clear all" requires an explicit confirmation;
//   API-09 star toggles send the REQUESTED value (repo honors it).
// v2.0 change: the list is served by the local sql.js repository (the
// AbortController/sequence guards of the fetch era are unnecessary — reads
// are synchronous in-memory queries).

import { button, icon, esc } from "./components";
import { openModal } from "./dialog";
import { createSelect } from "./select";
import { createHistoryRepo, type HistoryRow } from "../core/repo-history";
import type { IxmiqoraDb } from "../core/db";
import type { CalcStore, SettingsStore } from "../stores";
import { toast } from "./toasts";

export function openHistorySheet(deps: {
  db: () => IxmiqoraDb | null;
  calc: CalcStore;
  settings: SettingsStore;
}): void {
  const PAGE_SIZE = 20;
  let page = 1;
  let search = "";
  let debouncedSearch = "";
  let mode = "all";
  let starred = "all";
  let sort = "createdAt_desc";
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  const panel = $(
    `<div class="history-panel">
      <div class="history-panel__toolbar">
        <div class="history-panel__search-row">
          <div class="history-panel__search">
            ${icon("search")}
            <input class="calc-input" type="search" placeholder="Search\u2026 (debounced)" aria-label="Search history" />
          </div>
          <button type="button" class="btn btn--outline btn--icon" data-tip="Refresh" aria-label="Refresh">${icon("arrow-clockwise")}</button>
          <button type="button" class="btn btn--outline btn--icon" data-tip="Export history as JSON" aria-label="Export history">${icon("download")}</button>
        </div>
        <div class="history-panel__filters"></div>
      </div>
      <div class="history-panel__list scroll-thin" aria-label="History entries"></div>
      <div class="history-panel__footer">
        <span class="history-panel__footer__info"></span>
        <div class="history-panel__footer__actions"></div>
      </div>
    </div>`,
  );

  const sheet = $(
    `<div class="sheet__panel">
      <div class="sheet__header">
        <h2 class="sheet__header__title">History</h2>
      </div>
    </div>`,
  );
  sheet.append(panel);

  const searchInput = panel.find("input");
  const filters = panel.find(".history-panel__filters");
  const list = panel.find(".history-panel__list");
  const pageInfo = panel.find(".history-panel__footer__info");
  const footerActions = panel.find(".history-panel__footer__actions");

  // ---- filters (three selects, like v1.x) ----
  const modeSelect = createSelect({
    ariaLabel: "Filter by mode",
    cls: "select--compact",
    options: [
      { value: "all", label: "All modes" },
      { value: "standard", label: "Standard" },
      { value: "scientific", label: "Scientific" },
      { value: "advanced", label: "Advanced" },
    ],
    value: "all",
    onChange: (v) => {
      mode = v;
      page = 1;
      load();
    },
  });
  const starredSelect = createSelect({
    ariaLabel: "Filter starred",
    cls: "select--compact",
    options: [
      { value: "all", label: "All" },
      { value: "true", label: "Starred" },
    ],
    value: "all",
    onChange: (v) => {
      starred = v;
      page = 1;
      load();
    },
  });
  const sortSelect = createSelect({
    ariaLabel: "Sort order",
    cls: "select--compact",
    options: [
      { value: "createdAt_desc", label: "Newest" },
      { value: "createdAt_asc", label: "Oldest" },
    ],
    value: sort,
    onChange: (v) => {
      sort = v;
      page = 1;
      load();
    },
  });
  filters.append(modeSelect.el, starredSelect.el, sortSelect.el);

  searchInput.on("input", () => {
    // UI-05: debounced search
    search = searchInput.val() as string;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debouncedSearch = search;
      page = 1;
      load();
    }, 350);
  });

  panel.find('[aria-label="Refresh"]').on("click", () => {
    page = 1;
    load();
  });

  const onExport = () => {
    const db = deps.db();
    if (!db) return;
    const history = createHistoryRepo(db).exportHistory();
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            history: history.map((h) => ({
              expression: h.expression,
              result: h.result,
              mode: h.mode,
              angleUnit: h.angleUnit,
              starred: h.starred,
              error: h.error,
              createdAt: h.createdAt,
            })),
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ixmiqora-history-export.json";
    a.click();
    URL.revokeObjectURL(url);
  };
  panel.find('[aria-label="Export history"]').on("click", onExport);

  // ---- item actions ----
  const toggleStar = (entry: HistoryRow) => {
    const db = deps.db();
    if (!db) return;
    const repo = createHistoryRepo(db);
    if (!repo.setStarred(entry.id, !entry.starred)) {
      toast.error("Could not update entry");
    }
    load();
  };

  const deleteEntry = (id: string) => {
    const db = deps.db();
    if (!db) return;
    const repo = createHistoryRepo(db);
    if (!repo.delete(id) ) {
      // 404-equivalent: already gone — refresh quietly (v1.x behavior).
    }
    load();
  };

  const clearAll = () => {
    if (!window.confirm("Delete ALL history entries? This cannot be undone.")) return;
    const db = deps.db();
    if (!db) return;
    // API-07: explicit confirmation required before the destructive call.
    createHistoryRepo(db).clearAll();
    toast.success("History cleared");
    load();
  };

  const reuse = (entry: HistoryRow) => {
    deps.calc.dispatch({ type: "LOAD_EXPRESSION", expression: entry.expression });
    modal.close();
  };

  const copy = async (entry: HistoryRow) => {
    try {
      await navigator.clipboard.writeText(entry.result);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Copy failed");
    }
  };

  const itemEl = (entry: HistoryRow): JQuery<HTMLElement> => {
    const showTimestamp = deps.settings.get().display.showTimestamp;
    const el = $(
      `<div class="history-item">
        <div class="history-item__row">
          <button type="button" class="history-item__main" aria-label="Reuse expression ${esc(entry.expression)}">
            <div class="history-item__expr"></div>
            <div class="history-item__result"></div>
            ${
              showTimestamp
                ? `<div class="history-item__meta">${esc(entry.mode)} \u00b7 ${esc(
                    new Date(entry.createdAt).toLocaleString(),
                  )}</div>`
                : ""
            }
          </button>
          <div class="history-item__actions">
            <button type="button" class="history-item__action history-item__action--star${
              entry.starred ? " is-starred" : ""
            }" aria-label="${entry.starred ? "Unstar" : "Star"}" data-tip="${entry.starred ? "Unstar" : "Star"}">${icon(entry.starred ? "star-fill" : "star")}</button>
            <button type="button" class="history-item__action" aria-label="Reuse" data-tip="Load this expression">${icon("arrow-counterclockwise")}</button>
            <button type="button" class="history-item__action" aria-label="Copy result" data-tip="Copy result">${icon("clipboard")}</button>
            <button type="button" class="history-item__action history-item__action--delete" aria-label="Delete" data-tip="Delete entry">${icon("trash3")}</button>
          </div>
        </div>
      </div>`,
    );
    el.find(".history-item__expr").text(entry.expression);
    el.find(".history-item__result").text(`= ${entry.result}`);
    el.find(".history-item__action--star").on("click", () => toggleStar(entry));
    el.find('[aria-label="Reuse"]').on("click", () => reuse(entry));
    el.find(".history-item__main").on("click", () => reuse(entry));
    el.find('[aria-label="Copy result"]').on("click", () => void copy(entry));
    el.find('[aria-label="Delete"]').on("click", () => deleteEntry(entry.id));
    return el;
  };

  const load = () => {
    const db = deps.db();
    if (!db) return;
    const result = createHistoryRepo(db).list({
      page,
      pageSize: PAGE_SIZE,
      mode: mode !== "all" ? mode : undefined,
      starred: starred === "true" ? true : undefined,
      search: debouncedSearch || undefined,
      sort: sort as "createdAt_asc" | "createdAt_desc",
    });
    list.empty();
    if (result.items.length === 0) {
      list.append(`<div class="history-panel__empty">No history yet.</div>`);
    } else {
      result.items.forEach((entry) => list.append(itemEl(entry)));
    }

    const pages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
    pageInfo.text(`Page ${page} / ${pages} (${result.total} items)`);

    footerActions.empty();
    footerActions.append(
      button({ label: "Prev", variant: "outline", size: "sm", ariaLabel: "Previous page" })
        .prop("disabled", page <= 1)
        .on("click", () => {
          page = Math.max(1, page - 1);
          load();
        }),
      button({ label: "Next", variant: "outline", size: "sm", ariaLabel: "Next page" })
        .prop("disabled", page >= pages)
        .on("click", () => {
          page = Math.min(pages, page + 1);
          load();
        }),
      button({ label: "Clear", variant: "destructive", size: "sm", icon: "trash3", ariaLabel: "Clear all history" })
        .on("click", clearAll),
    );
  };

  const modal = openModal({
    panel: sheet,
    entrance: "slide-right",
    labelledBy: "history-sheet-title",
  });
  sheet.find(".sheet__header__title").attr("id", "history-sheet-title");
  load();
}
