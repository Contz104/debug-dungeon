import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { EventBus } from '../js/core/eventBus.js';
import {
  PROFILE_STORAGE_KEY,
  PROFILE_SCHEMA_VERSION,
  createDefaultProfile,
  sanitizeProfile,
  PlayerProfileStore,
  xpRequiredForLevel,
  applyXpGain,
  calculateRunXp,
  calculateRunCodexShards,
  PermanentCurrencyManager,
  ProgressionManager,
} from '../js/progression/index.js';
import { RewardManager } from '../js/rewards/index.js';
import { EncounterCatalog } from '../js/monsters/index.js';
import { RunManager } from '../js/dungeon/index.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function createMockStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

function readDataJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', relPath), 'utf8'));
}

async function createLoadedProgression({ storage = createMockStorage() } = {}) {
  const eventBus = new EventBus();
  const profileStore = new PlayerProfileStore({ storage, eventBus });
  const progressionManager = new ProgressionManager({ profileStore, eventBus });
  await progressionManager.loadData({ readJson: async (p) => readDataJson(p) });
  return { storage, eventBus, profileStore, progressionManager };
}

test('Default profile creation generates unique playerId, valid defaults, and base unlocks', () => {
  const p1 = createDefaultProfile();
  const p2 = createDefaultProfile();
  assert.equal(p1.schemaVersion, PROFILE_SCHEMA_VERSION);
  assert.match(p1.playerId, /^DD-PLR-[A-Z0-9]+$/);
  assert.notEqual(p1.playerId, p2.playerId);
  assert.equal(p1.level, 1);
  assert.equal(p1.codexShards, 0);
  assert.equal(p1.selectedTitleId, 'title-the-debugger');
  assert.equal(p1.selectedCosmeticId, 'cos-frame-obsidian');
  assert.ok(p1.unlockedContent.includes('title-the-debugger'));
  assert.ok(p1.unlockedContent.includes('cos-frame-obsidian'));
});

test('Profile validation migrates v1 profiles, clamps negative stats, and recovers from corrupted storage', () => {
  // 1. v1 profile migration
  const migrated = sanitizeProfile({
    name: 'LegacyHero',
    portraitId: 'shadow-coder',
    preferredCodingMode: 'veteran',
    level: 3,
    totalRuns: 5,
    highestFloor: 14,
  });
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.name, 'LegacyHero');
  assert.equal(migrated.level, 3);
  assert.equal(migrated.totalRuns, 5);
  assert.equal(migrated.highestFloor, 14);
  assert.equal(migrated.codexShards, 0);
  assert.match(migrated.playerId, /^DD-PLR-/);

  // 2. Negative stats & invalid fields are sanitized cleanly
  const clamped = sanitizeProfile({
    name: '   ',
    level: -5,
    totalXp: -99,
    currentXp: -10,
    totalRuns: -3,
    totalVictories: -1,
    totalDefeats: -4,
    highestFloor: -8,
    totalMonstersDefeated: -12,
    totalBossesDefeated: -2,
    totalGoldEarned: -500,
    codexShards: -40,
    selectedTitleId: 'title-locked-cheat',
    selectedCosmeticId: 'cos-locked-cheat',
  });
  assert.equal(clamped.name, 'Adventurer');
  assert.equal(clamped.level, 1);
  assert.equal(clamped.totalXp, 0);
  assert.equal(clamped.codexShards, 0);
  assert.equal(clamped.totalRuns, 0);
  assert.equal(clamped.selectedTitleId, 'title-the-debugger');
  assert.equal(clamped.selectedCosmeticId, 'cos-frame-obsidian');

  // 3. Corrupted LocalStorage JSON recovers safely to default profile
  const storage = createMockStorage();
  storage.setItem(PROFILE_STORAGE_KEY, '{corrupted_json!!!');
  const store = new PlayerProfileStore({ storage });
  assert.equal(store.getProfile().name, 'Adventurer');
  assert.equal(store.getProfile().level, 1);
});

