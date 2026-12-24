/**
 * DEBUG DUNGEON — Skill Point Manager (Phase 11)
 * Manages permanent Skill Points strictly separated from Codex Shards and temporary Run Gold.
 * Prevents negative balances and duplicate source rewards; supports full respec refunds.
 */

export class SkillPointManager {
  constructor({ startingPoints = 3, eventBus = null } = {}) {
    this.eventBus = eventBus;
    this.totalEarned = Math.max(0, Math.floor(Number(startingPoints) || 0));
    this.spent = 0;
    this.claimedSources = new Set(['starter-grant']);
  }

  getAvailable() {
    return Math.max(0, this.totalEarned - this.spent);
  }

  getSpent() {
    return this.spent;
  }

  getTotalEarned() {
    return this.totalEarned;
  }

  /**
   * Awards Skill Points from a unique sourceId (e.g., "level-2", "milestone-ms-floor-10").
   * Strictly prevents duplicate rewards from the same source.
   */
  awardPoints(amount, sourceId) {
    const amt = Math.floor(Number(amount) || 0);
    if (amt <= 0) return { awarded: false, reason: 'Invalid point amount.', available: this.getAvailable() };
    if (sourceId && this.claimedSources.has(sourceId)) {
      return { awarded: false, duplicate: true, reason: `Source "${sourceId}" already claimed.`, available: this.getAvailable() };
    }

    if (sourceId) this.claimedSources.add(sourceId);
    this.totalEarned += amt;
    this._emit('skills:points-changed');
    return { awarded: true, duplicate: false, amount: amt, available: this.getAvailable() };
  }

  /**
   * Synchronizes Player Level milestone Skill Points (1 SP per level reached above Level 1).
   * Identical for Apprentice and Veteran modes.
   */
  syncFromPlayerLevel(playerLevel, pointsPerLevel = 1) {
    const lvl = Math.max(1, Math.floor(Number(playerLevel) || 1));
    let newlyAwarded = 0;
    for (let l = 2; l <= lvl; l += 1) {
      const res = this.awardPoints(pointsPerLevel, `player-level-${l}`);
      if (res.awarded) newlyAwarded += pointsPerLevel;
    }
    return newlyAwarded;
  }

  canSpend(amount) {
    const cost = Math.floor(Number(amount) || 0);
    return cost >= 0 && this.getAvailable() >= cost;
  }

  spendPoints(amount) {
    const cost = Math.floor(Number(amount) || 0);
    if (cost <= 0) return { success: false, reason: 'Cost must be positive.' };
    if (this.getAvailable() < cost) {
      return { success: false, reason: `Insufficient Skill Points (need ${cost}, have ${this.getAvailable()}).` };
    }
    this.spent += cost;
    this._emit('skills:points-changed');
    return { success: true, spent: this.spent, available: this.getAvailable() };
  }

  refundAll() {
    const refunded = this.spent;
    this.spent = 0;
    this._emit('skills:points-changed');
    return { refunded, available: this.getAvailable() };
  }

  serialize() {
    return {
      totalEarned: this.totalEarned,
      spent: this.spent,
      claimedSources: Array.from(this.claimedSources),
    };
  }

  hydrate(raw, fallbackStarting = 3) {
    if (!raw || typeof raw !== 'object') return;
    const earned = Math.max(fallbackStarting, Math.floor(Number(raw.totalEarned) || fallbackStarting));
    const spent = Math.max(0, Math.min(earned, Math.floor(Number(raw.spent) || 0)));
    this.totalEarned = earned;
    this.spent = spent;
    this.claimedSources = new Set(Array.isArray(raw.claimedSources) ? raw.claimedSources : ['starter-grant']);
    this.claimedSources.add('starter-grant');
  }

  _emit(name) {
    if (this.eventBus) {
      this.eventBus.emit(name, {
        totalEarned: this.totalEarned,
        spent: this.spent,
        available: this.getAvailable(),
      });
    }
  }
}
