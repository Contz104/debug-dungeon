/**
 * DEBUG DUNGEON — Approved Game & Safe Built-in Functions Registry (Phase 04)
 * Strictly whitelists callable functions and enforces per-challenge permissions.
 */

import { CodingEngineError, ERROR_CATEGORIES } from './error-handler.js';

export const GAME_FUNCTION_NAMES = Object.freeze([
  'attack',
  'defend',
  'heal',
  'get_enemy_hp',
  'get_player_hp',
  'print',
]);

export const SAFE_BUILTIN_NAMES = Object.freeze([
  'range',
  'len',
  'abs',
  'min',
  'max',
  'sum',
  'int',
  'str',
  'bool',
  'sorted',
]);

export function formatPythonValue(val) {
  if (val === null || val === undefined) return 'None';
  if (typeof val === 'boolean') return val ? 'True' : 'False';
  if (Array.isArray(val)) {
    return `[${val.map((item) => (typeof item === 'string' ? `'${item}'` : formatPythonValue(item))).join(', ')}]`;
  }
  return String(val);
}

/**
 * Builds the sandboxed runtime function table scoped to a specific test execution context
 * and restricted to functions permitted by the challenge definition.
 */
export function createRuntimeFunctions({
  context = {},
  allowedFunctions = null,
  guard,
  outputs,
  actions,
}) {
  const playerHp = Number.isFinite(context.playerHp) ? context.playerHp : 100;
  const enemyHp = Number.isFinite(context.enemyHp) ? context.enemyHp : 50;

  const allowedSet = Array.isArray(allowedFunctions)
    ? new Set([...allowedFunctions, ...SAFE_BUILTIN_NAMES])
    : new Set([...GAME_FUNCTION_NAMES, ...SAFE_BUILTIN_NAMES]);

  const checkAllowed = (name, line) => {
    if (!allowedSet.has(name)) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.INVALID_OPERATION,
        message: `Function "${name}()" is not permitted in this challenge.`,
        line,
        hint: `Only use functions allowed by the challenge instructions.`,
        explanation: `"${name}()" is restricted for this challenge.`,
      });
    }
  };

  const fns = Object.create(null);

  // ---------- APPROVED GAME FUNCTIONS ----------

  fns.attack = (args, line) => {
    checkAllowed('attack', line);
    const power = args.length > 0 ? Number(args[0]) : 1;
    if (!Number.isFinite(power) || power < 0) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: 'attack() power argument must be a non-negative number.',
        line,
      });
    }
    const action = { type: 'attack', power, order: actions.length };
    actions.push(action);
    return action;
  };

  fns.defend = (_args, line) => {
    checkAllowed('defend', line);
    const action = { type: 'defend', order: actions.length };
    actions.push(action);
    return action;
  };

  fns.heal = (args, line) => {
    checkAllowed('heal', line);
    const amount = args.length > 0 ? Number(args[0]) : 15;
    if (!Number.isFinite(amount) || amount < 0) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: 'heal() amount must be a non-negative number.',
        line,
      });
    }
    const action = { type: 'heal', amount, order: actions.length };
    actions.push(action);
    return action;
  };

  fns.get_enemy_hp = (_args, line) => {
    checkAllowed('get_enemy_hp', line);
    return enemyHp;
  };

  fns.get_player_hp = (_args, line) => {
    checkAllowed('get_player_hp', line);
    return playerHp;
  };

  fns.print = (args, line) => {
    checkAllowed('print', line);
    if (outputs.length >= guard.budget.maxOutputLines) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.EXECUTION_LIMIT,
        message: `Output line limit exceeded (max ${guard.budget.maxOutputLines} lines).`,
        line,
        hint: 'Avoid calling print() inside runaway loops.',
      });
    }
    const text = args.map(formatPythonValue).join(' ');
    outputs.push(text);
    return null;
  };

  // ---------- SAFE RESTRICTED BUILT-INS ----------

  fns.range = (args, line) => {
    if (args.length < 1 || args.length > 3) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: 'range() expects 1 to 3 integer arguments.',
        line,
      });
    }
    const nums = args.map((v) => {
      if (typeof v !== 'number' || !Number.isInteger(v)) {
        throw new CodingEngineError({
          category: ERROR_CATEGORIES.TYPE_ERROR,
          message: 'range() arguments must be integers.',
          line,
        });
      }
      return v;
    });

    const start = nums.length === 1 ? 0 : nums[0];
    const stop = nums.length === 1 ? nums[0] : nums[1];
    const step = nums.length === 3 ? nums[2] : 1;

    if (step === 0) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.RUNTIME,
        message: 'range() step argument must not be zero.',
        line,
      });
    }

    const result = [];
    if (step > 0) {
      for (let i = start; i < stop; i += step) {
        guard.checkCollectionSize(result.length + 1, line);
        result.push(i);
      }
    } else {
      for (let i = start; i > stop; i += step) {
        guard.checkCollectionSize(result.length + 1, line);
        result.push(i);
      }
    }
    return result;
  };

  fns.len = (args, line) => {
    if (args.length !== 1) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: 'len() expects exactly 1 argument.',
        line,
      });
    }
    const target = args[0];
    if (typeof target === 'string' || Array.isArray(target)) {
      return target.length;
    }
    throw new CodingEngineError({
      category: ERROR_CATEGORIES.TYPE_ERROR,
      message: 'len() requires a string or list.',
      line,
    });
  };

  fns.abs = (args, line) => {
    if (args.length !== 1 || typeof args[0] !== 'number') {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: 'abs() expects a single number.',
        line,
      });
    }
    return Math.abs(args[0]);
  };

  fns.min = (args, line) => {
    const list = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    if (list.length === 0 || !list.every((v) => typeof v === 'number')) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: 'min() requires one or more numbers (or a non-empty list of numbers).',
        line,
      });
    }
    return Math.min(...list);
  };

  fns.max = (args, line) => {
    const list = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    if (list.length === 0 || !list.every((v) => typeof v === 'number')) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: 'max() requires one or more numbers (or a non-empty list of numbers).',
        line,
      });
    }
    return Math.max(...list);
  };

  fns.sum = (args, line) => {
    if (args.length !== 1 || !Array.isArray(args[0])) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: 'sum() expects a single list of numbers.',
        line,
      });
    }
    let total = 0;
    for (const item of args[0]) {
      if (typeof item !== 'number') {
        throw new CodingEngineError({
          category: ERROR_CATEGORIES.TYPE_ERROR,
          message: 'sum() list elements must all be numbers.',
          line,
        });
      }
      total += item;
    }
    return total;
  };

  fns.int = (args, line) => {
    if (args.length !== 1) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: 'int() expects 1 argument.',
        line,
      });
    }
    const parsed = Number.parseInt(args[0], 10);
    if (Number.isNaN(parsed)) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: `Cannot convert "${args[0]}" to int.`,
        line,
      });
    }
    return parsed;
  };

  fns.str = (args) => (args.length === 0 ? '' : formatPythonValue(args[0]));

  fns.bool = (args) => Boolean(args[0]);

  fns.sorted = (args, line) => {
    if (args.length !== 1 || !Array.isArray(args[0])) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: 'sorted() expects a single list.',
        line,
      });
    }
    const copy = args[0].slice();
    if (copy.every((v) => typeof v === 'number')) {
      return copy.sort((a, b) => a - b);
    }
    if (copy.every((v) => typeof v === 'string')) {
      return copy.sort();
    }
    throw new CodingEngineError({
      category: ERROR_CATEGORIES.TYPE_ERROR,
      message: 'sorted() requires a list of comparable numbers or strings.',
      line,
    });
  };

  return fns;
}
