import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { EventBus } from '../js/core/eventBus.js';
import { loadChallengeDatabase, ChallengeManager } from '../js/coding-engine/index.js';
import {
  PLAYER_STATUS,
  createPlayerCombatant,
  isPlayerAlive,
  applyPlayerDamage,
  applyPlayerHeal,
  applyPlayerDefend,
  clearPlayerDefend,
  MONSTER_STATUS,
  TEST_MONSTERS,
  createMonsterCombatant,
  isMonsterAlive,
  applyMonsterDamage,
  renderMonsterSprite,
  calculateAttackDamage,
  calculateHealAmount,
  chooseMonsterAction,
  CombatLog,
  COMBAT_PHASES,
  CombatStateMachine,
  CombatManager,
} from '../js/combat/index.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHALLENGES_DIR = path.join(ROOT, 'data/challenges');

async function loadChallenges() {
  return loadChallengeDatabase({
    readJson: async (file) =>
      JSON.parse(fs.readFileSync(path.join(CHALLENGES_DIR, file), 'utf8')),
  });
}

test('Player HP management clamps to 0..maxHp, caps healing, prevents dead actions, and does not stack Defend', () => {
  const player = createPlayerCombatant({ hp: 150, maxHp: 100, attack: 10, defense: 5 });
  assert.equal(player.hp, 100);
  assert.equal(isPlayerAlive(player), true);

  // Damage & Heal clamping
  applyPlayerDamage(player, 40);
  assert.equal(player.hp, 60);

  const healRes = applyPlayerHeal(player, 999);
  assert.equal(player.hp, 100, 'HP must never exceed maxHp');
  assert.equal(healRes.healed, 40);

  // Non-stacking Defend
  const d1 = applyPlayerDefend(player);
  const d2 = applyPlayerDefend(player);
  assert.equal(d1.defenseBonus, d2.defenseBonus);
  assert.equal(player.defenseBonus, d1.defenseBonus, 'Defend must not stack permanently');
  clearPlayerDefend(player);
  assert.equal(player.defending, false);
  assert.equal(player.defenseBonus, 0);

  // Lethal damage -> HP clamped to 0, dead player cannot heal or defend
  applyPlayerDamage(player, 500);
  assert.equal(player.hp, 0);
  assert.equal(player.status, PLAYER_STATUS.DEFEATED);
  assert.equal(isPlayerAlive(player), false);
  assert.equal(applyPlayerHeal(player, 50).healed, 0);
  assert.equal(applyPlayerDefend(player).applied, false);
});

test('Monster HP management, test monsters, and pixel sprite rendering work cleanly', () => {
  assert.ok(TEST_MONSTERS.length >= 3);
  const slime = createMonsterCombatant('syntax-slime');
  assert.equal(slime.name, 'Syntax Slime');
  assert.equal(isMonsterAlive(slime), true);

  applyMonsterDamage(slime, 20);
  assert.equal(slime.hp, slime.maxHp - 20);

  applyMonsterDamage(slime, 999);
  assert.equal(slime.hp, 0);
  assert.equal(slime.status, MONSTER_STATUS.DEFEATED);
  assert.equal(isMonsterAlive(slime), false);

  const fakeCtx = { imageSmoothingEnabled: true, fillStyle: '', clearRect() {}, fillRect() {} };
  const fakeCanvas = { width: 0, height: 0, getContext: () => fakeCtx };
  const dims = renderMonsterSprite(fakeCanvas, 'logic-goblin', 4);
  assert.equal(dims.width, 64);
  assert.equal(dims.height, 64);
  assert.equal(fakeCtx.imageSmoothingEnabled, false);
});

test('DamageCalculator handles ATK/DEF, never negative, critical hits, defend mitigation, and heal caps', () => {
  const normal = calculateAttackDamage({
    attackerAttack: 12,
    defenderDefense: 4,
    defenderDefending: false,
    allowCrit: true,
    critChance: 0.5,
    critDamage: 1.5,
    rng: () => 0.99,
  });
  assert.equal(normal.isCritical, false);
  assert.equal(normal.damage, 8);

  const crit = calculateAttackDamage({
    attackerAttack: 12,
    defenderDefense: 4,
    defenderDefending: false,
    allowCrit: true,
    critChance: 0.5,
    critDamage: 1.5,
    rng: () => 0.01,
  });
  assert.equal(crit.isCritical, true);
  assert.equal(crit.damage, 12);

  const guarded = calculateAttackDamage({
    attackerAttack: 12,
    defenderDefense: 4,
    defenderDefending: true,
    allowCrit: false,
    rng: () => 0.99,
  });
  assert.ok(guarded.damage < normal.damage && guarded.damage >= 1);

  const highDef = calculateAttackDamage({
    attackerAttack: 5,
    defenderDefense: 99,
    defenderDefending: true,
  });
  assert.equal(highDef.damage, 1, 'Positive attack damage must never be negative');

  // Bounded healing cap (30% of 100 maxHp = 30)
  assert.equal(calculateHealAmount({ requestedAmount: 500, maxHp: 100 }), 30);
  assert.equal(calculateHealAmount({ requestedAmount: 15, maxHp: 100 }), 15);
});

test('MonsterAI selects predictable attack, low-HP defend, and turn-3 special action', () => {
  const goblin = createMonsterCombatant('logic-goblin');
  const player = createPlayerCombatant();

  assert.equal(chooseMonsterAction(goblin, player, 1).type, 'attack');
  assert.equal(chooseMonsterAction(goblin, player, 3).type, 'special');

  goblin.hp = Math.floor(goblin.maxHp * 0.25);
  assert.equal(chooseMonsterAction(goblin, player, 2).type, 'defend');
  goblin.defendedLastTurn = true;
  assert.equal(chooseMonsterAction(goblin, player, 2).type, 'attack');
});

