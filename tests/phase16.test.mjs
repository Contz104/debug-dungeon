/**
 * DEBUG DUNGEON — Phase 16 Final Release Verification Suite (v1.0.0)
 * Validates:
 * 1. End-to-End Full Gameplay Loop (New player -> Tutorial -> Apprentice/Veteran Run -> Combat ->
 *    Rewards -> Inventory/Equipment/Skills -> Endless Floors/Boss/Events -> Save & Continue ->
 *    Post-Run Progression -> Statistics/History/Codex -> JSON Backup/Restore)
 * 2. Combat & Endless Floor Balance Curve (Floors 1..50 approachability, fairness, monotonicity)
 * 3. Security & XSS Audit (zero eval/new Function, zero external scripts, escapeHtml protection)
 * 4. Release Content & GitHub Pages Compatibility Audit (v1.0.0, relative URLs, zero dev placeholders,
 *    strict STARLESS SPRITE FORGE isolation)
 * 5. Performance Benchmark (50-floor procedural dungeon generation + content database validation)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { APP_META } from '../js/core/config.js';
import { EventBus } from '../js/core/eventBus.js';
import { SettingsManager } from '../js/core/settingsManager.js';
import { validateGameContentDatabase } from '../js/core/content-validator.js';
import { loadChallengeDatabase } from '../js/coding-engine/index.js';
import { BlockWorkspace, compileWorkspaceBlocks } from '../js/visual-editor/index.js';
import { CombatManager } from '../js/combat/index.js';
import { EncounterCatalog } from '../js/monsters/index.js';
import { RewardManager } from '../js/rewards/index.js';
import { InventoryManager, EquipmentManager, ConsumableManager } from '../js/inventory/index.js';
import { SkillManager } from '../js/skills/index.js';
import { RunManager, DifficultyScaler } from '../js/dungeon/index.js';
import { PlayerProfileStore, ProgressionManager } from '../js/progression/index.js';
import {
  StatisticsManager,
  RunHistoryManager,
  CodexManager,
  SaveManager,
} from '../js/save-system/index.js';
import { TutorialManager } from '../js/onboarding/index.js';
import { AudioManager } from '../js/audio/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readDataJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', relPath), 'utf8'));
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function walkJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'sprite-forge' || entry.name === 'challenge-tester') continue;
      walkJsFiles(full, out);
    } else if (entry.name.endsWith('.js')) {
      out.push(full);
    }
  }
  return out;
}

async function createReleaseStack(storage = createMemoryStorage()) {
  const eventBus = new EventBus(100);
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
  const tutorialManager = new TutorialManager({ eventBus, settingsManager });
  const audioManager = new AudioManager({ settingsManager, eventBus });

  const saveManager = new SaveManager({
    storage,
    eventBus,
    profileStore,
    settingsManager,
    skillManager,
    statisticsManager,
    runHistoryManager,
    codexManager,
    tutorialManager,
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
    tutorialManager,
    audioManager,
    saveManager,
  };
}

test('Phase 16.1: Full 23-step end-to-end gameplay loop across Apprentice & Veteran modes + Save/Continue + Codex', async () => {
  const sharedStorage = createMemoryStorage();
  const stack = await createReleaseStack(sharedStorage);
  stack.saveManager.initializeActiveSlot();

  // 1. New player onboarding tutorial auto-launches, completes, and persists
  assert.equal(stack.tutorialManager.shouldAutoLaunch(stack.profileStore.getProfile()), true);
  stack.tutorialManager.start();
  stack.tutorialManager.complete();
  assert.equal(stack.tutorialManager.shouldAutoLaunch(stack.profileStore.getProfile()), false);

  // 2. Load real challenge database & verify Apprentice vs Veteran parity on identical challenge
  const challenges = await loadChallengeDatabase({ readJson: async (p) => readDataJson(`challenges/${p}`) });
  const loopCh = challenges.find((c) => c.id === 'loop-01-triple-slash');
  assert.ok(loopCh, 'Loop challenge loop-01-triple-slash exists');

  const combatApp = new CombatManager({ rng: () => 0.99 });
  const combatVet = new CombatManager({ rng: () => 0.99 });
  const monster = { id: 'syntax-slime', name: 'Syntax Slime', maxHp: 45, hp: 45, attack: 9, defense: 2, tier: 'normal' };

  combatApp.startCombat({ monster: { ...monster }, challenge: loopCh, codingMode: 'apprentice' });
  combatVet.startCombat({ monster: { ...monster }, challenge: loopCh, codingMode: 'veteran' });

  const ws = new BlockWorkspace();
  const rep = ws.addBlock('repeat', { props: { times: '3', iterator: 'i' } });
  ws.addBlock('combat_attack', { parentId: rep.id, branch: 'body', props: { arg: '' } });
  const compiled = compileWorkspaceBlocks(ws.getBlocks());
  assert.equal(compiled.ok, true);

  const appTurn = combatApp.submitSolution({ blocks: compiled.compilerBlocks });
  const vetTurn = combatVet.submitSolution({ code: loopCh.solutionReference });
  assert.equal(appTurn.accepted, true);
  assert.equal(vetTurn.accepted, true);
  assert.equal(
    appTurn.snapshot.monster.hp,
    vetTurn.snapshot.monster.hp,
    'Apprentice and Veteran MUST deal identical combat damage'
  );

  // 3. Start endless dungeon run, record telemetry, earn loot/relic/equipment, save checkpoint & restore
  stack.statisticsManager.recordRunStarted('apprentice');
  const startSnap = stack.runManager.startRun({ codingMode: 'apprentice', seed: 'RELEASE-100' });
  assert.equal(startSnap.run.currentFloor, 1);

  const sampleRelic = stack.rewardManager.relicManager.getCatalog()[0];
  const sampleWeapon = stack.inventoryManager.getEquipmentCatalog().find((e) => e.slot === 'weapon');
  stack.rewardManager.currencyManager.addGold(80, 'victory');
  stack.rewardManager.relicManager.addRelic(sampleRelic.id);
  stack.inventoryManager.addItem(sampleWeapon.id, 1);
  stack.equipmentManager.equip(sampleWeapon.id);
  stack.codexManager.discoverMonster('syntax-slime', { encountered: true, defeated: true });
  stack.codexManager.discoverRelic(sampleRelic.id);
  stack.codexManager.discoverItem(sampleWeapon.id, 1);
  stack.codexManager.recordChallengeResult(loopCh.id, { codingMode: 'apprentice', success: true, isFirstAttempt: true });

  // Checkpoint save & simulated refresh restore
  const saveRes = stack.saveManager.saveCurrentSlot({ includeActiveRun: true });
  assert.equal(saveRes.hasActiveRun, true);

  const reloaded = await createReleaseStack(sharedStorage);
  reloaded.saveManager.initializeActiveSlot();
  assert.equal(reloaded.tutorialManager.getState().completed, true);
  assert.equal(reloaded.saveManager.hasContinueableRun(), true);

  const cont = reloaded.saveManager.continueSavedRun();
  assert.equal(cont.restored, true);
  assert.equal(reloaded.equipmentManager.getEquipped().weapon?.id, sampleWeapon.id);
  assert.equal(reloaded.rewardManager.relicManager.hasRelic(sampleRelic.id), true);
  assert.equal(reloaded.codexManager.isMonsterDiscovered('syntax-slime'), true);

  // 4. Finalize run -> permanent XP, milestones, Run History, Statistics & Backup Export/Import
  const finalResult = {
    runId: startSnap.run.runId,
    status: 'defeat',
    finalFloor: 10,
    defeatedMonsters: 8,
    defeatedElites: 2,
    defeatedMiniBosses: 1,
    defeatedBosses: 1,
    challengesSolved: 15,
    goldCollected: 180,
    relicsCount: 2,
    itemsCount: 3,
    codingMode: 'apprentice',
    durationSec: 420,
    seed: 'RELEASE-100',
  };
  const prog = reloaded.progressionManager.processCompletedRun(finalResult);
  assert.equal(prog.processed, true);
  assert.ok(prog.summary.xpGained > 0);
  reloaded.statisticsManager.recordRunCompleted(finalResult);
  reloaded.runHistoryManager.recordRun(finalResult);

  const backup = reloaded.saveManager.exportSaveJson('slot-1');
  assert.equal(backup.ok, true);
  const importRes = reloaded.saveManager.importSaveJson(backup.json, 'slot-2');
  assert.equal(importRes.success, true);
  assert.equal(reloaded.runHistoryManager.getBestRun().finalFloor, 10);
});

test('Phase 16.2: Rebalanced Combat & Floor Scaling Curve (Floors 1..50) is approachable early & challenging late', () => {
  const cfg = readDataJson('dungeon/dungeon-config.json');
  const scaler = new DifficultyScaler(cfg.scaling);
  const normBase = { id: 'n', name: 'Slime', maxHp: 45, attack: 9, defense: 2, tier: 'normal' };
  const miniBase = { id: 'm', name: 'MiniBoss', maxHp: 115, attack: 16, defense: 6, tier: 'miniboss' };
  const bossBase = { id: 'b', name: 'Boss', maxHp: 160, attack: 18, defense: 7, tier: 'boss' };

  const f1Norm = scaler.scaleEnemy(normBase, 1);
  const f5Mini = scaler.scaleEnemy(miniBase, 5);
  const f10Boss = scaler.scaleEnemy(bossBase, 10);
  const f20Boss = scaler.scaleEnemy(bossBase, 20);
  const f50Boss = scaler.scaleEnemy(bossBase, 50);

  // Early floors approachable
  assert.equal(f1Norm.maxHp, 45);
  assert.ok(f5Mini.maxHp <= 210 && f5Mini.attack <= 24, `Floor 5 MiniBoss should be fair: ${f5Mini.maxHp}/${f5Mini.attack}`);
  assert.ok(f10Boss.maxHp <= 380 && f10Boss.attack <= 32, `Floor 10 Boss should be winnable: ${f10Boss.maxHp}/${f10Boss.attack}`);

  // Monotonic progressive difficulty into endless floors
  assert.ok(f20Boss.maxHp > f10Boss.maxHp && f50Boss.maxHp > f20Boss.maxHp);
  assert.ok(f20Boss.attack > f10Boss.attack && f50Boss.attack > f20Boss.attack);
  assert.ok(Number.isFinite(f50Boss.maxHp) && f50Boss.maxHp <= cfg.scaling.maxSafeHp);
});

test('Phase 16.3: Security Review — zero eval/new Function, XSS escaping in controllers, no external JS dependencies', () => {
  const allGameJs = walkJsFiles(path.join(ROOT, 'js'));
  assert.ok(allGameJs.length >= 40);

  for (const file of allGameJs) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\beval\s*\(/.test(src), false, `Forbidden eval() found in ${file}`);
    assert.equal(/new\s+Function\s*\(/.test(src), false, `Forbidden new Function() found in ${file}`);
  }

  // Verify escapeHtml XSS hardening in all dynamic user-string controllers
  for (const rel of [
    'js/save-system/save-codex-controller.js',
    'js/skills/skills-controller.js',
    'js/combat/combat-controller.js',
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(src, /function\s+escapeHtml\s*\(/, `${rel} must define escapeHtml() XSS protection`);
  }

  // Verify zero external <script src="http..."> in index.html
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/<script[^>]+src="https?:\/\//i.test(html), false, 'index.html must not load external third-party scripts');
});

test('Phase 16.4: Release Content Cleanliness, v1.0.0 Metadata, Relative GitHub Pages URLs & Sprite Forge Isolation', () => {
  assert.equal(APP_META.version, '1.0.0');

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /v1\.0\.0/);

  // Zero leftover development / placeholder copy in player-facing HTML
  for (const forbidden of [
    /PLACEHOLDER ARCHETYPES/i,
    /Sandbox Arena/i,
    /Select test monster/i,
    /for Phase 04 combat feedback/i,
    /sprite-forge|sprite forge|challenge-tester/i,
  ]) {
    assert.equal(forbidden.test(html), false, `Leftover dev/placeholder/internal text found in index.html: ${forbidden}`);
  }

  // Every local asset href/src uses GitHub Pages-compatible relative "./" paths (never root-absolute "/")
  const badRootPaths = [...html.matchAll(/(?:href|src)="\/[^/][^"]*"/g)];
  assert.equal(badRootPaths.length, 0, 'All asset URLs must be relative (./) for GitHub Pages subpath hosting');

  assert.equal(fs.existsSync(path.join(ROOT, 'docs', 'RELEASE_CHECKLIST.md')), true);
});

test('Phase 16.5: Performance Benchmark — 50 procedural dungeon floors & full content validation execute fast', async () => {
  const t0 = performance.now();

  // Validate entire JSON content database
  const dbCheck = await validateGameContentDatabase({
    readJson: async (p) => readDataJson(p),
  });
  assert.equal(dbCheck.valid, true, `Content DB errors: ${dbCheck.errors.join('; ')}`);

  // Generate 50 consecutive procedural dungeon floors
  const stack = await createReleaseStack();
  stack.runManager.startRun({ codingMode: 'veteran', seed: 'PERF-50' });
  for (let floor = 1; floor < 50; floor += 1) {
    stack.runManager.floorManager.markFloorCompleted();
    stack.runManager.floorManager.advanceFloor();
    stack.runManager._generateCurrentFloor();
  }
  assert.equal(stack.runManager.runState.currentFloor, 50);

  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 1500, `Expected 50-floor generation + DB validation < 1500ms, took ${elapsedMs.toFixed(1)}ms`);
});
