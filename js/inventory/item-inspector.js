/**
 * DEBUG DUNGEON — Item Inspection Builder (Phase 10)
 * Produces structured inspection data (rarity, stats, special effects, actions, and slot comparison).
 */

import { resolveCompatibleSlots, getSlotDefinition } from './equipment-slots.js';
import { compareEquipment } from './item-comparison.js';

export function buildItemInspection(
  item,
  {
    quantity = 1,
    equippedSlotId = null,
    equipmentManager = null,
    rarityManager = null,
    slotsConfig = null,
  } = {}
) {
  if (!item) return null;

  const tier = rarityManager
    ? rarityManager.getTier(item.rarity)
    : { id: item.rarity || 'common', label: item.rarity || 'Common', color: '#9ca3af', cssClass: 'dd-rarity--common' };

  const compatibleSlots = item.slot
    ? resolveCompatibleSlots(item, slotsConfig || undefined)
    : [];

  const comparisons = [];
  if (equipmentManager && !equippedSlotId && compatibleSlots.length > 0) {
    for (const slotId of compatibleSlots) {
      const slotDef = getSlotDefinition(slotId, slotsConfig || undefined);
      const currentlyEquipped = equipmentManager.getEquippedInSlot(slotId);
      comparisons.push({
        slotId,
        slotLabel: slotDef?.label || slotId,
        ...compareEquipment(item, currentlyEquipped),
      });
    }
  }

  const isConsumable =
    item.inventoryCategory === 'consumables' ||
    item.category === 'consumables' ||
    item.category === 'consumable' ||
    item.category === 'healing';

  const statLines = [];
  const s = item.stats || {};
  if (s.attack) statLines.push(`+${s.attack} Attack`);
  if (s.defense) statLines.push(`+${s.defense} Defense`);
  if (s.maxHp) statLines.push(`+${s.maxHp} Max HP`);
  if (s.critChance) statLines.push(`+${Math.round(s.critChance * 100)}% Crit Chance`);
  if (s.critDamage) statLines.push(`+${Math.round(s.critDamage * 100)}% Crit Damage`);
  if (s.healMultiplier) statLines.push(`+${Math.round(s.healMultiplier * 100)}% Healing`);
  if (s.goldMultiplier) statLines.push(`+${Math.round(s.goldMultiplier * 100)}% Gold`);

  return {
    id: item.id,
    name: item.name,
    description: item.description,
    category: item.inventoryCategory || item.category,
    rarity: tier.id,
    rarityLabel: tier.label,
    rarityColor: tier.color,
    rarityClass: tier.cssClass,
    quantity,
    stackLimit: item.stackLimit || 1,
    slot: item.slot || null,
    compatibleSlots,
    equippedSlotId,
    statLines,
    specialEffectLabel: item.specialEffect?.label || null,
    comparisons,
    actions: {
      canEquip: Boolean(!equippedSlotId && compatibleSlots.length > 0),
      canUnequip: Boolean(equippedSlotId),
      canUse: Boolean(!equippedSlotId && isConsumable && quantity > 0),
    },
  };
}
