/*! Nyxvirali UI v3 — _instances.js · per-element instance registry · MIT */
const registry = new WeakMap();

export function getInstance(el, type) { return registry.get(el)?.get(type) ?? null; }

export function setInstance(el, type, inst) {
  if (!registry.has(el)) registry.set(el, new Map());
  registry.get(el).set(type, inst);
  return inst;
}

export function removeInstance(el, type) { registry.get(el)?.delete(type); }

export class Component {
  constructor(element, type) { this._el = element; this._type = type; this._disposers = []; setInstance(element, type, this); }
  on(target, type, handler, opts) { target.addEventListener(type, handler, opts); this._disposers.push(() => target.removeEventListener(type, handler, opts)); return this; }
  dispose() { this._disposers.forEach((fn) => fn()); this._disposers = []; removeInstance(this._el, this._type); this._el = null; }
}

export function dispatch(el, name, detail = {}) {
  return el.dispatchEvent(new CustomEvent(`nyxvirali:${name}`, { bubbles: true, cancelable: true, detail }));
}
