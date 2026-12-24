import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  CHALLENGE_PACK_FILES,
  VALID_CONCEPTS,
  VALID_DIFFICULTIES,
  ERROR_CATEGORIES,
  loadChallengeDatabase,
  ChallengeManager,
  parsePythonToSharedProgram,
  compileBlocksToSharedProgram,
  validateSharedProgram,
  executeSharedProgram,
  runChallenge,
} from '../js/coding-engine/index.js';
import { highlightPythonCode, formatInlineCodeHtml } from '../js/ui/codeEditor.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const CHALLENGES_DIR = path.join(ROOT, 'data/challenges');

async function loadLocalChallenges() {
  return loadChallengeDatabase({
    readJson: async (file) =>
      JSON.parse(fs.readFileSync(path.join(CHALLENGES_DIR, file), 'utf8')),
  });
}

test('Challenge database loads >= 20 valid challenges covering all 10 concepts & 4 difficulties', async () => {
  const challenges = await loadLocalChallenges();
  assert.ok(challenges.length >= 24, `Expected >= 24 challenges, got ${challenges.length}`);
  assert.equal(CHALLENGE_PACK_FILES.length, 8);

  const manager = new ChallengeManager(challenges);
  assert.equal(manager.getCount(), challenges.length);

  // Verify every required programming concept and difficulty level is covered
  const conceptsPresent = new Set(manager.getConcepts());
  for (const concept of VALID_CONCEPTS) {
    assert.equal(conceptsPresent.has(concept), true, `Missing concept coverage: ${concept}`);
  }
  const diffsPresent = new Set(manager.getDifficulties());
  for (const diff of VALID_DIFFICULTIES) {
    assert.equal(diffsPresent.has(diff), true, `Missing difficulty coverage: ${diff}`);
  }

  // Verify selection & filtering
  const selected = manager.select('loop-01-triple-slash');
  assert.equal(selected.name, 'Triple Slash Loop');
  assert.equal(manager.getSelected().id, 'loop-01-triple-slash');
  assert.ok(manager.filter({ difficulty: 'Expert' }).length >= 3);
  assert.ok(manager.filter({ concept: 'Functions' }).length >= 3);
});

test('All 24 challenge reference solutions pass 100% of their test cases through the real engine', async () => {
  const challenges = await loadLocalChallenges();

  for (const ch of challenges) {
    const result = runChallenge({
      challenge: ch,
      codingMode: 'veteran',
      code: ch.solutionReference,
    });

    assert.equal(
      result.success,
      true,
      `Reference solution failed for ${ch.id}: ${JSON.stringify(result.errors)}`
    );
    assert.equal(result.validationStatus, 'passed');
    assert.equal(result.executionStatus, 'completed');
    assert.equal(result.passed, result.total);
    assert.equal(result.failed, 0);
    assert.equal(result.challengeId, ch.id);
  }
});

test('Incorrect solutions fail cleanly with learner-friendly feedback and zero solution leakage', async () => {
  const challenges = await loadLocalChallenges();
  const manager = new ChallengeManager(challenges);
  const ch = manager.getById('op-01-critical-math');

  const result = runChallenge({
    challenge: ch,
    codingMode: 'veteran',
    code: 'total = base_atk + bonus\nprint(total)\nattack(total)',
  });

  assert.equal(result.success, false);
  assert.equal(result.validationStatus, 'failed');
  assert.equal(result.failed, result.total);
  assert.ok(result.errors.length > 0);
  assert.equal(result.errors[0].category, ERROR_CATEGORIES.INCORRECT_OUTPUT);
  assert.equal(result.errors[0].canRetry, true);
  assert.ok(result.errors[0].hint.length > 0);
  assert.equal(result.generatedGameActions.length, 0);
});

test('Apprentice Visual Blocks and Veteran Python code compile to Shared Program IR and validate identically', async () => {
  const challenges = await loadLocalChallenges();
  const manager = new ChallengeManager(challenges);
  const loopChallenge = manager.getById('loop-01-triple-slash');

  const apprenticeBlocks = [
    {
      block: 'repeat',
      times: 3,
      body: [{ block: 'action', action: 'attack' }],
    },
  ];

  const irFromBlocks = compileBlocksToSharedProgram(apprenticeBlocks);
  assert.equal(validateSharedProgram(irFromBlocks).valid, true);

  const apprenticeResult = runChallenge({
    challenge: loopChallenge,
    codingMode: 'apprentice',
    blocks: apprenticeBlocks,
  });

  const veteranResult = runChallenge({
    challenge: loopChallenge,
    codingMode: 'veteran',
    code: 'for i in range(3):\n    attack()',
  });

  assert.equal(apprenticeResult.success, true);
  assert.equal(veteranResult.success, true);
  assert.deepEqual(apprenticeResult.generatedGameActions, veteranResult.generatedGameActions);
  assert.equal(apprenticeResult.generatedGameActions.length, 3);
});

