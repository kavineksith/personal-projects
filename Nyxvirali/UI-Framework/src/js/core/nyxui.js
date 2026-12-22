import { cleanupAll } from './dom.js';
import { initDialogs } from '../components/dialog.js';
import { initDropdowns } from '../components/dropdown.js';
import { initTabs } from '../components/tabs.js';
import { initAccordions } from '../components/accordion.js';
import { initPopovers } from '../components/popover.js';
import { showToast } from '../components/toast.js';
import { initValidation } from '../forms/validation.js';
import { initPasswordToggles } from '../forms/password.js';
import { initFileUploads } from '../forms/file-upload.js';
import { NyxThemeManager } from './theme-manager.js';

const instances = new WeakMap();
const VERSION = '1.0.8';

function dispatchLifecycle(root, name, detail) {
  const doc = root.nodeType === 9 ? root : root.ownerDocument;
  const EventConstructor = doc?.defaultView?.CustomEvent || globalThis.CustomEvent;
  if (EventConstructor) root.dispatchEvent?.(new EventConstructor(name, { bubbles: true, detail }));
}

export class NyxUI {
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

export function init(root = globalThis.document) { return NyxUI.init(root); }
export function destroy(root = globalThis.document) { return NyxUI.destroy(root); }
export function toast(message, options = {}) { return NyxUI.toast(message, options); }
