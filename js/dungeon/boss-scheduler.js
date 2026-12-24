/**
 * DEBUG DUNGEON — Configurable Boss & Milestone Scheduler (Phase 08)
 * Schedules Mini Bosses and Major Bosses across endless cycles without consecutive duplicates.
 */

export const DEFAULT_BOSS_SCHEDULE = Object.freeze({
  bossInterval: 10,
  miniBossInterval: 5,
  eliteMinFloor: 3,
  specialMinFloor: 2,
  specialBossFloors: {},
});

export class BossScheduler {
  constructor(config = DEFAULT_BOSS_SCHEDULE) {
    this.config = { ...DEFAULT_BOSS_SCHEDULE, ...config };
    this.lastBossId = null;
    this.lastMiniBossId = null;
  }

  setConfig(config) {
    if (config && typeof config === 'object') {
      this.config = { ...DEFAULT_BOSS_SCHEDULE, ...config };
    }
  }

  resetHistory() {
    this.lastBossId = null;
    this.lastMiniBossId = null;
  }

  /**
   * Returns 'boss', 'miniboss', or null for the given floor number.
   */
  getMilestoneType(floor) {
    const f = Math.floor(Number(floor) || 1);
    if (f < 1) return null;

    if (this.config.specialBossFloors && this.config.specialBossFloors[String(f)]) {
      return 'boss';
    }

    const bossInt = Math.max(2, Number(this.config.bossInterval) || 10);
    const miniInt = Math.max(2, Number(this.config.miniBossInterval) || 5);

    if (f % bossInt === 0) return 'boss';
    if (f % miniInt === 0) return 'miniboss';
    return null;
  }

  selectBossForFloor(floor, bosses = [], rng = null) {
    if (!Array.isArray(bosses) || bosses.length === 0) return null;

    // Explicit special boss floor override
    const overrideId = this.config.specialBossFloors?.[String(floor)];
    if (overrideId) {
      const forced = bosses.find((b) => b.id === overrideId);
      if (forced) {
        this.lastBossId = forced.id;
        return forced;
      }
    }

    // Cycle smoothly across endless boss milestones, preventing consecutive duplicates
    const bossInt = Math.max(2, Number(this.config.bossInterval) || 10);
    const cycleIndex = Math.max(0, Math.floor(floor / bossInt) - 1);
    let candidate = bosses[cycleIndex % bosses.length];

    if (bosses.length > 1 && candidate.id === this.lastBossId) {
      const alternatives = bosses.filter((b) => b.id !== this.lastBossId);
      candidate = rng ? rng.pick(alternatives) : alternatives[0];
    }

    this.lastBossId = candidate.id;
    return candidate;
  }

  selectMiniBossForFloor(floor, miniBosses = [], rng = null) {
    if (!Array.isArray(miniBosses) || miniBosses.length === 0) return null;
    const eligible = miniBosses.length > 1
      ? miniBosses.filter((m) => m.id !== this.lastMiniBossId)
      : miniBosses;

    const chosen = rng
      ? rng.pick(eligible)
      : eligible[Math.floor(floor / Math.max(1, this.config.miniBossInterval)) % eligible.length];

    this.lastMiniBossId = chosen.id;
    return chosen;
  }
}
