/*! Nyxvirali UI v3 — position.js · flip/shift collision-aware, containing-block-aware positioning · MIT */
const PAD = 8;

function overflow(rect, vw, vh) {
  return {
    top: rect.top < PAD, bottom: rect.bottom > vh - PAD,
    left: rect.left < PAD, right: rect.right > vw - PAD,
  };
}

export function computePosition(anchor, floating, { placement = "bottom", offset = 6, arrowEl = null } = {}) {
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

export function autoUpdate(anchor, floating, update, opts = {}) {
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
