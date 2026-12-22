(function () {
'use strict';
// ─── bundled: _instances.js ───
/*! Nyxvirali Design Framework v1.0.8 — _instances.js · per-element instance registry · MIT */
const registry = new WeakMap();

function getInstance(el, type) { return registry.get(el)?.get(type) ?? null; }

function setInstance(el, type, inst) {
  if (!registry.has(el)) registry.set(el, new Map());
  registry.get(el).set(type, inst);
  return inst;
}

function removeInstance(el, type) { registry.get(el)?.delete(type); }

class Component {
  constructor(element, type) { this._el = element; this._type = type; this._disposers = []; setInstance(element, type, this); }
  on(target, type, handler, opts) { target.addEventListener(type, handler, opts); this._disposers.push(() => target.removeEventListener(type, handler, opts)); return this; }
  dispose() { this._disposers.forEach((fn) => fn()); this._disposers = []; removeInstance(this._el, this._type); this._el = null; }
}

function dispatch(el, name, detail = {}) {
  return el.dispatchEvent(new CustomEvent(`nyxvirali:${name}`, { bubbles: true, cancelable: true, detail }));
}


// ─── bundled: position.js ───
/*! Nyxvirali Design Framework v1.0.8 — position.js · flip/shift collision-aware, containing-block-aware positioning · MIT */
const PAD = 8;

function overflow(rect, vw, vh) {
  return {
    top: rect.top < PAD, bottom: rect.bottom > vh - PAD,
    left: rect.left < PAD, right: rect.right > vw - PAD,
  };
}

function computePosition(anchor, floating, { placement = "bottom", offset = 6, arrowEl = null } = {}) {
  const a = anchor.getBoundingClientRect();
  const f = floating.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  const [side, align = "center"] = placement.split("-");
  const flip = { top: "bottom", bottom: "top", left: "right", right: "left" };
  let s = side, top, left;

  const place = (s) => {
    switch (s) {
      case "top": return { top: a.top - f.height - offset, left: align === "start" ? a.left : align === "end" ? a.right - f.width : a.left + (a.width - f.width) / 2 };
      case "bottom": return { top: a.bottom + offset, left: align === "start" ? a.left : align === "end" ? a.right - f.width : a.left + (a.width - f.width) / 2 };
      case "left": return { top: a.top + (a.height - f.height) / 2, left: a.left - f.width - offset };
      case "right": return { top: a.top + (a.height - f.height) / 2, left: a.right + offset };
    }
  };
  ({ top, left } = place(s));
  const r = { top, left, right: left + f.width, bottom: top + f.height };
  const ov = overflow(r, vw, vh);
  if (s === "top" && ov.top || s === "bottom" && ov.bottom) s = flip[s];
  if (s === "left" && ov.left || s === "right" && ov.right) s = flip[s];
  ({ top, left } = place(s));
  left = Math.max(PAD, Math.min(left, vw - f.width - PAD));
  top = Math.max(PAD, Math.min(top, vh - f.height - PAD));

  // Return viewport-relative coords (no scrollY/scrollX) — caller uses position:fixed
  let arrow = null;
  if (arrowEl) {
    const vert = s === "top" || s === "bottom";
    const center = (vert ? a.left + a.width / 2 : a.top + a.height / 2) - (vert ? left : top);
    const max = (vert ? f.width : f.height) - 12;
    arrow = { x: vert ? Math.max(12, Math.min(center, max)) : null, y: vert ? null : Math.max(12, Math.min(center, max)), side: s };
  }
  return { top, left, placement: s, arrow };
}

function autoUpdate(anchor, floating, update, opts = {}) {
  const tick = () => {
    const r = computePosition(anchor, floating, opts);
    floating.style.position = "fixed";
    // Containing-block compensation: `position: fixed` is viewport-relative
    // ONLY while no ancestor has transform/filter/backdrop-filter/
    // perspective/will-change — any of those makes the ANCESTOR the
    // containing block (v3.1.0: the glass navbar's backdrop-filter shifted
    // every fixed dropdown menu by the navbar's own offset; offsetParent
    // returns that ancestor for fixed children). Convert the viewport
    // coordinates into containing-block coordinates so the menu lands where
    // the engine intended. Body-appended floats (tooltips) get offsetParent
    // null and skip this untouched.
    let x = r.left, y = r.top;
    const cb = floating.offsetParent;
    if (cb) {
      const c = cb.getBoundingClientRect();
      const cs = getComputedStyle(cb);
      x -= c.left + (parseFloat(cs.borderLeftWidth) || 0);
      y -= c.top + (parseFloat(cs.borderTopWidth) || 0);
    }
    Object.assign(floating.style, { top: y + "px", left: x + "px", margin: 0 });
    if (r.arrow && opts.arrowEl) {
      const el = opts.arrowEl;
      if (r.arrow.x != null) { el.style.left = r.arrow.x + "px"; el.style.top = ""; }
      if (r.arrow.y != null) { el.style.top = r.arrow.y + "px"; el.style.left = ""; }
      el.dataset.side = r.arrow.side;
    }
    update?.(r);
  };
  tick();
  if (!("ResizeObserver" in window)) {
    window.addEventListener("scroll", tick, { passive: true });
    window.addEventListener("resize", tick);
    return () => { window.removeEventListener("scroll", tick); window.removeEventListener("resize", tick); };
  }
  const ro = new ResizeObserver(tick);
  ro.observe(anchor); ro.observe(floating);
  window.addEventListener("scroll", tick, { passive: true });
  window.addEventListener("resize", tick);
  return () => { ro.disconnect(); window.removeEventListener("scroll", tick); window.removeEventListener("resize", tick); };
}


// ─── bundled: nyxvirali-design.js ───
/*! Nyxvirali Design Framework v1.0.8 · zero-dependency single-file bundle · MIT
 * Copyright (c) 2024–2026 Kavin Eksith (@kavineksith)
 * Released under the MIT License — see LICENSE.
 * Self-contained: _instances.js and position.js are inlined below — no
 * sibling imports, no dependencies.
 */

const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// v3.0.9: event-delegation guards — e.target can be `document` (synthetic
// events, focus lost to a removed element) where closest/matches don't
// exist; unguarded access crashed delegated handlers chain-wide.
const closestFrom = (e, sel) => (e.target instanceof Element ? e.target.closest(sel) : null);
const matchesFrom = (e, sel) => (e.target instanceof Element ? e.target.matches(sel) : false);
const HAS_WINDOW = typeof window !== "undefined";
const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable=""], [contenteditable="true"]';
const EVENTS = {};
const REDUCED = HAS_WINDOW && matchMedia("(prefers-reduced-motion: reduce)").matches;
// users who flip the OS preference while the page is open, and JS-driven
// motion (autoplay, programmatic smooth scrolls) never consulted it at all.
// The CSS kill-switch cannot see JS scroll calls, so JS must ask itself.
const motionOK = () => !(HAS_WINDOW && matchMedia("(prefers-reduced-motion: reduce)").matches);

// ── Event bus ──────────────────────────────────────────────────────────
const on  = (name, fn) => { (EVENTS[name] = EVENTS[name] || []).push(fn); };
const off = (name, fn) => { EVENTS[name] = (EVENTS[name] || []).filter((f) => f !== fn); };
const emit = (name, ...args) => (EVENTS[name] || []).forEach((fn) => { try { fn(...args); } catch (e) { console.error(e); } });

// ── Focus trap (returns disposer) ──────────────────────────────────────
const traps = new WeakMap();
function trapFocus(el, prev) {
  const focusable = () => [...el.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null);
  // element to restore focus to — by the time trapFocus runs, the browser has
  // already moved focus INTO the dialog, so reading activeElement here would
  // capture an element inside the trap (measured: focus fell to <body> after
  // Escape for any open not driven by a focused trigger).
  const prevEl = (prev && prev.isConnected && !el.contains(prev))
    ? prev
    : (HAS_WINDOW && document.activeElement && !el.contains(document.activeElement) ? document.activeElement : null);
  const onKey = (e) => {
    if (e.key !== "Tab") return;
    const list = focusable();
    if (!list.length) { e.preventDefault(); return; }
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  el.addEventListener("keydown", onKey);
  requestAnimationFrame(() => focusable()[0]?.focus());
  const release = () => { el.removeEventListener("keydown", onKey); if (prevEl && prevEl.focus) try { prevEl.focus({ preventScroll: true }); } catch (e) {} };
  traps.set(el, release);
  return release;
}

// ── Theme ──────────────────────────────────────────────────────────────
const THEME_KEY = "nyxdf-theme";
function theme(mode) {
  if (!HAS_WINDOW) return "auto";
  if (mode === undefined) return document.documentElement.dataset.theme || "auto";
  // v1.0.3: recover silently (storage may be blocked/quota-exceeded) but say so.
  if (mode === "auto") { delete document.documentElement.dataset.theme; try { localStorage.removeItem(THEME_KEY); } catch (e) { console.warn("Nyxvirali: localStorage unavailable, theme preference not persisted.", e); } }
  else { document.documentElement.dataset.theme = mode; try { localStorage.setItem(THEME_KEY, mode); } catch (e) { console.warn("Nyxvirali: localStorage unavailable, theme preference not persisted.", e); } }
  dispatch(document, "theme", { mode });
  emit("theme", mode);
}
if (HAS_WINDOW) {
  const saved = (() => { try { return localStorage.getItem(THEME_KEY); } catch (e) { console.warn("Nyxvirali: localStorage unavailable, saved theme not read.", e); return null; } })();
  if (saved) document.documentElement.dataset.theme = saved;
}

// ── Modal (native <dialog>) with focus trap + restore ──────────────────
const closingDialogs = new WeakSet();
function openModal(id, trigger) {
  const dlg = typeof id === "string" ? document.getElementById(id) : id;
  if (!dlg || dlg.open) return;
  if (trigger) dlg._nyxviraliTrigger = trigger;
  // into the dialog — this is what Escape/backdrop close must return to.
  const prev = HAS_WINDOW ? document.activeElement : null;
  if (typeof dlg.showModal === "function") dlg.showModal();
  else dlg.setAttribute("open", "");
  trigger?.setAttribute("aria-expanded", "true");
  if (dlg.tagName === "DIALOG") trapFocus(dlg, dlg._nyxviraliTrigger || prev);
  dispatch(dlg, "modal:open"); emit("modal:open", dlg);
}
function closeModal(id, value = "") {
  const dlg = typeof id === "string" ? document.getElementById(id) : id;
  if (!dlg?.open) return;
  closingDialogs.add(dlg);
  traps.get(dlg)?.();
  // the close-event listener never runs for programmatic closes, which left
  // the trigger stuck at aria-expanded="true" (measured live).
  dlg._nyxviraliTrigger?.setAttribute("aria-expanded", "false");
  if (typeof dlg.close === "function") dlg.close(value);
  else dlg.removeAttribute("open");
  dispatch(dlg, "modal:close", { value }); emit("modal:close", dlg);
  setTimeout(() => closingDialogs.delete(dlg), 0);
}

// ── Offcanvas ──────────────────────────────────────────────────────────
function openOffcanvas(id, trigger) {
  const el = typeof id === "string" ? document.getElementById(id) : id;
  if (!el || el.open) return;
  if (trigger) el._nyxviraliTrigger = trigger;
  // read after showModal() would already be inside the drawer.
  const prev = HAS_WINDOW ? document.activeElement : null;
  if (el.tagName === "DIALOG") { if (typeof el.showModal === "function") el.showModal(); else el.setAttribute("open", ""); }
  else if (typeof el.show === "function") el.show();
  else el.setAttribute("open", "");
  trigger?.setAttribute("aria-expanded", "true");
  if (el.tagName === "DIALOG") trapFocus(el, el._nyxviraliTrigger || prev);
  dispatch(el, "offcanvas:open"); emit("offcanvas:open", el);
}
function closeOffcanvas(id, trigger) {
  const el = typeof id === "string" ? document.getElementById(id) : id;
  if (!el?.open) return;
  closingDialogs.add(el);
  traps.get(el)?.();
  // the close trigger — closing via an internal close button used to leave
  // the opener stuck at aria-expanded="true" while the drawer was shut.
  const t = el._nyxviraliTrigger || trigger;
  t?.setAttribute("aria-expanded", "false");
  if (typeof el.close === "function") el.close();
  else el.removeAttribute("open");
  dispatch(el, "offcanvas:close"); emit("offcanvas:close", el);
  setTimeout(() => closingDialogs.delete(el), 0);
}

// ── Toast ──────────────────────────────────────────────────────────────
// v1.0.3: variant/position are allow-listed before they reach a className
// or a CSS custom property — a caller-controlled string could otherwise
// spoof arbitrary classes onto a body-appended element.
const TOAST_VARIANTS = new Set(["info", "success", "good", "warning", "warn", "danger", "error", "light"]);
const TOAST_POSITIONS = new Set(["tl", "tr", "bl", "br", "tc", "bc"]);
function toast({ title, message, variant = "info", delay = 3200, position = "tr", toaster = ".nyxdf-toast-stack" } = {}) {
  if (!TOAST_VARIANTS.has(variant)) { console.warn(`Nyxvirali.toast: unknown variant "${variant}", falling back to "info".`); variant = "info"; }
  if (!TOAST_POSITIONS.has(position)) { console.warn(`Nyxvirali.toast: unknown position "${position}", falling back to "tr".`); position = "tr"; }
  let host = $(toaster);
  if (!host) {
    host = document.createElement("div");
    host.className = `nyxdf-toast-stack nyxdf-toast-stack--${position}`;
    host.setAttribute("aria-live", variant === "danger" || variant === "error" ? "assertive" : "polite");
    host.setAttribute("role", "status");
    document.body.appendChild(host);
  }
  const el = document.createElement("div");
  el.className = `nyxdf-toast nyxdf-toast-${variant}`;
  el.setAttribute("role", variant === "danger" || variant === "error" ? "alert" : "status");
  const body = document.createElement("div");
  body.className = "nyxdf-toast-body";
  if (title) { const t = document.createElement("div"); t.className = "nyxdf-toast-title"; t.textContent = title; body.appendChild(t); }
  const msg = document.createElement("div"); msg.textContent = message || ""; body.appendChild(msg);
  el.appendChild(body);
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "nyxdf-toast-close"; btn.setAttribute("aria-label", "Dismiss"); btn.textContent = "✕";
  el.appendChild(btn);
  host.appendChild(el);
  let timer;
  const remove = () => { clearTimeout(timer); el.dataset.leaving = "true"; const cleanup = () => el.remove(); el.addEventListener("animationend", cleanup, { once: true }); setTimeout(cleanup, 400); };
  if (delay > 0) timer = setTimeout(remove, delay);
  btn.addEventListener("click", remove);
  return el;
}

// ── Positioning-aware tooltip/popover ──────────────────────────────────
function positionFloating(anchor, floating, opts = {}) {
  return autoUpdate(anchor, floating, (r) => { floating.dataset.placement = r.placement; }, opts);
}

// ── Navbar ─────────────────────────────────────────────────────────────
function initNavbars(root = document) {
  $$("[data-nyxdf-navbar], .nyxdf-navbar", root).forEach((nav) => {
    if (nav.dataset.nyxdfInit) return;
    nav.dataset.nyxdfInit = "1";
    const toggle = $(".nyxdf-navbar-toggle, .nyxdf-navbar-toggler", nav);
    const menu = $(".nyxdf-navbar-menu, .nyxdf-navbar-collapse", nav);
    if (!toggle || !menu) return;
    const closeMenu = () => { menu.dataset.open = "false"; menu.classList.remove("show"); toggle.setAttribute("aria-expanded", "false"); };
    const onToggle = () => {
      const open = menu.dataset.open !== "true";
      menu.dataset.open = String(open);
      menu.classList.toggle("show", open);
      toggle.setAttribute("aria-expanded", String(open));
    };
    const onDocClick = (e) => { if (!nav.contains(e.target) && menu.dataset.open === "true") closeMenu(); };
    const onKey = (e) => { if (e.key === "Escape" && menu.dataset.open === "true") { toggle.focus(); closeMenu(); } };
    const onMq = (e) => { if (e.matches) closeMenu(); };
    const onLink = () => closeMenu();
    toggle.addEventListener("click", onToggle);
    // Close on nav-link click (mobile UX)
    const links = $$("a.nyxdf-nav-link, a.nyxdf-navbar-link", menu);
    links.forEach((a) => a.addEventListener("click", onLink));
    document.addEventListener("click", onDocClick);
    nav.addEventListener("keydown", onKey);
    const mq = matchMedia("(min-width: 768px)");
    mq.addEventListener("change", onMq);
    // v1.0.3: teardown for the per-navbar document listener (and the rest)
    // — Nyxvirali.destroy(nav) removes them so re-init/navigation cycles
    // do not accumulate listeners on document.
    nav._nyxviraliDestroy = () => {
      toggle.removeEventListener("click", onToggle);
      links.forEach((a) => a.removeEventListener("click", onLink));
      document.removeEventListener("click", onDocClick);
      nav.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onMq);
      delete nav.dataset.nyxdfInit;
      delete nav._nyxviraliDestroy;
    };
  });
}

// ── Accordion fallback ─────────────────────────────────────────────────
function initAccordions(root = document) {
  if ("name" in document.createElement("details")) return;
  $$("[data-nyxdf-accordion], .nyxdf-accordion", root).forEach((group) => {
    if (group.dataset.nyxdfInit) return;
    group.dataset.nyxdfInit = "1";
    const items = $$("details", group);
    items.forEach((d) => d.addEventListener("toggle", () => { if (d.open) items.forEach((o) => { if (o !== d) o.open = false; }); }));
  });
}

// ── Dropdown ───────────────────────────────────────────────────────────
let activeDropdown = null;
function initDropdowns(root = document) {
  $$("[data-nyxdf-dropdown], .nyxdf-dropdown", root).forEach((wrap) => {
    if (wrap.dataset.nyxdfInit) return;
    wrap.dataset.nyxdfInit = "1";
    const trigger = $("[data-toggle='dropdown'], .nyxdf-dropdown-toggle", wrap) || $("button", wrap);
    const menu = $(".nyxdf-dropdown-menu", wrap);
    if (!trigger || !menu) return;
    trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-expanded", "false");
    // ARIA roles
    if (!menu.getAttribute("role")) menu.setAttribute("role", "menu");
    const items = $$(".nyxdf-dropdown-item", menu);
    items.forEach((it) => { if (!it.getAttribute("role")) it.setAttribute("role", "menuitem"); });
    // v3.1.0: the popover-API promotion is gone. Hoisting the menu into the
    // top layer changed its containing block to the viewport, so the
    // stylesheet's `inset-block-start: calc(100% + .375rem)` resolved to
    // 100vh + 6px — the menu rendered below the visible page and the
    // first-item focus scrolled the document to it ("opens elsewhere").
    // The menu now rides the framework's own collision-aware engine
    // (position: fixed, flip/shift, re-pinned on scroll/resize), exactly
    // like tooltips and popovers; no-JS `.show` usage keeps the plain
    // absolute-positioned fallback.
    let disposePos = null;
    const stripPos = () => {
      if (menu.classList.contains("show")) return; // reopened mid-fade
      menu.removeAttribute("data-nyxdf-floating");
      menu.style.position = ""; menu.style.top = ""; menu.style.left = ""; menu.style.margin = "";
    };
    // menu's computed visibility was still "hidden" for one frame (visibility
    // was in the transition list on the way in — fixed in _dropdowns.scss),
    // so focus() was a silent no-op: focus stayed on the toggle and menu
    // keydown handlers (ArrowDown/Up/Home/End) never received a key. The CSS
    // fix makes focus land; the toggle keydown below completes the WAI-ARIA
    // menu-button pattern: ArrowDown opens at the first item, ArrowUp at the
    // last, from the toggle itself.
    const open = (focusLast = false) => {
      if (activeDropdown && activeDropdown !== wrap) closeDropdown(activeDropdown);
      activeDropdown = wrap;
      menu.classList.add("show");
      trigger.setAttribute("aria-expanded", "true");
      disposePos?.();
      // The engine aligns physically — mirror inline-start under RTL.
      const rtl = getComputedStyle(wrap).direction === "rtl";
      menu.dataset.nyxdfFloating = "true";
      disposePos = autoUpdate(trigger, menu, (r) => { menu.dataset.placement = r.placement; }, { placement: rtl ? "bottom-end" : "bottom-start", offset: 6 });
      const target = items[focusLast ? items.length - 1 : 0];
      target?.focus();
    };
    const close = () => {
      menu.classList.remove("show");
      trigger.setAttribute("aria-expanded", "false");
      if (activeDropdown === wrap) activeDropdown = null;
      disposePos?.();
      disposePos = null;
      // Let the fade-out finish, then restore stylesheet-driven geometry.
      menu.addEventListener("transitionend", stripPos, { once: true });
      setTimeout(stripPos, 400);
    };
    wrap._nyxviraliClose = close;
    wrap._nyxviraliTrigger = trigger;
    wrap._nyxviraliItems = items;
    trigger.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); menu.classList.contains("show") ? close() : open(); });
    // WAI-ARIA menu-button: arrows on the toggle open the menu at the
    // matching end (ArrowDown → first item, ArrowUp → last item).
    trigger.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (menu.classList.contains("show")) return; // open menu: its own handler roves
      open(e.key === "ArrowUp");
    });
    menu.addEventListener("click", (e) => { if (closestFrom(e, ".nyxdf-dropdown-item")) close(); });
    // Keyboard nav within menu
    menu.addEventListener("keydown", (e) => {
      const visibleItems = items.filter((it) => it.offsetParent !== null);
      const cur = visibleItems.indexOf(document.activeElement);
      if (e.key === "ArrowDown") { e.preventDefault(); visibleItems[(cur + 1) % visibleItems.length]?.focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); visibleItems[(cur - 1 + visibleItems.length) % visibleItems.length]?.focus(); }
      else if (e.key === "Home") { e.preventDefault(); visibleItems[0]?.focus(); }
      else if (e.key === "End") { e.preventDefault(); visibleItems[visibleItems.length - 1]?.focus(); }
      else if (e.key === "Escape") { close(); trigger.focus(); }
    });
  });
  // Single outside-click + Escape handler (guarded)
  if (!root._nyxviraliDropdownDoc) {
    root._nyxviraliDropdownDoc = true;
    root.addEventListener("click", (e) => {
      if (activeDropdown && !activeDropdown.contains(e.target)) {
        activeDropdown._nyxviraliClose?.();
        activeDropdown = null;
      }
    });
    root.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && activeDropdown) {
        activeDropdown._nyxviraliTrigger?.focus();
        activeDropdown._nyxviraliClose?.();
        activeDropdown = null;
      }
    });
  }
}
function closeDropdown(wrap) { wrap?._nyxviraliClose?.(); }

