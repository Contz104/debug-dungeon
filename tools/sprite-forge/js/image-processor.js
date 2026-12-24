/**
 * STARLESS SPRITE FORGE — Pixel-Art Image Processing Utilities
 * Original lightweight Canvas 2D & pixel-buffer processing by Starless Studio (CONTZ104).
 * Supports PNG validation, dimension/transparency/alignment inspection, nearest-neighbor resize,
 * transparent padding, palette extraction, sprite-sheet assembly, and original sample sprites.
 */

import { renderPixelMatrix } from '../../../js/core/pixelRenderer.js';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * Validates raw PNG header magic bytes and reads IHDR width/height directly from binary bytes.
 */
export function validatePngBytes(uint8Array) {
  if (!(uint8Array instanceof Uint8Array) || uint8Array.length < 24) {
    return { valid: false, error: 'File is too small to be a valid PNG image.' };
  }

  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (uint8Array[i] !== PNG_SIGNATURE[i]) {
      return { valid: false, error: 'Invalid PNG signature. Only genuine PNG files are accepted.' };
    }
  }

  // IHDR chunk starts at byte 12 ("IHDR") followed by 4-byte big-endian width & height at 16..23
  const view = new DataView(uint8Array.buffer, uint8Array.byteOffset, uint8Array.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);

  if (width < 1 || height < 1 || width > 4096 || height > 4096) {
    return { valid: false, error: `Unsupported PNG dimensions: ${width}x${height}.` };
  }

  return { valid: true, width, height };
}

export function rgbToHex(r, g, b) {
  const toHex = (n) => Math.max(0, Math.min(255, n | 0)).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Pure pixel buffer inspector (works in browser Canvas and Node.js tests).
 * Extracts dimensions, transparency stats, unique HEX palette, color count, and sprite alignment.
 */
export function inspectPixelBuffer(rgba, width, height, maxPaletteColors = 64) {
  if (!rgba || rgba.length < width * height * 4) {
    throw new TypeError('Invalid RGBA buffer for the given dimensions.');
  }

  let transparentPixels = 0;
  let opaquePixels = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  const colorFreq = new Map();

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const a = rgba[idx + 3];
      if (a < 255) {
        transparentPixels += 1;
      }
      if (a > 0) {
        opaquePixels += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        const hex = rgbToHex(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
        colorFreq.set(hex, (colorFreq.get(hex) || 0) + 1);
      }
    }
  }

  const sortedColors = Array.from(colorFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([hex]) => hex);

  const hasContent = maxX >= minX && maxY >= minY;
  const contentWidth = hasContent ? maxX - minX + 1 : 0;
  const contentHeight = hasContent ? maxY - minY + 1 : 0;
  const centerX = hasContent ? minX + contentWidth / 2 : width / 2;
  const centerY = hasContent ? minY + contentHeight / 2 : height / 2;
  const offsetX = Number((centerX - width / 2).toFixed(1));
  const offsetY = Number((centerY - height / 2).toFixed(1));
  const bottomMargin = hasContent ? height - 1 - maxY : height;

  return {
    width,
    height,
    hasTransparency: transparentPixels > 0,
    transparentPixels,
    opaquePixels,
    colorCount: sortedColors.length,
    palette: sortedColors.slice(0, maxPaletteColors),
    bounds: hasContent
      ? { minX, minY, maxX, maxY, contentWidth, contentHeight }
      : { minX: 0, minY: 0, maxX: 0, maxY: 0, contentWidth: 0, contentHeight: 0 },
    alignment: {
      offsetX,
      offsetY,
      bottomMargin,
      isCentered: Math.abs(offsetX) <= 1 && Math.abs(offsetY) <= 1,
    },
  };
}

/**
 * Pure nearest-neighbor pixel buffer resizer (preserves hard pixel edges).
 */
