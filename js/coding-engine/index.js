/**
 * DEBUG DUNGEON — Coding Challenge Engine Barrel Export (Phase 04)
 */

export { DEFAULT_EXECUTION_BUDGET, ExecutionGuard } from './execution-limits.js';
export {
  ERROR_CATEGORIES,
  CodingEngineError,
  formatErrorFeedback,
  createIncorrectOutputFeedback,
} from './error-handler.js';
export {
  IR_VERSION,
  NODE_TYPES,
  createProgram,
  validateSharedProgram,
  compileBlocksToSharedProgram,
} from './shared-program.js';
export {
  GAME_FUNCTION_NAMES,
  SAFE_BUILTIN_NAMES,
  formatPythonValue,
  createRuntimeFunctions,
} from './game-functions.js';
export { tokenizePython, parsePythonToSharedProgram } from './python-parser.js';
export { executeSharedProgram } from './python-interpreter.js';
export {
  CHALLENGE_PACK_FILES,
  VALID_DIFFICULTIES,
  VALID_CONCEPTS,
  validateChallengeDefinition,
  loadChallengeDatabase,
} from './challenge-loader.js';
export { ChallengeManager } from './challenge-manager.js';
export { validateProgramAgainstChallenge } from './challenge-validator.js';
export { runChallenge } from './challenge-runner.js';
