/**
 * DEBUG DUNGEON — Permanent Milestone Manager (Phase 09)
 * Tracks milestone completion and prevents duplicate milestone reward claims.
 */

export class MilestoneManager {
  constructor(catalog = []) {
    this._catalog = [];
    this.setCatalog(catalog);
  }

  setCatalog(list = []) {
    this._catalog = Array.isArray(list) ? list.map((m) => ({ ...m })) : [];
  }

  getAllWithStatus(profile) {
    const completedSet = new Set(profile?.completedMilestones || []);
    const claimedSet = new Set(profile?.claimedMilestones || []);

    return this._catalog.map((m) => {
      const current = Number(profile?.[m.requirement?.stat]) || 0;
      const target = Math.max(1, Number(m.requirement?.target) || 1);
      const completed = completedSet.has(m.id) || current >= target;
      return {
        ...m,
        progress: Math.min(target, current),
        target,
        completed,
        claimed: claimedSet.has(m.id),
      };
    });
  }

  /**
   * Evaluates newly completed milestones against profile stats without ever re-rewarding claimed milestones.
   */
  evaluateMilestones(profile) {
    const completedSet = new Set(profile.completedMilestones || []);
    const claimedSet = new Set(profile.claimedMilestones || []);
    const newlyCompleted = [];
    let bonusShards = 0;
    const bonusUnlocks = [];

    for (const m of this._catalog) {
      if (claimedSet.has(m.id)) continue;
      const current = Number(profile[m.requirement?.stat]) || 0;
      const target = Math.max(1, Number(m.requirement?.target) || 1);

      if (current >= target) {
        completedSet.add(m.id);
        claimedSet.add(m.id);
        newlyCompleted.push({ ...m });
        bonusShards += Math.max(0, Number(m.reward?.codexShards) || 0);
        if (m.reward?.unlockId) {
          bonusUnlocks.push(m.reward.unlockId);
        }
      }
    }

    return {
      newlyCompleted,
      bonusShards,
      bonusUnlocks,
      completedMilestones: Array.from(completedSet),
      claimedMilestones: Array.from(claimedSet),
    };
  }
}