export function nearestNeighborResizeBuffer(srcRgba, srcW, srcH, targetW, targetH) {
  const outW = Math.max(1, Math.floor(targetW));
  const outH = Math.max(1, Math.floor(targetH));
  const dest = new Uint8ClampedArray(outW * outH * 4);

  for (let y = 0; y < outH; y += 1) {
    const srcY = Math.min(srcH - 1, Math.floor((y * srcH) / outH));
    for (let x = 0; x < outW; x += 1) {
      const srcX = Math.min(srcW - 1, Math.floor((x * srcW) / outW));
      const srcIdx = (srcY * srcW + srcX) * 4;
      const dstIdx = (y * outW + x) * 4;
      dest[dstIdx] = srcRgba[srcIdx];
      dest[dstIdx + 1] = srcRgba[srcIdx + 1];
      dest[dstIdx + 2] = srcRgba[srcIdx + 2];
      dest[dstIdx + 3] = srcRgba[srcIdx + 3];
    }
  }

  return { data: dest, width: outW, height: outH };
}

/**
 * Pure transparent padding utility (adds transparent pixels around sprite without altering pixels).
 */
export function padTransparentBuffer(srcRgba, srcW, srcH, pad = 4) {
  const p = Math.max(0, Math.floor(pad));
  const outW = srcW + p * 2;
  const outH = srcH + p * 2;
  const dest = new Uint8ClampedArray(outW * outH * 4);

  for (let y = 0; y < srcH; y += 1) {
    for (let x = 0; x < srcW; x += 1) {
      const srcIdx = (y * srcW + x) * 4;
      const dstIdx = ((y + p) * outW + (x + p)) * 4;
      dest[dstIdx] = srcRgba[srcIdx];
      dest[dstIdx + 1] = srcRgba[srcIdx + 1];
      dest[dstIdx + 2] = srcRgba[srcIdx + 2];
      dest[dstIdx + 3] = srcRgba[srcIdx + 3];
    }
  }

  return { data: dest, width: outW, height: outH };
}

// ==========================================================================
// BROWSER CANVAS HELPERS
// ==========================================================================

export function loadImageElement(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode PNG image data.'));
    img.src = dataUrl;
  });
}

