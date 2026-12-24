/**
 * DEBUG DUNGEON — Apprentice Visual Block Compiler Bridge (Phase 12)
 * Validates workspace block trees -> converts into Phase 04 compiler descriptors ->
 * compiles through the existing Shared Program Representation (zero separate interpreter).
 */

import { compileBlocksToSharedProgram, validateSharedProgram } from '../coding-engine/shared-program.js';
import { validateWorkspaceBlocks } from './block-validator.js';

function splitCsvArgs(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return [];
  const args = [];
  let cur = '';
  let depth = 0;
  let quote = null;

  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (quote) {
      cur += ch;
      if (ch === quote && s[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === '(' || ch === '[') {
      depth += 1;
      cur += ch;
    } else if (ch === ')' || ch === ']') {
      depth = Math.max(0, depth - 1);
      cur += ch;
    } else if (ch === ',' && depth === 0) {
      if (cur.trim()) args.push({ block: 'expr_text', expression: cur.trim() });
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) args.push({ block: 'expr_text', expression: cur.trim() });
  return args;
}

/**
 * Converts UI workspace blocks into Phase 04 compileBlocksToSharedProgram descriptors.
 */
export function workspaceBlocksToCompilerBlocks(blocks = []) {
  const convert = (blk) => {
    const p = blk.props || {};
    switch (blk.type) {
      case 'event_start':
        return { block: 'event_start', body: (blk.body || []).map(convert) };
      case 'set_var':
        return {
          block: 'set_var',
          name: String(p.name || '').trim(),
          value: { block: 'expr_text', expression: String(p.expr ?? '').trim() },
        };
      case 'change_var':
        return {
          block: 'change_var',
          name: String(p.name || '').trim(),
          operator: p.operator || '+',
          value: { block: 'expr_text', expression: String(p.expr ?? '').trim() },
        };
      case 'math_assign':
        return {
          block: 'set_var',
          name: String(p.name || '').trim(),
          value: {
            block: 'binary',
            operator: p.operator || '+',
            left: { block: 'expr_text', expression: String(p.left ?? '').trim() },
            right: { block: 'expr_text', expression: String(p.right ?? '').trim() },
          },
        };
      case 'compare_assign':
        return {
          block: 'set_var',
          name: String(p.name || '').trim(),
          value: {
            block: 'compare',
            operator: p.operator || '==',
            left: { block: 'expr_text', expression: String(p.left ?? '').trim() },
            right: { block: 'expr_text', expression: String(p.right ?? '').trim() },
          },
        };
      case 'if':
        return {
          block: 'if',
          condition: {
            block: 'compare',
            operator: p.operator || '<',
            left: { block: 'expr_text', expression: String(p.left ?? '').trim() },
            right: { block: 'expr_text', expression: String(p.right ?? '').trim() },
          },
          thenBody: (blk.thenBody || []).map(convert),
          elseBody: (blk.elseBody || []).map(convert),
        };
      case 'repeat':
        return {
          block: 'repeat',
          times: { block: 'expr_text', expression: String(p.times ?? '3').trim() },
          iterator: String(p.iterator || '_i').trim() || '_i',
          body: (blk.body || []).map(convert),
        };
      case 'while':
        return {
          block: 'while',
          condition: {
            block: 'compare',
            operator: p.operator || '>',
            left: { block: 'expr_text', expression: String(p.left ?? '').trim() },
            right: { block: 'expr_text', expression: String(p.right ?? '').trim() },
          },
          body: (blk.body || []).map(convert),
        };
      case 'func_def':
        return {
          block: 'func_def',
          name: String(p.name || '').trim(),
          params: String(p.params || ''),
          body: (blk.body || []).map(convert),
        };
      case 'func_call':
        return {
          block: 'func_call',
          name: String(p.name || '').trim(),
          args: splitCsvArgs(p.args),
        };
      case 'return_val':
        return {
          block: 'return_val',
          value: String(p.expr ?? '').trim()
            ? { block: 'expr_text', expression: String(p.expr).trim() }
            : '',
        };
      case 'combat_attack':
        return {
          block: 'action',
          action: 'attack',
          args: String(p.arg ?? '').trim()
            ? [{ block: 'expr_text', expression: String(p.arg).trim() }]
            : [],
        };
      case 'combat_defend':
        return { block: 'action', action: 'defend', args: [] };
      case 'combat_heal':
        return {
          block: 'action',
          action: 'heal',
          args: String(p.arg ?? '').trim()
            ? [{ block: 'expr_text', expression: String(p.arg).trim() }]
            : [],
        };
      case 'query_enemy_hp':
        return {
          block: 'query_store',
          target: String(p.target || 'enemy_hp').trim(),
          query: 'get_enemy_hp',
        };
      case 'query_player_hp':
        return {
          block: 'query_store',
          target: String(p.target || 'player_hp').trim(),
          query: 'get_player_hp',
        };
      case 'print':
        return {
          block: 'print',
          args: splitCsvArgs(p.expr),
        };
      default:
        throw new Error(`Unsupported workspace block "${blk.type}".`);
    }
  };

  return blocks.map(convert);
}

/**
 * Full Apprentice compilation pipeline:
 * Visual Blocks -> Block Structure Validation -> Shared Program Representation -> IR Validation.
 */
export function compileWorkspaceBlocks(workspaceBlocks = []) {
  const structural = validateWorkspaceBlocks(workspaceBlocks);
  if (!structural.valid) {
    return {
      ok: false,
      errors: structural.errors,
      compilerBlocks: null,
      program: null,
    };
  }

  try {
    const compilerBlocks = workspaceBlocksToCompilerBlocks(workspaceBlocks);
    const program = compileBlocksToSharedProgram(compilerBlocks);
    const irCheck = validateSharedProgram(program);
    if (!irCheck.valid) {
      return {
        ok: false,
        errors: irCheck.errors.map((m) => ({
          blockId: null,
          category: 'Invalid Block Structure',
          message: m,
          hint: 'Review your block expressions and try again.',
        })),
        compilerBlocks,
        program: null,
      };
    }

    return { ok: true, errors: [], compilerBlocks, program };
  } catch (err) {
    return {
      ok: false,
      errors: [
        {
          blockId: null,
          category: 'Invalid Block Structure',
          message: err.message || 'Failed to compile visual blocks.',
          hint: 'Check expression fields inside your blocks for syntax mistakes.',
        },
      ],
      compilerBlocks: null,
      program: null,
    };
  }
}
