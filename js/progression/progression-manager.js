/**
 * DEBUG DUNGEON — Permanent Progression Manager (Phase 09)
 * Orchestrates post-run XP, unlimited level-ups, Codex Shards, milestones, titles, and cosmetics.
 * Strictly deduplicates processed runs by runId and preserves Apprentice == Veteran fairness.
 */

import { calculateRunXp, DEFAULT_XP_REWARDS } from './experience-manager.js';
import { applyXpGain, DEFAULT_LEVEL_CURVE } from './level-manager.js';
import {
  PermanentCurrencyManager,
  calculateRunCodexShards,
  DEFAULT_SHARD_CONFIG,
} from './permanent-currency.js';
import { MilestoneManager } from './milestone-manager.js';
import { UnlockManager } from './unlock-manager.js';
import { TitleManager } from './title-manager.js';
import { CosmeticManager } from './cosmetic-manager.js';

const VALID_END_STATUSES = new Set(['victory', 'defeat', 'abandoned']);

export class ProgressionManager {
  constructor({ profileStore, eventBus = null }) {
    this.profileStore = profileStore;
    this.eventBus = eventBus;

    this.xpConfig = { ...DEFAULT_XP_REWARDS };
    this.levelCurve = { ...DEFAULT_LEVEL_CURVE };
    this.shardConfig = { ...DEFAULT_SHARD_CONFIG };

    this.currencyManager = new PermanentCurrencyManager(profileStore);
    this.milestoneManager = new MilestoneManager();
    this.unlockManager = new UnlockManager();
    this.titleManager = new TitleManager(profileStore);
    this.cosmeticManager = new CosmeticManager(profileStore);

    this.lastProgressionSummary = null;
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

    const [progCfg, milestones, titles, cosmetics, unlocks] = await Promise.all([
      fetcher('progression/progression-config.json'),
      fetcher('milestones/milestones.json'),
      fetcher('profile-titles/titles.json'),
      fetcher('cosmetics/cosmetics.json'),
      fetcher('unlocks/unlocks.json'),
    ]);

    if (progCfg?.xpRewards) this.xpConfig = { ...DEFAULT_XP_REWARDS, ...progCfg.xpRewards };
    if (progCfg?.levelCurve) this.levelCurve = { ...DEFAULT_LEVEL_CURVE, ...progCfg.levelCurve };
    if (progCfg?.codexShards) this.shardConfig = { ...DEFAULT_SHARD_CONFIG, ...progCfg.codexShards };

    this.milestoneManager.setCatalog(milestones);
    this.titleManager.setCatalog(titles);
    this.cosmeticManager.setCatalog(cosmetics);

    // Combine all unlockable entries (titles + cosmetics + generic unlocks) into one unified UnlockManager
    const combinedUnlocks = [
      ...titles.map((t) => ({ ...t, category: 'profile-title' })),
      ...cosmetics.map((c) => ({ ...c, category: c.category || 'cosmetic' })),
      ...unlocks,
    ];
    this.unlockManager.setCatalog(combinedUnlocks);

    this.loaded = true;
    return true;
  }

