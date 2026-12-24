/**
 * DEBUG DUNGEON — Original Starless Studio Pixel Portraits (16x16)
 * Rendered via nearest-neighbor renderPixelMatrix for Player Profile & HUD.
 */

import { renderPixelMatrix } from './pixelRenderer.js';

const PORTRAIT_PALETTE = Object.freeze({
  '.': null,
  K: '#07070b',
  D: '#1c1c2b',
  S: '#3e3e54',
  M: '#7c7c99',
  G: '#c8a45d',
  H: '#f2dda4',
  P: '#7c4ee3',
  L: '#a27bf7',
  C: '#4aa8d8',
  E: '#3db87a',
  F: '#e0bfa0',
});

export const PORTRAIT_CATALOG = Object.freeze({
  'arcane-knight': Object.freeze({
    id: 'arcane-knight',
    label: 'Arcane Knight',
    matrix: [
      '....KKKKKKKK....',
      '...KSSSSSSSSK...',
      '..KSGGGGGGGGSK..',
      '..KSDDDDDDDDSK..',
      '..KSDLLKKLLDSK..',
      '..KSDPPKKPPDSK..',
      '..KSDDDDDDDDSK..',
      '...KSGHHHHGSK...',
      '....KKKKKKKK....',
      '..KKPPGGGGPPKK..',
      '.KPPPPGGGGPPPPK.',
      '.KPPDDGHHGDDPPK.',
      '.KPPDDDDDDDDPPK.',
      '..KDDDDDDDDDDK..',
      '..KGGDDDDDDGGK..',
      '..KKKKKKKKKKKK..',
    ],
  }),
  'shadow-coder': Object.freeze({
    id: 'shadow-coder',
    label: 'Shadow Coder',
    matrix: [
      '....KKKKKKKK....',
      '...KPPPPPPPPK...',
      '..KPPPLLLLPPPK..',
      '..KPPDDDDDDPPK..',
      '..KPDCCKKCCDPK..',
      '..KPDCCKKCCDPK..',
      '..KPDDDDDDDDPK..',
      '...KPPDDDDPPK...',
      '...KKPGGGGPKK...',
      '..KDDPPGGPPDDK..',
      '.KDDDDPGGPDDDDK.',
      '.KDDCCDDDDCCDDK.',
      '.KDDDDDDDDDDDDK.',
      '..KDDGDDDDGDDK..',
      '..KDDGGGGGGDDK..',
      '..KKKKKKKKKKKK..',
    ],
  }),
  'gold-sentinel': Object.freeze({
    id: 'gold-sentinel',
    label: 'Gold Sentinel',
    matrix: [
      '.....KKHHKK.....',
      '...KKGGHHGGKK...',
      '..KGGGHHHHGGGK..',
      '..KGKFFFFFFKGK..',
      '..KGKFKFFKFKGK..',
      '..KGKFFFFFFKGK..',
      '..KGGKFFFFKGGK..',
      '...KKGGGGGGKK...',
      '..KSSGGGGGGSSK..',
      '.KSSSGGHHGGSSSK.',
      '.KSSGGGGGGGGSSK.',
      '.KSSGGPPPPGGSSK.',
      '..KSGGPPPPGGSK..',
      '..KSSGGGGGGSSK..',
      '..KGGGGGGGGGGK..',
      '..KKKKKKKKKKKK..',
    ],
  }),
});

export function renderPortrait(canvas, portraitId = 'arcane-knight', scale = 5) {
  const entry = PORTRAIT_CATALOG[portraitId] || PORTRAIT_CATALOG['arcane-knight'];
  return renderPixelMatrix(canvas, entry.matrix, PORTRAIT_PALETTE, scale);
}
