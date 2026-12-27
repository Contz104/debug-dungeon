/**
 * DEBUG DUNGEON — Multi-Slot Save Manager, Backup Export & Recovery (Phase 14)
 * Coordinates 3 isolated save slots, active run checkpoints, permanent progression,
 * statistics, run history, Codex discoveries, settings, and validated JSON backup export/import.
 */

import { createDefaultProfile, sanitizeProfile } from '../progression/profile-validator.js';
import {
  SAVE_FORMAT_ID,
  SAVE_FORMAT_VERSION,
  SAVE_SLOTS_STORAGE_KEY,
  SAVE_SLOT_IDS,
  parseAndValidateBackupJson,
  validateActiveRunSnapshot,
} from './save-schema.js';
import { RunSaveManager } from './run-save-manager.js';

export class SaveManager {
  constructor({
    storage = null,
    eventBus = null,
    profileStore,
    settingsManager,
    skillManager = null,
    statisticsManager,
    runHistoryManager,
    codexManager,
    tutorialManager = null,
    runManager = null,
    rewardManager = null,
    inventoryManager = null,
    equipmentManager = null,
    consumableManager = null,
  }) {
    this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    this.eventBus = eventBus;

    this.profileStore = profileStore;
    this.settingsManager = settingsManager;
    this.skillManager = skillManager;
    this.statisticsManager = statisticsManager;
    this.runHistoryManager = runHistoryManager;
    this.codexManager = codexManager;
    this.tutorialManager = tutorialManager;

    this.runManager = runManager;
    this.rewardManager = rewardManager;
    this.inventoryManager = inventoryManager;
    this.equipmentManager = equipmentManager;
    this.consumableManager = consumableManager;

    this.runSaveManager = new RunSaveManager();
    this._store = this._loadStore();
  }

  _createEmptyStore() {
    return {
      saveVersion: SAVE_FORMAT_VERSION,
      activeSlotId: 'slot-1',
      slots: {
        'slot-1': null,
        'slot-2': null,
        'slot-3': null,
      },
    };
  }

