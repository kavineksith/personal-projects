import { SELECTOR, queryAll, getTarget, focusableWithin, listen } from '../core/dom.js';

export function initDialogs(root, cleanups) {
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
