/**
 * DEBUG DUNGEON — Central Skill & Build Manager Facade (Phase 11)
 * Coordinates SkillDatabase, SkillPointManager, SkillUnlockManager, SkillTreeManager,
 * SkillResourceManager, SkillCooldownManager, PassiveSkillManager, SkillSynergyManager & BuildManager.
 * Persists skill progression in LocalStorage without duplicating PlayerProfile data.
 */

import { SkillDatabase } from './skill-database.js';
import { SkillPointManager } from './skill-point-manager.js';
import { SkillUnlockManager } from './skill-unlock-manager.js';
import { SkillTreeManager } from './skill-tree-manager.js';
import { SkillResourceManager } from './skill-resource-manager.js';
import { SkillCooldownManager } from './skill-cooldown-manager.js';
import { PassiveSkillManager } from './passive-skill-manager.js';
import { SkillSynergyManager } from './skill-synergy-manager.js';
import { ActiveSkillManager } from './active-skill-manager.js';
import { BuildManager } from './build-manager.js';

export const SKILLS_STORAGE_KEY = 'debug_dungeon_skills_v1';

export class SkillManager {
  constructor({ eventBus = null, storage = null, profileStore = null } = {}) {
    this.eventBus = eventBus;
    this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    this.profileStore = profileStore;

    this.database = new SkillDatabase();
    this.pointManager = new SkillPointManager({ startingPoints: 3, eventBus });
    this.unlockManager = new SkillUnlockManager({
      database: this.database,
      pointManager: this.pointManager,
      eventBus,
    });
    this.treeManager = new SkillTreeManager({
      database: this.database,
      unlockManager: this.unlockManager,
    });
    this.resourceManager = new SkillResourceManager();
    this.cooldownManager = new SkillCooldownManager();
    this.passiveManager = new PassiveSkillManager({
      database: this.database,
      unlockManager: this.unlockManager,
    });
    this.synergyManager = new SkillSynergyManager();
    this.activeSkillManager = new ActiveSkillManager({
      database: this.database,
      unlockManager: this.unlockManager,
      resourceManager: this.resourceManager,
      cooldownManager: this.cooldownManager,
      synergyManager: this.synergyManager,
    });
    this.buildManager = new BuildManager({
      database: this.database,
      unlockManager: this.unlockManager,
      eventBus,
    });

    this.loaded = false;
  }

  async loadData({ baseUrl = './data', readJson = null } = {}) {
    if (this.loaded) return true;
    await this.database.loadData({ baseUrl, readJson });
    const cfg = this.database.getBuildConfig();
    this.resourceManager.baseMaxEnergy = cfg.baseMaxEnergy || 50;
    this.resourceManager.baseRegenPerTurn = cfg.baseEnergyRegenPerTurn || 10;

    this._hydrateFromStorage(cfg.startingSkillPoints || 3);
    if (this.profileStore) {
      this.syncFromProfile(this.profileStore.getProfile());
    }

    this.loaded = true;
    return true;
  }

  getPlayerLevel() {
    return this.profileStore ? this.profileStore.getProfile().level || 1 : 1;
  }

  syncFromProfile(profile) {
    if (!profile) return 0;
    const cfg = this.database.getBuildConfig();
    const added = this.pointManager.syncFromPlayerLevel(profile.level || 1, cfg.skillPointsPerLevel || 1);
    if (added > 0) this._persist();
    return added;
  }

