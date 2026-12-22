import { SELECTOR, queryAll, listen } from '../core/dom.js';

// and an unreadable size must not be shown as "NaN KB" — humanize instead.
function formatFileSize(raw) {
  const bytes = Number(raw);
  if (!Number.isFinite(bytes) || bytes < 0) return 'unknown size';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  // only possible with hostile/fake inputs — the File API guarantees integer
  // sizes) used to produce a negative unit index ("512 undefined"). Sub-byte
  // values now render in bytes, rounded by the existing convention.
  const exponent = Math.min(Math.max(Math.floor(Math.log(bytes) / Math.log(1024)), 0), units.length - 1);
  const scaled = bytes / 1024 ** exponent;
  const rounded = exponent === 0 || scaled >= 10 ? Math.round(scaled) : Math.round(scaled * 10) / 10;
  return `${rounded} ${units[exponent]}`;
}

// file-picker hint only — browsers never apply it to drag-and-drop, and the
// framework does not validate types or sizes by default. Integrators can opt in
// with:
//   data-xvrlui-file-accept=".png,.jpg,image/*"  (comma list: extensions or MIME types)
//   data-xvrlui-file-max-size="5242880"          (maximum size in bytes)
// These are UX affordances only — uploads must always be validated server-side.
function isAcceptedBy(input, file) {
  const accept = input.getAttribute('data-xvrlui-file-accept');
  if (accept) {
    const tokens = accept.split(',').map((token) => token.trim().toLowerCase()).filter(Boolean);
    const name = String(file.name || '').toLowerCase();
    const type = String(file.type || '').toLowerCase();
    const matches = tokens.some((token) => {
      if (token.endsWith('/*')) return type.startsWith(token.slice(0, -1));
      if (token.startsWith('.')) return name.endsWith(token);
      return type === token || name.endsWith(`.${token}`);
    });
    if (!matches) return false;
  }
  const maxAttribute = input.getAttribute('data-xvrlui-file-max-size');
  // Number(' ') === 0, which would silently reject every file. A trimmed
  // value is still coerced with Number ("600", "+600", "\t600\n", "5e3",
  // "0x10" all resolve as documented); non-numeric values disable the guard.
  if (maxAttribute !== null && maxAttribute.trim() !== '') {
    const max = Number(maxAttribute);
    if (Number.isFinite(max) && max >= 0 && Number(file.size) > max) return false;
  }
  return true;
}

export function initFileUploads(root, cleanups) {
  queryAll(root, SELECTOR.fileInput).forEach((input) => {
    const dropzoneId = input.getAttribute('data-xvrlui-dropzone');
    const doc = root.ownerDocument || globalThis.document || null;
    // getElementById never resolves — mirroring getTarget's `#` stripping
    // makes the documented form actually wire the component.
    const byId = (value) => doc?.getElementById(value.startsWith('#') ? value.slice(1) : value) || null;
    const dropzone = dropzoneId ? byId(dropzoneId) : input.closest('.xvrlui-file')?.querySelector(SELECTOR.fileDropzone);
    const listId = input.getAttribute('data-xvrlui-file-list');
    const list = listId ? byId(listId) : input.closest('.xvrlui-file')?.querySelector('.xvrlui-file__list');
    const render = (files) => {
      if (!list) return;
      list.replaceChildren();
      let skipped = 0;
      [...files].forEach((file) => {
        if (!isAcceptedBy(input, file)) { skipped += 1; return; }
        const item = list.ownerDocument.createElement('li');
        item.className = 'xvrlui-file__item';
        const name = list.ownerDocument.createElement('span');
        name.className = 'xvrlui-file__name';
        name.textContent = file.name;
        const size = list.ownerDocument.createElement('span');
        size.className = 'xvrlui-file__size';
        size.textContent = formatFileSize(file.size);
        item.append(name, size); list.append(item);
      });
      if (skipped > 0) {
        const note = list.ownerDocument.createElement('li');
        note.className = 'xvrlui-file__item xvrlui-file__item--rejected';
        note.textContent = `${skipped} file${skipped === 1 ? '' : 's'} skipped (unsupported type or size).`;
        list.append(note);
      }
    };
    listen(input, 'change', () => render(input.files || []), undefined, cleanups);
    if (!dropzone) return;
    ['dragenter', 'dragover'].forEach((type) => listen(dropzone, type, (event) => {
      event.preventDefault(); dropzone.classList.add('is-dragover'); dropzone.setAttribute('aria-dropeffect', 'copy');
    }, undefined, cleanups));
    ['dragleave', 'dragend'].forEach((type) => listen(dropzone, type, () => {
      dropzone.classList.remove('is-dragover'); dropzone.removeAttribute('aria-dropeffect');
    }, undefined, cleanups));
    listen(dropzone, 'drop', (event) => {
      event.preventDefault(); dropzone.classList.remove('is-dragover'); dropzone.removeAttribute('aria-dropeffect');
      const files = event.dataTransfer?.files;
      if (!files?.length) return;
      let assigned = false;
      if (typeof DataTransfer === 'function') {
        try {
          const transfer = new DataTransfer();[...files].forEach((file) => transfer.items.add(file)); input.files = transfer.files;
          // Some browsers make input.files read-only. Only treat the assignment as
          // successful when the dropped files actually landed on the input —
          // otherwise the synthetic change below would re-render from the stale
          assigned = input.files === transfer.files
            || (input.files?.length === files.length && input.files?.[0] === files[0]);
        } catch { /* read-only input.files: render the dropped file names only */ }
      }
      render(files);
      if (assigned) input.dispatchEvent(new Event('change', { bubbles: true }));
    }, undefined, cleanups);
  });
}