test('Interpreter supports variables, arithmetic, conditions, loops, functions, and approved game functions', () => {
  const program = parsePythonToSharedProgram(`
def boost(x):
    return x * 2 + 1

hp = get_player_hp()
enemy = get_enemy_hp()
if hp > 50 and enemy > 10:
    dmg = boost(4)
    attack(dmg)
    defend()
    print("OK", dmg)
else:
    heal(20)
`);

  const exec = executeSharedProgram(program, {
    context: { playerHp: 85, enemyHp: 40 },
  });

  assert.deepEqual(exec.outputs, ['OK 9']);
  assert.equal(exec.variables.dmg, 9);
  assert.equal(exec.actions.length, 2);
  assert.equal(exec.actions[0].type, 'attack');
  assert.equal(exec.actions[0].power, 9);
  assert.equal(exec.actions[1].type, 'defend');
});

test('Security sandbox rejects forbidden constructs, disallowed functions, bad syntax, undefined vars, and infinite loops', async () => {
  const challenges = await loadLocalChallenges();
  const manager = new ChallengeManager(challenges);
  const varChallenge = manager.getById('var-01-weapon-power');

  // 1. Forbidden keywords (import, eval, exec, open, __dunder__)
  for (const dangerous of [
    'import os',
    'eval("1 + 1")',
    'exec("x = 1")',
    'open("secret.txt")',
    'x = __proto__',
  ]) {
    const res = runChallenge({ challenge: varChallenge, code: dangerous });
    assert.equal(res.success, false);
    assert.equal(res.executionStatus, 'syntax_error');
    assert.equal(res.errors[0].category, ERROR_CATEGORIES.INVALID_OPERATION);
  }

  // 2. Disallowed game function for this challenge (heal() is not in var-01 allowedOperations)
  const disallowed = runChallenge({
    challenge: varChallenge,
    code: 'heal(50)',
  });
  assert.equal(disallowed.success, false);
  assert.equal(disallowed.errors[0].category, ERROR_CATEGORIES.INVALID_OPERATION);

  // 3. Invalid syntax
  const badSyntax = runChallenge({
    challenge: varChallenge,
    code: 'if True\n    attack(10)',
  });
  assert.equal(badSyntax.success, false);
  assert.equal(badSyntax.executionStatus, 'syntax_error');
  assert.equal(badSyntax.errors[0].category, ERROR_CATEGORIES.SYNTAX);
  assert.equal(badSyntax.errors[0].location.line, 1);

  // 4. Undefined variable
  const undef = runChallenge({
    challenge: varChallenge,
    code: 'print(missing_var)',
  });
  assert.equal(undef.success, false);
  assert.equal(undef.errors[0].category, ERROR_CATEGORIES.UNDEFINED_VARIABLE);

  // 5. Infinite while loop stopped safely
  const infLoop = runChallenge({
    challenge: varChallenge,
    code: 'while True:\n    damage = 1',
    limits: { maxLoopIterations: 50, maxInstructions: 500 },
  });
  assert.equal(infLoop.success, false);
  assert.equal(infLoop.executionStatus, 'limit_exceeded');
  assert.equal(infLoop.errors[0].category, ERROR_CATEGORIES.EXECUTION_LIMIT);

  // 6. Infinite recursion stopped safely
  const infRec = runChallenge({
    challenge: varChallenge,
    code: 'def boom(n):\n    return boom(n + 1)\nboom(1)',
    limits: { maxCallDepth: 12 },
  });
  assert.equal(infRec.success, false);
  assert.equal(infRec.executionStatus, 'limit_exceeded');
  assert.equal(infRec.errors[0].category, ERROR_CATEGORIES.EXECUTION_LIMIT);
});

test('Zero eval()/new Function() in coding engine & developer tools stay isolated from index.html', () => {
  const engineFiles = fs
    .readdirSync(path.join(ROOT, 'js/coding-engine'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => path.join(ROOT, 'js/coding-engine', f));
  engineFiles.push(path.join(ROOT, 'tools/challenge-tester/tester.js'));

  for (const file of engineFiles) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/\beval\s*\(|new\s+Function\s*\(/.test(src), false, `Forbidden eval found in ${file}`);
  }

  const playerHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/challenge-tester|sprite-forge/i.test(playerHtml), false, 'Developer tools must not be exposed in index.html');
});

test('VS Code-style Python syntax highlighter & inline code formatter produce safe token markup', () => {
  const highlighted = highlightPythonCode('# comment\nif get_player_hp() < 40:\n    heal((25))');
  assert.ok(highlighted.includes('dd-tok-comment'));
  assert.ok(highlighted.includes('dd-tok-keyword'));
  assert.ok(highlighted.includes('dd-tok-func'));
  assert.ok(highlighted.includes('dd-tok-number'));
  assert.ok(highlighted.includes('dd-tok-br-0'));
  assert.ok(highlighted.includes('dd-tok-br-1'));

  const formatted = formatInlineCodeHtml('Call `heal(25)` if <script>alert(1)</script>');
  assert.ok(formatted.includes('<code class="dd-inline-code">heal(25)</code>'));
  assert.equal(formatted.includes('<script>'), false, 'HTML must be safely escaped');
});
