export const SELECTOR = {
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

export function queryAll(root, selector) {
  const found = [...root.querySelectorAll(selector)];
  if (root.nodeType === 1 && root.matches(selector)) found.unshift(root);
  return found;
}

export function getTarget(root, selector) {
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

export function setExpanded(element, expanded) {
  element?.setAttribute('aria-expanded', String(Boolean(expanded)));
}

export function isVisible(element) {
  return Boolean(element && !element.hidden && element.getAttribute('aria-hidden') !== 'true');
}

// Visibility here is layout-based (getClientRects). Callers open the dialog
// (hidden=false) before querying focusables, so the elements are rendered by the
// time this filter runs. Dialogs hidden through CSS (not the `hidden` attribute)
// during the open transition degrade gracefully: focusables can resolve empty and
export function focusableWithin(container) {
  if (!container) return [];
  return [...container.querySelectorAll(
    'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, object, embed, [contenteditable="true"], [tabindex]:not([tabindex="-1"])'
  )].filter((item) => item.getAttribute('aria-hidden') !== 'true' && item.getClientRects().length > 0);
}

export function listen(target, type, handler, options, cleanup) {
  target?.addEventListener(type, handler, options);
  cleanup.push(() => target?.removeEventListener(type, handler, options));
}

export function cleanupAll(cleanup) {
  while (cleanup.length) cleanup.pop()?.();
}
