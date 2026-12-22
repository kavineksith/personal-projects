// TypeScript definitions for JexParticles v1.0.4
// Generated to mirror the public API documented in README.md.

export type JexParticlesLayer = 'behind' | 'front';

export type JexParticlesMotionMode = 'drift' | 'fall' | 'rise' | 'sway' | 'flow';

export type JexParticlesEdge = 'wrap' | 'bounce' | 'none';

export type JexParticlesPointerMode = 'none' | 'repel' | 'attract' | 'swirl';

export type JexParticlesClickMode = 'none' | 'burst' | 'pulse';

export type JexParticlesRange = number | [number, number];

/** Built-in shape names plus any name added with `JexParticles.registerShape`. */
export type JexParticlesShapeName =
  | 'circle' | 'ring' | 'square' | 'triangle' | 'diamond'
  | 'hexagon' | 'plus' | 'star' | 'spark' | 'heart' | (string & {});

export type JexParticlesImageSource =
  | string | HTMLImageElement | HTMLCanvasElement | OffscreenCanvas | ImageBitmap;

/** A single entry in the `shapes` array. Strings are built-in / registered
 *  shape names or text glyphs. */
export interface JexParticlesShapeSpec {
  shape?: JexParticlesShapeName;
  glyph?: string;
  image?: JexParticlesImageSource;
  svg?: string;
  path?: string;
  draw?: (ctx: CanvasRenderingContext2D, size: number, color: string) => void;
  viewBox?: number;
  weight?: number;
  scale?: number;
  colors?: string[];
  tint?: boolean;
  font?: string;
  fontWeight?: string | number;
}

export type JexParticlesShape = JexParticlesShapeName | JexParticlesShapeSpec | ((ctx: CanvasRenderingContext2D, size: number, color: string) => void);

export interface JexParticlesMotionOptions {
  mode?: JexParticlesMotionMode;
  speed?: JexParticlesRange;
  angle?: number | null;
  spread?: number;
  sway?: number;
  swayRate?: number;
  scale?: number;
  turn?: number;
  edge?: JexParticlesEdge;
}

export interface JexParticlesPointerOptions {
  mode?: JexParticlesPointerMode;
  radius?: number;
  strength?: number;
}

export interface JexParticlesClickOptions {
  mode?: JexParticlesClickMode;
  count?: number;
  radius?: number;
  strength?: number;
}

export interface JexParticlesRotationOptions {
  enable?: boolean;
  speed?: JexParticlesRange;
}

export interface JexParticlesTwinkleOptions {
  enable?: boolean;
  speed?: JexParticlesRange;
  depth?: number;
}

export interface JexParticlesLinksOptions {
  enable?: boolean;
  distance?: number;
  color?: string;
  opacity?: number;
  width?: number;
  maxLinks?: number;
}

export interface JexParticlesAdaptiveOptions {
  enable?: boolean;
  budgetMs?: number;
  minRatio?: number;
}

export interface JexParticlesOptions {
  /** Name of a built-in or registered preset applied before the other options. */
  preset?: string;
  layer?: JexParticlesLayer;
  zIndex?: number | null;
  background?: string | null;

  count?: number;
  density?: number;
  maxCount?: number;

  shapes?: JexParticlesShape[];
  colors?: string[];
  size?: JexParticlesRange;
  opacity?: JexParticlesRange;
  depth?: number;
  parallax?: number;
  rotation?: JexParticlesRotationOptions;
  twinkle?: JexParticlesTwinkleOptions;

  motion?: JexParticlesMotionOptions;

  pointer?: JexParticlesPointerOptions;
  click?: JexParticlesClickOptions;
  drag?: number;

  links?: JexParticlesLinksOptions;

  fps?: number;
  pixelRatio?: 'auto' | number;
  maxPixelRatio?: number;
  respectReducedMotion?: boolean;
  pauseWhenHidden?: boolean;
  adaptive?: JexParticlesAdaptiveOptions;
}

/** A preset is a partial set of options applied before user options. */
export type JexParticlesPreset = JexParticlesOptions;

export interface JexParticlesStats {
  fps: number;
  particles: number;
  quality: number;
  frameMs: number;
  running: boolean;
}

/** Target accepted by `JexParticles.create()` and `new JexParticles()`. */
export type JexParticlesTarget =
  | string
  | HTMLElement
  | HTMLCanvasElement
  | null
  | undefined;

export interface JexParticles {
  /** The canvas element the field renders to. Null after `destroy()`. */
  readonly canvas: HTMLCanvasElement | null;
  /** The merged, sanitized options object. */
  readonly o: JexParticlesOptions;
  pause(): this;
  play(): this;
  /** Alias of {@link play} — resumes the animation loop after `pause()`. */
  resume(): this;
  toggle(): this;
  resize(): this;
  update(partial: Partial<JexParticlesOptions>): this;
  burst(x: number, y: number, count?: number): this;
  pulse(x: number, y: number, radius?: number, strength?: number): this;
  /** Live stats; all zeros after `destroy()`. */
  getStats(): JexParticlesStats;
  destroy(): void;
}

export interface JexParticlesStatic {
  new (target?: JexParticlesTarget, options?: JexParticlesOptions): JexParticles;
  create(target?: JexParticlesTarget, options?: JexParticlesOptions): JexParticles;
  scan(root?: Document | Element): JexParticles[];
  registerShape(name: string, drawFn: (ctx: CanvasRenderingContext2D, size: number, color: string) => void): void;
  registerPreset(name: string, options: JexParticlesOptions): void;
  shapes(): string[];
  presets(): string[];
  readonly version: string;
}

declare const JexParticles: JexParticlesStatic;
export default JexParticles;
export { JexParticles };
