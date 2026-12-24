/**
 * DEBUG DUNGEON — Central Reward Manager (Phase 06)
 * Orchestrates rarity probabilities, reward tables, relic acquisition, items, gold,
 * temporary buffs, permanent run upgrades, and single-selection reward claiming.
 */

import { RarityManager } from './rarity-manager.js';
import { RewardTableConfig } from './reward-tables.js';
import { CurrencyManager } from './currency-manager.js';
import { ItemManager } from './item-manager.js';
import { RelicManager } from './relic-manager.js';
import { RewardGenerator } from './reward-generator.js';

export class RewardManager {
  constructor({ eventBus = null } = {}) {
    this.eventBus = eventBus;
    this.rarityManager = new RarityManager();
    this.rewardTables = new RewardTableConfig();
    this.currencyManager = new CurrencyManager({ eventBus });
    this.itemManager = new ItemManager({ eventBus });
    this.relicManager = new RelicManager({ eventBus });
    this.generator = new RewardGenerator({
      rarityManager: this.rarityManager,
      rewardTables: this.rewardTables,
      relicManager: this.relicManager,
      itemManager: this.itemManager,
    });

    this.tempBuffs = [];
    this.permanentUpgrades = [];
    this.pendingOffer = null; // { offerId, floor, monsterName, choices: [], claimed: false, claimedReward: null }
    this.loaded = false;
  }

  async loadData({ baseUrl = './data', readJson = null } = {}) {
    if (this.loaded) return true;
    const fetcher =
      readJson ||
      (async (relPath) => {
        const res = await fetch(`${baseUrl.replace(/\/$/, '')}/${relPath}`);
        if (!res.ok) throw new Error(`Failed to load ${relPath} (HTTP ${res.status}).`);
        return res.json();
      });

    const [raritiesData, relicsData, itemsData, tablesData] = await Promise.all([
      fetcher('rarities/rarities.json'),
      fetcher('relics/relics.json'),
      fetcher('items/items.json'),
      fetcher('rewards/reward-tables.json'),
    ]);

    if (raritiesData?.tiers) this.rarityManager.setTiers(raritiesData.tiers);
    if (Array.isArray(relicsData)) this.relicManager.setCatalog(relicsData);
    if (Array.isArray(itemsData)) this.itemManager.setCatalog(itemsData);
    if (tablesData?.tables) this.rewardTables.setConfig(tablesData);

    this.loaded = true;
    return true;
  }

  /**
   * Generates a single-claim reward offer strictly after a Combat Victory.
   * Rejects defeats so players can never claim rewards after losing.
   */
  createOfferFromCombatResult(
    combatResult,
    { floor = 1, monsterRarity = 'normal', rng = Math.random } = {}
  ) {
    if (!combatResult || !combatResult.victory || !combatResult.rewardEligible) {
      this.pendingOffer = null;
      return {
        created: false,
        reason: 'Rewards are only granted after a combat victory.',
        offer: null,
      };
    }

    const currentMods = this.getCombatModifiers();
    const choices = this.generator.generateChoices({
      floor,
      monsterType: combatResult.monster?.type || 'Syntax',
      monsterRarity,
      ownedRelicIds: this.relicManager.getOwnedIds(),
      goldMultiplier: currentMods.goldMultiplier,
      rng,
    });

    this.pendingOffer = {
      offerId: `offer-${Date.now().toString(36)}`,
      floor,
      monsterName: combatResult.monster?.name || 'Monster',
      monsterRarity,
      codingMode: combatResult.codingMode || 'veteran',
      choices,
      claimed: false,
      claimedReward: null,
    };

    if (this.eventBus) {
      this.eventBus.emit('reward:offer-created', this.getSnapshot());
    }

    return { created: true, reason: null, offer: this.getPendingOffer() };
  }

  getPendingOffer() {
    return this.pendingOffer ? { ...this.pendingOffer, choices: this.pendingOffer.choices.slice() } : null;
  }

