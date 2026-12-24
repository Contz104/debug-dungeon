/**
 * STARLESS SPRITE FORGE — Palette Manager Controller
 * Extracts HEX palettes from imported sprites, supports clipboard copy, custom palette CRUD,
 * renaming, deletion, and associating palettes with library assets.
 */

import { inspectImageDataUrl } from './image-processor.js';
import { generateId } from './storage-manager.js';

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  return ok;
}

export class PaletteManagerController {
  constructor({ storage, onDataChanged, notify }) {
    this.storage = storage;
    this.onDataChanged = onDataChanged;
    this.notify = notify;

    this.palettes = [];
    this.assets = [];
    this.imageCache = new Map();
    this.selectedPaletteId = null;
    this.pendingDeleteId = null;
  }

  bindEvents() {
    document.getElementById('sf-btn-extract-palette')?.addEventListener('click', () => this.extractFromSelectedAsset());
    document.getElementById('sf-btn-create-palette')?.addEventListener('click', () => this.createCustomPalette());
    document.getElementById('sf-btn-add-color')?.addEventListener('click', () => this.addColorToSelected());
    document.getElementById('sf-btn-rename-palette')?.addEventListener('click', () => this.renameSelectedPalette());
    document.getElementById('sf-btn-bind-palette-asset')?.addEventListener('click', () => this.associateWithAsset());
  }

  async refresh({ palettes, assets, imageMap }) {
    this.palettes = palettes;
    this.assets = assets;
    this.imageCache = imageMap;

    if (this.selectedPaletteId && !palettes.some((p) => p.id === this.selectedPaletteId)) {
      this.selectedPaletteId = palettes[0]?.id || null;
    } else if (!this.selectedPaletteId && palettes.length > 0) {
      this.selectedPaletteId = palettes[0].id;
    }

    this.renderAssetSelectors();
    this.renderPaletteList();
    this.renderPaletteDetail();
  }

  renderAssetSelectors() {
    const extractSelect = document.getElementById('sf-pal-extract-source');
    const bindSelect = document.getElementById('sf-pal-bind-asset');
    const options = this.assets.length
      ? this.assets.map((a) => `<option value="${a.id}">${a.name} (${a.colorCount} colors)</option>`).join('')
      : `<option value="">No imported assets</option>`;

    if (extractSelect) extractSelect.innerHTML = options;
    if (bindSelect) bindSelect.innerHTML = options;
  }

  renderPaletteList() {
    const list = document.getElementById('sf-palette-list');
    if (!list) return;
    list.innerHTML = '';

    if (this.palettes.length === 0) {
      list.innerHTML = `<div class="sf-empty">No saved palettes yet. Extract one from a sprite or create a custom palette.</div>`;
      return;
    }

    for (const pal of this.palettes) {
      const item = document.createElement('div');
      item.className = `sf-list-item ${pal.id === this.selectedPaletteId ? 'sf-list-item--active' : ''}`;

      const info = document.createElement('div');
      info.innerHTML = `
        <div class="sf-asset-name">${pal.name}</div>
        <div class="sf-asset-meta">${pal.id} · ${pal.colors.length} color(s)</div>
      `;

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'pixel-btn pixel-btn--ghost';
      selectBtn.textContent = 'Open';
      selectBtn.addEventListener('click', () => {
        this.selectedPaletteId = pal.id;
        this.pendingDeleteId = null;
        this.renderPaletteList();
        this.renderPaletteDetail();
      });

      item.append(info, selectBtn);
      list.appendChild(item);
    }
  }

