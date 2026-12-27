/**
 * DEBUG DUNGEON — Core Configuration & Domain Constants
 * Developer: CONTZ104 | Studio: Starless Studio
 */

export const APP_META = Object.freeze({
  title: 'DEBUG DUNGEON',
  studio: 'Starless Studio',
  developer: 'CONTZ104',
  tagline: 'Every Error Has a Source. Every Source Has a Solution.',
  version: '0.15.0',
  phase: 'PHASE 15 — AUDIO, VISUAL POLISH & MOBILE OPTIMISATION',
  saveSchemaVersion: 2,
});

export const DESIGN_TOKENS = Object.freeze({
  palette: Object.freeze([
    { name: 'Obsidian 950', token: '--dd-obsidian-950', hex: '#07070b', role: 'Deep Void Background' },
    { name: 'Obsidian 800', token: '--dd-obsidian-800', hex: '#14141f', role: 'Primary Panel Surface' },
    { name: 'Muted Gold 500', token: '--dd-gold-500', hex: '#c8a45d', role: 'Primary Brand Accent' },
    { name: 'Muted Gold 300', token: '--dd-gold-300', hex: '#f2dda4', role: 'Title Highlight' },
    { name: 'Mystic Purple 500', token: '--dd-purple-500', hex: '#7c4ee3', role: 'Supporting Arcane Accent' },
    { name: 'Dark Grey 600', token: '--dd-grey-600', hex: '#3e3e54', role: 'Pixel Frame Border' },
    { name: 'Crimson 500', token: '--dd-crimson-500', hex: '#d94854', role: 'HP / Damage / Error' },
    { name: 'Emerald 500', token: '--dd-emerald-500', hex: '#3db87a', role: 'Heal / Pass / Uncommon' },
    { name: 'Cyan 500', token: '--dd-cyan-500', hex: '#4aa8d8', role: 'Info / Rare Accent' },
  ]),
  rarities: Object.freeze([
    { id: 'common', label: 'Common', colorVar: '--dd-rarity-common' },
    { id: 'uncommon', label: 'Uncommon', colorVar: '--dd-rarity-uncommon' },
    { id: 'rare', label: 'Rare', colorVar: '--dd-rarity-rare' },
    { id: 'epic', label: 'Epic', colorVar: '--dd-rarity-epic' },
    { id: 'legendary', label: 'Legendary', colorVar: '--dd-rarity-legendary' },
  ]),
});

export const CODING_MODES = Object.freeze({
  APPRENTICE: 'apprentice',
  VETERAN: 'veteran',
});

export const BASE_CHARACTER_STATS = Object.freeze({
  maxHp: 100,
  hp: 100,
  attack: 10,
  defense: 5,
  critChance: 0.05,
  startingWeapon: 'Basic Weapon',
  startingSkill: 'Basic Attack',
});

export const EXECUTION_LIMITS = Object.freeze({
  maxInstructions: 2000,
  maxLoopIterations: 500,
  maxCallDepth: 32,
  timeoutMs: 1000,
});

export const BREAKPOINTS = Object.freeze([
  { id: 'mobile', label: 'Mobile', minWidth: 0 },
  { id: 'tablet', label: 'Tablet', minWidth: 640 },
  { id: 'laptop', label: 'Laptop', minWidth: 1024 },
  { id: 'desktop', label: 'Desktop', minWidth: 1280 },
]);

export const ROADMAP_PHASES = Object.freeze([
  { id: '01', name: 'Project Foundation', status: 'done', summary: 'Website shell, modular architecture, Dark Fantasy Pixel design system, responsive foundation & docs.' },
  { id: '02', name: 'Starless Sprite Forge Foundation', status: 'done', summary: 'Original pixel-art import, metadata format, animation preview, sprite-sheet assembly & export.' },
  { id: '03', name: 'Main Game Foundation & Navigation', status: 'done', summary: 'Main menu, 12-screen router, GameState, coding mode selection, player profile & persistent settings.' },
  { id: '04', name: 'Coding Challenge Engine Foundation', status: 'done', summary: '24 JSON challenges, Shared Program IR, restricted Python parser/interpreter, validator & dev tester.' },
  { id: '05', name: 'Turn-Based Combat System Foundation', status: 'done', summary: 'Player/monster combat stats, damage/crit/defend/heal engine, basic AI, CombatManager, UI & bounded log.' },
  { id: '06', name: 'Loot, Relics & Reward System', status: 'done', summary: '6 rarity tiers (incl. Mythic), 19 relics, items, gold/resources, configurable tables & Victory Reward UI.' },
  { id: '07', name: 'Elite Enemies & Boss Battle System', status: 'done', summary: '5 Elites, 3 Mini Bosses, 3 multi-phase Bosses, 6-category ability framework, Boss Intro & Boss Relics.' },
  { id: '08', name: 'Endless Dungeon Generation & Progression', status: 'done', summary: 'Unlimited floors, seeded PRNG, 6 environments, Boss scheduling, smooth scaling, special encounters & RunState.' },
  { id: '09', name: 'Permanent Progression & Player Profile', status: 'done', summary: 'Player Profile v2, unlimited XP/levels, Codex Shards, milestones, unlocks, titles & visual cosmetics.' },
  { id: '10', name: 'Inventory, Equipment & Item Management', status: 'done', summary: '7 equipment slots, 12 weapons, 12 armour, 8 accessories, consumables, centralized stat calculator & UI.' },
  { id: '11', name: 'Skills, Abilities & Build System', status: 'done', summary: '12 active, 12 passive & 4 utility skills, 4x4 skill trees, Energy/cooldowns, synergies & build presets.' },
]);

export function resolveViewportCategory(width) {
  let matched = BREAKPOINTS[0];
  for (const bp of BREAKPOINTS) {
    if (width >= bp.minWidth) {
      matched = bp;
    }
  }
  return matched;
}
