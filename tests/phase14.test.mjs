/**
 * DEBUG DUNGEON — Phase 14 Automated Verification Suite
 * Tests Save System (3 isolated slots), Active Run Checkpoint Save & Continue,
 * Backup Export & Validated Import (with v1->v2 migration & corruption/version rejection),
 * Player Statistics (4 categories + anti-double-counting), Run History,
 * In-Game Discovery Codex (Monsters, Items/Equipment, Relics, Coding Records with zero leakage),
 * Achievement/Milestone persistence, and security invariants.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { EventBus } from '../js/core/eventBus.js';
import { SettingsManager } from '../js/core/settingsManager.js';
import { PlayerProfileStore, ProgressionManager } from '../js/progression/index.js';
import { RewardManager } from '../js/rewards/index.js';
import { InventoryManager, EquipmentManager, ConsumableManager } from '../js/inventory/index.js';
import { SkillManager } from '../js/skills/index.js';
import { EncounterCatalog } from '../js/monsters/index.js';
import { RunManager } from '../js/dungeon/run-manager.js';
import {
  SAVE_FORMAT_ID,
  SAVE_FORMAT_VERSION,
  SAVE_SLOT_IDS,
  StatisticsManager,
  RunHistoryManager,
  CodexManager,
  RunSaveManager,
  SaveManager,
  parseAndValidateBackupJson,
  validateActiveRunSnapshot,
} from '../js/save-system/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function createMemoryStorage() {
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
    clear() {
      map.clear();
    },
  };
}

function loadSkillJsonFixtures() {
  const skillsDir = path.join(ROOT, 'data', 'skills');
  return {
    active: JSON.parse(fs.readFileSync(path.join(skillsDir, 'active-skills.json'), 'utf8')),
    passive: JSON.parse(fs.readFileSync(path.join(skillsDir, 'passive-skills.json'), 'utf8')),
    utility: JSON.parse(fs.readFileSync(path.join(skillsDir, 'utility-skills.json'), 'utf8')),
    trees: JSON.parse(fs.readFileSync(path.join(skillsDir, 'skill-trees.json'), 'utf8')),
    synergies: JSON.parse(fs.readFileSync(path.join(skillsDir, 'skill-synergies.json'), 'utf8')),
    buildConfig: JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'builds', 'build-config.json'), 'utf8')),
  };
}

function loadAllChallenges() {
  const dir = path.join(ROOT, 'data', 'challenges');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  const all = [];
  for (const f of files) {
    const parsed = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (Array.isArray(parsed)) all.push(...parsed);
    else if (Array.isArray(parsed.challenges)) all.push(...parsed.challenges);
  }
  return all;
}

function readDataJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', relPath), 'utf8'));
}

async function createFullStack(storage = createMemoryStorage()) {
  const eventBus = new EventBus(50);
  const settingsManager = new SettingsManager({ storage, eventBus });
  const profileStore = new PlayerProfileStore({ storage, eventBus });
  const progressionManager = new ProgressionManager({ profileStore, eventBus });
  await progressionManager.loadData({ readJson: async (p) => readDataJson(p) });
  const rewardManager = new RewardManager({ eventBus });
  await rewardManager.loadData({ readJson: async (p) => readDataJson(p) });

  const inventoryManager = new InventoryManager({
    eventBus,
    rarityManager: rewardManager.rarityManager,
  });
  await inventoryManager.loadData({ readJson: async (p) => readDataJson(p) });

  const equipmentManager = new EquipmentManager({ inventoryManager, eventBus });
  const consumableManager = new ConsumableManager({ inventoryManager, eventBus });
  const skillManager = new SkillManager({ storage, eventBus, profileStore });
  await skillManager.loadData({ readJson: async (p) => readDataJson(p) });

  const encounterCatalog = new EncounterCatalog();
  await encounterCatalog.loadData({ readJson: async (p) => readDataJson(p) });

  const runManager = new RunManager({
    eventBus,
    encounterCatalog,
    rewardManager,
    profileStore,
    progressionManager,
    inventoryManager,
    equipmentManager,
    consumableManager,
    skillManager,
  });
  await runManager.loadData({ readJson: async (p) => readDataJson(p) });

  const statisticsManager = new StatisticsManager({ eventBus });
  const runHistoryManager = new RunHistoryManager({ eventBus });
  const codexManager = new CodexManager({ eventBus });

  const saveManager = new SaveManager({
    storage,
    eventBus,
    profileStore,
    settingsManager,
    skillManager,
    statisticsManager,
    runHistoryManager,
    codexManager,
    runManager,
    rewardManager,
    inventoryManager,
    equipmentManager,
    consumableManager,
  });

  return {
    storage,
    eventBus,
    settingsManager,
    profileStore,
    progressionManager,
    rewardManager,
    inventoryManager,
    equipmentManager,
    consumableManager,
    skillManager,
    encounterCatalog,
    runManager,
    statisticsManager,
    runHistoryManager,
    codexManager,
    saveManager,
  };
}

test('Phase 14.1: Multi-slot profile creation (3 slots) & accidental overwrite protection', async () => {
  const stack = await createFullStack();
  assert.deepEqual(SAVE_SLOT_IDS, ['slot-1', 'slot-2', 'slot-3']);

  stack.saveManager.initializeActiveSlot();
  const c1 = stack.saveManager.createNewProfile('slot-2', 'Shadow Architect');
  assert.equal(c1.success, true);
  assert.equal(stack.profileStore.getProfile().name, 'Shadow Architect');
  assert.equal(stack.saveManager.getActiveSlotId(), 'slot-2');

  // Must refuse accidental overwrite of occupied slot-2
  const blocked = stack.saveManager.createNewProfile('slot-2', 'Accidental Overwrite');
  assert.equal(blocked.success, false);
  assert.match(blocked.reason, /already contains/i);

  // Create slot-3 cleanly
  const c3 = stack.saveManager.createNewProfile('slot-3', 'Void Runner');
  assert.equal(c3.success, true);

  const summaries = stack.saveManager.getSlotSummaries();
  assert.equal(summaries.length, 3);
  assert.equal(summaries.filter((s) => s.occupied).length, 3);
  assert.equal(summaries[1].name, 'Shadow Architect');
  assert.equal(summaries[2].name, 'Void Runner');
});

test('Phase 14.2: Permanent progression, skills, settings & milestones persist across simulated browser refresh', async () => {
  const sharedStorage = createMemoryStorage();
  const stackA = await createFullStack(sharedStorage);
  stackA.saveManager.initializeActiveSlot();

  // Advance permanent progression, unlock a skill, earn milestone, change settings
  stackA.profileStore.update({ name: 'CONTZ104', preferredCodingMode: 'veteran' });
  const runOutcome = stackA.progressionManager.processCompletedRun({
    runId: 'run-p14-persist-1',
    status: 'defeat',
    finalFloor: 12,
    defeatedMonsters: 9,
    defeatedElites: 2,
    defeatedMiniBosses: 1,
    defeatedBosses: 1,
    goldCollected: 250,
    codingMode: 'veteran',
  });
  assert.equal(runOutcome.processed, true);
  assert.ok(runOutcome.summary.newlyCompletedMilestones.length >= 1, 'At least one milestone unlocked');

  stackA.skillManager.syncFromProfile(stackA.profileStore.getProfile());
  const firstActiveId = stackA.skillManager.database.getAllSkills().find((s) => s.category === 'active' && (s.prerequisites || []).length === 0).id;
  const unlockRes = stackA.skillManager.unlockOrUpgradeSkill(firstActiveId);
  assert.equal(unlockRes.success, true);
  stackA.settingsManager.update({ textSize: 'large', masterVolume: 65 });
  stackA.saveManager.saveCurrentSlot({ includeActiveRun: false });

  // Simulate full browser reload with brand-new instances reading the same storage
  const stackB = await createFullStack(sharedStorage);
  stackB.saveManager.initializeActiveSlot();

  const loadedProfile = stackB.profileStore.getProfile();
  assert.equal(loadedProfile.name, 'CONTZ104');
  assert.equal(loadedProfile.highestFloor, 12);
  assert.ok(loadedProfile.level >= 2);
  assert.ok(loadedProfile.codexShards > 0);
  assert.ok(loadedProfile.completedMilestones.length >= 1, 'Phase 09 Milestones preserved after reload');
  assert.equal(stackB.skillManager.unlockManager.isUnlocked(firstActiveId), true);
  assert.equal(stackB.settingsManager.getSettings().textSize, 'large');
  assert.equal(stackB.settingsManager.getSettings().masterVolume, 65);
});

test('Phase 14.3 & 14.4: Active Run Checkpoint Save & Continue restores floor, HP, seed, encounter, gear, relics, gold without double-counting', async () => {
  const sharedStorage = createMemoryStorage();
  const stackA = await createFullStack(sharedStorage);
  stackA.saveManager.initializeActiveSlot();

  // Start an active dungeon run
  stackA.statisticsManager.recordRunStarted('apprentice');
  const startSnap = stackA.runManager.startRun({
    codingMode: 'apprentice',
    seed: 'PHASE14-SEED',
  });
  const originalRunId = startSnap.run.runId;

  // Mutate active run state: advance floor, adjust HP, add gold, relic, equip gear, add consumable
  const sampleRelicId = stackA.rewardManager.relicManager.getCatalog()[0].id;
  const sampleWeaponId = stackA.inventoryManager.getEquipmentCatalog().find((e) => e.slot === 'weapon').id;
  const sampleConsumableId = stackA.inventoryManager.getCatalog().find((i) => i.inventoryCategory === 'consumables').id;

  stackA.runManager.runState.currentFloor = 4;
  stackA.runManager.floorManager.currentFloor = 4;
  stackA.runManager.runState.playerHp = 73;
  stackA.rewardManager.currencyManager.addGold(145, 'test');
  stackA.rewardManager.relicManager.addRelic(sampleRelicId);
  stackA.inventoryManager.addItem(sampleWeaponId, 1);
  stackA.equipmentManager.equip(sampleWeaponId);
  stackA.inventoryManager.addItem(sampleConsumableId, 2);

  // Save checkpoint
  const saved = stackA.saveManager.saveCurrentSlot({ includeActiveRun: true });
  assert.equal(saved.success, true);
  assert.equal(saved.hasActiveRun, true);
  assert.equal(stackA.saveManager.hasContinueableRun(), true);

  // Simulate full browser reload & continue run
  const stackB = await createFullStack(sharedStorage);
  stackB.saveManager.initializeActiveSlot();
  assert.equal(stackB.saveManager.hasContinueableRun(), true);

  const preview = stackB.saveManager.getSavedRunPreview();
  assert.equal(preview.floor, 4);
  assert.equal(preview.codingMode, 'apprentice');
  assert.equal(preview.seed, 'PHASE14-SEED');

  const cont = stackB.saveManager.continueSavedRun();
  assert.equal(cont.restored, true);
  assert.equal(stackB.runManager.runState.runId, originalRunId);
  assert.equal(stackB.runManager.runState.currentFloor, 4);
  assert.equal(stackB.runManager.runState.playerHp, 73);
  assert.equal(stackB.runManager.runState.seed, 'PHASE14-SEED');
  assert.equal(stackB.rewardManager.currencyManager.getGold(), 145);
  assert.equal(stackB.rewardManager.relicManager.hasRelic(sampleRelicId), true);
  assert.equal(stackB.equipmentManager.getEquipped().weapon?.id, sampleWeaponId);
  assert.ok(stackB.inventoryManager.getQuantity(sampleConsumableId) >= 2);

  // Continuing must NOT double-count totalRuns
  assert.equal(stackB.statisticsManager.getStats().general.totalRuns, 1);
});

test('Phase 14.5: Reject invalid, corrupted, or already-ended active run snapshots', async () => {
  const runSaver = new RunSaveManager();
  assert.equal(validateActiveRunSnapshot(null).valid, false);
  assert.equal(validateActiveRunSnapshot({ run: { runId: 'r1', status: 'defeat', currentFloor: 3 } }).valid, false);
  assert.equal(validateActiveRunSnapshot({ run: { runId: 'r2', status: 'active', currentFloor: 0 } }).valid, false);
  assert.equal(
    validateActiveRunSnapshot({ run: { runId: 'r3', status: 'active', currentFloor: 2, playerHp: 0 } }).valid,
    false
  );

  const stack = await createFullStack();
  const res = runSaver.restoreActiveRun({ run: { runId: 'bad', status: 'defeat', currentFloor: 2 } }, stack);
  assert.equal(res.restored, false);
});

test('Phase 14.6: 4-category Player Statistics & anti-double-counting', () => {
  const stats = new StatisticsManager();
  stats.recordRunStarted('apprentice');
  stats.recordRunStarted('veteran');
  stats.recordFloorCompleted(1);
  stats.recordFloorCompleted(2);
  stats.recordCombatTurn({ damageDealt: 42, damageReceived: 12, healingPerformed: 20 });
  stats.recordMonsterDefeated('normal');
  stats.recordMonsterDefeated('elite');
  stats.recordMonsterDefeated('boss');
  stats.recordChallengeAttempt({ success: true }); // first attempt success
  stats.recordChallengeAttempt({ success: false }); // failed attempt
  stats.recordHintUsed();
  stats.recordChallengeAttempt({ success: true }); // retry success (not first attempt)
  stats.recordGoldCollected(120);
  stats.recordConsumableCollected(3);
  stats.syncCollectionCounts({ relicsDiscovered: 4, equipmentDiscovered: 2 });

  const firstFinal = stats.recordRunCompleted({
    runId: 'run-stat-1',
    status: 'defeat',
    finalFloor: 5,
    durationSec: 185,
  });
  const dupFinal = stats.recordRunCompleted({
    runId: 'run-stat-1',
    status: 'defeat',
    finalFloor: 5,
    durationSec: 185,
  });
  assert.equal(firstFinal, true);
  assert.equal(dupFinal, false, 'Duplicate run completion must be ignored');

  const s = stats.getStats();
  assert.equal(s.general.totalRuns, 2);
  assert.equal(s.general.totalDefeats, 1);
  assert.equal(s.general.highestFloor, 5);
  assert.equal(s.general.totalPlaytimeSec, 185);
  assert.equal(s.combat.monstersDefeated, 3);
  assert.equal(s.combat.elitesDefeated, 1);
  assert.equal(s.combat.bossesDefeated, 1);
  assert.equal(s.combat.totalDamageDealt, 42);
  assert.equal(s.coding.challengesAttempted, 3);
  assert.equal(s.coding.challengesCompleted, 2);
  assert.equal(s.coding.firstAttemptSuccesses, 1);
  assert.equal(s.coding.failedAttempts, 1);
  assert.equal(s.coding.hintsUsed, 1);
  assert.equal(s.coding.apprenticeModeUsage, 1);
  assert.equal(s.coding.veteranModeUsage, 1);
  assert.equal(s.collection.relicsDiscovered, 4);
  assert.equal(s.collection.equipmentDiscovered, 2);
  assert.equal(s.collection.consumablesCollected, 3);
  assert.equal(s.collection.totalGoldCollected, 120);
});

test('Phase 14.7: Run History records runs, prevents duplicates, and identifies best run & personal records', () => {
  const history = new RunHistoryManager();
  const r1 = history.recordRun({
    runId: 'run-h1',
    finalFloor: 4,
    defeatedMonsters: 3,
    defeatedBosses: 0,
    challengesSolved: 6,
    relicsCount: 1,
    itemsCount: 2,
    codingMode: 'apprentice',
    status: 'defeat',
    durationSec: 120,
  });
  assert.equal(r1.recorded, true);

  const dup = history.recordRun({ runId: 'run-h1', finalFloor: 99 });
  assert.equal(dup.recorded, false);
  assert.equal(dup.duplicate, true);

  history.recordRun({
    runId: 'run-h2',
    finalFloor: 15,
    defeatedMonsters: 14,
    defeatedBosses: 1,
    challengesSolved: 22,
    relicsCount: 4,
    itemsCount: 5,
    codingMode: 'veteran',
    status: 'defeat',
    durationSec: 510,
  });

  const records = history.getPersonalRecords();
  assert.equal(records.totalRecordedRuns, 2);
  assert.equal(records.bestFloor, 15);
  assert.equal(records.mostMonstersInRun, 14);
  assert.equal(records.mostBossesInRun, 1);
  assert.equal(records.bestRun.runId, 'run-h2');
});

test('Phase 14.8, 14.9 & 14.10: Discovery Codex masks undiscovered entries and never leaks hidden tests or solutions', async () => {
  const stack = await createFullStack();
  const codex = stack.codexManager;
  const challenges = loadAllChallenges();
  assert.ok(challenges.length >= 60);

  // Undiscovered monster is strictly masked
  const beforeMonsters = codex.getMonsterEntries(stack.encounterCatalog);
  assert.ok(beforeMonsters.length >= 30);
  const firstMon = beforeMonsters[0];
  assert.equal(firstMon.discovered, false);
  assert.equal(firstMon.name, '??? (Undiscovered)');
  assert.equal(firstMon.statsSummary, 'Stats: ???');

  // Discover monster -> revealed cleanly
  codex.discoverMonster(firstMon.id, { encountered: true, defeated: true });
  const afterMon = codex.getMonsterEntries(stack.encounterCatalog).find((m) => m.id === firstMon.id);
  assert.equal(afterMon.discovered, true);
  assert.notEqual(afterMon.name, '??? (Undiscovered)');
  assert.equal(afterMon.defeats, 1);

  // Item & Relic masking + discovery
  const allItems = codex.getItemEntries(stack.inventoryManager);
  assert.equal(allItems[0].discovered, false);
  assert.equal(allItems[0].effectSummary, 'Effect: ???');
  codex.discoverItem(allItems[0].id, 2);
  const foundItem = codex.getItemEntries(stack.inventoryManager).find((i) => i.id === allItems[0].id);
  assert.equal(foundItem.discovered, true);
  assert.equal(foundItem.timesCollected, 2);

  const allRelics = codex.getRelicEntries(stack.rewardManager);
  assert.equal(allRelics[0].discovered, false);
  codex.discoverRelic(allRelics[0].id);
  const foundRelic = codex.getRelicEntries(stack.rewardManager).find((r) => r.id === allRelics[0].id);
  assert.equal(foundRelic.discovered, true);

  // Coding Challenge Records: record apprentice + veteran completions and verify zero leakage
  const sampleCh = challenges[0];
  codex.recordChallengeResult(sampleCh.id, {
    codingMode: 'apprentice',
    success: true,
    isFirstAttempt: true,
    instructionsUsed: 4,
  });
  codex.recordChallengeResult(sampleCh.id, {
    codingMode: 'veteran',
    success: true,
    isFirstAttempt: false,
    instructionsUsed: 3,
  });

  const chEntries = codex.getChallengeEntries(challenges);
  const rec = chEntries.find((c) => c.id === sampleCh.id);
  assert.equal(rec.completed, true);
  assert.equal(rec.apprenticeCompleted, true);
  assert.equal(rec.veteranCompleted, true);
  assert.equal(rec.bestInstructions, 3);
  for (const entry of chEntries) {
    assert.equal('solutionReference' in entry, false, 'Codex must NEVER expose solutionReference');
    assert.equal('testCases' in entry, false, 'Codex must NEVER expose hidden testCases');
  }
});

test('Phase 14.11–14.15: Export JSON, Import valid JSON (incl. v1->v2 migration), reject malformed/future versions, rename & confirmed delete', async () => {
  const stack = await createFullStack();
  stack.saveManager.initializeActiveSlot();
  stack.profileStore.update({ name: 'ExporterHero' });
  stack.codexManager.discoverRelic('rel_iron_sigil');
  stack.statisticsManager.recordGoldCollected(999);
  stack.saveManager.saveCurrentSlot({ includeActiveRun: false });

  // Export JSON backup
  const exported = stack.saveManager.exportSaveJson('slot-1');
  assert.equal(exported.ok, true);
  assert.equal(exported.wrapper.format, SAVE_FORMAT_ID);
  assert.equal(exported.wrapper.saveVersion, SAVE_FORMAT_VERSION);

  // Import into slot-2 without harming slot-1
  const imported = stack.saveManager.importSaveJson(exported.json, 'slot-2');
  assert.equal(imported.success, true);
  assert.equal(imported.profileName, 'ExporterHero');

  // Test v1 -> v2 save migration cleanly
  const legacyV1 = JSON.stringify({
    format: SAVE_FORMAT_ID,
    saveVersion: 1,
    slotData: {
      profile: { name: 'LegacyCoder', level: 4, totalXp: 500, highestFloor: 9 },
      statistics: { general: { totalRuns: 3 } },
      runHistory: [],
      codex: {},
    },
  });
  const migrated = stack.saveManager.importSaveJson(legacyV1, 'slot-3');
  assert.equal(migrated.success, true);
  assert.equal(migrated.migratedFromVersion, 1);

  // Reject malformed JSON, wrong format, and incompatible future version
  assert.equal(stack.saveManager.importSaveJson('{not valid json').success, false);
  assert.equal(stack.saveManager.importSaveJson(JSON.stringify({ format: 'OTHER_GAME', saveVersion: 2 })).success, false);

  const futureBackup = JSON.stringify({
    format: SAVE_FORMAT_ID,
    saveVersion: 99,
    slotData: { profile: { name: 'FutureBot' } },
  });
  const futureRes = stack.saveManager.importSaveJson(futureBackup, 'slot-3');
  assert.equal(futureRes.success, false);
  assert.equal(futureRes.incompatibleVersion, true);

  // Prototype-pollution keys stripped cleanly by schema parser
  const polluted = JSON.stringify({
    format: SAVE_FORMAT_ID,
    saveVersion: 2,
    slotData: {
      profile: { name: 'SafeName', __proto__: { hacked: true }, constructor: { bad: true } },
    },
  });
  const checkClean = parseAndValidateBackupJson(polluted);
  assert.equal(checkClean.ok, true);
  assert.equal(({}).hacked, undefined);

  // Rename slot-2
  const renamed = stack.saveManager.renameSlot('slot-2', 'RenamedMage');
  assert.equal(renamed.success, true);
  assert.equal(stack.saveManager.getSlotSummaries()[1].name, 'RenamedMage');

  // Delete requires explicit confirmed: true and must not touch slot-1
  const refusedDel = stack.saveManager.deleteSlot('slot-2', { confirmed: false });
  assert.equal(refusedDel.success, false);
  const okDel = stack.saveManager.deleteSlot('slot-2', { confirmed: true });
  assert.equal(okDel.success, true);
  const afterDel = stack.saveManager.getSlotSummaries();
  assert.equal(afterDel[1].occupied, false);
  assert.equal(afterDel[0].occupied, true);
  assert.equal(afterDel[0].name, 'ExporterHero');
});

test('Phase 14.17: Security & Internal Tool Separation invariants', () => {
  const saveDir = path.join(ROOT, 'js', 'save-system');
  const files = fs.readdirSync(saveDir).filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 7);

  for (const file of files) {
    const src = fs.readFileSync(path.join(saveDir, file), 'utf8');
    assert.equal(/\beval\s*\(/.test(src), false, `${file} must never call eval()`);
    assert.equal(/new\s+Function\s*\(/.test(src), false, `${file} must never call new Function()`);
  }

  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/sprite-forge|sprite forge|challenge-tester/i.test(indexHtml), false);
});
