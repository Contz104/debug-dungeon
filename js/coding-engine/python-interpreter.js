/**
 * DEBUG DUNGEON — Safe Restricted Python-Style Interpreter (Phase 04)
 * Executes canonical Shared Program Representation (AST) inside a strict sandbox.
 * Pure AST evaluator with zero dynamic JS execution and zero JS prototype leakage.
 */

import { CodingEngineError, ERROR_CATEGORIES } from './error-handler.js';
import { ExecutionGuard } from './execution-limits.js';
import { createRuntimeFunctions } from './game-functions.js';
import { NODE_TYPES, validateSharedProgram } from './shared-program.js';

const SIGNAL_RETURN = Symbol('RETURN');
const SIGNAL_BREAK = Symbol('BREAK');
const SIGNAL_CONTINUE = Symbol('CONTINUE');

class Environment {
  constructor(parent = null) {
    this.parent = parent;
    this.values = Object.create(null);
  }

  define(name, value) {
    this.values[name] = value;
  }

  has(name) {
    if (Object.prototype.hasOwnProperty.call(this.values, name)) return true;
    return this.parent ? this.parent.has(name) : false;
  }

  get(name, line = null) {
    if (Object.prototype.hasOwnProperty.call(this.values, name)) {
      return this.values[name];
    }
    if (this.parent) return this.parent.get(name, line);
    throw new CodingEngineError({
      category: ERROR_CATEGORIES.UNDEFINED_VARIABLE,
      message: `Variable "${name}" is not defined.`,
      line,
      hint: `Assign a value to "${name}" before using it, or check for typos.`,
      explanation: `Tried to read "${name}", which has not been created yet.`,
    });
  }

  toPlainObject() {
    const out = {};
    for (const key of Object.keys(this.values)) {
      const val = this.values[key];
      if (!val || !val.__isUserFunction) {
        out[key] = val;
      }
    }
    return out;
  }
}

function isTruthy(value) {
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(value);
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  return false;
}

