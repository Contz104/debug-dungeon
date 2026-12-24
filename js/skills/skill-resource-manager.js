/**
 * DEBUG DUNGEON — Central Skill Resource Manager (Phase 11)
 * Single unified combat resource ("Skill Energy") consumed by Active Skills and regenerated per turn.
 */

export class SkillResourceManager {
  constructor({ baseMaxEnergy = 50, baseRegenPerTurn = 10 } = {}) {
    this.baseMaxEnergy = Math.max(10, Number(baseMaxEnergy) || 50);
    this.baseRegenPerTurn = Math.max(0, Number(baseRegenPerTurn) || 10);
    this.maxEnergy = this.baseMaxEnergy;
    this.currentEnergy = this.baseMaxEnergy;
    this.regenPerTurn = this.baseRegenPerTurn;
  }

  resetForCombat({ maxEnergyBonus = 0, regenBonus = 0 } = {}) {
    this.maxEnergy = Math.max(10, this.baseMaxEnergy + Math.max(0, Math.floor(Number(maxEnergyBonus) || 0)));
    this.regenPerTurn = Math.max(0, this.baseRegenPerTurn + Math.max(0, Math.floor(Number(regenBonus) || 0)));
    this.currentEnergy = this.maxEnergy;
    return this.getState();
  }

  hasEnergy(cost) {
    const req = Math.max(0, Math.floor(Number(cost) || 0));
    return this.currentEnergy >= req;
  }

  consume(cost) {
    const req = Math.max(0, Math.floor(Number(cost) || 0));
    if (req > this.currentEnergy) {
      return { success: false, currentEnergy: this.currentEnergy, reason: `Requires ${req} Energy (have ${this.currentEnergy}).` };
    }
    this.currentEnergy -= req;
    return { success: true, consumed: req, currentEnergy: this.currentEnergy };
  }

  restore(amount) {
    const amt = Math.max(0, Math.floor(Number(amount) || 0));
    const before = this.currentEnergy;
    this.currentEnergy = Math.min(this.maxEnergy, this.currentEnergy + amt);
    return { restored: this.currentEnergy - before, currentEnergy: this.currentEnergy };
  }

  regenerateTurn() {
    return this.restore(this.regenPerTurn);
  }

  getState() {
    return {
      currentEnergy: this.currentEnergy,
      maxEnergy: this.maxEnergy,
      regenPerTurn: this.regenPerTurn,
    };
  }
}
