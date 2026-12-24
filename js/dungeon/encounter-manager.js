/**
 * DEBUG DUNGEON — Encounter Lifecycle Manager (Phase 08)
 * Tracks active encounter state to prevent skipping floors or double-resolving encounters.
 */

export const ENCOUNTER_STATUS = Object.freeze({
  NONE: 'none',
  READY: 'ready',
  IN_PROGRESS: 'in_progress',
  AWAITING_REWARD: 'awaiting_reward',
  RESOLVED: 'resolved',
});

export class EncounterManager {
  constructor() {
    this.currentEncounter = null;
    this.status = ENCOUNTER_STATUS.NONE;
  }

  loadEncounter(encounter) {
    if (!encounter || !encounter.encounterId) {
      throw new TypeError('EncounterManager.loadEncounter requires a valid encounter.');
    }
    this.currentEncounter = encounter;
    this.status = ENCOUNTER_STATUS.READY;
    return this.currentEncounter;
  }

  startEncounter() {
    if (!this.currentEncounter || this.status !== ENCOUNTER_STATUS.READY) {
      return { ok: false, reason: 'No ready encounter to start.' };
    }
    this.status = ENCOUNTER_STATUS.IN_PROGRESS;
    return { ok: true, encounter: this.currentEncounter };
  }

  markAwaitingReward() {
    if (this.status === ENCOUNTER_STATUS.IN_PROGRESS || this.status === ENCOUNTER_STATUS.READY) {
      this.status = ENCOUNTER_STATUS.AWAITING_REWARD;
    }
  }

  markResolved() {
    this.status = ENCOUNTER_STATUS.RESOLVED;
  }

  isResolved() {
    return this.status === ENCOUNTER_STATUS.RESOLVED;
  }

  reset() {
    this.currentEncounter = null;
    this.status = ENCOUNTER_STATUS.NONE;
  }

  getState() {
    return {
      encounter: this.currentEncounter,
      status: this.status,
    };
  }
}
