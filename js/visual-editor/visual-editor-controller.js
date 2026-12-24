/**
 * DEBUG DUNGEON — Apprentice Mode Visual Block Editor UI Controller (Phase 12)
 * Beginner-friendly Scratch-inspired UX with original Starless Studio Dark Fantasy Pixel Puzzle blocks:
 * - Solid jewel-tone color-coded puzzle blocks with interlocking notches & C-shaped wrap mouths
 * - Natural-language block sentences with inline pill inputs & quick-pick value suggestions
 * - Explicit Active Snap Target selection (click Main / THEN / ELSE / DO slot, then tap any block!)
 * - Full HTML5 drag-and-drop AND touch-friendly one-tap snapping
 */

import { BLOCK_CATEGORIES, getBlocksByCategory, getBlockTemplate } from './block-definitions.js?v=12.1';
import { BlockWorkspace } from './block-workspace.js';
import { compileWorkspaceBlocks } from './block-compiler.js';

export class VisualEditorController {
  constructor({ rootEl, onChange = null } = {}) {
    this.rootEl = rootEl;
    this.onChange = onChange;
    this.workspace = new BlockWorkspace();
    this.activeCategory = 'combat';
    this.activeTarget = { parentId: null, branch: 'body', label: 'Main Script' };
    this.dragPayload = null;
    this.readOnly = false;
  }

  init() {
    if (!this.rootEl) return;
    this.workspace.resetForChallenge();
    this._resetActiveTarget();
    this.bindStaticControls();
    this.render();
  }

  _resetActiveTarget() {
    this.activeTarget = { parentId: null, branch: 'body', label: 'Main Script' };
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
    this._resetActiveTarget();
    this.renderWorkspace();
    this.onChange?.();
  }

