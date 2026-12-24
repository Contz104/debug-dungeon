/**
 * DEBUG DUNGEON — Visual Block Structure Validator (Phase 12)
 * Validates visual block connections, identifiers, nested constraints, and expressions
 * BEFORE compiling to Shared Program Representation.
 */

import { getBlockTemplate } from './block-definitions.js';

const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED_WORDS = new Set([
  'if', 'elif', 'else', 'for', 'in', 'while', 'def', 'return',
  'and', 'or', 'not', 'True', 'False', 'None', 'break', 'continue', 'pass',
]);

function isValidIdentifier(name) {
  const s = String(name || '').trim();
  return IDENT_RE.test(s) && !RESERVED_WORDS.has(s);
}

/**
 * Validates a tree of UI workspace blocks and returns structured error records
 * with exact blockId pointers so the workspace can highlight offending blocks.
 */
export function validateWorkspaceBlocks(blocks = []) {
  const errors = [];

  if (!Array.isArray(blocks) || blocks.length === 0) {
    return {
      valid: false,
      errors: [
        {
          blockId: null,
          category: 'Invalid Block Structure',
          message: 'Your block workspace is empty.',
          hint: 'Drag or tap blocks from the toolbox to build your solution before running.',
        },
      ],
    };
  }

  let hasExecutableBlock = false;

  function walk(list, { depth = 0, insideFunction = false }) {
    for (const blk of list) {
      if (!blk || typeof blk !== 'object') {
        errors.push({
          blockId: null,
          category: 'Invalid Block Structure',
          message: 'Encountered a malformed block entry.',
          hint: 'Remove invalid blocks or reset the workspace.',
        });
        continue;
      }

      const tpl = getBlockTemplate(blk.type);
      if (!tpl) {
        errors.push({
          blockId: blk.id || null,
          category: 'Invalid Block Structure',
          message: `Unknown block type "${blk.type}".`,
          hint: 'Only use blocks from the DEBUG DUNGEON toolbox.',
        });
        continue;
      }

      if (blk.type !== 'event_start') {
        hasExecutableBlock = true;
      }

      if (blk.type === 'event_start' && depth > 0) {
        errors.push({
          blockId: blk.id,
          category: 'Invalid Block Structure',
          message: 'Event hat block "WHEN TURN STARTS" cannot be placed inside another block.',
          hint: 'Move "WHEN TURN STARTS" to the top of your workspace or remove it.',
        });
      }

      if (blk.type === 'return_val' && !insideFunction) {
        errors.push({
          blockId: blk.id,
          category: 'Invalid Block Structure',
          message: '"RETURN VALUE" can only be placed inside a "DEFINE FUNCTION" block.',
          hint: 'Snap this Return block inside a Define Function body.',
        });
      }

      const p = blk.props || {};

      if (blk.type === 'set_var' || blk.type === 'change_var' || blk.type === 'math_assign' || blk.type === 'compare_assign') {
        if (!isValidIdentifier(p.name)) {
          errors.push({
            blockId: blk.id,
            category: 'Invalid Block Structure',
            message: `Invalid variable name "${p.name || ''}" in ${tpl.label}.`,
            hint: 'Variable names must start with a letter or underscore (e.g. damage, total).',
          });
        }
      }

      if (blk.type === 'set_var' || blk.type === 'change_var') {
        if (!String(p.expr ?? '').trim()) {
          errors.push({
            blockId: blk.id,
            category: 'Invalid Block Structure',
            message: `${tpl.label} requires a value or expression.`,
            hint: 'Enter a number, string, or expression (e.g. 15 or damage + 5).',
          });
        }
      }

      if (blk.type === 'math_assign' || blk.type === 'compare_assign' || blk.type === 'if' || blk.type === 'while') {
        if (!String(p.left ?? '').trim() || !String(p.right ?? '').trim()) {
          errors.push({
            blockId: blk.id,
            category: 'Invalid Block Structure',
            message: `${tpl.label} requires both left and right values.`,
            hint: 'Fill in both comparison/operator inputs.',
          });
        }
      }

      if (blk.type === 'repeat') {
        if (!String(p.times ?? '').trim()) {
          errors.push({
            blockId: blk.id,
            category: 'Invalid Block Structure',
            message: 'REPEAT block requires a count.',
            hint: 'Enter a positive integer or variable (e.g. 3).',
          });
        }
        if (p.iterator && !isValidIdentifier(p.iterator)) {
          errors.push({
            blockId: blk.id,
            category: 'Invalid Block Structure',
            message: `Invalid loop variable "${p.iterator}".`,
            hint: 'Use a valid identifier like i or step.',
          });
        }
        if (!Array.isArray(blk.body) || blk.body.length === 0) {
          errors.push({
            blockId: blk.id,
            category: 'Invalid Block Structure',
            message: 'REPEAT loop body is empty.',
            hint: 'Snap at least one block inside the REPEAT container.',
          });
        }
      }

      if (blk.type === 'while') {
        if (!Array.isArray(blk.body) || blk.body.length === 0) {
          errors.push({
            blockId: blk.id,
            category: 'Invalid Block Structure',
            message: 'WHILE loop body is empty.',
            hint: 'Snap at least one block inside the WHILE loop.',
          });
        }
      }

      if (blk.type === 'if') {
        if (!Array.isArray(blk.thenBody) || blk.thenBody.length === 0) {
          errors.push({
            blockId: blk.id,
            category: 'Invalid Block Structure',
            message: 'IF block THEN branch is empty.',
            hint: 'Snap at least one block inside the THEN branch.',
          });
        }
      }

      if (blk.type === 'func_def') {
        if (!isValidIdentifier(p.name)) {
          errors.push({
            blockId: blk.id,
            category: 'Invalid Block Structure',
            message: `Invalid function name "${p.name || ''}".`,
            hint: 'Function names must start with a letter or underscore (e.g. calc_damage).',
          });
        }
        if (!Array.isArray(blk.body) || blk.body.length === 0) {
          errors.push({
            blockId: blk.id,
            category: 'Invalid Block Structure',
            message: `Function "${p.name || 'unnamed'}" has an empty body.`,
            hint: 'Snap at least one block inside the function body.',
          });
        }
      }

      if (blk.type === 'func_call' && !isValidIdentifier(p.name)) {
        errors.push({
          blockId: blk.id,
          category: 'Invalid Block Structure',
          message: `Invalid function name "${p.name || ''}" in CALL FUNCTION.`,
          hint: 'Enter the exact name of the function you want to call.',
        });
      }

      if ((blk.type === 'query_enemy_hp' || blk.type === 'query_player_hp') && !isValidIdentifier(p.target)) {
        errors.push({
          blockId: blk.id,
          category: 'Invalid Block Structure',
          message: `Invalid variable name "${p.target || ''}" for ${tpl.label}.`,
          hint: 'Provide a variable name like enemy_hp or player_hp.',
        });
      }

      if (blk.type === 'print' && !String(p.expr ?? '').trim()) {
        errors.push({
          blockId: blk.id,
          category: 'Invalid Block Structure',
          message: 'PRINT OUTPUT requires an expression or value.',
          hint: 'Enter a variable name, number, or quoted string.',
        });
      }

      // Recurse nested containers
      if (Array.isArray(blk.body) && blk.body.length > 0) {
        walk(blk.body, { depth: depth + 1, insideFunction: insideFunction || blk.type === 'func_def' });
      }
      if (Array.isArray(blk.thenBody) && blk.thenBody.length > 0) {
        walk(blk.thenBody, { depth: depth + 1, insideFunction });
      }
      if (Array.isArray(blk.elseBody) && blk.elseBody.length > 0) {
        walk(blk.elseBody, { depth: depth + 1, insideFunction });
      }
    }
  }

  walk(blocks, { depth: 0, insideFunction: false });

  if (!hasExecutableBlock && errors.length === 0) {
    errors.push({
      blockId: blocks[0]?.id || null,
      category: 'Invalid Block Structure',
      message: 'Program contains no executable action or logic blocks.',
      hint: 'Snap Variable, Loop, Condition, or Combat Action blocks below WHEN TURN STARTS.',
    });
  }

  return { valid: errors.length === 0, errors };
}
