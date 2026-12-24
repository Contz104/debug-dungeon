/**
 * DEBUG DUNGEON — Modular Elite, Mini Boss & Boss AI (Phase 07)
 * Selects ready, condition-matched abilities from the active phase pool, falling back to normal Attack.
 */

import { isAbilityReady, evaluateAbilityCondition } from './boss-abilities.js';
import { getActivePhaseConfig } from './boss-phases.js';

export function chooseAdvancedEnemyAction(enemy, player, turnNumber = 1, abilityRegistry = null) {
  if (!enemy || enemy.hp <= 0) {
    return { type: 'none', name: 'Defeated' };
  }

  const phaseCfg = getActivePhaseConfig(enemy);
  const poolIds = phaseCfg?.abilityIds || enemy.abilityIds || [];

  if (abilityRegistry && poolIds.length > 0) {
    const readyAbilities = poolIds
      .map((id) => abilityRegistry.get(id))
      .filter(Boolean)
      .filter((ab) => isAbilityReady(enemy, ab.id))
      .filter((ab) => evaluateAbilityCondition(ab.activationCondition, { enemy, player }));

    if (readyAbilities.length > 0) {
      // Predictable rotation based on turnNumber & priority:
      // 1) Special / Multi-hit in higher phases or every 2nd turn
      // 2) Buff / Shield when available and needed
      // 3) Heavy / Weakening abilities
      const chosen = readyAbilities[(Math.max(1, turnNumber) - 1) % readyAbilities.length];
      return {
        type: 'ability',
        ability: chosen,
        name: chosen.name,
      };
    }
  }

  return {
    type: 'attack',
    name: enemy.tier === 'boss' ? 'Sovereign Strike' : 'Strike',
    multiplier: 1,
  };
}
