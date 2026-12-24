/**
 * DEBUG DUNGEON — Modular Boss & Elite Ability Framework (Phase 07)
 * Supports Heavy Attack, Multi-Hit Attack, Defensive Shield, Temporary Buff,
 * Weakening Effect, and Special Attack with cooldowns & activation conditions.
 */

import { calculateAttackDamage } from '../combat/damage-calculator.js';
import { applyPlayerDamage, getEffectivePlayerStats } from '../combat/player-combat.js';
import { applyMonsterDefend } from '../combat/monster-combat.js';

export const ABILITY_EFFECT_TYPES = Object.freeze([
  'heavy_attack',
  'multi_hit',
  'defensive_shield',
  'temporary_buff',
  'weakening_effect',
  'special_attack',
]);

export class AbilityRegistry {
  constructor(abilities = []) {
    this._map = new Map();
    this.setAbilities(abilities);
  }

  setAbilities(abilities = []) {
    this._map = new Map();
    for (const ab of abilities) {
      if (ab && typeof ab.id === 'string') {
        this._map.set(ab.id, { ...ab });
      }
    }
  }

  get(id) {
    return this._map.get(id) || null;
  }

  getAll() {
    return Array.from(this._map.values()).map((a) => ({ ...a }));
  }
}

export function initEnemyAbilityState(enemy) {
  if (!enemy.cooldowns) enemy.cooldowns = Object.create(null);
  if (!Array.isArray(enemy.tempBuffs)) enemy.tempBuffs = [];
}

export function isAbilityReady(enemy, abilityId) {
  initEnemyAbilityState(enemy);
  return (enemy.cooldowns[abilityId] || 0) <= 0;
}

export function startAbilityCooldown(enemy, ability) {
  initEnemyAbilityState(enemy);
  const cd = Math.max(0, Number(ability.cooldown) || 0);
  if (cd > 0) {
    enemy.cooldowns[ability.id] = cd;
  }
}

export function tickEnemyCooldownsAndBuffs(enemy) {
  initEnemyAbilityState(enemy);
  for (const id of Object.keys(enemy.cooldowns)) {
    enemy.cooldowns[id] = Math.max(0, enemy.cooldowns[id] - 1);
  }
  enemy.tempBuffs = enemy.tempBuffs
    .map((b) => ({ ...b, remainingTurns: b.remainingTurns - 1 }))
    .filter((b) => b.remainingTurns > 0);
}

export function getEnemyEffectiveAttack(enemy) {
  initEnemyAbilityState(enemy);
  const phaseBonus = Number(enemy.phaseAttackBonus) || 0;
  const buffBonus = enemy.tempBuffs
    .filter((b) => b.stat === 'attack')
    .reduce((sum, b) => sum + (Number(b.value) || 0), 0);
  return Math.max(1, enemy.attack + phaseBonus + buffBonus);
}

export function getEnemyEffectiveDefense(enemy) {
  initEnemyAbilityState(enemy);
  const phaseBonus = Number(enemy.phaseDefenseBonus) || 0;
  const buffBonus = enemy.tempBuffs
    .filter((b) => b.stat === 'defense')
    .reduce((sum, b) => sum + (Number(b.value) || 0), 0);
  return Math.max(0, enemy.defense + phaseBonus + buffBonus + (enemy.defending ? enemy.defenseBonus : 0));
}

export function evaluateAbilityCondition(condition, { enemy, player } = {}) {
  if (!condition || condition === 'always') return true;
  const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
  const phase = Number(enemy.currentPhase) || 1;

  switch (condition) {
    case 'hp_lte_75':
      return hpRatio <= 0.75;
    case 'hp_lte_50':
      return hpRatio <= 0.5;
    case 'phase_gte_2':
      return phase >= 2;
    case 'phase_gte_3':
      return phase >= 3;
    case 'player_defending':
      return Boolean(player?.defending);
    default:
      return false;
  }
}

/**
 * Executes a modular enemy ability against the player or self, applying cooldown cleanly.
 */
