/**
 * DEBUG DUNGEON — Challenge Manager (Phase 04)
 * Organizes loaded challenges by ID, concept, and difficulty with selection and filtering APIs.
 */

import { VALID_CONCEPTS, VALID_DIFFICULTIES } from './challenge-loader.js';

export class ChallengeManager {
  constructor(challenges = []) {
    this._challenges = [];
    this._byId = new Map();
    this._selectedId = null;
    this.setChallenges(challenges);
  }

  setChallenges(challenges = []) {
    this._challenges = challenges.slice();
    this._byId = new Map(this._challenges.map((ch) => [ch.id, ch]));
    if (!this._selectedId && this._challenges.length > 0) {
      this._selectedId = this._challenges[0].id;
    }
  }

  getAll() {
    return this._challenges.slice();
  }

  getCount() {
    return this._challenges.length;
  }

  getById(id) {
    return this._byId.get(id) || null;
  }

  select(id) {
    if (!this._byId.has(id)) {
      throw new RangeError(`Challenge "${id}" not found.`);
    }
    this._selectedId = id;
    return this._byId.get(id);
  }

  getSelected() {
    return this._selectedId ? this._byId.get(this._selectedId) || null : null;
  }

  filter({ concept = 'all', difficulty = 'all', query = '' } = {}) {
    const q = String(query || '').trim().toLowerCase();
    return this._challenges.filter((ch) => {
      if (concept !== 'all' && ch.concept !== concept) return false;
      if (difficulty !== 'all' && ch.difficulty !== difficulty) return false;
      if (q) {
        const hay = `${ch.id} ${ch.name} ${ch.description} ${ch.concept} ${ch.difficulty}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  getConcepts() {
    const present = new Set(this._challenges.map((c) => c.concept));
    return VALID_CONCEPTS.filter((c) => present.has(c));
  }

  getDifficulties() {
    const present = new Set(this._challenges.map((c) => c.difficulty));
    return VALID_DIFFICULTIES.filter((d) => present.has(d));
  }

  getSummaryByDifficulty() {
    const counts = { Easy: 0, Normal: 0, Hard: 0, Expert: 0 };
    for (const ch of this._challenges) {
      if (ch.difficulty in counts) counts[ch.difficulty] += 1;
    }
    return counts;
  }
}
