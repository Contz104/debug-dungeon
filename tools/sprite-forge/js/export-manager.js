/**
 * STARLESS SPRITE FORGE — Export Manager Controller
 * Produces real downloadable Individual PNG frames, Grid PNG sprite sheets,
 * Animation strip PNG sprite sheets, and Engine-ready JSON animation metadata.
 */

import { loadImageElement, assembleSpriteSheet } from './image-processor.js';
import { SPRITE_SCHEMA_VERSION } from '../../../js/sprite-forge/metadataSchema.js';

export function slugifyFilename(name) {
  const cleaned = String(name || 'sprite')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'sprite';
}

/**
 * Pure metadata generator for JSON export (testable directly in Node.js).
 */
export function buildAnimationExportMetadata(animation, frameWidth, frameHeight, columns = null) {
  if (!animation || typeof animation !== 'object') {
    throw new TypeError('Valid animation object is required for metadata export.');
  }
  const frames = Array.isArray(animation.frames) ? animation.frames : [];
  const cols = columns ? Math.max(1, Math.min(Math.max(1, frames.length), columns)) : Math.max(1, frames.length);
  const rows = Math.max(1, Math.ceil(frames.length / cols));

  return {
    schemaVersion: SPRITE_SCHEMA_VERSION,
    generator: 'STARLESS SPRITE FORGE',
    assetId: animation.id,
    assetName: animation.name,
    animationType: animation.type || 'idle',
    frameWidth: Number(frameWidth) || 0,
    frameHeight: Number(frameHeight) || 0,
    frameCount: frames.length,
    fps: Number(animation.fps) || 8,
    loop: Boolean(animation.loop),
    direction: animation.direction || 'front',
    sheetLayout: {
      columns: cols,
      rows,
      sheetWidth: cols * (Number(frameWidth) || 0),
      sheetHeight: rows * (Number(frameHeight) || 0),
    },
    frameOrder: frames.map((frame, index) => ({
      index,
      frameId: frame.frameId || `frame-${index}`,
      label: frame.label || `Frame ${index + 1}`,
      column: index % cols,
      row: Math.floor(index / cols),
      x: (index % cols) * (Number(frameWidth) || 0),
      y: Math.floor(index / cols) * (Number(frameHeight) || 0),
    })),
    exportedAt: new Date().toISOString(),
  };
}

