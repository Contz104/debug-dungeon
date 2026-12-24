/**
 * DEBUG DUNGEON — Permanent Player Profile Store (Phase 09)
 * Reuses LocalStorage key debug_dungeon_profile_v1 with automatic v1->v2 migration.
 * Strictly separated from temporary RunState.
 */

import {
  PROFILE_SCHEMA_VERSION,
  PORTRAIT_IDS,
  createDefaultProfile,
  sanitizeProfile,
} from './profile-validator.js';

export const PROFILE_STORAGE_KEY = 'debug_dungeon_profile_v1';
export { PROFILE_SCHEMA_VERSION, PORTRAIT_IDS, createDefaultProfile, sanitizeProfile };
export const DEFAULT_PROFILE = Object.freeze(createDefaultProfile({ playerId: 'DD-PLR-DEFAULT' }));

export class PlayerProfileStore {
  constructor({ storage = null, eventBus = null } = {}) {
    this._storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    this._eventBus = eventBus;
    this._profile = this.load();
    this._persist();
  }

  load() {
    if (!this._storage) return createDefaultProfile();
    try {
      const raw = this._storage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) return createDefaultProfile();
      return sanitizeProfile(JSON.parse(raw));
    } catch {
      return createDefaultProfile();
    }
  }

  getProfile() {
    return {
      ...this._profile,
      completedMilestones: this._profile.completedMilestones.slice(),
      claimedMilestones: this._profile.claimedMilestones.slice(),
      unlockedContent: this._profile.unlockedContent.slice(),
      processedRunIds: this._profile.processedRunIds.slice(),
    };
  }

  update(partial) {
    this._profile = sanitizeProfile({ ...this._profile, ...partial });
    this._persist();
    if (this._eventBus) {
      this._eventBus.emit('profile:updated', this.getProfile());
    }
    return this.getProfile();
  }

  resetToDefault() {
    this._profile = createDefaultProfile();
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
