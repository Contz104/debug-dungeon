/**
 * DEBUG DUNGEON — Player Profile Persistence (Phase 03)
 * Stores player name, portrait choice, level, total runs, highest floor, and preferred coding mode.
 */

import { CODING_MODES } from '../core/config.js';

export const PROFILE_STORAGE_KEY = 'debug_dungeon_profile_v1';

export const PORTRAIT_IDS = Object.freeze([
  'arcane-knight',
  'shadow-coder',
  'gold-sentinel',
]);

export const DEFAULT_PROFILE = Object.freeze({
  schemaVersion: 1,
  name: 'Adventurer',
  portraitId: 'arcane-knight',
  level: 1,
  totalRuns: 0,
  highestFloor: 0,
  preferredCodingMode: CODING_MODES.APPRENTICE,
});

export function sanitizeProfile(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_PROFILE };
  }
  const cleanName = typeof raw.name === 'string' ? raw.name.trim().slice(0, 24) : '';
  return {
    schemaVersion: 1,
    name: cleanName || DEFAULT_PROFILE.name,
    portraitId: PORTRAIT_IDS.includes(raw.portraitId) ? raw.portraitId : DEFAULT_PROFILE.portraitId,
    level: Number.isInteger(raw.level) && raw.level >= 1 ? raw.level : DEFAULT_PROFILE.level,
    totalRuns: Number.isInteger(raw.totalRuns) && raw.totalRuns >= 0 ? raw.totalRuns : 0,
    highestFloor: Number.isInteger(raw.highestFloor) && raw.highestFloor >= 0 ? raw.highestFloor : 0,
    preferredCodingMode:
      raw.preferredCodingMode === CODING_MODES.VETERAN
        ? CODING_MODES.VETERAN
        : CODING_MODES.APPRENTICE,
  };
}

export class PlayerProfileStore {
  constructor({ storage = null, eventBus = null } = {}) {
    this._storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    this._eventBus = eventBus;
    this._profile = this.load();
  }

  load() {
    if (!this._storage) return { ...DEFAULT_PROFILE };
    try {
      const raw = this._storage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PROFILE };
      return sanitizeProfile(JSON.parse(raw));
    } catch {
      return { ...DEFAULT_PROFILE };
    }
  }

  getProfile() {
    return { ...this._profile };
  }

  update(partial) {
    this._profile = sanitizeProfile({ ...this._profile, ...partial });
    this._persist();
    if (this._eventBus) {
      this._eventBus.emit('profile:updated', this.getProfile());
    }
    return this.getProfile();
  }

  _persist() {
    if (!this._storage) return;
    try {
      this._storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(this._profile));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
}
