/**
 * DEBUG DUNGEON — Collectible Item Manager (Phase 06)
 * Manages healing items, combat consumables, and special resources with stack limits.
 * Compatible with future Inventory UI integration.
 */

export class ItemManager {
  constructor({ catalog = [], eventBus = null } = {}) {
    this._eventBus = eventBus;
    this._catalog = new Map();
    this._owned = new Map(); // itemId -> { ...itemDef, quantity }
    this.setCatalog(catalog);
  }

  setCatalog(items = []) {
    this._catalog = new Map();
    for (const item of items) {
      if (item && typeof item.id === 'string') {
        this._catalog.set(item.id, {
          ...item,
          stackLimit: Math.max(1, Number(item.stackLimit) || 1),
        });
      }
    }
  }

  getCatalog() {
    return Array.from(this._catalog.values()).map((i) => ({ ...i }));
  }

  getDefinition(itemId) {
    return this._catalog.get(itemId) || null;
  }

  addItem(itemOrId, quantity = 1) {
    const qty = Math.floor(Number(quantity) || 0);
    if (qty <= 0) {
      return { added: 0, overflow: 0, quantity: this.getQuantity(typeof itemOrId === 'string' ? itemOrId : itemOrId?.id) };
    }

    const def = typeof itemOrId === 'string' ? this._catalog.get(itemOrId) : itemOrId;
    if (!def || !def.id) {
      throw new RangeError(`Unknown item: "${itemOrId}".`);
    }

    const stackLimit = Math.max(1, Number(def.stackLimit) || 1);
    const existing = this._owned.get(def.id);
    const currentQty = existing ? existing.quantity : 0;
    const nextQty = Math.min(stackLimit, currentQty + qty);
    const added = nextQty - currentQty;
    const overflow = qty - added;

    this._owned.set(def.id, {
      ...def,
      stackLimit,
      quantity: nextQty,
    });

    this._emit('items:changed', { itemId: def.id, quantity: nextQty, added });
    return { added, overflow, quantity: nextQty };
  }

  removeItem(itemId, quantity = 1) {
    const qty = Math.floor(Number(quantity) || 0);
    const existing = this._owned.get(itemId);
    if (!existing || qty <= 0 || existing.quantity < qty) {
      return { success: false, quantity: existing ? existing.quantity : 0 };
    }

    const remaining = existing.quantity - qty;
    if (remaining <= 0) {
      this._owned.delete(itemId);
    } else {
      existing.quantity = remaining;
    }

    this._emit('items:changed', { itemId, quantity: Math.max(0, remaining) });
    return { success: true, quantity: Math.max(0, remaining) };
  }

  getQuantity(itemId) {
    return this._owned.get(itemId)?.quantity || 0;
  }

  getItem(itemId) {
    const found = this._owned.get(itemId);
    return found ? { ...found } : null;
  }

  getAllItems() {
    return Array.from(this._owned.values()).map((i) => ({ ...i }));
  }

  reset() {
    this._owned.clear();
    this._emit('items:changed', { reset: true });
  }

  _emit(eventName, payload) {
    if (this._eventBus) this._eventBus.emit(eventName, payload);
  }
}
