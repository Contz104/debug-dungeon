import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { EventBus } from '../js/core/eventBus.js';
import { PlayerProfileStore } from '../js/progression/playerProfile.js';
import { RewardManager } from '../js/rewards/index.js';
import { EncounterCatalog } from '../js/monsters/index.js';
import {
  SeededRandom,
  FloorManager,
  BossScheduler,
  DifficultyScaler,
  EnvironmentManager,
  SpecialEncounterManager,
  RunManager,
  RUN_LIFECYCLE,
} from '../js/dungeon/index.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function readJsonLocal(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', relPath), 'utf8'));
}

async function createLoadedSystems() {
  const bus = new EventBus();
  const mockStorageMap = new Map();
  const mockStorage = {
    getItem: (k) => (mockStorageMap.has(k) ? mockStorageMap.get(k) : null),
    setItem: (k, v) => mockStorageMap.set(k, String(v)),
  };
  const profileStore = new PlayerProfileStore({ storage: mockStorage, eventBus: bus });
  profileStore.update({ name: 'EndlessHero', highestFloor: 2, totalRuns: 3 });

  const catalog = new EncounterCatalog();
  await catalog.loadData({ readJson: async (p) => readJsonLocal(p) });

  const rewardManager = new RewardManager({ eventBus: bus });
  await rewardManager.loadData({ readJson: async (p) => readJsonLocal(p) });

  const runManager = new RunManager({
    eventBus: bus,
    encounterCatalog: catalog,
    rewardManager,
    profileStore,
  });
  await runManager.loadData({ readJson: async (p) => readJsonLocal(p) });

  return { bus, profileStore, catalog, rewardManager, runManager };
}

test('SeededRandom produces reproducible sequences and rejects invalid probability distributions', () => {
  const a = new SeededRandom('STARLESS-104');
  const b = new SeededRandom('STARLESS-104');

  const seqA = Array.from({ length: 12 }, () => a.next());
  const seqB = Array.from({ length: 12 }, () => b.next());
  assert.deepEqual(seqA, seqB);

  assert.throws(() => a.weightedPick([]), RangeError);
  assert.throws(() => a.weightedPick([{ value: 'x', weight: -1 }]), RangeError);
  assert.throws(() => a.weightedPick([{ value: 'x', weight: 0 }]), RangeError);
});

test('FloorManager supports unlimited floors (150+) and blocks premature or post-defeat advancement', () => {
  const fm = new FloorManager();
  fm.startRun();
  assert.equal(fm.currentFloor, 1);

  // Cannot advance before completing Floor 1
  assert.equal(fm.advanceFloor().ok, false);

  for (let i = 1; i <= 150; i += 1) {
    assert.equal(fm.currentFloor, i);
    assert.equal(fm.markFloorCompleted().ok, true);
    assert.equal(fm.advanceFloor().ok, true);
  }
  assert.equal(fm.currentFloor, 151, 'Must support unlimited endless floor numbers');

  fm.lockProgression();
  assert.equal(fm.advanceFloor().ok, false);
});

test('BossScheduler schedules Mini Bosses (5, 15, 25) & Bosses (10, 20, 30) without consecutive duplicates', async () => {
  const { catalog } = await createLoadedSystems();
  const scheduler = new BossScheduler();
  const bosses = catalog.bossManager.getAllBosses();
  const rng = new SeededRandom('BOSS-TEST');

  assert.equal(scheduler.getMilestoneType(1), null);
  assert.equal(scheduler.getMilestoneType(5), 'miniboss');
  assert.equal(scheduler.getMilestoneType(10), 'boss');
  assert.equal(scheduler.getMilestoneType(15), 'miniboss');
  assert.equal(scheduler.getMilestoneType(20), 'boss');
  assert.equal(scheduler.getMilestoneType(100), 'boss');

  const pickedIds = [];
  for (const floor of [10, 20, 30, 40, 50]) {
    const b = scheduler.selectBossForFloor(floor, bosses, rng);
    assert.ok(b);
    if (pickedIds.length > 0) {
      assert.notEqual(b.id, pickedIds[pickedIds.length - 1], 'Consecutive boss floors must not duplicate');
    }
    pickedIds.push(b.id);
  }
});

