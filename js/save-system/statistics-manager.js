/**
 * DEBUG DUNGEON — Player Statistics Tracker (Phase 14)
 * Accurately tracks General, Combat, Coding, and Collection metrics with strict anti-double-counting.
 */

import { nonNegNumber } from './save-schema.js';

export function createEmptyStatistics() {
  return {
    general: {
      totalPlaytimeSec: 0,
      totalRuns: 0,
      totalVictories: 0,
      totalDefeats: 0,
      highestFloor: 0,
      totalFloorsCompleted: 0,
    },
    combat: {
      monstersDefeated: 0,
      elitesDefeated: 0,
      bossesDefeated: 0,
      totalDamageDealt: 0,
      totalDamageReceived: 0,
      totalHealingPerformed: 0,
    },
    coding: {
      challengesAttempted: 0,
      challengesCompleted: 0,
      firstAttemptSuccesses: 0,
      failedAttempts: 0,
      hintsUsed: 0,
      apprenticeModeUsage: 0,
      veteranModeUsage: 0,
    },
    collection: {
      relicsDiscovered: 0,
      equipmentDiscovered: 0,
      consumablesCollected: 0,
      totalGoldCollected: 0,
    },
    recordedRunIds: [],
  };
}

export class StatisticsManager {
  constructor({ eventBus = null } = {}) {
    this.eventBus = eventBus;
    this._stats = createEmptyStatistics();
    this._currentChallengeFailed = false;
  }

  getStats() {
    return structuredClone(this._stats);
  }

  addPlaytime(seconds) {
    const sec = nonNegNumber(seconds, 0);
    if (sec <= 0) return;
    this._stats.general.totalPlaytimeSec += sec;
    this._emit();
  }

  recordRunStarted(codingMode) {
    this._stats.general.totalRuns += 1;
    if (codingMode === 'apprentice') {
      this._stats.coding.apprenticeModeUsage += 1;
    } else {
      this._stats.coding.veteranModeUsage += 1;
    }
    this._stats.general.highestFloor = Math.max(this._stats.general.highestFloor, 1);
    this._emit();
  }

  recordFloorCompleted(floorNumber) {
    const f = Math.max(1, nonNegNumber(floorNumber, 1));
    this._stats.general.totalFloorsCompleted += 1;
    this._stats.general.highestFloor = Math.max(this._stats.general.highestFloor, f);
    this._emit();
  }

  recordCombatTurn({ damageDealt = 0, damageReceived = 0, healingPerformed = 0 } = {}) {
    this._stats.combat.totalDamageDealt += nonNegNumber(damageDealt, 0);
    this._stats.combat.totalDamageReceived += nonNegNumber(damageReceived, 0);
    this._stats.combat.totalHealingPerformed += nonNegNumber(healingPerformed, 0);
    this._emit();
  }

  recordMonsterDefeated(tier = 'normal') {
    this._stats.combat.monstersDefeated += 1;
    if (tier === 'elite' || tier === 'miniboss') {
      this._stats.combat.elitesDefeated += 1;
    } else if (tier === 'boss') {
      this._stats.combat.bossesDefeated += 1;
    }
    this._emit();
  }

  recordChallengeAttempt({ success = false } = {}) {
    this._stats.coding.challengesAttempted += 1;
    if (success) {
      this._stats.coding.challengesCompleted += 1;
      if (!this._currentChallengeFailed) {
        this._stats.coding.firstAttemptSuccesses += 1;
      }
      this._currentChallengeFailed = false;
    } else {
      this._stats.coding.failedAttempts += 1;
      this._currentChallengeFailed = true;
    }
    this._emit();
  }

  resetChallengeAttemptStreak() {
    this._currentChallengeFailed = false;
  }

  recordHintUsed() {
    this._stats.coding.hintsUsed += 1;
    this._emit();
  }

  recordGoldCollected(amount) {
    const amt = nonNegNumber(amount, 0);
    if (amt <= 0) return;
    this._stats.collection.totalGoldCollected += amt;
    this._emit();
  }

  recordConsumableCollected(quantity = 1) {
    const qty = nonNegNumber(quantity, 0);
    if (qty <= 0) return;
    this._stats.collection.consumablesCollected += qty;
    this._emit();
  }

  syncCollectionCounts({ relicsDiscovered = 0, equipmentDiscovered = 0 } = {}) {
    this._stats.collection.relicsDiscovered = Math.max(
      this._stats.collection.relicsDiscovered,
      nonNegNumber(relicsDiscovered, 0)
    );
    this._stats.collection.equipmentDiscovered = Math.max(
      this._stats.collection.equipmentDiscovered,
      nonNegNumber(equipmentDiscovered, 0)
    );
    this._emit();
  }

  /**
   * Finalizes run-level outcome metrics once per runId (prevents double-counting on save restore).
   */
  recordRunCompleted(finalResult) {
    if (!finalResult || !finalResult.runId) return false;
    if (this._stats.recordedRunIds.includes(finalResult.runId)) return false;

    this._stats.recordedRunIds.push(finalResult.runId);
    if (this._stats.recordedRunIds.length > 200) {
      this._stats.recordedRunIds.shift();
    }

    if (finalResult.status === 'victory') {
      this._stats.general.totalVictories += 1;
    } else if (finalResult.status === 'defeat') {
      this._stats.general.totalDefeats += 1;
    }
    this._stats.general.highestFloor = Math.max(
      this._stats.general.highestFloor,
      nonNegNumber(finalResult.finalFloor, 0)
    );
    this._stats.general.totalPlaytimeSec += nonNegNumber(finalResult.durationSec, 0);
    this._emit();
    return true;
  }

  reset() {
    this._stats = createEmptyStatistics();
    this._currentChallengeFailed = false;
    this._emit();
  }

  serialize() {
    return this.getStats();
  }

  hydrate(raw) {
    const base = createEmptyStatistics();
    if (!raw || typeof raw !== 'object') {
      this._stats = base;
      return;
    }

    for (const section of ['general', 'combat', 'coding', 'collection']) {
      const src = raw[section] || {};
      for (const key of Object.keys(base[section])) {
        base[section][key] = nonNegNumber(src[key], 0);
      }
    }
    base.recordedRunIds = Array.isArray(raw.recordedRunIds)
      ? [...new Set(raw.recordedRunIds.filter((x) => typeof x === 'string'))].slice(-200)
      : [];

    this._stats = base;
    this._currentChallengeFailed = false;
    this._emit();
  }

  _emit() {
    if (this.eventBus) this.eventBus.emit('statistics:updated', this.getStats());
  }
}