  renderPaletteDetail() {
    const emptyEl = document.getElementById('sf-pal-detail-empty');
    const bodyEl = document.getElementById('sf-pal-detail-body');
    if (!emptyEl || !bodyEl) return;

    const pal = this.palettes.find((p) => p.id === this.selectedPaletteId);
    if (!pal) {
      emptyEl.classList.remove('hidden');
      bodyEl.classList.add('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    bodyEl.classList.remove('hidden');

    const renameInput = document.getElementById('sf-pal-rename-input');
    if (renameInput) renameInput.value = pal.name;

    const swatchesEl = document.getElementById('sf-pal-swatches');
    if (swatchesEl) {
      swatchesEl.innerHTML = '';
      if (pal.colors.length === 0) {
        swatchesEl.innerHTML = `<div class="sf-empty">No colors in this palette yet. Add colors below.</div>`;
      } else {
        for (const hex of pal.colors) {
          const chip = document.createElement('div');
          chip.className = 'sf-color-chip';

          const fill = document.createElement('div');
          fill.className = 'sf-color-chip__fill';
          fill.style.backgroundColor = hex;

          const code = document.createElement('div');
          code.className = 'sf-color-chip__hex';
          code.textContent = hex.toUpperCase();

          const row = document.createElement('div');
          row.className = 'sf-frame-card__actions';

          const copyBtn = document.createElement('button');
          copyBtn.type = 'button';
          copyBtn.className = 'pixel-btn pixel-btn--ghost';
          copyBtn.textContent = 'Copy';
          copyBtn.addEventListener('click', async () => {
            try {
              await copyTextToClipboard(hex.toUpperCase());
              this.notify(`Copied ${hex.toUpperCase()} to clipboard.`);
            } catch {
              this.notify(`HEX value: ${hex.toUpperCase()}`);
            }
          });

          const rmBtn = document.createElement('button');
          rmBtn.type = 'button';
          rmBtn.className = 'pixel-btn pixel-btn--danger';
          rmBtn.textContent = '×';
          rmBtn.setAttribute('aria-label', `Remove color ${hex}`);
          rmBtn.addEventListener('click', async () => {
            await this.storage.savePalette({
              ...pal,
              colors: pal.colors.filter((c) => c !== hex),
            });
            await this.onDataChanged();
          });

          row.append(copyBtn, rmBtn);
          chip.append(fill, code, row);
          swatchesEl.appendChild(chip);
        }
      }
    }

    // Linked assets display
    const linkedEl = document.getElementById('sf-pal-linked-assets');
    if (linkedEl) {
      const linked = this.assets.filter((a) => a.paletteId === pal.id);
      linkedEl.textContent = linked.length
        ? `Associated Assets: ${linked.map((a) => a.name).join(', ')}`
        : 'Associated Assets: None';
    }

    // Delete area
    const delBox = document.getElementById('sf-pal-delete-area');
    if (delBox) {
      if (this.pendingDeleteId === pal.id) {
        delBox.innerHTML = `
          <div class="sf-inline-confirm">
            <span class="font-mono" style="font-size: var(--dd-text-xs);">Delete palette "${pal.name}"?</span>
            <div class="sf-toolbar">
              <button type="button" class="pixel-btn pixel-btn--danger" id="sf-pal-del-yes">Confirm</button>
              <button type="button" class="pixel-btn" id="sf-pal-del-no">Cancel</button>
            </div>
          </div>
        `;
        document.getElementById('sf-pal-del-yes')?.addEventListener('click', async () => {
          await this.storage.deletePalette(pal.id);
          this.pendingDeleteId = null;
          this.notify(`Deleted palette "${pal.name}".`);
          await this.onDataChanged();
        });
        document.getElementById('sf-pal-del-no')?.addEventListener('click', () => {
          this.pendingDeleteId = null;
          this.renderPaletteDetail();
        });
      } else {
        delBox.innerHTML = `<button type="button" class="pixel-btn pixel-btn--danger" id="sf-pal-del-ask">Delete Palette</button>`;
        document.getElementById('sf-pal-del-ask')?.addEventListener('click', () => {
          this.pendingDeleteId = pal.id;
          this.renderPaletteDetail();
        });
      }
    }
  }

  async extractFromSelectedAsset() {
    const assetId = document.getElementById('sf-pal-extract-source')?.value;
    const asset = this.assets.find((a) => a.id === assetId);
    const imgRec = asset ? this.imageCache.get(asset.imageHash) : null;
    if (!asset || !imgRec) {
      this.notify('Select an imported sprite asset first.', 'error');
      return;
    }

    const inspection = await inspectImageDataUrl(imgRec.dataUrl);
    if (inspection.palette.length === 0) {
      this.notify('No opaque pixels found in this sprite.', 'error');
      return;
    }

    const saved = await this.storage.savePalette({
      id: generateId('pal'),
      name: `${asset.name} Palette`,
      colors: inspection.palette,
      sourceAssetId: asset.id,
    });
    await this.storage.saveAsset({ ...asset, paletteId: saved.id });
    this.selectedPaletteId = saved.id;
    this.notify(`Extracted ${saved.colors.length} colors from "${asset.name}".`);
    await this.onDataChanged();
  }

  async createCustomPalette() {
    const nameInput = document.getElementById('sf-pal-new-name');
    const name = nameInput?.value.trim() || `Custom Palette ${this.palettes.length + 1}`;
    const saved = await this.storage.savePalette({
      id: generateId('pal'),
      name,
      colors: ['#07070b', '#c8a45d', '#7c4ee3'],
    });
    if (nameInput) nameInput.value = '';
    this.selectedPaletteId = saved.id;
    this.notify(`Created custom palette "${saved.name}".`);
    await this.onDataChanged();
  }

  async addColorToSelected() {
    const pal = this.palettes.find((p) => p.id === this.selectedPaletteId);
    if (!pal) return;
    const hexInput = document.getElementById('sf-pal-color-picker');
    const hex = (hexInput?.value || '').toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(hex)) {
      this.notify('Invalid HEX color value.', 'error');
      return;
    }
    await this.storage.savePalette({
      ...pal,
      colors: [...pal.colors, hex],
    });
    this.notify(`Added ${hex.toUpperCase()} to "${pal.name}".`);
    await this.onDataChanged();
  }

  async renameSelectedPalette() {
    const pal = this.palettes.find((p) => p.id === this.selectedPaletteId);
    if (!pal) return;
    const nextName = document.getElementById('sf-pal-rename-input')?.value.trim();
    if (!nextName) {
      this.notify('Palette name cannot be empty.', 'error');
      return;
    }
    await this.storage.savePalette({ ...pal, name: nextName });
    this.notify(`Renamed palette to "${nextName}".`);
    await this.onDataChanged();
  }

  async associateWithAsset() {
    const pal = this.palettes.find((p) => p.id === this.selectedPaletteId);
    const assetId = document.getElementById('sf-pal-bind-asset')?.value;
    const asset = this.assets.find((a) => a.id === assetId);
    if (!pal || !asset) {
      this.notify('Select both a palette and an asset.', 'error');
      return;
    }
    await this.storage.saveAsset({ ...asset, paletteId: pal.id });
    this.notify(`Associated "${pal.name}" with "${asset.name}".`);
    await this.onDataChanged();
  }
}
