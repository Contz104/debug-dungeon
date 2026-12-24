/**
 * STARLESS SPRITE FORGE — Asset & Animation Metadata Definitions
 * Original implementation for DEBUG DUNGEON by Starless Studio (CONTZ104).
 * Phase 01: Schema constants, organization map, factory, and strict validator.
 */

export const SPRITE_SCHEMA_VERSION = 1;

export const SUPPORTED_ASSET_FORMATS = Object.freeze({
  import: Object.freeze(['image/png', 'image/webp']),
  export: Object.freeze([
    { id: 'png', extension: '.png', mime: 'image/png', description: 'Transparent pixel-art single frames' },
    { id: 'spritesheet', extension: '.png', mime: 'image/png', description: 'Grid-assembled sprite sheet PNG' },
    { id: 'strip', extension: '.png', mime: 'image/png', description: 'Horizontal animation strip PNG' },
    { id: 'gif', extension: '.gif', mime: 'image/gif', description: 'Looping animation preview GIF' },
    { id: 'metadata', extension: '.json', mime: 'application/json', description: 'Engine-ready animation metadata JSON' },
  ]),
});

export const ASSET_CATEGORIES = Object.freeze([
  'character-player',
  'character-npc',
  'monster-normal',
  'monster-elite',
  'monster-special',
  'boss',
  'item',
  'skill',
  'ui',
]);

export const SPRITE_DIRECTIONS = Object.freeze([
  'front',
  'back',
  'left',
  'right',
  'front-left',
  'front-right',
  'back-left',
  'back-right',
]);

export const ANIMATION_TYPES = Object.freeze([
  'idle',
  'walk',
  'run',
  'attack',
  'hurt',
  'defend',
  'death',
  'cast',
  'special',
]);

export const ASSET_ORGANIZATION_MAP = Object.freeze({
  'character-player': 'assets/characters/player',
  'character-npc': 'assets/characters/npcs',
  'monster-normal': 'assets/monsters/normal',
  'monster-elite': 'assets/monsters/elite',
  'monster-special': 'assets/monsters/special',
  boss: 'assets/bosses',
  item: 'assets/items',
  skill: 'assets/skills',
  ui: 'assets/ui',
  spritesheets: 'assets/spritesheets',
  animations: 'assets/animations',
  palettes: 'assets/palettes',
  previews: 'assets/previews',
});

const ASSET_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ASSET_PATH_PATTERN = /^assets\/[a-z0-9/_-]+\.(png|json|gif)$/;

/**
 * Resolves the canonical repository asset directory for a given category.
 */
export function resolveAssetDirectory(category) {
  const dir = ASSET_ORGANIZATION_MAP[category];
  if (!dir) {
    throw new RangeError(`Unsupported asset category: "${category}".`);
  }
  return dir;
}

/**
 * Creates a normalized, schema-compliant sprite asset metadata object.
 */
export function createSpriteAssetMetadata({
  assetId,
  assetName,
  category,
  filePath,
  frameDimensions,
  paletteId = null,
  animations = [],
}) {
  const record = {
    schemaVersion: SPRITE_SCHEMA_VERSION,
    assetId: typeof assetId === 'string' ? assetId.trim() : '',
    assetName: typeof assetName === 'string' ? assetName.trim() : '',
    category,
    filePath: typeof filePath === 'string' ? filePath.trim() : '',
    frameDimensions: {
      width: Number(frameDimensions?.width),
      height: Number(frameDimensions?.height),
    },
    paletteId,
    animations: Array.isArray(animations)
      ? animations.map((anim, index) => ({
          animationName: anim?.animationName,
          frameCount: Number(anim?.frameCount),
          fps: Number(anim?.fps),
          loop: Boolean(anim?.loop),
          direction: anim?.direction ?? 'front',
          row: Number.isInteger(anim?.row) ? anim.row : index,
          stripPath: anim?.stripPath ?? null,
        }))
      : [],
  };

  const validation = validateSpriteAssetMetadata(record);
  if (!validation.valid) {
    throw new Error(`Invalid sprite metadata: ${validation.errors.join(' | ')}`);
  }

  return record;
}

/**
 * Validates a sprite metadata payload against the Phase 01 Sprite Forge schema.
 */
export function validateSpriteAssetMetadata(asset) {
  const errors = [];

  if (!asset || typeof asset !== 'object' || Array.isArray(asset)) {
    return { valid: false, errors: ['Metadata must be a plain object.'] };
  }

  if (asset.schemaVersion !== SPRITE_SCHEMA_VERSION) {
    errors.push(`schemaVersion must equal ${SPRITE_SCHEMA_VERSION}.`);
  }

  if (typeof asset.assetId !== 'string' || !ASSET_ID_PATTERN.test(asset.assetId)) {
    errors.push('assetId must be lowercase kebab-case (e.g. "player-adventurer").');
  }

  if (typeof asset.assetName !== 'string' || asset.assetName.trim().length === 0) {
    errors.push('assetName must be a non-empty string.');
  }

  if (!ASSET_CATEGORIES.includes(asset.category)) {
    errors.push(`category must be one of: ${ASSET_CATEGORIES.join(', ')}.`);
  }

  if (typeof asset.filePath !== 'string' || !ASSET_PATH_PATTERN.test(asset.filePath)) {
    errors.push('filePath must be a relative assets/ path ending in .png, .json, or .gif.');
  }

  const dims = asset.frameDimensions;
  if (
    !dims ||
    !Number.isInteger(dims.width) ||
    !Number.isInteger(dims.height) ||
    dims.width < 8 ||
    dims.width > 512 ||
    dims.height < 8 ||
    dims.height > 512
  ) {
    errors.push('frameDimensions.width and height must be integers between 8 and 512.');
  }

  if (!Array.isArray(asset.animations) || asset.animations.length === 0) {
    errors.push('animations must be a non-empty array.');
  } else {
    asset.animations.forEach((anim, idx) => {
      const prefix = `animations[${idx}]`;
      if (!anim || typeof anim !== 'object') {
        errors.push(`${prefix} must be an object.`);
        return;
      }
      if (!ANIMATION_TYPES.includes(anim.animationName)) {
        errors.push(`${prefix}.animationName "${anim.animationName}" is unsupported.`);
      }
      if (!Number.isInteger(anim.frameCount) || anim.frameCount < 1 || anim.frameCount > 64) {
        errors.push(`${prefix}.frameCount must be an integer between 1 and 64.`);
      }
      if (!Number.isInteger(anim.fps) || anim.fps < 1 || anim.fps > 60) {
        errors.push(`${prefix}.fps must be an integer between 1 and 60.`);
      }
      if (typeof anim.loop !== 'boolean') {
        errors.push(`${prefix}.loop must be a boolean.`);
      }
      if (!SPRITE_DIRECTIONS.includes(anim.direction)) {
        errors.push(`${prefix}.direction "${anim.direction}" is unsupported.`);
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
