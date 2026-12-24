/**
 * DEBUG DUNGEON — Configurable Boss Phase System (Phase 07)
 * Evaluates HP threshold transitions safely without duplicate triggers or HP mutation.
 */

export function initializeBossPhases(boss) {
  if (!boss || !Array.isArray(boss.phases) || boss.phases.length === 0) {
    boss.currentPhase = 1;
    boss.totalPhases = 1;
    boss.triggeredPhases = [1];
    boss.phaseName = null;
    boss.phaseAttackBonus = 0;
    boss.phaseDefenseBonus = 0;
    return boss;
  }

  const sorted = boss.phases.slice().sort((a, b) => a.phase - b.phase);
  boss.phases = sorted;
  boss.currentPhase = sorted[0].phase;
  boss.totalPhases = sorted.length;
  boss.triggeredPhases = [sorted[0].phase];
  boss.phaseName = sorted[0].name;
  boss.phaseAttackBonus = Number(sorted[0].attackBonus) || 0;
  boss.phaseDefenseBonus = Number(sorted[0].defenseBonus) || 0;
  return boss;
}

export function getActivePhaseConfig(boss) {
  if (!boss || !Array.isArray(boss.phases) || boss.phases.length === 0) {
    return null;
  }
  return boss.phases.find((p) => p.phase === boss.currentPhase) || boss.phases[0];
}

/**
 * Checks whether a living boss has crossed an untriggered HP threshold.
 * Transitions cleanly to the matching phase without ever triggering the same phase twice
 * and without altering boss HP.
 */
export function evaluateBossPhaseTransition(boss) {
  if (!boss || boss.hp <= 0 || !Array.isArray(boss.phases) || boss.phases.length <= 1) {
    return { transitioned: false, fromPhase: boss?.currentPhase || 1, toPhase: boss?.currentPhase || 1 };
  }

  if (!Array.isArray(boss.triggeredPhases)) {
    boss.triggeredPhases = [boss.currentPhase || 1];
  }

  const hpRatio = boss.hp / Math.max(1, boss.maxHp);
  const triggeredSet = new Set(boss.triggeredPhases);

  // Find highest phase whose threshold has been crossed and not yet triggered
  const candidates = boss.phases
    .filter((p) => p.phase > boss.currentPhase && !triggeredSet.has(p.phase) && hpRatio <= p.hpThreshold)
    .sort((a, b) => b.phase - a.phase);

  if (candidates.length === 0) {
    return { transitioned: false, fromPhase: boss.currentPhase, toPhase: boss.currentPhase };
  }

  const next = candidates[0];
  const fromPhase = boss.currentPhase;

  // Mark all intermediate phases up to next.phase as triggered so skipped thresholds never fire backwards
  for (const p of boss.phases) {
    if (p.phase <= next.phase && !triggeredSet.has(p.phase)) {
      boss.triggeredPhases.push(p.phase);
    }
  }

  boss.currentPhase = next.phase;
  boss.phaseName = next.name;
  boss.phaseAttackBonus = Number(next.attackBonus) || 0;
  boss.phaseDefenseBonus = Number(next.defenseBonus) || 0;

  return {
    transitioned: true,
    fromPhase,
    toPhase: next.phase,
    phaseConfig: { ...next },
    logMessage: next.transitionLog || `${boss.name} entered Phase ${next.phase}: ${next.name}!`,
  };
}
