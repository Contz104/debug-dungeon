/**
 * DEBUG DUNGEON — Modular Relic & Buff Effect Engine (Phase 06)
 * Aggregates passive relics, conditional HP relics, temporary buffs, and permanent run upgrades
 * without ever mutating base character statistics or hardcoding relic effects inside combat UI.
 */

export function evaluateRelicCondition(condition, { playerHp = 100, maxHp = 100 } = {}) {
  if (!condition) return true;
  const ratio = playerHp / Math.max(1, maxHp);

  switch (condition) {
    case 'hp_lte_50':
      return ratio <= 0.5;
    case 'hp_lte_40':
      return ratio <= 0.4;
    case 'hp_full':
      return playerHp >= maxHp;
    default:
      return false;
  }
}

export function createEmptyModifiers() {
  return {
    attackBonus: 0,
    maxHpBonus: 0,
    defenseBonus: 0,
    critChanceBonus: 0,
    critDamageBonus: 0,
    healMultiplier: 1,
    goldMultiplier: 1,
    attackDamageMultiplier: 1,
    defendBonusExtra: 0,
    activeRelicIds: [],
  };
}

/**
 * Pure aggregator: computes total run & conditional combat modifiers from relics,
 * active temporary buffs, and permanent run upgrades.
 */
export function computeCombatModifiers({
  relics = [],
  tempBuffs = [],
  permanentUpgrades = [],
  playerHp = 100,
  maxHp = 100,
} = {}) {
  const mods = createEmptyModifiers();
  const seenRelicIds = new Set();

  // 1. Relics (strictly deduplicated by relic.id to prevent duplicate effect application)
  for (const relic of relics) {
    if (!relic || !relic.id || seenRelicIds.has(relic.id)) continue;
    seenRelicIds.add(relic.id);

    if (!evaluateRelicCondition(relic.triggerCondition, { playerHp, maxHp })) {
      continue;
    }

    mods.activeRelicIds.push(relic.id);
    const val = relic.effectValue;

    switch (relic.effectType) {
      case 'attack_flat':
        mods.attackBonus += Number(val) || 0;
        break;
      case 'max_hp_flat':
        mods.maxHpBonus += Number(val) || 0;
        break;
      case 'defense_flat':
        mods.defenseBonus += Number(val) || 0;
        break;
      case 'crit_chance_flat':
        mods.critChanceBonus += Number(val) || 0;
        break;
      case 'heal_percent':
        mods.healMultiplier += Number(val) || 0;
        break;
      case 'gold_percent':
        mods.goldMultiplier += Number(val) || 0;
        break;
      case 'attack_action_percent':
        mods.attackDamageMultiplier += Number(val) || 0;
        break;
      case 'defend_bonus_flat':
        mods.defendBonusExtra += Number(val) || 0;
        break;
      case 'crit_combo':
        mods.critChanceBonus += Number(val?.critChance) || 0;
        mods.critDamageBonus += Number(val?.critDamage) || 0;
        break;
      case 'clutch_combo':
        mods.attackBonus += Number(val?.attack) || 0;
        mods.critChanceBonus += Number(val?.critChance) || 0;
        break;
      case 'boss_overlord':
        mods.attackBonus += Number(val?.attack) || 0;
        mods.critChanceBonus += Number(val?.critChance) || 0;
        break;
      case 'boss_devourer':
        mods.attackDamageMultiplier += Number(val?.attackDamageMultiplier) || 0;
        mods.maxHpBonus += Number(val?.maxHp) || 0;
        break;
      case 'boss_scepter':
        mods.attackBonus += Number(val?.attack) || 0;
        mods.defenseBonus += Number(val?.defense) || 0;
        mods.healMultiplier += Number(val?.healMultiplier) || 0;
        break;
      default:
        break;
    }
  }

  // 2. Permanent Run Upgrades
  for (const upg of permanentUpgrades) {
    if (!upg) continue;
    applyStatDelta(mods, upg.stat, upg.value);
  }

  // 3. Active Temporary Buffs (only those with remainingBattles > 0)
  for (const buff of tempBuffs) {
    if (!buff || (buff.remainingBattles ?? 0) <= 0) continue;
    applyStatDelta(mods, buff.stat, buff.value);
  }

  mods.healMultiplier = Number(mods.healMultiplier.toFixed(3));
  mods.goldMultiplier = Number(mods.goldMultiplier.toFixed(3));
  mods.attackDamageMultiplier = Number(mods.attackDamageMultiplier.toFixed(3));
  mods.critChanceBonus = Number(mods.critChanceBonus.toFixed(4));
  mods.critDamageBonus = Number(mods.critDamageBonus.toFixed(3));

  return mods;
}

function applyStatDelta(mods, stat, value) {
  const num = Number(value) || 0;
  switch (stat) {
    case 'attack':
      mods.attackBonus += num;
      break;
    case 'defense':
      mods.defenseBonus += num;
      break;
    case 'maxHp':
      mods.maxHpBonus += num;
      break;
    case 'critChance':
      mods.critChanceBonus += num;
      break;
    default:
      break;
  }
}
