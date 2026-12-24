/**
 * DEBUG DUNGEON — Permanent Progression & Player Profile Barrel Exports (Phase 09)
 */

export {
  PROFILE_STORAGE_KEY,
  PROFILE_SCHEMA_VERSION,
  PORTRAIT_IDS,
  DEFAULT_PROFILE,
  createDefaultProfile,
  sanitizeProfile,
  PlayerProfileStore,
} from './player-profile.js';
export { DEFAULT_LEVEL_CURVE, xpRequiredForLevel, applyXpGain } from './level-manager.js';
export { DEFAULT_XP_REWARDS, calculateRunXp } from './experience-manager.js';
export {
  PERMANENT_CURRENCY_NAME,
  DEFAULT_SHARD_CONFIG,
  calculateRunCodexShards,
  PermanentCurrencyManager,
} from './permanent-currency.js';
export { MilestoneManager } from './milestone-manager.js';
export { evaluateUnlockCondition, UnlockManager } from './unlock-manager.js';
export { TitleManager } from './title-manager.js';
export { CosmeticManager } from './cosmetic-manager.js';
export { ProgressionManager } from './progression-manager.js';
export { PostRunProfileController } from './post-run-summary.js';
