/**
 * DEBUG DUNGEON — Apprentice Mode Visual Block Catalog (Phase 12)
 * Original Dark Fantasy Pixel Art visual block palette across all 8 required categories.
 * Every block maps cleanly to the Phase 04 Shared Program Representation.
 */

export const BLOCK_CATEGORIES = Object.freeze([
  { id: 'events', label: 'Events', colorVar: '--dd-gold-500' },
  { id: 'variables', label: 'Variables', colorVar: '--dd-block-variables' },
  { id: 'operators', label: 'Operators', colorVar: '--dd-block-operators' },
  { id: 'conditions', label: 'Conditions', colorVar: '--dd-block-conditions' },
  { id: 'loops', label: 'Loops', colorVar: '--dd-block-loops' },
  { id: 'functions', label: 'Functions', colorVar: '--dd-block-functions' },
  { id: 'combat', label: 'Combat Actions', colorVar: '--dd-block-combat' },
  { id: 'queries', label: 'Queries & Output', colorVar: '--dd-block-output' },
]);

export const BLOCK_TEMPLATES = Object.freeze([
  // 1. EVENTS
  {
    type: 'event_start',
    category: 'events',
    label: 'WHEN TURN STARTS',
    description: 'Marks the start of your combat program sequence.',
    isHat: true,
    hasBody: false,
    fields: [],
    defaults: {},
  },

  // 2. VARIABLES
  {
    type: 'set_var',
    category: 'variables',
    label: 'SET VARIABLE',
    description: 'Assign a value or expression to a variable.',
    hasBody: false,
    fields: [
      { key: 'name', label: 'Var', kind: 'text', placeholder: 'damage' },
      { key: 'expr', label: '=', kind: 'text', placeholder: '15' },
    ],
    defaults: { name: 'damage', expr: '15' },
  },
  {
    type: 'change_var',
    category: 'variables',
    label: 'CHANGE VARIABLE',
    description: 'Update an existing variable (+=, -=, *=).',
    hasBody: false,
    fields: [
      { key: 'name', label: 'Var', kind: 'text', placeholder: 'total' },
      { key: 'operator', label: 'Op', kind: 'select', options: ['+', '-', '*'] },
      { key: 'expr', label: 'By', kind: 'text', placeholder: '1' },
    ],
    defaults: { name: 'total', operator: '+', expr: '1' },
  },

  // 3. OPERATORS
  {
    type: 'math_assign',
    category: 'operators',
    label: 'MATH OPERATION',
    description: 'Compute Left OP Right and store in a variable.',
    hasBody: false,
    fields: [
      { key: 'name', label: 'Store in', kind: 'text', placeholder: 'result' },
      { key: 'left', label: 'Left', kind: 'text', placeholder: 'a' },
      { key: 'operator', label: 'Op', kind: 'select', options: ['+', '-', '*', '//', '%'] },
      { key: 'right', label: 'Right', kind: 'text', placeholder: 'b' },
    ],
    defaults: { name: 'result', left: 'a', operator: '+', right: 'b' },
  },
  {
    type: 'compare_assign',
    category: 'operators',
    label: 'COMPARE VALUES',
    description: 'Compare two values (==, !=, <, <=, >, >=) and store True/False.',
    hasBody: false,
    fields: [
      { key: 'name', label: 'Store in', kind: 'text', placeholder: 'check' },
      { key: 'left', label: 'Left', kind: 'text', placeholder: 'x' },
      { key: 'operator', label: 'Op', kind: 'select', options: ['==', '!=', '<', '<=', '>', '>='] },
      { key: 'right', label: 'Right', kind: 'text', placeholder: '10' },
    ],
    defaults: { name: 'check', left: 'x', operator: '<', right: '10' },
  },

  // 4. CONDITIONS
  {
    type: 'if',
    category: 'conditions',
    label: 'IF / ELSE',
    description: 'Run THEN blocks if condition is true, otherwise run ELSE blocks.',
    hasThenElse: true,
    fields: [
      { key: 'left', label: 'If', kind: 'text', placeholder: 'get_player_hp()' },
      { key: 'operator', label: 'Op', kind: 'select', options: ['<', '<=', '>', '>=', '==', '!='] },
      { key: 'right', label: 'Val', kind: 'text', placeholder: '40' },
    ],
    defaults: { left: 'get_player_hp()', operator: '<', right: '40' },
  },

  // 5. LOOPS
  {
    type: 'repeat',
    category: 'loops',
    label: 'REPEAT N TIMES',
    description: 'Execute nested blocks a fixed number of times.',
    hasBody: true,
    fields: [
      { key: 'times', label: 'Times', kind: 'text', placeholder: '3' },
      { key: 'iterator', label: 'Var', kind: 'text', placeholder: 'i' },
    ],
    defaults: { times: '3', iterator: 'i' },
  },
  {
    type: 'while',
    category: 'loops',
    label: 'WHILE LOOP',
    description: 'Repeat nested blocks while a condition holds true (safe loop cap enforced).',
    hasBody: true,
    fields: [
      { key: 'left', label: 'While', kind: 'text', placeholder: 'n' },
      { key: 'operator', label: 'Op', kind: 'select', options: ['>', '>=', '<', '<=', '!=', '=='] },
      { key: 'right', label: 'Val', kind: 'text', placeholder: '0' },
    ],
    defaults: { left: 'n', operator: '>', right: '0' },
  },

  // 6. FUNCTIONS
  {
    type: 'func_def',
    category: 'functions',
    label: 'DEFINE FUNCTION',
    description: 'Create a reusable function with parameters and nested body.',
    hasBody: true,
    fields: [
      { key: 'name', label: 'Def', kind: 'text', placeholder: 'calc_damage' },
      { key: 'params', label: 'Params', kind: 'text', placeholder: 'x, y' },
    ],
    defaults: { name: 'calc_damage', params: 'x' },
  },
  {
    type: 'func_call',
    category: 'functions',
    label: 'CALL FUNCTION',
    description: 'Invoke a defined function with comma-separated arguments.',
    hasBody: false,
    fields: [
      { key: 'name', label: 'Call', kind: 'text', placeholder: 'calc_damage' },
      { key: 'args', label: 'Args', kind: 'text', placeholder: '10' },
    ],
    defaults: { name: 'calc_damage', args: '10' },
  },
  {
    type: 'return_val',
    category: 'functions',
    label: 'RETURN VALUE',
    description: 'Return a value from inside a Define Function block.',
    hasBody: false,
    fields: [
      { key: 'expr', label: 'Return', kind: 'text', placeholder: 'x * 2' },
    ],
    defaults: { expr: 'x * 2' },
  },

  // 7. COMBAT ACTIONS
  {
    type: 'combat_attack',
    category: 'combat',
    label: 'ATTACK MONSTER',
    description: 'Call attack() with an optional power argument.',
    hasBody: false,
    fields: [
      { key: 'arg', label: 'Power (opt)', kind: 'text', placeholder: '' },
    ],
    defaults: { arg: '' },
  },
  {
    type: 'combat_defend',
    category: 'combat',
    label: 'DEFEND STANCE',
    description: 'Call defend() to mitigate incoming monster damage.',
    hasBody: false,
    fields: [],
    defaults: {},
  },
  {
    type: 'combat_heal',
    category: 'combat',
    label: 'HEAL SELF',
    description: 'Call heal() with an optional HP amount.',
    hasBody: false,
    fields: [
      { key: 'arg', label: 'Amount (opt)', kind: 'text', placeholder: '25' },
    ],
    defaults: { arg: '25' },
  },

  // 8. INFORMATION & QUERIES
  {
    type: 'query_enemy_hp',
    category: 'queries',
    label: 'READ ENEMY HP',
    description: 'Read get_enemy_hp() and save it into a variable.',
    hasBody: false,
    fields: [
      { key: 'target', label: 'Save to', kind: 'text', placeholder: 'enemy_hp' },
    ],
    defaults: { target: 'enemy_hp' },
  },
  {
    type: 'query_player_hp',
    category: 'queries',
    label: 'READ PLAYER HP',
    description: 'Read get_player_hp() and save it into a variable.',
    hasBody: false,
    fields: [
      { key: 'target', label: 'Save to', kind: 'text', placeholder: 'player_hp' },
    ],
    defaults: { target: 'player_hp' },
  },
  {
    type: 'print',
    category: 'queries',
    label: 'PRINT OUTPUT',
    description: 'Print a variable, number, or text string to the output console.',
    hasBody: false,
    fields: [
      { key: 'expr', label: 'Print', kind: 'text', placeholder: 'result' },
    ],
    defaults: { expr: 'result' },
  },
]);

export function getBlockTemplate(type) {
  return BLOCK_TEMPLATES.find((t) => t.type === type) || null;
}

export function getBlocksByCategory(categoryId) {
  return BLOCK_TEMPLATES.filter((t) => t.category === categoryId);
}
