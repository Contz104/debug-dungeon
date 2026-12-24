/**
 * DEBUG DUNGEON — Configurable 6-Tier Rarity Manager (Phase 06)
 * Supports Common, Uncommon, Rare, Epic, Legendary, and Mythic drop probabilities.
 */

export const RARITY_ORDER = Object.freeze([
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'mythic',
]);

export const DEFAULT_RARITY_TIERS = Object.freeze([
  { id: 'common', label: 'Common', color: '#9a9ab0', cssClass: 'rarity-common', weight: 45, valueMultiplier: 1.0, floorWeightBonus: 0 },
  { id: 'uncommon', label: 'Uncommon', color: '#3db87a', cssClass: 'rarity-uncommon', weight: 27, valueMultiplier: 1.25, floorWeightBonus: 0.4 },
  { id: 'rare', label: 'Rare', color: '#4aa8d8', cssClass: 'rarity-rare', weight: 15, valueMultiplier: 1.5, floorWeightBonus: 0.6 },
  { id: 'epic', label: 'Epic', color: '#a27bf7', cssClass: 'rarity-epic', weight: 8, valueMultiplier: 1.85, floorWeightBonus: 0.5 },
  { id: 'legendary', label: 'Legendary', color: '#dfc07b', cssClass: 'rarity-legendary', weight: 4, valueMultiplier: 2.25, floorWeightBonus: 0.35 },
  { id: 'mythic', label: 'Mythic', color: '#f0568a', cssClass: 'rarity-mythic', weight: 1, valueMultiplier: 2.8, floorWeightBonus: 0.2 },
]);

export class RarityManager {
  constructor(tiers = DEFAULT_RARITY_TIERS) {
    this._tiers = [];
    this._byId = new Map();
    this.setTiers(tiers);
  }

  setTiers(tiers = DEFAULT_RARITY_TIERS) {
    const list = Array.isArray(tiers) && tiers.length > 0 ? tiers : DEFAULT_RARITY_TIERS;
    this._tiers = list.map((t) => ({
      ...t,
      weight: Math.max(0, Number(t.weight) || 0),
      valueMultiplier: Math.max(0.5, Number(t.valueMultiplier) || 1),
      floorWeightBonus: Math.max(0, Number(t.floorWeightBonus) || 0),
    }));
    this._byId = new Map(this._tiers.map((t) => [t.id, t]));
  }

  getAllTiers() {
    return this._tiers.map((t) => ({ ...t }));
  }

  getTier(id) {
    return this._byId.get(id) || this._byId.get('common') || this._tiers[0];
  }

  setWeight(id, weight) {
    const tier = this._byId.get(id);
    if (!tier) throw new RangeError(`Unknown rarity tier "${id}".`);
    const numeric = Number(weight);
    if (!Number.isFinite(numeric) || numeric < 0) {
      throw new RangeError('Rarity weight must be a non-negative number.');
    }
    tier.weight = numeric;
  }

  /**
   * Computes effective weights adjusted by floor progression and monster rarity shift.
   */
  getEffectiveWeights({ floor = 1, rarityShift = 0 } = {}) {
    const f = Math.max(1, Number(floor) || 1);
    const shift = Math.max(0, Number(rarityShift) || 0);
    const floorSteps = Math.min(25, f - 1);

    return this._tiers.map((t, index) => {
      const shiftBoost = index > 0 ? shift * (index * 2.5) : 0;
      const floorBoost = t.floorWeightBonus * floorSteps;
      const adjusted =
        t.id === 'common'
          ? Math.max(10, t.weight - floorSteps * 0.6 - shift * 6)
          : t.weight + floorBoost + shiftBoost;
      return {
        tier: t,
        weight: Math.max(0, adjusted),
      };
    });
  }

  getProbabilities(options = {}) {
    const weighted = this.getEffectiveWeights(options);
    const total = weighted.reduce((acc, w) => acc + w.weight, 0);
    const probs = {};
    for (const item of weighted) {
      probs[item.tier.id] = total > 0 ? Number((item.weight / total).toFixed(4)) : 0;
    }
    return probs;
  }

  rollRarity({ floor = 1, rarityShift = 0, rng = Math.random } = {}) {
    const weighted = this.getEffectiveWeights({ floor, rarityShift });
    const total = weighted.reduce((acc, w) => acc + w.weight, 0);
    if (total <= 0) return this.getTier('common');

    let roll = Math.max(0, Math.min(0.999999, rng())) * total;
    for (const entry of weighted) {
      if (roll < entry.weight) {
        return { ...entry.tier };
      }
      roll -= entry.weight;
    }
    return { ...weighted[weighted.length - 1].tier };
  }
}
