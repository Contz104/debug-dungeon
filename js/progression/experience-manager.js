/**
 * DEBUG DUNGEON — Permanent Experience Calculator (Phase 09)
 * Calculates itemized permanent XP from completed runs, completely mode-neutral (Apprentice == Veteran).
 */

export const DEFAULT_XP_REWARDS = Object.freeze({
  perFloorCleared: 20,
  perNormalMonster: 15,
  perEliteMonster: 40,
  perMiniBoss: 75,
  perBoss: 150,
  perChallengeSolved: 10,
  victoryBonus: 100,
});

export function calculateRunXp(finalResult, xpConfig = DEFAULT_XP_REWARDS) {
  if (!finalResult || typeof finalResult !== 'object') {
    return {
      floorsXp: 0,
      monstersXp: 0,
      elitesXp: 0,
      miniBossesXp: 0,
      bossesXp: 0,
      challengesXp: 0,
      victoryBonus: 0,
      totalXp: 0,
    };
  }

  const cfg = { ...DEFAULT_XP_REWARDS, ...(xpConfig || {}) };
  const finalFloor = Math.max(0, Math.floor(Number(finalResult.finalFloor) || 0));
  const bosses = Math.max(0, Math.floor(Number(finalResult.defeatedBosses) || 0));
  const elites = Math.max(0, Math.floor(Number(finalResult.defeatedElites) || 0));
  const miniBosses = Math.max(0, Math.floor(Number(finalResult.defeatedMiniBosses) || 0));
  const totalDefeated = Math.max(0, Math.floor(Number(finalResult.defeatedMonsters) || 0));
  const normalMonsters = Math.max(0, totalDefeated - bosses - elites - miniBosses);
  const challenges = Math.max(0, Math.floor(Number(finalResult.challengesSolved) || 0));

  // Cleared floors = floors beyond Floor 1 (or 1 if any enemy defeated on Floor 1)
  const floorsCleared = Math.max(0, finalFloor - 1) + (finalFloor === 1 && totalDefeated > 0 ? 1 : 0);

  const floorsXp = floorsCleared * cfg.perFloorCleared;
  const monstersXp = normalMonsters * cfg.perNormalMonster;
  const elitesXp = elites * cfg.perEliteMonster;
  const miniBossesXp = miniBosses * cfg.perMiniBoss;
  const bossesXp = bosses * cfg.perBoss;
  const challengesXp = challenges * cfg.perChallengeSolved;
  const victoryBonus = finalResult.status === 'victory' ? cfg.victoryBonus : 0;

  const totalXp =
    floorsXp +
    monstersXp +
    elitesXp +
    miniBossesXp +
    bossesXp +
    challengesXp +
    victoryBonus;

  return {
    floorsXp,
    monstersXp,
    elitesXp,
    miniBossesXp,
    bossesXp,
    challengesXp,
    victoryBonus,
    totalXp,
  };
}
