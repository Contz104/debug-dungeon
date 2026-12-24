/**
 * STARLESS SPRITE FORGE — IndexedDB Persistent Storage Manager
 * Stores images (content-hash deduplicated), assets, characters, animations, palettes, and exports.
 * Original implementation by Starless Studio (CONTZ104).
 */

export const DB_NAME = 'starless-sprite-forge-db';
export const DB_VERSION = 1;

export const STORES = Object.freeze({
  IMAGES: 'images',
  ASSETS: 'assets',
  CHARACTERS: 'characters',
  ANIMATIONS: 'animations',
  PALETTES: 'palettes',
  EXPORTS: 'exports',
});

/**
 * Deterministic 64-bit-style hex fingerprint (two FNV-1a passes) to deduplicate image payloads.
 */
export function computeContentHash(input) {
  const str = String(input ?? '');
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `img_${hex1}${hex2}_${str.length}`;
}

export function generateId(prefix = 'sf') {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`;
}

function isValidRecord(storeName, record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
  switch (storeName) {
    case STORES.IMAGES:
      return typeof record.hash === 'string' && typeof record.dataUrl === 'string' && record.dataUrl.startsWith('data:image/');
    case STORES.ASSETS:
      return typeof record.id === 'string' && typeof record.name === 'string' && typeof record.imageHash === 'string';
    case STORES.CHARACTERS:
      return typeof record.id === 'string' && typeof record.name === 'string' && typeof record.directions === 'object';
    case STORES.ANIMATIONS:
      return typeof record.id === 'string' && typeof record.name === 'string' && Array.isArray(record.frames);
    case STORES.PALETTES:
      return typeof record.id === 'string' && typeof record.name === 'string' && Array.isArray(record.colors);
    case STORES.EXPORTS:
      return typeof record.id === 'string' && typeof record.kind === 'string';
    default:
      return false;
  }
}

/**
 * Optional in-memory store adapter used only by automated Node.js unit tests.
 */
export function createMemoryStorageBackend() {
  const tables = new Map(Object.values(STORES).map((s) => [s, new Map()]));
  const clone = (v) => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)));

  return {
    async open() {
      return true;
    },
    async get(store, key) {
      const val = tables.get(store)?.get(key);
      return val ? clone(val) : null;
    },
    async getAll(store) {
      return Array.from(tables.get(store)?.values() ?? []).map(clone);
    },
    async put(store, record) {
      const key = store === STORES.IMAGES ? record.hash : record.id;
      tables.get(store).set(key, clone(record));
      return clone(record);
    },
    async delete(store, key) {
      tables.get(store)?.delete(key);
    },
    async clear(store) {
      tables.get(store)?.clear();
    },
    _injectCorruptedRecord(store, key, badValue) {
      tables.get(store).set(key, badValue);
    },
  };
}

function createIndexedDBBackend() {
  let dbInstance = null;

  function open() {
    if (dbInstance) return Promise.resolve(dbInstance);
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('IndexedDB is unavailable in this environment.'));
    }

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORES.IMAGES)) {
          db.createObjectStore(STORES.IMAGES, { keyPath: 'hash' });
        }
        if (!db.objectStoreNames.contains(STORES.ASSETS)) {
          const s = db.createObjectStore(STORES.ASSETS, { keyPath: 'id' });
          s.createIndex('category', 'category', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORES.CHARACTERS)) {
          db.createObjectStore(STORES.CHARACTERS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.ANIMATIONS)) {
          db.createObjectStore(STORES.ANIMATIONS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.PALETTES)) {
          db.createObjectStore(STORES.PALETTES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.EXPORTS)) {
          db.createObjectStore(STORES.EXPORTS, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        dbInstance = request.result;
        dbInstance.onversionchange = () => {
          dbInstance.close();
          dbInstance = null;
        };
        resolve(dbInstance);
      };

      request.onerror = () => {
        reject(request.error || new Error('Failed to open Starless Sprite Forge IndexedDB.'));
      };
    });
  }

  async function runTx(storeName, mode, operation) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = operation(store);
      let resultValue;

      req.onsuccess = () => {
        resultValue = req.result;
      };
      req.onerror = () => {
        reject(req.error || new Error(`IndexedDB request failed on ${storeName}`));
      };
      tx.oncomplete = () => resolve(resultValue);
      tx.onerror = () => reject(tx.error || new Error(`IndexedDB transaction failed on ${storeName}`));
      tx.onabort = () => reject(tx.error || new Error(`IndexedDB transaction aborted on ${storeName}`));
    });
  }

  return {
    open,
    async get(store, key) {
      const val = await runTx(store, 'readonly', (s) => s.get(key));
      return val ?? null;
    },
    async getAll(store) {
      const list = await runTx(store, 'readonly', (s) => s.getAll());
      return Array.isArray(list) ? list : [];
    },
    async put(store, record) {
      await runTx(store, 'readwrite', (s) => s.put(record));
      return record;
    },
    async delete(store, key) {
      await runTx(store, 'readwrite', (s) => s.delete(key));
    },
    async clear(store) {
      await runTx(store, 'readwrite', (s) => s.clear());
    },
  };
}

export class StorageManager {
  constructor(backend = null) {
    this._backend = backend || createIndexedDBBackend();
    this._corruptedCount = 0;
  }

  async init() {
    await this._backend.open();
    return true;
  }

  getCorruptedRecordCount() {
    return this._corruptedCount;
  }

  async _safeGetAll(storeName) {
    const rows = await this._backend.getAll(storeName);
    const valid = [];
    for (const row of rows) {
      if (isValidRecord(storeName, row)) {
        valid.push(row);
      } else {
        this._corruptedCount += 1;
      }
    }
    return valid;
  }

  // ---------- IMAGES (Content-Hash Deduplicated) ----------

  async saveImage({ dataUrl, width, height, mimeType = 'image/png', byteLength = 0 }) {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      throw new TypeError('Image payload must be a valid image Data URL.');
    }
    const hash = computeContentHash(dataUrl);
    const existing = await this._backend.get(STORES.IMAGES, hash);
    if (existing && isValidRecord(STORES.IMAGES, existing)) {
      return { record: existing, deduplicated: true };
    }

    const record = {
      hash,
      mimeType,
      byteLength: byteLength || dataUrl.length,
      width: Number(width) || 0,
      height: Number(height) || 0,
      dataUrl,
      createdAt: new Date().toISOString(),
    };
    await this._backend.put(STORES.IMAGES, record);
    return { record, deduplicated: false };
  }

  async getImage(hash) {
    if (!hash) return null;
    const record = await this._backend.get(STORES.IMAGES, hash);
    return isValidRecord(STORES.IMAGES, record) ? record : null;
  }

  async getAllImages() {
    return this._safeGetAll(STORES.IMAGES);
  }

  // ---------- ASSETS ----------

  async saveAsset(asset) {
    const now = new Date().toISOString();
    const record = {
      id: asset.id || generateId('asset'),
      name: String(asset.name || 'Untitled Sprite').trim(),
      category: String(asset.category || 'normal-monsters'),
      imageHash: asset.imageHash,
      width: Number(asset.width) || 0,
      height: Number(asset.height) || 0,
      hasTransparency: Boolean(asset.hasTransparency),
      colorCount: Number(asset.colorCount) || 0,
      paletteId: asset.paletteId || null,
      alignment: asset.alignment || null,
      createdAt: asset.createdAt || now,
      updatedAt: now,
    };
    if (!isValidRecord(STORES.ASSETS, record)) {
      throw new Error('Cannot save invalid asset record.');
    }
    return this._backend.put(STORES.ASSETS, record);
  }

  async getAllAssets() {
    const list = await this._safeGetAll(STORES.ASSETS);
    return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  async getAsset(id) {
    const rec = await this._backend.get(STORES.ASSETS, id);
    return isValidRecord(STORES.ASSETS, rec) ? rec : null;
  }

  async deleteAsset(id) {
    await this._backend.delete(STORES.ASSETS, id);
    await this.gcUnreferencedImages();
  }

  // ---------- CHARACTERS ----------

  async saveCharacter(character) {
    const now = new Date().toISOString();
    const dirs = character.directions || {};
    const record = {
      id: character.id || generateId('char'),
      name: String(character.name || 'Unnamed Character').trim(),
      description: String(character.description || '').trim(),
      category: String(character.category || 'player-characters'),
      spriteWidth: Math.max(8, Number(character.spriteWidth) || 32),
      spriteHeight: Math.max(8, Number(character.spriteHeight) || 32),
      paletteId: character.paletteId || null,
      directions: {
        front: dirs.front || null,
        back: dirs.back || null,
        left: dirs.left || null,
        right: dirs.right || null,
        'front-left': dirs['front-left'] || null,
        'front-right': dirs['front-right'] || null,
        'back-left': dirs['back-left'] || null,
        'back-right': dirs['back-right'] || null,
      },
      animationIds: Array.isArray(character.animationIds) ? [...new Set(character.animationIds)] : [],
      createdAt: character.createdAt || now,
      updatedAt: now,
    };
    if (!isValidRecord(STORES.CHARACTERS, record)) {
      throw new Error('Cannot save invalid character record.');
    }
    return this._backend.put(STORES.CHARACTERS, record);
  }

  async getAllCharacters() {
    const list = await this._safeGetAll(STORES.CHARACTERS);
    return list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }

  async deleteCharacter(id) {
    await this._backend.delete(STORES.CHARACTERS, id);
    await this.gcUnreferencedImages();
  }

  // ---------- ANIMATIONS ----------

  async saveAnimation(animation) {
    const now = new Date().toISOString();
    const record = {
      id: animation.id || generateId('anim'),
      name: String(animation.name || 'Idle Animation').trim(),
      type: String(animation.type || 'idle'),
      direction: String(animation.direction || 'front'),
      fps: Math.max(1, Math.min(60, Number(animation.fps) || 8)),
      loop: animation.loop !== undefined ? Boolean(animation.loop) : true,
      characterId: animation.characterId || null,
      frames: Array.isArray(animation.frames)
        ? animation.frames.filter((f) => f && typeof f.imageHash === 'string')
        : [],
      createdAt: animation.createdAt || now,
      updatedAt: now,
    };
    if (!isValidRecord(STORES.ANIMATIONS, record)) {
      throw new Error('Cannot save invalid animation record.');
    }
    return this._backend.put(STORES.ANIMATIONS, record);
  }

  async getAllAnimations() {
    const list = await this._safeGetAll(STORES.ANIMATIONS);
    return list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }

  async deleteAnimation(id) {
    await this._backend.delete(STORES.ANIMATIONS, id);
    await this.gcUnreferencedImages();
  }

  // ---------- PALETTES ----------

  async savePalette(palette) {
    const now = new Date().toISOString();
    const colors = Array.isArray(palette.colors)
      ? [...new Set(palette.colors.map((c) => String(c).toLowerCase()).filter((c) => /^#[0-9a-f]{6}$/.test(c)))]
      : [];
    const record = {
      id: palette.id || generateId('pal'),
      name: String(palette.name || 'Custom Palette').trim(),
      colors,
      sourceAssetId: palette.sourceAssetId || null,
      createdAt: palette.createdAt || now,
      updatedAt: now,
    };
    if (!isValidRecord(STORES.PALETTES, record)) {
      throw new Error('Cannot save invalid palette record.');
    }
    return this._backend.put(STORES.PALETTES, record);
  }

  async getAllPalettes() {
    const list = await this._safeGetAll(STORES.PALETTES);
    return list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }

  async deletePalette(id) {
    await this._backend.delete(STORES.PALETTES, id);
  }

  // ---------- EXPORTS / SPRITE SHEETS ----------

  async recordExport({ kind, assetName, frameCount = 1, width = 0, height = 0 }) {
    const record = {
      id: generateId('exp'),
      kind,
      assetName: String(assetName || 'export'),
      frameCount,
      width,
      height,
      createdAt: new Date().toISOString(),
    };
    return this._backend.put(STORES.EXPORTS, record);
  }

  async getAllExports() {
    return this._safeGetAll(STORES.EXPORTS);
  }

  // ---------- GARBAGE COLLECTION & SUMMARY ----------

  async gcUnreferencedImages() {
    const [images, assets, characters, animations] = await Promise.all([
      this.getAllImages(),
      this.getAllAssets(),
      this.getAllCharacters(),
      this.getAllAnimations(),
    ]);

    const referenced = new Set();
    for (const a of assets) referenced.add(a.imageHash);
    for (const c of characters) {
      if (c.directions) {
        for (const hash of Object.values(c.directions)) {
          if (hash) referenced.add(hash);
        }
      }
    }
    for (const anim of animations) {
      for (const f of anim.frames) {
        if (f.imageHash) referenced.add(f.imageHash);
      }
    }

    let removed = 0;
    for (const img of images) {
      if (!referenced.has(img.hash)) {
        await this._backend.delete(STORES.IMAGES, img.hash);
        removed += 1;
      }
    }
    return removed;
  }

  async getDashboardStats() {
    const [assets, characters, animations, exportsList, palettes, images] = await Promise.all([
      this.getAllAssets(),
      this.getAllCharacters(),
      this.getAllAnimations(),
      this.getAllExports(),
      this.getAllPalettes(),
      this.getAllImages(),
    ]);

    const spriteSheets = exportsList.filter(
      (e) => e.kind === 'spritesheet' || e.kind === 'animation-sheet'
    );

    return {
      totalAssets: assets.length,
      totalCharacters: characters.length,
      totalAnimations: animations.length,
      totalSpriteSheets: spriteSheets.length,
      totalPalettes: palettes.length,
      storedUniqueImages: images.length,
      recentAssets: assets.slice(0, 6),
    };
  }
}