export function executeSharedProgram(
  program,
  {
    inputs = {},
    context = {},
    allowedFunctions = null,
    limits = {},
    invokeFunction = null,
  } = {}
) {
  const irCheck = validateSharedProgram(program);
  if (!irCheck.valid) {
    throw new CodingEngineError({
      category: ERROR_CATEGORIES.SYNTAX,
      message: `Invalid program structure: ${irCheck.errors[0]}`,
    });
  }

  const guard = new ExecutionGuard(limits);
  const outputs = [];
  const actions = [];
  const runtimeFns = createRuntimeFunctions({
    context,
    allowedFunctions,
    guard,
    outputs,
    actions,
  });

  const globalEnv = new Environment(null);
  for (const [k, v] of Object.entries(inputs || {})) {
    globalEnv.define(k, Array.isArray(v) ? v.slice() : v);
  }

  function execBlock(stmts, env) {
    for (const stmt of stmts) {
      const signal = execStmt(stmt, env);
      if (signal) return signal;
    }
    return null;
  }

  function execStmt(stmt, env) {
    guard.step(stmt.line ?? null);

    switch (stmt.type) {
      case NODE_TYPES.PASS:
        return null;

      case NODE_TYPES.BREAK:
        return { kind: SIGNAL_BREAK };

      case NODE_TYPES.CONTINUE:
        return { kind: SIGNAL_CONTINUE };

      case NODE_TYPES.RETURN: {
        const value = stmt.value ? evalExpr(stmt.value, env) : null;
        return { kind: SIGNAL_RETURN, value };
      }

      case NODE_TYPES.ASSIGN: {
        const val = evalExpr(stmt.value, env);
        env.define(stmt.target, val);
        return null;
      }

      case NODE_TYPES.AUG_ASSIGN: {
        const cur = env.get(stmt.target, stmt.line);
        const rhs = evalExpr(stmt.value, env);
        const next = applyBinaryOp(stmt.operator, cur, rhs, stmt.line);
        env.define(stmt.target, next);
        return null;
      }

      case NODE_TYPES.INDEX_ASSIGN: {
        const obj = evalExpr(stmt.object, env);
        const idx = evalExpr(stmt.index, env);
        const val = evalExpr(stmt.value, env);
        if (!Array.isArray(obj)) {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.TYPE_ERROR,
            message: 'Index assignment is only supported on lists.',
            line: stmt.line,
          });
        }
        if (typeof idx !== 'number' || !Number.isInteger(idx)) {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.TYPE_ERROR,
            message: 'List index must be an integer.',
            line: stmt.line,
          });
        }
        const resolved = idx < 0 ? obj.length + idx : idx;
        if (resolved < 0 || resolved >= obj.length) {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.RUNTIME,
            message: `List index ${idx} out of range.`,
            line: stmt.line,
            hint: `Valid indices for this list are 0 to ${obj.length - 1}.`,
          });
        }
        obj[resolved] = val;
        return null;
      }

      case NODE_TYPES.IF: {
        for (const branch of stmt.branches) {
          if (isTruthy(evalExpr(branch.test, env))) {
            return execBlock(branch.body, env);
          }
        }
        if (stmt.elseBody && stmt.elseBody.length > 0) {
          return execBlock(stmt.elseBody, env);
        }
        return null;
      }

      case NODE_TYPES.FOR: {
        const iterable = evalExpr(stmt.iterable, env);
        let items;
        if (Array.isArray(iterable)) {
          items = iterable;
        } else if (typeof iterable === 'string') {
          items = Array.from(iterable);
        } else {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.TYPE_ERROR,
            message: 'for-loop target must be a range, list, or string.',
            line: stmt.line,
            hint: 'Use range(n), a list like [1, 2, 3], or a string.',
          });
        }

        let iterCount = 0;
        for (const item of items) {
          iterCount += 1;
          guard.enterLoopIteration(iterCount, stmt.line);
          env.define(stmt.target, item);
          const signal = execBlock(stmt.body, env);
          if (signal?.kind === SIGNAL_BREAK) break;
          if (signal?.kind === SIGNAL_CONTINUE) continue;
          if (signal?.kind === SIGNAL_RETURN) return signal;
        }
        return null;
      }

      case NODE_TYPES.WHILE: {
        let iterCount = 0;
        while (isTruthy(evalExpr(stmt.test, env))) {
          iterCount += 1;
          guard.enterLoopIteration(iterCount, stmt.line);
          const signal = execBlock(stmt.body, env);
          if (signal?.kind === SIGNAL_BREAK) break;
          if (signal?.kind === SIGNAL_CONTINUE) continue;
          if (signal?.kind === SIGNAL_RETURN) return signal;
        }
        return null;
      }

      case NODE_TYPES.FUNCTION_DEF: {
        env.define(stmt.name, {
          __isUserFunction: true,
          name: stmt.name,
          params: stmt.params,
          body: stmt.body,
          closure: env,
        });
        return null;
      }

      case NODE_TYPES.EXPR_STMT: {
        evalExpr(stmt.expression, env);
        return null;
      }

      default:
        throw new CodingEngineError({
          category: ERROR_CATEGORIES.INVALID_OPERATION,
          message: `Unsupported statement type "${stmt.type}".`,
          line: stmt.line,
        });
    }
  }

  function callUserFunction(fnObj, argVals, line) {
    if (argVals.length !== fnObj.params.length) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: `${fnObj.name}() expects ${fnObj.params.length} argument(s), got ${argVals.length}.`,
        line,
      });
    }
    guard.enterCall(fnObj.name, line);
    const fnEnv = new Environment(fnObj.closure);
    fnObj.params.forEach((p, i) => fnEnv.define(p, argVals[i]));
    try {
      const signal = execBlock(fnObj.body, fnEnv);
      return signal?.kind === SIGNAL_RETURN ? signal.value : null;
    } finally {
      guard.exitCall();
    }
  }

  function evalExpr(expr, env) {
    guard.step(expr.line ?? null);

    switch (expr.type) {
      case NODE_TYPES.LITERAL:
        return expr.value;

      case NODE_TYPES.IDENTIFIER:
        return env.get(expr.name, expr.line);

      case NODE_TYPES.LIST_LITERAL: {
        guard.checkCollectionSize(expr.elements.length, expr.line);
        return expr.elements.map((el) => evalExpr(el, env));
      }

      case NODE_TYPES.UNARY_OP: {
        const v = evalExpr(expr.operand, env);
        if (expr.operator === 'not') return !isTruthy(v);
        if (typeof v !== 'number') {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.TYPE_ERROR,
            message: `Unary "${expr.operator}" requires a number.`,
            line: expr.line,
          });
        }
        return expr.operator === '-' ? -v : +v;
      }

      case NODE_TYPES.LOGICAL_OP: {
        const left = evalExpr(expr.left, env);
        if (expr.operator === 'and') return isTruthy(left) ? evalExpr(expr.right, env) : left;
        return isTruthy(left) ? left : evalExpr(expr.right, env);
      }

      case NODE_TYPES.BINARY_OP: {
        const left = evalExpr(expr.left, env);
        const right = evalExpr(expr.right, env);
        return applyBinaryOp(expr.operator, left, right, expr.line);
      }

      case NODE_TYPES.COMPARE_OP: {
        const left = evalExpr(expr.left, env);
        const right = evalExpr(expr.right, env);
        return applyCompareOp(expr.operator, left, right, expr.line);
      }

      case NODE_TYPES.INDEX_ACCESS: {
        const obj = evalExpr(expr.object, env);
        const idx = evalExpr(expr.index, env);
        if (!Array.isArray(obj) && typeof obj !== 'string') {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.TYPE_ERROR,
            message: 'Indexing is only supported on lists and strings.',
            line: expr.line,
          });
        }
        if (typeof idx !== 'number' || !Number.isInteger(idx)) {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.TYPE_ERROR,
            message: 'Index must be an integer.',
            line: expr.line,
          });
        }
        const resolved = idx < 0 ? obj.length + idx : idx;
        if (resolved < 0 || resolved >= obj.length) {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.RUNTIME,
            message: `Index ${idx} out of range (length ${obj.length}).`,
            line: expr.line,
            hint: `Use an index between 0 and ${Math.max(0, obj.length - 1)}.`,
          });
        }
        return obj[resolved];
      }

      case NODE_TYPES.CALL: {
        const argVals = expr.args.map((a) => evalExpr(a, env));
        if (env.has(expr.callee)) {
          const candidate = env.get(expr.callee, expr.line);
          if (candidate && candidate.__isUserFunction) {
            return callUserFunction(candidate, argVals, expr.line);
          }
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.TYPE_ERROR,
            message: `"${expr.callee}" is not callable.`,
            line: expr.line,
          });
        }
        if (runtimeFns[expr.callee]) {
          return runtimeFns[expr.callee](argVals, expr.line);
        }
        throw new CodingEngineError({
          category: ERROR_CATEGORIES.INVALID_OPERATION,
          message: `Unknown or restricted function "${expr.callee}()".`,
          line: expr.line,
          hint: 'Check spelling or verify that this function is allowed in the challenge.',
        });
      }

      case NODE_TYPES.METHOD_CALL: {
        const obj = evalExpr(expr.object, env);
        const argVals = expr.args.map((a) => evalExpr(a, env));
        return applySafeMethod(obj, expr.method, argVals, expr.line, guard);
      }

      default:
        throw new CodingEngineError({
          category: ERROR_CATEGORIES.INVALID_OPERATION,
          message: `Unsupported expression type "${expr.type}".`,
          line: expr.line,
        });
    }
  }

  execBlock(program.body, globalEnv);

  let invokedReturn = undefined;
  if (invokeFunction && typeof invokeFunction.name === 'string') {
    if (!globalEnv.has(invokeFunction.name)) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.UNDEFINED_VARIABLE,
        message: `Required function "${invokeFunction.name}()" was not defined.`,
        hint: `Define a function named "${invokeFunction.name}" using "def ${invokeFunction.name}(...):".`,
      });
    }
    const fnObj = globalEnv.get(invokeFunction.name);
    if (!fnObj || !fnObj.__isUserFunction) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: `"${invokeFunction.name}" must be a function.`,
      });
    }
    invokedReturn = callUserFunction(fnObj, invokeFunction.args || [], null);
  }

  return {
    outputs,
    actions,
    variables: globalEnv.toPlainObject(),
    returnValue: invokedReturn,
    instructionsUsed: guard.instructions,
  };
}