test('XP calculation, unlimited level curve, and multi-level-up from a single award work accurately', () => {
  const xpCalc = calculateRunXp({
    finalFloor: 10,
    defeatedMonsters: 9,
    defeatedElites: 2,
    defeatedMiniBosses: 1,
    defeatedBosses: 1,
    challengesSolved: 15,
    status: 'defeat',
  });
  assert.ok(xpCalc.totalXp > 0);
  assert.equal(xpCalc.bossesXp, 150);
  assert.equal(xpCalc.elitesXp, 80);
  assert.equal(xpCalc.miniBossesXp, 75);
  assert.equal(xpCalc.floorsXp, 180);

  // Unlimited level curve scales smoothly even at very high levels (e.g. Level 100+)
  assert.ok(xpRequiredForLevel(1) < xpRequiredForLevel(10));
  assert.ok(xpRequiredForLevel(10) < xpRequiredForLevel(100));
  assert.ok(Number.isFinite(xpRequiredForLevel(500)));

  // Single large XP reward triggers multiple level-ups cleanly
  const start = createDefaultProfile();
  const multi = applyXpGain(start, 650);
  assert.ok(multi.levelsGained >= 3, `Expected >= 3 levels gained, got ${multi.levelsGained}`);
  assert.equal(multi.newLevel, 1 + multi.levelsGained);
  assert.equal(multi.totalXp, 650);
  assert.ok(multi.currentXp >= 0 && multi.currentXp < multi.xpToNextLevel);
});

test('Permanent Currency (Codex Shards) supports earning, spending, non-negative protection, and run gold separation', () => {
  const storage = createMockStorage();
  const profileStore = new PlayerProfileStore({ storage });
  const currency = new PermanentCurrencyManager(profileStore);

  assert.equal(currency.getBalance(), 0);
  assert.equal(currency.addShards(45), 45);
  assert.equal(currency.getBalance(), 45);
  assert.equal(currency.getTotalEarned(), 45);
  assert.throws(() => currency.addShards(-10), RangeError);

  // Spending within balance works
  assert.equal(currency.spendShards(20).success, true);
  assert.equal(currency.getBalance(), 25);
  assert.equal(currency.getTotalEarned(), 45);

  // Cannot go negative
  const overspend = currency.spendShards(999);
  assert.equal(overspend.success, false);
  assert.equal(currency.getBalance(), 25);

  // Floor & boss milestones yield Codex Shards
  const runShards = calculateRunCodexShards({ finalFloor: 25, defeatedBosses: 2, status: 'defeat' });
  assert.ok(runShards.totalShards > 0);
  assert.ok(runShards.floorBonus > 0);
  assert.ok(runShards.enemyBonus > 0);
});

