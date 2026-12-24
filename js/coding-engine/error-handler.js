/**
 * DEBUG DUNGEON — Coding Engine Error & Feedback System (Phase 04)
 * Categorizes syntax, runtime, type, undefined variable, limit, and output errors
 * with learner-friendly guidance that avoids revealing the full solution.
 */

export const ERROR_CATEGORIES = Object.freeze({
  SYNTAX: 'Syntax Error',
  INVALID_OPERATION: 'Invalid Operation',
  UNDEFINED_VARIABLE: 'Undefined Variable',
  TYPE_ERROR: 'Type Error',
  RUNTIME: 'Runtime Error',
  EXECUTION_LIMIT: 'Execution Limit Exceeded',
  INCORRECT_OUTPUT: 'Incorrect Output',
});

export class CodingEngineError extends Error {
  constructor({
    category = ERROR_CATEGORIES.RUNTIME,
    message = 'Execution failed.',
    line = null,
    column = null,
    hint = null,
    explanation = null,
  }) {
    super(message);
    this.name = 'CodingEngineError';
    this.category = category;
    this.line = line;
    this.column = column;
    this.hint = hint;
    this.explanation = explanation || message;
  }
}

export function formatErrorFeedback(error, challenge = null) {
  if (error instanceof CodingEngineError) {
    return {
      category: error.category,
      message: error.message,
      location:
        error.line !== null
          ? { line: error.line, column: error.column ?? 1 }
          : null,
      explanation: error.explanation || error.message,
      hint: error.hint || challenge?.hint || 'Review your logic step by step and try again.',
      canRetry: true,
    };
  }

  return {
    category: ERROR_CATEGORIES.RUNTIME,
    message: error?.message || 'Unexpected runtime error.',
    location: null,
    explanation: 'An unexpected error occurred while running your program.',
    hint: challenge?.hint || 'Check your syntax, variable names, and function calls.',
    canRetry: true,
  };
}

export function createIncorrectOutputFeedback({
  testLabel,
  expected,
  actual,
  challenge = null,
}) {
  return {
    category: ERROR_CATEGORIES.INCORRECT_OUTPUT,
    message: `${testLabel}: output or game actions did not match expected results.`,
    location: null,
    explanation: `Expected ${expected}, but received ${actual}.`,
    hint: challenge?.hint || 'Trace your variables and print intermediate values to find the bug.',
    canRetry: true,
  };
}
