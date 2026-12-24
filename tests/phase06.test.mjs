import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { EventBus } from '../js/core/eventBus.js';
import { loadChallengeDatabase, ChallengeManager } from '../js/coding-engine/index.js';
import { CombatManager } from '../js/combat/index.js';
import {
  RARITY_ORDER,
  RarityManager,
  CurrencyManager,
  ItemManager,
  RelicManager,
  RewardManager,
} from '../js/rewards/index.js';

const ROOT = path.resolve(import.meta.dirname, '..');

async function createLoadedRewardManager(eventBus = null) {
  const rm = new RewardManager({ eventBus });
  await rm.loadData({
    readJson: async (relPath) =>
      JSON.parse(fs.readFileSync(path.join(ROOT, 'data', relPath), 'utf8')),
  });
  return rm;
}

test('Phase 06 JSON catalogs load 6 rarities (incl. Mythic), >= 15 relics, items & reward tables', async () => {
  const rm = await createLoadedRewardManager();

  const tiers = rm.rarityManager.getAllTiers();
  assert.equal(tiers.length, 6);
  assert.deepEqual(tiers.map((t) => t.id), RARITY_ORDER);
  assert.equal(rm.rarityManager.getTier('mythic').label, 'Mythic');

  assert.ok(rm.relicManager.getCatalog().length >= 15);
  assert.ok(rm.itemManager.getCatalog().length >= 9);
  assert.equal(rm.rewardTables.getTable('normal').choiceCount, 3);
  assert.equal(rm.rewardTables.getTable('boss').choiceCount, 4);
});

test('RarityManager supports configurable probabilities and floor/shift scaling', () => {
  const r = new RarityManager();
  const baseProbs = r.getProbabilities({ floor: 1, rarityShift: 0 });
  const highFloorProbs = r.getProbabilities({ floor: 20, rarityShift: 2 });

  assert.ok(highFloorProbs.mythic > baseProbs.mythic);
  assert.ok(highFloorProbs.legendary > baseProbs.legendary);
  assert.ok(highFloorProbs.common < baseProbs.common);

  // Configurable weights
  r.setWeight('mythic', 100);
  r.setWeight('common', 0);
  const rolled = r.rollRarity({ floor: 1, rng: () => 0.99 });
  assert.equal(rolled.id, 'mythic');
  assert.throws(() => r.setWeight('mythic', -5), RangeError);
});

test('CurrencyManager manages gold & resources safely and prevents negative balances', () => {
  const cm = new CurrencyManager();
  assert.equal(cm.getGold(), 0);
  assert.equal(cm.hasGold(10), false);

  cm.addGold(50);
  assert.equal(cm.getGold(), 50);
  assert.equal(cm.hasGold(30), true);

  const ok = cm.removeGold(30);
  assert.equal(ok.success, true);
  assert.equal(cm.getGold(), 20);

  const denied = cm.removeGold(999);
  assert.equal(denied.success, false);
  assert.equal(cm.getGold(), 20, 'Gold balance must never go negative');

  cm.addResource('starlessShards', 2);
  assert.equal(cm.getResource('starlessShards'), 2);
  cm.reset();
  assert.equal(cm.getGold(), 0);
  assert.equal(cm.getResource('starlessShards'), 0);
});

test('ItemManager enforces stack limits, quantities, removal, and reset', async () => {
  const rm = await createLoadedRewardManager();
  const items = rm.itemManager;

  // Phoenix Patch has stackLimit = 2
  const add1 = items.addItem('item-phoenix-patch', 1);
  assert.equal(add1.added, 1);
  assert.equal(add1.quantity, 1);

  const add2 = items.addItem('item-phoenix-patch', 5);
  assert.equal(add2.added, 1);
  assert.equal(add2.overflow, 4);
  assert.equal(items.getQuantity('item-phoenix-patch'), 2);

  assert.equal(items.removeItem('item-phoenix-patch', 1).success, true);
  assert.equal(items.getQuantity('item-phoenix-patch'), 1);
  assert.equal(items.removeItem('item-phoenix-patch', 5).success, false);

  items.reset();
  assert.equal(items.getAllItems().length, 0);
});

test('RelicManager prevents duplicates and computes passive + conditional HP effects accurately', async () => {
  const rm = await createLoadedRewardManager();
  const relics = rm.relicManager;

  const first = relics.addRelic('relic-debugger-sigil'); // +3 ATK
  assert.equal(first.added, true);
  const dup = relics.addRelic('relic-debugger-sigil');
  assert.equal(dup.added, false);
  assert.equal(dup.reason, 'duplicate');
  assert.equal(relics.getOwnedRelics().length, 1);

  relics.addRelic('relic-patch-vial');       // +25% heal
  relics.addRelic('relic-syntax-ward');      // +2 DEF
  relics.addRelic('relic-clutch-compiler');  // +6 ATK when HP <= 50%
  relics.addRelic('relic-zero-day-crown');   // +10 ATK & +15% crit when HP <= 40%

  // Full HP: conditional relics inactive
  const fullHpMods = relics.getModifiers({ playerHp: 100, maxHp: 100 });
  assert.equal(fullHpMods.attackBonus, 3);
  assert.equal(fullHpMods.defenseBonus, 2);
  assert.equal(fullHpMods.healMultiplier, 1.25);
  assert.equal(fullHpMods.critChanceBonus, 0);

  // 45% HP: Clutch Compiler active (+6 ATK), Zero-Day Crown still inactive
  const midHpMods = relics.getModifiers({ playerHp: 45, maxHp: 100 });
  assert.equal(midHpMods.attackBonus, 9);
  assert.equal(midHpMods.critChanceBonus, 0);

  // 35% HP: Both conditional relics active (+3 + 6 + 10 = +19 ATK, +15% crit)
  const lowHpMods = relics.getModifiers({ playerHp: 35, maxHp: 100 });
  assert.equal(lowHpMods.attackBonus, 19);
  assert.equal(lowHpMods.critChanceBonus, 0.15);

  // Removal restores previous stat bonus cleanly
  assert.equal(relics.removeRelic('relic-debugger-sigil'), true);
  assert.equal(relics.getModifiers({ playerHp: 100, maxHp: 100 }).attackBonus, 0);
});

