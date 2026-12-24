/**
 * DEBUG DUNGEON — Equipment Effect Aggregator (Phase 10)
 * Pure calculation of flat and conditional bonuses from equipped Weapons, Armour, and Accessories.
 * Never mutates base player statistics.
 */

import { evaluateRelicCondition } from '../rewards/relic-effects.js';

export function createEmptyEquipmentModifiers() {
  return {
    attackBonus: 0,
    defenseBonus: 0,
    maxHpBonus: 0,
    critChanceBonus: 0,
    critDamageBonus: 0,
    healMultiplierBonus: 0,
    goldMultiplierBonus: 0,
    attackDamageMultiplierBonus: 0,
    defendBonusExtra: 0,
    activeSpecialEffects: [],
  };
}

/**
 * Aggregates all bonuses across currently equipped slots, evaluating conditional effects cleanly.
 */
export function computeEquipmentModifiers(equippedSlots = {}, { playerHp = 100, maxHp = 100 } = {}) {
  const mods = createEmptyEquipmentModifiers();

  for (const [slotId, item] of Object.entries(equippedSlots || {})) {
    if (!item || typeof item !== 'object') continue;
    const stats = item.stats || {};

    mods.attackBonus += Number(stats.attack) || 0;
    mods.defenseBonus += Number(stats.defense) || 0;
    mods.maxHpBonus += Number(stats.maxHp) || 0;
    mods.critChanceBonus += Number(stats.critChance) || 0;
    mods.critDamageBonus += Number(stats.critDamage) || 0;
    mods.healMultiplierBonus += Number(stats.healMultiplier) || 0;
    mods.goldMultiplierBonus += Number(stats.goldMultiplier) || 0;

    const fx = item.specialEffect;
    if (fx && typeof fx === 'object') {
      const active = evaluateRelicCondition(fx.condition, { playerHp, maxHp });
      if (active) {
        mods.activeSpecialEffects.push({ slotId, itemId: item.id, label: fx.label || fx.type });
        const val = Number(fx.value) || 0;
        switch (fx.type) {
          case 'attack_flat':
            mods.attackBonus += val;
            break;
          case 'defense_flat':
            mods.defenseBonus += val;
            break;
          case 'max_hp_flat':
            mods.maxHpBonus += val;
            break;
          case 'crit_chance_flat':
            mods.critChanceBonus += val;
            break;
          case 'heal_percent':
            // Avoid double counting if already listed identically in stats.healMultiplier
            if (!stats.healMultiplier) mods.healMultiplierBonus += val;
            break;
          case 'gold_percent':
            if (!stats.goldMultiplier) mods.goldMultiplierBonus += val;
            break;
          case 'attack_action_percent':
            mods.attackDamageMultiplierBonus += val;
            break;
          case 'defend_bonus_flat':
            mods.defendBonusExtra += val;
            break;
          default:
            break;
        }
      }
    }
  }

  mods.critChanceBonus = Number(mods.critChanceBonus.toFixed(4));
  mods.critDamageBonus = Number(mods.critDamageBonus.toFixed(3));
  mods.healMultiplierBonus = Number(mods.healMultiplierBonus.toFixed(3));
  mods.goldMultiplierBonus = Number(mods.goldMultiplierBonus.toFixed(3));
  mods.attackDamageMultiplierBonus = Number(mods.attackDamageMultiplierBonus.toFixed(3));

  return mods;
}
