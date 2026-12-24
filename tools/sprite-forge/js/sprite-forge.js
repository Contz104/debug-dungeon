/**
 * STARLESS SPRITE FORGE — Main Application Coordinator (Phase 02)
 * Wires IndexedDB persistence, all 7 dashboard sections, live stats, and original sample sprites.
 * Developer: CONTZ104 | Studio: Starless Studio
 */

import {
  renderPixelMatrix,
  DEBUG_DUNGEON_CREST_16X16,
  EMBLEM_PALETTE,
} from '../../../js/core/pixelRenderer.js';
import { showToast } from '../../../js/ui/toast.js';
import { StorageManager, generateId } from './storage-manager.js';
import { generateOriginalSamplePngs } from './image-processor.js';
import { AssetLibraryController } from './asset-library.js';
import { CharacterWorkspaceController } from './character-workspace.js';
import { AnimationEditorController } from './animation-editor.js';
import { SpritePreviewController } from './sprite-preview.js';
import { PaletteManagerController } from './palette-manager.js';
import { ExportManagerController } from './export-manager.js';

const SECTIONS = [
  'dashboard',
  'assets',
  'characters',
  'animations',
  'preview',
  'palettes',
  'exports',
];

async function loadPresets() {
  const res = await fetch('./data/presets.json');
  if (!res.ok) {
    throw new Error(`Failed to load Sprite Forge presets (HTTP ${res.status}).`);
  }
  return res.json();
}

export class SpriteForgeApp {
  constructor() {
    this.storage = new StorageManager();
    this.presets = null;
    this.activeSection = 'dashboard';
  }

  notify(message, level = 'info') {
    const prefix = level === 'error' ? '[ERROR] ' : '';
    showToast(`${prefix}${message}`, { durationMs: level === 'error' ? 4000 : 2600 });
  }