test('DifficultyScaler scales gradually across Floor 1 to Floor 1000 without overflow or NaN', () => {
  const scaler = new DifficultyScaler();
  const base = { id: 'slime', name: 'Slime', tier: 'normal', maxHp: 45, hp: 45, attack: 9, defense: 2 };

  const f1 = scaler.scaleEnemy(base, 1);
  const f10 = scaler.scaleEnemy(base, 10);
  const f50 = scaler.scaleEnemy(base, 50);
  const f1000 = scaler.scaleEnemy(base, 1000);

  assert.equal(f1.maxHp, 45, 'Floor 1 remains accessible baseline');
  assert.ok(f10.maxHp > f1.maxHp);
  assert.ok(f50.maxHp > f10.maxHp);
  assert.ok(f1000.maxHp <= scaler.config.maxSafeHp && Number.isFinite(f1000.maxHp));
  assert.ok(f1000.attack <= scaler.config.maxSafeStat && Number.isFinite(f1000.attack));
  assert.deepEqual(scaler.getChallengeDifficultiesForFloor(1), ['Easy']);
  assert.deepEqual(scaler.getChallengeDifficultiesForFloor(25), ['Hard', 'Expert']);
});

test('EnvironmentManager loads 6 environments and shifts zones without consecutive visual duplicates', async () => {
  const envs = readJsonLocal('dungeon/environments.json');
  assert.equal(envs.length, 6);

  const envMgr = new EnvironmentManager(envs, 5);
  const rng = new SeededRandom('ENV-CHECK');

  // Floors 1..5 share zone 0; Floor 6 shifts to a different zone
  const f1 = envMgr.getEnvironmentForFloor(1, rng);
  const f5 = envMgr.getEnvironmentForFloor(5, rng);
  const f6 = envMgr.getEnvironmentForFloor(6, rng);
  const f11 = envMgr.getEnvironmentForFloor(11, rng);

  assert.equal(f1.id, f5.id);
  assert.notEqual(f5.id, f6.id);
  assert.notEqual(f6.id, f11.id);
});

test('Seeded encounter generation is 100% reproducible across Floors 1..25 and always produces valid enemies', async () => {
  const sysA = await createLoadedSystems();
  const sysB = await createLoadedSystems();

  const rngA = new SeededRandom('REPRO-SEED-2026');
  const rngB = new SeededRandom('REPRO-SEED-2026');

  for (let floor = 1; floor <= 25; floor += 1) {
    const eA = sysA.runManager.encounterGenerator.generateFloorEncounter({ floor, rng: rngA });
    const eB = sysB.runManager.encounterGenerator.generateFloorEncounter({ floor, rng: rngB });

    assert.equal(eA.encounterId, eB.encounterId);
    assert.equal(eA.type, eB.type);
    assert.equal(eA.environment.id, eB.environment.id);

    if (eA.type === 'special') {
      assert.ok(eA.specialEncounter);
    } else {
      assert.ok(eA.enemy && eA.enemy.maxHp > 0 && eA.enemy.attack > 0);
    }

    if (floor === 5 || floor === 15 || floor === 25) assert.equal(eA.type, 'miniboss');
    if (floor === 10 || floor === 20) assert.equal(eA.type, 'boss');
  }
});

test('SpecialEncounterManager resolves Rest Area, Treasure Chamber, and Ancient Shrine via RunState & RewardManager', async () => {
  const { runManager, rewardManager } = await createLoadedSystems();
  runManager.startRun({ codingMode: 'veteran', seed: 'SPEC-TEST' });

  const specMgr = new SpecialEncounterManager();
  runManager.runState.playerHp = 50;

  // 1. Rest Area heals cleanly without exceeding maxHp
  const rest = specMgr.createEncounter('rest-area', { floor: 2 });
  const r1 = specMgr.resolveChoice({
    encounter: rest,
    choiceId: 'rest-heal',
    runState: runManager.runState,
    rewardManager,
  });
  assert.equal(r1.success, true);
  assert.equal(runManager.runState.playerHp, 85);

  // 2. Treasure Chamber adds gold + item
  const treasure = specMgr.createEncounter('treasure-chamber', { floor: 3 });
  const r2 = specMgr.resolveChoice({
    encounter: treasure,
    choiceId: 'treasure-gold',
    runState: runManager.runState,
    rewardManager,
  });
  assert.equal(r2.success, true);
  assert.ok(rewardManager.currencyManager.getGold() >= 35);

  // 3. Ancient Shrine gold spending succeeds now that player has gold
  const shrine = specMgr.createEncounter('ancient-shrine', { floor: 4 });
  const r3 = specMgr.resolveChoice({
    encounter: shrine,
    choiceId: 'shrine-offer',
    runState: runManager.runState,
    rewardManager,
  });
  assert.equal(r3.success, true);
  assert.equal(runManager.runState.playerMaxHp, 115);
});

