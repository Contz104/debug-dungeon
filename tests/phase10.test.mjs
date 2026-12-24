import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { EventBus } from '../js/core/eventBus.js';
import { BASE_CHARACTER_STATS } from '../js/core/config.js';
import { RARITY_ORDER, RewardManager } from '../js/rewards/index.js';
import { loadChallengeDatabase } from '../js/coding-engine/index.js';
import { CombatManager } from '../js/combat/index.js';
import { EncounterCatalog } from '../js/monsters/index.js';
import { RunManager } from '../js/dungeon/index.js';
import { PlayerProfileStore, ProgressionManager } from '../js/progression/index.js';
import {
  EQUIPMENT_SLOT_IDS,
  InventoryManager,
  EquipmentManager,
  ConsumableManager,
  calculatePlayerStats,
  compareEquipment,
  buildItemInspection,
} from '../js/inventory/index.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function readDataJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', relPath), 'utf8'));
}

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

async function createLoadedInventorySuite() {
  const eventBus = new EventBus();
  const rewardManager = new RewardManager({ eventBus });
  await rewardManager.loadData({ readJson: async (p) => readDataJson(p) });

  const inventoryManager = new InventoryManager({
    eventBus,
    rarityManager: rewardManager.rarityManager,
  });
  await inventoryManager.loadData({ readJson: async (p) => readDataJson(p) });
  rewardManager.attachInventoryManager(inventoryManager);

  const equipmentManager = new EquipmentManager({ inventoryManager, eventBus });
  const consumableManager = new ConsumableManager({ inventoryManager, eventBus });

  return { eventBus, rewardManager, inventoryManager, equipmentManager, consumableManager };
}

test('Phase 10 catalogs load >= 10 weapons, >= 10 armour (all 4 slots), >= 5 accessories, and valid Phase 06 rarities', async () => {
  const { inventoryManager } = await createLoadedInventorySuite();

  const weapons = inventoryManager.getCatalog({ category: 'weapons' });
  const armour = inventoryManager.getCatalog({ category: 'armour' });
  const accessories = inventoryManager.getCatalog({ category: 'accessories' });
  const consumables = inventoryManager.getCatalog({ category: 'consumables' });

  assert.ok(weapons.length >= 10, `Expected >= 10 weapons, got ${weapons.length}`);
  assert.ok(armour.length >= 10, `Expected >= 10 armour pieces, got ${armour.length}`);
  assert.ok(accessories.length >= 5, `Expected >= 5 accessories, got ${accessories.length}`);
  assert.ok(consumables.length >= 6);

  // Verify all 4 armour slots are represented
  const armourSlots = new Set(armour.map((a) => a.slot));
  for (const s of ['helmet', 'chest', 'gloves', 'boots']) {
    assert.equal(armourSlots.has(s), true, `Missing armour slot ${s}`);
  }

  // Verify every item uses valid Phase 06 rarity identifiers
  for (const item of inventoryManager.getCatalog()) {
    assert.equal(RARITY_ORDER.includes(item.rarity), true, `Invalid rarity "${item.rarity}" on ${item.id}`);
  }
});

