export type SnowDirection =
  | 'classic'
  | 'down' | 'up' | 'left' | 'right'
  | 'down-left' | 'down-right' | 'up-left' | 'up-right'
  | 'top-to-bottom' | 'bottom-to-top' | 'left-to-right' | 'right-to-left'
  | number; // degrees: 0 = right, 90 = down, 180 = left, 270 = up

export type SnowShape = 'circle' | 'square' | 'star' | 'diamond';

export type SnowImageSource = string | HTMLImageElement | HTMLCanvasElement | ImageBitmap;

export interface SnowEffectOptions {
  /** true = white snow (dark backgrounds), false = slate snow. Default: true */
  isDark?: boolean;
  /** Number of flakes. Default: 100. Non-finite/negative values are clamped to 0,
   *  values above 4000 are clamped to 4000 (with a console warning). */
  particleCount?: number;
  /** Default: true in December only. Strictly boolean — other types are
   *  treated as false with a console warning. */
  enableSnow?: boolean;
  /** Default: document.body (fullscreen). Any other element fills that element.
   *  Must be a DOM element — a string selector is not supported and throws a TypeError.
   *  A null or other falsy value ('' / 0 / false / NaN) warns and falls back to
   *  document.body. */
  container?: HTMLElement;
  /** Default: 9999 */
  zIndex?: number;

  /** Default: 'classic' (original flow) */
  direction?: SnowDirection;
  /** Speed multiplier. Default: 1 */
  speed?: number;
  /** Sideways sway amplitude. Default: 0.5 */
  sway?: number;
  /** Built-in shape(s). Default: 'circle'. Arrays are capped at 64 entries. */
  shape?: SnowShape | SnowShape[];
  /** Text / emoji particles, e.g. ['❄', '🎄']. Arrays are capped at 64 entries. */
  symbols?: string | string[];
  /** Image particles. Only http:, https:, data: and blob: URLs (or relative paths)
   *  are fetched; other schemes are rejected with a warning. Sources are normalized
   *  like the WHATWG URL parser before classification, so whitespace/control-character
   *  variants of dangerous schemes (e.g. '\tjavascript:…') are refused too.
   *  Capped at 64 entries and 64 KB (65,536 UTF-8 bytes) per string entry
   *  (longer entries are skipped with a warning); duplicate URLs are
   *  de-duplicated to one sprite set. */
  images?: SnowImageSource | SnowImageSource[];
  /** CSS colour(s) for shapes and text glyphs. Arrays are capped at 64 entries. */
  color?: string | string[];
  /** 0..1. Default: 0.8 for shapes, 1 for symbols/images. Out-of-range values
   *  clamp with a console warning; non-numeric values fall back to the default. */
  opacity?: number;
  /** true, or a speed multiplier. Default: false */
  rotation?: boolean | number;
  /** FPS cap. 0 = uncapped, otherwise minimum 1. Default: 60. Non-numeric
   *  values fall back to 60 with a console warning. */
  maxFps?: number;
  /** Canvas pixel ratio, or 'auto' (device ratio, max 2). Default: 1 */
  pixelRatio?: number | 'auto';
  /** Distinct pre-rendered sizes per symbol. Default: 6 */
  sizeSteps?: number;
  /** Font for `symbols` */
  fontFamily?: string;
  /** Draw a still frame instead of animating when the user prefers reduced motion. Default: true */
  respectReducedMotion?: boolean;
  /** Stop the loop entirely when the tab/page is hidden, so no CPU/GPU is spent on invisible snow. Default: true */
  pauseWhenHidden?: boolean;
  /** Stop the loop when the canvas is scrolled off-screen (non-fullscreen only). Default: true */
  pauseWhenOffscreen?: boolean;
  /** Particle diameter in px, or [min, max]. Clamped to 512px per axis for sprites;
   *  the total sprite pixel area is budgeted per instance (excess item types are
   *  truncated with a warning). Default: [2, 8] (dots) / [12, 24] (symbols, images) */
  size?: number | [number, number];
}

export class SnowEffect {
  constructor(options?: SnowEffectOptions);
  readonly options: SnowEffectOptions;
  readonly canvas: HTMLCanvasElement | null;
  isRunning: boolean;
  init(): this;
  start(): this;
  stop(): this;
  /** Pause the animation loop manually (canvas keeps the last frame). Idempotent; safe after destroy(). */
  pause(): this;
  /** Resume the loop after pause(). Idempotent; no-op after destroy(). A system
   *  pause (hidden tab, off-screen canvas, reduced motion) is re-evaluated, not bypassed. */
  resume(): this;
  setTheme(isDark: boolean): this;
  setDirection(direction: SnowDirection): this;
  setOptions(options: Partial<Omit<SnowEffectOptions, 'container'>>): this;
  refresh(): this;
  destroy(): this;
}

export default SnowEffect;
