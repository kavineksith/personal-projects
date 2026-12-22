import { SELECTOR, queryAll, listen, setExpanded } from '../core/dom.js';

export function initPopovers(root, cleanups) {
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
