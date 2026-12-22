(function () {
  'use strict';
  // ─── bundled: _instances.js ───
  const registry = new WeakMap();

  function getInstance(element, type) {
    if (!element || !type) return null;
    return registry.get(element)?.get(type) ?? null;
  }

  function setInstance(element, type, instance) {
    if (!element || !type || !instance) throw new TypeError("setInstance requires an element, type, and instance.");
    let instances = registry.get(element);
    if (!instances) {
      instances = new Map();
      registry.set(element, instances);
    }
    const previous = instances.get(type);
    if (previous && previous !== instance) {
      previous.dispose?.();
      instances = registry.get(element);
      if (!instances) {
        instances = new Map();
        registry.set(element, instances);
      }
    }
    instances.set(type, instance);
    return instance;
  }

  function removeInstance(element, type, expectedInstance) {
    if (!element || !type) return false;
    const instances = registry.get(element);
    if (!instances) return false;
    if (expectedInstance && instances.get(type) !== expectedInstance) return false;
    const removed = instances.delete(type);
    if (instances.size === 0) registry.delete(element);
    return removed;
  }

  class Component {
    constructor(element, type) {
      if (!element || typeof element.addEventListener !== "function") {
        throw new TypeError(`${type} component requires a DOM element.`);
      }
      this._el = element;
      this._type = type;
      this._disposers = [];
      this._disposed = false;
      setInstance(element, type, this);
    }

    on(target, eventName, handler, options) {
      if (this._disposed) throw new Error("Cannot bind events on a disposed component.");
      target.addEventListener(eventName, handler, options);
      this._disposers.push(() => target.removeEventListener(eventName, handler, options));
      return this;
    }

    addDisposer(disposer) {
      if (typeof disposer !== "function") throw new TypeError("A disposer must be a function.");
      if (this._disposed) disposer();
      else this._disposers.push(disposer);
      return this;
    }

    dispose() {
      if (this._disposed) return;
      this._disposed = true;
      for (const dispose of this._disposers.splice(0).reverse()) {
        try { dispose(); } catch { /* Continue releasing the remaining resources. */ }
      }
      removeInstance(this._el, this._type, this);
      this._el = null;
    }
  }

  function dispatch(element, name, detail = {}, options = {}) {
    if (!element?.dispatchEvent) return false;
    const EventConstructor = element.ownerDocument?.defaultView?.CustomEvent ?? globalThis.CustomEvent;
    if (typeof EventConstructor !== "function") return false;
    return element.dispatchEvent(new EventConstructor(`nyxvirali:${name}`, {
      bubbles: true,
      cancelable: options.cancelable ?? true,
      detail,
    }));
  }


  // ─── bundled: position.js ───
  const VIEWPORT_PADDING = 8;
  const OPPOSITE = Object.freeze({ top: "bottom", bottom: "top", left: "right", right: "left" });

  function clamp(value, min, max) {
    if (max < min) return min;
    return Math.min(Math.max(value, min), max);
  }

  function parsePlacement(placement) {
    const [side = "bottom", alignment = "center"] = String(placement).split("-");
    if (!Object.hasOwn(OPPOSITE, side)) throw new TypeError(`Unsupported placement side: ${side}`);
    if (!["start", "center", "end"].includes(alignment)) throw new TypeError(`Unsupported placement alignment: ${alignment}`);
    return { side, alignment };
  }

  function coordinates(anchor, floating, side, alignment, offset) {
    const isVertical = side === "top" || side === "bottom";
    let x;
    let y;
    if (isVertical) {
      x = alignment === "start" ? anchor.left
        : alignment === "end" ? anchor.right - floating.width
          : anchor.left + (anchor.width - floating.width) / 2;
      y = side === "top" ? anchor.top - floating.height - offset : anchor.bottom + offset;
    } else {
      x = side === "left" ? anchor.left - floating.width - offset : anchor.right + offset;
      y = alignment === "start" ? anchor.top
        : alignment === "end" ? anchor.bottom - floating.height
          : anchor.top + (anchor.height - floating.height) / 2;
    }
    return { x, y };
  }

  function overflowAmount(point, floating, viewport, padding) {
    return Math.max(0, padding - point.x)
      + Math.max(0, padding - point.y)
      + Math.max(0, point.x + floating.width + padding - viewport.width)
      + Math.max(0, point.y + floating.height + padding - viewport.height);
  }

  /** Calculate viewport-relative coordinates for a positioned element. */
  function computePosition(anchorEl, floatingEl, options = {}) {
    if (!anchorEl?.getBoundingClientRect || !floatingEl?.getBoundingClientRect) {
      throw new TypeError("computePosition expects anchor and floating elements.");
    }
    if (typeof window === "undefined") throw new Error("computePosition requires a browser window.");

    const {
      placement = "bottom",
      offset = 6,
      padding = VIEWPORT_PADDING,
      arrow = false,
    } = options;
    const { side: requestedSide, alignment } = parsePlacement(placement);
    const anchor = anchorEl.getBoundingClientRect();
    const floating = floatingEl.getBoundingClientRect();
    const viewport = { width: window.innerWidth, height: window.innerHeight };

    // `start`/`end` alignments are logical. Resolve them against the anchor's
    // direction so a `bottom-start` menu hugs the correct edge in RTL layouts.
    let physicalAlignment = alignment;
    try {
      const direction = anchorEl.isConnected && typeof getComputedStyle === "function"
        ? getComputedStyle(anchorEl).direction
        : "ltr";
      if (direction === "rtl") {
        if (alignment === "start") physicalAlignment = "end";
        else if (alignment === "end") physicalAlignment = "start";
      }
    } catch { /* Fall back to LTR when computed styles are unavailable. */ }

    let side = requestedSide;
    let point = coordinates(anchor, floating, side, physicalAlignment, offset);
    const opposite = OPPOSITE[side];
    const oppositePoint = coordinates(anchor, floating, opposite, physicalAlignment, offset);
    // Flip only when the opposite placement produces less total overflow.
    if (overflowAmount(point, floating, viewport, padding) > overflowAmount(oppositePoint, floating, viewport, padding)) {
      side = opposite;
      point = oppositePoint;
    }

    const x = clamp(point.x, padding, viewport.width - floating.width - padding);
    const y = clamp(point.y, padding, viewport.height - floating.height - padding);
    const isVertical = side === "top" || side === "bottom";
    const arrowData = arrow ? {
      x: isVertical ? clamp(anchor.left + anchor.width / 2 - x, 8, Math.max(8, floating.width - 8)) : null,
      y: isVertical ? null : clamp(anchor.top + anchor.height / 2 - y, 8, Math.max(8, floating.height - 8)),
      side,
    } : null;

    return { x, y, left: x, top: y, placement: `${side}${alignment === "center" ? "" : `-${alignment}`}`, side, alignment, arrow: arrowData };
  }

  /** Keep a floating element aligned while its anchor, viewport, or content changes. */
  function autoUpdate(anchorEl, floatingEl, update, options = {}) {
    if (typeof window === "undefined") throw new Error("autoUpdate requires a browser window.");
    if (!anchorEl || !floatingEl || typeof update !== "function") {
      throw new TypeError("autoUpdate expects an anchor, a floating element, and an update callback.");
    }
    let stopped = false;
    let frame = 0;
    const run = () => {
      if (stopped) return;
      const result = computePosition(anchorEl, floatingEl, options);
      Object.assign(floatingEl.style, {
        position: "fixed",
        top: `${result.y}px`,
        left: `${result.x}px`,
        right: "auto",
        bottom: "auto",
        margin: "0",
      });
      if (result.arrow && options.arrowElement) {
        options.arrowElement.style.left = result.arrow.x == null ? "" : `${result.arrow.x}px`;
        options.arrowElement.style.top = result.arrow.y == null ? "" : `${result.arrow.y}px`;
        options.arrowElement.dataset.side = result.arrow.side;
      }
      update(result);
    };
    const schedule = () => {
      if (stopped) return;
      if (typeof window.requestAnimationFrame === "function") {
        if (frame) window.cancelAnimationFrame(frame);
        frame = window.requestAnimationFrame(run);
      } else {
        run();
      }
    };
    run();
    const resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    resizeObserver?.observe(anchorEl);
    resizeObserver?.observe(floatingEl);
    window.addEventListener("resize", schedule, { passive: true });
    // Capture scroll events so scrolling any ancestor keeps the pair aligned.
    window.addEventListener("scroll", schedule, { passive: true, capture: true });

    return () => {
      stopped = true;
      if (frame && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }


  // ─── bundled: nyxvirali.js ───

  const COMPONENT_TYPES = ["navbar", "dropdown", "accordion", "tabs", "scrollspy", "offcanvas", "combobox", "tree", "carousel", "color-mode"];
  const modalDelegatedHandlers = new WeakMap();
  const dismissDelegatedHandlers = new WeakMap();
  const delegationScopes = new WeakMap();
  const delegationCounts = new WeakMap();
  let generatedId = 0;

  function nextUniqueId(prefix) {
    let id;
    do { id = `${prefix}-${++generatedId}`; }
    while (typeof document !== "undefined" && document.getElementById(id));
    return id;
  }

  function delegatedRoot(root) {
    if (root?.nodeType === 9 || root?.host) return root;
    return root?.ownerDocument || (typeof document === "undefined" ? null : document);
  }

  function getEventRoot(element) {
    return element?.getRootNode?.() || (typeof document === "undefined" ? null : document);
  }

  function retainDelegation(root) {
    const targetRoot = delegatedRoot(root);
    if (!targetRoot || delegationScopes.has(root)) return;
    delegationScopes.set(root, targetRoot);
    delegationCounts.set(targetRoot, (delegationCounts.get(targetRoot) ?? 0) + 1);
  }

  function releaseDelegation(root) {
    const targetRoot = delegationScopes.get(root);
    if (!targetRoot) return;
    delegationScopes.delete(root);
    const count = delegationCounts.get(targetRoot) ?? 0;
    if (count > 1) {
      delegationCounts.set(targetRoot, count - 1);
      return;
    }
    delegationCounts.delete(targetRoot);
    const modalHandler = modalDelegatedHandlers.get(targetRoot);
    if (modalHandler) { targetRoot.removeEventListener("click", modalHandler); modalDelegatedHandlers.delete(targetRoot); }
    const dismissHandler = dismissDelegatedHandlers.get(targetRoot);
    if (dismissHandler) { targetRoot.removeEventListener("click", dismissHandler); dismissDelegatedHandlers.delete(targetRoot); }
  }

  function queryAll(selector, root = document) {
    const matches = [...root.querySelectorAll(selector)];
    if (root.nodeType === 1 && typeof root.matches === "function" && root.matches(selector)) matches.unshift(root);
    return matches;
  }

  function escapeCSS(value) {
    if (typeof globalThis.CSS?.escape === "function") return globalThis.CSS.escape(String(value));
    // Defensive fallback only: every browser on the supported floor (see
    // unreachable dead code. Kept so the helper degrades safely in exotic
    // embedding hosts that lack CSS.escape.
    return String(value).replace(/[^a-zA-Z0-9_-]/g, (character) => `\\${character.codePointAt(0).toString(16)} `);
  }

  function findById(value, root = document) {
    if (value && typeof value === "object" && value.nodeType === 1) return value;
    const id = String(value ?? "").replace(/^#/, "");
    return id ? root.getElementById?.(id) ?? root.querySelector?.(`#${escapeCSS(id)}`) ?? null : null;
  }

  function getFocusable(container) {
    return [...container.querySelectorAll(
      'a[href], area[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), iframe, object, embed, [contenteditable="true"], [tabindex]:not([tabindex="-1"])'
    )].filter((element) => (
      !element.hidden
      && element.getAttribute("aria-hidden") !== "true"
      && !element.closest('[hidden], [inert], [aria-hidden="true"]')
      && element.tabIndex >= 0
    ));
  }

  /** Install a reusable Tab focus loop. Returns a disposer. */
  function trapFocus(container) {
    if (!container?.addEventListener) throw new TypeError("trapFocus requires a focusable container.");
    const hadTabIndex = container.hasAttribute("tabindex");
    const oldTabIndex = container.getAttribute("tabindex");
    const ownerDocument = container.ownerDocument ?? (typeof document === "undefined" ? null : document);
    const root = container.getRootNode?.();
    const getActiveElement = () => root?.activeElement ?? ownerDocument?.activeElement ?? null;
    if (!hadTabIndex) container.setAttribute("tabindex", "-1");
    const onKeydown = (event) => {
      if (event.key !== "Tab") return;
      const focusable = getFocusable(container);
      const activeElement = getActiveElement();
      if (!focusable.length) {
        event.preventDefault();
        container.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (activeElement === first || activeElement === container)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    container.addEventListener("keydown", onKeydown);
    return () => {
      container.removeEventListener("keydown", onKeydown);
      if (!hadTabIndex) container.removeAttribute("tabindex");
      else container.setAttribute("tabindex", oldTabIndex);
    };
  }

  function getElement(value) {
    if (typeof document === "undefined") return null;
    if (value && typeof value === "object" && value.nodeType === 1) return value;
    return findById(value);
  }

  function isNativeDialog(dialog) {
    const DialogElement = dialog?.ownerDocument?.defaultView?.HTMLDialogElement;
    return typeof DialogElement === "function"
      && dialog instanceof DialogElement
      && typeof dialog.showModal === "function";
  }

  function finishDialogClose(dialog, returnValue = "") {
    // A single monotonic close-sequence token per dialog replaces the two
    // interleaved booleans used before (_nyxviraliCloseHandled /
    // _nyxviraliIgnoreNextNativeClose). openDialog() bumps the epoch; every
    // close path — programmatic close(), the native `close` event, or an
    // engine's Escape handling racing the `cancel` listener — agrees on that
    // epoch number, and only the first finisher runs cleanup and fires
    // `hidden`. Later paths see the claimed epoch and no-op, so `hidden`
    // fires exactly once per open in any event ordering.
    const epoch = dialog._nyxviraliEpoch || 0;
    if (dialog._nyxviraliClosedEpoch === epoch) return false;
    dialog._nyxviraliClosedEpoch = epoch;
    dialog._nyxviraliFocusCleanup?.();
    dialog._nyxviraliFocusCleanup = null;
    const invoker = dialog._nyxviraliInvoker;
    dialog._nyxviraliInvoker = null;
    if (invoker?.isConnected && typeof invoker.focus === "function") invoker.focus();
    dispatch(dialog, "hidden", { returnValue }, { cancelable: false });
    return true;
  }

  function bindDialogLifecycle(dialog) {
    if (dialog._nyxviraliLifecycleBound) return;
    dialog._nyxviraliLifecycleBound = true;
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      closeDialog(dialog);
    });
    dialog.addEventListener("close", () => {
      const epoch = dialog._nyxviraliEpoch || 0;
      // A `close` triggered by our own closeDialog() already dispatched the
      // cancelable `hide` for this epoch; only an external close
      // (dialog.close() from page code, form method="dialog", Escape timing
      // races) still needs the non-cancelable `hide`, exactly once.
      if (dialog._nyxviraliHideEpoch !== epoch) {
        dialog._nyxviraliHideEpoch = epoch;
        dispatch(dialog, "hide", { returnValue: dialog.returnValue ?? "" }, { cancelable: false });
      }
      finishDialogClose(dialog, dialog.returnValue ?? "");
    });
  }

  function openDialog(dialog, invoker) {
    if (!dialog) return false;
    invoker ??= dialog.ownerDocument?.activeElement ?? null;
    if (dispatch(dialog, "show", { relatedTarget: invoker }) === false) return false;
    dialog._nyxviraliEpoch = (dialog._nyxviraliEpoch || 0) + 1;
    dialog._nyxviraliInvoker = invoker;
    if (isNativeDialog(dialog)) {
      bindDialogLifecycle(dialog);
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
      dialog.setAttribute("aria-modal", "true");
      dialog._nyxviraliFocusCleanup?.();
      dialog._nyxviraliFocusCleanup = trapFocus(dialog);
      (dialog.querySelector("[autofocus]") || getFocusable(dialog)[0] || dialog).focus?.();
    }
    dispatch(dialog, "shown", { relatedTarget: invoker }, { cancelable: false });
    return true;
  }

  function closeDialog(dialog, returnValue = "") {
    if (!dialog) return false;
    const open = isNativeDialog(dialog) ? dialog.open : dialog.hasAttribute("open");
    if (!open) return false;
    const value = String(returnValue);
    if (dispatch(dialog, "hide", { returnValue: value }) === false) return false;
    // Book the epoch's `hide` as dispatched so the native `close` event that
    // dialog.close() fires next does not dispatch a second `hide` — the old
    // boolean flip-flop (_nyxviraliIgnoreNextNativeClose) consumed exactly one
    // event and could double-fire under engine timing differences.
    dialog._nyxviraliHideEpoch = dialog._nyxviraliEpoch || 0;
    if (isNativeDialog(dialog)) {
      if (dialog.open) {
        dialog.close(value);
      }
    } else {
      dialog.removeAttribute("open");
      dialog.removeAttribute("aria-modal");
    }
    finishDialogClose(dialog, value);
    return true;
  }

  function theme(mode = "system", target) {
    if (typeof document === "undefined") return false;
    const element = target?.nodeType === 1 ? target : document.documentElement;
    if (!element) return false;
    if (!["light", "dark", "system"].includes(mode)) throw new TypeError("Theme must be 'light', 'dark', or 'system'.");
    if (mode === "system") element.removeAttribute("data-theme");
    else element.setAttribute("data-theme", mode);
    const buttons = element.querySelectorAll?.("[data-nyxvirali-theme]") ?? [];
    buttons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.nyxviraliTheme === mode)));
    dispatch(element, "themechange", { theme: mode }, { cancelable: false });
    return true;
  }

  function openModal(id, invoker) {
    const element = getElement(id);
    return openDialog(element, invoker);
  }

  function closeModal(id, returnValue = "") {
    return closeDialog(getElement(id), returnValue);
  }

  function toast(message, options = {}) {
    if (typeof document === "undefined") return null;
    const { duration = 5000, closeLabel = "Dismiss notification" } = options;
    // Variant allow-list (mirrors the SCSS modifiers): an unknown value would
    // only pollute the class attribute, but a caller typo should not inject
    // arbitrary class names either - fall back to the neutral info variant.
    const variant = ["info", "success", "warning", "danger"].includes(options.variant) ? options.variant : "info";
    let region = document.querySelector("[data-nyxvirali-toast-region]");
    if (!region) {
      region = document.createElement("div");
      region.className = "xvrl-toast-region";
      region.dataset.nyxviraliToastRegion = "";
      region.setAttribute("role", "region");
      region.setAttribute("aria-label", "Notifications");
      region.setAttribute("aria-live", "off");
      document.body.append(region);
    }
    let live = document.querySelector("[data-nyxvirali-live-region]");
    if (!live) {
      live = document.createElement("div");
      live.className = "xvrl-visually-hidden";
      live.dataset.nyxviraliLiveRegion = "";
      live.setAttribute("role", "status");
      live.setAttribute("aria-live", "polite");
      live.setAttribute("aria-atomic", "true");
      document.body.append(live);
    }
    live.textContent = String(message);

    const element = document.createElement("div");
    element.className = `xvrl-toast xvrl-toast--${variant}`;
    element.setAttribute("role", "group");
    const body = document.createElement("div");
    body.className = "xvrl-toast__body";
    body.textContent = String(message);
    const close = document.createElement("button");
    close.className = "xvrl-toast__close";
    close.type = "button";
    close.setAttribute("aria-label", closeLabel);
    close.textContent = "×";
    element.append(body, close);
    region.append(element);

    let timer = null;
    const dismiss = () => {
      if (!element.isConnected) return;
      if (timer !== null) window.clearTimeout(timer);
      element.remove();
      dispatch(region, "toastdismiss", { element }, { cancelable: false });
    };
    close.addEventListener("click", dismiss, { once: true });
    if (Number.isFinite(duration) && duration > 0) timer = window.setTimeout(dismiss, duration);
    return { element, close: dismiss };
  }

  function initNavbars(root) {
    for (const navbar of queryAll("[data-nyxvirali-navbar]", root)) {
      if (getInstance(navbar, "navbar")) continue;
      const instance = new Component(navbar, "navbar");
      const trigger = navbar.querySelector("[data-nyxvirali-navbar-toggle], .xvrl-navbar__toggle");
      const menuId = trigger?.getAttribute("aria-controls");
      const menu = (menuId && navbar.querySelector(`#${escapeCSS(menuId)}`)) || navbar.querySelector("[data-nyxvirali-navbar-menu], .xvrl-navbar__menu");
      if (!trigger || !menu) { instance.dispose(); continue; }
      if (!menu.id) menu.id = nextUniqueId("nyxvirali-navbar-menu");
      trigger.setAttribute("aria-controls", menu.id);
      const setOpen = (open) => {
        menu.dataset.open = String(open);
        trigger.setAttribute("aria-expanded", String(open));
        dispatch(navbar, open ? "navbaropen" : "navbarclose", {}, { cancelable: false });
      };
      instance.on(trigger, "click", () => setOpen(menu.dataset.open !== "true"));
      instance.on(navbar, "keydown", (event) => { if (event.key === "Escape") { setOpen(false); trigger.focus(); } });
      instance.on(menu, "click", (event) => { if (event.target.closest("a[href]")) setOpen(false); });
      setOpen(menu.dataset.open === "true");
    }
  }

  function initDropdowns(root) {
    for (const dropdown of queryAll("[data-nyxvirali-dropdown]", root)) {
      if (getInstance(dropdown, "dropdown")) continue;
      const trigger = dropdown.querySelector("[data-nyxvirali-dropdown-trigger]");
      const menu = dropdown.querySelector("[data-nyxvirali-dropdown-menu]");
      if (!trigger || !menu) continue;
      const instance = new Component(dropdown, "dropdown");
      menu.hidden = true;
      if (!menu.id) menu.id = nextUniqueId("nyxvirali-menu");
      if (!trigger.id) trigger.id = nextUniqueId("nyxvirali-menu-trigger");
      trigger.setAttribute("aria-controls", menu.id);
      trigger.setAttribute("aria-haspopup", "menu");
      trigger.setAttribute("aria-expanded", "false");
      if (!menu.hasAttribute("role")) menu.setAttribute("role", "menu");
      menu.setAttribute("aria-labelledby", trigger.id);
      menu.querySelectorAll("a[href], button:not([disabled])").forEach((item) => {
        if (!item.hasAttribute("role")) item.setAttribute("role", "menuitem");
      });
      let stopPosition = null;
      const eventRoot = getEventRoot(dropdown);

      const close = (restoreFocus = false) => {
        if (menu.hidden) return;
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
        stopPosition?.();
        stopPosition = null;
        dispatch(dropdown, "dropdownhide", {}, { cancelable: false });
        if (restoreFocus) trigger.focus();
      };
      const open = () => {
        if (dispatch(dropdown, "dropdownshow") === false) return;
        menu.hidden = false;
        trigger.setAttribute("aria-expanded", "true");
        try {
          stopPosition = autoUpdate(trigger, menu, (result) => {
            menu.dataset.placement = result.placement;
          }, { placement: trigger.dataset.nyxviraliPlacement || "bottom-start", offset: 6 });
        } catch { /* Positioning is progressive enhancement; static CSS remains available. */ }
        dispatch(dropdown, "dropdownshown", {}, { cancelable: false });
        menu.querySelector("[role='menuitem'], a[href], button:not([disabled])")?.focus();
      };
      instance.on(trigger, "click", () => menu.hidden ? open() : close());
      instance.on(eventRoot, "pointerdown", (event) => { if (!dropdown.contains(event.target)) close(); });
      instance.on(dropdown, "keydown", (event) => {
        if (event.key === "Escape") { close(true); return; }
        if (!menu.hidden && ["ArrowDown", "ArrowUp"].includes(event.key)) {
          const items = [...menu.querySelectorAll("[role='menuitem']:not([aria-disabled='true']), a[href], button:not([disabled])")];
          if (!items.length) return;
          event.preventDefault();
          // Prefer the event root's active element so menus inside shadow DOM
          // track focus correctly; fall back to the document for legacy setups.
          const active = eventRoot?.activeElement ?? dropdown.ownerDocument?.activeElement ?? null;
          const current = items.indexOf(active);
          const direction = event.key === "ArrowDown" ? 1 : -1;
          items[(current + direction + items.length) % items.length].focus();
        }
      });
      instance.on(menu, "click", (event) => { if (event.target.closest("[role='menuitem'], [data-nyxvirali-dropdown-close]")) close(); });
      instance.addDisposer(() => stopPosition?.());
    }
  }

  function initAccordions(root) {
    for (const group of queryAll("[data-nyxvirali-accordion]", root)) {
      if (getInstance(group, "accordion")) continue;
      const instance = new Component(group, "accordion");
      for (const detail of group.querySelectorAll("details")) {
        instance.on(detail, "toggle", () => {
          if (detail.open) group.querySelectorAll("details[open]").forEach((other) => { if (other !== detail) other.open = false; });
        });
      }
    }
  }

  function initTabs(root) {
    for (const group of queryAll("[data-nyxvirali-tabs]", root)) {
      if (getInstance(group, "tabs")) continue;
      const instance = new Component(group, "tabs");
      const tabs = [...group.querySelectorAll("[data-nyxvirali-tab]")];
      if (!tabs.length) { instance.dispose(); continue; }
      // Panels are addressed through each tab's `aria-controls`, not by
      // descending from the tablist — valid markup keeps panels outside the
      // tablist container (and the same lookup still finds legacy in-group panels).
      const panels = [...new Set(tabs
        .map((tab) => {
          const panelId = tab.getAttribute("aria-controls");
          return panelId ? findById(panelId, getEventRoot(group)) : null;
        })
        .filter(Boolean))];
      if (!group.hasAttribute("role")) group.setAttribute("role", "tablist");
      tabs.forEach((tab) => {
        if (!tab.id) tab.id = nextUniqueId("nyxvirali-tab");
        tab.setAttribute("role", "tab");
        const panelId = tab.getAttribute("aria-controls");
        const panel = panelId ? panels.find((item) => item.id === panelId) : null;
        if (panel) {
          panel.setAttribute("role", "tabpanel");
          panel.setAttribute("aria-labelledby", tab.id);
          if (!panel.hasAttribute("tabindex")) panel.setAttribute("tabindex", "0");
        }
      });
      const activate = (selected, moveFocus = false) => {
        tabs.forEach((tab) => {
          const active = tab === selected;
          tab.setAttribute("aria-selected", String(active));
          tab.tabIndex = active ? 0 : -1;
          if (active) tab.classList.add("is-active"); else tab.classList.remove("is-active");
        });
        panels.forEach((panel) => {
          const active = panel.id === selected.getAttribute("aria-controls");
          panel.hidden = !active;
        });
        if (moveFocus) selected.focus();
        dispatch(group, "tabchange", { tab: selected }, { cancelable: false });
      };
      tabs.forEach((tab, index) => {
        instance.on(tab, "click", () => activate(tab));
        instance.on(tab, "keydown", (event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const direction = getComputedStyle(group).direction === "rtl" ? -1 : 1;
          const step = event.key === "ArrowRight" ? direction : -direction;
          const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
            : (index + step + tabs.length) % tabs.length;
          activate(tabs[nextIndex], true);
        });
      });
      const initial = tabs.find((tab) => tab.getAttribute("aria-selected") === "true") || tabs[0];
      if (initial) activate(initial);
    }
  }

  function initScrollspy(root) {
    if (typeof IntersectionObserver !== "function") return;
    for (const spy of queryAll("[data-nyxvirali-scrollspy]", root)) {
      if (getInstance(spy, "scrollspy")) continue;
      const instance = new Component(spy, "scrollspy");
      const selector = spy.dataset.nyxviraliScrollspy;
      let sections;
      try { sections = [...getEventRoot(spy).querySelectorAll(selector)]; } catch { instance.dispose(); continue; }
      if (!sections.length) { instance.dispose(); continue; }
      const links = [...spy.querySelectorAll("a[href^='#']")];
      const observer = new IntersectionObserver((entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;
        if (!visible.target.id) return;
        const id = `#${escapeCSS(visible.target.id)}`;
        links.forEach((link) => {
          const active = link.getAttribute("href") === id;
          if (active) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
      }, { rootMargin: "-15% 0px -65% 0px", threshold: [0, .2, .5, 1] });
      sections.forEach((section) => observer.observe(section));
      instance.addDisposer(() => observer.disconnect());
    }
  }

  function initOffcanvas(root) {
    for (const panel of queryAll("[data-nyxvirali-offcanvas]", root)) {
      if (getInstance(panel, "offcanvas")) continue;
      const instance = new Component(panel, "offcanvas");
      const eventRoot = getEventRoot(panel);
      const matchingTriggers = () => [...eventRoot.querySelectorAll("[data-nyxvirali-offcanvas-open]")]
        .filter((trigger) => trigger.dataset.nyxviraliOffcanvasOpen === panel.id);
      const syncTriggers = (open = panel.hasAttribute("open")) => {
        matchingTriggers().forEach((trigger) => {
          trigger.setAttribute("aria-controls", panel.id);
          trigger.setAttribute("aria-haspopup", "dialog");
          trigger.setAttribute("aria-expanded", String(open));
        });
      };
      const onClose = () => {
        const closed = closeDialog(panel);
        syncTriggers(closed ? false : panel.hasAttribute("open"));
      };
      syncTriggers();
      instance.on(panel, "click", (event) => {
        if (event.target.closest("[data-nyxvirali-offcanvas-close]")) onClose();
      });
      instance.on(eventRoot, "click", (event) => {
        const opener = event.target.closest("[data-nyxvirali-offcanvas-open]");
        if (opener && opener.dataset.nyxviraliOffcanvasOpen === panel.id) {
          opener.setAttribute("aria-controls", panel.id);
          opener.setAttribute("aria-haspopup", "dialog");
          const opened = openDialog(panel, opener);
          syncTriggers(opened || panel.hasAttribute("open"));
        }
      });
      instance.on(panel, "close", () => syncTriggers(false));
    }
  }

  function initModalTriggers(root) {
    const targetRoot = delegatedRoot(root);
    if (!targetRoot || modalDelegatedHandlers.has(targetRoot)) return;
    const handler = (event) => {
      const target = event.target?.closest?.("[data-nyxvirali-modal-open], [data-nyxvirali-modal-close]");
      if (!target) return;
      if (target.hasAttribute("data-nyxvirali-modal-open")) {
        openDialog(findById(target.dataset.nyxviraliModalOpen, target.getRootNode()), target);
      }
      if (target.hasAttribute("data-nyxvirali-modal-close")) closeModal(target.closest("dialog"), target.dataset.returnValue || "");
    };
    targetRoot.addEventListener("click", handler);
    modalDelegatedHandlers.set(targetRoot, handler);
  }

  function initComboboxes(root) {
    for (const wrapper of queryAll("[data-nyxvirali-combobox]", root)) {
      if (getInstance(wrapper, "combobox")) continue;
      const instance = new Component(wrapper, "combobox");
      const input = wrapper.querySelector("[data-nyxvirali-combobox-input]");
      const list = wrapper.querySelector("[data-nyxvirali-combobox-list]");
      if (!input || !list) { instance.dispose(); continue; }
      const options = [...list.querySelectorAll("[data-nyxvirali-combobox-option]")];
      if (!input.hasAttribute("role")) input.setAttribute("role", "combobox");
      input.setAttribute("aria-autocomplete", "list");
      input.setAttribute("aria-expanded", "false");
      if (!list.id) list.id = nextUniqueId("nyxvirali-combobox");
      input.setAttribute("aria-controls", list.id);
      input.setAttribute("aria-haspopup", "listbox");
      list.setAttribute("role", "listbox");
      options.forEach((option) => {
        option.setAttribute("role", "option");
        if (!option.id) option.id = nextUniqueId("nyxvirali-option");
      });
      let activeIndex = -1;
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      const visibleOptions = () => options.filter((option) => !option.hidden && option.getAttribute("aria-disabled") !== "true");
      const eventRoot = getEventRoot(wrapper);
      const setActive = (index) => {
        const visible = visibleOptions();
        activeIndex = index >= 0 && visible.length ? index % visible.length : -1;
        options.forEach((option) => option.setAttribute("aria-selected", String(visible[activeIndex] === option)));
        if (activeIndex >= 0) input.setAttribute("aria-activedescendant", visible[activeIndex].id);
        else input.removeAttribute("aria-activedescendant");
      };
      const closeList = () => {
        list.hidden = true;
        input.setAttribute("aria-expanded", "false");
        setActive(-1);
      };
      const filter = () => {
        const term = input.value.trim().toLocaleLowerCase();
        options.forEach((option) => { option.hidden = !option.textContent.toLocaleLowerCase().includes(term); });
        list.hidden = visibleOptions().length === 0;
        input.setAttribute("aria-expanded", String(!list.hidden));
        setActive(-1);
      };
      instance.on(input, "input", filter);
      instance.on(input, "keydown", (event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          if (list.hidden) filter();
          const direction = event.key === "ArrowDown" ? 1 : -1;
          const visible = visibleOptions();
          if (activeIndex < 0 && visible.length) setActive(direction > 0 ? 0 : visible.length - 1);
          else if (visible.length) setActive((activeIndex + direction + visible.length) % visible.length);
        }
        if (event.key === "Enter" && (activeIndex >= 0 || visibleOptions().length === 1)) {
          event.preventDefault();
          // With nothing highlighted but exactly one visible option, commit that
          // option — the common "type until one match remains" flow.
          const option = visibleOptions()[activeIndex >= 0 ? activeIndex : 0];
          input.value = option.textContent.trim();
          closeList();
          input.dispatchEvent(new Event("change", { bubbles: true }));
        }
        if (event.key === "Escape") closeList();
      });
      instance.on(list, "click", (event) => {
        const option = event.target.closest("[data-nyxvirali-combobox-option]");
        if (!option || option.hidden || option.getAttribute("aria-disabled") === "true") return;
        input.value = option.textContent.trim(); closeList(); input.dispatchEvent(new Event("change", { bubbles: true })); input.focus();
      });
      instance.on(input, "focus", filter);
      instance.on(eventRoot, "pointerdown", (event) => { if (!wrapper.contains(event.target)) closeList(); });
    }
  }

  function initTrees(root) {
    for (const tree of queryAll("[data-nyxvirali-tree]", root)) {
      if (getInstance(tree, "tree")) continue;
      const instance = new Component(tree, "tree");
      const nodes = [...tree.querySelectorAll("[data-nyxvirali-tree-node]")];
      const getPanel = (node) => {
        const controlledId = node.getAttribute("aria-controls");
        if (controlledId) return findById(controlledId, getEventRoot(node));
        return node.closest("[data-nyxvirali-tree-item]")?.querySelector(":scope > [data-nyxvirali-tree-children]") ?? null;
      };
      const setExpanded = (node, expanded) => {
        const panel = getPanel(node);
        if (!panel) return;
        node.setAttribute("aria-expanded", String(expanded));
        panel.hidden = !expanded;
        dispatch(tree, "treechange", { node, expanded }, { cancelable: false });
      };
      const visibleNodes = () => nodes.filter((node) => !node.closest("[hidden]"));
      nodes.forEach((node) => {
        const panel = getPanel(node);
        if (panel && node.hasAttribute("aria-expanded")) panel.hidden = node.getAttribute("aria-expanded") !== "true";
        instance.on(node, "click", () => {
          if (!getPanel(node)) return;
          setExpanded(node, node.getAttribute("aria-expanded") !== "true");
        });
        instance.on(node, "keydown", (event) => {
          const visible = visibleNodes();
          const current = visible.indexOf(node);
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const direction = event.key === "ArrowDown" ? 1 : -1;
            visible[(current + direction + visible.length) % visible.length]?.focus();
          } else if (event.key === "ArrowRight") {
            const childPanel = getPanel(node);
            if (!childPanel) return;
            event.preventDefault();
            if (node.getAttribute("aria-expanded") !== "true") setExpanded(node, true);
            else childPanel.querySelector("[data-nyxvirali-tree-node]")?.focus();
          } else if (event.key === "ArrowLeft") {
            event.preventDefault();
            if (node.getAttribute("aria-expanded") === "true") setExpanded(node, false);
            else node.closest("[data-nyxvirali-tree-item]")?.parentElement?.closest("[data-nyxvirali-tree-item]")?.querySelector(":scope > [data-nyxvirali-tree-node]")?.focus();
          } else if (event.key === "Home" || event.key === "End") {
            event.preventDefault();
            (event.key === "Home" ? visible[0] : visible.at(-1))?.focus();
          }
        });
      });
    }
  }

  function initCarousels(root) {
    for (const carousel of queryAll("[data-nyxvirali-carousel]", root)) {
      if (getInstance(carousel, "carousel")) continue;
      const track = carousel.querySelector("[data-nyxvirali-carousel-track]");
      if (!track) continue;
      const instance = new Component(carousel, "carousel");
      if (!carousel.hasAttribute("role")) carousel.setAttribute("role", "region");
      if (!carousel.hasAttribute("aria-roledescription")) carousel.setAttribute("aria-roledescription", "carousel");
      if (!carousel.hasAttribute("aria-label") && !carousel.hasAttribute("aria-labelledby")) carousel.setAttribute("aria-label", "Carousel");
      const previous = carousel.querySelector("[data-nyxvirali-carousel-prev]");
      const next = carousel.querySelector("[data-nyxvirali-carousel-next]");
      if (previous && !previous.hasAttribute("aria-label")) previous.setAttribute("aria-label", "Previous slide");
      if (next && !next.hasAttribute("aria-label")) next.setAttribute("aria-label", "Next slide");
      const slides = [...track.querySelectorAll("[data-nyxvirali-carousel-slide]")];
      slides.forEach((slide, index) => {
        if (!slide.id) slide.id = nextUniqueId("nyxvirali-slide");
        slide.setAttribute("aria-roledescription", "slide");
        if (!slide.hasAttribute("aria-label")) slide.setAttribute("aria-label", `${index + 1} of ${slides.length}`);
      });
      if (!track.hasAttribute("tabindex")) track.setAttribute("tabindex", "0");
      const dots = [...carousel.querySelectorAll("[data-nyxvirali-carousel-dot]")];
      dots.forEach((dot, index) => {
        if (!dot.hasAttribute("aria-label")) dot.setAttribute("aria-label", `Go to slide ${index + 1}`);
        if (slides[index]) dot.setAttribute("aria-controls", slides[index].id);
      });
      const motionQuery = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
      let reducedMotion = motionQuery?.matches ?? false;
      const onMotionChange = () => { reducedMotion = Boolean(motionQuery?.matches); };
      motionQuery?.addEventListener?.("change", onMotionChange);
      instance.addDisposer(() => motionQuery?.removeEventListener?.("change", onMotionChange));
      const isRtl = () => getComputedStyle(track).direction === "rtl";
      const update = () => {
        // Measure edges with rects instead of `scrollLeft`: RTL scroll offsets are
        // negative in Chromium/Firefox and positive in WebKit, so raw values are
        // not portable. Distance from the inline-start edge is.
        const trackRect = track.getBoundingClientRect();
        const firstSlide = slides[0]?.getBoundingClientRect();
        const lastSlide = slides[slides.length - 1]?.getBoundingClientRect();
        if (previous) {
          previous.disabled = !firstSlide
            || Math.abs(isRtl() ? firstSlide.right - trackRect.right : firstSlide.left - trackRect.left) < 2;
        }
        if (next) {
          next.disabled = !lastSlide
            || Math.abs(isRtl() ? trackRect.left - lastSlide.left : lastSlide.right - trackRect.right) < 2;
        }
        if (slides.length && dots.length) {
          let active = 0;
          let distance = Infinity;
          slides.forEach((slide, index) => {
            const rect = slide.getBoundingClientRect();
            const currentDistance = Math.abs(rect.left + rect.width / 2 - (trackRect.left + track.clientWidth / 2));
            if (currentDistance < distance) { active = index; distance = currentDistance; }
          });
          dots.forEach((dot, index) => dot.setAttribute("aria-current", String(index === active)));
        }
      };
      const move = (direction) => {
        // `scrollBy` uses physical offsets, so flip the sign in RTL to keep
        // "next" moving toward the inline end.
        const rtlFactor = isRtl() ? -1 : 1;
        const amount = Math.max(track.clientWidth * .85, 1) * direction * rtlFactor;
        track.scrollBy({ left: amount, behavior: reducedMotion ? "auto" : "smooth" });
      };
      if (previous) instance.on(previous, "click", () => move(-1));
      if (next) instance.on(next, "click", () => move(1));
      dots.forEach((dot, index) => instance.on(dot, "click", () => {
        slides[index]?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest", inline: "start" });
      }));
      instance.on(track, "scroll", update, { passive: true });
      if (typeof ResizeObserver === "function") {
        const observer = new ResizeObserver(update);
        observer.observe(track);
        slides.forEach((slide) => observer.observe(slide));
        instance.addDisposer(() => observer.disconnect());
      }
      update();
    }
  }

  function initColorModes(root) {
    for (const picker of queryAll("[data-nyxvirali-color-mode], .xvrl-color-mode", root)) {
      if (getInstance(picker, "color-mode")) continue;
      const instance = new Component(picker, "color-mode");
      const buttons = [...picker.querySelectorAll("[data-nyxvirali-theme]")];
      const themeRoot = picker.closest("[data-theme-root]") || document.documentElement;
      const currentTheme = themeRoot.getAttribute("data-theme") || "system";
      buttons.forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.nyxviraliTheme === currentTheme));
        instance.on(button, "click", () => theme(button.dataset.nyxviraliTheme, themeRoot));
      });
    }
  }

  function initDismiss(root) {
    const targetRoot = delegatedRoot(root);
    if (!targetRoot || dismissDelegatedHandlers.has(targetRoot)) return;
    const handler = (event) => {
      const button = event.target?.closest?.("[data-nyxvirali-dismiss]");
      if (!button) return;
      const targetSelector = button.getAttribute("data-nyxvirali-dismiss-target");
      let target = null;
      if (targetSelector) {
        try { target = targetRoot.querySelector(targetSelector); } catch { return; }
      } else {
        target = button.closest("[data-nyxvirali-dismissible], [data-nyxvirali-dismissable]") || button.parentElement;
      }
      if (!target || dispatch(target, "dismiss") === false) return;
      target.remove();
      dispatch(target, "dismissed", {}, { cancelable: false });
    };
    targetRoot.addEventListener("click", handler);
    dismissDelegatedHandlers.set(targetRoot, handler);
  }

  function init(root = typeof document === "undefined" ? null : document) {
    if (!root?.querySelectorAll) return () => { };
    retainDelegation(root);
    initNavbars(root);
    initDropdowns(root);
    initAccordions(root);
    initTabs(root);
    initScrollspy(root);
    initOffcanvas(root);
    initComboboxes(root);
    initTrees(root);
    initCarousels(root);
    initColorModes(root);
    initModalTriggers(root);
    initDismiss(root);
    return () => dispose(root);
  }

  function dispose(root = typeof document === "undefined" ? null : document) {
    if (!root?.querySelectorAll) return;
    // Single DOM traversal: check every component registry per element
    // instead of one full-DOM-pass per component type (previously 10 × N
    // traversals — costly for SPA integrators calling dispose() on every
    // route change; WeakMap lookups are cheap, walks are not).
    for (const element of queryAll("*", root)) {
      for (const type of COMPONENT_TYPES) getInstance(element, type)?.dispose();
    }
    releaseDelegation(root);
  }

  function getComponentInstance(element, type) {
    return getInstance(element, type);
  }

  function disposeComponent(element, type) {
    if (type) return getInstance(element, type)?.dispose() ?? false;
    let disposed = false;
    for (const kind of COMPONENT_TYPES) {
      const instance = getInstance(element, kind);
      if (instance) { instance.dispose(); disposed = true; }
    }
    return disposed;
  }

  function position(anchor, floating, options = {}) {
    return computePosition(anchor, floating, options);
  }

  const Nyxvirali = Object.freeze({
    init, dispose, theme, openModal, closeModal, toast, trapFocus,
    getInstance: getComponentInstance,
    disposeComponent,
    position,
  });

  if (typeof document !== "undefined") {
    const start = () => init(document);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  }

  if (typeof window !== "undefined" && !window.Nyxvirali) window.Nyxvirali = Nyxvirali;



  // window.Nyxvirali is set by the runtime itself; auto-init runs on DOMContentLoaded.
})();
