/**
 * DEBUG DUNGEON — Player Combat Statistics & Health Management (Phase 05)
 * Ready for future equipment, relic, and skill modifiers.
 */

import { BASE_CHARACTER_STATS } from '../core/config.js';

export const PLAYER_STATUS = Object.freeze({
  READY: 'ready',
  DEFENDING: 'defending',
  DEFEATED: 'defeated',
});

export function createPlayerCombatant(overrides = {}) {
  const maxHp = Math.max(1, Number(overrides.maxHp ?? BASE_CHARACTER_STATS.maxHp));
  const rawHp = Number(overrides.hp ?? maxHp);
  const hp = Math.max(0, Math.min(maxHp, rawHp));

  return {
    name: String(overrides.name || 'Adventurer'),
    portraitId: overrides.portraitId || 'arcane-knight',
    hp,
    maxHp,
    attack: Math.max(1, Number(overrides.attack ?? BASE_CHARACTER_STATS.attack)),
    defense: Math.max(0, Number(overrides.defense ?? BASE_CHARACTER_STATS.defense)),
    critChance: Math.max(0, Math.min(1, Number(overrides.critChance ?? BASE_CHARACTER_STATS.critChance))),
    critDamage: Math.max(1, Number(overrides.critDamage ?? 1.5)),
    status: hp <= 0 ? PLAYER_STATUS.DEFEATED : PLAYER_STATUS.READY,
    defending: false,
    defenseBonus: 0,
    shield: Math.max(0, Number(overrides.shield ?? 0)),
    debuffs: [],
    skillBuffs: [],
    availableActions: ['attack', 'defend', 'heal'],
    modifiers: {
      attackBonus: Number(overrides.modifiers?.attackBonus ?? 0),
      defenseBonus: Number(overrides.modifiers?.defenseBonus ?? 0),
      critChanceBonus: Number(overrides.modifiers?.critChanceBonus ?? 0),
      critDamageBonus: Number(overrides.modifiers?.critDamageBonus ?? 0),
      healMultiplier: Number(overrides.modifiers?.healMultiplier ?? 1),
      attackDamageMultiplier: Number(overrides.modifiers?.attackDamageMultiplier ?? 1),
      defendBonusExtra: Number(overrides.modifiers?.defendBonusExtra ?? 0),
    },
  };
}

export function isPlayerAlive(player) {
  return Boolean(player && player.hp > 0 && player.status !== PLAYER_STATUS.DEFEATED);
}

export function getEffectivePlayerStats(player) {
  const debuffs = Array.isArray(player.debuffs) ? player.debuffs : [];
  const skillBuffs = Array.isArray(player.skillBuffs) ? player.skillBuffs : [];
  const atkPenalty = debuffs
    .filter((d) => d.stat === 'attack')
    .reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  const defPenalty = debuffs
    .filter((d) => d.stat === 'defense')
    .reduce((sum, d) => sum + (Number(d.value) || 0), 0);
  const skillAtkBoost = skillBuffs.reduce((sum, b) => sum + (Number(b.attackBonus) || 0), 0);
  const skillCritBoost = skillBuffs.reduce((sum, b) => sum + (Number(b.critChanceBonus) || 0), 0);

  return {
    attack: Math.max(1, player.attack + (player.modifiers?.attackBonus || 0) + skillAtkBoost - atkPenalty),
    defense: Math.max(0, player.defense + (player.modifiers?.defenseBonus || 0) + (player.defending ? player.defenseBonus : 0) - defPenalty),
    critChance: Math.max(0, Math.min(1, player.critChance + (player.modifiers?.critChanceBonus || 0) + skillCritBoost)),
    critDamage: Math.max(1, player.critDamage + (player.modifiers?.critDamageBonus || 0)),
    healMultiplier: Math.max(0.5, Number(player.modifiers?.healMultiplier ?? 1)),
    attackDamageMultiplier: Math.max(0.5, Number(player.modifiers?.attackDamageMultiplier ?? 1)),
    defendBonusExtra: Math.max(0, Number(player.modifiers?.defendBonusExtra ?? 0)),
  };
}

export function tickPlayerDebuffs(player) {
  if (!player) return;
  if (Array.isArray(player.debuffs)) {
    player.debuffs = player.debuffs
      .map((d) => ({ ...d, remainingTurns: d.remainingTurns - 1 }))
      .filter((d) => d.remainingTurns > 0);
  }
  if (Array.isArray(player.skillBuffs)) {
    player.skillBuffs = player.skillBuffs
      .map((b) => ({ ...b, remainingTurns: b.remainingTurns - 1 }))
      .filter((b) => b.remainingTurns > 0);
  }
}

export function applyPlayerDamage(player, amount) {
  let dmg = Math.max(0, Math.floor(Number(amount) || 0));
  let absorbedByShield = 0;
  if (player.shield > 0 && dmg > 0) {
    absorbedByShield = Math.min(player.shield, dmg);
    player.shield -= absorbedByShield;
    dmg -= absorbedByShield;
  }
  const before = player.hp;
  player.hp = Math.max(0, player.hp - dmg);
  if (player.hp === 0) {
    player.status = PLAYER_STATUS.DEFEATED;
    player.defending = false;
    player.defenseBonus = 0;
    player.shield = 0;
  }
  return {
    damageApplied: before - player.hp,
    absorbedByShield,
    remainingShield: player.shield || 0,
    remainingHp: player.hp,
    defeated: player.hp === 0,
  };
}

export function applyPlayerHeal(player, amount) {
  if (!isPlayerAlive(player)) {
    return { healed: 0, currentHp: player.hp, blockedReason: 'dead' };
  }
  const healAmt = Math.max(0, Math.floor(Number(amount) || 0));
  const before = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + healAmt);
  return {
    healed: player.hp - before,
    currentHp: player.hp,
    blockedReason: null,
  };
}

export function applyPlayerDefend(player, extraBonus = 0) {
  if (!isPlayerAlive(player)) {
    return { applied: false, defenseBonus: 0 };
  }
  // Non-stacking temporary defensive boost for the upcoming monster turn
  const bonus = Math.max(4, Math.ceil(player.defense * 0.75)) + Math.max(0, Math.floor(Number(extraBonus) || 0));
  player.defending = true;
  player.defenseBonus = bonus;
  player.status = PLAYER_STATUS.DEFENDING;
  return { applied: true, defenseBonus: bonus };
}

export function clearPlayerDefend(player) {
  if (!player) return;
  player.defending = false;
  player.defenseBonus = 0;
  if (player.hp > 0) {
    player.status = PLAYER_STATUS.READY;
  }
}
