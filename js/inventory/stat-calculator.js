/**
 * DEBUG DUNGEON — Centralized Player Stat Calculator (Phase 10)
 * Computes final effective player combat statistics from:
 * Base Stats + Equipment + Relics + Reward Upgrades/Buffs + Consumable Buffs + Debuffs.
 * Never mutates base player statistics and guarantees zero duplicate bonus stacking.
 */

import { BASE_CHARACTER_STATS } from '../core/config.js';
import { createEmptyModifiers } from '../rewards/relic-effects.js';
import { createEmptyEquipmentModifiers } from './equipment-effects.js';
import { createEmptyPassiveModifiers } from '../skills/passive-skill-manager.js';

/**
 * Pure centralized calculator returning { base, equipment, relics, passives, consumableBuffs, modifiers, final }.
 * The `modifiers` object matches Phase 05 CombatManager's `modifierProvider` contract 100%.
 */
export function calculatePlayerStats({
  baseStats = BASE_CHARACTER_STATS,
  equipmentModifiers = null,
  relicModifiers = null,
  passiveSkillModifiers = null,
  consumableBuffs = [],
  debuffs = [],
  defending = false,
  defendBonus = 0,
} = {}) {
  const base = {
    maxHp: Math.max(1, Number(baseStats?.maxHp ?? BASE_CHARACTER_STATS.maxHp)),
    attack: Math.max(1, Number(baseStats?.attack ?? BASE_CHARACTER_STATS.attack)),
    defense: Math.max(0, Number(baseStats?.defense ?? BASE_CHARACTER_STATS.defense)),
    critChance: Math.max(0, Math.min(1, Number(baseStats?.critChance ?? BASE_CHARACTER_STATS.critChance))),
    critDamage: Math.max(1, Number(baseStats?.critDamage ?? 1.5)),
  };

  const eq = { ...createEmptyEquipmentModifiers(), ...(equipmentModifiers || {}) };
  const rel = { ...createEmptyModifiers(), ...(relicModifiers || {}) };
  const pas = { ...createEmptyPassiveModifiers(), ...(passiveSkillModifiers || {}) };

  const consBonus = {
    attack: 0,
    defense: 0,
    maxHp: 0,
    critChance: 0,
    critDamage: 0,
  };

  // Deduplicate active consumable buffs by buffKey so duplicate stacking is impossible
  const seenBuffKeys = new Set();
  for (const buff of Array.isArray(consumableBuffs) ? consumableBuffs : []) {
    if (!buff || (buff.remainingBattles ?? 0) <= 0) continue;
    const key = buff.buffKey || buff.id;
    if (key && seenBuffKeys.has(key)) continue;
    if (key) seenBuffKeys.add(key);

    const val = Number(buff.value) || 0;
    if (buff.stat === 'attack') consBonus.attack += val;
    else if (buff.stat === 'defense') consBonus.defense += val;
    else if (buff.stat === 'maxHp') consBonus.maxHp += val;
    else if (buff.stat === 'critChance') consBonus.critChance += val;
    else if (buff.stat === 'critDamage') consBonus.critDamage += val;
  }

  const modifiers = {
    attackBonus: eq.attackBonus + rel.attackBonus + pas.attackBonus + consBonus.attack,
    defenseBonus: eq.defenseBonus + rel.defenseBonus + pas.defenseBonus + consBonus.defense,
    maxHpBonus: eq.maxHpBonus + rel.maxHpBonus + pas.maxHpBonus + consBonus.maxHp,
    critChanceBonus: Number((eq.critChanceBonus + rel.critChanceBonus + pas.critChanceBonus + consBonus.critChance).toFixed(4)),
    critDamageBonus: Number((eq.critDamageBonus + rel.critDamageBonus + pas.critDamageBonus + consBonus.critDamage).toFixed(3)),
    healMultiplier: Number((rel.healMultiplier + eq.healMultiplierBonus + pas.healMultiplierBonus).toFixed(3)),
    goldMultiplier: Number((rel.goldMultiplier + eq.goldMultiplierBonus + pas.goldMultiplierBonus).toFixed(3)),
    attackDamageMultiplier: Number((rel.attackDamageMultiplier + eq.attackDamageMultiplierBonus).toFixed(3)),
    defendBonusExtra: eq.defendBonusExtra + rel.defendBonusExtra + pas.defendBonusExtra,
  };

  const activeDebuffs = Array.isArray(debuffs) ? debuffs : [];
  const atkPenalty = activeDebuffs
    .filter((d) => d.stat === 'attack')
    .reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  const defPenalty = activeDebuffs
    .filter((d) => d.stat === 'defense')
    .reduce((sum, d) => sum + (Number(d.value) || 0), 0);

  const final = {
    maxHp: Math.max(1, base.maxHp + modifiers.maxHpBonus),
    attack: Math.max(1, base.attack + modifiers.attackBonus - atkPenalty),
    defense: Math.max(0, base.defense + modifiers.defenseBonus + (defending ? defendBonus : 0) - defPenalty),
    critChance: Math.max(0, Math.min(1, Number((base.critChance + modifiers.critChanceBonus).toFixed(4)))),
    critDamage: Math.max(1, Number((base.critDamage + modifiers.critDamageBonus).toFixed(3))),
    healMultiplier: Math.max(0.5, modifiers.healMultiplier),
    goldMultiplier: Math.max(1, modifiers.goldMultiplier),
    attackDamageMultiplier: Math.max(0.5, modifiers.attackDamageMultiplier),
    defendBonusExtra: Math.max(0, modifiers.defendBonusExtra),
  };

  return {
    base,
    equipment: eq,
    relics: rel,
    passives: pas,
    consumableBuffs: consBonus,
    modifiers,
    final,
  };
}