  unlockOrUpgradeSkill(skillId, { playerLevel = null, autoEquip = true, inCombat = false } = {}) {
    const lvl = playerLevel ?? this.getPlayerLevel();
    const res = this.unlockManager.unlockOrUpgrade(skillId, { playerLevel: lvl });
    if (res.success) {
      // Auto-equip newly unlocked rank-1 skill if build has an open slot & not in combat
      if (autoEquip && !inCombat && res.rank === 1) {
        const build = this.buildManager.getActiveBuild();
        const limits = this.buildManager.getLimits();
        if (res.skill.category === 'active' && build.activeSkillIds.length < limits.maxActive) {
          this.buildManager.configureActiveBuild({
            activeSkillIds: [...build.activeSkillIds, skillId],
            inCombat: false,
          });
        } else if (
          (res.skill.category === 'passive' || res.skill.category === 'utility') &&
          build.passiveSkillIds.length < limits.maxPassive
        ) {
          this.buildManager.configureActiveBuild({
            passiveSkillIds: [...build.passiveSkillIds, skillId],
            inCombat: false,
          });
        }
      }
      this._persist();
    }
    return res;
  }

  resetAllSkills({ inCombat = false } = {}) {
    if (inCombat) {
      return { success: false, reason: 'Cannot respec skills during active combat.' };
    }
    const res = this.unlockManager.resetAllSkills();
    this.buildManager.pruneLockedSkills();
    this._persist();
    return res;
  }

  getPassiveModifiers({ playerHp = 100, maxHp = 100, ownedRelicCount = 0 } = {}) {
    const build = this.buildManager.getActiveBuild();
    return this.passiveManager.computeModifiers(build.passiveSkillIds, {
      playerHp,
      maxHp,
      ownedRelicCount,
    });
  }

  startCombatSession({ playerHp = 100, maxHp = 100, ownedRelicCount = 0 } = {}) {
    const passiveMods = this.getPassiveModifiers({ playerHp, maxHp, ownedRelicCount });
    this.cooldownManager.resetCombatCooldowns();
    this.resourceManager.resetForCombat({
      maxEnergyBonus: passiveMods.maxEnergyBonus,
      regenBonus: passiveMods.energyRegenBonus,
    });
    return {
      energy: this.resourceManager.getState(),
      cooldowns: this.cooldownManager.getSnapshot(),
      activeBuild: this.buildManager.getActiveBuild(),
    };
  }

  endCombatTurn() {
    this.cooldownManager.tickTurn();
    this.resourceManager.regenerateTurn();
  }

  executeActiveSkill({
    skillId,
    player,
    monster,
    combatEnded = false,
    equipmentMods = null,
    relicMods = null,
    equippedSlots = null,
    ownedRelics = [],
    rng = Math.random,
  }) {
    const build = this.buildManager.getActiveBuild();
    const passiveMods = this.getPassiveModifiers({
      playerHp: player?.hp ?? 100,
      maxHp: player?.maxHp ?? 100,
      ownedRelicCount: ownedRelics.length,
    });

    return this.activeSkillManager.executeSkill({
      skillId,
      player,
      monster,
      combatEnded,
      equippedActiveIds: build.activeSkillIds,
      passiveMods,
      equipmentMods,
      relicMods,
      equippedSlots,
      ownedRelics,
      rng,
    });
  }

  getEquippedActiveSkills() {
    const build = this.buildManager.getActiveBuild();
    return build.activeSkillIds
      .map((id) => {
        const skill = this.database.getSkill(id);
        if (!skill) return null;
        return {
          ...skill,
          remainingCooldown: this.cooldownManager.getRemaining(id),
          isReady: this.cooldownManager.isReady(id) && this.resourceManager.hasEnergy(skill.energyCost || 0),
        };
      })
      .filter(Boolean);
  }

  persist() {
    this._persist();
  }

  _persist() {
    if (!this.storage) return;
    try {
      const payload = {
        schemaVersion: 1,
        points: this.pointManager.serialize(),
        ranks: this.unlockManager.serialize(),
        builds: this.buildManager.serialize(),
      };
      this.storage.setItem(SKILLS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors safely
    }
  }

  _hydrateFromStorage(defaultStartingPoints) {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(SKILLS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      this.pointManager.hydrate(parsed.points, defaultStartingPoints);
      this.unlockManager.hydrate(parsed.ranks);
      this.buildManager.hydrate(parsed.builds);
    } catch {
      // Recover safely to defaults
    }
  }
}
