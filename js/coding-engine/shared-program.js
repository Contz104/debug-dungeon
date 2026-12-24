/**
 * DEBUG DUNGEON — Shared Program Representation (AST / IR) (Phase 04)
 * Common internal representation targeted by BOTH:
 *   - Veteran Mode (Restricted Python Parser)
 *   - Apprentice Mode (Visual Block Compiler — Phase 06)
 * Ensures identical execution, security limits, and validation across both coding modes.
 */

import { parsePythonToSharedProgram } from './python-parser.js';

export const IR_VERSION = 1;

export const NODE_TYPES = Object.freeze({
  PROGRAM: 'Program',
  ASSIGN: 'Assign',
  AUG_ASSIGN: 'AugAssign',
  INDEX_ASSIGN: 'IndexAssign',
  IF: 'If',
  FOR: 'For',
  WHILE: 'While',
  FUNCTION_DEF: 'FunctionDef',
  RETURN: 'Return',
  BREAK: 'Break',
  CONTINUE: 'Continue',
  PASS: 'Pass',
  EXPR_STMT: 'ExprStmt',
  BINARY_OP: 'BinaryOp',
  UNARY_OP: 'UnaryOp',
  LOGICAL_OP: 'LogicalOp',
  COMPARE_OP: 'CompareOp',
  CALL: 'Call',
  METHOD_CALL: 'MethodCall',
  IDENTIFIER: 'Identifier',
  LITERAL: 'Literal',
  LIST_LITERAL: 'ListLiteral',
  INDEX_ACCESS: 'IndexAccess',
});

const VALID_NODE_TYPE_SET = new Set(Object.values(NODE_TYPES));

export function createProgram(body = [], sourceMode = 'veteran') {
  return {
    type: NODE_TYPES.PROGRAM,
    irVersion: IR_VERSION,
    sourceMode,
    body,
  };
}

export function validateSharedProgram(program) {
  const errors = [];
  if (!program || typeof program !== 'object') {
    return { valid: false, errors: ['Shared program must be an object.'] };
  }
  if (program.type !== NODE_TYPES.PROGRAM || !Array.isArray(program.body)) {
    return { valid: false, errors: ['Root node must be a Program with a body array.'] };
  }

  function walk(node, path) {
    if (!node || typeof node !== 'object') return;
    if (!VALID_NODE_TYPE_SET.has(node.type)) {
      errors.push(`Unsupported IR node type "${node.type}" at ${path}.`);
      return;
    }
    for (const [key, val] of Object.entries(node)) {
      if (Array.isArray(val)) {
        val.forEach((child, idx) => {
          if (child && typeof child === 'object' && 'type' in child) {
            walk(child, `${path}.${key}[${idx}]`);
          }
        });
      } else if (val && typeof val === 'object' && 'type' in val) {
        walk(val, `${path}.${key}`);
      }
    }
  }

  walk(program, 'Program');
  return { valid: errors.length === 0, errors };
}

/**
 * Shared Visual Block -> Shared Program IR compiler (Phase 04 + Phase 12).
 * Converts Apprentice visual blocks (Events, Variables, Operators, Conditions, Loops,
 * Functions, Combat Actions, Information & Queries) into the exact same Shared Program IR
 * executed by the Phase 04 restricted interpreter.
 */
