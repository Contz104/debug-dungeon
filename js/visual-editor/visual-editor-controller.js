/**
 * DEBUG DUNGEON — Apprentice Mode Visual Block Editor UI Controller (Phase 12)
 * Original Scratch-inspired Dark Fantasy Pixel Art drag-and-drop & touch-friendly block editor.
 * Compiles into the exact same Phase 04 Shared Program Representation as Veteran Mode.
 */

import { BLOCK_CATEGORIES, getBlocksByCategory, getBlockTemplate } from './block-definitions.js';
import { BlockWorkspace } from './block-workspace.js';
import { compileWorkspaceBlocks } from './block-compiler.js';

export class VisualEditorController {
  constructor({ rootEl, onChange = null } = {}) {
    this.rootEl = rootEl;
    this.onChange = onChange;
    this.workspace = new BlockWorkspace();
    this.activeCategory = 'combat';
    this.dragPayload = null;
    this.readOnly = false;
  }

  init() {
    if (!this.rootEl) return;
    this.workspace.resetForChallenge();
    this.bindStaticControls();
    this.render();
  }

  bindStaticControls() {
    this.rootEl.querySelectorAll('[data-ve-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCategory = btn.dataset.veCat || 'combat';
        this.renderToolbox();
      });
    });

    this.rootEl.querySelector('#dd-ve-zoom-out')?.addEventListener('click', () => {
      this.workspace.setZoom(this.workspace.zoom - 0.1);
      this.renderWorkspace();
    });

    this.rootEl.querySelector('#dd-ve-zoom-in')?.addEventListener('click', () => {
      this.workspace.setZoom(this.workspace.zoom + 0.1);
      this.renderWorkspace();
    });

    this.rootEl.querySelector('#dd-ve-zoom-reset')?.addEventListener('click', () => {
      this.workspace.setZoom(1);
      this.renderWorkspace();
    });
  }

  setReadOnly(flag) {
    this.readOnly = Boolean(flag);
    this.rootEl?.classList.toggle('dd-ve--locked', this.readOnly);
  }

  clearWorkspace() {
    this.workspace.clear();
    this.renderWorkspace();
    this.onChange?.();
  }

  resetStarter() {
    this.workspace.resetForChallenge();
    this.renderWorkspace();
    this.onChange?.();
  }

  compileCurrentProgram() {
    const res = compileWorkspaceBlocks(this.workspace.getBlocks());
    if (!res.ok) {
      this.workspace.setErrorBlocks(res.errors.map((e) => e.blockId));
    } else {
      this.workspace.setErrorBlocks([]);
    }
    this.renderWorkspace();
    return res;
  }

  render() {
    this.renderToolbox();
    this.renderWorkspace();
  }

  renderToolbox() {
    if (!this.rootEl) return;
    this.rootEl.querySelectorAll('[data-ve-cat]').forEach((btn) => {
      btn.classList.toggle('pixel-btn--active', btn.dataset.veCat === this.activeCategory);
    });

    const paletteEl = this.rootEl.querySelector('#dd-ve-toolbox-list');
    if (!paletteEl) return;
    paletteEl.innerHTML = '';

    const templates = getBlocksByCategory(this.activeCategory);
    for (const tpl of templates) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.draggable = true;
      tile.className = `dd-ve-palette-block dd-ve-cat--${tpl.category}`;
      tile.title = tpl.description;
      tile.innerHTML = `<strong>+ ${tpl.label}</strong><span>${tpl.description}</span>`;

      tile.addEventListener('dragstart', (e) => {
        if (this.readOnly) return;
        this.dragPayload = { mode: 'new', type: tpl.type };
        e.dataTransfer?.setData('text/plain', `new:${tpl.type}`);
      });

      // Touch-friendly click/tap snaps block immediately into selected container or root workspace
      tile.addEventListener('click', () => {
        if (this.readOnly) return;
        const selected = this.workspace.selectedBlockId
          ? this.workspace.findBlock(this.workspace.selectedBlockId)
          : null;
        if (selected && Array.isArray(selected.body)) {
          this.workspace.addBlock(tpl.type, { parentId: selected.id, branch: 'body' });
        } else if (selected && Array.isArray(selected.thenBody)) {
          this.workspace.addBlock(tpl.type, { parentId: selected.id, branch: 'thenBody' });
        } else {
          this.workspace.addBlock(tpl.type);
        }
        this.renderWorkspace();
        this.onChange?.();
      });

      paletteEl.appendChild(tile);
    }
  }

  renderWorkspace() {
    if (!this.rootEl) return;
    const zoomLabel = this.rootEl.querySelector('#dd-ve-zoom-label');
    if (zoomLabel) zoomLabel.textContent = `${Math.round(this.workspace.zoom * 100)}%`;

    const canvasEl = this.rootEl.querySelector('#dd-ve-workspace-canvas');
    if (!canvasEl) return;
    canvasEl.innerHTML = '';

    const stackEl = document.createElement('div');
    stackEl.className = 'dd-ve-stack';
    stackEl.style.transform = `scale(${this.workspace.zoom})`;
    stackEl.style.transformOrigin = 'top left';

    this._attachDropZone(stackEl, null, 'body');

    if (this.workspace.blocks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'dd-empty-state';
      empty.textContent = 'Workspace empty — drag or tap blocks from the 8 categories to build your combat program.';
      stackEl.appendChild(empty);
    } else {
      for (const blk of this.workspace.blocks) {
        stackEl.appendChild(this._renderBlockNode(blk));
      }
    }

    canvasEl.appendChild(stackEl);
  }

  _attachDropZone(zoneEl, parentId, branch) {
    zoneEl.addEventListener('dragover', (e) => {
      if (this.readOnly) return;
      e.preventDefault();
      e.stopPropagation();
      zoneEl.classList.add('dd-ve-drop--over');
    });

    zoneEl.addEventListener('dragleave', (e) => {
      e.stopPropagation();
      zoneEl.classList.remove('dd-ve-drop--over');
    });

    zoneEl.addEventListener('drop', (e) => {
      if (this.readOnly) return;
      e.preventDefault();
      e.stopPropagation();
      zoneEl.classList.remove('dd-ve-drop--over');

      const payload = this.dragPayload;
      this.dragPayload = null;
      if (!payload) return;

      if (payload.mode === 'new') {
        this.workspace.addBlock(payload.type, { parentId, branch });
      } else if (payload.mode === 'move') {
        this.workspace.moveBlock(payload.blockId, { targetParentId: parentId, targetBranch: branch });
      }
      this.renderWorkspace();
      this.onChange?.();
    });
  }

  _renderBlockNode(blk) {
    const tpl = getBlockTemplate(blk.type);
    const el = document.createElement('div');
    const isSelected = this.workspace.selectedBlockId === blk.id;
    const isError = this.workspace.errorBlockIds.has(blk.id);
    el.className = `dd-vblock dd-ve-cat--${blk.category} ${tpl?.isHat ? 'dd-vblock--hat' : ''} ${isSelected ? 'dd-vblock--selected' : ''} ${isError ? 'dd-vblock--error' : ''}`;
    el.draggable = !this.readOnly;

    el.addEventListener('dragstart', (e) => {
      if (this.readOnly) return;
      e.stopPropagation();
      this.dragPayload = { mode: 'move', blockId: blk.id };
      e.dataTransfer?.setData('text/plain', `move:${blk.id}`);
    });

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.workspace.selectedBlockId = blk.id;
      this.renderWorkspace();
    });

    const head = document.createElement('div');
    head.className = 'dd-vblock__head';

    const title = document.createElement('span');
    title.className = 'dd-vblock__label';
    title.textContent = tpl?.label || blk.type;
    head.appendChild(title);

    // Inline editable fields
    if (tpl && tpl.fields.length > 0) {
      const fieldsWrap = document.createElement('div');
      fieldsWrap.className = 'dd-vblock__fields';
      for (const field of tpl.fields) {
        const lbl = document.createElement('span');
        lbl.className = 'dd-vblock__field-lbl';
        lbl.textContent = field.label;

        let ctrl;
        if (field.kind === 'select') {
          ctrl = document.createElement('select');
          ctrl.className = 'dd-vblock__input';
          for (const opt of field.options) {
            const o = document.createElement('option');
            o.value = opt;
            o.textContent = opt;
            if ((blk.props[field.key] ?? '') === opt) o.selected = true;
            ctrl.appendChild(o);
          }
          ctrl.addEventListener('change', (e) => {
            this.workspace.updateBlockField(blk.id, field.key, e.target.value);
            this.onChange?.();
          });
        } else {
          ctrl = document.createElement('input');
          ctrl.type = 'text';
          ctrl.className = 'dd-vblock__input';
          ctrl.placeholder = field.placeholder || '';
          ctrl.value = String(blk.props[field.key] ?? '');
          ctrl.addEventListener('input', (e) => {
            this.workspace.updateBlockField(blk.id, field.key, e.target.value);
            this.onChange?.();
          });
        }
        ctrl.addEventListener('click', (e) => e.stopPropagation());
        ctrl.disabled = this.readOnly;
        fieldsWrap.append(lbl, ctrl);
      }
      head.appendChild(fieldsWrap);
    }

    // Touch-friendly Up / Down / Delete controls
    const controls = document.createElement('div');
    controls.className = 'dd-vblock__controls';
    const makeCtrlBtn = (text, aria, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dd-vblock__ctrl-btn';
      b.textContent = text;
      b.setAttribute('aria-label', aria);
      b.disabled = this.readOnly;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        onClick();
        this.renderWorkspace();
        this.onChange?.();
      });
      return b;
    };
    controls.append(
      makeCtrlBtn('▲', 'Move block up', () => this.workspace.moveBlockRelative(blk.id, 'up')),
      makeCtrlBtn('▼', 'Move block down', () => this.workspace.moveBlockRelative(blk.id, 'down')),
      makeCtrlBtn('×', 'Remove block', () => this.workspace.removeBlock(blk.id))
    );
    head.appendChild(controls);
    el.appendChild(head);

    // Nested DO body container (Loops / Functions)
    if (Array.isArray(blk.body)) {
      const bodyZone = document.createElement('div');
      bodyZone.className = 'dd-vblock__nest';
      bodyZone.innerHTML = '<span class="dd-vblock__nest-lbl">DO</span>';
      this._attachDropZone(bodyZone, blk.id, 'body');
      for (const child of blk.body) {
        bodyZone.appendChild(this._renderBlockNode(child));
      }
      el.appendChild(bodyZone);
    }

    // Nested THEN / ELSE containers (Conditions)
    if (Array.isArray(blk.thenBody)) {
      const thenZone = document.createElement('div');
      thenZone.className = 'dd-vblock__nest';
      thenZone.innerHTML = '<span class="dd-vblock__nest-lbl">THEN</span>';
      this._attachDropZone(thenZone, blk.id, 'thenBody');
      for (const child of blk.thenBody) {
        thenZone.appendChild(this._renderBlockNode(child));
      }
      el.appendChild(thenZone);

      const elseZone = document.createElement('div');
      elseZone.className = 'dd-vblock__nest dd-vblock__nest--else';
      elseZone.innerHTML = '<span class="dd-vblock__nest-lbl">ELSE</span>';
      this._attachDropZone(elseZone, blk.id, 'elseBody');
      for (const child of blk.elseBody || []) {
        elseZone.appendChild(this._renderBlockNode(child));
      }
      el.appendChild(elseZone);
    }

    return el;
  }
}

export { BLOCK_CATEGORIES };