function triggerDownload(blobOrDataUrl, filename) {
  const link = document.createElement('a');
  let objectUrl = null;

  if (typeof blobOrDataUrl === 'string') {
    link.href = blobOrDataUrl;
  } else {
    objectUrl = URL.createObjectURL(blobOrDataUrl);
    link.href = objectUrl;
  }

  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  if (objectUrl) {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}

export class ExportManagerController {
  constructor({ storage, onDataChanged, notify }) {
    this.storage = storage;
    this.onDataChanged = onDataChanged;
    this.notify = notify;

    this.assets = [];
    this.animations = [];
    this.imageCache = new Map();
    this.selectedAnimId = null;
    this.selectedAssetId = null;
    this.sheetColumns = 4;
  }

  bindEvents() {
    document.getElementById('sf-exp-asset-select')?.addEventListener('change', (e) => {
      this.selectedAssetId = e.target.value;
    });

    document.getElementById('sf-exp-anim-select')?.addEventListener('change', (e) => {
      this.selectedAnimId = e.target.value;
      this.renderPreviews();
    });

    document.getElementById('sf-exp-columns')?.addEventListener('change', (e) => {
      this.sheetColumns = Math.max(1, Math.min(16, Number(e.target.value) || 4));
      this.renderPreviews();
    });

    document.getElementById('sf-btn-exp-single-png')?.addEventListener('click', () => this.exportSingleFramePng());
    document.getElementById('sf-btn-exp-anim-frames')?.addEventListener('click', () => this.exportAllAnimationFrames());
    document.getElementById('sf-btn-exp-anim-strip')?.addEventListener('click', () => this.exportAnimationSheet(false));
    document.getElementById('sf-btn-exp-grid-sheet')?.addEventListener('click', () => this.exportAnimationSheet(true));
    document.getElementById('sf-btn-exp-library-sheet')?.addEventListener('click', () => this.exportLibraryGridSheet());
    document.getElementById('sf-btn-exp-json')?.addEventListener('click', () => this.exportAnimationJson());
  }

  async refresh({ assets, animations, imageMap }) {
    this.assets = assets;
    this.animations = animations;
    this.imageCache = imageMap;

    const assetSel = document.getElementById('sf-exp-asset-select');
    if (assetSel) {
      if (!assets.some((a) => a.id === this.selectedAssetId)) {
        this.selectedAssetId = assets[0]?.id || null;
      }
      assetSel.innerHTML = assets.length
        ? assets.map((a) => `<option value="${a.id}" ${a.id === this.selectedAssetId ? 'selected' : ''}>${a.name} (${a.width}×${a.height})</option>`).join('')
        : `<option value="">No library assets</option>`;
    }

    const animSel = document.getElementById('sf-exp-anim-select');
    if (animSel) {
      if (!animations.some((a) => a.id === this.selectedAnimId)) {
        this.selectedAnimId = animations[0]?.id || null;
      }
      animSel.innerHTML = animations.length
        ? animations.map((a) => `<option value="${a.id}" ${a.id === this.selectedAnimId ? 'selected' : ''}>${a.name} (${a.frames.length} frames)</option>`).join('')
        : `<option value="">No animations</option>`;
    }

    await this.renderPreviews();
  }

  async _loadAnimationImages(anim) {
    const imgs = [];
    for (const frame of anim.frames) {
      const rec = this.imageCache.get(frame.imageHash);
      if (rec?.dataUrl) {
        imgs.push(await loadImageElement(rec.dataUrl));
      }
    }
    return imgs;
  }

  async renderPreviews() {
    const sheetCanvas = document.getElementById('sf-exp-sheet-preview');
    const jsonPre = document.getElementById('sf-exp-json-preview');
    const anim = this.animations.find((a) => a.id === this.selectedAnimId);

    if (!anim || anim.frames.length === 0) {
      if (sheetCanvas) {
        sheetCanvas.width = 220;
        sheetCanvas.height = 80;
        sheetCanvas.getContext('2d').clearRect(0, 0, 220, 80);
      }
      if (jsonPre) {
        jsonPre.textContent = '// Select an animation with at least 1 frame to preview sprite sheet & JSON metadata.';
      }
      return;
    }

    const imgs = await this._loadAnimationImages(anim);
    if (imgs.length === 0) return;

    const fw = Math.max(...imgs.map((i) => i.width));
    const fh = Math.max(...imgs.map((i) => i.height));
    const sheet = assembleSpriteSheet(imgs, fw, fh, this.sheetColumns);

    if (sheetCanvas) {
      const scale = Math.max(1, Math.min(4, Math.floor(380 / Math.max(sheet.width, 1))));
      sheetCanvas.width = sheet.width * scale;
      sheetCanvas.height = sheet.height * scale;
      const ctx = sheetCanvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, sheetCanvas.width, sheetCanvas.height);
      ctx.drawImage(sheet.canvas, 0, 0, sheetCanvas.width, sheetCanvas.height);
    }

    if (jsonPre) {
      const meta = buildAnimationExportMetadata(anim, fw, fh, this.sheetColumns);
      jsonPre.textContent = JSON.stringify(meta, null, 2);
    }
  }

  async exportSingleFramePng() {
    const asset = this.assets.find((a) => a.id === this.selectedAssetId);
    const imgRec = asset ? this.imageCache.get(asset.imageHash) : null;
    if (!asset || !imgRec) {
      this.notify('Select a library asset to export as PNG.', 'error');
      return;
    }
    const filename = `${slugifyFilename(asset.name)}.png`;
    triggerDownload(imgRec.dataUrl, filename);
    await this.storage.recordExport({
      kind: 'frame-png',
      assetName: asset.name,
      frameCount: 1,
      width: asset.width,
      height: asset.height,
    });
    this.notify(`Downloaded ${filename}.`);
    await this.onDataChanged();
  }

  async exportAllAnimationFrames() {
    const anim = this.animations.find((a) => a.id === this.selectedAnimId);
    if (!anim || anim.frames.length === 0) {
      this.notify('Select an animation with frames first.', 'error');
      return;
    }
    const base = slugifyFilename(anim.name);
    let count = 0;
    for (let i = 0; i < anim.frames.length; i += 1) {
      const rec = this.imageCache.get(anim.frames[i].imageHash);
      if (!rec?.dataUrl) continue;
      const idx = String(i + 1).padStart(2, '0');
      triggerDownload(rec.dataUrl, `${base}-frame-${idx}.png`);
      count += 1;
    }
    await this.storage.recordExport({
      kind: 'frame-png-batch',
      assetName: anim.name,
      frameCount: count,
    });
    this.notify(`Exported ${count} individual PNG frame(s) for "${anim.name}".`);
    await this.onDataChanged();
  }

  async exportAnimationSheet(useGridColumns) {
    const anim = this.animations.find((a) => a.id === this.selectedAnimId);
    if (!anim || anim.frames.length === 0) {
      this.notify('Select an animation with frames first.', 'error');
      return;
    }
    const imgs = await this._loadAnimationImages(anim);
    if (imgs.length === 0) return;

    const fw = Math.max(...imgs.map((i) => i.width));
    const fh = Math.max(...imgs.map((i) => i.height));
    const cols = useGridColumns ? this.sheetColumns : imgs.length;
    const sheet = assembleSpriteSheet(imgs, fw, fh, cols);
    const suffix = useGridColumns ? 'grid-sheet' : 'anim-strip';
    const filename = `${slugifyFilename(anim.name)}-${suffix}.png`;

    triggerDownload(sheet.dataUrl, filename);
    await this.storage.recordExport({
      kind: useGridColumns ? 'spritesheet' : 'animation-sheet',
      assetName: anim.name,
      frameCount: imgs.length,
      width: sheet.width,
      height: sheet.height,
    });
    this.notify(`Downloaded ${filename} (${sheet.width}×${sheet.height}px).`);
    await this.onDataChanged();
  }

  async exportLibraryGridSheet() {
    if (this.assets.length === 0) {
      this.notify('Import at least one asset before exporting a library sprite sheet.', 'error');
      return;
    }
    const imgs = [];
    for (const a of this.assets) {
      const rec = this.imageCache.get(a.imageHash);
      if (rec?.dataUrl) imgs.push(await loadImageElement(rec.dataUrl));
    }
    if (imgs.length === 0) return;

    const fw = Math.max(...imgs.map((i) => i.width));
    const fh = Math.max(...imgs.map((i) => i.height));
    const sheet = assembleSpriteSheet(imgs, fw, fh, this.sheetColumns);
    const filename = `starless-library-spritesheet.png`;

    triggerDownload(sheet.dataUrl, filename);
    await this.storage.recordExport({
      kind: 'spritesheet',
      assetName: 'Asset Library Sheet',
      frameCount: imgs.length,
      width: sheet.width,
      height: sheet.height,
    });
    this.notify(`Downloaded ${filename} (${sheet.width}×${sheet.height}px).`);
    await this.onDataChanged();
  }

  async exportAnimationJson() {
    const anim = this.animations.find((a) => a.id === this.selectedAnimId);
    if (!anim || anim.frames.length === 0) {
      this.notify('Select an animation with frames to export JSON metadata.', 'error');
      return;
    }
    const imgs = await this._loadAnimationImages(anim);
    const fw = imgs.length ? Math.max(...imgs.map((i) => i.width)) : 32;
    const fh = imgs.length ? Math.max(...imgs.map((i) => i.height)) : 32;
    const meta = buildAnimationExportMetadata(anim, fw, fh, this.sheetColumns);
    const blob = new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' });
    const filename = `${slugifyFilename(anim.name)}-metadata.json`;

    triggerDownload(blob, filename);
    await this.storage.recordExport({
      kind: 'json-metadata',
      assetName: anim.name,
      frameCount: anim.frames.length,
      width: fw,
      height: fh,
    });
    this.notify(`Downloaded ${filename}.`);
    await this.onDataChanged();
  }
}
