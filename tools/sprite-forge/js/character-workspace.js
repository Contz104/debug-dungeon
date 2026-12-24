/**
 * STARLESS SPRITE FORGE — Character Workspace Controller
 * Manages character metadata, 4 primary directional sprites (Front/Back/Left/Right),
 * future diagonal expansion slots, palette assignment, and linked animations.
 */

import { processImportedPngFile } from './image-processor.js';
import { generateId } from './storage-manager.js';

export class CharacterWorkspaceController {
  constructor({ storage, presets, onDataChanged, notify }) {
    this.storage = storage;
    this.presets = presets;
    this.onDataChanged = onDataChanged;
    this.notify = notify;

    this.characters = [];
    this.assets = [];
    this.palettes = [];
    this.animations = [];
    this.imageCache = new Map();
    this.selectedCharId = null;
    this.pendingDeleteId = null;
  }

  bindEvents() {
    const catSelect = document.getElementById('sf-char-category');
    if (catSelect) {
      catSelect.innerHTML = this.presets.assetCategories
        .map((c) => `<option value="${c.id}">${c.label}</option>`)
        .join('');
    }

    document.getElementById('sf-btn-new-character')?.addEventListener('click', () => this.createCharacter());
    document.getElementById('sf-btn-save-character')?.addEventListener('click', () => this.saveCurrentCharacter());
  }

  async createCharacter() {
    const created = await this.storage.saveCharacter({
      id: generateId('char'),
      name: `Hero ${this.characters.length + 1}`,
      description: 'Original DEBUG DUNGEON character.',
      category: 'player-characters',
      spriteWidth: 32,
      spriteHeight: 32,
      paletteId: this.palettes[0]?.id || null,
      directions: { front: null, back: null, left: null, right: null },
      animationIds: [],
    });
    this.selectedCharId = created.id;
    this.pendingDeleteId = null;
    this.notify(`Created character "${created.name}".`);
    await this.onDataChanged();
  }

  async refresh({ characters, assets, palettes, animations, imageMap }) {
    this.characters = characters;
    this.assets = assets;
    this.palettes = palettes;
    this.animations = animations;
    this.imageCache = imageMap;

    if (this.selectedCharId && !characters.some((c) => c.id === this.selectedCharId)) {
      this.selectedCharId = characters[0]?.id || null;
    } else if (!this.selectedCharId && characters.length > 0) {
      this.selectedCharId = characters[0].id;
    }

    this.renderList();
    this.renderEditor();
  }

  renderList() {
    const listEl = document.getElementById('sf-char-list');
    if (!listEl) return;

    listEl.innerHTML = '';
    if (this.characters.length === 0) {
      listEl.innerHTML = `<div class="sf-empty">No characters yet. Click "New Character" to create one.</div>`;
      return;
    }

    for (const ch of this.characters) {
      const item = document.createElement('div');
      item.className = `sf-list-item ${ch.id === this.selectedCharId ? 'sf-list-item--active' : ''}`;

      const info = document.createElement('div');
      info.innerHTML = `
        <div class="sf-asset-name">${ch.name}</div>
        <div class="sf-asset-meta">${ch.id} · ${ch.spriteWidth}×${ch.spriteHeight}px · ${ch.animationIds.length} anim(s)</div>
      `;

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'pixel-btn pixel-btn--ghost';
      editBtn.textContent = 'Select';
      editBtn.addEventListener('click', () => {
        this.selectedCharId = ch.id;
        this.pendingDeleteId = null;
        this.renderList();
        this.renderEditor();
      });

      item.append(info, editBtn);
      listEl.appendChild(item);
    }
  }

