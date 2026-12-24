import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { EventBus } from '../js/core/eventBus.js';
import { BASE_CHARACTER_STATS } from '../js/core/config.js';
import { loadChallengeDatabase } from '../js/coding-engine/index.js';
import { CombatManager } from '../js/combat/index.js';
import { RewardManager } from '../js/rewards/index.js';
import { EncounterCatalog } from '../js/monsters/index.js';
import { PlayerProfileStore } from '../js/progression/index.js';
import {
  InventoryManager,
  EquipmentManager,
  calculatePlayerStats,
} from '../js/inventory/index.js';
import { SkillManager } from '../js/skills/index.js';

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

async function createLoadedSkillEnv() {
  const storage = createMockStorage();
  const eventBus = new EventBus();
  const profileStore = new PlayerProfileStore({ storage, eventBus });
  const skillManager = new SkillManager({ eventBus, storage, profileStore });
  await skillManager.loadData({ readJson: async (p) => readDataJson(p) });

  const rewardManager = new RewardManager({ eventBus });
  await rewardManager.loadData({ readJson: async (p) => readDataJson(p) });

  const inventoryManager = new InventoryManager({
    eventBus,
    rarityManager: rewardManager.rarityManager,
  });
  await inventoryManager.loadData({ readJson: async (p) => readDataJson(p) });
  const equipmentManager = new EquipmentManager({ inventoryManager, eventBus });

  return { storage, eventBus, profileStore, skillManager, rewardManager, inventoryManager, equipmentManager };
}

test('Skill database loads >= 12 active skills, >= 12 passive skills, utility skills, and 4 branches x 4 tiers', async () => {
  const { skillManager } = await createLoadedSkillEnv();

  const active = skillManager.database.getSkillsByCategory('active');
  const passive = skillManager.database.getSkillsByCategory('passive');
  const utility = skillManager.database.getSkillsByCategory('utility');
  const branches = skillManager.database.getBranches();

  assert.ok(active.length >= 12, `Expected >= 12 active skills, got ${active.length}`);
  assert.ok(passive.length >= 12, `Expected >= 12 passive skills, got ${passive.length}`);
  assert.ok(utility.length >= 4);
  assert.equal(branches.length, 4);
  assert.deepEqual(branches.map((b) => b.id), ['offense', 'defense', 'arcane', 'survival']);

  for (const b of branches) {
    assert.ok(b.tiers.length >= 4, `Branch ${b.id} must have >= 4 tiers`);
  }
});

test('SkillPointManager tracks points separately from Codex Shards, prevents negatives & duplicate awards', async () => {
  const { profileStore, skillManager } = await createLoadedSkillEnv();
  const pm = skillManager.pointManager;

  assert.equal(pm.getAvailable(), 3); // starter SP
  assert.equal(profileStore.getProfile().codexShards, 0);

  // Level sync awards 1 SP per level above 1 and strictly deduplicates
  assert.equal(pm.syncFromPlayerLevel(5, 1), 4);
  assert.equal(pm.getAvailable(), 7);
  assert.equal(pm.syncFromPlayerLevel(5, 1), 0, 'Duplicate level milestone SP must be blocked');

  // Cannot spend more than available
  assert.equal(pm.spendPoints(99).success, false);
  assert.equal(pm.getAvailable(), 7);

  // Spend & refund on respec
  assert.equal(pm.spendPoints(2).success, true);
  assert.equal(pm.getAvailable(), 5);
  assert.equal(pm.getSpent(), 2);
  const ref = pm.refundAll();
  assert.equal(ref.refunded, 2);
  assert.equal(pm.getAvailable(), 7);
});

test('Skill unlocking enforces prerequisites, level requirements, max rank, and full respec removes effects', async () => {
  const { skillManager } = await createLoadedSkillEnv();

  // Tier 2 Double Slash requires Power Strike first
  const failPre = skillManager.unlockOrUpgradeSkill('act-double-slash', { playerLevel: 1 });
  assert.equal(failPre.success, false);

  // Unlock Tier 1 Power Strike -> then Tier 2 Double Slash succeeds
  assert.equal(skillManager.unlockOrUpgradeSkill('act-power-strike', { playerLevel: 1 }).success, true);
  // Cannot unlock same maxRank=1 skill twice
  assert.equal(skillManager.unlockOrUpgradeSkill('act-power-strike', { playerLevel: 1 }).success, false);
  assert.equal(skillManager.unlockOrUpgradeSkill('act-double-slash', { playerLevel: 1 }).success, true);

  // Unlock Tier 1 Passive Keen Edge (+3 ATK)
  assert.equal(skillManager.unlockOrUpgradeSkill('pas-keen-edge', { playerLevel: 1 }).success, true);
  const modsWithPassive = skillManager.getPassiveModifiers();
  assert.equal(modsWithPassive.attackBonus, 3);

  // Integrated into centralized Stat Calculator without mutating BASE_CHARACTER_STATS
  const calc = calculatePlayerStats({
    baseStats: BASE_CHARACTER_STATS,
    passiveSkillModifiers: modsWithPassive,
  });
  assert.equal(calc.final.attack, BASE_CHARACTER_STATS.attack + 3);
  assert.equal(BASE_CHARACTER_STATS.attack, 10);

  // Full Respec removes passive bonuses and refunds all 3 spent SP
  const respec = skillManager.resetAllSkills({ inCombat: false });
  assert.equal(respec.success, true);
  assert.equal(respec.refunded, 3);
  assert.equal(skillManager.getPassiveModifiers().attackBonus, 0);
  assert.equal(skillManager.buildManager.getActiveBuild().activeSkillIds.length, 0);
});

