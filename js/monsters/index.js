/**
 * DEBUG DUNGEON — Phase 07 Elite Monsters & Boss System Barrel Exports
 */

export { renderAdvancedEnemySprite } from './enemy-sprites.js';
export {
  ABILITY_EFFECT_TYPES,
  AbilityRegistry,
  initEnemyAbilityState,
  isAbilityReady,
  startAbilityCooldown,
  tickEnemyCooldownsAndBuffs,
  getEnemyEffectiveAttack,
  getEnemyEffectiveDefense,
  evaluateAbilityCondition,
  executeEnemyAbility,
} from './boss-abilities.js';
export {
  initializeBossPhases,
  getActivePhaseConfig,
  evaluateBossPhaseTransition,
} from './boss-phases.js';
export { chooseAdvancedEnemyAction } from './boss-ai.js';
export { EliteManager } from './elite-manager.js';
export { BossManager } from './boss-manager.js';
export { createEncounterRewardOffer } from './boss-rewards.js';
export { BossIntroductionController } from './boss-introduction.js';
export { playCombatAudioCue, EncounterCatalog } from './boss-controller.js';