  _loadStore() {
    if (!this.storage) return this._createEmptyStore();
    try {
      const raw = this.storage.getItem(SAVE_SLOTS_STORAGE_KEY);
      if (!raw) return this._createEmptyStore();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.slots) {
        return this._createEmptyStore();
      }
      const clean = this._createEmptyStore();
      clean.activeSlotId = SAVE_SLOT_IDS.includes(parsed.activeSlotId) ? parsed.activeSlotId : 'slot-1';
      for (const id of SAVE_SLOT_IDS) {
        clean.slots[id] = parsed.slots[id] && typeof parsed.slots[id] === 'object' ? parsed.slots[id] : null;
      }
      return clean;
    } catch {
      return this._createEmptyStore();
    }
  }

  _persistStore() {
    if (!this.storage) return;
    try {
      this.storage.setItem(SAVE_SLOTS_STORAGE_KEY, JSON.stringify(this._store));
    } catch {
      // Ignore quota errors gracefully
    }
  }

  /**
   * Ensures active slot is initialized (bootstrapping from existing Phase 09 profile if slot-1 is empty).
   */
  initializeActiveSlot() {
    const activeId = this._store.activeSlotId;
    if (!this._store.slots[activeId]) {
      this.saveCurrentSlot({ includeActiveRun: false });
    } else {
      this.loadSlot(activeId);
    }
  }

  getActiveSlotId() {
    return this._store.activeSlotId;
  }

  getSlotSummaries() {
    return SAVE_SLOT_IDS.map((slotId) => {
      const data = this._store.slots[slotId];
      if (!data) {
        return {
          slotId,
          occupied: false,
          isActive: slotId === this._store.activeSlotId,
          name: 'Empty Slot',
          level: 0,
          highestFloor: 0,
          totalRuns: 0,
          codexShards: 0,
          hasActiveRun: false,
          activeRunFloor: 0,
          lastPlayedAt: null,
        };
      }
      const hasRun = Boolean(data.activeRun && validateActiveRunSnapshot(data.activeRun).valid);
      return {
        slotId,
        occupied: true,
        isActive: slotId === this._store.activeSlotId,
        name: data.profile?.name || 'Adventurer',
        level: data.profile?.level || 1,
        highestFloor: data.profile?.highestFloor || 0,
        totalRuns: data.profile?.totalRuns || 0,
        codexShards: data.profile?.codexShards || 0,
        hasActiveRun: hasRun,
        activeRunFloor: hasRun ? data.activeRun.run.currentFloor : 0,
        lastPlayedAt: data.lastPlayedAt || null,
      };
    });
  }

  hasContinueableRun(slotId = this._store.activeSlotId) {
    const slot = this._store.slots[slotId];
    return Boolean(slot?.activeRun && validateActiveRunSnapshot(slot.activeRun).valid);
  }

  getSavedRunPreview(slotId = this._store.activeSlotId) {
    const slot = this._store.slots[slotId];
    if (!slot?.activeRun || !validateActiveRunSnapshot(slot.activeRun).valid) return null;
    return {
      floor: slot.activeRun.run.currentFloor,
      codingMode: slot.activeRun.run.codingMode,
      seed: slot.activeRun.run.seed,
      playerHp: slot.activeRun.run.playerHp,
      playerMaxHp: slot.activeRun.run.playerMaxHp,
      savedAt: slot.activeRun.savedAt,
    };
  }

  /**
   * Creates a brand-new profile in an empty slot (refuses accidental overwrite of occupied slots).
   */
  createNewProfile(slotId, displayName = 'Adventurer', { overwrite = false } = {}) {
    if (!SAVE_SLOT_IDS.includes(slotId)) {
      return { success: false, reason: `Invalid save slot "${slotId}".` };
    }
    if (this._store.slots[slotId] && !overwrite) {
      return { success: false, reason: `Slot ${slotId} already contains a saved profile. Delete it first.` };
    }

    const cleanName = String(displayName || 'Adventurer').trim().slice(0, 24) || 'Adventurer';
    const freshProfile = sanitizeProfile({ ...createDefaultProfile(), name: cleanName });

    this._store.slots[slotId] = {
      saveVersion: SAVE_FORMAT_VERSION,
      lastPlayedAt: new Date().toISOString(),
      profile: freshProfile,
      skills: null,
      settings: this.settingsManager?.getSettings() || null,
      statistics: null,
      runHistory: [],
      codex: null,
      tutorial: this.tutorialManager ? this.tutorialManager.serialize() : null,
      activeRun: null,
    };
    this._store.activeSlotId = slotId;
    this._persistStore();
    this.loadSlot(slotId);
    this._emit('save:slots-changed');
    return { success: true, slotId, profile: freshProfile };
  }

  /**
   * Saves all permanent state (Profile, Skills, Settings, Statistics, Run History, Codex)
   * and optionally captures the active temporary run checkpoint into its separate `activeRun` field.
   */
  saveCurrentSlot({ includeActiveRun = true } = {}) {
    const slotId = this._store.activeSlotId;
    const prevSlot = this._store.slots[slotId];

    let activeRunSnap = prevSlot?.activeRun || null;
    if (includeActiveRun && this.runManager) {
      const captured = this.runSaveManager.captureActiveRun({
        runManager: this.runManager,
        rewardManager: this.rewardManager,
        inventoryManager: this.inventoryManager,
        equipmentManager: this.equipmentManager,
        consumableManager: this.consumableManager,
        skillManager: this.skillManager,
      });
      activeRunSnap = captured;
    }

    this._store.slots[slotId] = {
      saveVersion: SAVE_FORMAT_VERSION,
      lastPlayedAt: new Date().toISOString(),
      profile: this.profileStore.getProfile(),
      skills: this.skillManager
        ? {
            points: this.skillManager.pointManager.serialize(),
            ranks: this.skillManager.unlockManager.serialize(),
            builds: this.skillManager.buildManager.serialize(),
          }
        : null,
      settings: this.settingsManager ? this.settingsManager.getSettings() : null,
      statistics: this.statisticsManager ? this.statisticsManager.serialize() : null,
      runHistory: this.runHistoryManager ? this.runHistoryManager.serialize() : [],
      codex: this.codexManager ? this.codexManager.serialize() : null,
      tutorial: this.tutorialManager ? this.tutorialManager.serialize() : null,
      activeRun: activeRunSnap,
    };

    this._persistStore();
    this._emit('save:saved', { slotId, hasActiveRun: Boolean(activeRunSnap) });
    return { success: true, slotId, hasActiveRun: Boolean(activeRunSnap) };
  }

  clearActiveRunCheckpoint(slotId = this._store.activeSlotId) {
    const slot = this._store.slots[slotId];
    if (!slot) return;
    slot.activeRun = null;
    slot.lastPlayedAt = new Date().toISOString();
    this._persistStore();
    this._emit('save:slots-changed');
  }

  /**
   * Loads a save slot into all permanent managers without overwriting other slots.
   */
  loadSlot(slotId) {
    if (!SAVE_SLOT_IDS.includes(slotId)) {
      return { success: false, reason: `Unknown save slot "${slotId}".` };
    }
    const slot = this._store.slots[slotId];
    if (!slot) {
      return { success: false, reason: `Slot "${slotId}" is empty.` };
    }

    this._store.activeSlotId = slotId;

    // 1. Hydrate Permanent Player Profile
    const cleanProfile = sanitizeProfile(slot.profile);
    this.profileStore._profile = cleanProfile;
    this.profileStore._persist();
    if (this.eventBus) this.eventBus.emit('profile:updated', this.profileStore.getProfile());

    // 2. Hydrate Settings
    if (this.settingsManager && slot.settings) {
      this.settingsManager.update(slot.settings);
    }

    // 3. Hydrate Skills & Builds
    if (this.skillManager) {
      const startingSp = this.skillManager.database.getBuildConfig().startingSkillPoints || 3;
      if (slot.skills) {
        this.skillManager.pointManager.hydrate(slot.skills.points, startingSp);
        this.skillManager.unlockManager.hydrate(slot.skills.ranks);
        this.skillManager.buildManager.hydrate(slot.skills.builds);
      } else {
        this.skillManager.pointManager.hydrate({ totalEarned: startingSp, spent: 0, claimedSources: ['starter-grant'] }, startingSp);
        this.skillManager.unlockManager.hydrate({});
        this.skillManager.buildManager.pruneLockedSkills();
      }
      this.skillManager.syncFromProfile(cleanProfile);
      this.skillManager.persist();
    }

    // 4. Hydrate Statistics, Run History, Codex & Tutorial state
    this.statisticsManager?.hydrate(slot.statistics);
    this.runHistoryManager?.hydrate(slot.runHistory);
    this.codexManager?.hydrate(slot.codex);
    this.tutorialManager?.hydrate(slot.tutorial);

    this._persistStore();
    this._emit('save:loaded', {
      slotId,
      profile: cleanProfile,
      hasActiveRun: this.hasContinueableRun(slotId),
    });

    return {
      success: true,
      slotId,
      profile: cleanProfile,
      hasActiveRun: this.hasContinueableRun(slotId),
    };
  }

  /**
   * Restores the saved active run from the active slot into live gameplay systems.
   */
  continueSavedRun(slotId = this._store.activeSlotId) {
    const slot = this._store.slots[slotId];
    if (!slot?.activeRun) {
      return { restored: false, reason: 'No active saved run available in this slot.' };
    }
    if (slotId !== this._store.activeSlotId) {
      this.loadSlot(slotId);
    }
    return this.runSaveManager.restoreActiveRun(slot.activeRun, {
      runManager: this.runManager,
      rewardManager: this.rewardManager,
      inventoryManager: this.inventoryManager,
      equipmentManager: this.equipmentManager,
      consumableManager: this.consumableManager,
      skillManager: this.skillManager,
    });
  }

  renameSlot(slotId, newName) {
    const slot = this._store.slots[slotId];
    if (!slot) return { success: false, reason: `Slot "${slotId}" is empty.` };
    const clean = String(newName || '').trim().slice(0, 24);
    if (!clean) return { success: false, reason: 'Profile name cannot be empty.' };

    slot.profile.name = clean;
    slot.lastPlayedAt = new Date().toISOString();
    if (slotId === this._store.activeSlotId) {
      this.profileStore.update({ name: clean });
    }
    this._persistStore();
    this._emit('save:slots-changed');
    return { success: true, slotId, name: clean };
  }

  deleteSlot(slotId, { confirmed = false } = {}) {
    if (!SAVE_SLOT_IDS.includes(slotId)) {
      return { success: false, reason: `Unknown save slot "${slotId}".` };
    }
    if (!confirmed) {
      return { success: false, reason: 'Deletion requires explicit confirmation.' };
    }
    if (!this._store.slots[slotId]) {
      return { success: false, reason: `Slot "${slotId}" is already empty.` };
    }

    this._store.slots[slotId] = null;

    // If deleted active slot, switch cleanly to another occupied slot or recreate a clean default profile in slot-1
    if (this._store.activeSlotId === slotId) {
      const otherOccupied = SAVE_SLOT_IDS.find((id) => Boolean(this._store.slots[id]));
      if (otherOccupied) {
        this.loadSlot(otherOccupied);
      } else {
        this.profileStore.resetToDefault();
        this.statisticsManager?.reset();
        this.runHistoryManager?.reset();
        this.codexManager?.reset();
        this.tutorialManager?.reset();
        this.skillManager?.resetAllSkills({ inCombat: false });
        this._store.activeSlotId = slotId;
      }
    }

    this._persistStore();
    this._emit('save:slots-changed');
    return { success: true, deletedSlotId: slotId };
  }

  /**
   * Exports a versioned JSON backup for the specified (or active) save slot.
   */
  exportSaveJson(slotId = this._store.activeSlotId) {
    if (slotId === this._store.activeSlotId) {
      this.saveCurrentSlot({ includeActiveRun: true });
    }
    const slot = this._store.slots[slotId];
    if (!slot) {
      return { ok: false, reason: `Slot "${slotId}" is empty; nothing to export.`, json: null };
    }
    const wrapper = {
      format: SAVE_FORMAT_ID,
      saveVersion: SAVE_FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      slotId,
      slotData: slot,
    };
    return { ok: true, json: JSON.stringify(wrapper, null, 2), wrapper };
  }

  /**
   * Safely validates, migrates, and imports a JSON backup into targetSlotId.
   * Rejects malformed JSON, incompatible versions, and invalid payloads without throwing.
   */
  importSaveJson(jsonString, targetSlotId = this._store.activeSlotId) {
    if (!SAVE_SLOT_IDS.includes(targetSlotId)) {
      return { success: false, reason: `Invalid target slot "${targetSlotId}".` };
    }
    const check = parseAndValidateBackupJson(jsonString);
    if (!check.ok) {
      return {
        success: false,
        incompatibleVersion: Boolean(check.incompatibleVersion),
        reason: check.reason,
      };
    }

    this._store.slots[targetSlotId] = check.migrated;
    this._persistStore();

    if (targetSlotId === this._store.activeSlotId) {
      this.loadSlot(targetSlotId);
    }

    this._emit('save:slots-changed');
    return {
      success: true,
      slotId: targetSlotId,
      migratedFromVersion: check.migratedFromVersion,
      profileName: check.migrated.profile.name,
      hasActiveRun: Boolean(check.migrated.activeRun),
    };
  }

  _emit(name, payload = {}) {
    if (this.eventBus) this.eventBus.emit(name, payload);
  }
}
