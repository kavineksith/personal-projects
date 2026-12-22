const timers = new WeakMap();
// A toast variant becomes a CSS modifier class (`xvrlui-toast--<variant>`); only allow a safe
// identifier so an untrusted options.variant cannot inject extra classes or selectors.
const VARIANT_PATTERN = /^[a-z0-9-]+$/i;

export function showToast(message, options = {}) {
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
