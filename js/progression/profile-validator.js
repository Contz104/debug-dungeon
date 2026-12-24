/**
 * DEBUG DUNGEON — Permanent Player Profile Validator & v1->v2 Migrator (Phase 09)
 * Enforces non-negative statistics, unique player IDs, and graceful recovery.
 */

import { CODING_MODES } from '../core/config.js';
import { xpRequiredForLevel } from './level-manager.js';

export const PROFILE_SCHEMA_VERSION = 2;

export const PORTRAIT_IDS = Object.freeze([
  'arcane-knight',
  'shadow-coder',
  'gold-sentinel',
]);

export function generatePlayerId() {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const stamp = Date.now().toString(36).slice(-4).toUpperCase();
  return `DD-PLR-${stamp}${rand}`;
}

export function createDefaultProfile(overrides = {}) {
  const level = 1;
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    playerId: overrides.playerId || generatePlayerId(),
    name: 'Adventurer',
    portraitId: 'arcane-knight',
    preferredCodingMode: CODING_MODES.APPRENTICE,
    level,
    totalXp: 0,
    currentXp: 0,
    xpToNextLevel: xpRequiredForLevel(level),
    totalRuns: 0,
    totalVictories: 0,
    totalDefeats: 0,
    highestFloor: 0,
    totalMonstersDefeated: 0,
    totalElitesDefeated: 0,
    totalMiniBossesDefeated: 0,
    totalBossesDefeated: 0,
    totalGoldEarned: 0,
    codexShards: 0,
    totalCodexShardsEarned: 0,
    completedMilestones: [],
    claimedMilestones: [],
    unlockedContent: [
      'title-the-debugger',
      'cos-frame-obsidian',
      'unlock-theme-starless-obsidian',
    ],
    selectedTitleId: 'title-the-debugger',
    selectedCosmeticId: 'cos-frame-obsidian',
    processedRunIds: [],
  };
}

function nonNegInt(value, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

function uniqueStringArray(arr, fallback = []) {
  if (!Array.isArray(arr)) return fallback.slice();
  return [...new Set(arr.filter((v) => typeof v === 'string' && v.trim().length > 0))];
}

/**
 * Validates and migrates raw (v1 or v2) profile JSON into a clean v2 Player Profile.
 * Automatically recovers defaults for missing or corrupted fields.
 */
export function sanitizeProfile(raw) {
  const defaults = createDefaultProfile();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }

  const cleanName = typeof raw.name === 'string' ? raw.name.trim().slice(0, 24) : '';
  const level = Math.max(1, nonNegInt(raw.level, 1));
  const xpToNextLevel = xpRequiredForLevel(level);
  const currentXp = Math.min(xpToNextLevel - 1, nonNegInt(raw.currentXp, 0));

  const unlocked = uniqueStringArray(raw.unlockedContent, defaults.unlockedContent);
  for (const baseUnlock of defaults.unlockedContent) {
    if (!unlocked.includes(baseUnlock)) unlocked.push(baseUnlock);
  }

  const playerId =
    typeof raw.playerId === 'string' && /^DD-PLR-[A-Z0-9]+$/.test(raw.playerId)
      ? raw.playerId
      : defaults.playerId;

  const selectedTitleId =
    typeof raw.selectedTitleId === 'string' && unlocked.includes(raw.selectedTitleId)
      ? raw.selectedTitleId
      : defaults.selectedTitleId;

  const selectedCosmeticId =
    typeof raw.selectedCosmeticId === 'string' && unlocked.includes(raw.selectedCosmeticId)
      ? raw.selectedCosmeticId
      : defaults.selectedCosmeticId;

  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    playerId,
    name: cleanName || defaults.name,
    portraitId: PORTRAIT_IDS.includes(raw.portraitId) ? raw.portraitId : defaults.portraitId,
    preferredCodingMode:
      raw.preferredCodingMode === CODING_MODES.VETERAN
        ? CODING_MODES.VETERAN
        : CODING_MODES.APPRENTICE,
    level,
    totalXp: nonNegInt(raw.totalXp, 0),
    currentXp,
    xpToNextLevel,
    totalRuns: nonNegInt(raw.totalRuns, 0),
    totalVictories: nonNegInt(raw.totalVictories, 0),
    totalDefeats: nonNegInt(raw.totalDefeats, 0),
    highestFloor: nonNegInt(raw.highestFloor, 0),
    totalMonstersDefeated: nonNegInt(raw.totalMonstersDefeated, 0),
    totalElitesDefeated: nonNegInt(raw.totalElitesDefeated, 0),
    totalMiniBossesDefeated: nonNegInt(raw.totalMiniBossesDefeated, 0),
    totalBossesDefeated: nonNegInt(raw.totalBossesDefeated, 0),
    totalGoldEarned: nonNegInt(raw.totalGoldEarned, 0),
    codexShards: nonNegInt(raw.codexShards, 0),
    totalCodexShardsEarned: Math.max(
      nonNegInt(raw.codexShards, 0),
      nonNegInt(raw.totalCodexShardsEarned, 0)
    ),
    completedMilestones: uniqueStringArray(raw.completedMilestones, []),
    claimedMilestones: uniqueStringArray(raw.claimedMilestones, []),
    unlockedContent: unlocked,
    selectedTitleId,
    selectedCosmeticId,
    processedRunIds: uniqueStringArray(raw.processedRunIds, []).slice(-100),
  };
}
