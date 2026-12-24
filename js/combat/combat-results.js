/**
 * DEBUG DUNGEON — Combat Results Model (Phase 05)
 * Produces structured Victory / Defeat payloads ready for Phase 06 reward & progression handoff.
 */

export const COMBAT_OUTCOMES = Object.freeze({
  VICTORY: 'victory',
  DEFEAT: 'defeat',
});

export function createCombatResult({
  outcome,
  turnsTaken = 1,
  totalDamageDealt = 0,
  totalDamageTaken = 0,
  challengesSolved = 0,
  challengesFailed = 0,
  criticalHits = 0,
  monster,
  player,
  codingMode = 'veteran',
}) {
  if (outcome !== COMBAT_OUTCOMES.VICTORY && outcome !== COMBAT_OUTCOMES.DEFEAT) {
    throw new RangeError(`Invalid combat outcome: "${outcome}".`);
  }

  return {
    outcome,
    victory: outcome === COMBAT_OUTCOMES.VICTORY,
    rewardEligible: outcome === COMBAT_OUTCOMES.VICTORY,
    codingMode,
    turnsTaken,
    totalDamageDealt,
    totalDamageTaken,
    challengesSolved,
    challengesFailed,
    criticalHits,
    monster: {
      id: monster.id,
      name: monster.name,
      type: monster.type,
      defeated: monster.hp <= 0,
    },
    player: {
      name: player.name,
      remainingHp: player.hp,
      maxHp: player.maxHp,
      defeated: player.hp <= 0,
    },
    completedAt: new Date().toISOString(),
  };
}
