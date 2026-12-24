/**
 * DEBUG DUNGEON — Apprentice Visual Block Workspace State Engine (Phase 12)
 * Manages block creation, deletion, snapping into root or nested bodies, drag-and-drop
 * rearrangement, field editing, zoom, selection, and error/execution highlighting.
 */

import { getBlockTemplate } from './block-definitions.js';

let _seq = 0;
function nextBlockId() {
  _seq += 1;
  return `blk-${Date.now().toString(36)}-${_seq}`;
}

export class BlockWorkspace {
  constructor() {
    this.blocks = [];
    this.zoom = 1;
    this.selectedBlockId = null;
    this.highlightedBlockId = null;
    this.errorBlockIds = new Set();
  }

  createBlockInstance(type, propsOverride = {}) {
    const tpl = getBlockTemplate(type);
    if (!tpl) throw new RangeError(`Unknown visual block template "${type}".`);

    const block = {
      id: nextBlockId(),
      type: tpl.type,
      category: tpl.category,
      props: { ...tpl.defaults, ...propsOverride },
    };
    if (tpl.hasBody) block.body = [];
    if (tpl.hasThenElse) {
      block.thenBody = [];
      block.elseBody = [];
    }
    return block;
  }

  _getContainerList(parentId = null, branch = 'body') {
    if (!parentId) return this.blocks;
    const parent = this.findBlock(parentId);
    if (!parent) return null;
    if (branch === 'thenBody' && Array.isArray(parent.thenBody)) return parent.thenBody;
    if (branch === 'elseBody' && Array.isArray(parent.elseBody)) return parent.elseBody;
    if (Array.isArray(parent.body)) return parent.body;
    return null;
  }

  findBlock(blockId, list = this.blocks) {
    for (const blk of list) {
      if (blk.id === blockId) return blk;
      if (Array.isArray(blk.body)) {
        const f = this.findBlock(blockId, blk.body);
        if (f) return f;
      }
      if (Array.isArray(blk.thenBody)) {
        const f = this.findBlock(blockId, blk.thenBody);
        if (f) return f;
      }
      if (Array.isArray(blk.elseBody)) {
        const f = this.findBlock(blockId, blk.elseBody);
        if (f) return f;
      }
    }
    return null;
  }

  _containsDescendant(containerBlock, targetId) {
    if (!containerBlock) return false;
    if (containerBlock.id === targetId) return true;
    for (const childList of [containerBlock.body, containerBlock.thenBody, containerBlock.elseBody]) {
      if (Array.isArray(childList)) {
        for (const child of childList) {
          if (this._containsDescendant(child, targetId)) return true;
        }
      }
    }
    return false;
  }

  _findParentLocation(blockId, list = this.blocks, parentId = null, branch = 'body') {
    for (let i = 0; i < list.length; i += 1) {
      const blk = list[i];
      if (blk.id === blockId) {
        return { list, index: i, parentId, branch };
      }
      if (Array.isArray(blk.body)) {
        const f = this._findParentLocation(blockId, blk.body, blk.id, 'body');
        if (f) return f;
      }
      if (Array.isArray(blk.thenBody)) {
        const f = this._findParentLocation(blockId, blk.thenBody, blk.id, 'thenBody');
        if (f) return f;
      }
      if (Array.isArray(blk.elseBody)) {
        const f = this._findParentLocation(blockId, blk.elseBody, blk.id, 'elseBody');
        if (f) return f;
      }
    }
    return null;
  }

  addBlock(type, { parentId = null, branch = 'body', index = null, props = {} } = {}) {
    const targetList = this._getContainerList(parentId, branch);
    if (!targetList) return null;

    const block = this.createBlockInstance(type, props);
    if (typeof index === 'number' && index >= 0 && index <= targetList.length) {
      targetList.splice(index, 0, block);
    } else {
      targetList.push(block);
    }
    this.selectedBlockId = block.id;
    this.errorBlockIds.clear();
    return block;
  }

  removeBlock(blockId) {
    const loc = this._findParentLocation(blockId);
    if (!loc) return false;
    loc.list.splice(loc.index, 1);
    if (this.selectedBlockId === blockId) this.selectedBlockId = null;
    this.errorBlockIds.delete(blockId);
    return true;
  }

  moveBlock(blockId, { targetParentId = null, targetBranch = 'body', targetIndex = null } = {}) {
    const srcLoc = this._findParentLocation(blockId);
    if (!srcLoc) return false;

    const movingBlock = srcLoc.list[srcLoc.index];
    if (targetParentId && this._containsDescendant(movingBlock, targetParentId)) {
      return false; // Prevent cyclical nesting into own descendant
    }

    const destList = this._getContainerList(targetParentId, targetBranch);
    if (!destList) return false;

    srcLoc.list.splice(srcLoc.index, 1);
    let insertIdx = typeof targetIndex === 'number' ? targetIndex : destList.length;
    if (srcLoc.list === destList && srcLoc.index < insertIdx) {
      insertIdx = Math.max(0, insertIdx - 1);
    }
    insertIdx = Math.max(0, Math.min(destList.length, insertIdx));
    destList.splice(insertIdx, 0, movingBlock);
    this.selectedBlockId = blockId;
    this.errorBlockIds.clear();
    return true;
  }

  moveBlockRelative(blockId, direction = 'up') {
    const loc = this._findParentLocation(blockId);
    if (!loc) return false;
    const nextIdx = direction === 'up' ? loc.index - 1 : loc.index + 1;
    if (nextIdx < 0 || nextIdx >= loc.list.length) return false;
    const [item] = loc.list.splice(loc.index, 1);
    loc.list.splice(nextIdx, 0, item);
    return true;
  }

  updateBlockField(blockId, fieldKey, value) {
    const blk = this.findBlock(blockId);
    if (!blk) return false;
    blk.props[fieldKey] = value;
    this.errorBlockIds.delete(blockId);
    return true;
  }

  setZoom(nextZoom) {
    this.zoom = Number(Math.max(0.75, Math.min(1.25, Number(nextZoom) || 1)).toFixed(2));
    return this.zoom;
  }

  setErrorBlocks(blockIds = []) {
    this.errorBlockIds = new Set(blockIds.filter(Boolean));
  }

  clear() {
    this.blocks = [];
    this.selectedBlockId = null;
    this.highlightedBlockId = null;
    this.errorBlockIds.clear();
  }

  /**
   * Loads an approachable starter template (hat block only — never reveals the solution!).
   */
  resetForChallenge() {
    this.clear();
    this.addBlock('event_start');
  }

  getBlocks() {
    return structuredClone(this.blocks);
  }
}
