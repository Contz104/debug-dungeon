/**
 * DEBUG DUNGEON — In-Game Codex & Discovery Manager (Phase 14)
 * Tracks discovered Monsters, Items/Equipment, Relics, and Coding Challenge Records.
 * Strictly masks undiscovered entries and never exposes hidden challenge test cases or solutions.
 */

import { TEST_MONSTERS } from '../combat/monster-combat.js';
import { nonNegNumber } from './save-schema.js';

export function createEmptyCodexData() {
  return {
    monsters: {},    // monsterId -> { encounters, defeats, firstSeenAt }
    items: {},       // itemId -> { timesCollected, firstFoundAt }
    relics: {},      // relicId -> { timesCollected, firstFoundAt }
    challenges: {},  // challengeId -> { attempts, completed, firstAttemptSuccess, bestInstructions, apprenticeCompleted, veteranCompleted }
  };
}

export class CodexManager {
  constructor({ eventBus = null } = {}) {
    this.eventBus = eventBus;
    this._data = createEmptyCodexData();
  }

  discoverMonster(monsterId, { encountered = true, defeated = false } = {}) {
    if (!monsterId || typeof monsterId !== 'string') return;
    const prev = this._data.monsters[monsterId] || {
      encounters: 0,
      defeats: 0,
      firstSeenAt: new Date().toISOString(),
    };
    if (encountered) prev.encounters += 1;
    if (defeated) prev.defeats += 1;
    this._data.monsters[monsterId] = prev;
    this._emit();
  }

  discoverItem(itemId, quantity = 1) {
    if (!itemId || typeof itemId !== 'string') return;
    const qty = Math.max(1, nonNegNumber(quantity, 1));
    const prev = this._data.items[itemId] || {
      timesCollected: 0,
      firstFoundAt: new Date().toISOString(),
    };
    prev.timesCollected += qty;
    this._data.items[itemId] = prev;
    this._emit();
  }

  discoverRelic(relicId) {
    if (!relicId || typeof relicId !== 'string') return;
    const prev = this._data.relics[relicId] || {
      timesCollected: 0,
      firstFoundAt: new Date().toISOString(),
    };
    prev.timesCollected += 1;
    this._data.relics[relicId] = prev;
    this._emit();
  }

  recordChallengeResult(
    challengeId,
    { codingMode = 'veteran', success = false, isFirstAttempt = false, instructionsUsed = 0 } = {}
  ) {
    if (!challengeId || typeof challengeId !== 'string') return;
    const prev = this._data.challenges[challengeId] || {
      attempts: 0,
      completed: false,
      firstAttemptSuccess: false,
      bestInstructions: 0,
      apprenticeCompleted: false,
      veteranCompleted: false,
    };
    prev.attempts += 1;
    if (success) {
      prev.completed = true;
      if (isFirstAttempt) prev.firstAttemptSuccess = true;
      if (codingMode === 'apprentice') prev.apprenticeCompleted = true;
      else prev.veteranCompleted = true;
      const instr = nonNegNumber(instructionsUsed, 0);
      if (instr > 0 && (prev.bestInstructions === 0 || instr < prev.bestInstructions)) {
        prev.bestInstructions = instr;
      }
    }
    this._data.challenges[challengeId] = prev;
    this._emit();
  }

  isMonsterDiscovered(monsterId) {
    return Boolean(this._data.monsters[monsterId]);
  }

  isItemDiscovered(itemId) {
    return Boolean(this._data.items[itemId]);
  }

  isRelicDiscovered(relicId) {
    return Boolean(this._data.relics[relicId]);
  }

  getDiscoveredEquipmentCount(inventoryManager) {
    if (!inventoryManager) return 0;
    const eqIds = new Set(inventoryManager.getEquipmentCatalog().map((e) => e.id));
    return Object.keys(this._data.items).filter((id) => eqIds.has(id)).length;
  }

  getDiscoveredRelicsCount() {
    return Object.keys(this._data.relics).length;
  }

