import { SELECTOR, queryAll, listen } from '../core/dom.js';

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

export function initValidation(root, cleanups) {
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
