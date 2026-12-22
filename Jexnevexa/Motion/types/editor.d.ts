// TypeScript definitions for JexMotion Editor v2.0.6
// Mirrors the public API documented in README.md.

import type { JexMotionScene, JexMotionSceneOptions } from './index';

/** Where to anchor the editor panel on the page. */
export type JexMotionEditorPosition = 'bottom' | 'right';

/**
 * Dev-mode resolution strategy.
 * - 'auto' (default): dev if hostname is local (localhost, 127.0.0.1, ::1,
 *   *.local, private LAN IPs), OR the page is served over file:, OR the URL
 *   has ?jex-motion-dev, OR window.__JEXMOTION_DEV__ === true, OR
 *   process.env.NODE_ENV === 'development' is set.
 * - true: force dev (still requires `enabled: true`).
 * - false: force production — the editor stays inert even on localhost.
 */
export type JexMotionEditorDevMode = 'auto' | true | false;

export interface JexMotionEditorOptions {
  /**
   * MUST be `true` for the editor to mount. Default `false`.
   * This is the primary security gate: even in dev, the editor never
   * activates unless the caller explicitly opts in.
   */
  enabled?: boolean;
  /** Environment gate. Default 'auto'. */
  devMode?: JexMotionEditorDevMode;
  /** Panel anchor. Default 'bottom'. */
  position?: JexMotionEditorPosition;
  /** Panel title (max 60 chars). Default 'Jexnevexa Motion Designer'. */
  title?: string;
  /** Show the live measurement HUD. Default true. */
  hud?: boolean;
  /** Optional hook called with the exported config when the user copies it. */
  onExport?: (config: Partial<JexMotionSceneOptions>) => void;
  /** Initial palette swatches (default: the scene's current palette). */
  palette?: string[];
}

/** The live measurement stats shown in the editor HUD. */
export interface JexMotionEditorStats {
  fps: number;
  particles: number;
  renderer: string;
  wind: { direction: number; strength: number };
  quality: number;
}

/**
 * The handle returned by `JexMotionEditor.create()`. If the editor was refused
 * (production environment or `enabled` not `true`), `isMounted()` returns
 * `false` and `getConfig()` returns `null`; `destroy()` is a safe no-op.
 */
export interface JexMotionEditorHandle {
  /** Tear the editor down: removes DOM, cancels the rAF, drops references. */
  destroy(): void;
  /** True if the editor actually mounted (false in production / when disabled). */
  isMounted(): boolean;
  /** The current effective config, or null if the editor is inert. */
  getConfig(): Partial<JexMotionSceneOptions> | null;
  /** Temporarily hide the panel without destroying it (re-enable with show()). */
  hide(): JexMotionEditorHandle;
  /** Re-show a panel previously hidden with hide(). */
  show(): JexMotionEditorHandle;
}

export interface JexMotionEditorStatic {
  readonly version: string;
  /** Create an editor for a scene. Always returns a handle (possibly inert). */
  create(scene: JexMotionScene, options?: JexMotionEditorOptions): JexMotionEditorHandle;
  /** Wire the engine's PRESETS table into the editor for preset lookups. */
  attachPresets(presets: Record<string, any>): void;
  /** The editor class itself (advanced use). */
  JexMotionEditor: any;
}

declare const JexMotionEditor: JexMotionEditorStatic;
export default JexMotionEditor;
export { JexMotionEditor };