  /**
   * Builds Monster Codex view entries across Phase 05, 07, and 13 databases,
   * strictly masking undiscovered monsters.
   */
  getMonsterEntries(encounterCatalog, { search = '', category = 'all' } = {}) {
    const allDefs = [
      ...TEST_MONSTERS.map((m) => ({ ...m, category: 'Common', tier: 'normal' })),
      ...(encounterCatalog?.getExpandedMonsters?.() || []),
      ...(encounterCatalog?.eliteManager?.getAllElites?.().map((e) => ({ ...e, category: 'Elite', tier: 'elite' })) || []),
      ...(encounterCatalog?.eliteManager?.getAllMiniBosses?.().map((m) => ({ ...m, category: 'Mini Boss', tier: 'miniboss' })) || []),
      ...(encounterCatalog?.bossManager?.getAllBosses?.().map((b) => ({ ...b, category: 'Boss', tier: 'boss' })) || []),
    ];

    const seen = new Set();
    const term = String(search || '').trim().toLowerCase();
    const catFilter = String(category || 'all').toLowerCase();

    return allDefs
      .filter((d) => {
        if (!d?.id || seen.has(d.id)) return false;
        seen.add(d.id);
        return true;
      })
      .map((def) => {
        const rec = this._data.monsters[def.id];
        const discovered = Boolean(rec);
        const abilityNames = discovered
          ? (def.abilityIds || []).map(
              (abId) => encounterCatalog?.abilityRegistry?.getAbility?.(abId)?.name || abId
            )
          : [];
        return {
          id: def.id,
          discovered,
          name: discovered ? def.name : '??? (Undiscovered)',
          category: def.category || 'Common',
          tier: def.tier || 'normal',
          description: discovered
            ? def.lore || def.description || `A ${def.type} adversary encountered in DEBUG DUNGEON.`
            : 'Encounter this adversary in the dungeon to reveal its records.',
          statsSummary: discovered
            ? `HP ${def.maxHp} · ATK ${def.attack} · DEF ${def.defense} · Theme: ${def.type || def.category}`
            : 'Stats: ???',
          abilities: discovered ? abilityNames : ['???'],
          encounters: rec?.encounters || 0,
          defeats: rec?.defeats || 0,
        };
      })
      .filter((entry) => {
        if (catFilter !== 'all' && entry.category.toLowerCase() !== catFilter) return false;
        if (term) {
          const hay = `${entry.name} ${entry.category} ${entry.description}`.toLowerCase();
          if (!hay.includes(term)) return false;
        }
        return true;
      });
  }

  /**
   * Builds Item & Equipment Codex entries, hiding descriptions/effects until collected.
   */
  getItemEntries(inventoryManager, { search = '', category = 'all' } = {}) {
    const all = inventoryManager ? inventoryManager.getCatalog() : [];
    const term = String(search || '').trim().toLowerCase();
    const catFilter = String(category || 'all').toLowerCase();

    return all
      .map((item) => {
        const rec = this._data.items[item.id];
        const discovered = Boolean(rec);
        const cat = item.inventoryCategory || item.category || 'special';
        return {
          id: item.id,
          discovered,
          name: discovered ? item.name : '??? (Undiscovered Item)',
          icon: discovered ? item.icon || 'ITEM' : '???',
          rarity: item.rarity || 'common',
          category: cat,
          description: discovered
            ? item.description
            : 'Collect this item during a dungeon run to reveal its details.',
          effectSummary: discovered
            ? item.specialEffect?.label ||
              (item.stats ? Object.entries(item.stats).map(([k, v]) => `+${v} ${k}`).join(' · ') : item.effect?.type || 'Collectible')
            : 'Effect: ???',
          timesCollected: rec?.timesCollected || 0,
        };
      })
      .filter((entry) => {
        if (catFilter !== 'all' && entry.category.toLowerCase() !== catFilter) return false;
        if (term && !`${entry.name} ${entry.category} ${entry.rarity}`.toLowerCase().includes(term)) {
          return false;
        }
        return true;
      });
  }

  /**
   * Builds Relic Codex entries, masking undiscovered relics.
   */
  getRelicEntries(rewardManager, { search = '', rarity = 'all' } = {}) {
    const all = rewardManager ? rewardManager.relicManager.getCatalog() : [];
    const term = String(search || '').trim().toLowerCase();
    const rarFilter = String(rarity || 'all').toLowerCase();

    return all
      .map((relic) => {
        const rec = this._data.relics[relic.id];
        const discovered = Boolean(rec);
        return {
          id: relic.id,
          discovered,
          name: discovered ? relic.name : '??? (Undiscovered Relic)',
          icon: discovered ? relic.icon || 'RELIC' : '???',
          rarity: relic.rarity || 'common',
          bossExclusive: Boolean(relic.bossExclusive),
          description: discovered
            ? relic.description
            : 'Discover this relic in the dungeon to unlock its entry.',
          timesCollected: rec?.timesCollected || 0,
        };
      })
      .filter((entry) => {
        if (rarFilter !== 'all' && entry.rarity.toLowerCase() !== rarFilter) return false;
        if (term && !`${entry.name} ${entry.rarity} ${entry.description}`.toLowerCase().includes(term)) {
          return false;
        }
        return true;
      });
  }

