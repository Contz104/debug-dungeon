/**
 * DEBUG DUNGEON — Skill Unlock & Upgrade Manager (Phase 11)
 * Enforces prerequisites, player level requirements, skill point costs, max ranks, and respec resets.
 */

export class SkillUnlockManager {
  constructor({ database, pointManager, eventBus = null }) {
    this.database = database;
    this.pointManager = pointManager;
    this.eventBus = eventBus;
    this._ranks = Object.create(null); // skillId -> integer rank (1..maxRank)
  }

  getRank(skillId) {
    return this._ranks[skillId] || 0;
  }

  isUnlocked(skillId) {
    return this.getRank(skillId) > 0;
  }

  getUnlockedSkillIds() {
    return Object.keys(this._ranks).filter((id) => this._ranks[id] > 0);
  }

  getAllRanks() {
    return { ...this._ranks };
  }

  /**
   * Checks whether a skill can be unlocked or upgraded for the given Player Level.
   */
  canUnlock(skillId, { playerLevel = 1 } = {}) {
    const skill = this.database.getSkill(skillId);
    if (!skill) return { ok: false, reason: `Unknown skill "${skillId}".` };

    const currentRank = this.getRank(skillId);
    if (currentRank >= skill.maxRank) {
      return {
        ok: false,
        reason: skill.maxRank === 1 ? 'Skill is already unlocked.' : `Skill is already at max rank (${skill.maxRank}).`,
      };
    }

    if (playerLevel < skill.requiredLevel) {
      return {
        ok: false,
        reason: `Requires Player Level ${skill.requiredLevel} (current: Lv. ${playerLevel}).`,
      };
    }

    for (const preId of skill.prerequisites) {
      if (!this.isUnlocked(preId)) {
        const preSkill = this.database.getSkill(preId);
        return {
          ok: false,
          reason: `Requires prerequisite skill "${preSkill?.name || preId}".`,
        };
      }
    }

    if (!this.pointManager.canSpend(skill.skillPointCost)) {
      return {
        ok: false,
        reason: `Requires ${skill.skillPointCost} Skill Point(s) (available: ${this.pointManager.getAvailable()}).`,
      };
    }

    return { ok: true, reason: null, nextRank: currentRank + 1, cost: skill.skillPointCost };
  }

  unlockOrUpgrade(skillId, { playerLevel = 1 } = {}) {
    const check = this.canUnlock(skillId, { playerLevel });
    if (!check.ok) {
      return { success: false, reason: check.reason };
    }

    const spend = this.pointManager.spendPoints(check.cost);
    if (!spend.success) {
      return { success: false, reason: spend.reason };
    }

    this._ranks[skillId] = check.nextRank;
    const skill = this.database.getSkill(skillId);

    if (this.eventBus) {
      this.eventBus.emit('skills:unlocked', { skill, rank: check.nextRank });
    }

    return {
      success: true,
      skill,
      rank: check.nextRank,
      spentCost: check.cost,
      availablePoints: this.pointManager.getAvailable(),
    };
  }

  /**
   * Full skill respec: clears all unlocked ranks and refunds all spent Skill Points cleanly.
   */
  resetAllSkills() {
    this._ranks = Object.create(null);
    const refund = this.pointManager.refundAll();
    if (this.eventBus) {
      this.eventBus.emit('skills:reset', refund);
    }
    return { success: true, ...refund };
  }

  serialize() {
    return { ...this._ranks };
  }

  hydrate(rawRanks) {
    this._ranks = Object.create(null);
    if (!rawRanks || typeof rawRanks !== 'object') return;
    for (const [id, r] of Object.entries(rawRanks)) {
      const skill = this.database.getSkill(id);
      if (!skill) continue;
      const rank = Math.max(0, Math.min(skill.maxRank, Math.floor(Number(r) || 0)));
      if (rank > 0) this._ranks[id] = rank;
    }
  }
}
