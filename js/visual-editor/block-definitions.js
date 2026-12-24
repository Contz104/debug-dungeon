/**
 * DEBUG DUNGEON — Apprentice Mode Visual Block Catalog (Phase 12)
 * Original Dark Fantasy Pixel Art visual puzzle blocks across all 8 categories.
 * Written in plain natural language so beginners immediately understand every block.
 */

export const BLOCK_CATEGORIES = Object.freeze([
  { id: 'events', label: 'Events', colorVar: '--dd-ve-events' },
  { id: 'combat', label: 'Combat', colorVar: '--dd-ve-combat' },
  { id: 'conditions', label: 'If / Else', colorVar: '--dd-ve-conditions' },
  { id: 'loops', label: 'Loops', colorVar: '--dd-ve-loops' },
  { id: 'variables', label: 'Variables', colorVar: '--dd-ve-variables' },
  { id: 'operators', label: 'Math & Logic', colorVar: '--dd-ve-operators' },
  { id: 'functions', label: 'Functions', colorVar: '--dd-ve-functions' },
  { id: 'queries', label: 'Print & HP', colorVar: '--dd-ve-queries' },
]);

/**
 * Each block uses natural-language `parts` so it reads like a real sentence
 * (e.g. `set [damage] to [15]`, `if [get_player_hp()] [<] [40] then`),
 * while still exposing `fields` & `defaults` for validation and IR compilation.
 */
