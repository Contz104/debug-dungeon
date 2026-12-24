/**
 * DEBUG DUNGEON — Monster Combat Model & Phase 05 Test Monsters
 * Original placeholder pixel sprites + basic combat data (full monster DB arrives in Phase 07).
 */

import { renderPixelMatrix } from '../core/pixelRenderer.js';

export const MONSTER_STATUS = Object.freeze({
  ACTIVE: 'active',
  DEFENDING: 'defending',
  DEFEATED: 'defeated',
});

const MONSTER_PALETTES = Object.freeze({
  'syntax-slime': {
    '.': null, K: '#07070b', D: '#1e4d36', E: '#3db87a', B: '#66d99e', W: '#eae6dc', R: '#d94854',
  },
  'logic-goblin': {
    '.': null, K: '#07070b', G: '#4a7a3c', L: '#70ab5b', D: '#294522', P: '#7c4ee3', O: '#c8a45d', R: '#d94854',
  },
  'loop-spider': {
    '.': null, K: '#07070b', S: '#262638', M: '#4c4c6b', P: '#7c4ee3', L: '#a27bf7', R: '#d94854', G: '#c8a45d',
  },
});

const MONSTER_SPRITES = Object.freeze({
  'syntax-slime': [
    '................',
    '................',
    '................',
    '.....KKKKKK.....',
    '...KKBBBBBBKK...',
    '..KBBEEEEEEBBK..',
    '.KBEEEEEEEEEEBK.',
    '.KBEKWWEEWWKEBK.',
    '.KBEKWREEWRKEBK.',
    '.KEEEEEEEEEEEEK.',
    '.KEDDDDDDDDDDEK.',
    '..KDDDDDDDDDDK..',
    '...KKKKKKKKKK...',
    '................',
    '................',
    '................',
  ],
  'logic-goblin': [
    '....KKKKKKKK....',
    '..KKLLLLLLLLKK..',
    '.KLLKGGGGGGKLLK.',
    '..KKGGRGGRGGKK..',
    '...KGGGGGGGGK...',
    '...KGDDDDDDGK...',
    '....KKOOOOOK....',
    '..KKPPPPPPPPKK..',
    '.KPPPOOOOOOPPPK.',
    '.KGPPOOOOOOPPGK.',
    '..KKPPPPPPPPKK..',
    '....KDDKKDDK....',
    '....KDDKKDDK....',
    '...KOOOKKOOOK...',
    '...KKKKKKKKKK...',
    '................',
  ],
  'loop-spider': [
    '................',
    '.KK..........KK.',
    '..KMK..KK..KMK..',
    '...KMKKPPKKMK...',
    '.KKKMSPPLPSMK..K',
    '..KMSSPPPPSSMK..',
    '...KSSRRRRSSK...',
    '..KMSSPPPPSSMK..',
    '.KKKMSGGGGSMKKK.',
    '.K..KSSSSSSK..K.',
    '....KMK..KMK....',
    '...KMK....KMK...',
    '..KK........KK..',
    '................',
    '................',
    '................',
  ],
});

/**
 * Curated test monsters for Phase 05 Combat Foundation verification.
 */
export const TEST_MONSTERS = Object.freeze([
  Object.freeze({
    id: 'syntax-slime',
    name: 'Syntax Slime',
    maxHp: 45,
    attack: 9,
    defense: 2,
    type: 'Syntax',
    aiProfile: 'balanced',
    specialAction: null,
  }),
  Object.freeze({
    id: 'logic-goblin',
    name: 'Logic Goblin',
    maxHp: 60,
    attack: 11,
    defense: 3,
    type: 'Conditions',
    aiProfile: 'tactical',
    specialAction: { name: 'Logic Spike', multiplier: 1.25 },
  }),
  Object.freeze({
    id: 'loop-spider',
    name: 'Loop Spider',
    maxHp: 55,
    attack: 10,
    defense: 3,
    type: 'Loops',
    aiProfile: 'aggressive',
    specialAction: { name: 'Loop Bite', multiplier: 1.3 },
  }),
]);

export function getTestMonsterById(id) {
  return TEST_MONSTERS.find((m) => m.id === id) || TEST_MONSTERS[0];
}

export function createMonsterCombatant(def = TEST_MONSTERS[0]) {
  const source = typeof def === 'string' ? getTestMonsterById(def) : def || TEST_MONSTERS[0];
  const maxHp = Math.max(1, Number(source.maxHp ?? 45));
  const hp = Math.max(0, Math.min(maxHp, Number(source.hp ?? maxHp)));

  return {
    id: String(source.id || 'syntax-slime'),
    name: String(source.name || 'Syntax Slime'),
    hp,
    maxHp,
    attack: Math.max(1, Number(source.attack ?? 9)),
    defense: Math.max(0, Number(source.defense ?? 2)),
    type: String(source.type || 'Normal'),
    aiProfile: String(source.aiProfile || 'balanced'),
    specialAction: source.specialAction ? { ...source.specialAction } : null,
    status: hp <= 0 ? MONSTER_STATUS.DEFEATED : MONSTER_STATUS.ACTIVE,
    defending: false,
    defenseBonus: 0,
    defendedLastTurn: false,
  };
}

export function isMonsterAlive(monster) {
  return Boolean(monster && monster.hp > 0 && monster.status !== MONSTER_STATUS.DEFEATED);
}

export function applyMonsterDamage(monster, amount) {
  const dmg = Math.max(0, Math.floor(Number(amount) || 0));
  const before = monster.hp;
  monster.hp = Math.max(0, monster.hp - dmg);
  if (monster.hp === 0) {
    monster.status = MONSTER_STATUS.DEFEATED;
    monster.defending = false;
    monster.defenseBonus = 0;
  }
  return {
    damageApplied: before - monster.hp,
    remainingHp: monster.hp,
    defeated: monster.hp === 0,
  };
}

export function applyMonsterDefend(monster) {
  if (!isMonsterAlive(monster)) return { applied: false, defenseBonus: 0 };
  const bonus = Math.max(3, Math.ceil(monster.defense * 0.75));
  monster.defending = true;
  monster.defenseBonus = bonus;
  monster.defendedLastTurn = true;
  monster.status = MONSTER_STATUS.DEFENDING;
  return { applied: true, defenseBonus: bonus };
}

export function clearMonsterDefend(monster) {
  if (!monster) return;
  monster.defending = false;
  monster.defenseBonus = 0;
  if (monster.hp > 0) {
    monster.status = MONSTER_STATUS.ACTIVE;
  }
}

export function renderMonsterSprite(canvas, monsterId = 'syntax-slime', scale = 5) {
  const matrix = MONSTER_SPRITES[monsterId] || MONSTER_SPRITES['syntax-slime'];
  const palette = MONSTER_PALETTES[monsterId] || MONSTER_PALETTES['syntax-slime'];
  return renderPixelMatrix(canvas, matrix, palette, scale);
}