test('RewardManager generates unique offers, enforces single selection, rejects defeats, and resets cleanly', async () => {
  const bus = new EventBus();
  const rm = await createLoadedRewardManager(bus);

  // 1. Defeat result must NOT create a reward offer
  const defeatAttempt = rm.createOfferFromCombatResult({
    outcome: 'defeat',
    victory: false,
    rewardEligible: false,
    monster: { name: 'Syntax Slime', type: 'Syntax' },
  });
  assert.equal(defeatAttempt.created, false);
  assert.equal(rm.getPendingOffer(), null);

  // 2. Victory creates 3 unique offers with identical rules for Apprentice & Veteran
  const victoryResult = {
    outcome: 'victory',
    victory: true,
    rewardEligible: true,
    codingMode: 'apprentice',
    monster: { name: 'Logic Goblin', type: 'Conditions' },
  };
  let seed = 0.13;
  const detRng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const created = rm.createOfferFromCombatResult(victoryResult, { floor: 3, monsterRarity: 'normal', rng: detRng });
  assert.equal(created.created, true);
  assert.equal(created.offer.choices.length, 3);

  const uniqueKeys = new Set(created.offer.choices.map((c) => c.uniqueKey));
  assert.equal(uniqueKeys.size, 3, 'Offer must not contain duplicate rewards');

  // 3. Claim ONE reward -> succeeds; second claim on same offer -> rejected!
  const firstRewardId = created.offer.choices[0].rewardId;
  const secondRewardId = created.offer.choices[1].rewardId;

  const claim1 = rm.claimReward(firstRewardId);
  assert.equal(claim1.success, true);

  const claim2 = rm.claimReward(secondRewardId);
  assert.equal(claim2.success, false);
  assert.match(claim2.reason, /already been claimed/i);

  // 4. Temporary buff expiration & full run reset
  rm.tempBuffs.push({ id: 'b1', name: 'Overclock', stat: 'attack', value: 5, remainingBattles: 1 });
  assert.equal(rm.getCombatModifiers().attackBonus >= 5, true);
  const expired = rm.tickTemporaryBuffs();
  assert.equal(expired.length, 1);
  assert.equal(rm.tempBuffs.length, 0);

  rm.resetRun();
  const snap = rm.getSnapshot();
  assert.equal(snap.gold, 0);
  assert.equal(snap.relics.length, 0);
  assert.equal(snap.items.length, 0);
  assert.equal(snap.pendingOffer, null);
});

test('Relic modifiers integrate live with Phase 05 CombatManager without mutating base stats', async () => {
  const rm = await createLoadedRewardManager();
  rm.relicManager.addRelic('relic-obsidian-blade-core'); // +8 ATK
  rm.relicManager.addRelic('relic-patch-vial');          // +25% heal
  rm.relicManager.addRelic('relic-clutch-compiler');     // +6 ATK at <= 50% HP

  const challenges = await loadChallengeDatabase({
    readJson: async (file) =>
      JSON.parse(fs.readFileSync(path.join(ROOT, 'data/challenges', file), 'utf8')),
  });
  const chMgr = new ChallengeManager(challenges);
  const strikeCh = chMgr.getById('var-01-weapon-power');

  const combat = new CombatManager({ rng: () => 0.99 });
  combat.startCombat({
    player: { name: 'Relic Hero', hp: 40, maxHp: 100, attack: 10, defense: 5 },
    monster: { id: 'dummy', name: 'Target Dummy', maxHp: 100, attack: 5, defense: 2 },
    challenge: strikeCh,
    challengePool: [strikeCh],
    modifierProvider: ({ playerHp, maxHp }) => rm.getCombatModifiers({ playerHp, maxHp }),
  });

  // Base attack stays 10; modifiers carry +8 (Obsidian Blade Core) + 6 (Clutch Compiler active at 40/100 HP) = +14 ATK!
  const beforeSnap = combat.getSnapshot();
  assert.equal(beforeSnap.player.attack, 10, 'Base stats must remain separate from modifiers');
  assert.equal(beforeSnap.player.modifiers.attackBonus, 14);
  assert.equal(beforeSnap.player.modifiers.healMultiplier, 1.25);

  const turn = combat.submitSolution({ code: strikeCh.solutionReference });
  assert.equal(turn.accepted, true);
  // With 10 base + 14 bonus = 24 ATK vs 2 DEF, damage should clearly exceed unbuffed 10 ATK (~9 dmg)
  assert.ok(turn.playerOutcome.damage >= 20, `Expected relic-boosted damage >= 20, got ${turn.playerOutcome.damage}`);
});

test('Phase 06 reward modules contain zero eval()/new Function() and Sprite Forge stays internal', () => {
  const files = fs
    .readdirSync(path.join(ROOT, 'js/rewards'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => path.join(ROOT, 'js/rewards', f));

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\beval\s*\(|new\s+Function\s*\(/.test(src), false, `Forbidden eval in ${file}`);
  }

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/sprite-forge|sprite forge|challenge-tester/i.test(html), false);
});
