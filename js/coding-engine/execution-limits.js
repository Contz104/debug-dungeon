/**
 * DEBUG DUNGEON — Execution Limits & Sandbox Guard (Phase 04)
 * Prevents infinite loops, excessive instruction counts, deep recursion, and memory abuse.
 */

import { EXECUTION_LIMITS } from '../core/config.js';
import { CodingEngineError, ERROR_CATEGORIES } from './error-handler.js';

export const DEFAULT_EXECUTION_BUDGET = Object.freeze({
  maxInstructions: EXECUTION_LIMITS.maxInstructions,
  maxLoopIterations: EXECUTION_LIMITS.maxLoopIterations,
  maxCallDepth: EXECUTION_LIMITS.maxCallDepth,
  timeoutMs: EXECUTION_LIMITS.timeoutMs,
  maxOutputLines: 100,
  maxCollectionSize: 256,
});

export class ExecutionGuard {
  constructor(overrides = {}) {
    this.budget = {
      ...DEFAULT_EXECUTION_BUDGET,
      ...overrides,
    };
    this.instructions = 0;
    this.totalLoopIterations = 0;
    this.callDepth = 0;
    this.startedAt = Date.now();
  }

  step(line = null) {
    this.instructions += 1;
    if (this.instructions > this.budget.maxInstructions) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.EXECUTION_LIMIT,
        message: `Instruction limit exceeded (max ${this.budget.maxInstructions} steps).`,
        line,
        hint: 'Check for infinite loops or unnecessary repeated work in your code.',
        explanation: 'Your program executed too many operations and was stopped safely.',
      });
    }

    if (this.instructions % 50 === 0) {
      const elapsed = Date.now() - this.startedAt;
      if (elapsed > this.budget.timeoutMs) {
        throw new CodingEngineError({
          category: ERROR_CATEGORIES.EXECUTION_LIMIT,
          message: `Execution timed out after ${this.budget.timeoutMs}ms.`,
          line,
          hint: 'Make sure every loop moves closer to its stopping condition.',
          explanation: 'Your program took too long to finish and was terminated safely.',
        });
      }
    }
  }

  enterLoopIteration(currentLoopCount, line = null) {
    this.totalLoopIterations += 1;
    if (
      currentLoopCount > this.budget.maxLoopIterations ||
      this.totalLoopIterations > this.budget.maxLoopIterations * 2
    ) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.EXECUTION_LIMIT,
        message: `Loop iteration limit exceeded (max ${this.budget.maxLoopIterations} iterations).`,
        line,
        hint: 'Verify that your while/for loop condition eventually becomes False.',
        explanation: 'A loop ran too many times and was stopped to prevent an infinite loop.',
      });
    }
  }

  enterCall(fnName, line = null) {
    this.callDepth += 1;
    if (this.callDepth > this.budget.maxCallDepth) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.EXECUTION_LIMIT,
        message: `Maximum recursion/call depth exceeded in "${fnName}" (max ${this.budget.maxCallDepth}).`,
        line,
        hint: 'Check recursive functions for a missing base case.',
        explanation: 'Functions called each other too deeply without returning.',
      });
    }
  }

  exitCall() {
    this.callDepth = Math.max(0, this.callDepth - 1);
  }

  checkCollectionSize(size, line = null) {
    if (size > this.budget.maxCollectionSize) {
      throw new CodingEngineError({
        category: ERROR_CATEGORIES.EXECUTION_LIMIT,
        message: `List or range size limit exceeded (max ${this.budget.maxCollectionSize} items).`,
        line,
        hint: 'Keep lists and range() sizes within the challenge requirements.',
        explanation: 'A collection grew beyond the safe sandbox memory limit.',
      });
    }
  }
}
