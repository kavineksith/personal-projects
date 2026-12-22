// Behavioral tests: file-upload — filename rendered via textContent, size math,
// list wiring on the fake DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FakeDocument, FakeElement, installGlobals } from './helpers/fake-dom.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'src', 'js');
const { initFileUploads } = await import(join(src, 'forms', 'file-upload.js'));

function makeUpload(doc, fileName, size) {
  const input = doc.createElement('input');
  input.type = 'file';
  input.setAttribute('data-xvrlui-file-input', '');
  const file = { name: fileName, size };
  input.files = { length: 1, 0: file, *[Symbol.iterator]() { yield file; } };
  const list = doc.createElement('ul');
  list.className = 'xvrlui-file__list';
  const field = doc.createElement('div');
  field.className = 'xvrlui-file';
  field.append(input, list);
  field.querySelector = (sel) => (sel.includes('list') ? list : null);
  input.closest = (sel) => (sel.includes('xvrlui-file') ? field : null);
  const root = new FakeElement('div');
  root.querySelectorAll = () => [input];
  root.ownerDocument = doc;
  return { input, list, root, cleanups: [] };
}

test('hostile filename is rendered as literal text (no HTML injection)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const payload = 'x)<script>alert(1)</script>';
  const { input, list, root, cleanups } = makeUpload(doc, payload, 2048);
  initFileUploads(root, cleanups);
  input.fire('change');
  const nameSpan = list.children[0]?.children[0];
  assert.ok(nameSpan, 'file item rendered');
  assert.equal(nameSpan.textContent, payload, 'filename verbatim in a text node');
});

test('file size is humanized honestly (no invented minimum, no NaN)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const { input, list, root, cleanups } = makeUpload(doc, 'report.pdf', 2560);
  initFileUploads(root, cleanups);
  input.fire('change');
  const sizeSpan = list.children[0]?.children[1];
  assert.equal(sizeSpan.textContent, '2.5 KB', '2560 bytes = 2.5 KB (not a rounded-up 3 KB)');
});

test('edge-case sizes render honestly (UIFW-010)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const cases = [
    [0, '0 B'],
    [-5000, 'unknown size'],
    [NaN, 'unknown size'],
    [400, '400 B'],
    [1024 * 1024, '1 MB'],
    [10 * 1024 * 1024 * 1024, '10 GB']
  ];
  for (const [size, expected] of cases) {
    const { input, list, root, cleanups } = makeUpload(doc, 'f.bin', size);
    initFileUploads(root, cleanups);
    input.fire('change');
    assert.equal(list.children[0]?.children[1]?.textContent, expected, `size ${size} renders ${expected}`);
  }
});

test('render replaces previous list contents', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const { input, list, root, cleanups } = makeUpload(doc, 'a.png', 1024);
  initFileUploads(root, cleanups);
  input.fire('change');
  assert.equal(list.children.length, 1);
  const file = { name: 'b.png', size: 1024 };
  input.files = { length: 2, 0: file, 1: file, *[Symbol.iterator]() { yield file; yield file; } };
  input.fire('change');
  assert.equal(list.children.length, 2, 'list re-rendered with the new selection');
});

test('file upload with no global document does not throw (ownerDocument used)', () => {
  const savedDoc = globalThis.document;
  delete globalThis.document;
  try {
    const doc = new FakeDocument(); // not installed globally — only ownerDocument links
    const { input, root, cleanups } = makeUpload(doc, 'f.txt', 1024);
    // input has a data-xvrlui-dropzone attr path exercised? use closest path; no crash expected
    initFileUploads(root, cleanups);
    assert.ok(Array.isArray(cleanups));
  } finally {
    if (savedDoc !== undefined) globalThis.document = savedDoc;
  }
});

function makeDropUpload(doc, files) {
  const input = doc.createElement('input');
  input.type = 'file';
  input.setAttribute('data-xvrlui-file-input', '');
  input.files = files; // stale previous selection
  const list = doc.createElement('ul');
  list.className = 'xvrlui-file__list';
  const dropzone = doc.createElement('div');
  dropzone.className = 'xvrlui-file__dropzone';
  const field = doc.createElement('div');
  field.className = 'xvrlui-file';
  field.append(input, list, dropzone);
  field.querySelector = (sel) => (sel.includes('list') ? list : (sel.includes('file-dropzone') ? dropzone : null));
  input.closest = (sel) => (sel.includes('xvrlui-file') ? field : null);
  const root = new FakeElement('div');
  root.querySelectorAll = () => [input];
  root.ownerDocument = doc;
  return { input, list, dropzone, root, cleanups: [] };
}

function fileList(entries) {
  return {
    length: entries.length,
    ...entries,
    *[Symbol.iterator]() { for (const entry of entries) yield entry; }
  };
}

