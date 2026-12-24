/**
 * DEBUG DUNGEON — Test Case Validation Engine (Phase 04)
 * Executes a Shared Program Representation against all challenge test cases
 * and returns structured pass/fail results, errors, and generated game actions.
 */

import {
  formatErrorFeedback,
  createIncorrectOutputFeedback,
  ERROR_CATEGORIES,
} from './error-handler.js';
import { executeSharedProgram } from './python-interpreter.js';

function deepEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, i) => deepEqual(item, b[i]));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((k) => deepEqual(a[k], b[k]));
  }
  return false;
}

function actionMatches(actual, expected) {
  if (!actual || actual.type !== expected.type) return false;
  if ('power' in expected && actual.power !== expected.power) return false;
  if ('amount' in expected && actual.amount !== expected.amount) return false;
  return true;
}

export function validateProgramAgainstChallenge(program, challenge, { limits = {} } = {}) {
  const testCases = Array.isArray(challenge.testCases) ? challenge.testCases : [];
  const testResults = [];
  const errors = [];
  const allOutputs = [];
  const primaryActions = [];

  let passed = 0;
  let failed = 0;
  let totalInstructions = 0;
  let lastVariables = {};
  let encounteredLimitError = false;
  let encounteredRuntimeError = false;

  testCases.forEach((tc, index) => {
    const label = tc.label || `Test Case ${index + 1}`;
    try {
      const exec = executeSharedProgram(program, {
        inputs: tc.inputs || {},
        context: tc.context || {},
        allowedFunctions: challenge.allowedOperations || null,
        limits,
        invokeFunction: tc.invokeFunction || null,
      });

      totalInstructions += exec.instructionsUsed;
      lastVariables = exec.variables;
      allOutputs.push(...exec.outputs);
      if (index === 0) {
        primaryActions.push(...exec.actions);
      }

      const mismatchReasons = [];

      // 1. Expected printed outputs
      if (Array.isArray(tc.expectedOutput)) {
        if (!deepEqual(exec.outputs, tc.expectedOutput)) {
          mismatchReasons.push(
            createIncorrectOutputFeedback({
              testLabel: label,
              expected: `output ${JSON.stringify(tc.expectedOutput)}`,
              actual: `output ${JSON.stringify(exec.outputs)}`,
              challenge,
            })
          );
        }
      }

      // 2. Expected final variable values
      if (tc.expectedVars && typeof tc.expectedVars === 'object') {
        for (const [varName, expectedVal] of Object.entries(tc.expectedVars)) {
          const actualVal = exec.variables[varName];
          if (!deepEqual(actualVal, expectedVal)) {
            mismatchReasons.push(
              createIncorrectOutputFeedback({
                testLabel: label,
                expected: `${varName} = ${JSON.stringify(expectedVal)}`,
                actual: `${varName} = ${JSON.stringify(actualVal)}`,
                challenge,
              })
            );
          }
        }
      }

      // 3. Expected return value (for function challenges)
      if ('expectedReturn' in tc) {
        if (!deepEqual(exec.returnValue, tc.expectedReturn)) {
          mismatchReasons.push(
            createIncorrectOutputFeedback({
              testLabel: label,
              expected: `return ${JSON.stringify(tc.expectedReturn)}`,
              actual: `return ${JSON.stringify(exec.returnValue)}`,
              challenge,
            })
          );
        }
      }

      // 4. Expected combat/game actions
      if (Array.isArray(tc.expectedActions)) {
        const lenMatch = exec.actions.length === tc.expectedActions.length;
        const allMatch =
          lenMatch && exec.actions.every((act, i) => actionMatches(act, tc.expectedActions[i]));
        if (!allMatch) {
          mismatchReasons.push(
            createIncorrectOutputFeedback({
              testLabel: label,
              expected: `actions ${JSON.stringify(tc.expectedActions)}`,
              actual: `actions ${JSON.stringify(exec.actions.map(({ type, power, amount }) => {
                const slim = { type };
                if (power !== undefined) slim.power = power;
                if (amount !== undefined) slim.amount = amount;
                return slim;
              }))}`,
              challenge,
            })
          );
        }
      }

      if (mismatchReasons.length === 0) {
        passed += 1;
        testResults.push({
          index,
          label,
          passed: true,
          outputs: exec.outputs,
          actions: exec.actions,
          returnValue: exec.returnValue,
          error: null,
        });
      } else {
        failed += 1;
        errors.push(...mismatchReasons);
        testResults.push({
          index,
          label,
          passed: false,
          outputs: exec.outputs,
          actions: exec.actions,
          returnValue: exec.returnValue,
          error: mismatchReasons[0],
        });
      }
    } catch (err) {
      failed += 1;
      const fb = formatErrorFeedback(err, challenge);
      if (fb.category === ERROR_CATEGORIES.EXECUTION_LIMIT) {
        encounteredLimitError = true;
      } else {
        encounteredRuntimeError = true;
      }
      errors.push(fb);
      testResults.push({
        index,
        label,
        passed: false,
        outputs: [],
        actions: [],
        returnValue: undefined,
        error: fb,
      });
    }
  });

  const total = testCases.length;
  const success = total > 0 && passed === total && failed === 0;

  return {
    success,
    passed,
    failed,
    total,
    testResults,
    errors,
    outputs: allOutputs,
    generatedActions: success ? primaryActions : [],
    finalVariables: lastVariables,
    instructionsUsed: totalInstructions,
    executionStatus: encounteredLimitError
      ? 'limit_exceeded'
      : encounteredRuntimeError
        ? 'runtime_error'
        : 'completed',
  };
}
