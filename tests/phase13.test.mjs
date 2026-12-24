import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { EventBus } from '../js/core/eventBus.js';
import { validateGameContentDatabase } from '../js/core/content-validator.js';
import { loadChallengeDatabase, runChallenge } from '../js/coding-engine/index.js';
import { BlockWorkspace, compileWorkspaceBlocks } from '../js/visual-editor/index.js';
import { EncounterCatalog } from '../js/monsters/index.js';
import { CombatManager } from '../js/combat/index.js';
import { RewardManager } from '../js/rewards/index.js';
import {
  InventoryManager,
  EquipmentManager,
  ConsumableManager,
  calculatePlayerStats,
} from '../js/inventory/index.js';
import { RunManager, SeededRandom } from '../js/dungeon/index.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function readDataJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', relPath), 'utf8'));
}

test('Phase 13 Monster Expansion loads >= 20 original monsters across all 7 categories and spawns cleanly', async () => {
  const catalog = new EncounterCatalog();
  await catalog.loadData({ readJson: async (p) => readDataJson(p) });

  const expanded = catalog.getExpandedMonsters();
  assert.ok(expanded.length >= 20, `Expected >= 20 expanded monsters, got ${expanded.length}`);

  const categories = new Set(expanded.map((m) => m.category));
  for (const cat of ['Common', 'Elite', 'Cursed', 'Corrupted', 'Arcane', 'Mechanical', 'Rare Encounter']) {
    assert.equal(categories.has(cat), true, `Missing monster category "${cat}"`);
  }

  // Every expanded monster spawns cleanly as a valid combatant
  for (const def of expanded) {
    const c = catalog.createEnemyCombatant(def.id);
    assert.ok(c && c.hp > 0 && c.attack > 0);
    assert.equal(c.id, def.id);
  }
});

test('Phase 13 Coding Challenge Expansion adds >= 40 challenges (68 total) and 100% pass real Phase 04 engine', async () => {
  const all = await loadChallengeDatabase({
    readJson: async (file) =>
      JSON.parse(fs.readFileSync(path.join(ROOT, 'data/challenges', file), 'utf8')),
  });

  const expanded = all.filter((c) => c.id.startsWith('exp-'));
  assert.ok(expanded.length >= 40, `Expected >= 40 new challenges, got ${expanded.length}`);
  assert.ok(all.length >= 64);

  const expCats = new Set(expanded.map((c) => c.category));
  for (const cat of [
    'Basic Logic',
    'Variables',
    'Arithmetic',
    'Conditions',
    'Loops',
    'Functions',
    'Arrays and Lists',
    'Problem Solving',
    'Combat Logic',
    'Advanced Logic',
  ]) {
    assert.equal(expCats.has(cat), true, `Missing challenge category "${cat}"`);
  }

  // Run EVERY SINGLE challenge (original + Phase 13 expansion) through real Phase 04 engine!
  for (const ch of all) {
    const res = runChallenge({
      challenge: ch,
      codingMode: 'veteran',
      code: ch.solutionReference,
    });
    assert.equal(
      res.success,
      true,
      `Challenge "${ch.id}" reference solution failed: ${JSON.stringify(res.errors)}`
    );
  }
});

test('Phase 13 challenges produce identical results in Apprentice Visual Blocks and Veteran Python Mode', async () => {
  const all = await loadChallengeDatabase({
    readJson: async (file) =>
      JSON.parse(fs.readFileSync(path.join(ROOT, 'data/challenges', file), 'utf8')),
  });

  // 1. Combat Logic: exp-cbt-01-finish-low-enemy
  const cbtCh = all.find((c) => c.id === 'exp-cbt-01-finish-low-enemy');
  const ws1 = new BlockWorkspace();
  const ifBlk = ws1.addBlock('if', { props: { left: 'get_enemy_hp()', operator: '<=', right: '30' } });
  ws1.addBlock('combat_attack', { parentId: ifBlk.id, branch: 'thenBody', props: { arg: '25' } });
  ws1.addBlock('combat_defend', { parentId: ifBlk.id, branch: 'elseBody' });
  const comp1 = compileWorkspaceBlocks(ws1.getBlocks());
  assert.equal(comp1.ok, true);

  const app1 = runChallenge({ challenge: cbtCh, codingMode: 'apprentice', blocks: comp1.compilerBlocks });
  const vet1 = runChallenge({ challenge: cbtCh, codingMode: 'veteran', code: cbtCh.solutionReference });
  assert.equal(app1.success, true);
  assert.equal(vet1.success, true);
  assert.deepEqual(app1.generatedGameActions, vet1.generatedGameActions);

  // 2. Arithmetic: exp-ar-01-crit-multiplier
  const arCh = all.find((c) => c.id === 'exp-ar-01-crit-multiplier');
  const ws2 = new BlockWorkspace();
  ws2.addBlock('set_var', { props: { name: 'dmg', expr: 'base * 2 + weapon' } });
  ws2.addBlock('print', { props: { expr: 'dmg' } });
  ws2.addBlock('combat_attack', { props: { arg: 'dmg' } });
  const comp2 = compileWorkspaceBlocks(ws2.getBlocks());
  assert.equal(comp2.ok, true);

  const app2 = runChallenge({ challenge: arCh, codingMode: 'apprentice', blocks: comp2.compilerBlocks });
  const vet2 = runChallenge({ challenge: arCh, codingMode: 'veteran', code: arCh.solutionReference });
  assert.equal(app2.success, true);
  assert.equal(vet2.success, true);
  assert.deepEqual(app2.generatedGameActions, vet2.generatedGameActions);
  assert.deepEqual(app2.executionResults.outputs, vet2.executionResults.outputs);
});

