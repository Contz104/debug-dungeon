/**
 * DEBUG DUNGEON — Player Build Preset Manager (Phase 11)
 * Manages multiple named build presets (active & passive skill IDs only — zero duplicated profile data).
 * Prevents invalid builds and blocks build switching during active combat.
 */

export class BuildManager {
  constructor({ database, unlockManager, eventBus = null }) {
    this.database = database;
    this.unlockManager = unlockManager;
    this.eventBus = eventBus;

    this._presets = [
      {
        id: 'build-default',
        name: 'Balanced Adventurer',
        activeSkillIds: [],
        passiveSkillIds: [],
      },
    ];
    this._activePresetId = 'build-default';
  }

  getLimits() {
    const cfg = this.database.getBuildConfig();
    return {
      maxActive: cfg.maxEquippedActiveSkills || 4,
      maxPassive: cfg.maxEquippedPassiveSkills || 6,
      maxPresets: cfg.maxBuildPresets || 6,
    };
  }

  getAllPresets() {
    return this._presets.map((p) => ({
      ...p,
      activeSkillIds: p.activeSkillIds.slice(),
      passiveSkillIds: p.passiveSkillIds.slice(),
      isActive: p.id === this._activePresetId,
    }));
  }

  getActiveBuild() {
    const found = this._presets.find((p) => p.id === this._activePresetId) || this._presets[0];
    return {
      ...found,
      activeSkillIds: found.activeSkillIds.slice(),
      passiveSkillIds: found.passiveSkillIds.slice(),
    };
  }

  validateBuildConfig({ activeSkillIds = [], passiveSkillIds = [] }) {
    const { maxActive, maxPassive } = this.getLimits();
    if (!Array.isArray(activeSkillIds) || !Array.isArray(passiveSkillIds)) {
      return { valid: false, reason: 'Skill lists must be arrays.' };
    }
    if (activeSkillIds.length > maxActive) {
      return { valid: false, reason: `Cannot equip more than ${maxActive} Active Skills.` };
    }
    if (passiveSkillIds.length > maxPassive) {
      return { valid: false, reason: `Cannot equip more than ${maxPassive} Passive/Utility Skills.` };
    }

    const seenAct = new Set();
    for (const id of activeSkillIds) {
      if (seenAct.has(id)) return { valid: false, reason: `Duplicate active skill "${id}".` };
      seenAct.add(id);
      const skill = this.database.getSkill(id);
      if (!skill || skill.category !== 'active') {
        return { valid: false, reason: `"${id}" is not a valid Active Skill.` };
      }
      if (!this.unlockManager.isUnlocked(id)) {
        return { valid: false, reason: `Skill "${skill.name}" must be unlocked before equipping.` };
      }
    }

    const seenPas = new Set();
    for (const id of passiveSkillIds) {
      if (seenPas.has(id)) return { valid: false, reason: `Duplicate passive skill "${id}".` };
      seenPas.add(id);
      const skill = this.database.getSkill(id);
      if (!skill || (skill.category !== 'passive' && skill.category !== 'utility')) {
        return { valid: false, reason: `"${id}" is not a valid Passive/Utility Skill.` };
      }
      if (!this.unlockManager.isUnlocked(id)) {
        return { valid: false, reason: `Skill "${skill.name}" must be unlocked before equipping.` };
      }
    }

    return { valid: true, reason: null };
  }

