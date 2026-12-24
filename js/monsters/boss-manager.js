/**
 * DEBUG DUNGEON — Boss Manager (Phase 07)
 * Loads and constructs multi-phase Boss encounters cleanly.
 */

import { createMonsterCombatant } from '../combat/monster-combat.js';
import { initEnemyAbilityState } from './boss-abilities.js';
import { initializeBossPhases } from './boss-phases.js';

export class BossManager {
  constructor({ bosses = [] } = {}) {
    this._bosses = new Map();
    this.setBosses(bosses);
  }

  setBosses(list = []) {
    this._bosses = new Map();
    for (const boss of list) {
      if (boss?.id) {
        this._bosses.set(boss.id, { ...boss, tier: 'boss' });
      }
    }
  }

  getAllBosses() {
    return Array.from(this._bosses.values()).map((b) => ({ ...b }));
  }

  getBossById(id) {
    return this._bosses.get(id) || null;
  }

  createBossCombatant(idOrDef) {
    const def = typeof idOrDef === 'string' ? this._bosses.get(idOrDef) : idOrDef;
    if (!def) {
      throw new RangeError(`Unknown boss: "${idOrDef}".`);
    }

    const combatant = createMonsterCombatant(def);
    combatant.tier = 'boss';
    combatant.rarity = def.rarity || 'legendary';
    combatant.title = def.title || 'Dungeon Boss';
    combatant.lore = def.lore || '';
    combatant.threatLevel = def.threatLevel || 'EXTREME';
    combatant.abilityIds = Array.isArray(def.abilityIds) ? def.abilityIds.slice() : [];
    combatant.phases = Array.isArray(def.phases) ? def.phases.map((p) => ({ ...p })) : [];
    combatant.challengeDifficulties = Array.isArray(def.challengeDifficulties)
      ? def.challengeDifficulties.slice()
      : ['Normal', 'Hard'];
    combatant.exclusiveRelicId = def.exclusiveRelicId || null;
    combatant.rewardConfig = def.rewardConfig ? { ...def.rewardConfig } : { monsterRarity: 'boss', goldBonus: 50 };

    initEnemyAbilityState(combatant);
    initializeBossPhases(combatant);
    return combatant;
  }
}
