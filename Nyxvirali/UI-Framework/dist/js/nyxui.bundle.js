// nyxvirali-ui-framework — dist bundle. GENERATED FILE, do not edit by hand.
// Regenerate with `npm run build:js` (scripts/build-bundle.mjs). tests/bundle.test.mjs
// asserts that every `─── bundled: <module> ───` section below mirrors src/js.

(function () {
  'use strict';
  // ─── bundled: dom.js ───
  const SELECTOR = {
  dialog: '[data-xvrlui-dialog]',
  dialogOpen: '[data-xvrlui-dialog-open]',
  dialogClose: '[data-xvrlui-dialog-close]',
  dropdown: '[data-xvrlui-dropdown]',
  dropdownToggle: '[data-xvrlui-dropdown-toggle]',
  dropdownMenu: '[data-xvrlui-dropdown-menu]',
  tabs: '[data-xvrlui-tabs]',
  tab: '[data-xvrlui-tab]',
  tabPanel: '[data-xvrlui-tab-panel]',
  accordion: '[data-xvrlui-accordion]',
  accordionTrigger: '[data-xvrlui-accordion-trigger]',
  popover: '[data-xvrlui-popover]',
  popoverTrigger: '[data-xvrlui-popover-trigger]',
  popoverPanel: '[data-xvrlui-popover-panel]',
  form: 'form[data-xvrlui-validate]',
  passwordToggle: '[data-xvrlui-password-toggle]',
  fileInput: 'input[type="file"][data-xvrlui-file-input]',
  fileDropzone: '[data-xvrlui-file-dropzone]'
  };

  function queryAll(root, selector) {
  const found = [...root.querySelectorAll(selector)];
  if (root.nodeType === 1 && root.matches(selector)) found.unshift(root);
  return found;
  }

  function getTarget(root, selector) {
  if (!selector) return null;
  // `ownerDocument || globalThis.document || null` and may pass null here
  // (dialog.js does). Degrade to "no target" — the caller then skips its
  // DOM-dependent wiring — instead of dereferencing null and throwing, per
  if (!root) return null;
  const doc = root.nodeType === 9 ? root : (root.ownerDocument || globalThis.document);
  const id = selector.startsWith('#') ? selector.slice(1) : selector;
  // A bare value is an element id (aria-controls semantics); '#id' and other selectors are tried as CSS.
  const byId = doc?.getElementById?.(id) || null;
  if (byId) return byId;
  try {
  return root.querySelector(selector);
  } catch {
  return null;
  }
  }

  function setExpanded(element, expanded) {
  element?.setAttribute('aria-expanded', String(Boolean(expanded)));
  }

  function isVisible(element) {
  return Boolean(element && !element.hidden && element.getAttribute('aria-hidden') !== 'true');
  }

  // Visibility here is layout-based (getClientRects). Callers open the dialog
  // (hidden=false) before querying focusables, so the elements are rendered by the
  // time this filter runs. Dialogs hidden through CSS (not the `hidden` attribute)
  // during the open transition degrade gracefully: focusables can resolve empty and
  function focusableWithin(container) {
  if (!container) return [];
  return [...container.querySelectorAll(
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, object, embed, [contenteditable="true"], [tabindex]:not([tabindex="-1"])'
  )].filter((item) => item.getAttribute('aria-hidden') !== 'true' && item.getClientRects().length > 0);
  }

  function listen(target, type, handler, options, cleanup) {
  target?.addEventListener(type, handler, options);
  cleanup.push(() => target?.removeEventListener(type, handler, options));
  }

  function cleanupAll(cleanup) {
  while (cleanup.length) cleanup.pop()?.();
  }


  // ─── bundled: toast.js ───
  const timers = new WeakMap();
  // A toast variant becomes a CSS modifier class (`xvrlui-toast--<variant>`); only allow a safe
  // identifier so an untrusted options.variant cannot inject extra classes or selectors.
  const VARIANT_PATTERN = /^[a-z0-9-]+$/i;

  function showToast(message, options = {}) {
  const doc = options.document || globalThis.document;
  if (!doc?.body) throw new Error('Nyxvirali UI Framework toast requires a document body.');
  let region = doc.querySelector('[data-xvrlui-toast-region]');
  if (!region) {
  region = doc.createElement('div');
  region.className = 'xvrlui-toast-region';
  region.dataset.nyxuiToastRegion = '';
  region.setAttribute('aria-label', options.regionLabel || 'Notifications');
  region.setAttribute('aria-live', 'polite');
  region.setAttribute('aria-relevant', 'additions');
  doc.body.append(region);
  }
  const toast = doc.createElement('div');
  const variant = typeof options.variant === 'string' ? options.variant.trim() : '';
  toast.className = `xvrlui-toast${variant && VARIANT_PATTERN.test(variant) ? ` xvrlui-toast--${variant}` : ''}`;
  toast.setAttribute('role', options.assertive ? 'alert' : 'status');
  toast.textContent = String(message ?? '');
  const dismiss = () => { const timer = timers.get(toast); if (timer) clearTimeout(timer); toast.remove(); };
  if (options.dismissible !== false) {
  const close = doc.createElement('button');
  close.type = 'button';
  close.className = 'xvrlui-toast__close';
  close.textContent = options.closeLabel || 'Dismiss';
  close.addEventListener('click', dismiss, { once: true });
  toast.append(' ', close);
  }
  region.append(toast);
  // Clamp the duration into the range setTimeout can schedule (ceiling 2^31-1 ms):
  // a finite-but-huge value such as 1e308 would overflow the timer and dismiss the
  const MAX_TIMER_MS = 2 ** 31 - 1;
  const requested = Number.isFinite(options.duration) ? options.duration : 5000;
  const duration = Math.min(Math.max(requested, 0), MAX_TIMER_MS);
  if (duration > 0) {
  const timer = setTimeout(dismiss, duration);
  timers.set(toast, timer);
  }
  return {
  element: toast,
  dismiss
  };
  }


  // ─── bundled: theme-manager.js ───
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

  class NyxThemeManager {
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

  function createThemeManager(root) {
  return new NyxThemeManager(root);
  }


  // ─── bundled: dialog.js ───

  function initDialogs(root, cleanups) {
  const dialogs = queryAll(root, SELECTOR.dialog);
  const doc = root.ownerDocument || globalThis.document || null;
  if (!doc && typeof console !== 'undefined' && console.warn) {
  console.warn('NyxUI: no document resolved for initDialogs; dialog body/focus coordination is disabled.');
  }

  dialogs.forEach((dialog) => {
  let opener = null;
  const nativeDialog = typeof dialog.showModal === 'function';
  if (!nativeDialog && !dialog.hasAttribute('role')) dialog.setAttribute('role', 'dialog');
  const close = () => {
  if (nativeDialog && dialog.open) dialog.close();
  else {
  dialog.hidden = true;
  dialog.setAttribute('aria-hidden', 'true');
  dialog.removeAttribute('aria-modal');
  doc?.body?.classList.remove('xvrlui-dialog-open');
  }
  opener?.focus?.();
  opener = null;
  };
  const open = (trigger) => {
  if (nativeDialog ? dialog.open : !dialog.hidden) return;
  opener = trigger || doc?.activeElement;
  dialog.hidden = false;
  if (nativeDialog) {
  if (!dialog.open) dialog.showModal();
  } else {
  dialog.hidden = false;
  dialog.setAttribute('aria-hidden', 'false');
  dialog.setAttribute('aria-modal', 'true');
  doc?.body?.classList.add('xvrlui-dialog-open');
  }
  const focusables = focusableWithin(dialog);
  (focusables[0] || dialog).focus?.();
  };

  dialog.__nyxuiDialog = { open, close };
  cleanups.push(() => {
  if (nativeDialog ? dialog.open : !dialog.hidden) close();
  delete dialog.__nyxuiDialog;
  });
  if (!nativeDialog && !dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1');
  if (!nativeDialog && !dialog.hasAttribute('hidden')) dialog.hidden = true;

  listen(dialog, 'click', (event) => {
  if (event.target.closest(SELECTOR.dialogClose)) close();
  if (event.target === dialog && dialog.hasAttribute('data-xvrlui-close-backdrop')) close();
  }, undefined, cleanups);
  listen(dialog, 'cancel', (event) => { event.preventDefault(); close(); }, undefined, cleanups);
  listen(dialog, 'keydown', (event) => {
  if (!nativeDialog && event.key === 'Escape') { event.preventDefault(); close(); return; }
  if (event.key !== 'Tab') return;
  const items = focusableWithin(dialog);
  if (!items.length) { event.preventDefault(); dialog.focus(); return; }
  const first = items[0];
  const last = items.at(-1);
  if (event.shiftKey && doc.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && doc.activeElement === last) { event.preventDefault(); first.focus(); }
  }, undefined, cleanups);
  });

  queryAll(root, SELECTOR.dialogOpen).forEach((trigger) => {
  // doc is null in non-DOM environments: getTarget(null, …) degrades to null
  // announced that DOM-dependent coordination is disabled.
  const target = getTarget(doc, trigger.getAttribute('data-xvrlui-dialog-open'));
  if (!target) return;
  listen(trigger, 'click', () => target.__nyxuiDialog?.open(trigger), undefined, cleanups);
  });
  }


  // ─── bundled: dropdown.js ───

  function initDropdowns(root, cleanups) {
  queryAll(root, SELECTOR.dropdown).forEach((dropdown) => {
  const toggle = dropdown.querySelector(SELECTOR.dropdownToggle);
  const menu = dropdown.querySelector(SELECTOR.dropdownMenu);
  if (!toggle || !menu) return;
  const close = (restoreFocus = false) => {
  menu.hidden = true;
  setExpanded(toggle, false);
  dropdown.classList.remove('is-open');
  if (restoreFocus) toggle.focus();
  };
  const open = () => {
  menu.hidden = false;
  setExpanded(toggle, true);
  dropdown.classList.add('is-open');
  };
  menu.hidden = true;
  setExpanded(toggle, false);
  listen(toggle, 'click', () => menu.hidden ? open() : close(), undefined, cleanups);
  listen(dropdown, 'keydown', (event) => {
  if (event.key === 'Escape') { close(true); return; }
  if (event.key === 'ArrowDown' && menu.hidden && event.target === toggle) {
  event.preventDefault();
  open();
  focusableWithin(menu)[0]?.focus();
  return;
  }
  if (!['ArrowDown', 'ArrowUp'].includes(event.key) || menu.hidden) return;
  const items = focusableWithin(menu);
  if (!items.length) return;
  event.preventDefault();
  const index = items.indexOf(dropdown.ownerDocument.activeElement);
  const next = event.key === 'ArrowDown'
  ? (index + 1) % items.length
  : (index <= 0 ? items.length - 1 : index - 1);
  items[next].focus();
  }, undefined, cleanups);
  listen(dropdown, 'focusout', (event) => {
  if (!menu.hidden && event.relatedTarget && !dropdown.contains(event.relatedTarget)) close();
  }, undefined, cleanups);
  listen(dropdown.ownerDocument, 'pointerdown', (event) => {
  if (!dropdown.contains(event.target)) close();
  }, undefined, cleanups);
  listen(menu, 'click', (event) => {
  if (event.target.closest('[data-xvrlui-dropdown-dismiss]')) close();
  }, undefined, cleanups);
  });
  }


  // ─── bundled: tabs.js ───

  let generatedTabId = 0;

  function initTabs(root, cleanups) {
  queryAll(root, SELECTOR.tabs).forEach((group) => {
  const tabs = [...group.querySelectorAll(SELECTOR.tab)];
  const panels = [...group.querySelectorAll(SELECTOR.tabPanel)];
  if (!tabs.length || !panels.length) return;
  const activate = (tab, moveFocus = false) => {
  const key = tab.getAttribute('data-xvrlui-tab');
  tabs.forEach((item) => {
  const selected = item === tab;
  item.setAttribute('aria-selected', String(selected));
  item.tabIndex = selected ? 0 : -1;
  item.classList.toggle('is-active', selected);
  });
  panels.forEach((panel) => {
  const active = panel.getAttribute('data-xvrlui-tab-panel') === key;
  panel.hidden = !active;
  panel.setAttribute('aria-hidden', String(!active));
  });
  if (moveFocus) tab.focus();
  };
  const list = group.getAttribute('role') === 'tablist' ? group : (tabs[0].parentElement || group);
  if (!list.hasAttribute('role')) list.setAttribute('role', 'tablist');
  tabs.forEach((tab) => {
  const key = tab.getAttribute('data-xvrlui-tab');
  const panel = panels.find((item) => item.getAttribute('data-xvrlui-tab-panel') === key);
  // Advance the generated-id counter once per tab, regardless of preset ids —
  // otherwise a tab with an integrator-provided id freezes the counter and two
  // id-less panels can both receive `xvrlui-tabpanel-1`, mis-wiring
  const n = ++generatedTabId;
  if (!tab.id) tab.id = `xvrlui-tab-${n}`;
  if (panel) {
  if (!panel.id) panel.id = `xvrlui-tabpanel-${n}`;
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-controls', panel.id);
  panel.setAttribute('role', 'tabpanel');
  if (!panel.hasAttribute('tabindex')) panel.tabIndex = 0;
  panel.setAttribute('aria-labelledby', tab.id);
  }
  });
  const selected = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true') || tabs[0];
  activate(selected);
  tabs.forEach((tab, index) => {
  listen(tab, 'click', () => activate(tab), undefined, cleanups);
  listen(tab, 'keydown', (event) => {
  const vertical = (list.getAttribute('aria-orientation') || group.getAttribute('aria-orientation')) === 'vertical';
  const rtl = !vertical && tab.ownerDocument.defaultView?.getComputedStyle?.(tab).direction === 'rtl';
  const previousKey = vertical ? 'ArrowUp' : (rtl ? 'ArrowRight' : 'ArrowLeft');
  const nextKey = vertical ? 'ArrowDown' : (rtl ? 'ArrowLeft' : 'ArrowRight');
  let next = index;
  if (event.key === nextKey) next = (index + 1) % tabs.length;
  else if (event.key === previousKey) next = (index - 1 + tabs.length) % tabs.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = tabs.length - 1;
  else return;
  event.preventDefault();
  activate(tabs[next], true);
  }, undefined, cleanups);
  });
  });
  }


  // ─── bundled: accordion.js ───

  // Accordion ids must be unique per instance; two accordions on one page would
  // otherwise share `xvrlui-accordion-panel-1` and mis-wire aria-controls.
  let instanceCount = 0;

  function initAccordions(root, cleanups) {
  queryAll(root, SELECTOR.accordion).forEach((accordion) => {
  const triggers = [...accordion.querySelectorAll(SELECTOR.accordionTrigger)];
  const single = accordion.getAttribute('data-xvrlui-accordion') !== 'multiple';
  const instance = ++instanceCount;
  triggers.forEach((trigger) => {
  const panel = getTarget(accordion, trigger.getAttribute('aria-controls') || trigger.getAttribute('data-xvrlui-controls'));
  if (!panel) return;
  const expanded = trigger.getAttribute('aria-expanded') === 'true';
  const index = triggers.indexOf(trigger) + 1;
  if (!panel.id) panel.id = `xvrlui-accordion-panel-${instance}-${index}`;
  trigger.setAttribute('aria-controls', panel.id);
  if (!trigger.id) trigger.id = `xvrlui-accordion-trigger-${instance}-${index}`;
  panel.setAttribute('aria-labelledby', trigger.id);
  if (!panel.hasAttribute('role')) panel.setAttribute('role', 'region');
  panel.hidden = !expanded;
  const toggle = () => {
  const next = trigger.getAttribute('aria-expanded') !== 'true';
  if (next && single) {
  triggers.forEach((other) => {
  if (other === trigger) return;
  const otherPanel = getTarget(accordion, other.getAttribute('aria-controls') || other.getAttribute('data-xvrlui-controls'));
  setExpanded(other, false);
  if (otherPanel) otherPanel.hidden = true;
  });
  }
  setExpanded(trigger, next);
  panel.hidden = !next;
  };
  listen(trigger, 'click', toggle, undefined, cleanups);
  listen(trigger, 'keydown', (event) => {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const enabled = triggers.filter((item) => !item.disabled);
  const index = enabled.indexOf(trigger);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1
  : event.key === 'ArrowDown' ? (index + 1) % enabled.length : (index - 1 + enabled.length) % enabled.length;
  event.preventDefault(); enabled[next]?.focus();
  }, undefined, cleanups);
  });
  });
  }


  // ─── bundled: popover.js ───

  function initPopovers(root, cleanups) {
  queryAll(root, SELECTOR.popover).forEach((popover) => {
  const trigger = popover.querySelector(SELECTOR.popoverTrigger);
  const panel = popover.querySelector(SELECTOR.popoverPanel);
  if (!trigger || !panel) return;
  const close = (restore = false) => { panel.hidden = true; setExpanded(trigger, false); if (restore) trigger.focus(); };
  const open = () => { panel.hidden = false; setExpanded(trigger, true); };
  panel.hidden = true; setExpanded(trigger, false);
  listen(trigger, 'click', () => panel.hidden ? open() : close(), undefined, cleanups);
  listen(popover, 'keydown', (event) => { if (event.key === 'Escape') close(true); }, undefined, cleanups);
  listen(popover.ownerDocument, 'pointerdown', (event) => { if (!popover.contains(event.target)) close(); }, undefined, cleanups);
  });
  }


  // ─── bundled: validation.js ───

  function messageFor(control) {
  const validity = control.validity;
  if (validity.valueMissing) return control.dataset.nyxuiRequiredMessage || 'This field is required.';
  if (validity.typeMismatch) return control.dataset.nyxuiTypeMessage || 'Please enter a valid value.';
  if (validity.tooShort) return `Please enter at least ${control.minLength} characters.`;
  if (validity.tooLong) return `Please enter no more than ${control.maxLength} characters.`;
  if (validity.rangeUnderflow) return `The value must be at least ${control.min}.`;
  if (validity.rangeOverflow) return `The value must be no more than ${control.max}.`;
  if (validity.patternMismatch) return control.dataset.nyxuiPatternMessage || 'Please match the requested format.';
  if (validity.customError) return control.validationMessage || 'Please check this field.';
  return control.dataset.nyxuiInvalidMessage || 'Please check this field.';
  }

  let generatedErrorId = 0;

  function errorNode(control, create = false) {
  const doc = control.ownerDocument;
  const id = control.dataset.nyxuiError;
  if (id) return doc.getElementById(id);
  const field = control.closest('.xvrlui-field, .xvrlui-form-field, [data-xvrlui-field]');
  let node = field?.querySelector('[data-xvrlui-error-message], .xvrlui-error-message') || null;
  if (!node && create && field) {
  node = doc.createElement('p');
  node.className = 'xvrlui-error-message';
  node.dataset.nyxuiErrorMessage = '';
  node.setAttribute('aria-live', 'polite');
  field.append(node);
  }
  if (node && !node.id) node.id = `xvrlui-error-${++generatedErrorId}`;
  return node;
  }

  function describeError(control, node) {
  if (!node?.id) return;
  const ids = new Set((control.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
  ids.add(node.id);
  control.setAttribute('aria-describedby', [...ids].join(' '));
  }

  function validateControl(control, force = false) {
  if (!['INPUT', 'SELECT', 'TEXTAREA'].includes(control.tagName)) return true;
  if (control.disabled || control.type === 'submit' || control.type === 'button' || control.type === 'reset') return true;
  const valid = control.checkValidity();
  const error = errorNode(control, !valid);
  if (valid) {
  control.removeAttribute('aria-invalid');
  if (error) { error.textContent = ''; error.hidden = true; }
  control.closest('.xvrlui-field, .xvrlui-form-field, [data-xvrlui-field]')?.classList.remove('xvrlui-field--error');
  return true;
  }
  if (force || control.dataset.nyxuiTouched === 'true') {
  control.setAttribute('aria-invalid', 'true');
  if (error) { error.textContent = messageFor(control); error.hidden = false; describeError(control, error); }
  control.closest('.xvrlui-field, .xvrlui-form-field, [data-xvrlui-field]')?.classList.add('xvrlui-field--error');
  }
  return false;
  }

  function initValidation(root, cleanups) {
  queryAll(root, SELECTOR.form).forEach((form) => {
  form.noValidate = true;
  const controls = [...form.querySelectorAll('input, select, textarea')];
  controls.forEach((control) => {
  listen(control, 'blur', () => { control.dataset.nyxuiTouched = 'true'; validateControl(control, true); }, undefined, cleanups);
  listen(control, 'input', () => { if (control.dataset.nyxuiTouched === 'true') validateControl(control, true); }, undefined, cleanups);
  listen(control, 'change', () => { if (control.dataset.nyxuiTouched === 'true') validateControl(control, true); }, undefined, cleanups);
  });
  listen(form, 'submit', (event) => {
  let firstInvalid = null;
  controls.forEach((control) => {
  control.dataset.nyxuiTouched = 'true';
  if (!validateControl(control, true) && !firstInvalid) firstInvalid = control;
  });
  if (firstInvalid) { event.preventDefault(); firstInvalid.focus(); }
  }, undefined, cleanups);
  listen(form, 'reset', () => {
  queueMicrotask(() => controls.forEach((control) => {
  delete control.dataset.nyxuiTouched;
  control.removeAttribute('aria-invalid');
  const error = errorNode(control);
  if (error) { error.textContent = ''; error.hidden = true; }
  control.closest('.xvrlui-field, .xvrlui-form-field, [data-xvrlui-field]')?.classList.remove('xvrlui-field--error');
  }));
  }, undefined, cleanups);
  });
  }


  // ─── bundled: password.js ───

  function initPasswordToggles(root, cleanups) {
  queryAll(root, SELECTOR.passwordToggle).forEach((button) => {
  const targetId = button.getAttribute('data-xvrlui-password-toggle');
  const input = targetId ? (root.ownerDocument || globalThis.document || null)?.getElementById(targetId) : button.parentElement?.querySelector('input');
  if (!input || (input.type !== 'password' && input.type !== 'text')) return;
  const sync = () => {
  const visible = input.type === 'text';
  button.setAttribute('aria-pressed', String(visible));
  button.setAttribute('aria-label', visible ? (button.dataset.nyxuiHideLabel || 'Hide password') : (button.dataset.nyxuiShowLabel || 'Show password'));
  };
  listen(button, 'click', () => { input.type = input.type === 'password' ? 'text' : 'password'; sync(); }, undefined, cleanups);
  sync();
  });
  }


  // ─── bundled: file-upload.js ───

  // and an unreadable size must not be shown as "NaN KB" — humanize instead.
  function formatFileSize(raw) {
  const bytes = Number(raw);
  if (!Number.isFinite(bytes) || bytes < 0) return 'unknown size';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  // only possible with hostile/fake inputs — the File API guarantees integer
  // sizes) used to produce a negative unit index ("512 undefined"). Sub-byte
  // values now render in bytes, rounded by the existing convention.
  const exponent = Math.min(Math.max(Math.floor(Math.log(bytes) / Math.log(1024)), 0), units.length - 1);
  const scaled = bytes / 1024 ** exponent;
  const rounded = exponent === 0 || scaled >= 10 ? Math.round(scaled) : Math.round(scaled * 10) / 10;
  return `${rounded} ${units[exponent]}`;
  }

  // file-picker hint only — browsers never apply it to drag-and-drop, and the
  // framework does not validate types or sizes by default. Integrators can opt in
  // with:
  //   data-xvrlui-file-accept=".png,.jpg,image/*"  (comma list: extensions or MIME types)
  //   data-xvrlui-file-max-size="5242880"          (maximum size in bytes)
  // These are UX affordances only — uploads must always be validated server-side.
  function isAcceptedBy(input, file) {
  const accept = input.getAttribute('data-xvrlui-file-accept');
  if (accept) {
  const tokens = accept.split(',').map((token) => token.trim().toLowerCase()).filter(Boolean);
  const name = String(file.name || '').toLowerCase();
  const type = String(file.type || '').toLowerCase();
  const matches = tokens.some((token) => {
  if (token.endsWith('/*')) return type.startsWith(token.slice(0, -1));
  if (token.startsWith('.')) return name.endsWith(token);
  return type === token || name.endsWith(`.${token}`);
  });
  if (!matches) return false;
  }
  const maxAttribute = input.getAttribute('data-xvrlui-file-max-size');
  // Number(' ') === 0, which would silently reject every file. A trimmed
  // value is still coerced with Number ("600", "+600", "\t600\n", "5e3",
  // "0x10" all resolve as documented); non-numeric values disable the guard.
  if (maxAttribute !== null && maxAttribute.trim() !== '') {
  const max = Number(maxAttribute);
  if (Number.isFinite(max) && max >= 0 && Number(file.size) > max) return false;
  }
  return true;
  }

  function initFileUploads(root, cleanups) {
  queryAll(root, SELECTOR.fileInput).forEach((input) => {
  const dropzoneId = input.getAttribute('data-xvrlui-dropzone');
  const doc = root.ownerDocument || globalThis.document || null;
  // getElementById never resolves — mirroring getTarget's `#` stripping
  // makes the documented form actually wire the component.
  const byId = (value) => doc?.getElementById(value.startsWith('#') ? value.slice(1) : value) || null;
  const dropzone = dropzoneId ? byId(dropzoneId) : input.closest('.xvrlui-file')?.querySelector(SELECTOR.fileDropzone);
  const listId = input.getAttribute('data-xvrlui-file-list');
  const list = listId ? byId(listId) : input.closest('.xvrlui-file')?.querySelector('.xvrlui-file__list');
  const render = (files) => {
  if (!list) return;
  list.replaceChildren();
  let skipped = 0;
  [...files].forEach((file) => {
  if (!isAcceptedBy(input, file)) { skipped += 1; return; }
  const item = list.ownerDocument.createElement('li');
  item.className = 'xvrlui-file__item';
  const name = list.ownerDocument.createElement('span');
  name.className = 'xvrlui-file__name';
  name.textContent = file.name;
  const size = list.ownerDocument.createElement('span');
  size.className = 'xvrlui-file__size';
  size.textContent = formatFileSize(file.size);
  item.append(name, size); list.append(item);
  });
  if (skipped > 0) {
  const note = list.ownerDocument.createElement('li');
  note.className = 'xvrlui-file__item xvrlui-file__item--rejected';
  note.textContent = `${skipped} file${skipped === 1 ? '' : 's'} skipped (unsupported type or size).`;
  list.append(note);
  }
  };
  listen(input, 'change', () => render(input.files || []), undefined, cleanups);
  if (!dropzone) return;
  ['dragenter', 'dragover'].forEach((type) => listen(dropzone, type, (event) => {
  event.preventDefault(); dropzone.classList.add('is-dragover'); dropzone.setAttribute('aria-dropeffect', 'copy');
  }, undefined, cleanups));
  ['dragleave', 'dragend'].forEach((type) => listen(dropzone, type, () => {
  dropzone.classList.remove('is-dragover'); dropzone.removeAttribute('aria-dropeffect');
  }, undefined, cleanups));
  listen(dropzone, 'drop', (event) => {
  event.preventDefault(); dropzone.classList.remove('is-dragover'); dropzone.removeAttribute('aria-dropeffect');
  const files = event.dataTransfer?.files;
  if (!files?.length) return;
  let assigned = false;
  if (typeof DataTransfer === 'function') {
  try {
  const transfer = new DataTransfer();[...files].forEach((file) => transfer.items.add(file)); input.files = transfer.files;
  // Some browsers make input.files read-only. Only treat the assignment as
  // successful when the dropped files actually landed on the input —
  // otherwise the synthetic change below would re-render from the stale
  assigned = input.files === transfer.files
  || (input.files?.length === files.length && input.files?.[0] === files[0]);
  } catch { /* read-only input.files: render the dropped file names only */ }
  }
  render(files);
  if (assigned) input.dispatchEvent(new Event('change', { bubbles: true }));
  }, undefined, cleanups);
  });
  }


  // ─── bundled: nyxui.js ───

  const instances = new WeakMap();
  const VERSION = '1.0.8';

  function dispatchLifecycle(root, name, detail) {
  const doc = root.nodeType === 9 ? root : root.ownerDocument;
  const EventConstructor = doc?.defaultView?.CustomEvent || globalThis.CustomEvent;
  if (EventConstructor) root.dispatchEvent?.(new EventConstructor(name, { bubbles: true, detail }));
  }

  class NyxUI {
  static version = VERSION;

  static init(root = globalThis.document) {
  if (!root || typeof root.querySelectorAll !== 'function') {
  throw new TypeError('NyxUI.init(root) expects a Document or Element.');
  }
  // A repeated init() re-scans the root: the previous wiring is torn down and every
  // data-xvrlui-* element — including markup injected since the last call — is
  // accordion/tab selection is preserved through their ARIA attributes.
  instances.get(root)?.api.destroy();
  const cleanups = [];
  const theme = new NyxThemeManager(root);
  const api = {
  root,
  version: VERSION,
  theme,
  setTheme(name) { return theme.setTheme(name); },
  getTheme() { return theme.getTheme(); },
  destroy() {
  // Guard: a stale handle from an earlier scan of the same root must not tear
  // down a newer instance (init() re-scans by destroying + rebinding).
  if (instances.get(root)?.api !== api) return;
  cleanupAll(cleanups);
  instances.delete(root);
  dispatchLifecycle(root, 'nyxui:destroy');
  },
  toast(message, options = {}) { return showToast(message, { document: root.ownerDocument || root, ...options }); }
  };

  initDialogs(root, cleanups);
  initDropdowns(root, cleanups);
  initTabs(root, cleanups);
  initAccordions(root, cleanups);
  initPopovers(root, cleanups);
  initValidation(root, cleanups);
  initPasswordToggles(root, cleanups);
  initFileUploads(root, cleanups);

  instances.set(root, { api, cleanups });
  dispatchLifecycle(root, 'nyxui:init', { version: VERSION });
  return api;
  }

  static destroy(root = globalThis.document) {
  instances.get(root)?.api.destroy();
  }

  static theme(root = globalThis.document) {
  return new NyxThemeManager(root);
  }

  static toast(message, options = {}) {
  return showToast(message, options);
  }
  }

  function init(root = globalThis.document) { return NyxUI.init(root); }
  function destroy(root = globalThis.document) { return NyxUI.destroy(root); }
  function toast(message, options = {}) { return NyxUI.toast(message, options); }


  // Expose the public API on window (Nyxvirali does not auto-init; the consumer
  // must call NyxUI.init(document)). NyxUI already has static init/
  // destroy/toast/theme methods — do not shadow them with the free-function wrappers.
  if (typeof window !== 'undefined') {
    window.NyxUI = NyxUI;
    window.NyxThemeManager = NyxThemeManager;
    window.createThemeManager = createThemeManager;
  }
})();
