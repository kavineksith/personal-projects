const BUILT_IN_THEMES = Object.freeze(['visual-qr', 'dark', 'ocean']);
const ROLE_PATTERN = /^[a-z][a-z0-9-]{0,47}$/;
const THEME_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
const SAFE_COLOR_PATTERN = /^(#[\da-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([\d.%\s,+/()-]+\)|[a-z]{1,24})$/i;

function resolveElement(root) {
  if (!root) throw new TypeError('NyxThemeManager requires a Document or Element.');
  if (root.nodeType === 9) return root.documentElement;
  if (root.nodeType === 1 && root.setAttribute) return root;
  throw new TypeError('NyxThemeManager requires a Document or Element.');
}

function emitThemeChange(element, theme, previousTheme) {
  const view = element.ownerDocument?.defaultView;
  const EventConstructor = view?.CustomEvent || globalThis.CustomEvent;
  if (EventConstructor) {
    element.dispatchEvent?.(new EventConstructor('nyxui:themechange', {
      bubbles: true,
      detail: { theme, previousTheme }
    }));
  }
}

export class NyxThemeManager {
  #element;
  #customThemes = new Map();
  #appliedCustomProperties = new Set();

  constructor(root = globalThis.document) {
    this.#element = resolveElement(root);
  }

  static get builtInThemes() {
    return [...BUILT_IN_THEMES];
  }

  getTheme() {
    const stored = this.#element.getAttribute('data-xvrlui-theme');
    // Re-validate: the attribute can be set by integrator markup; unknown values fall back to the default.
    if (typeof stored === 'string' && THEME_PATTERN.test(stored) && this.#isKnownTheme(stored)) return stored;
    return 'visual-qr';
  }

  #isKnownTheme(themeName) {
    return BUILT_IN_THEMES.includes(themeName) || this.#customThemes.has(themeName);
  }

  setTheme(themeName) {
    if (typeof themeName !== 'string' || !THEME_PATTERN.test(themeName)) {
      throw new TypeError('Theme name must contain lowercase letters, numbers and hyphens.');
    }
    if (!BUILT_IN_THEMES.includes(themeName) && !this.#customThemes.has(themeName)) {
      throw new RangeError(`Unknown NYXUI theme: ${themeName}`);
    }

    const previousTheme = this.getTheme();
    this.#clearCustomProperties();
    this.#element.setAttribute('data-xvrlui-theme', themeName);

    const palette = this.#customThemes.get(themeName);
    if (palette) {
      for (const [role, value] of Object.entries(palette)) {
        const property = `--xvrlui-color-${role}`;
        this.#element.style?.setProperty(property, value);
        this.#appliedCustomProperties.add(property);
      }
    }

    if (previousTheme !== themeName) emitThemeChange(this.#element, themeName, previousTheme);
    return themeName;
  }

  registerTheme(themeName, palette) {
    if (typeof themeName !== 'string' || !THEME_PATTERN.test(themeName)) {
      throw new TypeError('Theme name must contain lowercase letters, numbers and hyphens.');
    }
    if (BUILT_IN_THEMES.includes(themeName)) {
      throw new RangeError(`Cannot replace built-in NYXUI theme: ${themeName}`);
    }
    if (palette == null) {
      // Theme whose variables are already provided by compiled CSS (e.g. a custom Sass `$themes` entry).
      this.#customThemes.set(themeName, null);
      return this;
    }
    if (typeof palette !== 'object' || Array.isArray(palette)) {
      throw new TypeError('Theme palette must be a plain object of semantic color roles.');
    }

    const entries = Object.entries(palette);
    if (entries.length === 0) throw new TypeError('Theme palette cannot be empty.');
    const normalized = {};
    for (const [role, rawValue] of entries) {
      if (!ROLE_PATTERN.test(role)) throw new TypeError(`Invalid theme role: ${role}`);
      if (typeof rawValue !== 'string' || !SAFE_COLOR_PATTERN.test(rawValue.trim()) || /[;{}<>]/.test(rawValue)) {
        throw new TypeError(`Invalid color value for theme role "${role}".`);
      }
      const value = rawValue.trim();
      const css = this.#element.ownerDocument?.defaultView?.CSS || globalThis.CSS;
      if (css?.supports && !css.supports('color', value)) {
        throw new TypeError(`Unsupported CSS color for theme role "${role}": ${value}`);
      }
      normalized[role] = value;
    }
    this.#customThemes.set(themeName, Object.freeze(normalized));
    return this;
  }

  unregisterTheme(themeName) {
    if (BUILT_IN_THEMES.includes(themeName)) return false;
    const wasActive = this.getTheme() === themeName;
    const removed = this.#customThemes.delete(themeName);
    if (wasActive && removed) this.setTheme('visual-qr');
    return removed;
  }

  listThemes() {
    return [...BUILT_IN_THEMES, ...this.#customThemes.keys()];
  }

  #clearCustomProperties() {
    for (const property of this.#appliedCustomProperties) {
      this.#element.style?.removeProperty(property);
    }
    this.#appliedCustomProperties.clear();
  }
}

export function createThemeManager(root) {
  return new NyxThemeManager(root);
}
