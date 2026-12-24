import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { EventBus } from '../js/core/eventBus.js';
import { loadChallengeDatabase, ChallengeManager } from '../js/coding-engine/index.js';
import { CombatManager, createPlayerCombatant, getEffectivePlayerStats } from '../js/combat/index.js';
import { RewardManager } from '../js/rewards/index.js';
import {
  EncounterCatalog,
  executeEnemyAbility,
  isAbilityReady,
  tickEnemyCooldownsAndBuffs,
  getEnemyEffectiveAttack,
  evaluateBossPhaseTransition,
  renderAdvancedEnemySprite,
} from '../js/monsters/index.js';

const ROOT = path.resolve(import.meta.dirname, '..');

async function loadCatalog() {
  const cat = new EncounterCatalog();
  await cat.loadData({
    readJson: async (relPath) =>
      JSON.parse(fs.readFileSync(path.join(ROOT, 'data', relPath), 'utf8')),
  });
  return cat;
}

async function loadRewardManager() {
  const rm = new RewardManager();
  await rm.loadData({
    readJson: async (relPath) =>
      JSON.parse(fs.readFileSync(path.join(ROOT, 'data', relPath), 'utf8')),
  });
  return rm;
}

test('Phase 07 JSON catalogs load >= 5 Elites, >= 3 Mini Bosses, >= 3 Bosses, and abilities', async () => {
  const catalog = await loadCatalog();

  assert.ok(catalog.eliteManager.getAllElites().length >= 5);
  assert.ok(catalog.eliteManager.getAllMiniBosses().length >= 3);
  assert.ok(catalog.bossManager.getAllBosses().length >= 3);
  assert.ok(catalog.abilityRegistry.getAll().length >= 6);

  const elite = catalog.createEnemyCombatant('elite-dread-slime');
  assert.equal(elite.tier, 'elite');
  assert.ok(elite.maxHp >= 70);

  const mini = catalog.createEnemyCombatant('miniboss-null-sentinel');
  assert.equal(mini.tier, 'miniboss');
  assert.ok(mini.maxHp > elite.maxHp);

  const boss = catalog.createEnemyCombatant('boss-algorithm-king');
  assert.equal(boss.tier, 'boss');
  assert.equal(boss.totalPhases, 3);
  assert.equal(boss.currentPhase, 1);

  // Sprite rendering check
  const fakeCtx = { imageSmoothingEnabled: true, fillStyle: '', clearRect() {}, fillRect() {} };
  const fakeCanvas = { width: 0, height: 0, getContext: () => fakeCtx };
  const dims = renderAdvancedEnemySprite(fakeCanvas, 'boss-algorithm-king', 'boss', 5);
  assert.equal(dims.width, 80);
  assert.equal(fakeCtx.imageSmoothingEnabled, false);
});

test('Boss ability framework executes all 6 categories and enforces cooldowns', async () => {
  const catalog = await loadCatalog();
  const boss = catalog.createEnemyCombatant('boss-algorithm-king');
  const player = createPlayerCombatant({ hp: 100, maxHp: 100, attack: 12, defense: 4 });

  // 1. Heavy Attack + cooldown activation
  const heavy = catalog.abilityRegistry.get('ab-heavy-syntax-crush');
  assert.equal(isAbilityReady(boss, heavy.id), true);
  const heavyOut = executeEnemyAbility({ ability: heavy, enemy: boss, player, rng: () => 0.99 });
  assert.ok(heavyOut.damage > 0);
  assert.equal(isAbilityReady(boss, heavy.id), false, 'Ability must enter cooldown after use');

  // Cooldown ticks down cleanly
  tickEnemyCooldownsAndBuffs(boss);
  tickEnemyCooldownsAndBuffs(boss);
  assert.equal(isAbilityReady(boss, heavy.id), true);

  // 2. Multi-Hit Attack
  const multi = catalog.abilityRegistry.get('ab-multi-loop-flurry');
  const multiOut = executeEnemyAbility({ ability: multi, enemy: boss, player, rng: () => 0.99 });
  assert.equal(multiOut.hits, 3);
  assert.ok(multiOut.damage >= 3);

  // 3. Defensive Shield
  const shield = catalog.abilityRegistry.get('ab-shield-null-barrier');
  const shieldOut = executeEnemyAbility({ ability: shield, enemy: boss, player });
  assert.equal(shieldOut.type, 'defend');
  assert.equal(boss.defending, true);

  // 4. Temporary Buff
  const baseAtk = getEnemyEffectiveAttack(boss);
  const buff = catalog.abilityRegistry.get('ab-buff-overclock-surge');
  executeEnemyAbility({ ability: buff, enemy: boss, player });
  assert.equal(getEnemyEffectiveAttack(boss), baseAtk + buff.value);

  // 5. Weakening Effect lowers player effective ATK temporarily
  const weaken = catalog.abilityRegistry.get('ab-weaken-stack-corrupt');
  const beforeAtk = getEffectivePlayerStats(player).attack;
  executeEnemyAbility({ ability: weaken, enemy: boss, player });
  assert.equal(getEffectivePlayerStats(player).attack, beforeAtk - weaken.value);

  // 6. Special Attack
  const special = catalog.abilityRegistry.get('ab-special-fatal-exception');
  const specOut = executeEnemyAbility({ ability: special, enemy: boss, player, rng: () => 0.99 });
  assert.ok(specOut.damage > 0);
});