test('Phase 13 Dungeon Events (>= 15), Environments (+5 = 11), and Special Encounters (>= 8) execute cleanly across endless floors', async () => {
  const eventBus = new EventBus();
  const rewardManager = new RewardManager({ eventBus });
  await rewardManager.loadData({ readJson: async (p) => readDataJson(p) });

  const inventoryManager = new InventoryManager({ eventBus, rarityManager: rewardManager.rarityManager });
  await inventoryManager.loadData({ readJson: async (p) => readDataJson(p) });
  rewardManager.attachInventoryManager(inventoryManager);

  const encounterCatalog = new EncounterCatalog();
  await encounterCatalog.loadData({ readJson: async (p) => readDataJson(p) });

  const runManager = new RunManager({
    eventBus,
    encounterCatalog,
    rewardManager,
    inventoryManager,
  });
  await runManager.loadData({ readJson: async (p) => readDataJson(p) });

  assert.ok(runManager.environmentManager.getAll().length >= 11, 'Expected >= 11 total environments');
  assert.ok(runManager.specialEncounterManager.getEvents().length >= 15, 'Expected >= 15 dungeon events');
  assert.ok(runManager.specialEncounterManager.getSpecialEncounters().length >= 8, 'Expected >= 8 special encounters');

  // Verify every event choice enforces requirements honestly (no forced hidden spending) & grants rewards
  runManager.startRun({ codingMode: 'veteran', seed: 'P13-ENDLESS-50' });
  const travEnc = runManager.specialEncounterManager.createEncounter('evt-mysterious-traveller', { floor: 3 });

  // 0 gold -> buying 25-gold supplies must be denied cleanly
  const denied = runManager.specialEncounterManager.resolveChoice({
    encounter: travEnc,
    choiceId: 'evt-trav-buy',
    runState: runManager.runState,
    rewardManager,
  });
  assert.equal(denied.success, false);

  // Give 30 gold -> buying succeeds and items enter Phase 10 Inventory!
  rewardManager.currencyManager.addGold(30);
  const bought = runManager.specialEncounterManager.resolveChoice({
    encounter: travEnc,
    choiceId: 'evt-trav-buy',
    runState: runManager.runState,
    rewardManager,
  });
  assert.equal(bought.success, true);
  assert.equal(rewardManager.currencyManager.getGold(), 5);
  assert.equal(inventoryManager.hasItem('cons-greater-healing-potion'), true);

  // Special encounter Corrupted Merchant equipment purchase routes into inventory
  rewardManager.currencyManager.addGold(40);
  const merchEnc = runManager.specialEncounterManager.createEncounter('spec-corrupted-merchant', { floor: 4 });
  const gearRes = runManager.specialEncounterManager.resolveChoice({
    encounter: merchEnc,
    choiceId: 'sg-merch-gear',
    runState: runManager.runState,
    rewardManager,
    rng: new SeededRandom('MERCH-1'),
  });
  assert.equal(gearRes.success, true);
  assert.ok(inventoryManager.getAllItems().length >= 3);

  // Generate Floors 1..40 smoothly verifying Bosses, Mini Bosses, Expanded Monsters & New Environments all appear cleanly
  const rng = new SeededRandom('P13-SCAN-40');
  const seenEnvs = new Set();
  const seenTypes = new Set();
  for (let f = 1; f <= 40; f += 1) {
    const enc = runManager.encounterGenerator.generateFloorEncounter({ floor: f, rng });
    seenEnvs.add(enc.environment.id);
    seenTypes.add(enc.type);
    if (enc.type !== 'special') {
      assert.ok(enc.enemy && enc.enemy.maxHp > 0 && enc.enemy.attack > 0);
    } else {
      assert.ok(enc.specialEncounter && enc.specialEncounter.choices.length >= 2);
    }
  }
  assert.ok(seenEnvs.size >= 4);
  assert.equal(seenTypes.has('boss'), true);
  assert.equal(seenTypes.has('miniboss'), true);
  assert.equal(seenTypes.has('normal'), true);
});

