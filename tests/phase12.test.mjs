import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { loadChallengeDatabase, runChallenge } from '../js/coding-engine/index.js';
import { CombatManager } from '../js/combat/index.js';
import { RewardManager } from '../js/rewards/index.js';
import {
  highlightPythonCode,
  indentCodeSelection,
  outdentCodeSelection,
} from '../js/ui/codeEditor.js';
import {
  BLOCK_CATEGORIES,
  BLOCK_TEMPLATES,
  BlockWorkspace,
  validateWorkspaceBlocks,
  compileWorkspaceBlocks,
} from '../js/visual-editor/index.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function loadAllChallenges() {
  return loadChallengeDatabase({
    readJson: async (file) =>
      JSON.parse(fs.readFileSync(path.join(ROOT, 'data/challenges', file), 'utf8')),
  });
}

test('Apprentice Visual Block Editor defines all 8 categories and supports creation, snapping, deletion, rearrangement & zoom', () => {
  assert.equal(BLOCK_CATEGORIES.length, 8);
  assert.deepEqual(
    BLOCK_CATEGORIES.map((c) => c.id).sort(),
    ['combat', 'conditions', 'events', 'functions', 'loops', 'operators', 'queries', 'variables']
  );
  assert.ok(BLOCK_TEMPLATES.length >= 16);

  const ws = new BlockWorkspace();
  const start = ws.addBlock('event_start');
  const setA = ws.addBlock('set_var', { props: { name: 'power', expr: '10' } });
  const loop = ws.addBlock('repeat', { props: { times: '3', iterator: 'i' } });
  const atk = ws.addBlock('combat_attack', { parentId: loop.id, branch: 'body', props: { arg: 'power' } });

  assert.equal(ws.blocks.length, 3);
  assert.equal(ws.findBlock(loop.id).body.length, 1);
  assert.equal(ws.findBlock(loop.id).body[0].id, atk.id);

  // Prevent dragging a container into its own descendant
  assert.equal(ws.moveBlock(loop.id, { targetParentId: loop.id, targetBranch: 'body' }), false);

  // Rearrange blocks cleanly
  assert.equal(ws.moveBlockRelative(loop.id, 'up'), true);
  assert.equal(ws.blocks[1].id, loop.id);
  assert.equal(ws.blocks[2].id, setA.id);

  // Update field & delete block
  assert.equal(ws.updateBlockField(setA.id, 'expr', '15'), true);
  assert.equal(ws.findBlock(setA.id).props.expr, '15');
  assert.equal(ws.removeBlock(start.id), true);
  assert.equal(ws.blocks.length, 2);

  // Zoom clamping
  assert.equal(ws.setZoom(2.5), 1.25);
  assert.equal(ws.setZoom(0.1), 0.75);
});

test('Apprentice Block Validator detects invalid block structures cleanly without throwing', () => {
  // 1. Empty workspace
  const emptyRes = validateWorkspaceBlocks([]);
  assert.equal(emptyRes.valid, false);
  assert.equal(emptyRes.errors[0].category, 'Invalid Block Structure');

  // 2. Invalid identifier + empty loop body + return outside function + nested event_start
  const ws = new BlockWorkspace();
  const badVar = ws.addBlock('set_var', { props: { name: '123bad', expr: '5' } });
  const emptyLoop = ws.addBlock('repeat', { props: { times: '3', iterator: 'i' } });
  const badReturn = ws.addBlock('return_val', { props: { expr: '42' } });
  const ifBlk = ws.addBlock('if', { props: { left: 'x', operator: '<', right: '10' } });
  const nestedStart = ws.addBlock('event_start', { parentId: ifBlk.id, branch: 'thenBody' });

  const check = validateWorkspaceBlocks(ws.getBlocks());
  assert.equal(check.valid, false);
  const ids = new Set(check.errors.map((e) => e.blockId));
  assert.equal(ids.has(badVar.id), true);
  assert.equal(ids.has(emptyLoop.id), true);
  assert.equal(ids.has(badReturn.id), true);
  assert.equal(ids.has(nestedStart.id), true);

  // compileWorkspaceBlocks returns structured ok:false error
  const comp = compileWorkspaceBlocks(ws.getBlocks());
  assert.equal(comp.ok, false);
  assert.ok(comp.errors.length >= 4);
});