test('InventoryManager handles acquisition, stacking, removal, capacity limits, full inventory, filtering & sorting', async () => {
  const { inventoryManager } = await createLoadedInventorySuite();
  inventoryManager.setCapacity(3);

  // Reject invalid items & non-positive quantities
  assert.equal(inventoryManager.addItem('does-not-exist', 1).success, false);
  assert.equal(inventoryManager.addItem('cons-small-healing-potion', 0).success, false);
  assert.equal(inventoryManager.addItem('cons-small-healing-potion', -2).success, false);

  // Stacking respects stackLimit (Small Healing Potion stackLimit = 5)
  const add1 = inventoryManager.addItem('cons-small-healing-potion', 3);
  assert.equal(add1.success, true);
  assert.equal(add1.quantity, 3);
  const add2 = inventoryManager.addItem('cons-small-healing-potion', 4);
  assert.equal(add2.added, 2);
  assert.equal(add2.overflow, 2);
  assert.equal(inventoryManager.getQuantity('cons-small-healing-potion'), 5);

  // Fill remaining 2 distinct slots
  assert.equal(inventoryManager.addItem('wpn-rusted-blade', 1).success, true);
  assert.equal(inventoryManager.addItem('arm-iron-helm', 1).success, true);
  assert.equal(inventoryManager.isFull(), true);

  // Full inventory blocks adding a 4th distinct item safely
  const blocked = inventoryManager.addItem('acc-loop-ring', 1);
  assert.equal(blocked.success, false);
  assert.equal(blocked.reason, 'inventory_full');

  // Filtering & sorting
  const onlyWeapons = inventoryManager.query({ category: 'weapons' });
  assert.equal(onlyWeapons.length, 1);
  assert.equal(onlyWeapons[0].id, 'wpn-rusted-blade');

  const searchRes = inventoryManager.query({ search: 'helm' });
  assert.equal(searchRes.length, 1);
  assert.equal(searchRes[0].id, 'arm-iron-helm');

  const sortedByName = inventoryManager.query({ sortBy: 'name-asc' });
  assert.deepEqual(
    sortedByName.map((i) => i.name),
    ['Crypt Iron Helm', 'Rusted Blade', 'Small Healing Potion']
  );

  // Removal prevents negative quantities
  assert.equal(inventoryManager.removeItem('cons-small-healing-potion', 99).success, false);
  assert.equal(inventoryManager.removeItem('cons-small-healing-potion', 2).quantity, 3);
  assert.equal(inventoryManager.removeItem('arm-iron-helm', 1).quantity, 0);
  assert.equal(inventoryManager.isFull(), false);
});

test('EquipmentManager validates slots, equips/unequips all 7 slots, and replaces occupied slots atomically', async () => {
  const { inventoryManager, equipmentManager } = await createLoadedInventorySuite();
  assert.equal(EQUIPMENT_SLOT_IDS.length, 7);

  inventoryManager.addItem('wpn-rusted-blade', 1);
  inventoryManager.addItem('wpn-compilers-greatsword', 1);
  inventoryManager.addItem('arm-iron-helm', 1);
  inventoryManager.addItem('arm-syntax-plate', 1);
  inventoryManager.addItem('arm-padded-grips', 1);
  inventoryManager.addItem('arm-treads-wanderer', 1);
  inventoryManager.addItem('acc-loop-ring', 1);
  inventoryManager.addItem('acc-memory-core', 1);
  inventoryManager.addItem('cons-small-healing-potion', 1);

  // Reject incompatible slots & non-equippable consumables
  assert.equal(equipmentManager.equip('wpn-rusted-blade', 'helmet').success, false);
  assert.equal(equipmentManager.equip('cons-small-healing-potion', 'weapon').success, false);

  // Equip all 7 slots
  assert.equal(equipmentManager.equip('wpn-rusted-blade', 'weapon').success, true);
  assert.equal(equipmentManager.equip('arm-iron-helm', 'helmet').success, true);
  assert.equal(equipmentManager.equip('arm-syntax-plate', 'chest').success, true);
  assert.equal(equipmentManager.equip('arm-padded-grips', 'gloves').success, true);
  assert.equal(equipmentManager.equip('arm-treads-wanderer', 'boots').success, true);
  assert.equal(equipmentManager.equip('acc-loop-ring').slotId, 'accessory1');
  assert.equal(equipmentManager.equip('acc-memory-core').slotId, 'accessory2');

  // Replace weapon even when inventory is at exact capacity (atomic swap!)
  inventoryManager.setCapacity(inventoryManager.getUsedSlots());
  assert.equal(inventoryManager.isFull(), true);
  const swap = equipmentManager.equip('wpn-compilers-greatsword', 'weapon');
  assert.equal(swap.success, true);
  assert.equal(swap.equipped.id, 'wpn-compilers-greatsword');
  assert.equal(swap.replaced.id, 'wpn-rusted-blade');
  assert.equal(inventoryManager.hasItem('wpn-rusted-blade'), true);

  // Unequip blocked cleanly when inventory is full; succeeds once space exists
  assert.equal(equipmentManager.unequip('helmet').success, false);
  inventoryManager.setCapacity(24);
  const un = equipmentManager.unequip('helmet');
  assert.equal(un.success, true);
  assert.equal(equipmentManager.getEquippedInSlot('helmet'), null);
  assert.equal(inventoryManager.hasItem('arm-iron-helm'), true);
});