function applyBinaryOp(op, left, right, line) {
  if (op === '+') {
    if (typeof left === 'number' && typeof right === 'number') return left + right;
    if (typeof left === 'string' && typeof right === 'string') return left + right;
    if (Array.isArray(left) && Array.isArray(right)) return [...left, ...right];
    throw new CodingEngineError({
      category: ERROR_CATEGORIES.TYPE_ERROR,
      message: `Cannot add ${typeof left} and ${typeof right}.`,
      line,
      hint: 'Use str() or int() when combining numbers and strings.',
    });
  }

  if (op === '*') {
    if (typeof left === 'number' && typeof right === 'number') return left * right;
    if (typeof left === 'string' && typeof right === 'number' && Number.isInteger(right) && right >= 0 && right <= 100) {
      return left.repeat(right);
    }
    throw new CodingEngineError({
      category: ERROR_CATEGORIES.TYPE_ERROR,
      message: `Invalid operands for "*": ${typeof left} and ${typeof right}.`,
      line,
    });
  }

  if (typeof left !== 'number' || typeof right !== 'number') {
    throw new CodingEngineError({
      category: ERROR_CATEGORIES.TYPE_ERROR,
      message: `Operator "${op}" requires numeric operands.`,
      line,
    });
  }

  switch (op) {
    case '-':
      return left - right;
    case '/':
      if (right === 0) {
        throw new CodingEngineError({
          category: ERROR_CATEGORIES.RUNTIME,
          message: 'Division by zero.',
          line,
          hint: 'Ensure the divisor is never 0.',
        });
      }
      return left / right;
    case '//':
      if (right === 0) {
        throw new CodingEngineError({
          category: ERROR_CATEGORIES.RUNTIME,
          message: 'Integer division by zero.',
          line,
        });
      }
      return Math.floor(left / right);
    case '%':
      if (right === 0) {
        throw new CodingEngineError({
          category: ERROR_CATEGORIES.RUNTIME,
          message: 'Modulo by zero.',
          line,
        });
      }
      return ((left % right) + right) % right;
    case '**':
      return left ** right;
    default:
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.INVALID_OPERATION,
        message: `Unsupported operator "${op}".`,
        line,
      });
  }
}