test('Veteran Code Editor supports syntax highlighting, indent/outdent controls, and syntax/runtime error reporting', async () => {
  const html = highlightPythonCode('for i in range(3):\n    attack(15)\n');
  assert.ok(html.includes('dd-tok-keyword'));
  assert.ok(html.includes('dd-tok-func'));
  assert.ok(html.includes('dd-tok-number'));
  assert.ok(html.includes('dd-tok-br-0'));

  // Indentation & Outdentation controls
  const ind = indentCodeSelection('attack()\ndefend()', 0, 16, 4);
  assert.equal(ind.value, '    attack()\n    defend()');
  const out = outdentCodeSelection(ind.value, 0, ind.value.length, 4);
  assert.equal(out.value, 'attack()\ndefend()');

  const challenges = await loadAllChallenges();
  const ch = challenges.find((c) => c.id === 'var-01-weapon-power');

  // Syntax error reported with line number
  const synErr = runChallenge({ challenge: ch, codingMode: 'veteran', code: 'power = 15\nattack((' });
  assert.equal(synErr.success, false);
  assert.equal(synErr.executionStatus, 'syntax_error');
  assert.ok(synErr.feedback.location?.line >= 1);

  // Runtime undefined variable error reported cleanly
  const rtErr = runChallenge({ challenge: ch, codingMode: 'veteran', code: 'attack(unknown_var)' });
  assert.equal(rtErr.success, false);
  assert.equal(rtErr.feedback.category, 'Undefined Variable');
});