test('Milestones, unlocks, titles, and visual-only cosmetics enforce conditions and prevent duplicates', async () => {
  const { profileStore, progressionManager } = await createLoadedProgression();

  // Locked title and cosmetic cannot be equipped initially
  assert.equal(progressionManager.titleManager.equipTitle('title-boss-breaker').success, false);
  assert.equal(progressionManager.cosmeticManager.equipCosmetic('cos-frame-crimson-seal').success, false);

  // Process a deep run defeating Elites, Mini Boss, and Boss on Floor 12
  const res = progressionManager.processCompletedRun({
    runId: 'run-milestone-1',
    status: 'defeat',
    codingMode: 'veteran',
    finalFloor: 12,
    defeatedMonsters: 11,
    defeatedElites: 2,
    defeatedMiniBosses: 1,
    defeatedBosses: 1,
    challengesSolved: 20,
    goldCollected: 420,
  });

  assert.equal(res.processed, true);
  assert.ok(res.summary.newlyCompletedMilestones.length >= 4);
  assert.ok(res.summary.newlyUnlockedContent.length >= 2);
  assert.ok(res.summary.totalShardsGained > 0);

  const prof = profileStore.getProfile();
  assert.ok(prof.completedMilestones.includes('ms-floor-10'));
  assert.ok(prof.completedMilestones.includes('ms-first-elite'));
  assert.ok(prof.completedMilestones.includes('ms-first-miniboss'));
  assert.ok(prof.completedMilestones.includes('ms-first-boss'));

  // Unlocked title & cosmetic can now be equipped cleanly (single active title/cosmetic)
  assert.equal(progressionManager.titleManager.equipTitle('title-boss-breaker').success, true);
  assert.equal(profileStore.getProfile().selectedTitleId, 'title-boss-breaker');
  assert.equal(progressionManager.titleManager.getSelectedTitle().name, 'Boss Breaker');

  assert.equal(progressionManager.cosmeticManager.equipCosmetic('cos-frame-crimson-seal').success, true);
  assert.equal(profileStore.getProfile().selectedCosmeticId, 'cos-frame-crimson-seal');

  // Second run must NEVER re-award already claimed milestones or duplicate unlock IDs
  const shardsBefore = profileStore.getProfile().codexShards;
  const res2 = progressionManager.processCompletedRun({
    runId: 'run-milestone-2',
    status: 'defeat',
    codingMode: 'veteran',
    finalFloor: 10,
    defeatedMonsters: 3,
    defeatedElites: 1,
    defeatedBosses: 1,
    challengesSolved: 5,
    goldCollected: 100,
  });
  assert.equal(res2.processed, true);
  const completedAgain = res2.summary.newlyCompletedMilestones.map((m) => m.id);
  assert.equal(completedAgain.includes('ms-floor-10'), false);
  assert.equal(completedAgain.includes('ms-first-boss'), false);
  assert.ok(profileStore.getProfile().codexShards > shardsBefore);
  const uniqueUnlocks = new Set(profileStore.getProfile().unlockedContent);
  assert.equal(uniqueUnlocks.size, profileStore.getProfile().unlockedContent.length);
});

test('Post-run processing rejects invalid runs and strictly prevents duplicate runId rewards', async () => {
  const { profileStore, progressionManager } = await createLoadedProgression();

  // Invalid / incomplete run rejected
  assert.equal(progressionManager.processCompletedRun(null).processed, false);
  assert.equal(progressionManager.processCompletedRun({ runId: 'run-active', status: 'active', finalFloor: 5 }).processed, false);

  const validRun = {
    runId: 'run-dedup-42',
    status: 'victory',
    codingMode: 'apprentice',
    finalFloor: 5,
    defeatedMonsters: 4,
    challengesSolved: 8,
    goldCollected: 120,
  };

  const first = progressionManager.processCompletedRun(validRun);
  assert.equal(first.processed, true);
  assert.equal(first.duplicate, false);
  const xpAfterFirst = profileStore.getProfile().totalXp;
  const shardsAfterFirst = profileStore.getProfile().codexShards;
  const runsAfterFirst = profileStore.getProfile().totalRuns;

  // Submitting the exact same runId again must be ignored with zero extra XP/shards/stats
  const second = progressionManager.processCompletedRun(validRun);
  assert.equal(second.processed, false);
  assert.equal(second.duplicate, true);
  assert.equal(profileStore.getProfile().totalXp, xpAfterFirst);
  assert.equal(profileStore.getProfile().codexShards, shardsAfterFirst);
  assert.equal(profileStore.getProfile().totalRuns, runsAfterFirst);
});

test('Apprentice Mode and Veteran Mode receive 100% identical permanent progression rewards', async () => {
  const appSys = await createLoadedProgression();
  const vetSys = await createLoadedProgression();

  const basePayload = {
    runId: 'run-fairness-001',
    status: 'defeat',
    finalFloor: 15,
    defeatedMonsters: 14,
    defeatedElites: 3,
    defeatedMiniBosses: 1,
    defeatedBosses: 1,
    challengesSolved: 24,
    goldCollected: 500,
  };

  const appRes = appSys.progressionManager.processCompletedRun({ ...basePayload, codingMode: 'apprentice' });
  const vetRes = vetSys.progressionManager.processCompletedRun({ ...basePayload, codingMode: 'veteran' });

  assert.equal(appRes.summary.xpGained, vetRes.summary.xpGained);
  assert.equal(appRes.summary.totalShardsGained, vetRes.summary.totalShardsGained);
  assert.equal(appRes.summary.levelResult.newLevel, vetRes.summary.levelResult.newLevel);
  assert.deepEqual(
    appRes.summary.newlyCompletedMilestones.map((m) => m.id),
    vetRes.summary.newlyCompletedMilestones.map((m) => m.id)
  );
  assert.deepEqual(
    appRes.summary.newlyUnlockedContent.map((u) => u.id),
    vetRes.summary.newlyUnlockedContent.map((u) => u.id)
  );
});