export function executeEnemyAbility({ ability, enemy, player, rng = Math.random }) {
  initEnemyAbilityState(enemy);
  startAbilityCooldown(enemy, ability);

  const effEnemyAtk = getEnemyEffectiveAttack(enemy);
  const effPlayer = getEffectivePlayerStats(player);

  switch (ability.effectType) {
    case 'heavy_attack':
    case 'special_attack': {
      const calc = calculateAttackDamage({
        attackerAttack: effEnemyAtk,
        defenderDefense: effPlayer.defense,
        defenderDefending: player.defending,
        actionMultiplier: Number(ability.value) || 1.5,
        allowCrit: false,
        rng,
      });
      const applied = applyPlayerDamage(player, calc.damage);
      return {
        type: 'ability',
        effectType: ability.effectType,
        abilityId: ability.id,
        name: ability.name,
        damage: applied.damageApplied,
        hits: 1,
        blockedByDefend: calc.blockedByDefend,
        targetDefeated: applied.defeated,
      };
    }

    case 'multi_hit': {
      const hits = Math.max(2, Math.min(5, Number(ability.hits) || 2));
      const perHitMult = Number(ability.value) || 0.6;
      let totalDamage = 0;
      let defeated = false;
      let blocked = false;
      const hitDamages = [];

      for (let i = 0; i < hits && player.hp > 0; i += 1) {
        const calc = calculateAttackDamage({
          attackerAttack: effEnemyAtk,
          defenderDefense: effPlayer.defense,
          defenderDefending: player.defending,
          actionMultiplier: perHitMult,
          allowCrit: false,
          rng,
        });
        const applied = applyPlayerDamage(player, calc.damage);
        totalDamage += applied.damageApplied;
        hitDamages.push(applied.damageApplied);
        blocked = blocked || calc.blockedByDefend;
        if (applied.defeated) {
          defeated = true;
          break;
        }
      }

      return {
        type: 'ability',
        effectType: 'multi_hit',
        abilityId: ability.id,
        name: ability.name,
        damage: totalDamage,
        hits: hitDamages.length,
        hitDamages,
        blockedByDefend: blocked,
        targetDefeated: defeated,
      };
    }

    case 'defensive_shield': {
      const shieldRes = applyMonsterDefend(enemy);
      const extraShield = Math.max(0, Number(ability.value) || 0);
      enemy.defenseBonus = Math.max(shieldRes.defenseBonus, extraShield);
      return {
        type: 'defend',
        effectType: 'defensive_shield',
        abilityId: ability.id,
        name: ability.name,
        defenseBonus: enemy.defenseBonus,
        damage: 0,
        targetDefeated: false,
      };
    }

    case 'temporary_buff': {
      const buff = {
        abilityId: ability.id,
        name: ability.name,
        stat: ability.stat || 'attack',
        value: Number(ability.value) || 3,
        remainingTurns: Math.max(1, Number(ability.durationTurns) || 2),
      };
      enemy.tempBuffs.push(buff);
      return {
        type: 'buff',
        effectType: 'temporary_buff',
        abilityId: ability.id,
        name: ability.name,
        buff,
        damage: 0,
        targetDefeated: false,
      };
    }

    case 'weakening_effect': {
      if (!Array.isArray(player.debuffs)) player.debuffs = [];
      const debuff = {
        abilityId: ability.id,
        name: ability.name,
        stat: ability.stat || 'attack',
        value: Math.max(1, Number(ability.value) || 2),
        remainingTurns: Math.max(1, Number(ability.durationTurns) || 1),
      };
      // Replace same-ability debuff rather than stacking indefinitely
      player.debuffs = [...player.debuffs.filter((d) => d.abilityId !== ability.id), debuff];

      let damage = 0;
      let defeated = false;
      let blocked = false;
      if (ability.bonusDamageMultiplier) {
        const calc = calculateAttackDamage({
          attackerAttack: effEnemyAtk,
          defenderDefense: effPlayer.defense,
          defenderDefending: player.defending,
          actionMultiplier: Number(ability.bonusDamageMultiplier),
          allowCrit: false,
          rng,
        });
        const applied = applyPlayerDamage(player, calc.damage);
        damage = applied.damageApplied;
        defeated = applied.defeated;
        blocked = calc.blockedByDefend;
      }

      return {
        type: 'weaken',
        effectType: 'weakening_effect',
        abilityId: ability.id,
        name: ability.name,
        debuff,
        damage,
        blockedByDefend: blocked,
        targetDefeated: defeated,
      };
    }

    default:
      throw new RangeError(`Unsupported ability effectType: "${ability.effectType}".`);
  }
}
