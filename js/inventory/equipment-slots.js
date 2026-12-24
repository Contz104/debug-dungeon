/**
 * DEBUG DUNGEON — Equipment Slots & Inventory Categories (Phase 10)
 * Canonical slot definitions and compatibility validation for Weapons, Armour & Accessories.
 */

export const INVENTORY_CATEGORIES = Object.freeze([
  'weapons',
  'armour',
  'accessories',
  'consumables',
  'materials',
  'special',
]);

export const EQUIPMENT_SLOT_IDS = Object.freeze([
  'weapon',
  'helmet',
  'chest',
  'gloves',
  'boots',
  'accessory1',
  'accessory2',
]);

export const DEFAULT_EQUIPMENT_SLOTS = Object.freeze([
  { id: 'weapon', label: 'Weapon', accepts: ['weapon'] },
  { id: 'helmet', label: 'Helmet', accepts: ['helmet'] },
  { id: 'chest', label: 'Chest Armour', accepts: ['chest'] },
  { id: 'gloves', label: 'Gloves', accepts: ['gloves'] },
  { id: 'boots', label: 'Boots', accepts: ['boots'] },
  { id: 'accessory1', label: 'Accessory 1', accepts: ['accessory'] },
  { id: 'accessory2', label: 'Accessory 2', accepts: ['accessory'] },
]);

/**
 * Normalizes legacy Phase 06 item categories into Phase 10 Inventory Categories
 * without mutating original Phase 06 definitions.
 */
export function normalizeInventoryCategory(rawCategory) {
  switch (String(rawCategory || '').toLowerCase()) {
    case 'weapons':
    case 'weapon':
      return 'weapons';
    case 'armour':
    case 'armor':
      return 'armour';
    case 'accessories':
    case 'accessory':
      return 'accessories';
    case 'consumables':
    case 'consumable':
    case 'healing':
      return 'consumables';
    case 'materials':
    case 'material':
    case 'resource':
      return 'materials';
    case 'special':
    case 'special_items':
      return 'special';
    default:
      return 'special';
  }
}

export function getSlotDefinition(slotId, slotsConfig = DEFAULT_EQUIPMENT_SLOTS) {
  return slotsConfig.find((s) => s.id === slotId) || null;
}

export function isItemCompatibleWithSlot(item, slotId, slotsConfig = DEFAULT_EQUIPMENT_SLOTS) {
  if (!item || typeof item !== 'object' || !item.slot) return false;
  const slotDef = getSlotDefinition(slotId, slotsConfig);
  if (!slotDef) return false;
  return Array.isArray(slotDef.accepts) && slotDef.accepts.includes(item.slot);
}

export function resolveCompatibleSlots(item, slotsConfig = DEFAULT_EQUIPMENT_SLOTS) {
  if (!item || !item.slot) return [];
  return slotsConfig.filter((s) => s.accepts.includes(item.slot)).map((s) => s.id);
}