// ── Tabs ───────────────────────────────────────────────────────────────
function initTabs(root = document) {
  $$("[role='tablist']", root).forEach((tabs) => {
    if (tabs.dataset.nyxdfInit) return;
    tabs.dataset.nyxdfInit = "1";
    const triggers = $$("[role='tab'], [data-toggle='tab']", tabs);
    if (!triggers.length) return;
    // labelled by its tab. Authors get it for free (id generated from the
    // panel id when missing), so tabpanel no longer announces nameless.
    triggers.forEach((t) => {
      const ctrl = t.getAttribute("aria-controls");
      if (!ctrl) return;
      const target = document.getElementById(ctrl) || (tabs.parentElement || root).querySelector("#" + CSS.escape(ctrl));
      if (target && !target.getAttribute("aria-labelledby")) {
        if (!t.id) t.id = ctrl + "-tab";
        target.setAttribute("aria-labelledby", t.id);
      }
    });
    // Set --n for segmented-track CSS (pill track column count + sliding indicator)
    if (tabs.classList.contains("nyxdf-tabs")) {
      tabs.style.setProperty("--n", triggers.length);
      const activeIdx = triggers.findIndex((t) => t.classList.contains("active") || t.getAttribute("aria-selected") === "true");
      tabs.style.setProperty("--index", activeIdx >= 0 ? activeIdx : 0);
    }
    triggers.forEach((t, i) => { if (!t.getAttribute("tabindex")) t.tabIndex = t.classList.contains("active") || t.getAttribute("aria-selected") === "true" ? 0 : -1; });
    const activate = (i) => {
      triggers.forEach((t, j) => { const on = j === i; t.setAttribute("aria-selected", String(on)); t.classList.toggle("active", on); t.tabIndex = on ? 0 : -1; });
      // Move the sliding pill track indicator
      if (tabs.classList.contains("nyxdf-tabs")) tabs.style.setProperty("--index", i);
      triggers.forEach((t, j) => {
        if (j !== i) return;
        const ctrl = t.getAttribute("aria-controls");
        if (ctrl) {
          $$(".nyxdf-tab-pane, [role='tabpanel']", tabs.parentElement || root).forEach((p) => {
            p.classList.toggle("active", p.id === ctrl);
            // (scrollable tab content must be keyboard reachable, APG tabs).
            if (p.id === ctrl) p.tabIndex = 0;
          });
        }
      });
      if (!triggers[0]?.getAttribute("aria-controls")) {
        const content = tabs.parentElement?.querySelector(".nyxdf-tab-content");
        if (content) $$(".nyxdf-tab-pane", content).forEach((p, j) => p.classList.toggle("active", j === i));
      }
    };
    triggers.forEach((t, i) => {
      t.addEventListener("click", (e) => { e.preventDefault(); activate(i); dispatch(t, "tab:shown"); });
      t.addEventListener("keydown", (e) => {
        const map = { ArrowRight: 1, ArrowLeft: -1, Home: -Infinity, End: Infinity };
        const step = map[e.key]; if (!step) return;
        e.preventDefault();
        // tab still ACTIVATED it (focus was a silent no-op, but the pane
        // and aria-selected moved). Keyboard rotation now cycles past
        // disabled triggers exactly like roving-tabindex grids are meant to.
        const usable = (x) => !(x.disabled || x.getAttribute("aria-disabled") === "true");
        let next;
        if (step === -Infinity || step === Infinity) {
          const pool = triggers.map((x, j) => [x, j]).filter(([x]) => usable(x));
          if (!pool.length) return;
          next = pool[step === -Infinity ? 0 : pool.length - 1][1];
        } else {
          next = i;
          for (let k = 0; k < triggers.length; k++) {
            next = (next + step + triggers.length) % triggers.length;
            if (usable(triggers[next])) break;
          }
        }
        triggers[next].focus(); activate(next);
      });
    });
  });
}

