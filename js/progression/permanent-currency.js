/**
 * DEBUG DUNGEON — Permanent Currency Manager (CODEX SHARDS) (Phase 09)
 * Strictly separate from temporary run gold; prevents negative balances.
 */

export const PERMANENT_CURRENCY_NAME = 'Codex Shards';

export const DEFAULT_SHARD_CONFIG = Object.freeze({
  currencyName: PERMANENT_CURRENCY_NAME,
  baseRunCompletion: 5,
  perFiveFloors: 10,
  perEliteDefeated: 5,
  perMiniBossDefeated: 12,
  perBossDefeated: 25,
});

export function calculateRunCodexShards(finalResult, shardConfig = DEFAULT_SHARD_CONFIG) {
  if (!finalResult || typeof finalResult !== 'object') {
    return { base: 0, floorBonus: 0, enemyBonus: 0, totalShards: 0 };
  }

  const cfg = { ...DEFAULT_SHARD_CONFIG, ...(shardConfig || {}) };
  const finalFloor = Math.max(0, Math.floor(Number(finalResult.finalFloor) || 0));
  const monsters = Math.max(0, Math.floor(Number(finalResult.defeatedMonsters) || 0));
  const elites = Math.max(0, Math.floor(Number(finalResult.defeatedElites) || 0));
  const miniBosses = Math.max(0, Math.floor(Number(finalResult.defeatedMiniBosses) || 0));
  const bosses = Math.max(0, Math.floor(Number(finalResult.defeatedBosses) || 0));

  // Only award base completion shards if player meaningfully progressed (reached Floor 2+ or defeated >= 1 enemy)
  const eligibleBase = finalFloor >= 2 || monsters >= 1 ? cfg.baseRunCompletion : 0;
  const floorBonus = Math.floor(finalFloor / 5) * cfg.perFiveFloors;
  const enemyBonus =
    elites * cfg.perEliteDefeated +
    miniBosses * cfg.perMiniBossDefeated +
    bosses * cfg.perBossDefeated;

  return {
    base: eligibleBase,
    floorBonus,
    enemyBonus,
    totalShards: eligibleBase + floorBonus + enemyBonus,
  };
}

export class PermanentCurrencyManager {
  constructor(profileStore) {
    this.profileStore = profileStore;
  }

  getBalance() {
    return this.profileStore.getProfile().codexShards || 0;
  }

  getTotalEarned() {
    return this.profileStore.getProfile().totalCodexShardsEarned || 0;
  }

  hasShards(amount) {
    const req = Math.floor(Number(amount) || 0);
    return req >= 0 && this.getBalance() >= req;
  }

  addShards(amount) {
    const amt = Math.floor(Number(amount) || 0);
    if (amt < 0) throw new RangeError('Cannot add negative Codex Shards.');
    if (amt === 0) return this.getBalance();
    const prof = this.profileStore.getProfile();
    const updated = this.profileStore.update({
      codexShards: prof.codexShards + amt,
      totalCodexShardsEarned: prof.totalCodexShardsEarned + amt,
    });
    return updated.codexShards;
  }

  spendShards(amount) {
    const amt = Math.floor(Number(amount) || 0);
    if (amt < 0) throw new RangeError('Cannot spend negative Codex Shards.');
    const prof = this.profileStore.getProfile();
    if (amt > prof.codexShards) {
      return { success: false, balance: prof.codexShards, reason: 'Insufficient Codex Shards.' };
    }
    const updated = this.profileStore.update({
      codexShards: prof.codexShards - amt,
    });
    return { success: true, balance: updated.codexShards };
  }
}
