import { SELECTOR, queryAll, getTarget, listen, setExpanded } from '../core/dom.js';

// Accordion ids must be unique per instance; two accordions on one page would
// otherwise share `xvrlui-accordion-panel-1` and mis-wire aria-controls.
let instanceCount = 0;

export function initAccordions(root, cleanups) {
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
