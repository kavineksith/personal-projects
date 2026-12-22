// no jsdom; elements record attributes, class list, children and listeners).
export class FakeClassList {
  constructor(el) { this.el = el; this.set = new Set(); }
  add(...c) { c.forEach((x) => this.set.add(x)); }
  remove(...c) { c.forEach((x) => this.set.delete(x)); }
  toggle(c, force) { force === undefined ? (this.set.has(c) ? this.set.delete(c) : this.set.add(c)) : force ? this.set.add(c) : this.set.delete(c); }
  contains(c) { return this.set.has(c); }
  toString() { return [...this.set].join(' '); }
}

export class FakeElement {
  constructor(tag) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.nodeType = 1;
    this.children = [];
    this.parentNode = null;
    this.attributes = new Map();
    this.classList = new FakeClassList(this);
    this.dataset = {};
    this.listeners = {};
    this.hidden = false;
    this.disabled = false;
    this.type = '';
    this.id = '';
    this.className = '';
    this.value = '';
    this.files = null;
    this.ownerDocument = null;
    this._text = '';
    this.validity = {};
    this.noValidate = false;
    this.style = { _props: {}, setProperty(p, v) { this._props[p] = String(v); }, removeProperty(p) { delete this._props[p]; } };
  }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); }
  setAttribute(k, v) {
    this.attributes.set(String(k), String(v));
    if (k === 'id') this.id = String(v);
    if (k === 'class') {
      this.className = String(v);
      this.classList = new FakeClassList(this);
      String(v).split(/\s+/).filter(Boolean).forEach((c) => this.classList.add(c));
    }
  }
  getAttribute(k) { return this.attributes.has(String(k)) ? this.attributes.get(String(k)) : null; }
  removeAttribute(k) { this.attributes.delete(String(k)); }
  hasAttribute(k) { return this.attributes.has(String(k)); }
  append(...nodes) {
    nodes.forEach((n) => {
      if (n == null) return;
      if (typeof n === 'string') { this._text += n; return; }
      n.parentNode = this;
      n.ownerDocument = n.ownerDocument || this.ownerDocument;
      this.children.push(n);
    });
  }
  appendChild(n) { this.append(n); return n; }
  replaceChildren() { this.children = []; this._text = ''; }
  remove() { if (this.parentNode?.children) this.parentNode.children = this.parentNode.children.filter((c) => c !== this); this.parentNode = null; }
  closest(sel) { return this._closest ? this._closest(sel) : null; }
  matches(sel) { return false; }
  contains(n) { return false; }
  querySelector(sel) { return null; }
  querySelectorAll(sel) { return []; }
  getClientRects() { return []; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
  dispatchEvent() { return true; }
  focus() { this._focused = true; }
  click() { (this.listeners.click || []).forEach((f) => f({ target: this, key: '', preventDefault() {} })); }
  fire(type, event = {}) { (this.listeners[type] || []).forEach((f) => f({ target: this, preventDefault() {}, ...event })); }
  getBoundingClientRect() { return { width: 0, height: 0, top: 0, left: 0 }; }
  showModal() { this._open = true; this.open = true; }
  close() { this._open = false; this.open = false; }
  get open() { return this._open; }
  set open(v) { this._open = v; }
  checkValidity() { return this._valid ?? true; }
  get elements() { return []; }
}

export class FakeDocument extends FakeElement {
  constructor() {
    super('#document');
    this.nodeType = 9;
    this.body = new FakeElement('body');
    this.body.ownerDocument = this;
    this.documentElement = new FakeElement('html');
    this.documentElement.ownerDocument = this;
    this.activeElement = null;
    this._byId = new Map();
  }
  createElement(tag) { const el = new FakeElement(tag); el.ownerDocument = this; return el; }
  getElementById(id) { return this._byId.get(id) || null; }
}

// Install the ambient browser globals the modules read (idempotent), so tests
// do not depend on a real DOM being present.
export function installGlobals(doc) {
  const g = globalThis;
  g.CustomEvent = g.CustomEvent || class CustomEvent { constructor(t, o) { this.type = t; Object.assign(this, o || {}); } };
  g.CSS = g.CSS || { supports: () => true };
  if (doc) g.document = doc;
}
