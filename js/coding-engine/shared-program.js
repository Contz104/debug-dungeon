/**
 * DEBUG DUNGEON — Shared Program Representation (AST / IR) (Phase 04)
 * Common internal representation targeted by BOTH:
 *   - Veteran Mode (Restricted Python Parser)
 *   - Apprentice Mode (Visual Block Compiler — Phase 06)
 * Ensures identical execution, security limits, and validation across both coding modes.
 */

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
 * Foundation compiler hook for Apprentice Visual Blocks (Phase 06 will mount the drag-and-drop UI).
 * Converts structured visual block descriptors into the exact same Shared Program Representation.
 */
export function compileBlocksToSharedProgram(blocks = []) {
  if (!Array.isArray(blocks)) {
    throw new TypeError('Visual blocks must be provided as an array.');
  }

  function compileExpr(expr) {
    if (expr === null || typeof expr === 'number' || typeof expr === 'string' || typeof expr === 'boolean') {
      return { type: NODE_TYPES.LITERAL, value: expr, line: 1 };
    }
    if (expr && typeof expr === 'object') {
      if (expr.block === 'get_var') {
        return { type: NODE_TYPES.IDENTIFIER, name: String(expr.name), line: 1 };
      }
      if (expr.block === 'binary') {
        return {
          type: NODE_TYPES.BINARY_OP,
          operator: expr.operator,
          left: compileExpr(expr.left),
          right: compileExpr(expr.right),
          line: 1,
        };
      }
      if (expr.block === 'compare') {
        return {
          type: NODE_TYPES.COMPARE_OP,
          operator: expr.operator,
          left: compileExpr(expr.left),
          right: compileExpr(expr.right),
          line: 1,
        };
      }
      if (expr.block === 'call') {
        return {
          type: NODE_TYPES.CALL,
          callee: String(expr.name),
          args: (expr.args || []).map(compileExpr),
          line: 1,
        };
      }
    }
    return { type: NODE_TYPES.LITERAL, value: null, line: 1 };
  }

  function compileBlock(block, idx) {
    const line = idx + 1;
    switch (block.block) {
      case 'set_var':
        return {
          type: NODE_TYPES.ASSIGN,
          target: String(block.name),
          value: compileExpr(block.value),
          line,
        };
      case 'repeat':
        return {
          type: NODE_TYPES.FOR,
          target: block.iterator || '_i',
          iterable: {
            type: NODE_TYPES.CALL,
            callee: 'range',
            args: [compileExpr(block.times)],
            line,
          },
          body: (block.body || []).map(compileBlock),
          line,
        };
      case 'if':
        return {
          type: NODE_TYPES.IF,
          branches: [
            {
              test: compileExpr(block.condition),
              body: (block.thenBody || []).map(compileBlock),
              line,
            },
          ],
          elseBody: (block.elseBody || []).map(compileBlock),
          line,
        };
      case 'print':
        return {
          type: NODE_TYPES.EXPR_STMT,
          expression: {
            type: NODE_TYPES.CALL,
            callee: 'print',
            args: (block.args || [block.value]).map(compileExpr),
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
            args: (block.args || []).map(compileExpr),
            line,
          },
          line,
        };
      default:
        throw new Error(`Unsupported visual block type: "${block.block}".`);
    }
  }

  return createProgram(blocks.map(compileBlock), 'apprentice');
}
