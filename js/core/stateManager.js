/**
 * DEBUG DUNGEON — Reactive State Manager
 * Centralized, shallow-immutable state store for UI shell and future gameplay modules.
 */

function cloneValue(value) {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

export class StateManager {
  constructor(initialState = {}, eventBus = null) {
    this._initialState = cloneValue(initialState);
    this._state = cloneValue(initialState);
    this._eventBus = eventBus;
    this._subscribers = new Set();
  }

  getState() {
    return cloneValue(this._state);
  }

  patch(partial, reason = 'state:patch') {
    if (!partial || typeof partial !== 'object' || Array.isArray(partial)) {
      throw new TypeError('State patch must be a plain object.');
    }

    const previous = this.getState();
    this._state = {
      ...this._state,
      ...cloneValue(partial),
    };
    const next = this.getState();

    for (const subscriber of this._subscribers) {
      subscriber(next, previous, reason);
    }

    if (this._eventBus) {
      this._eventBus.emit('state:changed', { reason, next, previous });
    }

    return next;
  }

  subscribe(listener) {
    if (typeof listener !== 'function') {
      throw new TypeError('State subscriber must be a function.');
    }
    this._subscribers.add(listener);
    return () => this._subscribers.delete(listener);
  }

  reset(reason = 'state:reset') {
    const previous = this.getState();
    this._state = cloneValue(this._initialState);
    const next = this.getState();

    for (const subscriber of this._subscribers) {
      subscriber(next, previous, reason);
    }

    if (this._eventBus) {
      this._eventBus.emit('state:changed', { reason, next, previous });
    }

    return next;
  }
}