  /**
   * Processes a finalized Phase 08 run result once and awards permanent XP, Codex Shards,
   * multi-level-ups, milestones, and unlocks.
   */
  processCompletedRun(finalResult) {
    if (!finalResult || typeof finalResult !== 'object' || !finalResult.runId) {
      return { processed: false, reason: 'Invalid or incomplete run result.' };
    }

    if (!VALID_END_STATUSES.has(finalResult.status)) {
      return { processed: false, reason: `Unsupported run end status "${finalResult.status}".` };
    }

    const before = this.profileStore.getProfile();
    if ((before.processedRunIds || []).includes(finalResult.runId)) {
      return {
        processed: false,
        duplicate: true,
        reason: `Run "${finalResult.runId}" has already been processed.`,
        summary: this.lastProgressionSummary,
      };
    }

    // 1. Calculate permanent XP & Codex Shards (mode-neutral: identical for Apprentice & Veteran)
    const xpBreakdown = calculateRunXp(finalResult, this.xpConfig);
    const shardBreakdown = calculateRunCodexShards(finalResult, this.shardConfig);

    // 2. Apply XP & multi-level-up calculation
    const levelResult = applyXpGain(before, xpBreakdown.totalXp, this.levelCurve);

    // 3. Accumulate lifetime profile statistics
    const runFloor = Math.max(0, Math.floor(Number(finalResult.finalFloor) || 0));
    const draftProfile = {
      ...before,
      level: levelResult.newLevel,
      totalXp: levelResult.totalXp,
      currentXp: levelResult.currentXp,
      xpToNextLevel: levelResult.xpToNextLevel,
      totalRuns: before.totalRuns + (finalResult.alreadyCountedRun ? 0 : 1),
      totalVictories: before.totalVictories + (finalResult.status === 'victory' ? 1 : 0),
      totalDefeats: before.totalDefeats + (finalResult.status === 'defeat' ? 1 : 0),
      highestFloor: Math.max(before.highestFloor, runFloor),
      totalMonstersDefeated: before.totalMonstersDefeated + Math.max(0, Math.floor(Number(finalResult.defeatedMonsters) || 0)),
      totalElitesDefeated: before.totalElitesDefeated + Math.max(0, Math.floor(Number(finalResult.defeatedElites) || 0)),
      totalMiniBossesDefeated: before.totalMiniBossesDefeated + Math.max(0, Math.floor(Number(finalResult.defeatedMiniBosses) || 0)),
      totalBossesDefeated: before.totalBossesDefeated + Math.max(0, Math.floor(Number(finalResult.defeatedBosses) || 0)),
      totalGoldEarned: before.totalGoldEarned + Math.max(0, Math.floor(Number(finalResult.goldCollected) || 0)),
    };

    // 4. Evaluate newly completed Milestones (grants bonus Codex Shards + unlock IDs once only)
    const milestoneRes = this.milestoneManager.evaluateMilestones(draftProfile);
    draftProfile.completedMilestones = milestoneRes.completedMilestones;
    draftProfile.claimedMilestones = milestoneRes.claimedMilestones;

    const totalShardsGained = shardBreakdown.totalShards + milestoneRes.bonusShards;
    draftProfile.codexShards = before.codexShards + totalShardsGained;
    draftProfile.totalCodexShardsEarned = before.totalCodexShardsEarned + totalShardsGained;

    // 5. Evaluate newly unlocked content (titles, cosmetics, themes, archives)
    const unlockRes = this.unlockManager.evaluateUnlocks(draftProfile, milestoneRes.bonusUnlocks);
    draftProfile.unlockedContent = unlockRes.unlockedContent;

    // 6. Record runId as processed to prevent duplicate rewards
    draftProfile.processedRunIds = [...before.processedRunIds, finalResult.runId];

    // 7. Persist permanent profile
    const updatedProfile = this.profileStore.update(draftProfile);

    const summary = {
      runId: finalResult.runId,
      runStatus: finalResult.status,
      codingMode: finalResult.codingMode,
      finalFloor: runFloor,
      xpBreakdown,
      xpGained: xpBreakdown.totalXp,
      shardBreakdown,
      milestoneShards: milestoneRes.bonusShards,
      totalShardsGained,
      levelResult,
      leveledUp: levelResult.levelsGained > 0,
      newlyCompletedMilestones: milestoneRes.newlyCompleted,
      newlyUnlockedContent: unlockRes.newlyUnlocked,
      profileSnapshot: updatedProfile,
    };

    this.lastProgressionSummary = summary;

    if (this.eventBus) {
      if (summary.leveledUp) {
        this.eventBus.emit('progression:level-up', levelResult);
      }
      this.eventBus.emit('progression:run-processed', summary);
    }

    return { processed: true, duplicate: false, summary };
  }

  getLastSummary() {
    return this.lastProgressionSummary ? { ...this.lastProgressionSummary } : null;
  }
}
