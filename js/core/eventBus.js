/**
 * DEBUG DUNGEON — Modular Event Bus
 * Lightweight pub/sub channel connecting UI, Combat, Coding Engine, and State modules.
 */

export class EventBus {
  constructor(maxHistory = 50) {
    this._listeners = new Map();
    this._history = [];
    this._maxHistory = maxHistory;
  }

  on(eventName, handler) {
    if (typeof eventName !== 'string' || !eventName.trim()) {
      throw new TypeError('Event name must be a non-empty string.');
    }
    if (typeof handler !== 'function') {
      throw new TypeError('Event handler must be a function.');
    }

    if (!this._listeners.has(eventName)) {
      this._listeners.set(eventName, new Set());
    }
    this._listeners.get(eventName).add(handler);

    return () => this.off(eventName, handler);
  }

  once(eventName, handler) {
    const wrapped = (payload, meta) => {
      this.off(eventName, wrapped);
      handler(payload, meta);
    };
    return this.on(eventName, wrapped);
  }

  off(eventName, handler) {
    const handlers = this._listeners.get(eventName);
    if (!handlers) return;
    handlers.delete(handler);
    if (handlers.size === 0) {
      this._listeners.delete(eventName);
    }
  }

  emit(eventName, payload = {}) {
    const meta = {
      eventName,
      timestamp: new Date().toISOString(),
    };

    this._history.push({ ...meta, payload });
    if (this._history.length > this._maxHistory) {
      this._history.shift();
    }

    const handlers = this._listeners.get(eventName);
    if (!handlers || handlers.size === 0) return 0;

    let invoked = 0;
    for (const handler of Array.from(handlers)) {
      handler(payload, meta);
      invoked += 1;
    }
    return invoked;
  }

  getHistory() {
    return this._history.slice();
  }

  clear(eventName) {
    if (eventName) {
      this._listeners.delete(eventName);
    } else {
      this._listeners.clear();
    }
  }
}
