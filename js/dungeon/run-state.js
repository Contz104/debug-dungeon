/**
 * DEBUG DUNGEON — Central Run State Manager (Phase 08)
 * Strictly separated from permanent PlayerProfileStore so run resets never delete profile records.
 */

import { BASE_CHARACTER_STATS, CODING_MODES } from '../core/config.js';

export const RUN_LIFECYCLE = Object.freeze({
  IDLE: 'idle',
  ACTIVE: 'active',
  DEFEAT: 'defeat',
  ABANDONED: 'abandoned',
});

export class RunState {
  constructor() {
    this.reset();
  }

  start({ codingMode = CODING_MODES.VETERAN, seed = '', playerName = 'Adventurer' } = {}) {
    this.runId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    this.seed = String(seed);
    this.playerName = playerName;
    this.codingMode = codingMode === CODING_MODES.APPRENTICE ? CODING_MODES.APPRENTICE : CODING_MODES.VETERAN;
    this.currentFloor = 1;
    this.environment = null;
    this.playerHp = BASE_CHARACTER_STATS.hp;
    this.playerMaxHp = BASE_CHARACTER_STATS.maxHp;
    this.playerStats = {
      attack: BASE_CHARACTER_STATS.attack,
      defense: BASE_CHARACTER_STATS.defense,
      critChance: BASE_CHARACTER_STATS.critChance,
    };
    this.relics = [];
    this.items = [];
    this.gold = 0;
    this.encounterHistory = [];
    this.defeatedMonsters = 0;
    this.defeatedElites = 0;
    this.defeatedMiniBosses = 0;
    this.defeatedBosses = 0;
    this.challengesSolved = 0;
    this.runStatus = RUN_LIFECYCLE.ACTIVE;
    this.startedAt = new Date().toISOString();
    this.endedAt = null;
    this.finalResult = null;
    return this.getSnapshot();
  }

  recordHistory(entry) {
    this.encounterHistory.push({
      floor: this.currentFloor,
      timestamp: new Date().toISOString(),
      ...entry,
    });
    if (this.encounterHistory.length > 100) {
      this.encounterHistory.shift();
    }
  }

  syncLoot(rewardSnapshot) {
    if (!rewardSnapshot) return;
    this.gold = rewardSnapshot.gold || 0;
    this.relics = Array.isArray(rewardSnapshot.relics) ? rewardSnapshot.relics.slice() : [];
    this.items = Array.isArray(rewardSnapshot.items) ? rewardSnapshot.items.slice() : [];
    const bonusMaxHp = rewardSnapshot.modifiers?.maxHpBonus || 0;
    const expectedMax = BASE_CHARACTER_STATS.maxHp + bonusMaxHp;
    if (expectedMax !== this.playerMaxHp) {
      const delta = expectedMax - this.playerMaxHp;
      this.playerMaxHp = Math.max(1, expectedMax);
      if (delta > 0) {
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + delta);
      } else {
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp);
      }
    }
  }

  finalize(status = RUN_LIFECYCLE.DEFEAT) {
    this.runStatus = status;
    this.endedAt = new Date().toISOString();
    const durationSec = Math.max(
      0,
      Math.round((new Date(this.endedAt).getTime() - new Date(this.startedAt || this.endedAt).getTime()) / 1000)
    );
    this.finalResult = {
      runId: this.runId,
      seed: this.seed,
      status,
      codingMode: this.codingMode,
      finalFloor: this.currentFloor,
      defeatedMonsters: this.defeatedMonsters,
      defeatedElites: this.defeatedElites,
      defeatedMiniBosses: this.defeatedMiniBosses,
      defeatedBosses: this.defeatedBosses,
      challengesSolved: this.challengesSolved,
      goldCollected: this.gold,
      relicsCount: this.relics.length,
      itemsCount: this.items.reduce((sum, i) => sum + (i.quantity || 1), 0),
      alreadyCountedRun: true,
      durationSec,
      startedAt: this.startedAt,
      endedAt: this.endedAt,
    };
    return this.finalResult;
  }

  reset() {
    this.runId = null;
    this.seed = '';
    this.playerName = 'Adventurer';
    this.codingMode = CODING_MODES.VETERAN;
    this.currentFloor = 0;
    this.environment = null;
    this.playerHp = BASE_CHARACTER_STATS.hp;
    this.playerMaxHp = BASE_CHARACTER_STATS.maxHp;
    this.playerStats = {
      attack: BASE_CHARACTER_STATS.attack,
      defense: BASE_CHARACTER_STATS.defense,
      critChance: BASE_CHARACTER_STATS.critChance,
    };
    this.relics = [];
    this.items = [];
    this.gold = 0;
    this.encounterHistory = [];
    this.defeatedMonsters = 0;
    this.defeatedElites = 0;
    this.defeatedMiniBosses = 0;
    this.defeatedBosses = 0;
    this.challengesSolved = 0;
    this.runStatus = RUN_LIFECYCLE.IDLE;
    this.startedAt = null;
    this.endedAt = null;
    this.finalResult = null;
  }

  getSnapshot() {
    return {
      runId: this.runId,
      seed: this.seed,
      playerName: this.playerName,
      codingMode: this.codingMode,
      currentFloor: this.currentFloor,
      environment: this.environment ? { ...this.environment } : null,
      playerHp: this.playerHp,
      playerMaxHp: this.playerMaxHp,
      playerStats: { ...this.playerStats },
      relics: this.relics.slice(),
      items: this.items.slice(),
      gold: this.gold,
      encounterHistory: this.encounterHistory.slice(),
      defeatedMonsters: this.defeatedMonsters,
      defeatedElites: this.defeatedElites,
      defeatedMiniBosses: this.defeatedMiniBosses,
      defeatedBosses: this.defeatedBosses,
      challengesSolved: this.challengesSolved,
      runStatus: this.runStatus,
      startedAt: this.startedAt,
      endedAt: this.endedAt,
      finalResult: this.finalResult ? { ...this.finalResult } : null,
    };
  }
}
