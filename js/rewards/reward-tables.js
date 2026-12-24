/**
 * DEBUG DUNGEON — Configurable Reward Tables (Phase 06)
 * Drives weighted reward category rolls by monster rarity, monster type, and floor.
 */

export const DEFAULT_REWARD_TABLES = Object.freeze({
  schemaVersion: 1,
  tables: {
    normal: {
      choiceCount: 3,
      goldBase: [12, 22],
      goldPerFloor: 3,
      rarityShift: 0,
      categoryWeights: {
        gold: 24,
        relic: 26,
        healing_item: 18,
        temp_buff: 12,
        run_upgrade: 12,
        resource: 8,
      },
    },
    elite: {
      choiceCount: 3,
      goldBase: [24, 40],
      goldPerFloor: 5,
      rarityShift: 1,
      categoryWeights: {
        gold: 16,
        relic: 36,
        healing_item: 14,
        temp_buff: 12,
        run_upgrade: 14,
        resource: 8,
      },
    },
    boss: {
      choiceCount: 4,
      goldBase: [45, 75],
      goldPerFloor: 8,
      rarityShift: 2,
      categoryWeights: {
        gold: 12,
        relic: 42,
        healing_item: 10,
        temp_buff: 10,
        run_upgrade: 18,
        resource: 8,
      },
    },
  },
  monsterTypeBonuses: {},
  tempBuffTemplates: [
    { id: 'buff-atk', name: 'Overclocked Edge', stat: 'attack', baseValue: 3, durationBattles: 2, description: 'Temporarily boosts Attack for 2 battles.' },
    { id: 'buff-def', name: 'Barrier Routine', stat: 'defense', baseValue: 3, durationBattles: 2, description: 'Temporarily boosts Defense for 2 battles.' },
    { id: 'buff-crit', name: 'Precision Thread', stat: 'critChance', baseValue: 0.1, durationBattles: 2, description: 'Temporarily boosts Critical Chance for 2 battles.' },
  ],
  runUpgradeTemplates: [
    { id: 'upg-atk', name: 'Sharpened Compiler', stat: 'attack', baseValue: 2, description: 'Permanently increases Attack for this run.' },
    { id: 'upg-hp', name: 'Expanded Heap', stat: 'maxHp', baseValue: 12, description: 'Permanently increases Max HP for this run.' },
    { id: 'upg-def', name: 'Hardened Stack', stat: 'defense', baseValue: 2, description: 'Permanently increases Defense for this run.' },
    { id: 'upg-crit', name: 'Optimized Branch', stat: 'critChance', baseValue: 0.05, description: 'Permanently increases Critical Chance for this run.' },
  ],
});

export class RewardTableConfig {
  constructor(config = DEFAULT_REWARD_TABLES) {
    this._config = config || DEFAULT_REWARD_TABLES;
  }

  setConfig(config) {
    if (config && typeof config === 'object' && config.tables) {
      this._config = config;
    }
  }

  getTable(monsterRarity = 'normal') {
    const tables = this._config.tables || DEFAULT_REWARD_TABLES.tables;
    return tables[monsterRarity] || tables.normal;
  }

  getTempBuffTemplates() {
    return this._config.tempBuffTemplates || DEFAULT_REWARD_TABLES.tempBuffTemplates;
  }

  getRunUpgradeTemplates() {
    return this._config.runUpgradeTemplates || DEFAULT_REWARD_TABLES.runUpgradeTemplates;
  }

  getAdjustedCategoryWeights({ monsterRarity = 'normal', monsterType = null } = {}) {
    const table = this.getTable(monsterRarity);
    const weights = { ...table.categoryWeights };
    const bonus = monsterType ? this._config.monsterTypeBonuses?.[monsterType] : null;
    if (bonus && bonus.category in weights) {
      weights[bonus.category] = Math.max(0, weights[bonus.category] + (Number(bonus.weightBonus) || 0));
    }
    return weights;
  }

  rollCategory({ monsterRarity = 'normal', monsterType = null, excludeCategories = [], rng = Math.random } = {}) {
    const weights = this.getAdjustedCategoryWeights({ monsterRarity, monsterType });
    const excluded = new Set(excludeCategories);
    const entries = Object.entries(weights).filter(([cat, w]) => !excluded.has(cat) && w > 0);
    const total = entries.reduce((sum, [, w]) => sum + w, 0);

    if (entries.length === 0 || total <= 0) return 'gold';

    let roll = Math.max(0, Math.min(0.999999, rng())) * total;
    for (const [cat, weight] of entries) {
      if (roll < weight) return cat;
      roll -= weight;
    }
    return entries[entries.length - 1][0];
  }
}
