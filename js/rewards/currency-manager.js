/**
 * DEBUG DUNGEON — Modular Gold & Special Resources Manager (Phase 06)
 * Prevents negative balances and prepares currency APIs for future shop integration.
 */

export class CurrencyManager {
  constructor({ eventBus = null, initialGold = 0 } = {}) {
    this._eventBus = eventBus;
    this._gold = Math.max(0, Math.floor(Number(initialGold) || 0));
    this._resources = Object.create(null);
  }

  getGold() {
    return this._gold;
  }

  hasGold(amount) {
    const req = Math.floor(Number(amount) || 0);
    return req >= 0 && this._gold >= req;
  }

  addGold(amount, reason = 'reward') {
    const amt = Math.floor(Number(amount) || 0);
    if (amt < 0) {
      throw new RangeError('Cannot add a negative gold amount.');
    }
    this._gold += amt;
    this._emit('currency:changed', { gold: this._gold, delta: amt, reason });
    return this._gold;
  }

  removeGold(amount, reason = 'spend') {
    const amt = Math.floor(Number(amount) || 0);
    if (amt < 0) {
      throw new RangeError('Cannot remove a negative gold amount.');
    }
    if (amt > this._gold) {
      return { success: false, balance: this._gold, reason: 'Insufficient gold.' };
    }
    this._gold -= amt;
    this._emit('currency:changed', { gold: this._gold, delta: -amt, reason });
    return { success: true, balance: this._gold };
  }

  addResource(resourceKey, quantity = 1) {
    if (!resourceKey || typeof resourceKey !== 'string') {
      throw new TypeError('Resource key must be a non-empty string.');
    }
    const qty = Math.floor(Number(quantity) || 0);
    if (qty < 0) throw new RangeError('Resource quantity cannot be negative.');
    this._resources[resourceKey] = (this._resources[resourceKey] || 0) + qty;
    this._emit('currency:changed', { gold: this._gold, resources: this.getResources() });
    return this._resources[resourceKey];
  }

  getResource(resourceKey) {
    return this._resources[resourceKey] || 0;
  }

  getResources() {
    return { ...this._resources };
  }

  reset() {
    this._gold = 0;
    this._resources = Object.create(null);
    this._emit('currency:changed', { gold: 0, resources: {}, reason: 'reset' });
  }

  _emit(eventName, payload) {
    if (this._eventBus) this._eventBus.emit(eventName, payload);
  }
}