test('RunManager endless loop handles Victory -> Reward -> Next Floor -> Defeat and preserves permanent profile on reset', async () => {
  const { runManager, rewardManager, profileStore } = await createLoadedSystems();

  const initialRuns = profileStore.getProfile().totalRuns;
  const startSnap = runManager.startRun({ codingMode: 'apprentice', seed: 'LOOP-RUN-1' });
  assert.equal(startSnap.run.currentFloor, 1);
  assert.equal(startSnap.run.runStatus, RUN_LIFECYCLE.ACTIVE);
  assert.equal(profileStore.getProfile().totalRuns, initialRuns + 1);

  // Complete Floor 1 combat victory
  runManager.beginCurrentEncounter();
  const enc1 = runManager.getSnapshot().encounter.encounter;
  const vic = runManager.handleCombatResult({
    outcome: 'victory',
    victory: true,
    rewardEligible: true,
    turnsTaken: 2,
    challengesSolved: 2,
    codingMode: 'apprentice',
    monster: { name: enc1.enemy?.name || 'Slime', type: 'Syntax', tier: enc1.type },
    player: { remainingHp: 88 },
  });
  assert.equal(vic.outcome, 'victory');

  // Cannot advance until reward is claimed
  assert.equal(runManager.advanceToNextFloor().ok, false);

  // Claim reward & advance to Floor 2
  const offer = rewardManager.getPendingOffer();
  assert.ok(offer && offer.choices.length >= 3);
  rewardManager.claimReward(offer.choices[0].rewardId);
  runManager.onRewardClaimed();

  const adv = runManager.advanceToNextFloor();
  assert.equal(adv.ok, true);
  assert.equal(adv.floor, 2);

  // Simulate Defeat on Floor 2
  const def = runManager.handleCombatResult({
    outcome: 'defeat',
    victory: false,
    rewardEligible: false,
    turnsTaken: 3,
    challengesSolved: 1,
    codingMode: 'apprentice',
    monster: { name: 'Slime', type: 'Syntax', tier: 'normal' },
    player: { remainingHp: 0 },
  });
  assert.equal(def.outcome, 'defeat');
  assert.equal(def.finalResult.finalFloor, 2);
  assert.equal(runManager.getSnapshot().run.runStatus, RUN_LIFECYCLE.DEFEAT);

  // Further floor progression is strictly blocked after defeat
  assert.equal(runManager.advanceToNextFloor().ok, false);

  // Abandoning/resetting run must NEVER delete permanent PlayerProfile data
  runManager.abandonRun();
  assert.equal(runManager.getSnapshot().run.runStatus, RUN_LIFECYCLE.IDLE);
  assert.equal(profileStore.getProfile().name, 'EndlessHero');
  assert.equal(profileStore.getProfile().totalRuns, initialRuns + 1);
  assert.ok(profileStore.getProfile().highestFloor >= 2);
});

test('Phase 08 dungeon modules contain zero eval()/new Function() and Sprite Forge remains internal', () => {
  const files = fs
    .readdirSync(path.join(ROOT, 'js/dungeon'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => path.join(ROOT, 'js/dungeon', f));

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\beval\s*\(|new\s+Function\s*\(/.test(src), false, `Forbidden eval in ${file}`);
  }

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/sprite-forge|sprite forge|challenge-tester/i.test(html), false);
});