  renderEditor() {
    const emptyEl = document.getElementById('sf-char-editor-empty');
    const bodyEl = document.getElementById('sf-char-editor-body');
    if (!emptyEl || !bodyEl) return;

    const ch = this.characters.find((c) => c.id === this.selectedCharId);
    if (!ch) {
      emptyEl.classList.remove('hidden');
      bodyEl.classList.add('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    bodyEl.classList.remove('hidden');

    document.getElementById('sf-char-id').value = ch.id;
    document.getElementById('sf-char-name').value = ch.name;
    document.getElementById('sf-char-desc').value = ch.description || '';
    document.getElementById('sf-char-category').value = ch.category;
    document.getElementById('sf-char-width').value = String(ch.spriteWidth);
    document.getElementById('sf-char-height').value = String(ch.spriteHeight);

    const palSelect = document.getElementById('sf-char-palette');
    if (palSelect) {
      palSelect.innerHTML =
        `<option value="">None</option>` +
        this.palettes
          .map((p) => `<option value="${p.id}" ${p.id === ch.paletteId ? 'selected' : ''}>${p.name} (${p.colors.length} colors)</option>`)
          .join('');
    }

    this.renderDirections(ch);
    this.renderAnimationLinks(ch);
    this.renderDeleteArea(ch);
  }

  renderDirections(ch) {
    const grid = document.getElementById('sf-char-directions');
    if (!grid) return;
    grid.innerHTML = '';

    // 4 Active Primary Directions
    for (const dir of this.presets.directions.primary) {
      const hash = ch.directions?.[dir.id] || null;
      const imgRec = hash ? this.imageCache.get(hash) : null;

      const slot = document.createElement('div');
      slot.className = 'sf-direction-slot';

      const header = document.createElement('div');
      header.className = 'sf-asset-name';
      header.textContent = dir.label;

      const preview = document.createElement('div');
      preview.className = 'sf-thumb-box dd-pixel-viewport--checker';
      if (imgRec?.dataUrl) {
        const img = document.createElement('img');
        img.src = imgRec.dataUrl;
        img.alt = `${ch.name} ${dir.label}`;
        preview.appendChild(img);
      } else {
        preview.innerHTML = `<span class="sf-asset-meta">Empty</span>`;
      }

      const fileLabel = document.createElement('label');
      fileLabel.className = 'sf-file-label';
      fileLabel.style.width = '100%';
      fileLabel.textContent = 'Import PNG';

      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png,.png';
      input.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const parsed = await processImportedPngFile(file);
          const { record: savedImg } = await this.storage.saveImage({
            dataUrl: parsed.dataUrl,
            width: parsed.width,
            height: parsed.height,
            byteLength: parsed.byteLength,
          });
          await this.storage.saveCharacter({
            ...ch,
            directions: { ...ch.directions, [dir.id]: savedImg.hash },
          });
          this.notify(`Imported ${dir.label} sprite for "${ch.name}".`);
          await this.onDataChanged();
        } catch (err) {
          this.notify(`Directional PNG import failed: ${err.message}`, 'error');
        }
        e.target.value = '';
      });
      fileLabel.appendChild(input);

      // Assign from Asset Library selector
      const pickSelect = document.createElement('select');
      pickSelect.className = 'pixel-select';
      pickSelect.setAttribute('aria-label', `Assign library asset to ${dir.label}`);
      pickSelect.innerHTML =
        `<option value="">Pick from Library...</option>` +
        this.assets
          .map((a) => `<option value="${a.imageHash}" ${a.imageHash === hash ? 'selected' : ''}>${a.name}</option>`)
          .join('');
      pickSelect.addEventListener('change', async () => {
        const chosenHash = pickSelect.value || null;
        await this.storage.saveCharacter({
          ...ch,
          directions: { ...ch.directions, [dir.id]: chosenHash },
        });
        this.notify(`Updated ${dir.label} sprite for "${ch.name}".`);
        await this.onDataChanged();
      });

      slot.append(header, preview, fileLabel, pickSelect);
      grid.appendChild(slot);
    }

