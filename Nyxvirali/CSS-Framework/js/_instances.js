const registry = new WeakMap();

export function getInstance(element, type) {
  if (!element || !type) return null;
  return registry.get(element)?.get(type) ?? null;
}

export function setInstance(element, type, instance) {
  if (!element || !type || !instance) throw new TypeError("setInstance requires an element, type, and instance.");
  let instances = registry.get(element);
  if (!instances) {
    instances = new Map();
    registry.set(element, instances);
  }
  const previous = instances.get(type);
  if (previous && previous !== instance) {
    previous.dispose?.();
    instances = registry.get(element);
    if (!instances) {
      instances = new Map();
      registry.set(element, instances);
    }
  }
  instances.set(type, instance);
  return instance;
}

export function removeInstance(element, type, expectedInstance) {
  if (!element || !type) return false;
  const instances = registry.get(element);
  if (!instances) return false;
  if (expectedInstance && instances.get(type) !== expectedInstance) return false;
  const removed = instances.delete(type);
  if (instances.size === 0) registry.delete(element);
  return removed;
}

export class Component {
  constructor(element, type) {
    if (!element || typeof element.addEventListener !== "function") {
      throw new TypeError(`${type} component requires a DOM element.`);
    }
    this._el = element;
    this._type = type;
    this._disposers = [];
    this._disposed = false;
    setInstance(element, type, this);
  }

  on(target, eventName, handler, options) {
    if (this._disposed) throw new Error("Cannot bind events on a disposed component.");
    target.addEventListener(eventName, handler, options);
    this._disposers.push(() => target.removeEventListener(eventName, handler, options));
    return this;
  }

  addDisposer(disposer) {
    if (typeof disposer !== "function") throw new TypeError("A disposer must be a function.");
    if (this._disposed) disposer();
    else this._disposers.push(disposer);
    return this;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    for (const dispose of this._disposers.splice(0).reverse()) {
      try { dispose(); } catch { /* Continue releasing the remaining resources. */ }
    }
    removeInstance(this._el, this._type, this);
    this._el = null;
  }
}

export function dispatch(element, name, detail = {}, options = {}) {
  if (!element?.dispatchEvent) return false;
  const EventConstructor = element.ownerDocument?.defaultView?.CustomEvent ?? globalThis.CustomEvent;
  if (typeof EventConstructor !== "function") return false;
  return element.dispatchEvent(new EventConstructor(`nyxvirali:${name}`, {
    bubbles: true,
    cancelable: options.cancelable ?? true,
    detail,
  }));
}
