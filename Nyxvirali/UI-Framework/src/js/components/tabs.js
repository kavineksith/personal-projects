import { SELECTOR, queryAll, listen } from '../core/dom.js';

let generatedTabId = 0;

export function initTabs(root, cleanups) {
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
