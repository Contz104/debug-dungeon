/**
 * DEBUG DUNGEON — Active Skill Combat Execution Engine (Phase 11)
 * Executes validated Active Skills through Phase 05 combat formulas,
 * respecting turn rules, cooldowns, Skill Energy, Boss/Elite defenses, and synergies.
 */

import {
  isPlayerAlive,
  getEffectivePlayerStats,
  applyPlayerHeal,
  applyPlayerDefend,
} from '../combat/player-combat.js';
import { isMonsterAlive, applyMonsterDamage } from '../combat/monster-combat.js';
import { calculateAttackDamage } from '../combat/damage-calculator.js';
import { getEnemyEffectiveDefense } from '../monsters/boss-abilities.js';

export class ActiveSkillManager {
  constructor({ database, unlockManager, resourceManager, cooldownManager, synergyManager }) {
    this.database = database;
    this.unlockManager = unlockManager;
    this.resourceManager = resourceManager;
    this.cooldownManager = cooldownManager;
    this.synergyManager = synergyManager;
  }

  canUseSkill(skillId, { player, monster, combatEnded = false, equippedActiveIds = null } = {}) {
    if (combatEnded) return { ok: false, reason: 'Combat has already ended.' };
    if (!isPlayerAlive(player)) return { ok: false, reason: 'Defeated player cannot use skills.' };
    if (!isMonsterAlive(monster)) return { ok: false, reason: 'Target monster is already defeated.' };

    const skill = this.database.getSkill(skillId);
    if (!skill || skill.category !== 'active') {
      return { ok: false, reason: `Unknown active skill "${skillId}".` };
    }
    if (!this.unlockManager.isUnlocked(skillId)) {
      return { ok: false, reason: `Skill "${skill.name}" is not unlocked.` };
    }
    if (Array.isArray(equippedActiveIds) && !equippedActiveIds.includes(skillId)) {
      return { ok: false, reason: `Skill "${skill.name}" is not equipped in your active build.` };
    }
    if (!this.cooldownManager.isReady(skillId)) {
      return {
        ok: false,
        reason: `"${skill.name}" is on cooldown (${this.cooldownManager.getRemaining(skillId)} turn(s) left).`,
      };
    }
    if (!this.resourceManager.hasEnergy(skill.energyCost || 0)) {
      return {
        ok: false,
        reason: `"${skill.name}" requires ${skill.energyCost} Energy (have ${this.resourceManager.currentEnergy}).`,
      };
    }
    return { ok: true, reason: null, skill };
  }

