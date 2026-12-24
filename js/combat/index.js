/**
 * DEBUG DUNGEON — Turn-Based Combat Engine Barrel Exports (Phase 05)
 */

export {
  PLAYER_STATUS,
  createPlayerCombatant,
  isPlayerAlive,
  getEffectivePlayerStats,
  applyPlayerDamage,
  applyPlayerHeal,
  applyPlayerDefend,
  clearPlayerDefend,
} from './player-combat.js';
export {
  MONSTER_STATUS,
  TEST_MONSTERS,
  getTestMonsterById,
  createMonsterCombatant,
  isMonsterAlive,
  applyMonsterDamage,
  applyMonsterDefend,
  clearMonsterDefend,
  renderMonsterSprite,
} from './monster-combat.js';
export {
  COMBAT_BALANCE,
  calculateAttackDamage,
  calculateHealAmount,
} from './damage-calculator.js';
export { chooseMonsterAction } from './monster-ai.js';
export {
  selectPrimaryAction,
  resolvePlayerCombatAction,
  resolveMonsterCombatAction,
} from './combat-actions.js';
export { CombatLog } from './combat-log.js';
export { COMBAT_OUTCOMES, createCombatResult } from './combat-results.js';
export { COMBAT_PHASES, CombatStateMachine } from './combat-state.js';
export { CombatManager } from './combat-manager.js';