test('dropped files persist when input.files is read-only (UIFW-006)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const dropped = fileList([{ name: 'dropped-a.bin', size: 100 }, { name: 'dropped-b.bin', size: 200 }]);
  const { input, list, dropzone, root, cleanups } = makeDropUpload(doc, fileList([]));
  // Read-only browser: DataTransfer exists but adding items / assigning files fails.
  globalThis.DataTransfer = class {
    constructor() { this.items = { add() { throw new TypeError('read-only'); } }; this.files = { length: 0 }; }
  };
  let syntheticChanges = 0;
  input.dispatchEvent = (event) => {
    if (event.type === 'change') syntheticChanges += 1;
    (input.listeners.change || []).forEach((fn) => fn({ target: input }));
    return true;
  };
  try {
    initFileUploads(root, cleanups);
    dropzone.fire('drop', { dataTransfer: { files: dropped } });
    assert.equal(list.children.length, 2, 'dropped files are rendered');
    assert.equal(list.children[0].children[0].textContent, 'dropped-a.bin', 'dropped file name shown');
    assert.equal(syntheticChanges, 0, 'no synthetic change dispatched from a failed assignment (it would wipe the list)');
    assert.equal(list.children.length, 2, 'dropped files still shown after the drop handler completes');
  } finally {
    delete globalThis.DataTransfer;
  }
});

test('dropped files dispatch change when the input assignment succeeds', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const dropped = fileList([{ name: 'ok.bin', size: 50 }]);
  const { input, list, dropzone, root, cleanups } = makeDropUpload(doc, fileList([]));
  globalThis.DataTransfer = class {
    constructor() { this.items = { add() {} }; this.files = dropped; }
  };
  let syntheticChanges = 0;
  input.dispatchEvent = (event) => {
    if (event.type === 'change') syntheticChanges += 1;
    (input.listeners.change || []).forEach((fn) => fn({ target: input }));
    return true;
  };
  try {
    initFileUploads(root, cleanups);
    dropzone.fire('drop', { dataTransfer: { files: dropped } });
    assert.equal(syntheticChanges, 1, 'integrator change listeners see the drop');
    assert.equal(list.children.length, 1, 're-render from input.files shows the dropped file (consistent, not wiped)');
  } finally {
    delete globalThis.DataTransfer;
  }
});

test('data-xvrlui-file-accept filters mismatched files and reports them (UIFW-003)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const files = fileList([
    { name: 'photo.png', size: 1024, type: 'image/png' },
    { name: 'notes.txt', size: 512, type: 'text/plain' },
    { name: 'vector.svg', size: 512, type: 'image/svg+xml' }
  ]);
  const { input, list, root, cleanups } = makeUpload(doc, 'photo.png', 1024);
  input.files = files;
  input.setAttribute('data-xvrlui-file-accept', '.png,image/*');
  initFileUploads(root, cleanups);
  input.fire('change');
  const names = list.children.filter((item) => item.children[0]).map((item) => item.children[0].textContent);
  assert.deepEqual(names, ['photo.png', 'vector.svg'], 'extension and MIME tokens both match');
  assert.equal(list.children.at(-1).className, 'xvrlui-file__item xvrlui-file__item--rejected', 'skip note rendered');
  assert.match(list.children.at(-1).textContent, /1 file skipped/);
});

test('data-xvrlui-file-max-size caps oversized files (UIFW-003)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const files = fileList([
    { name: 'small.bin', size: 1024 },
    { name: 'large.bin', size: 10 * 1024 * 1024 }
  ]);
  const { input, list, root, cleanups } = makeUpload(doc, 'small.bin', 1024);
  input.files = files;
  input.setAttribute('data-xvrlui-file-max-size', '1048576');
  initFileUploads(root, cleanups);
  input.fire('change');
  const names = list.children.filter((item) => item.children[0]).map((item) => item.children[0].textContent);
  assert.deepEqual(names, ['small.bin'], 'oversized file skipped');
  assert.match(list.children.at(-1).textContent, /1 file skipped/);
});

// shipped demo (demo/index.html) and the docs/FORMS.md example use the `#id`
// form, which getElementById never resolved — the demo dropzone had zero
// listeners. Both forms must wire the component.
function makeAttrUpload(doc, dropzoneRef, listRef) {
  const input = doc.createElement('input');
  input.type = 'file';
  input.setAttribute('data-xvrlui-file-input', '');
  if (dropzoneRef !== undefined) input.setAttribute('data-xvrlui-dropzone', dropzoneRef);
  if (listRef !== undefined) input.setAttribute('data-xvrlui-file-list', listRef);
  const dropzone = doc.createElement('div');
  dropzone.setAttribute('id', 'attr-drop');
  const list = doc.createElement('ul');
  list.setAttribute('id', 'attr-list');
  doc._byId.set('attr-drop', dropzone);
  doc._byId.set('attr-list', list);
  const file = { name: 'attr.png', size: 1024 };
  input.files = { length: 1, 0: file, *[Symbol.iterator]() { yield file; } };
  const root = new FakeElement('div');
  root.querySelectorAll = () => [input];
  root.ownerDocument = doc;
  return { input, dropzone, list, root, cleanups: [] };
}

