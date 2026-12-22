import { SELECTOR, queryAll, listen, setExpanded, focusableWithin } from '../core/dom.js';

export function initDropdowns(root, cleanups) {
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
