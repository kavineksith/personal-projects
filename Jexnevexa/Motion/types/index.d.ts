// TypeScript definitions for JexMotion.js v2.0.6
// Mirrors the public API documented in README.md.

/** One renderable element definition. */
export interface JexMotionElement {
  /** Inline SVG markup (recommended: use fill="currentColor"). */
  svg?: string;
  /** External .svg URL or raster image URL. */
  src?: string;
  /**
   * Raster image source. A string is treated exactly like `src` (loaded
   * through the same scheme-checked path); an already-loaded Image is
   * accepted with its `.src` reused. Only raster images load (SVG markup
   * must use `svg`).
   */
  image?: HTMLImageElement | string;
  /** Optional stable id (auto-generated otherwise). */
  id?: string;
  /** Spawn weight (default 1). */
  weight?: number;
  /** Base pixel width (default 24). */
  baseSize?: number;
}

export interface JexMotionLayerOptions {
  enabled?: boolean;
  /** Fraction of `count` allocated to this layer. */
  density?: number;
  /** Baked blur in px (background haze). */
  blur?: number;
  /** Wind exposure + parallax factor 0..1. */
  depth?: number;
  scaleRange?: [number, number];
  opacityRange?: [number, number];
}

export interface JexMotionWindOptions {
  /** Compass degrees: 0 up, 90 right, 180 down, 270 left. */
  direction?: number;
  /** Base wind px/s. */
  strength?: number;
  /** 0..1 gustiness. */
  gust?: number;
  /** 0..1 how much the direction wanders on its own. */
  wander?: number;
  /** Max degrees the wander can swing the heading (default 32). */
  wanderAmp?: number;
}

export interface JexMotionColorOptions {
  mode?: 'auto' | 'mono' | 'custom';
  palette?: string[];
  /** Global hue rotation deg (for hard-colored SVGs too). */
  hue?: number;
  saturation?: number;
  brightness?: number;
}

export interface JexMotionSpeedOptions {
  /** Global tempo multiplier 0..10. */
  global?: number;
}

export interface JexMotionFlowOptions {
  /** Flutter amplitude multiplier. */
  sway?: number;
  /** Tumble/spin multiplier. */
  tumble?: number;
}

export interface JexMotionInteractionOptions {
  /** Cursor movement stirs nearby particles. */
  pointer?: boolean;
  /** Click/tap scatters a burst. */
  burst?: boolean;
  /** Breeze radius px. */
  radius?: number;
  /** Breeze strength. */
  force?: number;
}

export interface JexMotionPerformanceOptions {
  targetFPS?: number;
  minFPS?: number;
  adaptive?: boolean;
  dprMax?: number;
  pauseHidden?: boolean;
  /** 'freeze' (default) | 'dim' | 'ignore'. */
  reducedMotion?: 'freeze' | 'dim' | 'ignore';
  /** Above this estimated count, auto mode uses the canvas renderer. */
  domLimit?: number;
}

export interface JexMotionSceneOptions {
  preset?: string | object;
  seed?: number | string;
  /** Target particle count (clamped to 0..8000 with a console warning). */
  count?: number;
  baseSize?: number;
  renderer?: 'auto' | 'dom' | 'canvas';
  elements?: JexMotionElement[];
  container?: string | HTMLElement | null;
  speed?: JexMotionSpeedOptions;
  wind?: JexMotionWindOptions;
  flow?: JexMotionFlowOptions;
  color?: JexMotionColorOptions;
  layers?: { background?: JexMotionLayerOptions; foreground?: JexMotionLayerOptions };
  interaction?: JexMotionInteractionOptions;
  performance?: JexMotionPerformanceOptions;
  z?: { background?: number; foreground?: number };
  /** 1-based months, e.g. [3, 4] => only March & April. */
  activeMonths?: number[] | null;
  autoStart?: boolean;
}

export interface JexMotionSceneStats {
  fps: number;
  particles: number;
  activeScale: number;
  paused: boolean;
  stopped: boolean;
  wind: { direction: number; strength: number; gust: number; impulses: number };
  layers: Array<{
    role: string;
    renderer: string;
    particles: number;
    target: number;
    blur: number;
  }>;
  renderer: string;
}

export interface JexMotionScene {
  readonly container: HTMLElement;
  readonly ready: Promise<JexMotionScene>;
  readonly stats: JexMotionSceneStats;
  readonly paused: boolean;
  readonly cfg: JexMotionSceneOptions;
  readonly presetName: string;
  start(): JexMotionScene;
  stop(): JexMotionScene;
  toggle(): JexMotionScene;
  pause(): JexMotionScene;
  resume(): JexMotionScene;
  destroy(): void;
  set(pathOrPatch: string | Partial<JexMotionSceneOptions>, value?: any): JexMotionScene;
  setPalette(colors: string[]): JexMotionScene;
  setSpeed(multiplier: number): JexMotionScene;
  setWind(wind: Partial<JexMotionWindOptions>): JexMotionScene;
  windTo(direction: number, opts?: { strength?: number; duration?: number }): JexMotionScene;
  burst(x: number, y: number, opts?: { count?: number; ttl?: number; speedMin?: number; speedMax?: number }): JexMotionScene;
  addElement(element: JexMotionElement | string): Promise<JexMotionScene>;
  removeElement(id: string): JexMotionScene;
  setElements(elements: JexMotionElement[]): JexMotionScene;
  on(event: string, handler: (payload: any) => void): () => void;
  once(event: string, handler: (payload: any) => void): () => void;
  off(event: string, handler: (payload: any) => void): JexMotionScene;
}

export declare const PRESETS: Record<string, any>;
export declare function registerPreset(name: string, def: object): any;
export declare function create(target: string | HTMLElement | null, options?: JexMotionSceneOptions): JexMotionScene;
export declare function init(root?: HTMLElement | Document): JexMotionScene[];
export declare const version: string;

/** UMD global name. */
declare global {
  interface Window {
    JexMotion: typeof import('./index');
    JexMotionEditor: typeof import('./editor');
  }
}

/** The UMD global / default export shape. */
declare const jexMotion: {
  version: string;
  create: typeof create;
  init: typeof init;
  PRESETS: typeof PRESETS;
  registerPreset: typeof registerPreset;
  Scene: any;
};

export default jexMotion;