// ── Carousel ───────────────────────────────────────────────────────────
function initCarousels(root = document) {
  $$("[data-nyxdf-carousel], .nyxdf-carousel", root).forEach((car) => {
    if (car.dataset.nyxdfInit) return;
    car.dataset.nyxdfInit = "1";
    const track = $(".nyxdf-carousel-inner", car);
    if (!track) return;
    // as a nameless box of cards: no region semantics, no announcement when
    // the visible slide changed (sighted users see it move; SR users heard
    // nothing). Wire the ARIA carousel pattern: named region + polite live
    // status "Item N of M" driven by the same index that drives the dots.
    if (!car.getAttribute("role")) car.setAttribute("role", "region");
    if (!car.getAttribute("aria-roledescription")) car.setAttribute("aria-roledescription", "carousel");
    if (!car.getAttribute("aria-label")) {
      const heading = car.closest("section")?.querySelector("h2, h3")?.textContent.trim();
      car.setAttribute("aria-label", car.dataset.carouselLabel || heading || "carousel");
    }
    const live = document.createElement("span");
    live.className = "sr-only";
    live.setAttribute("aria-live", "polite");
    let lastLive = -1;
    const announce = (idx) => { if (idx !== lastLive) { lastLive = idx; live.textContent = "Item " + (idx + 1) + " of " + items.length; } };
    car.appendChild(live);
    const prev = $(".nyxdf-carousel-control-prev", car), next = $(".nyxdf-carousel-control-next", car);
    const dots = $$(".nyxdf-carousel-indicators button", car);
    const items = [...track.children];
    announce(0);
    let cachedStep = null;
    const step = () => {
      if (cachedStep != null) return cachedStep;
      const itemW = items[0] ? items[0].getBoundingClientRect().width : track.clientWidth;
      const gap = parseFloat(getComputedStyle(track).gap) || 0;
      cachedStep = itemW + gap;
      return cachedStep;
    };
    const invalidate = () => { cachedStep = null; };
    // v3.0.8: scrollLeft starts at 0 and goes NEGATIVE in RTL — normalise
    // so buttons/dots/autoplay read the same value in both directions.
    const scrollPos = () => Math.abs(track.scrollLeft);
    const rtl = () => getComputedStyle(track).direction === "rtl" ? -1 : 1;
    if ("ResizeObserver" in window) { const ro = new ResizeObserver(invalidate); ro.observe(track); car._nyxviraliResizeObserver = ro; }
    // programmatic scrolls on scroll frames that are outside the painted
    // viewport (measured: a snap track with `scroll-behavior: smooth` in
    // CSS ignored scrollBy/scrollTo entirely below the fold in Firefox
    // while Chromium executed every call — and the CSS property taints
    // even `behavior: 'auto'` calls). The track therefore no longer pins
    // smoothness in CSS (every framework scroll passes an explicit
    // behavior anyway), and while the carousel is off-screen every scroll
    // is demoted to an instant one — the only kind both engines execute
    // outside the viewport.
    let onScreen = true;
    const visibilityCbs = [];
    if ("IntersectionObserver" in window) {
      const vio = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          onScreen = en.isIntersecting;
          visibilityCbs.forEach((cb) => cb(onScreen));
        });
      }, { rootMargin: "120px" });
      vio.observe(car);
      car._nyxviraliVisibilityObserver = vio;
    }
    const scrollBehavior = () => (motionOK() && onScreen) ? "smooth" : "auto";
    let scrollTimer;
    const updateBtns = () => { const p = scrollPos(); if (prev) prev.disabled = p <= 0; if (next) next.disabled = p + track.clientWidth >= track.scrollWidth - 1; };
    // position but `.carousel-item.active` never moved: it stayed wherever
    // the author hardcoded it in the markup, so any CSS keyed on the class
    // (captions, opacity transitions, aria-live regions) went stale the
    // moment the track scrolled. One source of truth: the same rounded
    // scroll index now drives dots AND items.
    const updateDots = () => {
      const idx = Math.max(0, Math.min(items.length - 1, Math.round(scrollPos() / step())));
      dots.forEach((d, i) => { const on = i === idx; d.classList.toggle("active", on); d.setAttribute("aria-current", on ? "true" : "false"); });
      items.forEach((it, i) => it.classList.toggle("active", i === idx));
      announce(idx);
    };
    const onScroll = () => { clearTimeout(scrollTimer); scrollTimer = setTimeout(() => { updateBtns(); updateDots(); }, 60); };
    // scroll calls — smooth scrolling is motion too. behavior adapts live.
    // v3.6.0: scrollBehavior() also adapts to visibility (see above).
    prev?.addEventListener("click", () => track.scrollBy({ left: -step() * rtl(), behavior: scrollBehavior() }));
    next?.addEventListener("click", () => track.scrollBy({ left: step() * rtl(), behavior: scrollBehavior() }));
    track.addEventListener("scroll", onScroll, { passive: true });
    dots.forEach((d, i) => d.addEventListener("click", () => track.scrollTo({ left: i * step() * rtl(), behavior: scrollBehavior() })));
    updateBtns();
    updateDots();
    const ms = Number(car.dataset.interval || car.dataset.autoplay);
    if (ms > 0) {
      let timer = null, paused = false;
      const advance = () => { scrollPos() + track.clientWidth >= track.scrollWidth - 1 ? track.scrollTo({ left: 0, behavior: scrollBehavior() }) : track.scrollBy({ left: step() * rtl(), behavior: scrollBehavior() }); };
      const start = () => { if (timer) clearInterval(timer); paused = false; timer = setInterval(advance, ms); };
      const stop = () => { clearInterval(timer); timer = null; paused = true; };
      // prefers-reduced-motion: reduce (measured: 654px in 1.7s with
      // data-interval=700). WCAG 2.2.2 — auto-moving content must not start
      // for reduced-motion users. Guard the start, not the interval, so
      // hover/pause bookkeeping stays consistent.
      // off-screen scroll frames entirely, so an autoplay carousel frozen
      // out of view silently diverged between engines. Autoplay now pauses
      // while the carousel is off-screen (nothing to see, nothing to burn)
      // and resumes through the same paused bookkeeping when it scrolls
      // back — measured identical in Chromium and Firefox.
      if (motionOK()) start(); else paused = true;
      car.addEventListener("mouseenter", stop);
      car.addEventListener("mouseleave", () => { if (paused && motionOK()) start(); });
      car.addEventListener("focusin", stop);
      car.addEventListener("focusout", (e) => { if (!car.contains(e.relatedTarget) && motionOK()) start(); });
      // off-screen pause/resume rides the same IntersectionObserver that
      // drives scrollBehavior() — one observer, one source of truth.
      visibilityCbs.push((visible) => {
        if (!visible) { if (timer) stop(); }
        else if (paused && !car.matches(":hover") && motionOK()) start();
      });
      car._nyxviraliCarouselStop = stop;
    }
    // v1.0.3: teardown — Nyxvirali.destroy(car) disconnects the resize and
    // visibility observers and stops autoplay so a discarded carousel does
    // not keep observing a detached track.
    car._nyxviraliDestroy = () => {
      car._nyxviraliCarouselStop?.();
      car._nyxviraliResizeObserver?.disconnect();
      car._nyxviraliVisibilityObserver?.disconnect();
      delete car._nyxviraliResizeObserver;
      delete car._nyxviraliVisibilityObserver;
      delete car.dataset.nyxdfInit;
      delete car._nyxviraliDestroy;
    };
  });
}