test('BuildManager supports preset creation, renaming, switching, invalid build rejection & combat lock', async () => {
  const { skillManager } = await createLoadedSkillEnv();
  const bm = skillManager.buildManager;

  // Reject equipping locked skill
  const bad = bm.configureActiveBuild({ activeSkillIds: ['act-power-strike'] });
  assert.equal(bad.success, false);

  // Unlock 2 skills and create second preset
  skillManager.unlockOrUpgradeSkill('act-power-strike', { playerLevel: 1 });
  skillManager.unlockOrUpgradeSkill('pas-keen-edge', { playerLevel: 1 });

  const created = bm.createPreset('Crit Assassin', {
    activeSkillIds: ['act-power-strike'],
    passiveSkillIds: ['pas-keen-edge'],
  });
  assert.equal(created.success, true);
  assert.equal(bm.renamePreset(created.preset.id, 'Glass Cannon').success, true);

  // Switching blocked during active combat!
  const blocked = bm.switchPreset(created.preset.id, { inCombat: true });
  assert.equal(blocked.success, false);

  // Switching succeeds outside combat
  const switched = bm.switchPreset(created.preset.id, { inCombat: false });
  assert.equal(switched.success, true);
  assert.equal(bm.getActiveBuild().name, 'Glass Cannon');

  // Reject duplicate skill IDs in build
  assert.equal(
    bm.configureActiveBuild({ activeSkillIds: ['act-power-strike', 'act-power-strike'] }).success,
    false
  );
});

test('Skill Synergy engine connects Equipment, Accessories, Relics, and Passives without loops', async () => {
  const { skillManager, rewardManager, inventoryManager, equipmentManager } = await createLoadedSkillEnv();
  skillManager.pointManager.awardPoints(20, 'test-synergy-sp');

  // Equip Crit Weapon + Defense Armour + 2 Accessories + 2 Relics
  inventoryManager.addItem('wpn-stacktrace-katana', 1); // +16% critChance
  inventoryManager.addItem('arm-obsidian-aegis', 1);    // +9 DEF
  inventoryManager.addItem('acc-loop-ring', 1);
  inventoryManager.addItem('acc-logic-pendant', 1);
  equipmentManager.equip('wpn-stacktrace-katana');
  equipmentManager.equip('arm-obsidian-aegis');
  equipmentManager.equip('acc-loop-ring');
  equipmentManager.equip('acc-logic-pendant');
  rewardManager.relicManager.addRelic('relic-debugger-sigil');
  rewardManager.relicManager.addRelic('relic-syntax-ward'); // +2 DEF

  // Evaluate Critical Execution synergy with Crit gear
  const critSkill = skillManager.database.getSkill('act-critical-execution');
  const eqMods = equipmentManager.getModifiers();
  const relMods = rewardManager.getCombatModifiers();
  const critSyn = skillManager.synergyManager.evaluateSkillSynergy({
    skill: critSkill,
    equipmentMods: eqMods,
    relicMods: relMods,
  });
  assert.ok(critSyn.damageMultiplierBonus > 0, 'Crit gear must synergize with Critical Execution');

  // Evaluate Aegis Barrier synergy with Defense gear + Defense relic
  const shieldSkill = skillManager.database.getSkill('act-aegis-barrier');
  const defSyn = skillManager.synergyManager.evaluateSkillSynergy({
    skill: shieldSkill,
    equipmentMods: eqMods,
    relicMods: relMods,
  });
  assert.ok(defSyn.shieldBonus >= 5, 'Defense armour & relic must amplify Aegis Barrier shield');

  // Evaluate Relic Resonance synergy with 2 Relics + 2 Accessories = 4 items (+60% dmg)
  const relSkill = skillManager.database.getSkill('act-relic-resonance');
  const relSyn = skillManager.synergyManager.evaluateSkillSynergy({
    skill: relSkill,
    equippedSlots: equipmentManager.getEquipped(),
    ownedRelics: rewardManager.relicManager.getOwnedRelics(),
  });
  assert.equal(relSyn.damageMultiplierBonus, 0.6);
});