function bufferToDataUrl(rgba, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const imgData = new ImageData(rgba, width, height);
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function readImageBufferFromDataUrl(dataUrl) {
  const img = await loadImageElement(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return {
    data: imageData.data,
    width: canvas.width,
    height: canvas.height,
    image: img,
  };
}

/**
 * Validates and decodes a browser File object as a PNG, returning dataUrl + full inspection report.
 */
export async function processImportedPngFile(file) {
  if (!file) {
    throw new Error('No file selected.');
  }
  const isPngMime = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
  if (!isPngMime) {
    throw new Error(`"${file.name}" is not a PNG file.`);
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const headerCheck = validatePngBytes(bytes);
  if (!headerCheck.valid) {
    throw new Error(`${file.name}: ${headerCheck.error}`);
  }

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}.`));
    reader.readAsDataURL(file);
  });

  const { data, width, height } = await readImageBufferFromDataUrl(dataUrl);
  const inspection = inspectPixelBuffer(data, width, height);

  return {
    name: file.name.replace(/\.png$/i, ''),
    byteLength: bytes.byteLength,
    mimeType: 'image/png',
    dataUrl,
    ...inspection,
  };
}

export async function inspectImageDataUrl(dataUrl) {
  const { data, width, height } = await readImageBufferFromDataUrl(dataUrl);
  return inspectPixelBuffer(data, width, height);
}

export async function resizeImageDataUrl(dataUrl, targetW, targetH) {
  const { data, width, height } = await readImageBufferFromDataUrl(dataUrl);
  const resized = nearestNeighborResizeBuffer(data, width, height, targetW, targetH);
  const outUrl = bufferToDataUrl(resized.data, resized.width, resized.height);
  const inspection = inspectPixelBuffer(resized.data, resized.width, resized.height);
  return { dataUrl: outUrl, ...inspection };
}

export async function padImageDataUrl(dataUrl, paddingPx) {
  const { data, width, height } = await readImageBufferFromDataUrl(dataUrl);
  const padded = padTransparentBuffer(data, width, height, paddingPx);
  const outUrl = bufferToDataUrl(padded.data, padded.width, padded.height);
  const inspection = inspectPixelBuffer(padded.data, padded.width, padded.height);
  return { dataUrl: outUrl, ...inspection };
}

/**
 * Draws a crisp nearest-neighbor frame onto a target canvas with optional alignment guide overlay.
 */
export function drawPixelPreview(canvas, img, zoom = 6, { showAlignment = false, bounds = null } = {}) {
  const z = Math.max(1, Math.min(16, Math.floor(zoom)));
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;

  canvas.width = w * z;
  canvas.height = h * z;

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  if (showAlignment) {
    // Center crosshair
    ctx.strokeStyle = 'rgba(200, 164, 93, 0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, 0);
    ctx.lineTo(canvas.width / 2, canvas.height);
    ctx.moveTo(0, canvas.height / 2);
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.stroke();

    if (bounds && bounds.contentWidth > 0) {
      ctx.strokeStyle = 'rgba(162, 123, 247, 0.9)';
      ctx.strokeRect(
        bounds.minX * z + 0.5,
        bounds.minY * z + 0.5,
        bounds.contentWidth * z - 1,
        bounds.contentHeight * z - 1
      );
    }
  }
}

/**
 * Assembles an array of HTMLImageElements into a grid or horizontal-strip PNG sprite sheet.
 */
export function assembleSpriteSheet(images, frameWidth, frameHeight, columns = null) {
  if (!Array.isArray(images) || images.length === 0) {
    throw new Error('At least one frame is required to build a sprite sheet.');
  }
  const cols = columns ? Math.max(1, Math.min(images.length, Math.floor(columns))) : images.length;
  const rows = Math.ceil(images.length / cols);

  const canvas = document.createElement('canvas');
  canvas.width = cols * frameWidth;
  canvas.height = rows * frameHeight;

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  images.forEach((img, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const dx = col * frameWidth + Math.floor((frameWidth - img.width) / 2);
    const dy = row * frameHeight + Math.floor((frameHeight - img.height) / 2);
    ctx.drawImage(img, dx, dy, img.width, img.height);
  });

  return {
    canvas,
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
    columns: cols,
    rows,
  };
}

// ==========================================================================
// ORIGINAL STARLESS STUDIO PLACEHOLDER SPRITES (FOR TESTING)
// ==========================================================================

const SAMPLE_PALETTE_ADV = {
  '.': null,
  K: '#07070b',
  G: '#c8a45d',
  H: '#f2dda4',
  P: '#7c4ee3',
  L: '#a27bf7',
  C: '#262638',
  S: '#5c5c78',
  F: '#e5c6a3',
};

const SAMPLE_PALETTE_SLIME = {
  '.': null,
  K: '#07070b',
  D: '#1e4d36',
  E: '#3db87a',
  B: '#66d99e',
  W: '#eae6dc',
  R: '#d94854',
};

const ADVENTURER_IDLE_1 = [
  '.....KKKKKK.....',
  '....KPPPPPPK....',
  '...KPPLLLLPPK...',
  '...KGGGGGGGGK...',
  '...KFFKFFKFFK...',
  '...KFFFFFFFFK...',
  '....KGGGGGGK....',
  '...KCCPPPPCCK...',
  '..KCCCPPPPCCCK..',
  '..KGC.KCCK.CGK..',
  '..KK..KGGK..KK..',
  '......KCCK......',
  '.....KCKKCK.....',
  '.....KCKKCK.....',
  '....KGGKKGGK....',
  '....KKKKKKKK....',
];

const ADVENTURER_IDLE_2 = [
  '................',
  '.....KKKKKK.....',
  '....KPPPPPPK....',
  '...KPPLLLLPPK...',
  '...KGGGGGGGGK...',
  '...KFFKFFKFFK...',
  '...KFFFFFFFFK...',
  '....KGGGGGGK....',
  '...KCCPPPPCCK...',
  '..KCCCPPPPCCCK..',
  '..KGC.KCCK.CGK..',
  '..KK..KGGK..KK..',
  '.....KCKKCK.....',
  '.....KCKKCK.....',
  '....KGGKKGGK....',
  '....KKKKKKKK....',
];

const ADVENTURER_ATTACK = [
  '.....KKKKKK.....',
  '....KPPPPPPK....',
  '...KPPLLLLPPK...',
  '...KGGGGGGGGK...',
  '...KFFKFFKFFK...',
  '...KFFFFFFFFK.KK',
  '....KGGGGGGK.KHK',
  '...KCCPPPPCCKGHK',
  '..KCCCPPPPCCGGK.',
  '..KGC.KCCK.KK...',
  '..KK..KGGK......',
  '.....KCKKCK.....',
  '....KCK..KCK....',
  '....KCK..KCK....',
  '...KGGK..KGGK...',
  '...KKKK..KKKK...',
];

const SLIME_FRAME_1 = [
  '................',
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
];

const SLIME_FRAME_2 = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
  '....KKKKKKKK....',
  '..KKBBBBBBBBKK..',
  '.KBBEEEEEEEEBBK.',
  'KBEKWWEEEEWWKEBK',
  'KBEKWREEEEWRKEBK',
  'KEEEEEEEEEEEEEEK',
  'KEDDDDDDDDDDDDEK',
  '.KKKKKKKKKKKKKK.',
  '................',
  '................',
];

const SLIME_FRAME_3 = [
  '................',
  '................',
  '.....KKKKKK.....',
  '....KBBBBBBK....',
  '...KBEEEEEEBK...',
  '..KBEEEEEEEEBK..',
  '..KBEKWWEEWWK...',
  '..KBEKWREEWRK...',
  '..KEEEEEEEEEBK..',
  '..KEEEEEEEEEEK..',
  '..KEDDDDDDDDEK..',
  '...KDDDDDDDDK...',
  '....KKKKKKKK....',
  '................',
  '................',
  '................',
];

export const ORIGINAL_SAMPLE_MATRICES = Object.freeze({
  adventurerIdle1: { name: 'Adventurer Idle 1', category: 'player-characters', matrix: ADVENTURER_IDLE_1, palette: SAMPLE_PALETTE_ADV },
  adventurerIdle2: { name: 'Adventurer Idle 2', category: 'player-characters', matrix: ADVENTURER_IDLE_2, palette: SAMPLE_PALETTE_ADV },
  adventurerAttack: { name: 'Adventurer Attack', category: 'player-characters', matrix: ADVENTURER_ATTACK, palette: SAMPLE_PALETTE_ADV },
  slimeBounce1: { name: 'Syntax Slime 1', category: 'normal-monsters', matrix: SLIME_FRAME_1, palette: SAMPLE_PALETTE_SLIME },
  slimeBounce2: { name: 'Syntax Slime 2', category: 'normal-monsters', matrix: SLIME_FRAME_2, palette: SAMPLE_PALETTE_SLIME },
  slimeBounce3: { name: 'Syntax Slime 3', category: 'normal-monsters', matrix: SLIME_FRAME_3, palette: SAMPLE_PALETTE_SLIME },
});

/**
 * Generates real PNG Data URLs from Starless Studio's original pixel matrices for browser testing.
 */
export async function generateOriginalSamplePngs(scale = 2) {
  const results = [];
  for (const [key, item] of Object.entries(ORIGINAL_SAMPLE_MATRICES)) {
    const canvas = document.createElement('canvas');
    renderPixelMatrix(canvas, item.matrix, item.palette, scale);
    const dataUrl = canvas.toDataURL('image/png');
    const inspection = await inspectImageDataUrl(dataUrl);
    results.push({
      key,
      name: item.name,
      category: item.category,
      dataUrl,
      ...inspection,
    });
  }
  return results;
}