test('Phase 08 RunManager integrates with ProgressionManager and run resets never wipe permanent profile data', async () => {
  const storage = createMockStorage();
  const eventBus = new EventBus();
  const profileStore = new PlayerProfileStore({ storage, eventBus });
  const progressionManager = new ProgressionManager({ profileStore, eventBus });
  await progressionManager.loadData({ readJson: async (p) => readDataJson(p) });

  const rewardManager = new RewardManager({ eventBus });
  await rewardManager.loadData({ readJson: async (p) => readDataJson(p) });

  const encounterCatalog = new EncounterCatalog();
  await encounterCatalog.loadData({ readJson: async (p) => readDataJson(p) });

  const runManager = new RunManager({
    eventBus,
    encounterCatalog,
    rewardManager,
    profileStore,
    progressionManager,
  });
  await runManager.loadData({ readJson: async (p) => readDataJson(p) });

  runManager.startRun({ codingMode: 'veteran', seed: 'P9-INTEGRATION', playerName: 'ArchMage' });
  runManager.beginCurrentEncounter();
  runManager.handleCombatResult({
    outcome: 'victory',
    victory: true,
    rewardEligible: true,
    turnsTaken: 2,
    challengesSolved: 2,
    codingMode: 'veteran',
    monster: { name: 'Syntax Slime', type: 'Syntax', tier: 'normal' },
    player: { remainingHp: 90 },
  });
  const offer = rewardManager.getPendingOffer();
  rewardManager.claimReward(offer.choices[0].rewardId);
  runManager.onRewardClaimed();
  runManager.advanceToNextFloor();

  // Defeat on Floor 2 automatically triggers Phase 09 post-run progression
  const def = runManager.handleCombatResult({
    outcome: 'defeat',
    victory: false,
    rewardEligible: false,
    turnsTaken: 3,
    challengesSolved: 1,
    codingMode: 'veteran',
    monster: { name: 'Logic Goblin', type: 'Conditions', tier: 'normal' },
    player: { remainingHp: 0 },
  });

  assert.equal(def.outcome, 'defeat');
  assert.equal(def.progression.processed, true);
  assert.ok(def.progression.summary.xpGained > 0);
  const xpAfterDefeat = profileStore.getProfile().totalXp;
  const runsAfterDefeat = profileStore.getProfile().totalRuns;
  assert.equal(runsAfterDefeat, 1, 'RunManager + ProgressionManager must not double-count totalRuns');

  // Abandoning/resetting run state clears run gold/relics/floor but preserves 100% of permanent profile
  runManager.abandonRun();
  assert.equal(runManager.getSnapshot().run.currentFloor, 0);
  assert.equal(rewardManager.currencyManager.getGold(), 0);
  assert.equal(profileStore.getProfile().totalXp, xpAfterDefeat);
  assert.equal(profileStore.getProfile().totalRuns, 1);
  assert.equal(profileStore.getProfile().highestFloor, 2);
});

test('Phase 09 progression modules contain zero dynamic JS execution and Sprite Forge remains internal', () => {
  const files = fs
    .readdirSync(path.join(ROOT, 'js/progression'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => path.join(ROOT, 'js/progression', f));

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\beval\s*\(|new\s+Function\s*\(/.test(src), false, `Forbidden dynamic execution in ${file}`);
  }

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/sprite-forge|sprite forge|challenge-tester/i.test(html), false);
});
