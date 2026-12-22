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
export function computePosition(anchorEl, floatingEl, options = {}) {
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
export function autoUpdate(anchorEl, floatingEl, update, options = {}) {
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