test('Centralized Stat Calculator combines Base + Equipment + Relics + Consumable Buffs without mutating base stats', async () => {
  const { inventoryManager, equipmentManager, rewardManager, consumableManager } = await createLoadedInventorySuite();

  inventoryManager.addItem('wpn-compilers-greatsword', 1); // +14 ATK, +7% crit, +25% critDmg
  inventoryManager.addItem('arm-obsidian-aegis', 1);       // +9 DEF, +38 MaxHP
  inventoryManager.addItem('acc-last-stand-signet', 1);    // +3 DEF, +12 MaxHP, +8 ATK when HP <= 50%
  inventoryManager.addItem('acc-gilded-ledger', 1);        // +2 DEF, +25% Gold
  inventoryManager.addItem('cons-overclock-draught', 1);   // +6 ATK (2 battles)

  equipmentManager.equip('wpn-compilers-greatsword');
  equipmentManager.equip('arm-obsidian-aegis');
  equipmentManager.equip('acc-last-stand-signet');
  equipmentManager.equip('acc-gilded-ledger');

  rewardManager.relicManager.addRelic('relic-debugger-sigil'); // +3 ATK
  consumableManager.useConsumable('cons-overclock-draught', { runActive: true, runState: { playerHp: 100, playerMaxHp: 150 } });

  const fullHpCalc = calculatePlayerStats({
    baseStats: BASE_CHARACTER_STATS,
    equipmentModifiers: equipmentManager.getModifiers({ playerHp: 150, maxHp: 150 }),
    relicModifiers: rewardManager.getCombatModifiers({ playerHp: 150, maxHp: 150 }),
    consumableBuffs: consumableManager.getActiveBuffs(),
  });

  // Base stats remain untouched
  assert.equal(BASE_CHARACTER_STATS.attack, 10);
  assert.equal(BASE_CHARACTER_STATS.defense, 5);
  assert.equal(BASE_CHARACTER_STATS.maxHp, 100);

  // Full HP: 10 base + 14 wpn + 3 relic + 6 draught = 33 ATK; 5 base + 9 chest + 3 acc1 + 2 acc2 = 19 DEF; 100 + 38 + 12 = 150 MaxHP
  assert.equal(fullHpCalc.final.attack, 33);
  assert.equal(fullHpCalc.final.defense, 19);
  assert.equal(fullHpCalc.final.maxHp, 150);
  assert.equal(fullHpCalc.final.goldMultiplier, 1.25);

  // Low HP (<= 50%) triggers Last-Stand Signet (+8 ATK) dynamically!
  const lowHpCalc = calculatePlayerStats({
    baseStats: BASE_CHARACTER_STATS,
    equipmentModifiers: equipmentManager.getModifiers({ playerHp: 60, maxHp: 150 }),
    relicModifiers: rewardManager.getCombatModifiers({ playerHp: 60, maxHp: 150 }),
    consumableBuffs: consumableManager.getActiveBuffs(),
  });
  assert.equal(lowHpCalc.final.attack, 41);

  // Unequipping weapon removes its bonus immediately
  equipmentManager.unequip('weapon');
  const afterUnequip = calculatePlayerStats({
    baseStats: BASE_CHARACTER_STATS,
    equipmentModifiers: equipmentManager.getModifiers({ playerHp: 150, maxHp: 150 }),
    relicModifiers: rewardManager.getCombatModifiers({ playerHp: 150, maxHp: 150 }),
    consumableBuffs: consumableManager.getActiveBuffs(),
  });
  assert.equal(afterUnequip.final.attack, 19);
});

