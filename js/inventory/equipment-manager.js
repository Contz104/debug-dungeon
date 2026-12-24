/**
 * DEBUG DUNGEON — Equipment Slot Manager (Phase 10)
 * Manages Weapon, Helmet, Chest Armour, Gloves, Boots, Accessory 1 & Accessory 2.
 * Handles atomic slot replacement, slot validation, unequip capacity checks, and run resets.
 */

import {
  EQUIPMENT_SLOT_IDS,
  isItemCompatibleWithSlot,
  resolveCompatibleSlots,
} from './equipment-slots.js';
import { computeEquipmentModifiers } from './equipment-effects.js';

export class EquipmentManager {
  constructor({ inventoryManager, eventBus = null }) {
    this.inventoryManager = inventoryManager;
    this.eventBus = eventBus;
    this._slots = this._createEmptySlots();
  }

  _createEmptySlots() {
    const map = {};
    for (const id of EQUIPMENT_SLOT_IDS) {
      map[id] = null;
    }
    return map;
  }

  getEquipped() {
    const copy = {};
    for (const id of EQUIPMENT_SLOT_IDS) {
      copy[id] = this._slots[id] ? { ...this._slots[id] } : null;
    }
    return copy;
  }

  getEquippedInSlot(slotId) {
    return this._slots[slotId] ? { ...this._slots[slotId] } : null;
  }

  /**
   * Equips an item from the inventory into a compatible slot, atomically swapping any existing item back.
   */
  equip(itemId, targetSlotId = null) {
    const owned = this.inventoryManager.getItem(itemId);
    if (!owned || owned.quantity < 1) {
      return { success: false, reason: 'Item is not available in inventory.' };
    }

    const compatibleSlots = resolveCompatibleSlots(owned, this.inventoryManager.slotsConfig);
    if (compatibleSlots.length === 0) {
      return { success: false, reason: `"${owned.name}" cannot be equipped.` };
    }

    let slotId = targetSlotId;
    if (slotId) {
      if (!isItemCompatibleWithSlot(owned, slotId, this.inventoryManager.slotsConfig)) {
        return {
          success: false,
          reason: `"${owned.name}" is incompatible with slot "${slotId}".`,
        };
      }
    } else {
      // Auto-select first empty compatible slot, otherwise replace the first compatible slot
      slotId = compatibleSlots.find((s) => !this._slots[s]) || compatibleSlots[0];
    }

    const previous = this._slots[slotId];

    // If replacing an equipped item with a stack of >1 in inventory while inventory is full,
    // verify there is space for the previously equipped item before modifying anything.
    if (previous && owned.quantity > 1 && !this.inventoryManager.canAcceptItem(previous.id)) {
      return {
        success: false,
        reason: 'Inventory is full; cannot swap out currently equipped item.',
      };
    }

    const removed = this.inventoryManager.removeItem(itemId, 1);
    if (!removed.success) {
      return { success: false, reason: 'Failed to remove item from inventory for equipping.' };
    }

    if (previous) {
      const returned = this.inventoryManager.addItem(previous.id, 1);
      if (!returned.success) {
        // Rollback atomically if returning previous item failed
        this.inventoryManager.addItem(owned.id, 1);
        return { success: false, reason: 'Inventory is full; swap cancelled safely.' };
      }
    }

    const equippedCopy = { ...owned };
    delete equippedCopy.quantity;
    this._slots[slotId] = equippedCopy;

    this._emit('equipment:changed', {
      action: 'equip',
      slotId,
      equipped: equippedCopy,
      replaced: previous || null,
    });

    return {
      success: true,
      slotId,
      equipped: { ...equippedCopy },
      replaced: previous ? { ...previous } : null,
    };
  }

  /**
   * Unequips an item from a slot back into inventory if inventory has capacity.
   */
  unequip(slotId) {
    if (!EQUIPMENT_SLOT_IDS.includes(slotId)) {
      return { success: false, reason: `Unknown equipment slot "${slotId}".` };
    }
    const existing = this._slots[slotId];
    if (!existing) {
      return { success: false, reason: `Slot "${slotId}" is already empty.` };
    }
    if (!this.inventoryManager.canAcceptItem(existing.id)) {
      return {
        success: false,
        reason: 'Inventory is full; free a slot before unequipping.',
      };
    }

    const added = this.inventoryManager.addItem(existing.id, 1);
    if (!added.success) {
      return { success: false, reason: 'Unable to return item to inventory.' };
    }

    this._slots[slotId] = null;
    this._emit('equipment:changed', {
      action: 'unequip',
      slotId,
      unequipped: existing,
    });

    return { success: true, slotId, unequipped: { ...existing } };
  }

  getModifiers({ playerHp = 100, maxHp = 100 } = {}) {
    return computeEquipmentModifiers(this._slots, { playerHp, maxHp });
  }

  reset() {
    this._slots = this._createEmptySlots();
    this._emit('equipment:changed', { action: 'reset' });
  }

  _emit(eventName, payload) {
    if (this.eventBus) this.eventBus.emit(eventName, payload);
  }
}
