/**
 * STARLESS SPRITE FORGE — Sprite Preview Studio Controller
 * Crisp nearest-neighbor preview for single sprites, animations, playback speed,
 * Transparent/Dark/Light backgrounds, Zoom 1x–16x, frame scrubbing, and sprite-sheet grid preview.
 */

import {
  loadImageElement,
  drawPixelPreview,
  assembleSpriteSheet,
} from './image-processor.js';

export class SpritePreviewController {
  constructor() {
    this.assets = [];
    this.animations = [];
    this.imageCache = new Map();
    this.decodedImages = new Map();

    this.mode = 'animation'; // 'sprite' | 'animation'
    this.selectedSourceId = null;
    this.background = 'checker'; // 'checker' | 'dark' | 'light'
    this.zoom = 6;
    this.speedMultiplier = 1;
    this.gridColumns = 4;

    this.currentFrameIndex = 0;
    this.isPlaying = false;
    this._rafId = null;
    this._lastTs = 0;
    this._accMs = 0;
  }

  bindEvents() {
    document.getElementById('sf-prev-mode')?.addEventListener('change', (e) => {
      this.mode = e.target.value;
      this.stop();
      this.populateSourceSelect();
      this.renderAll();
    });

    document.getElementById('sf-prev-source')?.addEventListener('change', (e) => {
      this.selectedSourceId = e.target.value;
      this.currentFrameIndex = 0;
      this.stop();
      this.renderAll();
    });

    document.querySelectorAll('[data-prev-bg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.background = btn.dataset.prevBg;
        this.updateViewportBackground();
      });
    });

    document.querySelectorAll('[data-prev-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.zoom = Number(btn.dataset.prevZoom) || 6;
        this.updateZoomButtons();
        this.renderMainCanvas();
      });
    });

    document.getElementById('sf-prev-speed')?.addEventListener('change', (e) => {
      this.speedMultiplier = Number(e.target.value) || 1;
    });

    document.getElementById('sf-prev-grid-cols')?.addEventListener('change', (e) => {
      this.gridColumns = Math.max(1, Math.min(12, Number(e.target.value) || 4));
      this.renderSheetGridPreview();
    });

    document.getElementById('sf-prev-play')?.addEventListener('click', () => this.play());
    document.getElementById('sf-prev-pause')?.addEventListener('click', () => this.pause());
    document.getElementById('sf-prev-prev-frame')?.addEventListener('click', () => this.step(-1));
    document.getElementById('sf-prev-next-frame')?.addEventListener('click', () => this.step(1));
    document.getElementById('sf-prev-scrubber')?.addEventListener('input', (e) => {
      this.pause();
      this.currentFrameIndex = Number(e.target.value) || 0;
      this.renderMainCanvas();
    });
  }

  async refresh({ assets, animations, imageMap }) {
    this.assets = assets;
    this.animations = animations;
    this.imageCache = imageMap;

    // Default to sprite mode if no animations have frames yet
    if (this.mode === 'animation' && !animations.some((a) => a.frames.length > 0) && assets.length > 0) {
      this.mode = 'sprite';
      const modeEl = document.getElementById('sf-prev-mode');
      if (modeEl) modeEl.value = 'sprite';
    }

    this.populateSourceSelect();
    this.updateViewportBackground();
    this.updateZoomButtons();
    await this.renderAll();
  }

  populateSourceSelect() {
    const select = document.getElementById('sf-prev-source');
    if (!select) return;

    const list = this.mode === 'animation' ? this.animations : this.assets;
    if (list.length === 0) {
      select.innerHTML = `<option value="">No ${this.mode}s available</option>`;
      this.selectedSourceId = null;
      return;
    }

    if (!list.some((item) => item.id === this.selectedSourceId)) {
      this.selectedSourceId = list[0].id;
    }

    select.innerHTML = list
      .map((item) => {
        const suffix = this.mode === 'animation'
          ? `${item.frames.length}f · ${item.fps}fps`
          : `${item.width}×${item.height}px`;
        return `<option value="${item.id}" ${item.id === this.selectedSourceId ? 'selected' : ''}>${item.name} (${suffix})</option>`;
      })
      .join('');
  }

  updateViewportBackground() {
    const cls = `dd-pixel-viewport--${this.background}`;
    for (const id of ['sf-prev-stage', 'sf-prev-sheet-stage']) {
      const el = document.getElementById(id);
      if (!el) continue;
      el.classList.remove('dd-pixel-viewport--checker', 'dd-pixel-viewport--dark', 'dd-pixel-viewport--light');
      el.classList.add(cls);
    }

    document.querySelectorAll('[data-prev-bg]').forEach((btn) => {
      btn.classList.toggle('pixel-btn--active', btn.dataset.prevBg === this.background);
    });
  }

  updateZoomButtons() {
    document.querySelectorAll('[data-prev-zoom]').forEach((btn) => {
      btn.classList.toggle('pixel-btn--active', Number(btn.dataset.prevZoom) === this.zoom);
    });
    const label = document.getElementById('sf-prev-zoom-label');
    if (label) label.textContent = `${this.zoom}x NEAREST`;
  }

  async getImageForHash(hash) {
    if (!hash) return null;
    if (this.decodedImages.has(hash)) return this.decodedImages.get(hash);
    const rec = this.imageCache.get(hash);
    if (!rec?.dataUrl) return null;
    const img = await loadImageElement(rec.dataUrl);
    this.decodedImages.set(hash, img);
    return img;
  }

  async renderAll() {
    await this.renderMainCanvas();
    await this.renderSheetGridPreview();
  }

  async renderMainCanvas() {
    const canvas = document.getElementById('sf-prev-canvas');
    const infoEl = document.getElementById('sf-prev-frame-info');
    const scrubber = document.getElementById('sf-prev-scrubber');
    if (!canvas) return;

    if (this.mode === 'sprite') {
      const asset = this.assets.find((a) => a.id === this.selectedSourceId);
      if (!asset) {
        canvas.width = 160;
        canvas.height = 120;
        canvas.getContext('2d').clearRect(0, 0, 160, 120);
        if (infoEl) infoEl.textContent = 'No sprite selected';
        return;
      }
      const img = await this.getImageForHash(asset.imageHash);
      if (img) drawPixelPreview(canvas, img, this.zoom);
      if (infoEl) infoEl.textContent = `Sprite: ${asset.name} (${asset.width}×${asset.height}px @ ${this.zoom}x)`;
      if (scrubber) {
        scrubber.max = '0';
        scrubber.value = '0';
      }
      return;
    }

    const anim = this.animations.find((a) => a.id === this.selectedSourceId);
    if (!anim || anim.frames.length === 0) {
      canvas.width = 160;
      canvas.height = 120;
      canvas.getContext('2d').clearRect(0, 0, 160, 120);
      if (infoEl) infoEl.textContent = 'Selected animation has 0 frames';
      return;
    }

    if (this.currentFrameIndex >= anim.frames.length) {
      this.currentFrameIndex = 0;
    }

    const frame = anim.frames[this.currentFrameIndex];
    const img = await this.getImageForHash(frame.imageHash);
    if (img) drawPixelPreview(canvas, img, this.zoom);
    if (infoEl) {
      const effFps = (anim.fps * this.speedMultiplier).toFixed(1);
      infoEl.textContent = `Frame ${this.currentFrameIndex + 1} / ${anim.frames.length} · ${effFps} FPS (${this.speedMultiplier}x)`;
    }
    if (scrubber) {
      scrubber.max = String(Math.max(0, anim.frames.length - 1));
      scrubber.value = String(this.currentFrameIndex);
    }
  }

  async renderSheetGridPreview() {
    const canvas = document.getElementById('sf-prev-sheet-canvas');
    const info = document.getElementById('sf-prev-sheet-info');
    if (!canvas) return;

    let hashes = [];
    if (this.mode === 'animation') {
      const anim = this.animations.find((a) => a.id === this.selectedSourceId);
      hashes = anim ? anim.frames.map((f) => f.imageHash) : [];
    } else {
      hashes = this.assets.map((a) => a.imageHash);
    }

    const imgs = [];
    for (const h of hashes) {
      const img = await this.getImageForHash(h);
      if (img) imgs.push(img);
    }

    if (imgs.length === 0) {
      canvas.width = 200;
      canvas.height = 100;
      canvas.getContext('2d').clearRect(0, 0, 200, 100);
      if (info) info.textContent = 'No frames to assemble into grid preview.';
      return;
    }

    const fw = Math.max(...imgs.map((i) => i.width));
    const fh = Math.max(...imgs.map((i) => i.height));
    const sheet = assembleSpriteSheet(imgs, fw, fh, this.gridColumns);
    const scale = Math.max(1, Math.min(4, Math.floor(420 / Math.max(sheet.width, 1))));

    canvas.width = sheet.width * scale;
    canvas.height = sheet.height * scale;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(sheet.canvas, 0, 0, canvas.width, canvas.height);

    // Subtle pixel cell grid lines
    ctx.strokeStyle = 'rgba(200, 164, 93, 0.45)';
    ctx.lineWidth = 1;
    for (let c = 1; c < sheet.columns; c += 1) {
      const x = c * fw * scale + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let r = 1; r < sheet.rows; r += 1) {
      const y = r * fh * scale + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    if (info) {
      info.textContent = `${imgs.length} cells · ${sheet.columns} cols × ${sheet.rows} rows · Cell ${fw}×${fh}px · Sheet ${sheet.width}×${sheet.height}px`;
    }
  }

  play() {
    if (this.mode !== 'animation') return;
    const anim = this.animations.find((a) => a.id === this.selectedSourceId);
    if (!anim || anim.frames.length === 0 || this.isPlaying) return;

    this.isPlaying = true;
    this._lastTs = performance.now();
    this._accMs = 0;

    const stepLoop = async (now) => {
      if (!this.isPlaying) return;
      const active = this.animations.find((a) => a.id === this.selectedSourceId);
      if (!active || active.frames.length === 0) {
        this.stop();
        return;
      }

      const delta = now - this._lastTs;
      this._lastTs = now;
      this._accMs += delta;

      const interval = 1000 / Math.max(0.5, active.fps * this.speedMultiplier);
      if (this._accMs >= interval) {
        this._accMs %= interval;
        if (this.currentFrameIndex + 1 < active.frames.length) {
          this.currentFrameIndex += 1;
        } else if (active.loop) {
          this.currentFrameIndex = 0;
        } else {
          this.pause();
          return;
        }
        await this.renderMainCanvas();
      }
      this._rafId = requestAnimationFrame(stepLoop);
    };

    this._rafId = requestAnimationFrame(stepLoop);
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
  }

  step(delta) {
    if (this.mode !== 'animation') return;
    const anim = this.animations.find((a) => a.id === this.selectedSourceId);
    if (!anim || anim.frames.length === 0) return;
    this.pause();
    const n = anim.frames.length;
    this.currentFrameIndex = (this.currentFrameIndex + delta + n) % n;
    this.renderMainCanvas();
  }
}
