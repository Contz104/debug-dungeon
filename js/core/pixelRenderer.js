/**
 * DEBUG DUNGEON — Lightweight Nearest-Neighbor Pixel Renderer
 * Original Starless Studio pixel matrix renderer for crisp emblem & preview canvases.
 */

export const EMBLEM_PALETTE = Object.freeze({
  '.': null,
  'K': '#07070b', // Obsidian outline
  'D': '#1c1c2b', // Dark steel
  'G': '#c8a45d', // Muted gold
  'H': '#f2dda4', // Gold highlight
  'S': '#8c6b2d', // Gold shadow
  'P': '#7c4ee3', // Mystic purple rune
  'L': '#a27bf7', // Bright rune glow
});

/**
 * Original 16x16 Debug Dungeon Arcane Rune Crest (Starless Studio original matrix).
 */
export const DEBUG_DUNGEON_CREST_16X16 = Object.freeze([
  '......KKKK......',
  '....KKGHHGKK....',
  '...KGGKKKKGGK...',
  '..KGKKPPPPKKGK..',
  '.KGKPPPLLLPPKGK.',
  '.KDKPPLKKLPPKDK.',
  'KGGKPLKHHKLPKGGK',
  'KHHKPLKGGKLPKHHK',
  'KGGKPLKGGKLPKGGK',
  '.KDKPPLKKLPPKDK.',
  '.KSKPPPLLLPPKSK.',
  '..KSKKPPPPKKSK..',
  '...KSSKKKKSSK...',
  '....KKGDDGKK....',
  '.....KKGGKK.....',
  '......KKKK......',
]);

/**
 * Renders a string-grid pixel matrix onto an HTMLCanvasElement using crisp integer scaling.
 */
export function renderPixelMatrix(canvas, matrix, palette, scale = 4) {
  if (!canvas || typeof canvas.getContext !== 'function') {
    throw new TypeError('A valid HTMLCanvasElement is required.');
  }
  if (!Array.isArray(matrix) || matrix.length === 0) {
    throw new TypeError('Pixel matrix must be a non-empty array of row strings.');
  }

  const intScale = Math.max(1, Math.floor(scale));
  const rows = matrix.length;
  const cols = matrix[0].length;

  canvas.width = cols * intScale;
  canvas.height = rows * intScale;

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < rows; y += 1) {
    const row = matrix[y];
    for (let x = 0; x < cols; x += 1) {
      const symbol = row[x];
      const color = palette[symbol];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * intScale, y * intScale, intScale, intScale);
    }
  }

  return { width: canvas.width, height: canvas.height, scale: intScale };
}
