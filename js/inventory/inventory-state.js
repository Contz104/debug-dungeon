/**
 * DEBUG DUNGEON — Temporary Run Inventory State (Phase 10)
 * Manages stack sizes, configurable capacity, non-negative quantities, and full-inventory guards.
 * Strictly isolated from permanent PlayerProfileStore.
 */

export const DEFAULT_INVENTORY_CAPACITY = 24;

export class InventoryState {
  constructor({ capacity = DEFAULT_INVENTORY_CAPACITY } = {}) {
    this._capacity = Math.max(1, Math.floor(Number(capacity) || DEFAULT_INVENTORY_CAPACITY));
    this._entries = new Map(); // itemId -> { item, quantity }
  }

  getCapacity() {
    return this._capacity;
  }

  setCapacity(nextCapacity) {
    const cap = Math.floor(Number(nextCapacity) || 0);
    if (cap < 1) throw new RangeError('Inventory capacity must be at least 1.');
    this._capacity = cap;
    return this._capacity;
  }

  getUsedSlots() {
    return this._entries.size;
  }

  isFull() {
    return this._entries.size >= this._capacity;
  }

  hasSlotFor(itemDef) {
    if (!itemDef || !itemDef.id) return false;
    const existing = this._entries.get(itemDef.id);
    const stackLimit = Math.max(1, Number(itemDef.stackLimit) || 1);
    if (existing) {
      return existing.quantity < stackLimit;
    }
    return this._entries.size < this._capacity;
  }

  add(itemDef, quantity = 1) {
    if (!itemDef || typeof itemDef.id !== 'string' || !itemDef.id.trim()) {
      return { success: false, reason: 'invalid_item', added: 0, overflow: 0, quantity: 0 };
    }

    const qty = Math.floor(Number(quantity) || 0);
    if (qty <= 0) {
      return {
        success: false,
        reason: 'invalid_quantity',
        added: 0,
        overflow: 0,
        quantity: this.getQuantity(itemDef.id),
      };
    }

    const stackLimit = Math.max(1, Number(itemDef.stackLimit) || 1);
    const existing = this._entries.get(itemDef.id);

    if (existing) {
      if (existing.quantity >= stackLimit) {
        return {
          success: false,
          reason: 'stack_full',
          added: 0,
          overflow: qty,
          quantity: existing.quantity,
        };
      }
      const nextQty = Math.min(stackLimit, existing.quantity + qty);
      const added = nextQty - existing.quantity;
      existing.quantity = nextQty;
      return {
        success: added > 0,
        reason: added < qty ? 'partial_stack_limit' : null,
        added,
        overflow: qty - added,
        quantity: nextQty,
      };
    }

    if (this._entries.size >= this._capacity) {
      return {
        success: false,
        reason: 'inventory_full',
        added: 0,
        overflow: qty,
        quantity: 0,
      };
    }

    const added = Math.min(stackLimit, qty);
    this._entries.set(itemDef.id, {
      item: { ...itemDef, stackLimit },
      quantity: added,
    });

    return {
      success: true,
      reason: added < qty ? 'partial_stack_limit' : null,
      added,
      overflow: qty - added,
      quantity: added,
    };
  }

  remove(itemId, quantity = 1) {
    const qty = Math.floor(Number(quantity) || 0);
    if (qty <= 0) {
      return { success: false, reason: 'invalid_quantity', quantity: this.getQuantity(itemId) };
    }
    const existing = this._entries.get(itemId);
    if (!existing || existing.quantity < qty) {
      return { success: false, reason: 'insufficient_quantity', quantity: existing ? existing.quantity : 0 };
    }

    const remaining = existing.quantity - qty;
    if (remaining <= 0) {
      this._entries.delete(itemId);
    } else {
      existing.quantity = remaining;
    }

    return { success: true, reason: null, quantity: Math.max(0, remaining) };
  }

  getQuantity(itemId) {
    return this._entries.get(itemId)?.quantity || 0;
  }

  getEntry(itemId) {
    const found = this._entries.get(itemId);
    return found ? { ...found.item, quantity: found.quantity } : null;
  }

  getAll() {
    return Array.from(this._entries.values()).map((e) => ({
      ...e.item,
      quantity: e.quantity,
    }));
  }

  reset() {
    this._entries.clear();
  }
}
