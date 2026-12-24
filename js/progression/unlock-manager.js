/**
 * DEBUG DUNGEON — Modular Unlockable Content Manager (Phase 09)
 * Evaluates unlock conditions across titles, cosmetics, UI themes, and future collections.
 */

export function evaluateUnlockCondition(condition, profile) {
  if (!condition) return true;
  if (Array.isArray(condition.any)) {
    return condition.any.some((sub) => evaluateUnlockCondition(sub, profile));
  }
  if (Array.isArray(condition.all)) {
    return condition.all.every((sub) => evaluateUnlockCondition(sub, profile));
  }
  const statVal = Number(profile?.[condition.stat]) || 0;
  const target = Number(condition.target) || 0;
  return statVal >= target;
}

export class UnlockManager {
  constructor(entries = []) {
    this._catalog = [];
    this.setCatalog(entries);
  }

  setCatalog(entries = []) {
    const seen = new Set();
    this._catalog = [];
    for (const entry of entries) {
      if (entry?.id && !seen.has(entry.id)) {
        seen.add(entry.id);
        this._catalog.push({ ...entry });
      }
    }
  }

  getAllWithStatus(profile) {
    const unlockedSet = new Set(profile?.unlockedContent || []);
    return this._catalog.map((item) => ({
      ...item,
      unlocked: Boolean(item.defaultUnlocked) || unlockedSet.has(item.id),
    }));
  }

  /**
   * Checks all catalog entries against profile stats and explicit bonus unlocks, preventing duplicates.
   */
  evaluateUnlocks(profile, explicitUnlockIds = []) {
    const unlockedSet = new Set(profile.unlockedContent || []);
    const newlyUnlocked = [];

    const addIfNew = (item) => {
      if (!unlockedSet.has(item.id)) {
        unlockedSet.add(item.id);
        newlyUnlocked.push({ ...item });
      }
    };

    for (const id of explicitUnlockIds) {
      const match = this._catalog.find((c) => c.id === id);
      if (match) {
        addIfNew(match);
      } else if (typeof id === 'string' && !unlockedSet.has(id)) {
        unlockedSet.add(id);
        newlyUnlocked.push({ id, name: id, category: 'special', description: 'Milestone unlock.' });
      }
    }

    for (const item of this._catalog) {
      if (unlockedSet.has(item.id)) continue;
      if (item.defaultUnlocked || evaluateUnlockCondition(item.condition, profile)) {
        addIfNew(item);
      }
    }

    return {
      newlyUnlocked,
      unlockedContent: Array.from(unlockedSet),
    };
  }
}