test('Active skills integrate with Phase 05 Combat & Phase 07 Bosses while enforcing Challenge Validation, Cooldowns & Energy', async () => {
  const { skillManager } = await createLoadedSkillEnv();
  skillManager.pointManager.awardPoints(10, 'test-combat-sp');

  skillManager.unlockOrUpgradeSkill('act-iron-guard', { playerLevel: 1 });       // 15E, CD 2, +14 Shield
  skillManager.unlockOrUpgradeSkill('act-power-strike', { playerLevel: 1 });     // 15E, CD 2, 1.5x dmg
  skillManager.unlockOrUpgradeSkill('pas-mana-conduit', { playerLevel: 1 });
  skillManager.unlockOrUpgradeSkill('pas-quick-compile', { playerLevel: 1 });    // -1 CD!

  const challenges = await loadChallengeDatabase({
    readJson: async (file) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/challenges', file), 'utf8')),
  });
  const ch = challenges.find((c) => c.id === 'var-01-weapon-power');

  // Load Syntax Overlord Boss (Phase 07)
  const catalog = new EncounterCatalog();
  await catalog.loadData({ readJson: async (p) => readDataJson(p) });
  const boss = catalog.createEnemyCombatant('boss-syntax-overlord');

  const cm = new CombatManager({ rng: () => 0.99 });
  cm.startCombat({
    player: { hp: 100, maxHp: 100, attack: 20, defense: 6 },
    monster: boss,
    codingMode: 'veteran',
    challenge: ch,
    challengePool: [ch],
    skillManager,
  });

  // 1. Bad code MUST STILL FAIL Phase 04 validation (skills never bypass coding challenges!)
  const badAttempt = cm.submitSolution({ code: 'invalid_syntax(((', selectedSkillId: 'act-power-strike' });
  assert.equal(badAttempt.accepted, false);
  assert.equal(skillManager.cooldownManager.isReady('act-power-strike'), true);

  // 2. Valid solution fires Iron Guard (+Shield), absorbs Boss attack damage, starts cooldown (2 - 1 = 1t via Quick Compile), and consumes Energy
  const energyBefore = skillManager.resourceManager.currentEnergy;
  const t1 = cm.submitSolution({ code: ch.solutionReference, selectedSkillId: 'act-iron-guard' });
  assert.equal(t1.accepted, true);
  assert.equal(t1.playerOutcome.type, 'skill');
  assert.ok(t1.playerOutcome.shieldGranted >= 14);
  assert.ok(t1.playerOutcome.cooldownApplied === 1, 'Quick Compile must reduce CD from 2 to 1');
  // Energy consumed (-15) then regenerated at end of turn (+13), still lower than full
  assert.ok(skillManager.resourceManager.currentEnergy <= energyBefore);

  // 3. Valid solution fires Power Strike on Boss
  const bossHpBefore = cm.monster.hp;
  const t2 = cm.submitSolution({ code: ch.solutionReference, selectedSkillId: 'act-power-strike' });
  assert.equal(t2.accepted, true);
  assert.ok(cm.monster.hp < bossHpBefore, 'Active skill must deal real damage to Boss');
});

test('Apprentice Mode and Veteran Mode have identical skill effects, energy costs, cooldowns & damage', async () => {
  const envApp = await createLoadedSkillEnv();
  const envVet = await createLoadedSkillEnv();

  envApp.skillManager.unlockOrUpgradeSkill('act-power-strike', { playerLevel: 1 });
  envVet.skillManager.unlockOrUpgradeSkill('act-power-strike', { playerLevel: 1 });

  const challenges = await loadChallengeDatabase({
    readJson: async (file) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/challenges', file), 'utf8')),
  });
  const ch = challenges.find((c) => c.id === 'var-01-weapon-power');

  const cmApp = new CombatManager({ rng: () => 0.99 });
  cmApp.startCombat({ monster: 'syntax-slime', codingMode: 'apprentice', challenge: ch, skillManager: envApp.skillManager });
  const rApp = cmApp.submitSolution({ code: ch.solutionReference, selectedSkillId: 'act-power-strike' });

  const cmVet = new CombatManager({ rng: () => 0.99 });
  cmVet.startCombat({ monster: 'syntax-slime', codingMode: 'veteran', challenge: ch, skillManager: envVet.skillManager });
  const rVet = cmVet.submitSolution({ code: ch.solutionReference, selectedSkillId: 'act-power-strike' });

  assert.equal(rApp.playerOutcome.damage, rVet.playerOutcome.damage);
  assert.equal(rApp.playerOutcome.cooldownApplied, rVet.playerOutcome.cooldownApplied);
  assert.equal(rApp.playerOutcome.energyRemaining, rVet.playerOutcome.energyRemaining);
});

test('Phase 11 skill modules contain zero dynamic JS execution and Sprite Forge remains internal', () => {
  const files = fs
    .readdirSync(path.join(ROOT, 'js/skills'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => path.join(ROOT, 'js/skills', f));

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\beval\s*\(|new\s+Function\s*\(/.test(src), false, `Forbidden dynamic execution in ${file}`);
  }

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/sprite-forge|sprite forge|challenge-tester/i.test(html), false);
});