export const BLOCK_TEMPLATES = Object.freeze([
  // 1. EVENTS
  {
    type: 'event_start',
    category: 'events',
    label: 'when turn starts',
    previewText: '▶ when turn starts',
    description: 'Starts your combat program when your turn begins.',
    isHat: true,
    hasBody: false,
    parts: [{ text: '▶ when turn starts' }],
    fields: [],
    defaults: {},
  },

  // 2. COMBAT ACTIONS
  {
    type: 'combat_attack',
    category: 'combat',
    label: 'attack monster',
    previewText: '⚔ attack monster ( 15 )',
    description: 'Attack the monster (leave blank for basic attack or enter power).',
    hasBody: false,
    parts: [
      { text: '⚔ attack' },
      { field: 'arg' },
    ],
    fields: [
      { key: 'arg', label: 'power', kind: 'text', placeholder: 'optional', width: '74px' },
    ],
    defaults: { arg: '' },
  },
  {
    type: 'combat_heal',
    category: 'combat',
    label: 'heal self',
    previewText: '✚ heal self ( 25 )',
    description: 'Restore your own HP.',
    hasBody: false,
    parts: [
      { text: '✚ heal' },
      { field: 'arg' },
      { text: 'HP' },
    ],
    fields: [
      { key: 'arg', label: 'amount', kind: 'text', placeholder: '25', width: '60px' },
    ],
    defaults: { arg: '25' },
  },
  {
    type: 'combat_defend',
    category: 'combat',
    label: 'defend stance',
    previewText: '🛡 defend stance',
    description: 'Raise your guard to reduce incoming monster damage.',
    hasBody: false,
    parts: [{ text: '🛡 defend' }],
    fields: [],
    defaults: {},
  },

  // 3. CONDITIONS
  {
    type: 'if',
    category: 'conditions',
    label: 'if / else',
    previewText: 'if [ Player HP ] < [ 40 ] then … else …',
    description: 'Check a condition and run THEN or ELSE blocks.',
    hasThenElse: true,
    parts: [
      { text: 'if' },
      { field: 'left' },
      { field: 'operator' },
      { field: 'right' },
      { text: 'then' },
    ],
    fields: [
      { key: 'left', label: 'left', kind: 'text', placeholder: 'get_player_hp()', width: '132px', suggestExpr: true },
      { key: 'operator', label: 'op', kind: 'select', options: ['<', '<=', '>', '>=', '==', '!='] },
      { key: 'right', label: 'right', kind: 'text', placeholder: '40', width: '58px' },
    ],
    defaults: { left: 'get_player_hp()', operator: '<', right: '40' },
  },

  // 4. LOOPS
  {
    type: 'repeat',
    category: 'loops',
    label: 'repeat times',
    previewText: '↻ repeat [ 3 ] times',
    description: 'Run the blocks inside a fixed number of times.',
    hasBody: true,
    parts: [
      { text: '↻ repeat' },
      { field: 'times' },
      { text: 'times (as' },
      { field: 'iterator' },
      { text: ')' },
    ],
    fields: [
      { key: 'times', label: 'times', kind: 'text', placeholder: '3', width: '52px' },
      { key: 'iterator', label: 'var', kind: 'text', placeholder: 'i', width: '40px' },
    ],
    defaults: { times: '3', iterator: 'i' },
  },
  {
    type: 'while',
    category: 'loops',
    label: 'while loop',
    previewText: '↻ while [ n ] > [ 0 ]',
    description: 'Keep repeating while the condition is true.',
    hasBody: true,
    parts: [
      { text: '↻ while' },
      { field: 'left' },
      { field: 'operator' },
      { field: 'right' },
    ],
    fields: [
      { key: 'left', label: 'left', kind: 'text', placeholder: 'n', width: '90px', suggestExpr: true },
      { key: 'operator', label: 'op', kind: 'select', options: ['>', '>=', '<', '<=', '!=', '=='] },
      { key: 'right', label: 'right', kind: 'text', placeholder: '0', width: '56px' },
    ],
    defaults: { left: 'n', operator: '>', right: '0' },
  },

  // 5. VARIABLES
  {
    type: 'set_var',
    category: 'variables',
    label: 'set variable',
    previewText: 'set [ damage ] to [ 15 ]',
    description: 'Create or update a variable with a number, text, or formula.',
    hasBody: false,
    parts: [
      { text: 'set' },
      { field: 'name' },
      { text: 'to' },
      { field: 'expr' },
    ],
    fields: [
      { key: 'name', label: 'var', kind: 'text', placeholder: 'damage', width: '84px' },
      { key: 'expr', label: 'value', kind: 'text', placeholder: '15', width: '96px', suggestExpr: true },
    ],
    defaults: { name: 'damage', expr: '15' },
  },
  {
    type: 'change_var',
    category: 'variables',
    label: 'change variable',
    previewText: 'change [ total ] + by [ 1 ]',
    description: 'Add, subtract, or multiply an existing variable.',
    hasBody: false,
    parts: [
      { text: 'change' },
      { field: 'name' },
      { field: 'operator' },
      { text: 'by' },
      { field: 'expr' },
    ],
    fields: [
      { key: 'name', label: 'var', kind: 'text', placeholder: 'total', width: '78px' },
      { key: 'operator', label: 'op', kind: 'select', options: ['+', '-', '*'] },
      { key: 'expr', label: 'by', kind: 'text', placeholder: '1', width: '64px' },
    ],
    defaults: { name: 'total', operator: '+', expr: '1' },
  },

  // 6. OPERATORS
  {
    type: 'math_assign',
    category: 'operators',
    label: 'calculate math',
    previewText: 'set [ result ] = [ a ] + [ b ]',
    description: 'Calculate a math operation and save the result.',
    hasBody: false,
    parts: [
      { text: 'set' },
      { field: 'name' },
      { text: '=' },
      { field: 'left' },
      { field: 'operator' },
      { field: 'right' },
    ],
    fields: [
      { key: 'name', label: 'store', kind: 'text', placeholder: 'result', width: '74px' },
      { key: 'left', label: 'left', kind: 'text', placeholder: 'a', width: '60px' },
      { key: 'operator', label: 'op', kind: 'select', options: ['+', '-', '*', '//', '%'] },
      { key: 'right', label: 'right', kind: 'text', placeholder: 'b', width: '60px' },
    ],
    defaults: { name: 'result', left: 'a', operator: '+', right: 'b' },
  },
  {
    type: 'compare_assign',
    category: 'operators',
    label: 'compare values',
    previewText: 'set [ check ] = [ x ] < [ 10 ]',
    description: 'Compare two values and save True or False.',
    hasBody: false,
    parts: [
      { text: 'set' },
      { field: 'name' },
      { text: '=' },
      { field: 'left' },
      { field: 'operator' },
      { field: 'right' },
    ],
    fields: [
      { key: 'name', label: 'store', kind: 'text', placeholder: 'check', width: '70px' },
      { key: 'left', label: 'left', kind: 'text', placeholder: 'x', width: '64px', suggestExpr: true },
      { key: 'operator', label: 'op', kind: 'select', options: ['==', '!=', '<', '<=', '>', '>='] },
      { key: 'right', label: 'right', kind: 'text', placeholder: '10', width: '58px' },
    ],
    defaults: { name: 'check', left: 'x', operator: '<', right: '10' },
  },

  // 7. FUNCTIONS
  {
    type: 'func_def',
    category: 'functions',
    label: 'define function',
    previewText: 'ƒ define [ calc ] ( x )',
    description: 'Create a reusable function block.',
    hasBody: true,
    parts: [
      { text: 'ƒ define' },
      { field: 'name' },
      { text: '(' },
      { field: 'params' },
      { text: ')' },
    ],
    fields: [
      { key: 'name', label: 'name', kind: 'text', placeholder: 'calc_damage', width: '104px' },
      { key: 'params', label: 'params', kind: 'text', placeholder: 'x, y', width: '74px' },
    ],
    defaults: { name: 'calc_damage', params: 'x' },
  },
  {
    type: 'func_call',
    category: 'functions',
    label: 'call function',
    previewText: 'ƒ call [ calc ] ( 10 )',
    description: 'Run a function you defined.',
    hasBody: false,
    parts: [
      { text: 'ƒ call' },
      { field: 'name' },
      { text: '(' },
      { field: 'args' },
      { text: ')' },
    ],
    fields: [
      { key: 'name', label: 'name', kind: 'text', placeholder: 'calc_damage', width: '104px' },
      { key: 'args', label: 'args', kind: 'text', placeholder: '10', width: '74px' },
    ],
    defaults: { name: 'calc_damage', args: '10' },
  },
  {
    type: 'return_val',
    category: 'functions',
    label: 'return value',
    previewText: '↩ return [ x * 2 ]',
    description: 'Send a result back from inside a function.',
    hasBody: false,
    parts: [
      { text: '↩ return' },
      { field: 'expr' },
    ],
    fields: [
      { key: 'expr', label: 'value', kind: 'text', placeholder: 'x * 2', width: '100px' },
    ],
    defaults: { expr: 'x * 2' },
  },

  // 8. INFORMATION & QUERIES
  {
    type: 'print',
    category: 'queries',
    label: 'print output',
    previewText: '💬 print ( damage )',
    description: 'Print a value or text to the output console.',
    hasBody: false,
    parts: [
      { text: '💬 print (' },
      { field: 'expr' },
      { text: ')' },
    ],
    fields: [
      { key: 'expr', label: 'value', kind: 'text', placeholder: 'damage', width: '104px', suggestExpr: true },
    ],
    defaults: { expr: 'damage' },
  },
  {
    type: 'query_player_hp',
    category: 'queries',
    label: 'read player HP',
    previewText: '♥ save Player HP to [ player_hp ]',
    description: 'Store your current HP into a variable.',
    hasBody: false,
    parts: [
      { text: '♥ save Player HP to' },
      { field: 'target' },
    ],
    fields: [
      { key: 'target', label: 'var', kind: 'text', placeholder: 'player_hp', width: '88px' },
    ],
    defaults: { target: 'player_hp' },
  },
  {
    type: 'query_enemy_hp',
    category: 'queries',
    label: 'read enemy HP',
    previewText: '☠ save Enemy HP to [ enemy_hp ]',
    description: 'Store the monster HP into a variable.',
    hasBody: false,
    parts: [
      { text: '☠ save Enemy HP to' },
      { field: 'target' },
    ],
    fields: [
      { key: 'target', label: 'var', kind: 'text', placeholder: 'enemy_hp', width: '88px' },
    ],
    defaults: { target: 'enemy_hp' },
  },
]);

export function getBlockTemplate(type) {
  return BLOCK_TEMPLATES.find((t) => t.type === type) || null;
}

export function getBlocksByCategory(categoryId) {
  return BLOCK_TEMPLATES.filter((t) => t.category === categoryId);
}
