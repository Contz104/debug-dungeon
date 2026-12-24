/**
 * STARLESS SPRITE FORGE — Asset Library & Image Processing Inspector
 * Handles PNG import, 10 categories, thumbnails, search/filter, inspection,
 * non-destructive before/after image processing, and confirmed deletion.
 */

import {
  processImportedPngFile,
  loadImageElement,
  drawPixelPreview,
  resizeImageDataUrl,
  padImageDataUrl,
} from './image-processor.js';
import { generateId } from './storage-manager.js';

export class AssetLibraryController {
  constructor({ storage, presets, onDataChanged, notify }) {
    this.storage = storage;
    this.presets = presets;
    this.onDataChanged = onDataChanged;
    this.notify = notify;

    this.assets = [];
    this.imageCache = new Map();
    this.selectedAssetId = null;
    this.pendingDeleteId = null;
    this.searchQuery = '';
    this.categoryFilter = 'all';
    this.showAlignmentOverlay = true;
    this.processedPreview = null; // { dataUrl, width, height, colorCount, hasTransparency, alignment, label }
  }

  getCategoryLabel(categoryId) {
    const found = this.presets.assetCategories.find((c) => c.id === categoryId);
    return found ? found.label : categoryId;
  }

  bindEvents() {
    const importInput = document.getElementById('sf-asset-import-input');
    const importCatSelect = document.getElementById('sf-asset-import-category');
    const searchInput = document.getElementById('sf-asset-search');
    const filterSelect = document.getElementById('sf-asset-filter');

    // Populate category dropdowns
    if (importCatSelect) {
      importCatSelect.innerHTML = this.presets.assetCategories
        .map((c) => `<option value="${c.id}">${c.label}</option>`)
        .join('');
    }
    if (filterSelect) {
      filterSelect.innerHTML =
        `<option value="all">All Categories</option>` +
        this.presets.assetCategories
          .map((c) => `<option value="${c.id}">${c.label}</option>`)
          .join('');
    }

    importInput?.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length === 0) return;
      const category = importCatSelect?.value || 'normal-monsters';
      await this.importFiles(files, category);
      e.target.value = '';
    });

    searchInput?.addEventListener('input', (e) => {
      this.searchQuery = e.target.value.trim().toLowerCase();
      this.renderGrid();
    });

    filterSelect?.addEventListener('change', (e) => {
      this.categoryFilter = e.target.value;
      this.renderGrid();
    });

    // Image Processing controls
    document.getElementById('sf-proc-preview-resize')?.addEventListener('click', () => this.previewResize());
    document.getElementById('sf-proc-preview-pad')?.addEventListener('click', () => this.previewPadding());
    document.getElementById('sf-proc-toggle-align')?.addEventListener('click', () => {
      this.showAlignmentOverlay = !this.showAlignmentOverlay;
      this.renderInspector();
    });
    document.getElementById('sf-proc-save-copy')?.addEventListener('click', () => this.saveProcessed(false));
    document.getElementById('sf-proc-apply-replace')?.addEventListener('click', () => this.saveProcessed(true));
    document.getElementById('sf-proc-discard')?.addEventListener('click', () => {
      this.processedPreview = null;
      this.renderInspector();
    });
  }

  async importFiles(files, category) {
    let importedCount = 0;
    let dedupCount = 0;

    for (const file of files) {
      try {
        const processed = await processImportedPngFile(file);
        const { record: imgRec, deduplicated } = await this.storage.saveImage({
          dataUrl: processed.dataUrl,
          width: processed.width,
          height: processed.height,
          mimeType: processed.mimeType,
          byteLength: processed.byteLength,
        });
        if (deduplicated) dedupCount += 1;

        const saved = await this.storage.saveAsset({
          id: generateId('asset'),
          name: processed.name,
          category,
          imageHash: imgRec.hash,
          width: processed.width,
          height: processed.height,
          hasTransparency: processed.hasTransparency,
          colorCount: processed.colorCount,
          alignment: processed.alignment,
        });
        this.selectedAssetId = saved.id;
        importedCount += 1;
      } catch (err) {
        this.notify(`Import error: ${err.message}`, 'error');
      }
    }

    if (importedCount > 0) {
      const dedupMsg = dedupCount > 0 ? ` (${dedupCount} deduplicated in IndexedDB)` : '';
      this.notify(`Imported ${importedCount} PNG asset(s)${dedupMsg}.`);
      await this.onDataChanged();
    }
  }

  async refresh(assets, imageMap) {
    this.assets = assets;
    this.imageCache = imageMap;
    if (this.selectedAssetId && !assets.some((a) => a.id === this.selectedAssetId)) {
      this.selectedAssetId = assets[0]?.id || null;
      this.processedPreview = null;
    } else if (!this.selectedAssetId && assets.length > 0) {
      this.selectedAssetId = assets[0].id;
    }
    this.renderGrid();
    await this.renderInspector();
  }

  getFilteredAssets() {
    return this.assets.filter((asset) => {
      if (this.categoryFilter !== 'all' && asset.category !== this.categoryFilter) {
        return false;
      }
      if (this.searchQuery) {
        const hay = `${asset.name} ${asset.id} ${asset.category}`.toLowerCase();
        if (!hay.includes(this.searchQuery)) return false;
      }
      return true;
    });
  }

  renderGrid() {
    const grid = document.getElementById('sf-asset-grid');
    const countBadge = document.getElementById('sf-asset-count-badge');
    if (!grid) return;

    const filtered = this.getFilteredAssets();
    if (countBadge) {
      countBadge.textContent = `${filtered.length} / ${this.assets.length} ASSETS`;
    }

    grid.innerHTML = '';
    if (filtered.length === 0) {
      grid.innerHTML = `<div class="sf-empty">No PNG assets match your filter. Import PNG files above or click "Load Sample Sprites" in the top bar.</div>`;
      return;
    }

    for (const asset of filtered) {
      const imgRec = this.imageCache.get(asset.imageHash);
      const card = document.createElement('article');
      card.className = `sf-asset-card ${asset.id === this.selectedAssetId ? 'sf-asset-card--selected' : ''}`;

      const thumb = document.createElement('div');
      thumb.className = 'sf-thumb-box dd-pixel-viewport--checker';
      if (imgRec?.dataUrl) {
        const img = document.createElement('img');
        img.src = imgRec.dataUrl;
        img.alt = asset.name;
        thumb.appendChild(img);
      }

      const nameEl = document.createElement('div');
      nameEl.className = 'sf-asset-name';
      nameEl.textContent = asset.name;

      const metaEl = document.createElement('div');
      metaEl.className = 'sf-asset-meta';
      metaEl.textContent = `${asset.id} · ${asset.width}×${asset.height}px · ${this.getCategoryLabel(asset.category)}`;

      const actions = document.createElement('div');
      actions.className = 'sf-toolbar';

      const inspectBtn = document.createElement('button');
      inspectBtn.type = 'button';
      inspectBtn.className = 'pixel-btn pixel-btn--ghost';
      inspectBtn.style.flex = '1';
      inspectBtn.textContent = 'Inspect';
      inspectBtn.addEventListener('click', () => {
        this.selectedAssetId = asset.id;
        this.pendingDeleteId = null;
        this.processedPreview = null;
        this.renderGrid();
        this.renderInspector();
      });

      actions.appendChild(inspectBtn);
      card.append(thumb, nameEl, metaEl, actions);
      grid.appendChild(card);
    }
  }

  async renderInspector() {
    const emptyEl = document.getElementById('sf-inspector-empty');
    const bodyEl = document.getElementById('sf-inspector-body');
    if (!emptyEl || !bodyEl) return;

    const asset = this.assets.find((a) => a.id === this.selectedAssetId);
    if (!asset) {
      emptyEl.classList.remove('hidden');
      bodyEl.classList.add('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    bodyEl.classList.remove('hidden');

    const imgRec = this.imageCache.get(asset.imageHash);

    const metaList = document.getElementById('sf-inspector-meta');
    if (metaList) {
      const align = asset.alignment
        ? `Offset (${asset.alignment.offsetX}, ${asset.alignment.offsetY}) · ${asset.alignment.isCentered ? 'Centered' : 'Off-center'}`
        : 'Not analyzed';
      metaList.innerHTML = `
        <strong>ID:</strong> ${asset.id}<br />
        <strong>Dimensions:</strong> ${asset.width} × ${asset.height}px<br />
        <strong>Transparency:</strong> ${asset.hasTransparency ? 'Yes (Alpha channel detected)' : 'Opaque'}<br />
        <strong>Unique Colors:</strong> ${asset.colorCount}<br />
        <strong>Alignment:</strong> ${align}
      `;
    }

    const nameInput = document.getElementById('sf-edit-asset-name');
    const catSelect = document.getElementById('sf-edit-asset-category');
    if (nameInput) nameInput.value = asset.name;
    if (catSelect) {
      catSelect.innerHTML = this.presets.assetCategories
        .map((c) => `<option value="${c.id}" ${c.id === asset.category ? 'selected' : ''}>${c.label}</option>`)
        .join('');
    }

    // Bind save metadata & delete buttons cleanly (re-bind via onclick to avoid stacking)
    const saveMetaBtn = document.getElementById('sf-btn-save-asset-meta');
    if (saveMetaBtn) {
      saveMetaBtn.onclick = async () => {
        const nextName = nameInput?.value.trim();
        if (!nextName) {
          this.notify('Asset name cannot be empty.', 'error');
          return;
        }
        await this.storage.saveAsset({
          ...asset,
          name: nextName,
          category: catSelect?.value || asset.category,
        });
        this.notify(`Updated asset "${nextName}".`);
        await this.onDataChanged();
      };
    }

    const deleteBox = document.getElementById('sf-delete-asset-area');
    if (deleteBox) {
      if (this.pendingDeleteId === asset.id) {
        deleteBox.innerHTML = `
          <div class="sf-inline-confirm">
            <span class="font-mono" style="font-size: var(--dd-text-xs);">Delete "${asset.name}" permanently?</span>
            <div class="sf-toolbar">
              <button type="button" class="pixel-btn pixel-btn--danger" id="sf-confirm-del-yes">Confirm Delete</button>
              <button type="button" class="pixel-btn" id="sf-confirm-del-no">Cancel</button>
            </div>
          </div>
        `;
        document.getElementById('sf-confirm-del-yes')?.addEventListener('click', async () => {
          await this.storage.deleteAsset(asset.id);
          this.pendingDeleteId = null;
          this.processedPreview = null;
          this.notify(`Deleted asset "${asset.name}".`);
          await this.onDataChanged();
        });
        document.getElementById('sf-confirm-del-no')?.addEventListener('click', () => {
          this.pendingDeleteId = null;
          this.renderInspector();
        });
      } else {
        deleteBox.innerHTML = `<button type="button" class="pixel-btn pixel-btn--danger" id="sf-btn-ask-delete-asset">Delete Asset</button>`;
        document.getElementById('sf-btn-ask-delete-asset')?.addEventListener('click', () => {
          this.pendingDeleteId = asset.id;
          this.renderInspector();
        });
      }
    }

    // Default resize inputs to current dimensions if empty or changed asset
    const resizeW = document.getElementById('sf-proc-width');
    const resizeH = document.getElementById('sf-proc-height');
    if (resizeW && !this.processedPreview) resizeW.value = String(asset.width);
    if (resizeH && !this.processedPreview) resizeH.value = String(asset.height);

    // Draw BEFORE canvas
    const beforeCanvas = document.getElementById('sf-proc-before-canvas');
    if (beforeCanvas && imgRec?.dataUrl) {
      const img = await loadImageElement(imgRec.dataUrl);
      const zoom = Math.max(2, Math.min(6, Math.floor(144 / Math.max(asset.width, asset.height))));
      drawPixelPreview(beforeCanvas, img, zoom, {
        showAlignment: this.showAlignmentOverlay,
      });
    }

    // Draw AFTER canvas
    const afterCanvas = document.getElementById('sf-proc-after-canvas');
    const afterInfo = document.getElementById('sf-proc-after-info');
    const applyRow = document.getElementById('sf-proc-apply-row');
    if (afterCanvas && afterInfo && applyRow) {
      if (this.processedPreview) {
        const img = await loadImageElement(this.processedPreview.dataUrl);
        const zoom = Math.max(
          2,
          Math.min(6, Math.floor(144 / Math.max(this.processedPreview.width, this.processedPreview.height)))
        );
        drawPixelPreview(afterCanvas, img, zoom, {
          showAlignment: this.showAlignmentOverlay,
          bounds: this.processedPreview.bounds,
        });
        afterInfo.textContent = `${this.processedPreview.label} · ${this.processedPreview.width}×${this.processedPreview.height}px · ${this.processedPreview.colorCount} colors`;
        applyRow.classList.remove('hidden');
      } else {
        const ctx = afterCanvas.getContext('2d');
        afterCanvas.width = 140;
        afterCanvas.height = 96;
        ctx.clearRect(0, 0, 140, 96);
        afterInfo.textContent = 'Generate a resize or padding preview first (original stays untouched).';
        applyRow.classList.add('hidden');
      }
    }
  }

  async previewResize() {
    const asset = this.assets.find((a) => a.id === this.selectedAssetId);
    const imgRec = asset ? this.imageCache.get(asset.imageHash) : null;
    if (!asset || !imgRec) return;

    const w = Math.max(8, Math.min(512, Number(document.getElementById('sf-proc-width')?.value) || asset.width));
    const h = Math.max(8, Math.min(512, Number(document.getElementById('sf-proc-height')?.value) || asset.height));

    const out = await resizeImageDataUrl(imgRec.dataUrl, w, h);
    this.processedPreview = { ...out, label: `Nearest-Neighbor ${w}×${h}` };
    await this.renderInspector();
    this.notify(`Previewing nearest-neighbor resize (${w}×${h}px).`);
  }

  async previewPadding() {
    const asset = this.assets.find((a) => a.id === this.selectedAssetId);
    const imgRec = asset ? this.imageCache.get(asset.imageHash) : null;
    if (!asset || !imgRec) return;

    const pad = Math.max(1, Math.min(64, Number(document.getElementById('sf-proc-padding')?.value) || 4));
    const out = await padImageDataUrl(imgRec.dataUrl, pad);
    this.processedPreview = { ...out, label: `Transparent Padding +${pad}px` };
    await this.renderInspector();
    this.notify(`Previewing +${pad}px transparent padding.`);
  }

  async saveProcessed(replaceOriginal) {
    const asset = this.assets.find((a) => a.id === this.selectedAssetId);
    if (!asset || !this.processedPreview) return;

    const { record: imgRec } = await this.storage.saveImage({
      dataUrl: this.processedPreview.dataUrl,
      width: this.processedPreview.width,
      height: this.processedPreview.height,
    });

    if (replaceOriginal) {
      await this.storage.saveAsset({
        ...asset,
        imageHash: imgRec.hash,
        width: this.processedPreview.width,
        height: this.processedPreview.height,
        hasTransparency: this.processedPreview.hasTransparency,
        colorCount: this.processedPreview.colorCount,
        alignment: this.processedPreview.alignment,
      });
      this.notify(`Updated "${asset.name}" with processed output.`);
    } else {
      const created = await this.storage.saveAsset({
        id: generateId('asset'),
        name: `${asset.name} (${this.processedPreview.width}x${this.processedPreview.height})`,
        category: asset.category,
        imageHash: imgRec.hash,
        width: this.processedPreview.width,
        height: this.processedPreview.height,
        hasTransparency: this.processedPreview.hasTransparency,
        colorCount: this.processedPreview.colorCount,
        alignment: this.processedPreview.alignment,
      });
      this.selectedAssetId = created.id;
      this.notify(`Saved processed sprite as new asset "${created.name}".`);
    }

    this.processedPreview = null;
    await this.onDataChanged();
  }
}