  resetStarter() {
    this.workspace.resetForChallenge();
    this._resetActiveTarget();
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
      btn.classList.toggle('dd-ve-catbtn--active', btn.dataset.veCat === this.activeCategory);
    });

    const paletteEl = this.rootEl.querySelector('#dd-ve-toolbox-list');
    if (!paletteEl) return;
    paletteEl.innerHTML = '';

    const templates = getBlocksByCategory(this.activeCategory);
    for (const tpl of templates) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.draggable = true;
      tile.className = `dd-ve-palette-pill dd-ve-solid--${tpl.category} ${tpl.isHat ? 'dd-ve-palette-pill--hat' : ''} ${tpl.hasBody || tpl.hasThenElse ? 'dd-ve-palette-pill--c' : ''}`;
      tile.title = tpl.description;
      tile.innerHTML = `<span class="dd-ve-palette-pill__text">${tpl.previewText || tpl.label}</span><span class="dd-ve-palette-pill__add">+</span>`;

      tile.addEventListener('dragstart', (e) => {
        if (this.readOnly) return;
        this.dragPayload = { mode: 'new', type: tpl.type };
        e.dataTransfer?.setData('text/plain', `new:${tpl.type}`);
      });

      // One-tap snaps directly into the currently highlighted snap target (Main / THEN / ELSE / DO)!
      tile.addEventListener('click', () => {
        if (this.readOnly) return;
        // Validate target container still exists
        if (this.activeTarget.parentId && !this.workspace.findBlock(this.activeTarget.parentId)) {
          this._resetActiveTarget();
        }
        const added = this.workspace.addBlock(tpl.type, {
          parentId: tpl.isHat ? null : this.activeTarget.parentId,
          branch: tpl.isHat ? 'body' : this.activeTarget.branch,
        });
        // If user just snapped a C-block (IF / REPEAT / WHILE / DEFINE), auto-focus its inner slot!
        if (added) {
          if (Array.isArray(added.thenBody)) {
            this.activeTarget = { parentId: added.id, branch: 'thenBody', label: 'inside IF (THEN)' };
          } else if (Array.isArray(added.body)) {
            this.activeTarget = { parentId: added.id, branch: 'body', label: `inside ${tpl.label.toUpperCase()}` };
          }
        }
        this.renderWorkspace();
        this.onChange?.();
      });

      paletteEl.appendChild(tile);
    }
  }

  renderWorkspace() {
    if (!this.rootEl) return;
    if (this.activeTarget.parentId && !this.workspace.findBlock(this.activeTarget.parentId)) {
      this._resetActiveTarget();
    }

    const zoomLabel = this.rootEl.querySelector('#dd-ve-zoom-label');
    if (zoomLabel) zoomLabel.textContent = `${Math.round(this.workspace.zoom * 100)}%`;

    const targetBadge = this.rootEl.querySelector('#dd-ve-target-badge');
    if (targetBadge) {
      targetBadge.textContent = `SNAPPING INTO: ${this.activeTarget.label.toUpperCase()}`;
    }

    const canvasEl = this.rootEl.querySelector('#dd-ve-workspace-canvas');
    if (!canvasEl) return;
    canvasEl.innerHTML = '';

    const stackEl = document.createElement('div');
    const isRootTarget = this.activeTarget.parentId === null;
    stackEl.className = `dd-ve-stack ${isRootTarget ? 'dd-ve-zone--targeted' : ''}`;
    stackEl.style.transform = `scale(${this.workspace.zoom})`;
    stackEl.style.transformOrigin = 'top left';

    stackEl.addEventListener('click', (e) => {
      if (e.target === stackEl) {
        this._resetActiveTarget();
        this.renderWorkspace();
      }
    });

    this._attachDropZone(stackEl, null, 'body');

    if (this.workspace.blocks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'dd-empty-state';
      empty.textContent = 'Tap or drag colorful blocks from the left to build your solution!';
      stackEl.appendChild(empty);
    } else {
      for (const blk of this.workspace.blocks) {
        stackEl.appendChild(this._renderBlockNode(blk));
      }
      // Subtle clickable footer to snap back onto main script easily
      const mainSnapBtn = document.createElement('button');
      mainSnapBtn.type = 'button';
      mainSnapBtn.className = `dd-ve-snap-slot ${isRootTarget ? 'dd-ve-snap-slot--active' : ''}`;
      mainSnapBtn.textContent = isRootTarget
        ? '★ Tap any block on the left to snap here (Main Script)'
        : '+ Click here to snap next blocks onto Main Script';
      mainSnapBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._resetActiveTarget();
        this.renderWorkspace();
      });
      stackEl.appendChild(mainSnapBtn);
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

  _renderInlineSentence(blk, tpl) {
    const line = document.createElement('div');
    line.className = 'dd-vblock__sentence';

    const parts = tpl?.parts || [{ text: tpl?.label || blk.type }];
    for (const part of parts) {
      if (part.text) {
        const span = document.createElement('span');
        span.className = 'dd-vblock__word';
        span.textContent = part.text;
        line.appendChild(span);
        continue;
      }

      const field = tpl.fields.find((f) => f.key === part.field);
      if (!field) continue;

      let ctrl;
      if (field.kind === 'select') {
        ctrl = document.createElement('select');
        ctrl.className = 'dd-vblock__pill dd-vblock__pill--select';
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
        ctrl.className = 'dd-vblock__pill';
        ctrl.placeholder = field.placeholder || '';
        ctrl.value = String(blk.props[field.key] ?? '');
        if (field.width) ctrl.style.width = field.width;
        if (field.suggestExpr) ctrl.setAttribute('list', 'dd-ve-expr-suggestions');
        ctrl.addEventListener('input', (e) => {
          this.workspace.updateBlockField(blk.id, field.key, e.target.value);
          this.onChange?.();
        });
      }
      ctrl.addEventListener('click', (e) => e.stopPropagation());
      ctrl.disabled = this.readOnly;
      line.appendChild(ctrl);
    }

    return line;
  }

  _renderBlockNode(blk) {
    const tpl = getBlockTemplate(blk.type);
    const el = document.createElement('div');
    const isError = this.workspace.errorBlockIds.has(blk.id);
    const isCBlock = Boolean(tpl?.hasBody || tpl?.hasThenElse);

    el.className = [
      'dd-vblock',
      `dd-ve-solid--${blk.category}`,
      tpl?.isHat ? 'dd-vblock--hat' : 'dd-vblock--stackable',
      isCBlock ? 'dd-vblock--cblock' : '',
      isError ? 'dd-vblock--error' : '',
    ]
      .filter(Boolean)
      .join(' ');
    el.draggable = !this.readOnly && !tpl?.isHat;

    if (!tpl?.isHat) {
      el.addEventListener('dragstart', (e) => {
        if (this.readOnly) return;
        e.stopPropagation();
        this.dragPayload = { mode: 'move', blockId: blk.id };
        e.dataTransfer?.setData('text/plain', `move:${blk.id}`);
      });
    }

    const head = document.createElement('div');
    head.className = 'dd-vblock__head';
    head.appendChild(this._renderInlineSentence(blk, tpl));

    // Compact controls (omit rearrange buttons on root Hat block to keep it clean like Scratch)
    if (!tpl?.isHat) {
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
    }

    el.appendChild(head);

    const makeMouth = (branchKey, labelText, children) => {
      const isTargeted =
        this.activeTarget.parentId === blk.id && this.activeTarget.branch === branchKey;
      const mouth = document.createElement('div');
      mouth.className = `dd-vblock__mouth ${isTargeted ? 'dd-vblock__mouth--active' : ''}`;
      this._attachDropZone(mouth, blk.id, branchKey);

      mouth.addEventListener('click', (e) => {
        e.stopPropagation();
        this.activeTarget = { parentId: blk.id, branch: branchKey, label: labelText };
        this.renderWorkspace();
      });

      if (children.length === 0) {
        const hint = document.createElement('div');
        hint.className = 'dd-vblock__mouth-hint';
        hint.textContent = isTargeted
          ? `★ Tap any block on the left to snap ${labelText}`
          : `+ Click or drop blocks ${labelText}`;
        mouth.appendChild(hint);
      } else {
        for (const child of children) {
          mouth.appendChild(this._renderBlockNode(child));
        }
        const addMore = document.createElement('div');
        addMore.className = 'dd-vblock__mouth-hint';
        addMore.textContent = isTargeted ? `★ Snapping ${labelText}` : `+ Click to add more ${labelText}`;
        mouth.appendChild(addMore);
      }
      return mouth;
    };

    // C-Block Mouth for Loops / Functions
    if (Array.isArray(blk.body)) {
      el.appendChild(makeMouth('body', `inside ${tpl.label.toUpperCase()}`, blk.body));
      const foot = document.createElement('div');
      foot.className = 'dd-vblock__cfoot';
      foot.textContent = blk.type === 'repeat' || blk.type === 'while' ? '↻ end loop' : 'end';
      el.appendChild(foot);
    }

    // Dual C-Block Mouth for IF / ELSE
    if (Array.isArray(blk.thenBody)) {
      el.appendChild(makeMouth('thenBody', 'inside THEN', blk.thenBody));

      const elseBar = document.createElement('div');
      elseBar.className = 'dd-vblock__midbar';
      elseBar.textContent = 'else';
      el.appendChild(elseBar);

      el.appendChild(makeMouth('elseBody', 'inside ELSE', blk.elseBody || []));

      const foot = document.createElement('div');
      foot.className = 'dd-vblock__cfoot';
      foot.textContent = 'end if';
      el.appendChild(foot);
    }

    return el;
  }
}

export { BLOCK_CATEGORIES };