// ── Combobox / Autocomplete ────────────────────────────────────────────
function initComboboxes(root = document) {
  $$(".nyxdf-combobox, .nyxdf-autocomplete", root).forEach((wrap) => {
    if (wrap.dataset.nyxdfInit) return;
    wrap.dataset.nyxdfInit = "1";
    const input = $("input", wrap);
    const list = $(".nyxdf-combobox-list, .nyxdf-autocomplete-menu", wrap);
    if (!input || !list) return;
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-autocomplete", "list");
    if (list.id) input.setAttribute("aria-controls", list.id);
    if (!list.getAttribute("role")) list.setAttribute("role", "listbox");
    // Load options from data-options JSON
    const opts = $$(".nyxdf-combobox-option, .option", list);
    if (!opts.length) {
      try { const data = JSON.parse(wrap.dataset.options || "[]"); data.forEach((v) => { const li = document.createElement("li"); li.className = "nyxdf-combobox-option"; li.setAttribute("role", "option"); li.textContent = v; list.appendChild(li); }); }
      catch (e) { console.warn("Nyxvirali: data-options is not valid JSON — options not loaded, markup options kept.", e); }
    }
    const allOpts = $$(".nyxdf-combobox-option, .option", list);
    allOpts.forEach((o, i) => { if (!o.id) o.id = `cmb-opt-${Math.random().toString(36).slice(2)}-${i}`; if (!o.getAttribute("role")) o.setAttribute("role", "option"); });
    const items = () => $$(".nyxdf-combobox-option, .option", list).filter((o) => !o.hidden);
    const open = () => { list.hidden = false; list.classList.add("show"); input.setAttribute("aria-expanded", "true"); };
    const close = () => { list.hidden = true; list.classList.remove("show"); input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
    const setActive = (opt) => { allOpts.forEach((o) => o.setAttribute("aria-selected", "false")); if (opt) { opt.setAttribute("aria-selected", "true"); input.setAttribute("aria-activedescendant", opt.id); } };
    const filter = () => {
      const q = input.value.trim().toLowerCase();
      let visible = 0;
      allOpts.forEach((o) => { const m = !q || o.textContent.toLowerCase().includes(q); o.hidden = !m; o.setAttribute("aria-selected", "false"); if (m) visible++; });
      input.removeAttribute("aria-activedescendant");
      open();
      let empty = list.querySelector(".nyxdf-combobox-empty, .no-results");
      if (!visible) { if (!empty) { empty = document.createElement("li"); empty.className = "nyxdf-combobox-empty no-results"; empty.textContent = "No results"; list.appendChild(empty); } empty.hidden = false; }
      else if (empty) empty.hidden = true;
    };
    input.addEventListener("input", filter);
    input.addEventListener("focus", open);
    input.addEventListener("keydown", (e) => {
      const vis = items();
      let cur = vis.findIndex((o) => o.getAttribute("aria-selected") === "true");
      if (e.key === "ArrowDown") { e.preventDefault(); cur = cur < 0 ? 0 : (cur + 1) % vis.length; setActive(vis[cur]); }
      else if (e.key === "ArrowUp") { e.preventDefault(); cur = cur < 0 ? vis.length - 1 : (cur - 1 + vis.length) % vis.length; setActive(vis[cur]); }
      else if (e.key === "Enter") { const sel = vis.find((o) => o.getAttribute("aria-selected") === "true"); if (sel) { input.value = sel.textContent.trim(); close(); dispatch(wrap, "combobox:select", { value: input.value }); } }
      else if (e.key === "Escape") close();
    });
    // Delegated click for dynamic options
    list.addEventListener("click", (e) => { const o = closestFrom(e, ".nyxdf-combobox-option, .option"); if (o) { input.value = o.textContent.trim(); setActive(o); close(); dispatch(wrap, "combobox:select", { value: input.value }); } });
  });
  // Single outside-click handler
  if (!root._nyxviraliComboDoc) {
    root._nyxviraliComboDoc = true;
    root.addEventListener("click", (e) => {
      $$(".nyxdf-combobox, .nyxdf-autocomplete").forEach((wrap) => {
        if (!wrap.contains(e.target)) {
          const input = $("input", wrap);
          const list = $(".nyxdf-combobox-list, .nyxdf-autocomplete-menu", wrap);
          if (list) { list.hidden = true; list.classList.remove("show"); }
          if (input) input.setAttribute("aria-expanded", "false");
        }
      });
    });
  }
}

// ── Tree ───────────────────────────────────────────────────────────────
function initTrees(root = document) {
  $$("[data-nyxdf-tree], .nyxdf-tree", root).forEach((tree) => {
    if (tree.dataset.nyxdfInit) return;
    tree.dataset.nyxdfInit = "1";
    // `.tree` lists too, so every level became role="tree" (an invalid AX
    // structure: a tree may not own a tree). Only the outermost list is
    // the tree; nested lists are role="group" per the ARIA tree pattern.
    const nested = !!(tree.parentElement && tree.parentElement.closest("[data-nyxdf-tree], .nyxdf-tree"));
    if (!tree.getAttribute("role")) tree.setAttribute("role", nested ? "group" : "tree");
    // Assign role="treeitem" to ALL .tree-node elements (leaves + expandable)
    $$(".nyxdf-tree-node", tree).forEach((node) => { if (!node.getAttribute("role")) node.setAttribute("role", "treeitem"); });
    // Guard each expandable node individually (prevents double-bind from nested .tree)
    $$("[aria-expanded]", tree).forEach((node) => {
      if (node.dataset.nyxdfInit) return;
      node.dataset.nyxdfInit = "1";
      node.addEventListener("click", () => { const open = node.getAttribute("aria-expanded") === "true"; node.setAttribute("aria-expanded", String(!open)); });
      node.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); node.click(); }
        if (e.key === "ArrowRight" && node.getAttribute("aria-expanded") === "false") node.setAttribute("aria-expanded", "true");
        if (e.key === "ArrowLeft" && node.getAttribute("aria-expanded") === "true") node.setAttribute("aria-expanded", "false");
      });
    });
  });
}