  /**
   * Claims ONE reward from the active offer and locks the offer against duplicate claims.
   */
  claimReward(rewardId) {
    if (!this.pendingOffer) {
      return { success: false, reason: 'No active reward offer available.' };
    }
    if (this.pendingOffer.claimed) {
      return { success: false, reason: 'A reward has already been claimed for this victory.' };
    }

    const chosen = this.pendingOffer.choices.find((c) => c.rewardId === rewardId);
    if (!chosen) {
      return { success: false, reason: `Reward "${rewardId}" is not part of the current offer.` };
    }

    const application = this._applyReward(chosen);
    this.pendingOffer.claimed = true;
    this.pendingOffer.claimedReward = chosen;

    if (this.eventBus) {
      this.eventBus.emit('reward:claimed', {
        reward: chosen,
        application,
        snapshot: this.getSnapshot(),
      });
    }

    return {
      success: true,
      reward: chosen,
      application,
      snapshot: this.getSnapshot(),
    };
  }

  _applyReward(reward) {
    switch (reward.type) {
      case 'gold': {
        const balance = this.currencyManager.addGold(reward.payload.amount, 'combat-victory');
        return { kind: 'gold', amount: reward.payload.amount, balance };
      }
      case 'relic': {
        const res = this.relicManager.addRelic(reward.payload.relicId);
        return { kind: 'relic', ...res };
      }
      case 'item': {
        const res = this.itemManager.addItem(reward.payload.itemId, reward.payload.quantity || 1);
        return { kind: 'item', itemId: reward.payload.itemId, ...res };
      }
      case 'resource': {
        const itemRes = this.itemManager.addItem(reward.payload.itemId, reward.payload.quantity || 1);
        const resKey = reward.payload.item?.effect?.resourceKey;
        if (resKey) {
          this.currencyManager.addResource(resKey, reward.payload.quantity || 1);
        }
        return { kind: 'resource', itemId: reward.payload.itemId, ...itemRes };
      }
      case 'temp_buff': {
        const buff = { ...reward.payload };
        this.tempBuffs.push(buff);
        return { kind: 'temp_buff', buff };
      }
      case 'run_upgrade': {
        const upgrade = { ...reward.payload };
        this.permanentUpgrades.push(upgrade);
        return { kind: 'run_upgrade', upgrade };
      }
      default:
        return { kind: 'unknown' };
    }
  }

  /**
   * Decrements temporary battle buffs at the end of a battle and removes expired ones.
   */
  tickTemporaryBuffs() {
    const expired = [];
    const remaining = [];
    for (const buff of this.tempBuffs) {
      const nextCount = (buff.remainingBattles ?? 0) - 1;
      if (nextCount > 0) {
        remaining.push({ ...buff, remainingBattles: nextCount });
      } else {
        expired.push(buff);
      }
    }
    this.tempBuffs = remaining;
    return expired;
  }

  getCombatModifiers({ playerHp = 100, maxHp = 100 } = {}) {
    return this.relicManager.getModifiers({
      playerHp,
      maxHp,
      tempBuffs: this.tempBuffs,
      permanentUpgrades: this.permanentUpgrades,
    });
  }

  resetRun() {
    this.currencyManager.reset();
    this.itemManager.reset();
    this.relicManager.reset();
    this.tempBuffs = [];
    this.permanentUpgrades = [];
    this.pendingOffer = null;
    if (this.eventBus) {
      this.eventBus.emit('reward:run-reset', this.getSnapshot());
    }
  }

  getSnapshot() {
    return {
      gold: this.currencyManager.getGold(),
      resources: this.currencyManager.getResources(),
      relics: this.relicManager.getOwnedRelics(),
      items: this.itemManager.getAllItems(),
      tempBuffs: this.tempBuffs.map((b) => ({ ...b })),
      permanentUpgrades: this.permanentUpgrades.map((u) => ({ ...u })),
      modifiers: this.getCombatModifiers(),
      pendingOffer: this.getPendingOffer(),
    };
  }
}
