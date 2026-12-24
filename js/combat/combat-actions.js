/**
 * DEBUG DUNGEON — Combat Action Resolution (Phase 05)
 * Executes validated Attack, Defend, and Heal actions for player and monster turns.
 */

import {
  isPlayerAlive,
  getEffectivePlayerStats,
  applyPlayerDamage,
  applyPlayerHeal,
  applyPlayerDefend,
} from './player-combat.js';
import {
  isMonsterAlive,
  applyMonsterDamage,
  applyMonsterDefend,
  clearMonsterDefend,
} from './monster-combat.js';
import { calculateAttackDamage, calculateHealAmount } from './damage-calculator.js';
import {
  executeEnemyAbility,
  getEnemyEffectiveAttack,
  getEnemyEffectiveDefense,
} from '../monsters/boss-abilities.js';

const VALID_INTENDED = new Set(['attack', 'defend', 'heal']);

/**
 * Normalizes Phase 04 validated generatedGameActions into a single bounded turn action.
 * If the solved challenge had no explicit game function calls (pure coding challenge),
 * falls back to the player's chosen turn stance (default: 'attack').
 */
export function selectPrimaryAction(generatedGameActions = [], intendedAction = 'attack') {
  if (Array.isArray(generatedGameActions) && generatedGameActions.length > 0) {
    const primary = generatedGameActions[0];
    if (primary.type === 'attack') {
      // Multi-attack loops (e.g. attack() x3) translate into a bounded combo multiplier (max 1.6x)
      const attackCount = generatedGameActions.filter((a) => a.type === 'attack').length;
      const comboMult = Math.min(1.6, 1 + (attackCount - 1) * 0.25);
      const powerBoost = primary.power && primary.power > 10 ? Math.min(1.35, 1 + (primary.power - 10) * 0.02) : 1;
      return {
        type: 'attack',
        multiplier: Number((comboMult * powerBoost).toFixed(2)),
        hits: attackCount,
      };
    }
    if (primary.type === 'defend') {
      return { type: 'defend' };
    }
    if (primary.type === 'heal') {
      return { type: 'heal', requestedAmount: primary.amount ?? 15 };
    }
  }

  const fallback = VALID_INTENDED.has(intendedAction) ? intendedAction : 'attack';
  if (fallback === 'heal') return { type: 'heal', requestedAmount: 20 };
  if (fallback === 'defend') return { type: 'defend' };
  return { type: 'attack', multiplier: 1, hits: 1 };
}

export function resolvePlayerCombatAction({
  player,
  monster,
  action,
  rng = Math.random,
}) {
  if (!isPlayerAlive(player)) {
    throw new Error('Defeated player cannot execute combat actions.');
  }
  if (!isMonsterAlive(monster)) {
    throw new Error('Cannot act against an already defeated monster.');
  }

  if (action.type === 'attack') {
    const effPlayer = getEffectivePlayerStats(player);
    const monsterEffDef = getEnemyEffectiveDefense(monster);
    const calc = calculateAttackDamage({
      attackerAttack: effPlayer.attack,
      defenderDefense: monsterEffDef,
      defenderDefending: monster.defending,
      actionMultiplier: (action.multiplier || 1) * effPlayer.attackDamageMultiplier,
      allowCrit: true,
      critChance: effPlayer.critChance,
      critDamage: effPlayer.critDamage,
      rng,
    });
    const applied = applyMonsterDamage(monster, calc.damage);
    return {
      type: 'attack',
      damage: applied.damageApplied,
      isCritical: calc.isCritical,
      blockedByDefend: calc.blockedByDefend,
      targetDefeated: applied.defeated,
      hits: action.hits || 1,
    };
  }

  if (action.type === 'defend') {
    const effPlayer = getEffectivePlayerStats(player);
    const res = applyPlayerDefend(player, effPlayer.defendBonusExtra);
    return {
      type: 'defend',
      defenseBonus: res.defenseBonus,
      damage: 0,
      isCritical: false,
      targetDefeated: false,
    };
  }

  if (action.type === 'heal') {
    const effPlayer = getEffectivePlayerStats(player);
    const baseCapped = calculateHealAmount({
      requestedAmount: action.requestedAmount,
      maxHp: player.maxHp,
    });
    const scaledHeal = Math.max(1, Math.round(baseCapped * effPlayer.healMultiplier));
    const res = applyPlayerHeal(player, scaledHeal);
    return {
      type: 'heal',
      healed: res.healed,
      currentHp: res.currentHp,
      damage: 0,
      isCritical: false,
      targetDefeated: false,
    };
  }

  throw new RangeError(`Unsupported player combat action: "${action.type}".`);
}

export function resolveMonsterCombatAction({
  monster,
  player,
  aiAction,
  rng = Math.random,
}) {
  if (!isMonsterAlive(monster) || !isPlayerAlive(player)) {
    return { type: 'none', damage: 0, targetDefeated: false };
  }

  // Monster's previous turn defend expires when its new turn starts
  clearMonsterDefend(monster);

  if (aiAction.type === 'ability' && aiAction.ability) {
    monster.defendedLastTurn = aiAction.ability.effectType === 'defensive_shield';
    return executeEnemyAbility({
      ability: aiAction.ability,
      enemy: monster,
      player,
      rng,
    });
  }

  if (aiAction.type === 'defend') {
    const res = applyMonsterDefend(monster);
    return {
      type: 'defend',
      name: aiAction.name || 'Defend',
      defenseBonus: res.defenseBonus,
      damage: 0,
      targetDefeated: false,
    };
  }

  monster.defendedLastTurn = false;
  const effPlayer = getEffectivePlayerStats(player);
  const calc = calculateAttackDamage({
    attackerAttack: getEnemyEffectiveAttack(monster),
    defenderDefense: effPlayer.defense,
    defenderDefending: player.defending,
    actionMultiplier: aiAction.multiplier || 1,
    allowCrit: false,
    rng,
  });
  const applied = applyPlayerDamage(player, calc.damage);
  return {
    type: aiAction.type === 'special' ? 'special' : 'attack',
    name: aiAction.name || 'Attack',
    damage: applied.damageApplied,
    blockedByDefend: calc.blockedByDefend,
    targetDefeated: applied.defeated,
  };
}