  createPreset(name, { activeSkillIds = [], passiveSkillIds = [] } = {}) {
    const { maxPresets } = this.getLimits();
    if (this._presets.length >= maxPresets) {
      return { success: false, reason: `Maximum of ${maxPresets} build presets reached.` };
    }
    const cleanName = String(name || '').trim().slice(0, 28);
    if (!cleanName) {
      return { success: false, reason: 'Build preset name cannot be empty.' };
    }
    const validation = this.validateBuildConfig({ activeSkillIds, passiveSkillIds });
    if (!validation.valid) {
      return { success: false, reason: validation.reason };
    }

    const preset = {
      id: `build-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      activeSkillIds: activeSkillIds.slice(),
      passiveSkillIds: passiveSkillIds.slice(),
    };
    this._presets.push(preset);
    this._emit('builds:changed');
    return { success: true, preset: { ...preset } };
  }

  renamePreset(presetId, newName) {
    const target = this._presets.find((p) => p.id === presetId);
    if (!target) return { success: false, reason: `Build preset "${presetId}" not found.` };
    const cleanName = String(newName || '').trim().slice(0, 28);
    if (!cleanName) return { success: false, reason: 'Build preset name cannot be empty.' };
    target.name = cleanName;
    this._emit('builds:changed');
    return { success: true, preset: { ...target } };
  }

  deletePreset(presetId, { inCombat = false } = {}) {
    if (inCombat) return { success: false, reason: 'Cannot delete build presets during active combat.' };
    if (this._presets.length <= 1) return { success: false, reason: 'Must keep at least one build preset.' };
    const idx = this._presets.findIndex((p) => p.id === presetId);
    if (idx === -1) return { success: false, reason: `Build preset "${presetId}" not found.` };

    this._presets.splice(idx, 1);
    if (this._activePresetId === presetId) {
      this._activePresetId = this._presets[0].id;
    }
    this._emit('builds:changed');
    return { success: true };
  }

  switchPreset(presetId, { inCombat = false } = {}) {
    if (inCombat) {
      return { success: false, reason: 'Cannot switch build presets during active combat.' };
    }
    const target = this._presets.find((p) => p.id === presetId);
    if (!target) return { success: false, reason: `Unknown build preset "${presetId}".` };

    this._activePresetId = target.id;
    this._emit('builds:changed');
    return { success: true, activeBuild: this.getActiveBuild() };
  }

  configureActiveBuild({ activeSkillIds, passiveSkillIds, inCombat = false } = {}) {
    if (inCombat) {
      return { success: false, reason: 'Cannot modify equipped build skills during active combat.' };
    }
    const active = this._presets.find((p) => p.id === this._activePresetId) || this._presets[0];
    const nextActive = activeSkillIds !== undefined ? activeSkillIds : active.activeSkillIds;
    const nextPassive = passiveSkillIds !== undefined ? passiveSkillIds : active.passiveSkillIds;

    const validation = this.validateBuildConfig({
      activeSkillIds: nextActive,
      passiveSkillIds: nextPassive,
    });
    if (!validation.valid) {
      return { success: false, reason: validation.reason };
    }

    active.activeSkillIds = nextActive.slice();
    active.passiveSkillIds = nextPassive.slice();
    this._emit('builds:changed');
    return { success: true, activeBuild: this.getActiveBuild() };
  }

  toggleSkillInActiveBuild(skillId, { inCombat = false } = {}) {
    if (inCombat) {
      return { success: false, reason: 'Cannot change equipped skills during active combat.' };
    }
    const skill = this.database.getSkill(skillId);
    if (!skill) return { success: false, reason: `Unknown skill "${skillId}".` };

    const build = this.getActiveBuild();
    if (skill.category === 'active') {
      const exists = build.activeSkillIds.includes(skillId);
      const next = exists
        ? build.activeSkillIds.filter((id) => id !== skillId)
        : [...build.activeSkillIds, skillId];
      return this.configureActiveBuild({ activeSkillIds: next, inCombat });
    }

    const exists = build.passiveSkillIds.includes(skillId);
    const next = exists
      ? build.passiveSkillIds.filter((id) => id !== skillId)
      : [...build.passiveSkillIds, skillId];
    return this.configureActiveBuild({ passiveSkillIds: next, inCombat });
  }

  /**
   * Prunes any skills that were locked after a full respec so every preset stays valid.
   */
  pruneLockedSkills() {
    for (const p of this._presets) {
      p.activeSkillIds = p.activeSkillIds.filter((id) => this.unlockManager.isUnlocked(id));
      p.passiveSkillIds = p.passiveSkillIds.filter((id) => this.unlockManager.isUnlocked(id));
    }
    this._emit('builds:changed');
  }

  serialize() {
    return {
      activePresetId: this._activePresetId,
      presets: this._presets.map((p) => ({
        id: p.id,
        name: p.name,
        activeSkillIds: p.activeSkillIds.slice(),
        passiveSkillIds: p.passiveSkillIds.slice(),
      })),
    };
  }

  hydrate(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.presets) || raw.presets.length === 0) {
      return;
    }
    const cleaned = [];
    for (const p of raw.presets) {
      if (!p || typeof p.id !== 'string' || typeof p.name !== 'string') continue;
      cleaned.push({
        id: p.id,
        name: p.name.trim().slice(0, 28) || 'Custom Build',
        activeSkillIds: Array.isArray(p.activeSkillIds) ? p.activeSkillIds.filter((id) => this.unlockManager.isUnlocked(id)) : [],
        passiveSkillIds: Array.isArray(p.passiveSkillIds) ? p.passiveSkillIds.filter((id) => this.unlockManager.isUnlocked(id)) : [],
      });
    }
    if (cleaned.length > 0) {
      this._presets = cleaned;
      this._activePresetId = cleaned.some((p) => p.id === raw.activePresetId)
        ? raw.activePresetId
        : cleaned[0].id;
    }
  }

  _emit(name) {
    if (this.eventBus) this.eventBus.emit(name, this.getActiveBuild());
  }
}
