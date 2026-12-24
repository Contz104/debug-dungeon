/**
 * DEBUG DUNGEON — Passive & Utility Skill Modifier Aggregator (Phase 11)
 * Pure deduplicated calculation of equipped Passive & Utility skills.
 * Prevents duplicate stat application and removes effects immediately upon respec or unequip.
 */

export function createEmptyPassiveModifiers() {
  return {
    attackBonus: 0,
    defenseBonus: 0,
    maxHpBonus: 0,
    critChanceBonus: 0,
    critDamageBonus: 0,
    healMultiplierBonus: 0,
    goldMultiplierBonus: 0,
    defendBonusExtra: 0,
    maxEnergyBonus: 0,
    energyRegenBonus: 0,
    cooldownReduction: 0,
    shieldPowerBonus: 0,
    offensiveSkillDamageBonus: 0,
    floorAdvanceHealRatio: 0,
    activePassiveIds: [],
  };
}

export class PassiveSkillManager {
  constructor({ database, unlockManager }) {
    this.database = database;
    this.unlockManager = unlockManager;
  }

  /**
   * Computes passive + utility modifiers for the given list of equipped passive skill IDs.
   * Deduplicates skill IDs and respects current unlocked rank (rank 0 = inactive).
   */
  computeModifiers(
    equippedPassiveIds = [],
    { playerHp = 100, maxHp = 100, ownedRelicCount = 0 } = {}
  ) {
    const mods = createEmptyPassiveModifiers();
    const seen = new Set();
    const hpRatio = playerHp / Math.max(1, maxHp);

    for (const skillId of equippedPassiveIds) {
      if (!skillId || seen.has(skillId)) continue;
      const rank = this.unlockManager.getRank(skillId);
      if (rank <= 0) continue;

      const skill = this.database.getSkill(skillId);
      if (!skill || (skill.category !== 'passive' && skill.category !== 'utility')) continue;

      seen.add(skillId);
      mods.activePassiveIds.push(skillId);
      const fx = skill.effect || {};

      if (fx.attackPerRank) mods.attackBonus += fx.attackPerRank * rank;
      if (fx.defensePerRank) mods.defenseBonus += fx.defensePerRank * rank;
      if (fx.maxHpPerRank) mods.maxHpBonus += fx.maxHpPerRank * rank;
      if (fx.critChancePerRank) mods.critChanceBonus += fx.critChancePerRank * rank;
      if (fx.critDamagePerRank) mods.critDamageBonus += fx.critDamagePerRank * rank;
      if (fx.healMultiplierPerRank) mods.healMultiplierBonus += fx.healMultiplierPerRank * rank;
      if (fx.goldMultiplierPerRank) mods.goldMultiplierBonus += fx.goldMultiplierPerRank * rank;
      if (fx.defendBonusPerRank) mods.defendBonusExtra += fx.defendBonusPerRank * rank;
      if (fx.maxEnergyPerRank) mods.maxEnergyBonus += fx.maxEnergyPerRank * rank;
      if (fx.energyRegenPerRank) mods.energyRegenBonus += fx.energyRegenPerRank * rank;
      if (fx.cooldownReductionFlat) {
        mods.cooldownReduction = Math.max(mods.cooldownReduction, fx.cooldownReductionFlat);
      }
      if (fx.shieldPowerPerRank) mods.shieldPowerBonus += fx.shieldPowerPerRank * rank;
      if (fx.offensiveSkillDamagePerRank) {
        mods.offensiveSkillDamageBonus += fx.offensiveSkillDamagePerRank * rank;
      }
      if (fx.floorAdvanceHealRatioPerRank) {
        mods.floorAdvanceHealRatio += fx.floorAdvanceHealRatioPerRank * rank;
      }

      // Relic Attunement synergy (bounded by maxRelicStacks to prevent runaway loops)
      if (fx.attackPerRelicPerRank || fx.defensePerRelicPerRank) {
        const stacks = Math.min(Math.max(0, Number(ownedRelicCount) || 0), fx.maxRelicStacks || 6);
        mods.attackBonus += (fx.attackPerRelicPerRank || 0) * stacks * rank;
        mods.defenseBonus += (fx.defensePerRelicPerRank || 0) * stacks * rank;
      }

      // Low-HP Survival capstone conditional bonuses
      if (hpRatio <= 0.5) {
        if (fx.lowHpDefensePerRank) mods.defenseBonus += fx.lowHpDefensePerRank * rank;
        if (fx.lowHpHealBonusPerRank) mods.healMultiplierBonus += fx.lowHpHealBonusPerRank * rank;
      }
    }

    mods.critChanceBonus = Number(mods.critChanceBonus.toFixed(4));
    mods.critDamageBonus = Number(mods.critDamageBonus.toFixed(3));
    mods.healMultiplierBonus = Number(mods.healMultiplierBonus.toFixed(3));
    mods.goldMultiplierBonus = Number(mods.goldMultiplierBonus.toFixed(3));
    mods.offensiveSkillDamageBonus = Number(mods.offensiveSkillDamageBonus.toFixed(3));
    mods.floorAdvanceHealRatio = Number(Math.min(0.5, mods.floorAdvanceHealRatio).toFixed(3));

    return mods;
  }
}
