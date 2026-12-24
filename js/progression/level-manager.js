/**
 * DEBUG DUNGEON — Permanent Player Level & Curve Manager (Phase 09)
 * Supports unlimited player levels and multiple level-ups from a single XP award.
 */

export const DEFAULT_LEVEL_CURVE = Object.freeze({
  baseXp: 100,
  linearStep: 50,
  curveMultiplier: 18,
  curvePower: 1.25,
});

export function xpRequiredForLevel(level, curveConfig = DEFAULT_LEVEL_CURVE) {
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  const cfg = { ...DEFAULT_LEVEL_CURVE, ...(curveConfig || {}) };
  const depth = lvl - 1;
  const raw =
    cfg.baseXp +
    depth * cfg.linearStep +
    Math.pow(depth, cfg.curvePower) * cfg.curveMultiplier;

  return Math.max(50, Math.min(10000000, Math.round(raw)));
}

/**
 * Applies gained XP to a profile snapshot, resolving 0, 1, or multiple level-ups cleanly.
 */
export function applyXpGain(profile, gainedXp, curveConfig = DEFAULT_LEVEL_CURVE) {
  const gain = Math.max(0, Math.floor(Number(gainedXp) || 0));
  const previousLevel = Math.max(1, Math.floor(Number(profile.level) || 1));
  let level = previousLevel;
  let currentXp = Math.max(0, Math.floor(Number(profile.currentXp) || 0)) + gain;
  const totalXp = Math.max(0, Math.floor(Number(profile.totalXp) || 0)) + gain;

  let xpToNextLevel = xpRequiredForLevel(level, curveConfig);
  const reachedLevels = [];

  while (currentXp >= xpToNextLevel) {
    currentXp -= xpToNextLevel;
    level += 1;
    reachedLevels.push(level);
    xpToNextLevel = xpRequiredForLevel(level, curveConfig);
  }

  return {
    previousLevel,
    newLevel: level,
    levelsGained: level - previousLevel,
    reachedLevels,
    currentXp,
    xpToNextLevel,
    totalXp,
    gainedXp: gain,
  };
}