// ── Scrollspy ──────────────────────────────────────────────────────────
function initScrollspy(root = document) {
  $$("[data-scrollspy]", root).forEach((spy) => {
    if (spy.dataset.nyxdfInit) return;
    spy.dataset.nyxdfInit = "1";
    const selector = spy.dataset.scrollspy || "[data-spy-target]";
    const sections = $$(selector);
    const links = $$("a[href^='#']", spy);
    if (!sections.length || !links.length) return;
    const setActive = (id) => links.forEach((l) => { const on = l.getAttribute("href") === `#${id}`; l.classList.toggle("active", on); l.setAttribute("aria-current", on ? "location" : "false"); });
    const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) setActive(e.target.id); }), { rootMargin: "-30% 0px -65% 0px", threshold: 0 });
    sections.forEach((s) => io.observe(s));
    spy._nyxviraliObserver = io;
    // v1.0.3: teardown — Nyxvirali.destroy(spy) disconnects the observer
    // so re-runs / navigation cycles do not accumulate it on dead sections.
    spy._nyxviraliDestroy = () => {
      spy._nyxviraliObserver?.disconnect();
      delete spy._nyxviraliObserver;
      delete spy.dataset.nyxdfInit;
      delete spy._nyxviraliDestroy;
    };
  });
}

// ── Color mode picker ──────────────────────────────────────────────────
function initColorMode(root = document) {
  $$("[data-nyxdf-color-mode], .color-mode", root).forEach((group) => {
    if (group.dataset.nyxdfInit) return;
    group.dataset.nyxdfInit = "1";
    const btns = $$("[data-mode]", group);
    const sync = () => btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === theme())));
    btns.forEach((b) => b.addEventListener("click", () => { theme(b.dataset.mode); sync(); }));
    sync();
  });
  // Single document-level listener (guarded)
  if (!document._nyxviraliColorModeSync) {
    document._nyxviraliColorModeSync = true;
    document.addEventListener("nyxvirali:theme", () => {
      $$("[data-nyxdf-color-mode], .color-mode").forEach((group) => {
        $$("[data-mode]", group).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === theme())));
      });
    });
  }
}

// ── Alert / dismiss ────────────────────────────────────────────────────
function initDismiss(root = document) {
  if (root._nyxviraliDismiss) return;
  root._nyxviraliDismiss = true;
  root.addEventListener("click", (e) => {
    const btn = closestFrom(e, "[data-dismiss]");
    if (!btn) return;
    const target = btn.closest("[data-dismissable]") || btn.closest(".nyxdf-alert") || btn.closest(".nyxdf-toast") || btn.parentElement;
    if (target) { target.dataset.leaving = "true"; const rm = () => target.remove(); target.addEventListener("animationend", rm, { once: true }); setTimeout(rm, 400); }
  });
}

