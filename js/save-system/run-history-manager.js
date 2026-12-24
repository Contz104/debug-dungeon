/**
 * DEBUG DUNGEON — Lightweight Run History Manager (Phase 14)
 * Records completed dungeon runs, prevents duplicate runIds, and computes best-run comparisons.
 */

import { nonNegNumber } from './save-schema.js';

export const MAX_RUN_HISTORY = 50;

export class RunHistoryManager {
  constructor({ eventBus = null } = {}) {
    this.eventBus = eventBus;
    this._entries = [];
  }

  recordRun(finalResult) {
    if (!finalResult || typeof finalResult.runId !== 'string' || !finalResult.runId.trim()) {
      return { recorded: false, reason: 'Invalid run result.' };
    }
    if (this._entries.some((e) => e.runId === finalResult.runId)) {
      return { recorded: false, duplicate: true, reason: 'Run already exists in history.' };
    }

    const entry = {
      runId: finalResult.runId,
      startedAt: finalResult.startedAt || new Date().toISOString(),
      endedAt: finalResult.endedAt || new Date().toISOString(),
      durationSec: nonNegNumber(finalResult.durationSec, 0),
      finalFloor: nonNegNumber(finalResult.finalFloor, 1),
      monstersDefeated: nonNegNumber(finalResult.defeatedMonsters, 0),
      bossesDefeated: nonNegNumber(finalResult.defeatedBosses, 0),
      challengesCompleted: nonNegNumber(finalResult.challengesSolved, 0),
      goldCollected: nonNegNumber(finalResult.goldCollected, 0),
      relicsCount: nonNegNumber(finalResult.relicsCount, 0),
      itemsCount: nonNegNumber(finalResult.itemsCount, 0),
      totalRewardsCollected:
        nonNegNumber(finalResult.relicsCount, 0) + nonNegNumber(finalResult.itemsCount, 0),
      codingMode: finalResult.codingMode === 'apprentice' ? 'apprentice' : 'veteran',
      outcome: String(finalResult.status || 'defeat'),
      seed: String(finalResult.seed || ''),
    };

    this._entries.unshift(entry);
    if (this._entries.length > MAX_RUN_HISTORY) {
      this._entries.length = MAX_RUN_HISTORY;
    }

    this._emit();
    return { recorded: true, entry: { ...entry } };
  }

  getHistory() {
    return this._entries.map((e) => ({ ...e }));
  }

  getRunById(runId) {
    const found = this._entries.find((e) => e.runId === runId);
    return found ? { ...found } : null;
  }

  getBestRun() {
    if (this._entries.length === 0) return null;
    let best = this._entries[0];
    for (const e of this._entries) {
      if (
        e.finalFloor > best.finalFloor ||
        (e.finalFloor === best.finalFloor && e.monstersDefeated > best.monstersDefeated)
      ) {
        best = e;
      }
    }
    return { ...best };
  }

  getPersonalRecords() {
    const best = this.getBestRun();
    return {
      totalRecordedRuns: this._entries.length,
      bestFloor: best ? best.finalFloor : 0,
      mostMonstersInRun: this._entries.reduce((m, e) => Math.max(m, e.monstersDefeated), 0),
      mostBossesInRun: this._entries.reduce((m, e) => Math.max(m, e.bossesDefeated), 0),
      mostChallengesInRun: this._entries.reduce((m, e) => Math.max(m, e.challengesCompleted), 0),
      bestRun: best,
    };
  }

  reset() {
    this._entries = [];
    this._emit();
  }

  serialize() {
    return this.getHistory();
  }

  hydrate(rawList) {
    this._entries = [];
    if (!Array.isArray(rawList)) {
      this._emit();
      return;
    }
    const seen = new Set();
    for (const raw of rawList.slice(0, MAX_RUN_HISTORY)) {
      if (!raw || typeof raw.runId !== 'string' || seen.has(raw.runId)) continue;
      seen.add(raw.runId);
      this._entries.push({
        runId: raw.runId,
        startedAt: typeof raw.startedAt === 'string' ? raw.startedAt : new Date().toISOString(),
        endedAt: typeof raw.endedAt === 'string' ? raw.endedAt : new Date().toISOString(),
        durationSec: nonNegNumber(raw.durationSec, 0),
        finalFloor: nonNegNumber(raw.finalFloor, 1),
        monstersDefeated: nonNegNumber(raw.monstersDefeated, 0),
        bossesDefeated: nonNegNumber(raw.bossesDefeated, 0),
        challengesCompleted: nonNegNumber(raw.challengesCompleted, 0),
        goldCollected: nonNegNumber(raw.goldCollected, 0),
        relicsCount: nonNegNumber(raw.relicsCount, 0),
        itemsCount: nonNegNumber(raw.itemsCount, 0),
        totalRewardsCollected: nonNegNumber(raw.totalRewardsCollected, 0),
        codingMode: raw.codingMode === 'apprentice' ? 'apprentice' : 'veteran',
        outcome: String(raw.outcome || 'defeat'),
        seed: String(raw.seed || ''),
      });
    }
    this._emit();
  }

  _emit() {
    if (this.eventBus) this.eventBus.emit('history:updated', this.getHistory());
  }
}