export function compileBlocksToSharedProgram(blocks = []) {
  if (!Array.isArray(blocks)) {
    throw new TypeError('Visual blocks must be provided as an array.');
  }

  function parseInlineExpression(exprText, line = 1) {
    const trimmed = String(exprText ?? '').trim();
    if (!trimmed) return { type: NODE_TYPES.LITERAL, value: null, line };
    const parsed = parsePythonToSharedProgram(trimmed);
    if (!parsed.body || parsed.body.length !== 1 || parsed.body[0].type !== NODE_TYPES.EXPR_STMT) {
      throw new Error(`Invalid block expression "${trimmed}" on block ${line}.`);
    }
    return parsed.body[0].expression;
  }

  function compileExpr(expr, line = 1) {
    if (expr === null || typeof expr === 'number' || typeof expr === 'string' || typeof expr === 'boolean') {
      return { type: NODE_TYPES.LITERAL, value: expr, line };
    }
    if (expr && typeof expr === 'object') {
      if (expr.block === 'expr_text') {
        return parseInlineExpression(expr.expression, line);
      }
      if (expr.block === 'get_var') {
        return { type: NODE_TYPES.IDENTIFIER, name: String(expr.name), line };
      }
      if (expr.block === 'query') {
        return {
          type: NODE_TYPES.CALL,
          callee: String(expr.name),
          args: [],
          line,
        };
      }
      if (expr.block === 'binary') {
        return {
          type: NODE_TYPES.BINARY_OP,
          operator: expr.operator,
          left: compileExpr(expr.left, line),
          right: compileExpr(expr.right, line),
          line,
        };
      }
      if (expr.block === 'compare') {
        return {
          type: NODE_TYPES.COMPARE_OP,
          operator: expr.operator,
          left: compileExpr(expr.left, line),
          right: compileExpr(expr.right, line),
          line,
        };
      }
      if (expr.block === 'logic') {
        if (expr.operator === 'not') {
          return {
            type: NODE_TYPES.UNARY_OP,
            operator: 'not',
            operand: compileExpr(expr.left ?? expr.operand, line),
            line,
          };
        }
        return {
          type: NODE_TYPES.LOGICAL_OP,
          operator: expr.operator,
          left: compileExpr(expr.left, line),
          right: compileExpr(expr.right, line),
          line,
        };
      }
      if (expr.block === 'call') {
        return {
          type: NODE_TYPES.CALL,
          callee: String(expr.name),
          args: (expr.args || []).map((a) => compileExpr(a, line)),
          line,
        };
      }
    }
    return { type: NODE_TYPES.LITERAL, value: null, line };
  }

  function compileBlockList(list = []) {
    const out = [];
    list.forEach((blk, idx) => {
      const compiled = compileBlock(blk, idx);
      if (Array.isArray(compiled)) {
        out.push(...compiled);
      } else if (compiled) {
        out.push(compiled);
      }
    });
    return out;
  }

  function compileBlock(block, idx) {
    const line = idx + 1;
    if (!block || typeof block !== 'object') {
      throw new Error(`Invalid block entry at position ${line}.`);
    }

    switch (block.block) {
      case 'event_start':
        // Hat block: compiles any nested body statements (or acts as visual start marker)
        return compileBlockList(block.body || []);

      case 'set_var':
        return {
          type: NODE_TYPES.ASSIGN,
          target: String(block.name),
          value: compileExpr(block.value, line),
          line,
        };

      case 'change_var': {
        const opMap = { '+': '+=', '-': '-=', '*': '*=', '+=': '+=', '-=': '-=', '*=': '*=' };
        const operator = opMap[block.operator] || '+=';
        return {
          type: NODE_TYPES.AUG_ASSIGN,
          target: String(block.name),
          operator,
          value: compileExpr(block.value, line),
          line,
        };
      }

      case 'repeat':
        return {
          type: NODE_TYPES.FOR,
          target: block.iterator || '_i',
          iterable: {
            type: NODE_TYPES.CALL,
            callee: 'range',
            args: [compileExpr(block.times, line)],
            line,
          },
          body: compileBlockList(block.body || []),
          line,
        };

      case 'for_range':
        return {
          type: NODE_TYPES.FOR,
          target: String(block.iterator || 'i'),
          iterable: {
            type: NODE_TYPES.CALL,
            callee: 'range',
            args:
              block.start !== undefined && block.start !== ''
                ? [compileExpr(block.start, line), compileExpr(block.end, line)]
                : [compileExpr(block.end, line)],
            line,
          },
          body: compileBlockList(block.body || []),
          line,
        };

      case 'while':
        return {
          type: NODE_TYPES.WHILE,
          test: compileExpr(block.condition, line),
          body: compileBlockList(block.body || []),
          line,
        };

      case 'if':
        return {
          type: NODE_TYPES.IF,
          branches: [
            {
              test: compileExpr(block.condition, line),
              body: compileBlockList(block.thenBody || []),
              line,
            },
          ],
          elseBody: compileBlockList(block.elseBody || []),
          line,
        };

      case 'func_def': {
        const params = Array.isArray(block.params)
          ? block.params.map((p) => String(p).trim()).filter(Boolean)
          : String(block.params || '')
              .split(',')
              .map((p) => p.trim())
              .filter(Boolean);
        return {
          type: NODE_TYPES.FUNCTION_DEF,
          name: String(block.name),
          params,
          body: compileBlockList(block.body || []),
          line,
        };
      }

      case 'func_call':
        return {
          type: NODE_TYPES.EXPR_STMT,
          expression: {
            type: NODE_TYPES.CALL,
            callee: String(block.name),
            args: (block.args || []).map((a) => compileExpr(a, line)),
            line,
          },
          line,
        };

      case 'return_val':
        return {
          type: NODE_TYPES.RETURN,
          value: block.value !== undefined && block.value !== '' ? compileExpr(block.value, line) : null,
          line,
        };

      case 'print':
        return {
          type: NODE_TYPES.EXPR_STMT,
          expression: {
            type: NODE_TYPES.CALL,
            callee: 'print',
            args: (block.args || [block.value]).map((a) => compileExpr(a, line)),
            line,
          },
          line,
        };

      case 'action':
        return {
          type: NODE_TYPES.EXPR_STMT,
          expression: {
            type: NODE_TYPES.CALL,
            callee: String(block.action),
            args: (block.args || []).map((a) => compileExpr(a, line)),
            line,
          },
          line,
        };

      case 'query_store':
        return {
          type: NODE_TYPES.ASSIGN,
          target: String(block.target || 'hp'),
          value: {
            type: NODE_TYPES.CALL,
            callee: String(block.query || 'get_player_hp'),
            args: [],
            line,
          },
          line,
        };

      default:
        throw new Error(`Unsupported visual block type: "${block.block}".`);
    }
  }

  return createProgram(compileBlockList(blocks), 'apprentice');
}