    // 4 Future Diagonal Direction Architecture Slots (schema-ready)
    for (const diag of this.presets.directions.futureDiagonals) {
      const slot = document.createElement('div');
      slot.className = 'sf-direction-slot sf-direction-slot--future';
      slot.innerHTML = `
        <div class="sf-asset-name">${diag.label}</div>
        <span class="pixel-badge">SCHEMA READY · FUTURE</span>
        <p class="sf-asset-meta">Diagonal direction slot reserved in character data model.</p>
      `;
      grid.appendChild(slot);
    }
  }

  renderAnimationLinks(ch) {
    const container = document.getElementById('sf-char-animations');
    if (!container) return;
    container.innerHTML = '';

    if (this.animations.length === 0) {
      container.innerHTML = `<div class="sf-empty">No animations created yet. Create one in the Animation Editor to attach here.</div>`;
      return;
    }

    for (const anim of this.animations) {
      const attached = ch.animationIds.includes(anim.id);
      const row = document.createElement('div');
      row.className = 'sf-list-item';

      const info = document.createElement('div');
      info.innerHTML = `
        <div class="sf-asset-name">${anim.name}</div>
        <div class="sf-asset-meta">${anim.type.toUpperCase()} · ${anim.frames.length} frames · ${anim.fps} FPS</div>
      `;

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = attached ? 'pixel-btn pixel-btn--purple' : 'pixel-btn pixel-btn--ghost';
      toggleBtn.textContent = attached ? 'Attached ✓' : 'Attach';
      toggleBtn.addEventListener('click', async () => {
        const nextIds = attached
          ? ch.animationIds.filter((id) => id !== anim.id)
          : [...ch.animationIds, anim.id];
        await this.storage.saveCharacter({ ...ch, animationIds: nextIds });
        this.notify(attached ? `Detached "${anim.name}".` : `Attached "${anim.name}" to "${ch.name}".`);
        await this.onDataChanged();
      });

      row.append(info, toggleBtn);
      container.appendChild(row);
    }
  }

  renderDeleteArea(ch) {
    const box = document.getElementById('sf-char-delete-area');
    if (!box) return;
    if (this.pendingDeleteId === ch.id) {
      box.innerHTML = `
        <div class="sf-inline-confirm">
          <span class="font-mono" style="font-size: var(--dd-text-xs);">Delete character "${ch.name}"?</span>
          <div class="sf-toolbar">
            <button type="button" class="pixel-btn pixel-btn--danger" id="sf-char-del-yes">Confirm</button>
            <button type="button" class="pixel-btn" id="sf-char-del-no">Cancel</button>
          </div>
        </div>
      `;
      document.getElementById('sf-char-del-yes')?.addEventListener('click', async () => {
        await this.storage.deleteCharacter(ch.id);
        this.pendingDeleteId = null;
        this.notify(`Deleted character "${ch.name}".`);
        await this.onDataChanged();
      });
      document.getElementById('sf-char-del-no')?.addEventListener('click', () => {
        this.pendingDeleteId = null;
        this.renderDeleteArea(ch);
      });
    } else {
      box.innerHTML = `<button type="button" class="pixel-btn pixel-btn--danger" id="sf-char-del-ask">Delete Character</button>`;
      document.getElementById('sf-char-del-ask')?.addEventListener('click', () => {
        this.pendingDeleteId = ch.id;
        this.renderDeleteArea(ch);
      });
    }
  }

  async saveCurrentCharacter() {
    const ch = this.characters.find((c) => c.id === this.selectedCharId);
    if (!ch) return;

    const name = document.getElementById('sf-char-name')?.value.trim();
    if (!name) {
      this.notify('Character name is required.', 'error');
      return;
    }

    await this.storage.saveCharacter({
      ...ch,
      name,
      description: document.getElementById('sf-char-desc')?.value.trim() || '',
      category: document.getElementById('sf-char-category')?.value || ch.category,
      spriteWidth: Math.max(8, Number(document.getElementById('sf-char-width')?.value) || 32),
      spriteHeight: Math.max(8, Number(document.getElementById('sf-char-height')?.value) || 32),
      paletteId: document.getElementById('sf-char-palette')?.value || null,
    });
    this.notify(`Saved character "${name}".`);
    await this.onDataChanged();
  }
}
