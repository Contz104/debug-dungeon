/**
 * DEBUG DUNGEON — Skill Cooldown Manager (Phase 11)
 * Tracks per-skill turn cooldowns, enforces cooldown blocks, supports passive cooldown reduction,
 * and decrements cleanly at turn boundaries.
 */

export class SkillCooldownManager {
  constructor() {
    this._cooldowns = Object.create(null); // skillId -> remaining turns
  }

  getRemaining(skillId) {
    return this._cooldowns[skillId] || 0;
  }

  isReady(skillId) {
    return this.getRemaining(skillId) <= 0;
  }

  startCooldown(skillId, baseCooldown, reduction = 0) {
    const base = Math.max(0, Math.floor(Number(baseCooldown) || 0));
    if (base === 0) return 0;
    const red = Math.max(0, Math.floor(Number(reduction) || 0));
    // Active skills with a base cooldown always retain at least 1 turn cooldown
    const effective = Math.max(1, base - red);
    this._cooldowns[skillId] = effective;
    return effective;
  }

  tickTurn() {
    for (const skillId of Object.keys(this._cooldowns)) {
      const next = (this._cooldowns[skillId] || 0) - 1;
      if (next <= 0) {
        delete this._cooldowns[skillId];
      } else {
        this._cooldowns[skillId] = next;
      }
    }
  }

  resetCombatCooldowns() {
    this._cooldowns = Object.create(null);
  }

  getSnapshot() {
    return { ...this._cooldowns };
  }
}
