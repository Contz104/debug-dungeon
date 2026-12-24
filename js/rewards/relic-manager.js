/**
 * DEBUG DUNGEON — Relic Manager (Phase 06)
 * Tracks owned relics, prevents duplicates, supports removal/reset, and computes active modifiers.
 */

import { computeCombatModifiers } from './relic-effects.js';

export class RelicManager {
  constructor({ catalog = [], eventBus = null } = {}) {
    this._eventBus = eventBus;
    this._catalog = new Map();
    this._owned = new Map();
    this.setCatalog(catalog);
  }

  setCatalog(relics = []) {
    this._catalog = new Map();
    for (const relic of relics) {
      if (relic && typeof relic.id === 'string') {
        this._catalog.set(relic.id, { ...relic });
      }
    }
  }

  getCatalog() {
    return Array.from(this._catalog.values()).map((r) => ({ ...r }));
  }

  getDefinition(relicId) {
    return this._catalog.get(relicId) || null;
  }

  hasRelic(relicId) {
    return this._owned.has(relicId);
  }

  addRelic(relicOrId) {
    const def = typeof relicOrId === 'string' ? this._catalog.get(relicOrId) : relicOrId;
    if (!def || !def.id) {
      throw new RangeError(`Unknown relic: "${relicOrId}".`);
    }
    if (this._owned.has(def.id)) {
      return { added: false, reason: 'duplicate', relic: this._owned.get(def.id) };
    }
    const copy = { ...def };
    this._owned.set(copy.id, copy);
    this._emit('relics:changed', { action: 'added', relic: copy });
    return { added: true, reason: null, relic: copy };
  }

  removeRelic(relicId) {
    const existed = this._owned.delete(relicId);
    if (existed) {
      this._emit('relics:changed', { action: 'removed', relicId });
    }
    return existed;
  }

  getOwnedRelics() {
    return Array.from(this._owned.values()).map((r) => ({ ...r }));
  }

  getOwnedIds() {
    return Array.from(this._owned.keys());
  }

  getModifiers({ playerHp = 100, maxHp = 100, tempBuffs = [], permanentUpgrades = [] } = {}) {
    return computeCombatModifiers({
      relics: this.getOwnedRelics(),
      tempBuffs,
      permanentUpgrades,
      playerHp,
      maxHp,
    });
  }

  reset() {
    this._owned.clear();
    this._emit('relics:changed', { action: 'reset' });
  }

  _emit(eventName, payload) {
    if (this._eventBus) this._eventBus.emit(eventName, payload);
  }
}
