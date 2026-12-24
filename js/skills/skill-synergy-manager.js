/**
 * DEBUG DUNGEON — Modular Skill Synergy Manager (Phase 11)
 * Single-pass, loop-free priority evaluator connecting Active Skills with
 * Equipment, Accessories, Relics, Temporary Buffs, and Passive Skills.
 *
 * Priority Order (no recursion):
 * 1. Base skill definition
 * 2. Passive skill amplifiers (Execution Mastery, Fortified Stance, Restorative Flow)
 * 3. Equipment & Accessory synergies (Weapon crit gear, Armour defense, Accessories)
 * 4. Relic synergies (Relic Resonance count, Defense/Heal relics)
 */

export class SkillSynergyManager {
  evaluateSkillSynergy({
    skill,
    passiveMods = null,
    equipmentMods = null,
    relicMods = null,
    equippedSlots = null,
    ownedRelics = [],
  } = {}) {
    const result = {
      damageMultiplierBonus: 0,
      critChanceBonus: 0,
      shieldBonus: 0,
      healMultiplierBonus: 0,
      triggers: [],
    };

    if (!skill || !skill.effect) return result;
    const fx = skill.effect;
    const tag = fx.synergyTag || null;

    // Priority 2: Passive Skill Synergies
    if (skill.role === 'offensive' && passiveMods?.offensiveSkillDamageBonus > 0) {
      result.damageMultiplierBonus += passiveMods.offensiveSkillDamageBonus;
      result.triggers.push(`Execution Mastery (+${Math.round(passiveMods.offensiveSkillDamageBonus * 100)}% skill dmg)`);
    }

    if (tag === 'defense' && passiveMods?.shieldPowerBonus > 0) {
      result.shieldBonus += passiveMods.shieldPowerBonus;
      result.triggers.push(`Defensive Passives (+${passiveMods.shieldPowerBonus} Shield)`);
    }

    // Priority 3: Equipment & Accessory Synergies
    if (tag === 'crit' && equipmentMods?.critChanceBonus > 0) {
      // Crit-focused active skills gain bonus multiplier from equipped critical chance gear (capped at +0.5x)
      const bonus = Number(Math.min(0.5, equipmentMods.critChanceBonus * 1.5).toFixed(3));
      result.damageMultiplierBonus += bonus;
      result.triggers.push(`Critical Gear Synergy (+${Math.round(bonus * 100)}% dmg)`);
    }

    if (tag === 'defense') {
      const equipDef = Number(equipmentMods?.defenseBonus || 0);
      const relicDef = Number(relicMods?.defenseBonus || 0);
      const combinedDefBonus = Math.floor((equipDef + relicDef) * 0.5);
      if (combinedDefBonus > 0) {
        result.shieldBonus += combinedDefBonus;
        result.triggers.push(`Defense Gear/Relic Synergy (+${combinedDefBonus} Shield)`);
      }
    }

    if (tag === 'heal') {
      const equipHeal = Number(equipmentMods?.healMultiplierBonus || 0);
      const relicHeal = Math.max(0, Number((relicMods?.healMultiplier ?? 1) - 1));
      if (equipHeal > 0 || relicHeal > 0) {
        // Applied on top of base skill heal via effectivePlayerStats.healMultiplier; log cleanly without double-adding!
        result.triggers.push(`Healing Synergy (+${Math.round((equipHeal + relicHeal) * 100)}% heal)`);
      }
    }

    // Priority 4: Relic & Accessory Count Synergy (e.g. Relic Resonance)
    if (tag === 'relic') {
      const relicCount = Array.isArray(ownedRelics) ? ownedRelics.length : 0;
      const accCount =
        (equippedSlots?.accessory1 ? 1 : 0) + (equippedSlots?.accessory2 ? 1 : 0);
      const totalItems = relicCount + accCount;
      if (totalItems > 0) {
        const per = Number(fx.perRelicBonus) || 0.15;
        const cap = Number(fx.maxBonus) || 1.0;
        const bonus = Number(Math.min(cap, totalItems * per).toFixed(3));
        result.damageMultiplierBonus += bonus;
        result.triggers.push(`Relic & Accessory Resonance (${totalItems} items: +${Math.round(bonus * 100)}% dmg)`);
      }
    }

    result.damageMultiplierBonus = Number(result.damageMultiplierBonus.toFixed(3));
    return result;
  }
}