function applyCompareOp(op, left, right, line) {
  switch (op) {
    case '==':
      return deepEqual(left, right);
    case '!=':
      return !deepEqual(left, right);
    case '<':
      return left < right;
    case '<=':
      return left <= right;
    case '>':
      return left > right;
    case '>=':
      return left >= right;
    case 'in':
      if (Array.isArray(right)) return right.some((v) => deepEqual(v, left));
      if (typeof right === 'string' && typeof left === 'string') return right.includes(left);
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.TYPE_ERROR,
        message: '"in" operator requires a list or string on the right side.',
        line,
      });
    case 'not in':
      return !applyCompareOp('in', left, right, line);
    default:
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.INVALID_OPERATION,
        message: `Unsupported comparison "${op}".`,
        line,
      });
  }
}

function applySafeMethod(obj, method, args, line, guard) {
  if (Array.isArray(obj)) {
    if (method === 'append') {
      if (args.length !== 1) {
        throw new CodingEngineError({
          category: ERROR_CATEGORIES.TYPE_ERROR,
          message: 'list.append() expects exactly 1 argument.',
          line,
        });
      }
      guard.checkCollectionSize(obj.length + 1, line);
      obj.push(args[0]);
      return null;
    }
  }

  if (typeof obj === 'string') {
    switch (method) {
      case 'lower':
        return obj.toLowerCase();
      case 'upper':
        return obj.toUpperCase();
      case 'strip':
        return obj.trim();
      case 'split': {
        const sep = args.length > 0 ? String(args[0]) : null;
        return sep === null ? obj.trim().split(/\s+/).filter(Boolean) : obj.split(sep);
      }
      case 'join': {
        if (args.length !== 1 || !Array.isArray(args[0])) {
          throw new CodingEngineError({
            category: ERROR_CATEGORIES.TYPE_ERROR,
            message: 'str.join() expects a list of strings.',
            line,
          });
        }
        return args[0].map(String).join(obj);
      }
      default:
        break;
    }
  }

  throw new CodingEngineError({
    category: ERROR_CATEGORIES.INVALID_OPERATION,
    message: `Method ".${method}()" is not supported on this value.`,
    line,
    hint: 'Approved methods are list.append(), and string .lower(), .upper(), .strip(), .split(), .join().',
  });
}