  /**
   * Builds Coding Challenge Records without ever leaking hidden test cases or solutionReference!
   */
  getChallengeEntries(challenges = [], { search = '', difficulty = 'all' } = {}) {
    const term = String(search || '').trim().toLowerCase();
    const diffFilter = String(difficulty || 'all').toLowerCase();

    return challenges
      .map((ch) => {
        const rec = this._data.challenges[ch.id];
        const discovered = Boolean(rec);
        const completed = Boolean(rec?.completed);
        return {
          id: ch.id,
          discovered,
          completed,
          name: discovered ? ch.name : '??? (Undiscovered Challenge)',
          concept: ch.concept || ch.category || 'Logic',
          difficulty: ch.difficulty || 'Easy',
          description: completed
            ? ch.explanation || ch.description
            : discovered
              ? ch.description
              : 'Encounter this coding challenge during combat to record it.',
          attempts: rec?.attempts || 0,
          firstAttemptSuccess: Boolean(rec?.firstAttemptSuccess),
          bestInstructions: rec?.bestInstructions || 0,
          apprenticeCompleted: Boolean(rec?.apprenticeCompleted),
          veteranCompleted: Boolean(rec?.veteranCompleted),
        };
      })
      .filter((entry) => {
        if (diffFilter !== 'all' && entry.difficulty.toLowerCase() !== diffFilter) return false;
        if (term && !`${entry.name} ${entry.concept} ${entry.difficulty}`.toLowerCase().includes(term)) {
          return false;
        }
        return true;
      });
  }

  reset() {
    this._data = createEmptyCodexData();
    this._emit();
  }

  serialize() {
    return structuredClone(this._data);
  }

  hydrate(raw) {
    const clean = createEmptyCodexData();
    if (!raw || typeof raw !== 'object') {
      this._data = clean;
      this._emit();
      return;
    }

    for (const [id, rec] of Object.entries(raw.monsters || {})) {
      if (rec && typeof rec === 'object') {
        clean.monsters[id] = {
          encounters: nonNegNumber(rec.encounters, 1),
          defeats: nonNegNumber(rec.defeats, 0),
          firstSeenAt: typeof rec.firstSeenAt === 'string' ? rec.firstSeenAt : new Date().toISOString(),
        };
      }
    }
    for (const [id, rec] of Object.entries(raw.items || {})) {
      if (rec && typeof rec === 'object') {
        clean.items[id] = {
          timesCollected: nonNegNumber(rec.timesCollected, 1),
          firstFoundAt: typeof rec.firstFoundAt === 'string' ? rec.firstFoundAt : new Date().toISOString(),
        };
      }
    }
    for (const [id, rec] of Object.entries(raw.relics || {})) {
      if (rec && typeof rec === 'object') {
        clean.relics[id] = {
          timesCollected: nonNegNumber(rec.timesCollected, 1),
          firstFoundAt: typeof rec.firstFoundAt === 'string' ? rec.firstFoundAt : new Date().toISOString(),
        };
      }
    }
    for (const [id, rec] of Object.entries(raw.challenges || {})) {
      if (rec && typeof rec === 'object') {
        clean.challenges[id] = {
          attempts: nonNegNumber(rec.attempts, 1),
          completed: Boolean(rec.completed),
          firstAttemptSuccess: Boolean(rec.firstAttemptSuccess),
          bestInstructions: nonNegNumber(rec.bestInstructions, 0),
          apprenticeCompleted: Boolean(rec.apprenticeCompleted),
          veteranCompleted: Boolean(rec.veteranCompleted),
        };
      }
    }

    this._data = clean;
    this._emit();
  }

  _emit() {
    if (this.eventBus) this.eventBus.emit('codex:updated', this.serialize());
  }
}