// ── Dropzone ───────────────────────────────────────────────────────────
function initDropzones(root = document) {
  $$(".nyxdf-dropzone, [data-nyxdf-dropzone]", root).forEach((dz) => {
    if (dz.dataset.nyxdfInit) return;
    dz.dataset.nyxdfInit = "1";
    const input = $("input[type='file']", dz);
    const name = $(".nyxdf-dz-name", dz), info = $(".nyxdf-dz-info", dz);
    const bar = $(".nyxdf-dz-bar i", dz), thumb = $(".nyxdf-dz-thumb img", dz);
    if (!input) return;
    const formatBytes = (b) => b < 1024 ? b + " B" : b < 1048576 ? (b / 1024).toFixed(1) + " KB" : (b / 1048576).toFixed(1) + " MB";
    // v3.0.8: remember the resting prompt copy so removeFile can restore it.
    const namePrompt = name ? name.textContent : "";
    const infoPrompt = info ? info.textContent : "";
    dz.addEventListener("dragenter", () => dz.classList.add("drag"));
    dz.addEventListener("dragover", (e) => e.preventDefault());
    dz.addEventListener("dragleave", () => dz.classList.remove("drag"));
    dz.addEventListener("drop", (e) => { e.preventDefault(); dz.classList.remove("drag"); if (e.dataTransfer.files[0]) { input.files = e.dataTransfer.files; input.dispatchEvent(new Event("change")); } });
    input.addEventListener("change", () => {
      const f = input.files?.[0]; if (!f) return;
      dz.classList.remove("error"); dz.classList.add("has-file");
      if (name) name.textContent = f.name;
      if (info) info.textContent = "Reading…";
      if (bar) bar.style.width = "40%";
      if (f.type.startsWith("image/") && window.FileReader) { const r = new FileReader(); r.onload = () => { if (thumb) thumb.src = r.result; if (bar) bar.style.width = "100%"; }; r.readAsDataURL(f); }
      else if (bar) bar.style.width = "100%";
      setTimeout(() => { if (info) info.textContent = formatBytes(f.size) + " · ready"; }, 400);
      dispatch(dz, "file", { file: f });
    });
    const remove = $(".nyxdf-dz-remove", dz);
    remove?.addEventListener("click", (e) => { e.stopPropagation(); input.value = ""; input.dispatchEvent(new Event("change")); dz.classList.remove("has-file", "error"); if (name) name.textContent = namePrompt; if (info) info.textContent = infoPrompt; if (thumb) thumb.removeAttribute("src"); if (bar) bar.style.width = "0"; dispatch(dz, "remove"); });
  });
}

// ── Scroll reveal + count-up ───────────────────────────────────────────
function initReveal(root = document) {
  // v3.0.8: re-runnable — each call observes only [data-animate] elements
  // that have not been observed yet, so content injected after first paint
  // (or a later Nyxvirali.init(subtree) call) still reveals + counts up.
  const reduced = !("IntersectionObserver" in window) || REDUCED;
  const els = $$("[data-animate]", root).filter((el) => !el.dataset.nyxdfObserved);
  if (!els.length) return;
  els.forEach((el) => { el.dataset.nyxdfObserved = "1"; });
  if (reduced) {
    els.forEach((el) => {
      el.classList.add("reveal-in");
      if (el.dataset.countup !== undefined) { const target = parseFloat(el.dataset.countup); if (!isNaN(target)) el.textContent = target; }
    });
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const el = en.target; io.unobserve(el); el.classList.add("reveal-in");
      if (el.dataset.countup !== undefined) {
        const target = parseFloat(el.dataset.countup);
        if (isNaN(target)) return;
        if (target <= 0) { el.textContent = target; return; }
        let v = 0; const stepFn = () => { if (!el.isConnected) return; v += target / 30; if (v >= target) { el.textContent = target; } else { el.textContent = Math.round(v); requestAnimationFrame(stepFn); } };
        stepFn();
      }
    });
  }, { threshold: 0.15 });
  els.forEach((el) => io.observe(el));
  (root._nyxviraliRevealObservers = root._nyxviraliRevealObservers || []).push(io);
}

// ── Clipboard ──────────────────────────────────────────────────────────
function initClipboard(root = document) {
  if (root._nyxviraliClipboard) return;
  root._nyxviraliClipboard = true;
  root.addEventListener("click", (e) => {
    const btn = closestFrom(e, "[data-clipboard]");
    if (!btn) return;
    const sel = btn.dataset.clipboardTarget;
    const text = btn.dataset.clipboard || (sel ? $(sel)?.textContent ?? "" : "");
    const done = () => toast({ message: "Copied to clipboard", variant: "success", delay: 1600 });
    const fail = () => toast({ message: "Copy failed", variant: "danger", delay: 1600 });
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done).catch(fail);
    else { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (err) { fail(); } document.body.removeChild(ta); }
  });
}

// ── Password strength + toggle ─────────────────────────────────────────
function initPassword(root = document) {
  if (root._nyxviraliPassword) return;
  root._nyxviraliPassword = true;
  root.addEventListener("input", (e) => {
    if (!matchesFrom(e, ".nyxdf-password-field input")) return;
    const field = closestFrom(e, ".nyxdf-password-field");
    const bar = $(".nyxdf-password-strength .bar", field);
    if (!bar) return;
    const v = e.target.value;
    let score = 0;
    if (v.length >= 8) score++;
    if (/[A-Z]/.test(v) && /[a-z]/.test(v)) score++;
    if (/\d/.test(v) || /[^A-Za-z0-9]/.test(v)) score++;
    bar.className = "bar " + (score >= 3 ? "strong" : score === 2 ? "medium" : v ? "weak" : "");
  });
  root.addEventListener("click", (e) => {
    const toggle = closestFrom(e, ".nyxdf-password-toggle");
    if (!toggle) return;
    const field = toggle.closest(".nyxdf-password-field");
    const input = field?.querySelector("input");
    if (!input) return;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    toggle.textContent = show ? "🙈" : "👁";
    toggle.setAttribute("aria-label", show ? "Hide password" : "Show password");
    toggle.setAttribute("aria-pressed", String(show));
  });
}

// ── Tag input ──────────────────────────────────────────────────────────
function initTagInput(root = document) {
  if (root._nyxviraliTag) return;
  root._nyxviraliTag = true;
  root.addEventListener("keydown", (e) => {
    if (!matchesFrom(e, ".nyxdf-tag-input input")) return;
    const input = e.target;
    const wrap = input.closest(".nyxdf-tag-input");
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const v = input.value.trim().replace(/,$/, "");
      if (!v) return;
      if ([...wrap.querySelectorAll(".nyxdf-tag")].some((t) => t.dataset.tag === v)) { input.value = ""; return; }
      const tag = document.createElement("span");
      tag.className = "nyxdf-tag"; tag.dataset.tag = v;
      const span = document.createElement("span"); span.textContent = v;
      const btn = document.createElement("button"); btn.type = "button"; btn.setAttribute("aria-label", "Remove " + v); btn.textContent = "✕";
      tag.appendChild(span); tag.appendChild(btn);
      wrap.insertBefore(tag, input);
      input.value = "";
      dispatch(wrap, "tag:add", { value: v });
    }
    if (e.key === "Backspace" && !input.value) {
      const tags = wrap.querySelectorAll(".nyxdf-tag");
      tags[tags.length - 1]?.remove();
    }
  });
  root.addEventListener("click", (e) => {
    const btn = closestFrom(e, ".nyxdf-tag button");
    if (!btn) return;
    const tag = btn.closest(".nyxdf-tag");
    const wrap = tag.closest(".nyxdf-tag-input");
    dispatch(wrap, "tag:remove", { value: tag.dataset.tag });
    tag.remove();
  });
}

// ── Segmented control ──────────────────────────────────────────────────
function initSegmented(root = document) {
  $$(".nyxdf-btn-segmented, .segmented", root).forEach((seg) => {
    if (seg.dataset.nyxdfInit) return;
    seg.dataset.nyxdfInit = "1";
    if (!seg.getAttribute("role")) seg.setAttribute("role", "radiogroup");
    const btns = $$("[data-value]", seg);
    const input = seg.parentElement?.querySelector('input[type="hidden"]') || seg.querySelector('input[type="hidden"]');
    seg.style.setProperty("--n", btns.length);
    btns.forEach((b) => { if (!b.getAttribute("role")) b.setAttribute("role", "radio"); });
    const select = (value, fire) => {
      btns.forEach((b, i) => { const on = b.dataset.value == value; b.setAttribute("aria-checked", String(on)); b.classList.toggle("active", on); b.tabIndex = on ? 0 : -1; if (on) seg.style.setProperty("--index", i); });
      if (input && fire) { input.value = value; input.dispatchEvent(new Event("change")); }
    };
    btns.forEach((b) => b.addEventListener("click", () => select(b.dataset.value, true)));
    seg.addEventListener("keydown", (e) => {
      const active = seg.querySelector(".active");
      let idx = btns.indexOf(active);
      if (e.key === "ArrowRight" || e.key === "ArrowDown") { idx = idx < 0 ? 0 : (idx + 1) % btns.length; e.preventDefault(); }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") { idx = idx < 0 ? btns.length - 1 : (idx - 1 + btns.length) % btns.length; e.preventDefault(); }
      if (e.key === "Home") { idx = 0; e.preventDefault(); }
      if (e.key === "End") { idx = btns.length - 1; e.preventDefault(); }
      if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(e.key)) { select(btns[idx].dataset.value, true); btns[idx].focus(); }
    });
    select(input?.value || btns[0]?.dataset.value, false);
  });
}

