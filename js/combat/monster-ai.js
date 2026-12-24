/**
 * DEBUG DUNGEON — Basic Monster AI Decision System (Phase 05)
 * Predictable, testable turn decisions: Attack, Defend (when low HP), or simple Special Action.
 */

export function chooseMonsterAction(monster, _player, turnNumber = 1) {
  if (!monster || monster.hp <= 0) {
    return { type: 'none', label: 'Defeated' };
  }

  // Every 3rd turn, use special action if the monster supports one
  if (monster.specialAction && turnNumber > 0 && turnNumber % 3 === 0) {
    return {
      type: 'special',
      name: monster.specialAction.name,
      multiplier: monster.specialAction.multiplier || 1.25,
    };
  }

  // Defensive stance when low HP (<= 35%) and did not defend on the previous turn
  const hpRatio = monster.hp / Math.max(1, monster.maxHp);
  if (hpRatio <= 0.35 && !monster.defendedLastTurn && monster.aiProfile !== 'aggressive') {
    return {
      type: 'defend',
      name: 'Defensive Curl',
    };
  }

  return {
    type: 'attack',
    name: 'Strike',
    multiplier: 1,
  };
}