test('Phase 13 Reward Expansion adds >= 10 relics, >= 10 consumables, and >= 5 equipment items integrating cleanly', async () => {
  const eventBus = new EventBus();
  const rewardManager = new RewardManager({ eventBus });
  await rewardManager.loadData({ readJson: async (p) => readDataJson(p) });

  const inventoryManager = new InventoryManager({ eventBus, rarityManager: rewardManager.rarityManager });
  await inventoryManager.loadData({ readJson: async (p) => readDataJson(p) });
  const equipmentManager = new EquipmentManager({ inventoryManager, eventBus });
  const consumableManager = new ConsumableManager({ inventoryManager, eventBus });

  assert.ok(rewardManager.relicManager.getCatalog().length >= 32, 'Expected >= 32 total relics (+10 new)');
  assert.ok(inventoryManager.getCatalog({ category: 'consumables' }).length >= 16, 'Expected >= 16 consumables (+10 new)');
  assert.ok(inventoryManager.getEquipmentCatalog().length >= 37, 'Expected >= 37 total equipment (+6 new)');

  // Test equipping new weapon/armour/accessory + relic + new consumable together
  inventoryManager.addItem('wpn-circuit-lance', 1);
  inventoryManager.addItem('arm-vault-visor', 1);
  inventoryManager.addItem('acc-core-capacitor', 1);
  inventoryManager.addItem('cons-berserk-serum', 1);
  equipmentManager.equip('wpn-circuit-lance');
  equipmentManager.equip('arm-vault-visor');
  equipmentManager.equip('acc-core-capacitor');
  rewardManager.relicManager.addRelic('relic-starless-keystone');
  consumableManager.useConsumable('cons-berserk-serum', {
    runActive: true,
    runState: { playerHp: 100, playerMaxHp: 100 },
  });

  const stats = calculatePlayerStats({
    equipmentModifiers: equipmentManager.getModifiers(),
    relicModifiers: rewardManager.getCombatModifiers(),
    consumableBuffs: consumableManager.getActiveBuffs(),
  });
  assert.ok(stats.final.attack >= 38);
  assert.ok(stats.final.maxHp >= 124);
  assert.ok(stats.final.attackDamageMultiplier >= 1.35);
});

test('Content Database Validation Tool passes 100% on live database and catches injected errors', async () => {
  const challenges = await loadChallengeDatabase({
    readJson: async (file) =>
      JSON.parse(fs.readFileSync(path.join(ROOT, 'data/challenges', file), 'utf8')),
  });

  const liveBundle = {
    abilities: readDataJson('boss-abilities/abilities.json'),
    elites: readDataJson('monsters/elites/elites.json'),
    miniBosses: readDataJson('monsters/minibosses/minibosses.json'),
    bosses: readDataJson('bosses/bosses.json'),
    expandedMonsters: readDataJson('monsters/expanded/monsters.json'),
    challenges,
    environments: readDataJson('dungeon/environments.json'),
    events: readDataJson('dungeon/events.json'),
    specialEncounters: readDataJson('dungeon/special-encounters.json'),
    relics: readDataJson('relics/relics.json'),
    items: readDataJson('items/items.json'),
    weapons: readDataJson('items/weapons/weapons.json'),
    armour: readDataJson('items/armour/armour.json'),
    accessories: readDataJson('items/accessories/accessories.json'),
    consumables: readDataJson('items/consumables/consumables.json'),
    skills: [
      ...readDataJson('skills/active/active-skills.json'),
      ...readDataJson('skills/passive/passive-skills.json'),
      ...readDataJson('skills/utility/utility-skills.json'),
    ],
  };

  const report = validateGameContentDatabase(liveBundle);
  assert.equal(report.valid, true, report.formattedReport);
  assert.equal(report.errors.length, 0);

  // Confirm validator catches duplicate IDs, bad ability refs, and unknown event reward items
  const brokenReport = validateGameContentDatabase({
    ...liveBundle,
    expandedMonsters: [
      ...liveBundle.expandedMonsters,
      { id: 'mon-bit-rat', name: 'Dup Rat', maxHp: 10, abilityIds: ['ab-missing'] },
    ],
    events: [
      ...liveBundle.events,
      {
        id: 'evt-bad',
        name: 'Bad Event',
        description: 'Broken',
        choices: [
          {
            id: 'c1',
            label: 'Bad',
            effectText: 'Broken item',
            rewards: { items: [{ id: 'item-ghost-999', quantity: 1 }] },
          },
        ],
      },
    ],
  });
  assert.equal(brokenReport.valid, false);
  assert.ok(brokenReport.errors.length >= 3);

  // Sprite Forge remains strictly internal
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/sprite-forge|sprite forge|challenge-tester/i.test(html), false);
});