test('CombatStateMachine enforces valid transitions and blocks duplicate player/monster actions', () => {
  const sm = new CombatStateMachine();
  assert.throws(() => sm.transition(COMBAT_PHASES.MONSTER_TURN));

  sm.beginCombat();
  assert.equal(sm.phase, COMBAT_PHASES.PLAYER_TURN);
  assert.equal(sm.canAcceptPlayerAction(), true);

  sm.markPlayerActed();
  assert.equal(sm.canAcceptPlayerAction(), false);
  assert.throws(() => sm.markPlayerActed(), /multiple player actions/);

  sm.transition(COMBAT_PHASES.MONSTER_TURN);
  assert.equal(sm.canRunMonsterTurn(), true);
  sm.markMonsterActed();
  assert.equal(sm.canRunMonsterTurn(), false);
  assert.throws(() => sm.markMonsterActed(), /already executed/);

  sm.advanceTurn();
  assert.equal(sm.turnNumber, 2);
  assert.equal(sm.phase, COMBAT_PHASES.PLAYER_TURN);
});

test('CombatManager integrates Phase 04 validation, rejects bad code before action, expires defend, and detects Victory', async () => {
  const challenges = await loadChallenges();
  const chMgr = new ChallengeManager(challenges);
  const strikeCh = chMgr.getById('var-01-weapon-power');
  const defendCh = chMgr.getById('cond-02-tactical-stance');

  const bus = new EventBus();
  const combat = new CombatManager({ eventBus: bus, rng: () => 0.99 });

  combat.startCombat({
    player: { name: 'Tester', hp: 100, maxHp: 100, attack: 16, defense: 5 },
    monster: { id: 'test-slime', name: 'Test Slime', maxHp: 30, attack: 10, defense: 2 },
    codingMode: 'veteran',
    challenge: strikeCh,
    challengePool: [strikeCh],
  });

  // 1. Invalid code must NOT execute any combat action or advance turn
  const failed = combat.submitSolution({ code: 'damage = 0\nattack(damage)' });
  assert.equal(failed.accepted, false);
  assert.equal(combat.getSnapshot().monster.hp, 30, 'Monster HP untouched on failed challenge');
  assert.equal(combat.getSnapshot().turnNumber, 1);

  // 2. Defend challenge (player HP 100 > 30 and enemy HP 30 > 20 -> live branch chooses defend!)
  combat.setChallenge(defendCh);
  const defended = combat.submitSolution({ code: defendCh.solutionReference });
  assert.equal(defended.accepted, true);
  assert.equal(defended.playerOutcome.type, 'defend');
  assert.equal(defended.monsterOutcome.blockedByDefend, true);
  assert.equal(combat.getSnapshot().player.defending, false, 'Temporary defend must expire after monster turn');
  assert.equal(combat.getSnapshot().turnNumber, 2);

  // 3. Valid strikes defeat the 30 HP Test Slime -> Victory!
  let latest = null;
  for (let i = 0; i < 4 && !combat.getSnapshot().result; i += 1) {
    combat.setChallenge(strikeCh);
    latest = combat.submitSolution({ code: strikeCh.solutionReference });
    assert.equal(latest.accepted, true);
  }
  assert.equal(latest.result.victory, true);
  assert.equal(latest.result.rewardEligible, true);
  assert.equal(latest.result.monster.defeated, true);

  // 4. Actions after combat victory must be rejected
  const afterEnd = combat.submitSolution({ code: strikeCh.solutionReference });
  assert.equal(afterEnd.accepted, false);
  assert.match(afterEnd.reason, /already ended/i);
});

test('CombatManager detects Player Defeat cleanly and CombatLog stays bounded', async () => {
  const challenges = await loadChallenges();
  const chMgr = new ChallengeManager(challenges);
  const strikeCh = chMgr.getById('var-01-weapon-power');

  const combat = new CombatManager({ rng: () => 0.99, maxLogEntries: 12 });
  combat.startCombat({
    player: { name: 'Fragile Hero', hp: 5, maxHp: 100, attack: 10, defense: 0 },
    monster: { id: 'heavy-ogre', name: 'Heavy Ogre', maxHp: 90, attack: 40, defense: 2 },
    challenge: strikeCh,
    challengePool: [strikeCh],
  });

  const turn1 = combat.submitSolution({ code: strikeCh.solutionReference });
  assert.equal(turn1.accepted, true);
  assert.equal(turn1.result.outcome, 'defeat');
  assert.equal(turn1.result.victory, false);
  assert.equal(turn1.result.rewardEligible, false);
  assert.equal(turn1.result.player.defeated, true);
  assert.equal(combat.getSnapshot().phase, COMBAT_PHASES.DEFEAT);

  // Dead player cannot submit again
  const retry = combat.submitSolution({ code: strikeCh.solutionReference });
  assert.equal(retry.accepted, false);

  // Bounded CombatLog check
  const log = new CombatLog(10);
  for (let i = 0; i < 30; i += 1) {
    log.add({ turn: i + 1, type: 'info', message: `Entry ${i}` });
  }
  assert.equal(log.getEntries().length, 10);
});

test('Combat modules contain zero eval()/new Function() and index.html keeps Sprite Forge hidden', () => {
  const combatFiles = fs
    .readdirSync(path.join(ROOT, 'js/combat'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => path.join(ROOT, 'js/combat', f));

  for (const file of combatFiles) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\beval\s*\(|new\s+Function\s*\(/.test(src), false, `Forbidden eval in ${file}`);
  }

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/sprite-forge|sprite forge|challenge-tester/i.test(html), false);
});