test('Shared Engine Parity: Apprentice Visual Blocks & Veteran Python solve identical challenges with identical combat & reward results', async () => {
  const challenges = await loadAllChallenges();

  // Challenge A: Variables (var-01-weapon-power: damage = 15, print(damage), attack(damage))
  const varCh = challenges.find((c) => c.id === 'var-01-weapon-power');
  const wsVar = new BlockWorkspace();
  wsVar.addBlock('event_start');
  wsVar.addBlock('set_var', { props: { name: 'damage', expr: '15' } });
  wsVar.addBlock('print', { props: { expr: 'damage' } });
  wsVar.addBlock('combat_attack', { props: { arg: 'damage' } });
  const compVar = compileWorkspaceBlocks(wsVar.getBlocks());
  assert.equal(compVar.ok, true);

  const appVarRes = runChallenge({ challenge: varCh, codingMode: 'apprentice', blocks: compVar.compilerBlocks });
  const vetVarRes = runChallenge({ challenge: varCh, codingMode: 'veteran', code: varCh.solutionReference });
  assert.equal(appVarRes.success, true);
  assert.equal(vetVarRes.success, true);
  assert.deepEqual(appVarRes.generatedGameActions, vetVarRes.generatedGameActions);

  // Challenge B: Conditions + Live Queries (cond-01-heal-or-attack)
  const condCh = challenges.find((c) => c.id === 'cond-01-heal-or-attack');
  const wsCond = new BlockWorkspace();
  const ifBlk = wsCond.addBlock('if', { props: { left: 'get_player_hp()', operator: '<', right: '40' } });
  wsCond.addBlock('combat_heal', { parentId: ifBlk.id, branch: 'thenBody', props: { arg: '25' } });
  wsCond.addBlock('combat_attack', { parentId: ifBlk.id, branch: 'elseBody', props: { arg: '15' } });
  const compCond = compileWorkspaceBlocks(wsCond.getBlocks());
  assert.equal(compCond.ok, true);

  const appCondRes = runChallenge({ challenge: condCh, codingMode: 'apprentice', blocks: compCond.compilerBlocks });
  const vetCondRes = runChallenge({ challenge: condCh, codingMode: 'veteran', code: condCh.solutionReference });
  assert.equal(appCondRes.success, true);
  assert.equal(vetCondRes.success, true);
  assert.deepEqual(appCondRes.generatedGameActions, vetCondRes.generatedGameActions);

  // Challenge C: Repeat Loop (loop-01-triple-slash)
  const loopCh = challenges.find((c) => c.id === 'loop-01-triple-slash');
  const wsLoop = new BlockWorkspace();
  const rep = wsLoop.addBlock('repeat', { props: { times: '3', iterator: 'i' } });
  wsLoop.addBlock('combat_attack', { parentId: rep.id, branch: 'body', props: { arg: '' } });
  const compLoop = compileWorkspaceBlocks(wsLoop.getBlocks());
  assert.equal(compLoop.ok, true);

  const appLoopRes = runChallenge({ challenge: loopCh, codingMode: 'apprentice', blocks: compLoop.compilerBlocks });
  const vetLoopRes = runChallenge({ challenge: loopCh, codingMode: 'veteran', code: loopCh.solutionReference });
  assert.equal(appLoopRes.success, true);
  assert.equal(vetLoopRes.success, true);
  assert.deepEqual(appLoopRes.generatedGameActions, vetLoopRes.generatedGameActions);

  // Challenge D: Functions (fn-02-combo-cast: def guarded_strike(power): attack(power); defend(); call twice)
  const funcCh = challenges.find((c) => c.id === 'fn-02-combo-cast');
  const wsFunc = new BlockWorkspace();
  const fnDef = wsFunc.addBlock('func_def', { props: { name: 'guarded_strike', params: 'power' } });
  wsFunc.addBlock('combat_attack', { parentId: fnDef.id, branch: 'body', props: { arg: 'power' } });
  wsFunc.addBlock('combat_defend', { parentId: fnDef.id, branch: 'body' });
  wsFunc.addBlock('func_call', { props: { name: 'guarded_strike', args: '12' } });
  wsFunc.addBlock('func_call', { props: { name: 'guarded_strike', args: '12' } });
  const compFunc = compileWorkspaceBlocks(wsFunc.getBlocks());
  assert.equal(compFunc.ok, true);

  const appFuncRes = runChallenge({ challenge: funcCh, codingMode: 'apprentice', blocks: compFunc.compilerBlocks });
  const vetFuncRes = runChallenge({ challenge: funcCh, codingMode: 'veteran', code: funcCh.solutionReference });
  assert.equal(appFuncRes.success, true);
  assert.equal(vetFuncRes.success, true);
  assert.deepEqual(appFuncRes.generatedGameActions, vetFuncRes.generatedGameActions);

  // Identical Combat & Reward Outcomes in CombatManager + RewardManager
  const cmApp = new CombatManager({ rng: () => 0.99 });
  cmApp.startCombat({ monster: 'syntax-slime', codingMode: 'apprentice', challenge: loopCh });
  const outApp = cmApp.submitSolution({ blocks: compLoop.compilerBlocks });

  const cmVet = new CombatManager({ rng: () => 0.99 });
  cmVet.startCombat({ monster: 'syntax-slime', codingMode: 'veteran', challenge: loopCh });
  const outVet = cmVet.submitSolution({ code: loopCh.solutionReference });

  assert.equal(outApp.playerOutcome.damage, outVet.playerOutcome.damage);
  assert.equal(cmApp.monster.hp, cmVet.monster.hp);

  // Identical Reward offers for same deterministic RNG
  const rm = new RewardManager();
  await rm.loadData({
    readJson: async (p) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', p), 'utf8')),
  });
  const offerApp = rm.createOfferFromCombatResult(
    { victory: true, rewardEligible: true, codingMode: 'apprentice', monster: { name: 'Slime', type: 'Syntax' } },
    { floor: 3, rng: () => 0.42 }
  );
  const offerVet = rm.createOfferFromCombatResult(
    { victory: true, rewardEligible: true, codingMode: 'veteran', monster: { name: 'Slime', type: 'Syntax' } },
    { floor: 3, rng: () => 0.42 }
  );
  assert.deepEqual(
    offerApp.offer.choices.map((c) => c.uniqueKey),
    offerVet.offer.choices.map((c) => c.uniqueKey)
  );
});

