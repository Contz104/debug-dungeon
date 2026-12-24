/**
 * DEBUG DUNGEON — Challenge Runner & Game Integration Foundation (Phase 04)
 * Orchestrates Apprentice (blocks) OR Veteran (restricted Python text) through the
 * exact same Shared Program Representation, Safe Interpreter, and Test Validator.
 */

import { CODING_MODES } from '../core/config.js';
import { formatErrorFeedback } from './error-handler.js';
import { parsePythonToSharedProgram } from './python-parser.js';
import { compileBlocksToSharedProgram, validateSharedProgram } from './shared-program.js';
import { validateProgramAgainstChallenge } from './challenge-validator.js';

export function runChallenge({
  challenge,
  codingMode = CODING_MODES.VETERAN,
  code = '',
  blocks = null,
  limits = {},
}) {
  if (!challenge || typeof challenge !== 'object') {
    throw new TypeError('runChallenge requires a valid challenge object.');
  }

  let program;
  try {
    if (codingMode === CODING_MODES.APPRENTICE && Array.isArray(blocks)) {
      program = compileBlocksToSharedProgram(blocks);
    } else {
      program = parsePythonToSharedProgram(code);
    }

    const irValidation = validateSharedProgram(program);
    if (!irValidation.valid) {
      throw new Error(irValidation.errors.join(' | '));
    }
  } catch (err) {
    const fb = formatErrorFeedback(err, challenge);
    const total = Array.isArray(challenge.testCases) ? challenge.testCases.length : 0;
    return {
      challengeId: challenge.id,
      codingMode,
      executionStatus: 'syntax_error',
      validationStatus: 'failed',
      success: false,
      passed: 0,
      failed: total,
      total,
      testResults: [],
      executionResults: {
        outputs: [],
        finalVariables: {},
        instructionsUsed: 0,
      },
      errors: [fb],
      feedback: fb,
      generatedGameActions: [],
    };
  }

  const validation = validateProgramAgainstChallenge(program, challenge, { limits });

  return {
    challengeId: challenge.id,
    codingMode,
    executionStatus: validation.executionStatus,
    validationStatus: validation.success ? 'passed' : 'failed',
    success: validation.success,
    passed: validation.passed,
    failed: validation.failed,
    total: validation.total,
    testResults: validation.testResults,
    executionResults: {
      outputs: validation.outputs,
      finalVariables: validation.finalVariables,
      instructionsUsed: validation.instructionsUsed,
    },
    errors: validation.errors,
    feedback: validation.success
      ? {
          category: 'Passed',
          message: `All ${validation.total} test case(s) passed!`,
          explanation: challenge.explanation,
          hint: null,
          canRetry: false,
        }
      : validation.errors[0] || null,
    generatedGameActions: validation.generatedActions,
  };
}
