/**
 * DEBUG DUNGEON — Original Pixel-Art Sprites for Elites, Mini Bosses & Bosses (Phase 07)
 * Nearest-neighbor 16x16 matrices rendered via core pixelRenderer.
 */

import { renderPixelMatrix } from '../core/pixelRenderer.js';

const SHARED_PALETTES = Object.freeze({
  elite: {
    '.': null, K: '#07070b', D: '#1b1429', P: '#7c4ee3', L: '#a27bf7', G: '#c8a45d', H: '#f2dda4', R: '#d94854', E: '#3db87a',
  },
  miniboss: {
    '.': null, K: '#07070b', D: '#1a1a26', S: '#44445e', G: '#c8a45d', H: '#f2dda4', P: '#7c4ee3', L: '#a27bf7', R: '#f0568a', C: '#4aa8d8',
  },
  overlord: {
    '.': null, K: '#07070b', D: '#14141f', S: '#35354a', G: '#c8a45d', H: '#f2dda4', P: '#7c4ee3', L: '#a27bf7', R: '#d94854',
  },
  devourer: {
    '.': null, K: '#07070b', D: '#12241d', E: '#248052', B: '#66d99e', P: '#7c4ee3', L: '#a27bf7', G: '#dfc07b', R: '#f0568a',
  },
  king: {
    '.': null, K: '#07070b', D: '#120e1c', G: '#c8a45d', H: '#f2dda4', P: '#7c4ee3', L: '#a27bf7', M: '#f0568a', C: '#4aa8d8',
  },
});

const ELITE_MATRIX = [
  '....KK....KK....',
  '...KGGKKKKGGK...',
  '..KPPGGGGGGPPK..',
  '.KPPDDDDDDDDPPK.',
  '.KPDDLRKKRLDDPK.',
  '.KPDDDRKKRDDDPK.',
  '..KPPDDDDDDPPK..',
  '...KKGGGGGGKK...',
  '..KPPDGGGGDPPK..',
  '.KPPPDDHHDDPPPK.',
  '.KPPDDDDDDDDPPK.',
  '..KKPPDDDDPPKK..',
  '....KDDKKDDK....',
  '...KGGK..KGGK...',
  '...KKKK..KKKK...',
  '................',
];

const MINIBOSS_MATRIX = [
  '...KK.KKKK.KK...',
  '..KGGKGGGGKGGK..',
  '..KSSGGGGGGSSK..',
  '.KSSDDDDDDDDSSK.',
  '.KSDDRRKKRRDDSK.',
  '.KSDDCCCCCCDDKK.',
  '..KSSDDDDDDSSK..',
  '.KKSSGHHHHGSSKK.',
  'KPPPSSGGGGSSPPPK',
  'KPPSSDDDDDDSSPPK',
  '.KKSSDDDDDDSSKK.',
  '...KSSKKKKSSK...',
  '..KGGK....KGGK..',
  '..KGGK....KGGK..',
  '..KKKK....KKKK..',
  '................',
];

const BOSS_OVERLORD_MATRIX = [
  '..K..KK..KK..K..',
  '..KGKGHKKHGKGK..',
  '..KGGGGHHGGGGK..',
  '...KSSSSSSSSK...',
  '..KSDDDDDDDDSK..',
  '..KSDRRKKRRDSK..',
  '..KSDPPKKPPDSK..',
  '...KSGGGGGGSK...',
  '.KKPPGGHHGGPPKK.',
  'KPPPPGGGGGGPPPPK',
  'KPPSSDDDDDDSSPPK',
  'KGGSSDDLLDDSSGGK',
  '.KKSSDDDDDDSSKK.',
  '...KSSK..KSSK...',
  '..KGGGK..KGGGK..',
  '..KKKKK..KKKKK..',
];

const BOSS_DEVOURER_MATRIX = [
  '.....KKKKKK.....',
  '...KKBBBBBBKK...',
  '..KBEEEEEEEEBK..',
  '.KBEKRRKKRRKEBK.',
  '.KBEEPPPPPPBEBK.',
  '..KBEEEEEEEEBK..',
  '.KKBGGGGGGGGBKK.',
  'KBBEELLLLLLEEBBK',
  'KBEEDDDDDDDDEEBK',
  'KBEEEPPPPPPEEEBK',
  '.KBBEEEEEEEEBBK.',
  '..KKBDDDDDDBKK..',
  '...KBBGGGGGBK...',
  '..KBBEE..EEBBK..',
  '..KKKK....KKKK..',
  '................',
];

const BOSS_KING_MATRIX = [
  '.K..K..KK..K..K.',
  '.KGKGKGGGGKGKGK.',
  '.KGGGHHHHHHGGGK.',
  '..KGGGGGGGGGGK..',
  '..KDDDDDDDDDDK..',
  '..KDDMMKKMMDDK..',
  '..KDDCCKKCCDDK..',
  '...KDDGGGGDDK...',
  '.KKPPGGGGGGPPKK.',
  'KPPPPGGHHGGPPPPK',
  'KPPDDGMMMMGDDPPK',
  'KGGDDGLLLLGDDGGK',
  '.KKPPDDDDDDPPKK.',
  '..KPPKGGGGKPPK..',
  '..KGGK....KGGK..',
  '..KKKK....KKKK..',
];

export function renderAdvancedEnemySprite(canvas, enemyId, tier = 'elite', scale = 5) {
  if (enemyId === 'boss-syntax-overlord') {
    return renderPixelMatrix(canvas, BOSS_OVERLORD_MATRIX, SHARED_PALETTES.overlord, scale);
  }
  if (enemyId === 'boss-loop-devourer') {
    return renderPixelMatrix(canvas, BOSS_DEVOURER_MATRIX, SHARED_PALETTES.devourer, scale);
  }
  if (enemyId === 'boss-algorithm-king') {
    return renderPixelMatrix(canvas, BOSS_KING_MATRIX, SHARED_PALETTES.king, scale);
  }
  if (tier === 'miniboss' || String(enemyId).startsWith('miniboss-')) {
    return renderPixelMatrix(canvas, MINIBOSS_MATRIX, SHARED_PALETTES.miniboss, scale);
  }
  return renderPixelMatrix(canvas, ELITE_MATRIX, SHARED_PALETTES.elite, scale);
}