test('Execution limits stop infinite While loops identically in both Apprentice and Veteran modes', async () => {
  const challenges = await loadAllChallenges();
  const ch = challenges.find((c) => c.id === 'loop-01-triple-slash');

  // Apprentice infinite while loop
  const ws = new BlockWorkspace();
  const wh = ws.addBlock('while', { props: { left: '1', operator: '==', right: '1' } });
  ws.addBlock('combat_attack', { parentId: wh.id, branch: 'body', props: { arg: '' } });
  const comp = compileWorkspaceBlocks(ws.getBlocks());
  assert.equal(comp.ok, true);

  const appRes = runChallenge({
    challenge: ch,
    codingMode: 'apprentice',
    blocks: comp.compilerBlocks,
    limits: { maxLoopIterations: 25, maxInstructions: 200 },
  });
  const vetRes = runChallenge({
    challenge: ch,
    codingMode: 'veteran',
    code: 'while 1 == 1:\n    attack()',
    limits: { maxLoopIterations: 25, maxInstructions: 200 },
  });

  assert.equal(appRes.success, false);
  assert.equal(vetRes.success, false);
  assert.equal(appRes.executionStatus, 'limit_exceeded');
  assert.equal(vetRes.executionStatus, 'limit_exceeded');
});

test('No Mercy rule: Monster counter-attacks player on wrong code identically in Apprentice & Veteran modes and can defeat low-HP player', async () => {
  const challenges = await loadAllChallenges();
  const varCh = challenges.find((c) => c.id === 'var-01-weapon-power');

  // Identical counter-attack damage on failed Apprentice vs Veteran submissions
  const cmVet = new CombatManager({ rng: () => 0.99 });
  cmVet.startCombat({
    player: { hp: 50, maxHp: 100, attack: 10, defense: 3 },
    monster: { id: 'syntax-slime', name: 'Syntax Slime', maxHp: 45, attack: 12, defense: 2 },
    codingMode: 'veteran',
    challenge: varCh,
  });
  const vetFail = cmVet.submitSolution({ code: 'damage = 999' });
  assert.equal(vetFail.accepted, false);
  assert.ok(vetFail.monsterOutcome.damage > 0, 'Monster must punish wrong Veteran code');
  assert.equal(cmVet.player.hp, 50 - vetFail.monsterOutcome.damage);

  const cmApp = new CombatManager({ rng: () => 0.99 });
  cmApp.startCombat({
    player: { hp: 50, maxHp: 100, attack: 10, defense: 3 },
    monster: { id: 'syntax-slime', name: 'Syntax Slime', maxHp: 45, attack: 12, defense: 2 },
    codingMode: 'apprentice',
    challenge: varCh,
  });
  const appFail = cmApp.punishFailedCode('Invalid Block Structure');
  assert.equal(appFail.punished, true);
  assert.equal(appFail.monsterOutcome.damage, vetFail.monsterOutcome.damage);
  assert.equal(cmApp.player.hp, cmVet.player.hp);

  // Fatal code error defeats low-HP player immediately
  const cmLow = new CombatManager({ rng: () => 0.99 });
  cmLow.startCombat({
    player: { hp: 4, maxHp: 100, attack: 10, defense: 0 },
    monster: { id: 'syntax-slime', name: 'Syntax Slime', maxHp: 45, attack: 15, defense: 2 },
    codingMode: 'veteran',
    challenge: varCh,
  });
  const fatal = cmLow.submitSolution({ code: 'bad syntax((' });
  assert.equal(fatal.accepted, false);
  assert.equal(fatal.result.outcome, 'defeat');
  assert.equal(cmLow.player.hp, 0);
});

test('Phase 12 visual editor modules contain zero dynamic JS execution, responsive HTML exists & Sprite Forge stays internal', () => {
  const files = fs
    .readdirSync(path.join(ROOT, 'js/visual-editor'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => path.join(ROOT, 'js/visual-editor', f));

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\beval\s*\(|new\s+Function\s*\(/.test(src), false, `Forbidden dynamic execution in ${file}`);
  }

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('id="dd-apprentice-editor-panel"'));
  assert.ok(html.includes('id="dd-veteran-editor-panel"'));
  assert.ok(html.includes('id="dd-combat-output-console"'));
  assert.equal(/sprite-forge|sprite forge|challenge-tester/i.test(html), false);
});
