/**
 * STARLESS SPRITE FORGE — Animation Editor Controller
 * Supports Idle/Walk/Run/Attack/Hurt/Defend/Death/Cast/Special animations,
 * multi-PNG frame import, frame reordering/deletion, FPS, Loop/One-Shot, and crisp Canvas playback.
 */

import {
  processImportedPngFile,
  loadImageElement,
  drawPixelPreview,
} from './image-processor.js';
import { generateId } from './storage-manager.js';

export function reorderFrames(frames, fromIndex, toIndex) {
  if (!Array.isArray(frames)) return [];
  if (fromIndex < 0 || fromIndex >= frames.length || toIndex < 0 || toIndex >= frames.length) {
    return frames.slice();
  }
  const copy = frames.slice();
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export class AnimationEditorController {
  constructor({ storage, presets, onDataChanged, notify }) {
    this.storage = storage;
    this.presets = presets;
    this.onDataChanged = onDataChanged;
    this.notify = notify;

    this.animations = [];
    this.assets = [];
    this.imageCache = new Map();
    this.decodedImages = new Map();

    this.selectedAnimId = null;
    this.pendingDeleteId = null;
    this.currentFrameIndex = 0;
    this.isPlaying = false;
    this._rafId = null;
    this._lastTimestamp = 0;
    this._accumulatorMs = 0;
  }

  bindEvents() {
    const typeSelect = document.getElementById('sf-anim-new-type');
    const editTypeSelect = document.getElementById('sf-anim-edit-type');
    const dirSelect = document.getElementById('sf-anim-edit-direction');

    const typeOptions = this.presets.animationTypes
      .map((t) => `<option value="${t.id}">${t.label}</option>`)
      .join('');
    if (typeSelect) typeSelect.innerHTML = typeOptions;
    if (editTypeSelect) editTypeSelect.innerHTML = typeOptions;

    if (dirSelect) {
      const allDirs = [
        ...this.presets.directions.primary,
        ...this.presets.directions.futureDiagonals,
      ];
      dirSelect.innerHTML = allDirs
        .map((d) => `<option value="${d.id}">${d.label}</option>`)
        .join('');
    }

    document.getElementById('sf-btn-add-anim')?.addEventListener('click', () => this.createAnimation());
    document.getElementById('sf-btn-save-anim-meta')?.addEventListener('click', () => this.saveAnimationSettings());

    document.getElementById('sf-anim-import-frames')?.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length === 0) return;
      await this.importFrames(files);
      e.target.value = '';
    });

    document.getElementById('sf-btn-add-frame-from-lib')?.addEventListener('click', () => this.addFrameFromLibrary());

    document.getElementById('sf-anim-play')?.addEventListener('click', () => this.play());
    document.getElementById('sf-anim-pause')?.addEventListener('click', () => this.pause());
    document.getElementById('sf-anim-stop')?.addEventListener('click', () => this.stop());
    document.getElementById('sf-anim-prev')?.addEventListener('click', () => this.stepFrame(-1));
    document.getElementById('sf-anim-next')?.addEventListener('click', () => this.stepFrame(1));

    document.getElementById('sf-anim-fps-input')?.addEventListener('input', (e) => {
      const val = document.getElementById('sf-anim-fps-label');
      if (val) val.textContent = `${e.target.value} FPS`;
    });
  }

  getSelectedAnimation() {
    return this.animations.find((a) => a.id === this.selectedAnimId) || null;
  }

  async createAnimation() {
    const type = document.getElementById('sf-anim-new-type')?.value || 'idle';
    const preset = this.presets.animationTypes.find((t) => t.id === type) || {
      label: 'Idle',
      defaultFps: 8,
      defaultLoop: true,
    };
    const nameInput = document.getElementById('sf-anim-new-name');
    const name = nameInput?.value.trim() || `${preset.label} ${this.animations.length + 1}`;

    const created = await this.storage.saveAnimation({
      id: generateId('anim'),
      name,
      type,
      direction: 'front',
      fps: preset.defaultFps,
      loop: preset.defaultLoop,
      frames: [],
    });

    if (nameInput) nameInput.value = '';
    this.selectedAnimId = created.id;
    this.currentFrameIndex = 0;
    this.stop();
    this.notify(`Created animation "${created.name}".`);
    await this.onDataChanged();
  }

  async saveAnimationSettings() {
    const anim = this.getSelectedAnimation();
    if (!anim) return;

    const name = document.getElementById('sf-anim-edit-name')?.value.trim();
    if (!name) {
      this.notify('Animation name cannot be empty.', 'error');
      return;
    }

    const type = document.getElementById('sf-anim-edit-type')?.value || anim.type;
    const direction = document.getElementById('sf-anim-edit-direction')?.value || anim.direction;
    const fps = Math.max(1, Math.min(60, Number(document.getElementById('sf-anim-fps-input')?.value) || 8));
    const loop = document.getElementById('sf-anim-loop-select')?.value === 'true';

    await this.storage.saveAnimation({
      ...anim,
      name,
      type,
      direction,
      fps,
      loop,
    });
    this.notify(`Saved animation "${name}" (${fps} FPS, ${loop ? 'Loop' : 'One-Shot'}).`);
    await this.onDataChanged();
  }

  async importFrames(files) {
    const anim = this.getSelectedAnimation();
    if (!anim) {
      this.notify('Create or select an animation first.', 'error');
      return;
    }

    const newFrames = [];
    for (const file of files) {
      try {
        const parsed = await processImportedPngFile(file);
        const { record: savedImg } = await this.storage.saveImage({
          dataUrl: parsed.dataUrl,
          width: parsed.width,
          height: parsed.height,
          byteLength: parsed.byteLength,
        });
        newFrames.push({
          frameId: generateId('frm'),
          imageHash: savedImg.hash,
          label: parsed.name,
          width: parsed.width,
          height: parsed.height,
        });
      } catch (err) {
        this.notify(`Frame import error: ${err.message}`, 'error');
      }
    }

    if (newFrames.length > 0) {
      await this.storage.saveAnimation({
        ...anim,
        frames: [...anim.frames, ...newFrames],
      });
      this.notify(`Added ${newFrames.length} frame(s) to "${anim.name}".`);
      await this.onDataChanged();
    }
  }

  async addFrameFromLibrary() {
    const anim = this.getSelectedAnimation();
    const assetId = document.getElementById('sf-anim-lib-pick')?.value;
    const asset = this.assets.find((a) => a.id === assetId);
    if (!anim || !asset) {
      this.notify('Select an animation and a library asset first.', 'error');
      return;
    }

    const nextFrames = [
      ...anim.frames,
      {
        frameId: generateId('frm'),
        imageHash: asset.imageHash,
        label: asset.name,
        width: asset.width,
        height: asset.height,
      },
    ];
    await this.storage.saveAnimation({ ...anim, frames: nextFrames });
    this.notify(`Added "${asset.name}" to "${anim.name}".`);
    await this.onDataChanged();
  }

  async refresh({ animations, assets, imageMap }) {
    this.animations = animations;
    this.assets = assets;
    this.imageCache = imageMap;

    if (this.selectedAnimId && !animations.some((a) => a.id === this.selectedAnimId)) {
      this.selectedAnimId = animations[0]?.id || null;
      this.stop();
    } else if (!this.selectedAnimId && animations.length > 0) {
      this.selectedAnimId = animations[0].id;
    }

    const libPick = document.getElementById('sf-anim-lib-pick');
    if (libPick) {
      libPick.innerHTML = assets.length
        ? assets.map((a) => `<option value="${a.id}">${a.name} (${a.width}×${a.height})</option>`).join('')
        : `<option value="">No library assets</option>`;
    }

    this.renderAnimationList();
    await this.renderEditor();
  }

  renderAnimationList() {
    const list = document.getElementById('sf-anim-list');
    if (!list) return;
    list.innerHTML = '';

    if (this.animations.length === 0) {
      list.innerHTML = `<div class="sf-empty">No animations yet. Create one above.</div>`;
      return;
    }

    for (const anim of this.animations) {
      const item = document.createElement('div');
      item.className = `sf-list-item ${anim.id === this.selectedAnimId ? 'sf-list-item--active' : ''}`;

      const info = document.createElement('div');
      info.innerHTML = `
        <div class="sf-asset-name">${anim.name}</div>
        <div class="sf-asset-meta">${anim.type.toUpperCase()} · ${anim.frames.length} frames · ${anim.fps} FPS · ${anim.loop ? 'Loop' : 'One-Shot'}</div>
      `;

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'pixel-btn pixel-btn--ghost';
      openBtn.textContent = 'Edit';
      openBtn.addEventListener('click', async () => {
        this.selectedAnimId = anim.id;
        this.pendingDeleteId = null;
        this.currentFrameIndex = 0;
        this.stop();
        this.renderAnimationList();
        await this.renderEditor();
      });

      item.append(info, openBtn);
      list.appendChild(item);
    }
  }

  async renderEditor() {
    const emptyEl = document.getElementById('sf-anim-editor-empty');
    const bodyEl = document.getElementById('sf-anim-editor-body');
    if (!emptyEl || !bodyEl) return;

    const anim = this.getSelectedAnimation();
    if (!anim) {
      emptyEl.classList.remove('hidden');
      bodyEl.classList.add('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    bodyEl.classList.remove('hidden');

    if (this.currentFrameIndex >= anim.frames.length) {
      this.currentFrameIndex = Math.max(0, anim.frames.length - 1);
    }

    document.getElementById('sf-anim-edit-name').value = anim.name;
    document.getElementById('sf-anim-edit-type').value = anim.type;
    document.getElementById('sf-anim-edit-direction').value = anim.direction || 'front';
    document.getElementById('sf-anim-fps-input').value = String(anim.fps);
    document.getElementById('sf-anim-fps-label').textContent = `${anim.fps} FPS`;
    document.getElementById('sf-anim-loop-select').value = String(Boolean(anim.loop));

    await this.preloadAnimationFrames(anim);
    this.renderFrameStrip(anim);
    this.renderCurrentCanvasFrame(anim);
    this.renderDeleteArea(anim);
  }

  async preloadAnimationFrames(anim) {
    for (const frame of anim.frames) {
      if (this.decodedImages.has(frame.imageHash)) continue;
      const imgRec = this.imageCache.get(frame.imageHash);
      if (imgRec?.dataUrl) {
        try {
          const img = await loadImageElement(imgRec.dataUrl);
          this.decodedImages.set(frame.imageHash, img);
        } catch {
          // Skip broken frame gracefully
        }
      }
    }
  }

  renderFrameStrip(anim) {
    const strip = document.getElementById('sf-anim-frame-strip');
    if (!strip) return;
    strip.innerHTML = '';

    if (anim.frames.length === 0) {
      strip.innerHTML = `<div class="sf-empty">No frames yet. Import multiple PNGs or add sprites from your Asset Library.</div>`;
      return;
    }

    anim.frames.forEach((frame, index) => {
      const imgRec = this.imageCache.get(frame.imageHash);
      const card = document.createElement('div');
      card.className = `sf-frame-card ${index === this.currentFrameIndex ? 'sf-frame-card--active' : ''}`;

      const head = document.createElement('div');
      head.className = 'sf-asset-meta';
      head.textContent = `#${index + 1} · ${frame.label || 'Frame'}`;

      const thumb = document.createElement('div');
      thumb.className = 'sf-thumb-box dd-pixel-viewport--checker';
      thumb.style.height = '76px';
      thumb.style.cursor = 'pointer';
      if (imgRec?.dataUrl) {
        const img = document.createElement('img');
        img.src = imgRec.dataUrl;
        img.alt = `Frame ${index + 1}`;
        thumb.appendChild(img);
      }
      thumb.addEventListener('click', () => {
        this.currentFrameIndex = index;
        this.pause();
        this.renderFrameStrip(anim);
        this.renderCurrentCanvasFrame(anim);
      });

      const actions = document.createElement('div');
      actions.className = 'sf-frame-card__actions';

      const leftBtn = document.createElement('button');
      leftBtn.type = 'button';
      leftBtn.className = 'pixel-btn';
      leftBtn.textContent = '◀';
      leftBtn.disabled = index === 0;
      leftBtn.setAttribute('aria-label', `Move frame ${index + 1} left`);
      leftBtn.addEventListener('click', async () => {
        const updated = reorderFrames(anim.frames, index, index - 1);
        this.currentFrameIndex = index - 1;
        await this.storage.saveAnimation({ ...anim, frames: updated });
        await this.onDataChanged();
      });

      const rightBtn = document.createElement('button');
      rightBtn.type = 'button';
      rightBtn.className = 'pixel-btn';
      rightBtn.textContent = '▶';
      rightBtn.disabled = index === anim.frames.length - 1;
      rightBtn.setAttribute('aria-label', `Move frame ${index + 1} right`);
      rightBtn.addEventListener('click', async () => {
        const updated = reorderFrames(anim.frames, index, index + 1);
        this.currentFrameIndex = index + 1;
        await this.storage.saveAnimation({ ...anim, frames: updated });
        await this.onDataChanged();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'pixel-btn pixel-btn--danger';
      delBtn.textContent = '×';
      delBtn.setAttribute('aria-label', `Delete frame ${index + 1}`);
      delBtn.addEventListener('click', async () => {
        const updated = anim.frames.filter((_, i) => i !== index);
        await this.storage.saveAnimation({ ...anim, frames: updated });
        this.notify(`Removed frame #${index + 1} from "${anim.name}".`);
        await this.onDataChanged();
      });

      actions.append(leftBtn, rightBtn, delBtn);
      card.append(head, thumb, actions);
      strip.appendChild(card);
    });
  }

  renderCurrentCanvasFrame(anim) {
    const canvas = document.getElementById('sf-anim-canvas');
    const counter = document.getElementById('sf-anim-frame-counter');
    if (!canvas) return;

    const total = anim.frames.length;
    if (counter) {
      counter.textContent = total > 0 ? `Frame ${this.currentFrameIndex + 1} / ${total}` : 'Frame 0 / 0';
    }

    if (total === 0) {
      canvas.width = 160;
      canvas.height = 160;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 160, 160);
      return;
    }

    const frame = anim.frames[this.currentFrameIndex];
    const img = this.decodedImages.get(frame.imageHash);
    if (!img) return;

    const maxDim = Math.max(img.width, img.height, 1);
    const zoom = Math.max(2, Math.min(8, Math.floor(192 / maxDim)));
    drawPixelPreview(canvas, img, zoom);
  }

  renderDeleteArea(anim) {
    const box = document.getElementById('sf-anim-delete-area');
    if (!box) return;
    if (this.pendingDeleteId === anim.id) {
      box.innerHTML = `
        <div class="sf-inline-confirm">
          <span class="font-mono" style="font-size: var(--dd-text-xs);">Delete animation "${anim.name}"?</span>
          <div class="sf-toolbar">
            <button type="button" class="pixel-btn pixel-btn--danger" id="sf-anim-del-yes">Confirm</button>
            <button type="button" class="pixel-btn" id="sf-anim-del-no">Cancel</button>
          </div>
        </div>
      `;
      document.getElementById('sf-anim-del-yes')?.addEventListener('click', async () => {
        this.stop();
        await this.storage.deleteAnimation(anim.id);
        this.pendingDeleteId = null;
        this.notify(`Deleted animation "${anim.name}".`);
        await this.onDataChanged();
      });
      document.getElementById('sf-anim-del-no')?.addEventListener('click', () => {
        this.pendingDeleteId = null;
        this.renderDeleteArea(anim);
      });
    } else {
      box.innerHTML = `<button type="button" class="pixel-btn pixel-btn--danger" id="sf-anim-del-ask">Delete Animation</button>`;
      document.getElementById('sf-anim-del-ask')?.addEventListener('click', () => {
        this.pendingDeleteId = anim.id;
        this.renderDeleteArea(anim);
      });
    }
  }

  play() {
    const anim = this.getSelectedAnimation();
    if (!anim || anim.frames.length === 0) return;
    if (this.isPlaying) return;

    this.isPlaying = true;
    this._lastTimestamp = performance.now();
    this._accumulatorMs = 0;

    const tick = (now) => {
      if (!this.isPlaying) return;
      const active = this.getSelectedAnimation();
      if (!active || active.frames.length === 0) {
        this.stop();
        return;
      }

      const delta = now - this._lastTimestamp;
      this._lastTimestamp = now;
      this._accumulatorMs += delta;

      const frameDuration = 1000 / Math.max(1, active.fps);
      if (this._accumulatorMs >= frameDuration) {
        this._accumulatorMs %= frameDuration;
        if (this.currentFrameIndex + 1 < active.frames.length) {
          this.currentFrameIndex += 1;
        } else if (active.loop) {
          this.currentFrameIndex = 0;
        } else {
          this.pause();
          return;
        }
        this.renderCurrentCanvasFrame(active);
        this.renderFrameStrip(active);
      }

      this._rafId = requestAnimationFrame(tick);
    };

    this._rafId = requestAnimationFrame(tick);
  }

  pause() {
    this.isPlaying = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  stop() {
    this.pause();
    this.currentFrameIndex = 0;
    const anim = this.getSelectedAnimation();
    if (anim) {
      this.renderCurrentCanvasFrame(anim);
      this.renderFrameStrip(anim);
    }
  }

  stepFrame(delta) {
    const anim = this.getSelectedAnimation();
    if (!anim || anim.frames.length === 0) return;
    this.pause();
    const len = anim.frames.length;
    this.currentFrameIndex = (this.currentFrameIndex + delta + len) % len;
    this.renderCurrentCanvasFrame(anim);
    this.renderFrameStrip(anim);
  }
}