  async init() {
    const emblem = document.getElementById('sf-emblem-canvas');
    if (emblem) {
      renderPixelMatrix(emblem, DEBUG_DUNGEON_CREST_16X16, EMBLEM_PALETTE, 2);
    }

    this.presets = await loadPresets();

    try {
      await this.storage.init();
      await this.seedDefaultPalettesIfEmpty();
    } catch (err) {
      const badge = document.getElementById('sf-storage-badge');
      if (badge) {
        badge.className = 'pixel-badge pixel-badge--crimson';
        badge.textContent = 'STORAGE ERROR';
      }
      this.notify(`IndexedDB failed to initialize: ${err.message}`, 'error');
      return;
    }

    const onDataChanged = () => this.refreshAll();
    const notify = (msg, level) => this.notify(msg, level);

    this.assetLibrary = new AssetLibraryController({
      storage: this.storage,
      presets: this.presets,
      onDataChanged,
      notify,
    });
    this.characterWorkspace = new CharacterWorkspaceController({
      storage: this.storage,
      presets: this.presets,
      onDataChanged,
      notify,
    });
    this.animationEditor = new AnimationEditorController({
      storage: this.storage,
      presets: this.presets,
      onDataChanged,
      notify,
    });
    this.spritePreview = new SpritePreviewController();
    this.paletteManager = new PaletteManagerController({
      storage: this.storage,
      onDataChanged,
      notify,
    });
    this.exportManager = new ExportManagerController({
      storage: this.storage,
      onDataChanged,
      notify,
    });

    this.bindNavigation();
    this.assetLibrary.bindEvents();
    this.characterWorkspace.bindEvents();
    this.animationEditor.bindEvents();
    this.spritePreview.bindEvents();
    this.paletteManager.bindEvents();
    this.exportManager.bindEvents();

    document.getElementById('sf-btn-load-samples')?.addEventListener('click', () => this.loadSampleWorkspace());

    const initialHash = window.location.hash.replace(/^#/, '');
    this.navigate(SECTIONS.includes(initialHash) ? initialHash : 'dashboard');

    await this.refreshAll();
  }

  async seedDefaultPalettesIfEmpty() {
    const existing = await this.storage.getAllPalettes();
    if (existing.length > 0) return;
    for (const pal of this.presets.defaultPalettes || []) {
      await this.storage.savePalette(pal);
    }
  }

  bindNavigation() {
    document.querySelectorAll('[data-sf-nav]').forEach((btn) => {
      btn.addEventListener('click', () => this.navigate(btn.dataset.sfNav));
    });

    document.querySelectorAll('[data-sf-jump]').forEach((btn) => {
      btn.addEventListener('click', () => this.navigate(btn.dataset.sfJump));
    });

    window.addEventListener('hashchange', () => {
      const target = window.location.hash.replace(/^#/, '');
      if (SECTIONS.includes(target) && target !== this.activeSection) {
        this.navigate(target, false);
      }
    });
  }

  navigate(sectionId, updateHash = true) {
    const target = SECTIONS.includes(sectionId) ? sectionId : 'dashboard';
    this.activeSection = target;

    for (const id of SECTIONS) {
      const el = document.getElementById(`sf-view-${id}`);
      if (!el) continue;
      const active = id === target;
      el.classList.toggle('sf-section--active', active);
      el.setAttribute('aria-hidden', String(!active));
    }

    document.querySelectorAll('[data-sf-nav]').forEach((btn) => {
      const active = btn.dataset.sfNav === target;
      btn.classList.toggle('pixel-btn--active', active);
      btn.setAttribute('aria-current', active ? 'page' : 'false');
    });

    if (target !== 'animations') this.animationEditor?.pause();
    if (target !== 'preview') this.spritePreview?.pause();

    if (updateHash && window.location.hash !== `#${target}`) {
      window.history.replaceState(null, '', `#${target}`);
    }
  }

  async refreshAll() {
    const [images, assets, characters, animations, palettes, stats] = await Promise.all([
      this.storage.getAllImages(),
      this.storage.getAllAssets(),
      this.storage.getAllCharacters(),
      this.storage.getAllAnimations(),
      this.storage.getAllPalettes(),
      this.storage.getDashboardStats(),
    ]);

    const imageMap = new Map(images.map((img) => [img.hash, img]));

    this.renderDashboard(stats, imageMap);

    await Promise.all([
      this.assetLibrary.refresh(assets, imageMap),
      this.characterWorkspace.refresh({ characters, assets, palettes, animations, imageMap }),
      this.animationEditor.refresh({ animations, assets, imageMap }),
      this.spritePreview.refresh({ assets, animations, imageMap }),
      this.paletteManager.refresh({ palettes, assets, imageMap }),
      this.exportManager.refresh({ assets, animations, imageMap }),
    ]);
  }

  renderDashboard(stats, imageMap) {
    const setText = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(value);
    };

    setText('sf-stat-assets', stats.totalAssets);
    setText('sf-stat-characters', stats.totalCharacters);
    setText('sf-stat-animations', stats.totalAnimations);
    setText('sf-stat-sheets', stats.totalSpriteSheets);

    const metaEl = document.getElementById('sf-stat-storage-meta');
    if (metaEl) {
      const corrupted = this.storage.getCorruptedRecordCount();
      const note = corrupted > 0 ? ` · Skipped ${corrupted} corrupted record(s)` : '';
      metaEl.textContent = `IndexedDB Store: ${stats.storedUniqueImages} unique deduplicated PNG blob(s) · ${stats.totalPalettes} palette(s)${note}`;
    }

    const recentGrid = document.getElementById('sf-recent-assets');
    if (!recentGrid) return;
    recentGrid.innerHTML = '';

    if (stats.recentAssets.length === 0) {
      recentGrid.innerHTML = `<div class="sf-empty">No imported assets yet. Open Asset Library to import PNGs or click "Load Sample Sprites" above.</div>`;
      return;
    }

    for (const asset of stats.recentAssets) {
      const imgRec = imageMap.get(asset.imageHash);
      const card = document.createElement('article');
      card.className = 'sf-asset-card';

      const thumb = document.createElement('div');
      thumb.className = 'sf-thumb-box dd-pixel-viewport--checker';
      if (imgRec?.dataUrl) {
        const img = document.createElement('img');
        img.src = imgRec.dataUrl;
        img.alt = asset.name;
        thumb.appendChild(img);
      }

      const name = document.createElement('div');
      name.className = 'sf-asset-name';
      name.textContent = asset.name;

      const meta = document.createElement('div');
      meta.className = 'sf-asset-meta';
      meta.textContent = `${asset.width}×${asset.height}px · ${asset.category}`;

      card.append(thumb, name, meta);
      recentGrid.appendChild(card);
    }
  }

  /**
   * Generates original Starless Studio placeholder sprites (Adventurer & Syntax Slime)
   * and populates Assets, Character, and Animation records for immediate testing.
   */
  async loadSampleWorkspace() {
    const samples = await generateOriginalSamplePngs(2);
    const savedByKey = {};

    for (const item of samples) {
      const { record: imgRec } = await this.storage.saveImage({
        dataUrl: item.dataUrl,
        width: item.width,
        height: item.height,
      });

      const asset = await this.storage.saveAsset({
        id: `sample-${item.key}`,
        name: item.name,
        category: item.category,
        imageHash: imgRec.hash,
        width: item.width,
        height: item.height,
        hasTransparency: item.hasTransparency,
        colorCount: item.colorCount,
        alignment: item.alignment,
      });
      savedByKey[item.key] = { asset, imgRec };
    }

    // Create sample Idle & Bounce animations
    const advAnim = await this.storage.saveAnimation({
      id: 'sample-anim-adventurer-idle',
      name: 'Adventurer Idle & Strike',
      type: 'idle',
      direction: 'front',
      fps: 4,
      loop: true,
      frames: [
        { frameId: generateId('frm'), imageHash: savedByKey.adventurerIdle1.imgRec.hash, label: 'Idle 1', width: 32, height: 32 },
        { frameId: generateId('frm'), imageHash: savedByKey.adventurerIdle2.imgRec.hash, label: 'Idle 2', width: 32, height: 32 },
        { frameId: generateId('frm'), imageHash: savedByKey.adventurerAttack.imgRec.hash, label: 'Attack', width: 32, height: 32 },
      ],
    });

    await this.storage.saveAnimation({
      id: 'sample-anim-slime-bounce',
      name: 'Syntax Slime Bounce',
      type: 'idle',
      direction: 'front',
      fps: 5,
      loop: true,
      frames: [
        { frameId: generateId('frm'), imageHash: savedByKey.slimeBounce1.imgRec.hash, label: 'Bounce 1', width: 32, height: 32 },
        { frameId: generateId('frm'), imageHash: savedByKey.slimeBounce2.imgRec.hash, label: 'Squash', width: 32, height: 32 },
        { frameId: generateId('frm'), imageHash: savedByKey.slimeBounce3.imgRec.hash, label: 'Jump', width: 32, height: 32 },
      ],
    });

    // Create sample Character linking Adventurer sprites & animation
    await this.storage.saveCharacter({
      id: 'sample-char-adventurer',
      name: 'Dungeon Adventurer',
      description: 'Original Starless Studio placeholder hero for Phase 02 testing.',
      category: 'player-characters',
      spriteWidth: 32,
      spriteHeight: 32,
      paletteId: 'pal-starless-obsidian-gold',
      directions: {
        front: savedByKey.adventurerIdle1.imgRec.hash,
        back: savedByKey.adventurerIdle2.imgRec.hash,
        left: savedByKey.adventurerIdle1.imgRec.hash,
        right: savedByKey.adventurerAttack.imgRec.hash,
      },
      animationIds: [advAnim.id],
    });

    this.notify('Loaded original Starless Studio sample sprites, character, and animations into IndexedDB.');
    await this.refreshAll();
  }
}

if (typeof document !== 'undefined') {
  const app = new SpriteForgeApp();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => app.init());
  } else {
    app.init();
  }
}