test('Boss phases transition at HP thresholds, preserve exact HP, and prevent duplicate triggers', async () => {
  const catalog = await loadCatalog();
  const king = catalog.createEnemyCombatant('boss-algorithm-king'); // 200 HP, thresholds 0.65 (P2) & 0.30 (P3)

  assert.equal(king.currentPhase, 1);
  assert.equal(evaluateBossPhaseTransition(king).transitioned, false);

  // Cross Phase 2 threshold (120 / 200 = 0.60 <= 0.65)
  king.hp = 120;
  const p2 = evaluateBossPhaseTransition(king);
  assert.equal(p2.transitioned, true);
  assert.equal(p2.fromPhase, 1);
  assert.equal(p2.toPhase, 2);
  assert.equal(king.hp, 120, 'Boss HP must stay consistent across phase transition');
  assert.ok(king.phaseAttackBonus > 0);

  // Evaluating again at 110 HP must NOT re-trigger Phase 2!
  king.hp = 110;
  assert.equal(evaluateBossPhaseTransition(king).transitioned, false);

  // Cross Phase 3 threshold (50 / 200 = 0.25 <= 0.30)
  king.hp = 50;
  const p3 = evaluateBossPhaseTransition(king);
  assert.equal(p3.transitioned, true);
  assert.equal(p3.toPhase, 3);
  assert.equal(king.hp, 50);

  // Evaluating again at 20 HP must NOT re-trigger Phase 3!
  king.hp = 20;
  assert.equal(evaluateBossPhaseTransition(king).transitioned, false);
});

test('End-to-end Boss Battle integrates Phase 04 Challenges, Phase transitions, Boss Defeat & Boss-Exclusive Relics', async () => {
  const catalog = await loadCatalog();
  const rm = await loadRewardManager();
  const challenges = await loadChallengeDatabase({
    readJson: async (file) =>
      JSON.parse(fs.readFileSync(path.join(ROOT, 'data/challenges', file), 'utf8')),
  });
  const chMgr = new ChallengeManager(challenges);
  const strikeCh = chMgr.getById('var-01-weapon-power');

  const bus = new EventBus();
  let phaseEvents = 0;
  bus.on('combat:phase-changed', () => {
    phaseEvents += 1;
  });

  const boss = catalog.createEnemyCombatant('boss-syntax-overlord');
  // Scale down test boss HP slightly for crisp multi-turn test while keeping 60% phase threshold
  boss.maxHp = 80;
  boss.hp = 80;

  const combat = new CombatManager({ eventBus: bus, rng: () => 0.99 });
  combat.startCombat({
    player: { name: 'Boss Slayer', hp: 180, maxHp: 180, attack: 35, defense: 8 },
    monster: boss,
    codingMode: 'veteran',
    challenge: strikeCh,
    challengePool: [strikeCh],
    abilityRegistry: catalog.abilityRegistry,
  });

  let outcome = null;
  for (let i = 0; i < 6 && !combat.getSnapshot().result; i += 1) {
    combat.setChallenge(strikeCh);
    outcome = combat.submitSolution({ code: strikeCh.solutionReference });
    assert.equal(outcome.accepted, true);
  }

  const finalSnap = combat.getSnapshot();
  assert.equal(finalSnap.result.victory, true);
  assert.equal(phaseEvents, 1, 'Boss Phase 2 should have triggered exactly once');
  assert.ok(finalSnap.log.some((e) => e.type === 'phase'), 'Phase change must be logged');

  // Route boss victory through Phase 06 RewardManager via BossRewards
  const offerRes = catalog.createRewardOffer({
    rewardManager: rm,
    combatResult: finalSnap.result,
    enemy: finalSnap.monster,
    floor: 10,
  });

  assert.equal(offerRes.created, true);
  assert.equal(offerRes.offer.choices.length, 4, 'Boss victory must offer 4 reward choices');
  assert.ok(offerRes.bonusGoldAwarded >= 50);
  assert.ok(rm.currencyManager.getGold() >= 50);

  // Verify boss-exclusive relic is present and claimable through existing RewardManager!
  const bossRelicChoice = offerRes.offer.choices.find(
    (c) => c.payload?.relicId === 'relic-overlord-crown'
  );
  assert.ok(bossRelicChoice, 'Boss-exclusive relic should appear in boss reward offer');

  const claimed = rm.claimReward(bossRelicChoice.rewardId);
  assert.equal(claimed.success, true);
  assert.equal(rm.relicManager.hasRelic('relic-overlord-crown'), true);
  assert.equal(rm.getCombatModifiers().attackBonus, 9);
});

test('Phase 07 modules contain zero eval()/new Function() and Sprite Forge remains strictly internal', () => {
  const files = fs
    .readdirSync(path.join(ROOT, 'js/monsters'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => path.join(ROOT, 'js/monsters', f));

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\beval\s*\(|new\s+Function\s*\(/.test(src), false, `Forbidden eval in ${file}`);
  }

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/sprite-forge|sprite forge|challenge-tester/i.test(html), false);
});