test('ConsumableManager enforces state checks, healing caps, debuff clearing, non-stacking buffs & expiration', async () => {
  const { inventoryManager, consumableManager } = await createLoadedInventorySuite();

  inventoryManager.addItem('cons-small-healing-potion', 2);
  inventoryManager.addItem('cons-emergency-recovery', 1);
  inventoryManager.addItem('cons-defensive-elixir', 2);

  // Blocked outside active run or combat
  assert.equal(consumableManager.useConsumable('cons-small-healing-potion', { inCombat: false, runActive: false }).success, false);

  // Blocked when already at full HP
  const runState = { playerHp: 100, playerMaxHp: 100 };
  assert.equal(consumableManager.useConsumable('cons-small-healing-potion', { runActive: true, runState }).success, false);
  assert.equal(inventoryManager.getQuantity('cons-small-healing-potion'), 2);

  // Healing clamps to maxHp and decrements quantity
  runState.playerHp = 85;
  const healRes = consumableManager.useConsumable('cons-small-healing-potion', { runActive: true, runState });
  assert.equal(healRes.success, true);
  assert.equal(healRes.healed, 15);
  assert.equal(runState.playerHp, 100);
  assert.equal(inventoryManager.getQuantity('cons-small-healing-potion'), 1);

  // Emergency Recovery heals and clears combat debuffs
  const combatPlayer = { hp: 40, maxHp: 100, status: 'ready', debuffs: [{ stat: 'attack', value: 4, remainingTurns: 2 }] };
  const emerg = consumableManager.useConsumable('cons-emergency-recovery', { inCombat: true, combatPlayer });
  assert.equal(emerg.success, true);
  assert.equal(combatPlayer.hp, 100);
  assert.equal(combatPlayer.debuffs.length, 0);

  // Temporary buff prevents duplicate stacking and expires after 2 battles
  const b1 = consumableManager.useConsumable('cons-defensive-elixir', { runActive: true, runState });
  assert.equal(b1.success, true);
  const dup = consumableManager.useConsumable('cons-defensive-elixir', { runActive: true, runState });
  assert.equal(dup.success, false, 'Duplicate temporary consumable buff must not stack');
  assert.equal(inventoryManager.getQuantity('cons-defensive-elixir'), 1);

  consumableManager.tickBattleEnd();
  assert.equal(consumableManager.getActiveBuffs().length, 1);
  consumableManager.tickBattleEnd();
  assert.equal(consumableManager.getActiveBuffs().length, 0);
});

test('Item comparison and inspector compute accurate positive and negative stat deltas', async () => {
  const { inventoryManager, equipmentManager, rewardManager } = await createLoadedInventorySuite();

  inventoryManager.addItem('wpn-rusted-blade', 1);      // +3 ATK, +2% crit
  inventoryManager.addItem('wpn-debuggers-dagger', 1);  // +4 ATK, +8% crit, +10% critDmg
  inventoryManager.addItem('wpn-compilers-greatsword', 1); // +14 ATK, +7% crit, +25% critDmg

  equipmentManager.equip('wpn-debuggers-dagger', 'weapon');

  const cmp = compareEquipment(
    inventoryManager.getItem('wpn-compilers-greatsword'),
    equipmentManager.getEquippedInSlot('weapon')
  );
  const atkDiff = cmp.diffs.find((d) => d.stat === 'attack');
  const critDiff = cmp.diffs.find((d) => d.stat === 'critChance');
  assert.equal(atkDiff.delta, 10);
  assert.equal(atkDiff.direction, 'up');
  assert.equal(critDiff.direction, 'down');
  assert.equal(cmp.hasUpgrade, true);
  assert.equal(cmp.hasDowngrade, true);

  const inspection = buildItemInspection(inventoryManager.getItem('wpn-compilers-greatsword'), {
    quantity: 1,
    equipmentManager,
    rarityManager: rewardManager.rarityManager,
    slotsConfig: inventoryManager.slotsConfig,
  });
  assert.equal(inspection.actions.canEquip, true);
  assert.equal(inspection.comparisons.length, 1);
  assert.equal(inspection.rarityLabel, 'Epic');
});

test('Reward integration routes equipment & items into Inventory, blocks full inventory cleanly, and rejects invalid items', async () => {
  const { inventoryManager, rewardManager } = await createLoadedInventorySuite();

  // Inject an equipment offer directly to test claim routing & full-inventory protection deterministically
  rewardManager.pendingOffer = {
    offerId: 'offer-test-eq',
    floor: 3,
    monsterName: 'Logic Goblin',
    monsterRarity: 'normal',
    codingMode: 'veteran',
    claimed: false,
    claimedReward: null,
    choices: [
      {
        rewardId: 'rew-eq-1',
        type: 'equipment',
        name: 'Arcane Staff',
        rarity: 'rare',
        rarityLabel: 'Rare',
        payload: { itemId: 'wpn-arcane-staff', quantity: 1 },
      },
      {
        rewardId: 'rew-bad-1',
        type: 'equipment',
        name: 'Corrupted Ghost Item',
        rarity: 'common',
        rarityLabel: 'Common',
        payload: { itemId: 'wpn-nonexistent-999', quantity: 1 },
      },
    ],
  };

  // Invalid reward item rejected safely without consuming offer
  const badRes = rewardManager.claimReward('rew-bad-1');
  assert.equal(badRes.success, false);
  assert.equal(rewardManager.getPendingOffer().claimed, false);

  // Full inventory blocks claiming without losing the offer
  inventoryManager.setCapacity(1);
  inventoryManager.addItem('wpn-rusted-blade', 1);
  const fullRes = rewardManager.claimReward('rew-eq-1');
  assert.equal(fullRes.success, false);
  assert.equal(rewardManager.getPendingOffer().claimed, false);

  // Freeing a slot allows claiming cleanly into inventory
  inventoryManager.setCapacity(5);
  const okRes = rewardManager.claimReward('rew-eq-1');
  assert.equal(okRes.success, true);
  assert.equal(inventoryManager.hasItem('wpn-arcane-staff'), true);
});

