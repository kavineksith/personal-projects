import { SELECTOR, queryAll, listen } from '../core/dom.js';

export function initPasswordToggles(root, cleanups) {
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