for (const [form, dropzoneRef, listRef] of [
  ['the #id form used by the demo and docs', '#attr-drop', '#attr-list'],
  ['the bare-id form', 'attr-drop', 'attr-list']
]) {
  test(`dropzone and list wire from data-xvrlui attributes in ${form} (R3-UIFW-002)`, () => {
    const doc = new FakeDocument();
    installGlobals(doc);
    const { input, dropzone, list, root, cleanups } = makeAttrUpload(doc, dropzoneRef, listRef);
    initFileUploads(root, cleanups);
    assert.equal((dropzone.listeners.dragover || []).length, 1, 'dropzone drag styling wired');
    assert.equal((dropzone.listeners.drop || []).length, 1, 'dropzone drop handler wired');
    input.fire('change');
    assert.equal(list.children.length, 1, 'list renders the selection');
    assert.equal(list.children[0]?.children[0]?.textContent, 'attr.png', 'file name shown');
    assert.equal(list.children[0]?.children[1]?.textContent, '1 KB', 'file size shown');
  });
}

test('closest() fallback still wires when the attributes are absent (R3-UIFW-002)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  const { input, dropzone, list, root, cleanups } = makeAttrUpload(doc, undefined, undefined);
  initFileUploads(root, cleanups);
  assert.equal((dropzone.listeners.drop || []).length, 0, 'attribute-less dropzone is NOT wired by id');
  // the fallback path resolves through the .xvrlui-file ancestor instead:
  const field = doc.createElement('div');
  field.className = 'xvrlui-file';
  field.append(input, list, dropzone);
  field.querySelector = (sel) => (sel.includes('list') ? list : (sel.includes('dropzone') ? dropzone : null));
  input.closest = (sel) => (sel.includes('xvrlui-file') ? field : null);
  const root2 = new FakeElement('div');
  root2.querySelectorAll = () => [input];
  root2.ownerDocument = doc;
  initFileUploads(root2, []);
  assert.equal((dropzone.listeners.drop || []).length, 1, 'fallback wires the dropzone');
});

test('whitespace-only data-xvrlui-file-max-size is treated as absent (R3-UIFW-005)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  for (const blank of [' ', '  ', '\t', '\n ']) {
    const { input, list, root, cleanups } = makeUpload(doc, 'blank.bin', 100);
    input.setAttribute('data-xvrlui-file-max-size', blank);
    initFileUploads(root, cleanups);
    input.fire('change');
    assert.equal(list.children.length, 1, `guard disabled for ${JSON.stringify(blank)} — file accepted`);
    assert.equal(list.children[0]?.children[0]?.textContent, 'blank.bin', 'file rendered');
    assert.equal(list.children.filter((item) => item.className.includes('--rejected')).length, 0, 'no skip note');
  }
});

test('max-size boundary battery: numeric coercions keep documented semantics (R3-UIFW-005)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  // [attribute, effective limit]: files above the limit are rejected, below accepted.
  const cases = [
    ['600', 600],
    ['+600', 600],
    ['\t600\n', 600],
    ['5e3', 5000],
    ['0x10', 16],
    ['abc', null], // non-numeric → guard disabled
    [null, null] // absent → guard disabled
  ];
  for (const [attribute, limit] of cases) {
    for (const size of [700, 500, 15]) {
      const { input, list, root, cleanups } = makeUpload(doc, 'probe.bin', size);
      if (attribute !== null) input.setAttribute('data-xvrlui-file-max-size', attribute);
      initFileUploads(root, cleanups);
      input.fire('change');
      const accepted = list.children.some((item) => item.children[0]?.textContent === 'probe.bin');
      const expected = limit === null ? true : size <= limit;
      assert.equal(accepted, expected,
        `max-size=${JSON.stringify(attribute)} size=${size}: expected ${expected ? 'accepted' : 'rejected'}`);
    }
  }
});

test('fractional byte sizes render bytes, never an undefined unit (R3-UIFW-006)', () => {
  const doc = new FakeDocument();
  installGlobals(doc);
  // 0 < bytes < 1 used to compute a negative unit index → "512 undefined".
  const cases = [
    [0.5, '1 B'],
    [0.04, '0 B'],
    [0.999, '1 B'],
    [1 / 1024, '0 B'],
    [512.5, '513 B'],
    [1024 * 1.5, '1.5 KB']
  ];
  for (const [size, expected] of cases) {
    const { input, list, root, cleanups } = makeUpload(doc, 'frac.bin', size);
    initFileUploads(root, cleanups);
    input.fire('change');
    const label = list.children[0]?.children[1]?.textContent;
    assert.equal(label, expected, `size ${size} renders ${expected}`);
    assert.ok(!String(label).includes('undefined'), 'no undefined unit');
  }
});