// ── Range slider fill ──────────────────────────────────────────────────
function initRange(root = document) {
  $$(".nyxdf-form-range", root).forEach((r) => {
    if (r.dataset.nyxdfInit) return;
    r.dataset.nyxdfInit = "1";
    const update = () => {
      const min = r.hasAttribute("min") ? Number(r.min) : 0;
      const max = r.hasAttribute("max") ? Number(r.max) : 100;
      const range = max - min;
      if (range === 0) { r.style.setProperty("--p", "0%"); return; }
      r.style.setProperty("--p", ((r.value - min) / range * 100) + "%");
    };
    update();
    r.addEventListener("input", update);
  });
}

// ── Auto-resize textarea ───────────────────────────────────────────────
function initAutoResize(root = document) {
  $$(".nyxdf-form-control-auto-resize", root).forEach((ta) => {
    if (ta.dataset.nyxdfInit) return;
    ta.dataset.nyxdfInit = "1";
    const resize = () => { ta.style.height = "auto"; ta.style.height = ta.scrollHeight + "px"; };
    ta.addEventListener("input", resize);
    resize();
  });
}

// ── Smooth scroll ──────────────────────────────────────────────────────
function initSmoothScroll(root = document) {
  if (root._nyxviraliSmooth) return;
  root._nyxviraliSmooth = true;
  root.addEventListener("click", (e) => {
    const a = closestFrom(e, 'a[href^="#"]:not([data-toggle])');
    if (!a) return;
    const href = a.getAttribute("href");
    if (href === "#" || href === "") return;
    const target = $(href);
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" });
      target.setAttribute("tabindex", "-1");
      try { target.focus({ preventScroll: true }); } catch (err) {}
      history.pushState(null, "", href);
    }
  });
}

