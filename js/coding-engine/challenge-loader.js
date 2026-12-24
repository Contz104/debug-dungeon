/**
 * DEBUG DUNGEON — Modular Challenge Database Loader (Phase 04)
 * Loads and validates all JSON challenge packs across concepts and difficulties.
 */

export const CHALLENGE_PACK_FILES = Object.freeze([
  'variables.json',
  'operators.json',
  'conditions.json',
  'loops.json',
  'functions.json',
  'arrays.json',
  'strings.json',
  'algorithms.json',
  'expansion-basics.json',
  'expansion-loops-funcs.json',
  'expansion-arrays-combat.json',
  'expansion-problem-advanced.json',
]);

export const VALID_DIFFICULTIES = Object.freeze(['Easy', 'Normal', 'Hard', 'Expert']);

export const VALID_CONCEPTS = Object.freeze([
  'Variables',
  'Data Types',
  'Operators',
  'Conditions',
  'If / Else',
  'Loops',
  'Functions',
  'Arrays',
  'Strings',
  'Basic Algorithms',
  'Basic Logic',
  'Arithmetic',
  'Arrays and Lists',
  'Problem Solving',
  'Combat Logic',
  'Advanced Logic',
]);

const REQUIRED_FIELDS = [
  'id',
  'name',
  'description',
  'concept',
  'difficulty',
  'instructions',
  'starterCode',
  'expectedOutput',
  'testCases',
  'allowedOperations',
  'hint',
  'explanation',
  'solutionReference',
  'requiredGameActions',
];

export function validateChallengeDefinition(ch) {
  const errors = [];
  if (!ch || typeof ch !== 'object' || Array.isArray(ch)) {
    return { valid: false, errors: ['Challenge must be an object.'] };
  }

  for (const field of REQUIRED_FIELDS) {
    if (!(field in ch)) {
      errors.push(`Missing required field "${field}".`);
    }
  }

  if (typeof ch.id !== 'string' || !ch.id.trim()) errors.push('id must be a non-empty string.');
  if (typeof ch.name !== 'string' || !ch.name.trim()) errors.push('name must be a non-empty string.');
  if (!VALID_DIFFICULTIES.includes(ch.difficulty)) {
    errors.push(`difficulty "${ch.difficulty}" must be one of ${VALID_DIFFICULTIES.join(', ')}.`);
  }
  if (!VALID_CONCEPTS.includes(ch.concept)) {
    errors.push(`concept "${ch.concept}" is not in VALID_CONCEPTS.`);
  }
  if (!Array.isArray(ch.testCases) || ch.testCases.length === 0) {
    errors.push('testCases must be a non-empty array.');
  }
  if (!Array.isArray(ch.allowedOperations)) {
    errors.push('allowedOperations must be an array.');
  }
  if (!Array.isArray(ch.requiredGameActions)) {
    errors.push('requiredGameActions must be an array.');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Loads all challenge packs via browser fetch (or an injected custom JSON fetcher for tests).
 */
export async function loadChallengeDatabase({ baseUrl = '../../data/challenges', readJson = null } = {}) {
  const fetcher =
    readJson ||
    (async (file) => {
      const res = await fetch(`${baseUrl.replace(/\/$/, '')}/${file}`);
      if (!res.ok) {
        throw new Error(`Failed to fetch challenge pack "${file}" (HTTP ${res.status}).`);
      }
      return res.json();
    });

  const all = [];
  const seenIds = new Set();

  for (const file of CHALLENGE_PACK_FILES) {
    const pack = await fetcher(file);
    if (!Array.isArray(pack)) {
      throw new Error(`Challenge pack "${file}" must export a JSON array.`);
    }
    for (const challenge of pack) {
      const check = validateChallengeDefinition(challenge);
      if (!check.valid) {
        throw new Error(`Invalid challenge "${challenge?.id || file}": ${check.errors.join(' | ')}`);
      }
      if (seenIds.has(challenge.id)) {
        throw new Error(`Duplicate challenge ID "${challenge.id}" in "${file}".`);
      }
      seenIds.add(challenge.id);
      all.push(challenge);
    }
  }

  return all;
}