  /**
   * Executes an Active Skill after Phase 04 coding challenge validation has passed.
   */
  executeSkill({
    skillId,
    player,
    monster,
    combatEnded = false,
    equippedActiveIds = null,
    passiveMods = null,
    equipmentMods = null,
    relicMods = null,
    equippedSlots = null,
    ownedRelics = [],
    rng = Math.random,
  }) {
    const check = this.canUseSkill(skillId, { player, monster, combatEnded, equippedActiveIds });
    if (!check.ok) {
      return { executed: false, reason: check.reason };
    }

    const skill = check.skill;
    const energyRes = this.resourceManager.consume(skill.energyCost || 0);
    if (!energyRes.success) {
      return { executed: false, reason: energyRes.reason };
    }

    const cooldownApplied = this.cooldownManager.startCooldown(
      skill.id,
      skill.cooldown || 0,
      passiveMods?.cooldownReduction || 0
    );

    const synergy = this.synergyManager.evaluateSkillSynergy({
      skill,
      passiveMods,
      equipmentMods,
      relicMods,
      equippedSlots,
      ownedRelics,
    });

    const effPlayer = getEffectivePlayerStats(player);
    const enemyDef = getEnemyEffectiveDefense(monster);
    const fx = skill.effect || {};

    let totalDamage = 0;
    let isCritical = false;
    let shieldGranted = 0;
    let healed = 0;
    let energyRestored = 0;
    let defenseBonus = 0;
    let hits = 1;
    let buffApplied = null;

    const doStrike = ({ mult, bonusCrit = 0, armorPierce = 0, flatAttackBonus = 0, hitCount = 1 }) => {
      hits = hitCount;
      const effectiveDef = Math.max(0, Math.round(enemyDef * (1 - Math.max(0, Math.min(1, armorPierce)))));
      for (let i = 0; i < hitCount; i += 1) {
        if (!isMonsterAlive(monster)) break;
        const calc = calculateAttackDamage({
          attackerAttack: effPlayer.attack + flatAttackBonus,
          defenderDefense: effectiveDef,
          defenderDefending: monster.defending,
          actionMultiplier: (mult + synergy.damageMultiplierBonus) * effPlayer.attackDamageMultiplier,
          allowCrit: true,
          critChance: Math.min(1, effPlayer.critChance + bonusCrit + synergy.critChanceBonus),
          critDamage: effPlayer.critDamage,
          rng,
        });
        const applied = applyMonsterDamage(monster, calc.damage);
        totalDamage += applied.damageApplied;
        if (calc.isCritical) isCritical = true;
      }
    };

    switch (fx.type) {
      case 'heavy_attack':
        doStrike({ mult: fx.multiplier || 1.5, hitCount: 1 });
        break;

      case 'multi_hit':
        doStrike({ mult: fx.multiplier || 0.9, hitCount: fx.hits || 2 });
        break;

      case 'crit_strike':
        doStrike({ mult: fx.multiplier || 1.65, bonusCrit: fx.bonusCritChance || 0.35, hitCount: 1 });
        break;

      case 'pierce_attack':
        doStrike({ mult: fx.multiplier || 1.35, armorPierce: fx.armorPierce || 0.4, hitCount: 1 });
        break;

      case 'relic_burst':
        doStrike({ mult: fx.multiplier || 1.25, hitCount: 1 });
        break;

      case 'defend_shield': {
        const defRes = applyPlayerDefend(player, effPlayer.defendBonusExtra);
        defenseBonus = defRes.defenseBonus;
        shieldGranted = Math.max(1, Math.round((fx.shieldAmount || 14) + synergy.shieldBonus));
        player.shield = (player.shield || 0) + shieldGranted;
        break;
      }

      case 'shield':
        shieldGranted = Math.max(1, Math.round((fx.shieldAmount || 24) + synergy.shieldBonus));
        player.shield = (player.shield || 0) + shieldGranted;
        break;

      case 'shield_counter': {
        shieldGranted = Math.max(1, Math.round((fx.shieldAmount || 18) + synergy.shieldBonus));
        player.shield = (player.shield || 0) + shieldGranted;
        const defScaleAtk = Math.round(effPlayer.defense * (fx.defenseScale || 0.8));
        doStrike({ mult: fx.multiplier || 1.1, flatAttackBonus: defScaleAtk, hitCount: 1 });
        break;
      }

      case 'temp_buff_energy': {
        if (!Array.isArray(player.skillBuffs)) player.skillBuffs = [];
        buffApplied = {
          skillId: skill.id,
          name: skill.name,
          attackBonus: fx.attackBonus || 6,
          critChanceBonus: fx.critChanceBonus || 0.12,
          remainingTurns: fx.durationTurns || 3,
        };
        // Replace existing buff from the same skill to prevent duplicate stacking
        player.skillBuffs = player.skillBuffs.filter((b) => b.skillId !== skill.id);
        player.skillBuffs.push(buffApplied);
        if (fx.energyRestore) {
          energyRestored = this.resourceManager.restore(fx.energyRestore).restored;
        }
        break;
      }

      case 'skill_heal': {
        const scaled = Math.max(1, Math.round((fx.healAmount || 28) * effPlayer.healMultiplier));
        healed = applyPlayerHeal(player, scaled).healed;
        break;
      }

      case 'energy_heal': {
        energyRestored = this.resourceManager.restore(fx.energyRestore || 35).restored;
        if (fx.healAmount) {
          const scaled = Math.max(1, Math.round(fx.healAmount * effPlayer.healMultiplier));
          healed = applyPlayerHeal(player, scaled).healed;
        }
        break;
      }

      case 'conditional_nova': {
        const isLowHp = player.hp / Math.max(1, player.maxHp) <= 0.5;
        const mult = (fx.multiplier || 1.4) + (isLowHp ? fx.lowHpBonusMultiplier || 0.5 : 0);
        doStrike({ mult, hitCount: 1 });
        if (fx.healAmount) {
          const scaled = Math.max(1, Math.round(fx.healAmount * effPlayer.healMultiplier));
          healed = applyPlayerHeal(player, scaled).healed;
        }
        if (isLowHp && fx.lowHpShield) {
          shieldGranted = fx.lowHpShield + synergy.shieldBonus;
          player.shield = (player.shield || 0) + shieldGranted;
        }
        break;
      }

      default:
        return { executed: false, reason: `Unsupported skill effect "${fx.type}".` };
    }

    const parts = [];
    if (totalDamage > 0) parts.push(`${totalDamage} dmg${hits > 1 ? ` (${hits} hits)` : ''}${isCritical ? ' CRIT!' : ''}`);
    if (shieldGranted > 0) parts.push(`+${shieldGranted} Shield`);
    if (defenseBonus > 0) parts.push(`+${defenseBonus} DEF guard`);
    if (healed > 0) parts.push(`+${healed} HP`);
    if (energyRestored > 0) parts.push(`+${energyRestored} Energy`);
    if (buffApplied) parts.push(`+${buffApplied.attackBonus} ATK / +${Math.round(buffApplied.critChanceBonus * 100)}% CRIT (${buffApplied.remainingTurns}t)`);

    const summary = `${player.name} cast ${skill.name}: ${parts.join(', ') || 'activated'}!`;

    return {
      executed: true,
      type: 'skill',
      skillId: skill.id,
      skillName: skill.name,
      damage: totalDamage,
      isCritical,
      hits,
      shieldGranted,
      defenseBonus,
      healed,
      energyRestored,
      buffApplied,
      cooldownApplied,
      energyRemaining: this.resourceManager.currentEnergy,
      synergyTriggers: synergy.triggers,
      targetDefeated: !isMonsterAlive(monster),
      summary,
    };
  }
}
