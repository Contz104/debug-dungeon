/**
 * DEBUG DUNGEON — Inventory, Equipment & Item Management Barrel Exports (Phase 10)
 */

export {
  INVENTORY_CATEGORIES,
  EQUIPMENT_SLOT_IDS,
  DEFAULT_EQUIPMENT_SLOTS,
  normalizeInventoryCategory,
  getSlotDefinition,
  isItemCompatibleWithSlot,
  resolveCompatibleSlots,
} from './equipment-slots.js';
export { DEFAULT_INVENTORY_CAPACITY, InventoryState } from './inventory-state.js';
export { filterAndSortItems } from './inventory-filter.js';
export { InventoryManager } from './inventory-manager.js';
export { createEmptyEquipmentModifiers, computeEquipmentModifiers } from './equipment-effects.js';
export { EquipmentManager } from './equipment-manager.js';
export { calculatePlayerStats } from './stat-calculator.js';
export { ConsumableManager } from './consumable-manager.js';
export { compareEquipment } from './item-comparison.js';
export { buildItemInspection } from './item-inspector.js';
export { InventoryController } from './inventory-controller.js';
