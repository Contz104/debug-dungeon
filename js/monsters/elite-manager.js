/**
 * DEBUG DUNGEON — Elite Monster & Mini Boss Manager (Phase 07)
 */

import { createMonsterCombatant } from '../combat/monster-combat.js';
import { initEnemyAbilityState } from './boss-abilities.js';

export class EliteManager {
  constructor({ elites = [], miniBosses = [] } = {}) {
    this._elites = new Map();
    this._miniBosses = new Map();
    this.setElites(elites);
    this.setMiniBosses(miniBosses);
  }

  setElites(list = []) {
    this._elites = new Map();
    for (const item of list) {
      if (item?.id) this._elites.set(item.id, { ...item, tier: 'elite' });
    }
  }

  setMiniBosses(list = []) {
    this._miniBosses = new Map();
    for (const item of list) {
      if (item?.id) this._miniBosses.set(item.id, { ...item, tier: 'miniboss' });
    }
  }

  getAllElites() {
    return Array.from(this._elites.values()).map((e) => ({ ...e }));
  }

  getAllMiniBosses() {
    return Array.from(this._miniBosses.values()).map((m) => ({ ...m }));
  }

  getEliteById(id) {
    return this._elites.get(id) || null;
  }

  getMiniBossById(id) {
    return this._miniBosses.get(id) || null;
  }

  createCombatant(idOrDef) {
    const def =
      typeof idOrDef === 'string'
        ? this._elites.get(idOrDef) || this._miniBosses.get(idOrDef)
        : idOrDef;
    if (!def) {
      throw new RangeError(`Unknown elite or mini-boss: "${idOrDef}".`);
    }

    const combatant = createMonsterCombatant(def);
    combatant.tier = def.tier || 'elite';
    combatant.rarity = def.rarity || 'rare';
    combatant.title = def.title || null;
    combatant.description = def.description || '';
    combatant.abilityIds = Array.isArray(def.abilityIds) ? def.abilityIds.slice() : [];
    combatant.challengeDifficulties = Array.isArray(def.challengeDifficulties)
      ? def.challengeDifficulties.slice()
      : ['Normal'];
    combatant.rewardConfig = def.rewardConfig ? { ...def.rewardConfig } : { monsterRarity: 'elite', goldBonus: 10 };
    combatant.currentPhase = 1;
    combatant.totalPhases = 1;
    initEnemyAbilityState(combatant);
    return combatant;
  }
}