test('Run inventory resets cleanly on new/abandoned runs while Permanent Player Profile stays protected & Apprentice == Veteran', async () => {
  const storage = createMockStorage();
  const eventBus = new EventBus();
  const profileStore = new PlayerProfileStore({ storage, eventBus });
  const progressionManager = new ProgressionManager({ profileStore, eventBus });
  await progressionManager.loadData({ readJson: async (p) => readDataJson(p) });

  const rewardManager = new RewardManager({ eventBus });
  await rewardManager.loadData({ readJson: async (p) => readDataJson(p) });

  const inventoryManager = new InventoryManager({ eventBus, rarityManager: rewardManager.rarityManager });
  await inventoryManager.loadData({ readJson: async (p) => readDataJson(p) });
  rewardManager.attachInventoryManager(inventoryManager);

  const equipmentManager = new EquipmentManager({ inventoryManager, eventBus });
  const consumableManager = new ConsumableManager({ inventoryManager, eventBus });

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
  });
  await runManager.loadData({ readJson: async (p) => readDataJson(p) });

  // Grant permanent XP/shards to profile first
  progressionManager.currencyManager.addShards(50);
  profileStore.update({ name: 'KnightZero' });

  // Start run, acquire & equip items
  runManager.startRun({ codingMode: 'apprentice', seed: 'INV-RESET-TEST', playerName: 'KnightZero' });
  inventoryManager.addItem('wpn-void-scepter', 1);
  inventoryManager.addItem('cons-small-healing-potion', 2);
  equipmentManager.equip('wpn-void-scepter', 'weapon');
  assert.equal(equipmentManager.getEquippedInSlot('weapon').id, 'wpn-void-scepter');

  // Verify Apprentice & Veteran modes receive identical equipment combat damage
  const challenges = await loadChallengeDatabase({
    readJson: async (file) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/challenges', file), 'utf8')),
  });
  const atkCh = challenges.find((c) => c.id === 'var-01-weapon-power');
  const mods = calculatePlayerStats({ equipmentModifiers: equipmentManager.getModifiers() }).modifiers;

  const cmApp = new CombatManager({ rng: () => 0.99 });
  cmApp.startCombat({ player: { modifiers: mods }, monster: 'syntax-slime', codingMode: 'apprentice', challenge: atkCh });
  const appOut = cmApp.submitSolution({ code: atkCh.solutionReference });

  const cmVet = new CombatManager({ rng: () => 0.99 });
  cmVet.startCombat({ player: { modifiers: mods }, monster: 'syntax-slime', codingMode: 'veteran', challenge: atkCh });
  const vetOut = cmVet.submitSolution({ code: atkCh.solutionReference });

  assert.equal(appOut.playerOutcome.damage, vetOut.playerOutcome.damage);
  assert.ok(appOut.playerOutcome.damage >= 25, 'Void Scepter attack bonus must amplify real combat damage');

  // Abandoning run resets temporary inventory, equipment, and consumable buffs, while protecting Phase 09 permanent profile
  runManager.abandonRun();
  assert.equal(inventoryManager.getAllItems().length, 0);
  assert.equal(equipmentManager.getEquippedInSlot('weapon'), null);
  assert.equal(consumableManager.getActiveBuffs().length, 0);
  assert.equal(profileStore.getProfile().name, 'KnightZero');
  assert.equal(profileStore.getProfile().codexShards, 50);
});

test('Phase 10 inventory modules contain zero dynamic JS execution and Sprite Forge remains strictly internal', () => {
  const files = fs
    .readdirSync(path.join(ROOT, 'js/inventory'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => path.join(ROOT, 'js/inventory', f));

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\beval\s*\(|new\s+Function\s*\(/.test(src), false, `Forbidden dynamic execution in ${file}`);
  }

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/sprite-forge|sprite forge|challenge-tester/i.test(html), false);
});
