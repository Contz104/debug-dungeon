/**
 * DEBUG DUNGEON — Apprentice Mode Visual Block Editor Barrel Exports (Phase 12)
 */

export {
  BLOCK_CATEGORIES,
  BLOCK_TEMPLATES,
  getBlockTemplate,
  getBlocksByCategory,
} from './block-definitions.js?v=12.1';
export { validateWorkspaceBlocks } from './block-validator.js';
export {
  workspaceBlocksToCompilerBlocks,
  compileWorkspaceBlocks,
} from './block-compiler.js';
export { BlockWorkspace } from './block-workspace.js';
export { VisualEditorController } from './visual-editor-controller.js?v=12.1';