// ── Modal/offcanvas/collapse declarative wiring ────────────────────────
function initToggles(root = document) {
  if (root._nyxviraliToggles) return;
  root._nyxviraliToggles = true;
  root.addEventListener("click", (e) => {
    const trigger = closestFrom(e, '[data-toggle="modal"], [data-toggle="offcanvas"], [data-toggle="collapse"]');
    if (!trigger) return;
    e.preventDefault();
    const target = trigger.dataset.target || trigger.getAttribute("href");
    if (!target) return;
    const id = target.replace(/^#/, "");
    if (trigger.dataset.toggle === "modal") {
      const dlg = document.getElementById(id);
      if (!dlg) return;
      dlg.open ? closeModal(dlg) : openModal(dlg, trigger);
    } else if (trigger.dataset.toggle === "offcanvas") {
      const el = document.getElementById(id);
      if (!el) return;
      el.open ? closeOffcanvas(el, trigger) : openOffcanvas(el, trigger);
    } else if (trigger.dataset.toggle === "collapse") {
      const el = document.getElementById(id);
      if (!el) return;
      const open = el.classList.toggle("show");
      trigger.setAttribute("aria-expanded", String(open));
    }
  });
}

// ── Menu submenu toggle ────────────────────────────────────────────────
function initMenus(root = document) {
  $$(".nyxdf-menu", root).forEach((menu) => {
    if (menu.dataset.nyxdfInit) return;
    menu.dataset.nyxdfInit = "1";
    $$(".nyxdf-menu-toggle", menu).forEach((toggle) => {
      if (toggle.dataset.nyxdfInit) return;
      toggle.dataset.nyxdfInit = "1";
      toggle.addEventListener("click", () => {
        const open = toggle.getAttribute("aria-expanded") === "true";
        toggle.setAttribute("aria-expanded", String(!open));
      });
    });
  });
}

// ── Tooltip / popover positioning (mouseover/mouseout — bubbling) ──────
let activeTip = null, tipCleanup = null, activeRef = null;
function showTip(ref, type) {
  hideTip();
  const content = ref.dataset.tooltip || ref.dataset.title || ref.getAttribute("title") || "";
  const popoverContent = ref.dataset.popover || ref.dataset.content || "";
  if (type === "tooltip" && !content) return;
  if (type === "popover" && !popoverContent) return;
  const placement = ref.dataset.placement || "top";
  const el = document.createElement("div");
  el.className = type;
  el.setAttribute("role", type === "tooltip" ? "tooltip" : "dialog");
  if (type === "tooltip") {
    el.textContent = content;
  } else {
    const hdr = ref.dataset.popoverTitle;
    if (hdr) { const h = document.createElement("div"); h.className = "nyxdf-popover-header"; h.textContent = hdr; el.appendChild(h); }
    const body = document.createElement("div"); body.className = "nyxdf-popover-body"; body.textContent = popoverContent; el.appendChild(body);
    ref.setAttribute("aria-expanded", "true");
  }
  document.body.appendChild(el);
  tipCleanup = autoUpdate(ref, el, (r) => { el.dataset.placement = r.placement; }, { placement });
  requestAnimationFrame(() => el.classList.add("show"));
  activeTip = el;
  activeRef = ref;
}
function hideTip() {
  if (activeTip) {
    if (activeRef && activeRef.dataset.popover) activeRef.setAttribute("aria-expanded", "false");
    tipCleanup?.();
    activeTip.remove();
    activeTip = null; tipCleanup = null; activeRef = null;
  }
}
function initTooltips(root = document) {
  if (root._nyxviraliTip) return;
  root._nyxviraliTip = true;
  // mouseover/mouseout BUBBLE (unlike mouseenter/mouseleave) — check relatedTarget to avoid flicker
  root.addEventListener("mouseover", (e) => {
    const ref = closestFrom(e, "[data-tooltip]:not([data-placement='native']), [data-toggle='tooltip']");
    if (ref) { if (!ref.dataset.placement) ref.dataset.placement = "top"; showTip(ref, "tooltip"); }
  });
  root.addEventListener("mouseout", (e) => {
    const ref = closestFrom(e, "[data-tooltip], [data-toggle='tooltip']");
    if (ref && !ref.contains(e.relatedTarget)) hideTip();
  });
  root.addEventListener("focusin", (e) => {
    const ref = closestFrom(e, "[data-tooltip]:not([data-placement='native']), [data-toggle='tooltip']");
    if (ref) { if (!ref.dataset.placement) ref.dataset.placement = "top"; showTip(ref, "tooltip"); }
  });
  root.addEventListener("focusout", (e) => {
    const ref = closestFrom(e, "[data-tooltip], [data-toggle='tooltip']");
    if (ref && !ref.contains(e.relatedTarget)) hideTip();
  });
  root.addEventListener("click", (e) => {
    const ref = closestFrom(e, "[data-toggle='popover']");
    if (ref) { e.preventDefault(); e.stopPropagation(); if (activeRef === ref) hideTip(); else { showTip(ref, "popover"); ref.setAttribute("aria-haspopup", "dialog"); } return; }
    if (activeTip && !closestFrom(e, ".nyxdf-popover")) hideTip();
  });
  // Single keydown listener (guarded to document)
  if (!document._nyxviraliTipEsc) {
    document._nyxviraliTipEsc = true;
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") { hideTip(); if (activeDropdown) { activeDropdown._nyxviraliTrigger?.focus(); activeDropdown._nyxviraliClose?.(); activeDropdown = null; } } });
  }
}

// ── Modal/offcanvas backdrop + native close ────────────────────────────
function initDialogCleanup() {
  if (document._nyxviraliDialog) return;
  document._nyxviraliDialog = true;
  // Backdrop click: e.target === dialog means the backdrop was clicked
  document.addEventListener("click", (e) => {
    if (e.target.tagName === "DIALOG" && e.target.open) {
      if (e.target.classList.contains("nyxdf-offcanvas")) closeOffcanvas(e.target);
      else closeModal(e.target);
    }
  });
  // Native close event (Escape key on showModal dialog) — runs cleanup if closeModal didn't
  document.addEventListener("close", (e) => {
    if (e.target.tagName === "DIALOG") {
      if (closingDialogs.has(e.target)) return; // closeModal/closeOffcanvas already handled
      traps.get(e.target)?.();
      const t = e.target._nyxviraliTrigger;
      t?.setAttribute("aria-expanded", "false");
      dispatch(e.target, e.target.classList.contains("nyxdf-offcanvas") ? "offcanvas:close" : "modal:close", {});
      emit(e.target.classList.contains("nyxdf-offcanvas") ? "offcanvas:close" : "modal:close", e.target);
    }
  }, true);
}

// ── Rating keyboard (reading-direction semantics) ─────────────────────
function initRatings(root = document) {
  // radios in REVERSED DOM order (5…1) so sibling selectors can fill the
  // stars. Native radio arrow keys follow DOM order, so in LTR pressing
  // ArrowRight DECREASED the rating (measured: 3 → 2) — the opposite of
  // every platform convention. Arrows now follow the reading direction:
  // ArrowRight/Up increases in LTR (decreases in RTL), ArrowLeft/Down the
  // inverse, Home/End go to min/max.
  $$(".nyxdf-rating", root).forEach((group) => {
    if (group.dataset.nyxdfInit) return;
    group.dataset.nyxdfInit = "1";
    const inputs = $$("input[type='radio']", group);
    if (inputs.length < 2) return;
    const values = inputs.map((i) => Number(i.value)).filter((v) => !Number.isNaN(v));
    const minV = Math.min(...values), maxV = Math.max(...values);
    // star with an EMPTY <label for> (visual click target only), so every
    // radio announced as nameless "radio button, 3 of 5". Name each star.
    inputs.forEach((i) => {
      if (i.getAttribute("aria-label") || i.getAttribute("aria-labelledby")) return;
      const v = Number(i.value);
      if (!Number.isNaN(v)) i.setAttribute("aria-label", v + " of " + maxV + " stars");
    });
    const current = () => { const c = inputs.find((i) => i.checked); return c ? Number(c.value) : 0; };
    const set = (v) => {
      const target = inputs.find((i) => Number(i.value) === v) || inputs.find((i) => Number(i.value) === minV);
      // still moved the checked radio (measured live). Disabled radios stay
      // reachable in some assistive tech — never touch their state.
      if (!target || target.checked || target.disabled) return;
      target.checked = true;
      target.dispatchEvent(new Event("change", { bubbles: true }));
      target.focus();
    };
    group.addEventListener("keydown", (e) => {
      const rtl = getComputedStyle(group).direction === "rtl" ? -1 : 1;
      const inc = { ArrowRight: rtl, ArrowLeft: -rtl, ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (inc !== undefined) { e.preventDefault(); set(Math.max(minV, Math.min(maxV, current() + inc))); return; }
      if (e.key === "Home") { e.preventDefault(); set(minV); }
      else if (e.key === "End") { e.preventDefault(); set(maxV); }
    });
  });
}

// ── Progress (ARIA wiring) ────────────────────────────────────────────
function initProgress(root = document) {
  // div: no role, no value, no name. Screen readers announced nothing —
  // the bar is background-coloured div, so "60%" was literally invisible
  // to assistive tech. The init pass wires the APG pattern for free from
  // what the author already wrote: the role, min/max, a name (nearest
  // field label), and aria-valuenow parsed from the inline width.
  $$(".nyxdf-progress", root).forEach((p) => {
    if (p.dataset.nyxdfInit) return;
    p.dataset.nyxdfInit = "1";
    if (!p.getAttribute("role")) p.setAttribute("role", "progressbar");
    if (!p.hasAttribute("aria-valuemin")) p.setAttribute("aria-valuemin", "0");
    if (!p.hasAttribute("aria-valuemax")) p.setAttribute("aria-valuemax", "100");
    if (!p.getAttribute("aria-label")) {
      // Walk UP the ancestors, nearest first: a bar inside a card inside a
      // labelled qa-box must still find the qa-box label (closest() would
      // stop at the card, which owns no label).
      let n = p.parentElement, label = null;
      while (n && !label) {
        if (n.matches(".nyxdf-field, .qa-box, .nyxdf-card, section, li")) {
          label = n.querySelector("label, .nyxdf-form-label, .qa-label");
        }
        n = n.parentElement;
      }
      const txt = label ? label.textContent.trim() : "";
      if (txt) p.setAttribute("aria-label", txt);
    }
    if (p.classList.contains("nyxdf-progress-indeterminate")) {
      // An indeterminate bar has no value to announce — busy + a name is
      // the correct pattern.
      if (!p.getAttribute("aria-label")) p.setAttribute("aria-label", "Loading");
      p.setAttribute("aria-busy", "true");
      return;
    }
    let now = p.getAttribute("aria-valuenow");
    if (now == null) {
      const bar = p.querySelector(".nyxdf-progress-bar");
      const w = bar ? bar.style.width : "";
      if (w.trim().endsWith("%")) {
        now = String(Math.round(parseFloat(w)));
      } else if (bar) {
        const pw = p.getBoundingClientRect().width, bw = bar.getBoundingClientRect().width;
        if (pw > 0 && bw >= 0) now = String(Math.round((bw / pw) * 100));
      }
    }
    if (now != null) p.setAttribute("aria-valuenow", now);
  });
}

// ── Auto-init ─────────────────────────────────────────────────────────
// v1.0.3: teardown for the components that own per-element listeners or
// observers (navbar, carousel, scrollspy) and the reveal observers held on
// a root. Components that bind once per document (toggles, tooltips, …)
// keep their single guarded listener and are intentionally left running.
function destroy(el) {
  const root = (typeof el === "string" ? $(el) : el) || document;
  $$(".nyxdf-navbar, [data-nyxdf-navbar], .nyxdf-carousel, [data-nyxdf-carousel], [data-scrollspy]", root).forEach((inst) => inst._nyxviraliDestroy?.());
  if (root._nyxviraliRevealObservers) {
    root._nyxviraliRevealObservers.forEach((io) => io.disconnect());
    root._nyxviraliRevealObservers = [];
  }
}
function init(root = document) {
  // API so `npm run test:perf` can budget the synchronous init cost via
  // performance.getEntriesByName('nyxdf-init'). Guarded — no-op where the
  // timing API is unavailable.
  const mark = (typeof performance !== "undefined" && performance.mark) ? performance.mark.bind(performance) : null;
  if (mark) mark("nyxdf-init-start");
  initDialogCleanup();
  initToggles(root);
  initDismiss(root);
  initClipboard(root);
  initPassword(root);
  initTagInput(root);
  initSmoothScroll(root);
  initTooltips(root);
  initMenus(root);
  initNavbars(root);
  initAccordions(root);
  initDropdowns(root);
  initTabs(root);
  initCarousels(root);
  initComboboxes(root);
  initTrees(root);
  initScrollspy(root);
  initColorMode(root);
  initDropzones(root);
  initReveal(root);
  initSegmented(root);
  initRatings(root);
  initProgress(root);
  initRange(root);
  initAutoResize(root);
  if (mark) {
    mark("nyxdf-init-end");
    try { performance.measure("nyxdf-init", "nyxdf-init-start", "nyxdf-init-end"); } catch (e) { /* timing entries evicted — non-fatal */ }
  }
}

if (HAS_WINDOW) {
  document.readyState === "loading"
    ? document.addEventListener("DOMContentLoaded", () => init())
    : init();
}

// ── Public API ─────────────────────────────────────────────────────────
const Nyxvirali = {
  version: "1.0.8", reducedMotion: REDUCED,
  theme, openModal, closeModal, openOffcanvas, closeOffcanvas,
  toast, trapFocus, positionFloating, getInstance, dispatch,
  computePosition, on, off, emit, init, destroy,
  closeDropdown, showTip, hideTip,
};

// Expose as global for non-module usage
if (HAS_WINDOW) window.Nyxvirali = Nyxvirali;

// ── jQuery compat layer ────────────────────────────────────────────────
if (HAS_WINDOW && typeof window.jQuery !== "undefined") {
  const jq = window.jQuery;
  jq.fn.nyxviraliValidate = function (method) {
    if (method === "validate") { let ok = true; this.find("input,select,textarea").each(function () { if (!this.checkValidity()) ok = false; }); this.addClass("was-validated"); return this; }
    if (method === "reset") { this.removeClass("was-validated"); return this; }
    return this;
  };
  jq.fn.nyxviraliModal = function (action) { this.each(function () { action === "show" || action === "open" ? openModal(this) : closeModal(this); }); return this; };
  jq.fn.nyxviraliOffcanvas = function (action) { this.each(function () { action === "show" || action === "open" ? openOffcanvas(this) : closeOffcanvas(this); }); return this; };
}



// window.Nyxvirali is set by the runtime itself; auto-init runs on DOMContentLoaded.
})();
