/**
 * DEBUG DUNGEON — Save Schema, Versioning, Migration & Integrity Validator (Phase 14)
 * Strictly validates all save structures & imported JSON backups without ever executing imported content.
 */

import { sanitizeProfile } from '../progression/profile-validator.js';

export const SAVE_FORMAT_ID = 'DEBUG_DUNGEON_SAVE';
export const SAVE_FORMAT_VERSION = 2;
export const SAVE_SLOTS_STORAGE_KEY = 'debug_dungeon_save_slots_v2';
export const SAVE_SLOT_IDS = Object.freeze(['slot-1', 'slot-2', 'slot-3']);

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Strips prototype-pollution keys recursively from parsed JSON objects.
 */
export function stripUnsafeKeys(value, depth = 0) {
  if (depth > 12 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 500).map((item) => stripUnsafeKeys(item, depth + 1));
  }
  const clean = {};
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    clean[k] = stripUnsafeKeys(v, depth + 1);
  }
  return clean;
}

export function nonNegNumber(val, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

/**
 * Validates an Active Run checkpoint snapshot before allowing restoration.
 * Rejects incomplete, ended, or corrupted run saves.
 */
export function validateActiveRunSnapshot(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, reason: 'Active run save is missing or malformed.' };
  }
  const run = raw.run;
  if (!run || typeof run !== 'object') {
    return { valid: false, reason: 'Saved run state is missing.' };
  }
  if (run.runStatus !== 'active') {
    return { valid: false, reason: `Cannot continue a run with status "${run.runStatus}".` };
  }
  if (typeof run.runId !== 'string' || !run.runId.trim()) {
    return { valid: false, reason: 'Saved run is missing a valid runId.' };
  }
  if (typeof run.seed !== 'string' || !run.seed.trim()) {
    return { valid: false, reason: 'Saved run is missing a valid dungeon seed.' };
  }
  const floor = Math.floor(Number(run.currentFloor) || 0);
  if (floor < 1) {
    return { valid: false, reason: 'Saved run has an invalid floor number.' };
  }
  const maxHp = Math.floor(Number(run.playerMaxHp) || 0);
  const hp = Math.floor(Number(run.playerHp) || 0);
  if (maxHp < 1 || hp < 1 || hp > maxHp) {
    return { valid: false, reason: 'Saved run has invalid player HP bounds.' };
  }
  if (run.codingMode !== 'apprentice' && run.codingMode !== 'veteran') {
    return { valid: false, reason: 'Saved run has an invalid codingMode.' };
  }
  return { valid: true, reason: null };
}

/**
 * Migrates v1 save payloads up to SAVE_FORMAT_VERSION (2) safely.
 */
export function migrateSavePayload(raw) {
  const cleaned = stripUnsafeKeys(raw);
  if (!cleaned || typeof cleaned !== 'object') {
    return { ok: false, reason: 'Save payload must be a JSON object.' };
  }

  const version = Number(cleaned.saveVersion ?? cleaned.schemaVersion ?? 1);
  if (!Number.isInteger(version) || version < 1) {
    return { ok: false, reason: 'Invalid or missing save version.' };
  }
  if (version > SAVE_FORMAT_VERSION) {
    return {
      ok: false,
      incompatibleVersion: true,
      reason: `Incompatible save version v${version} (this build supports up to v${SAVE_FORMAT_VERSION}).`,
    };
  }

  // Extract slot data (supports both wrapped backup export and raw v1 slot payload)
  const slotData = cleaned.slotData && typeof cleaned.slotData === 'object' ? cleaned.slotData : cleaned;

  if (!slotData.profile || typeof slotData.profile !== 'object') {
    return { ok: false, reason: 'Save data is missing required player profile.' };
  }

  const sanitizedProfile = sanitizeProfile(slotData.profile);
  const activeRunCheck = slotData.activeRun ? validateActiveRunSnapshot(slotData.activeRun) : { valid: false };

  const migrated = {
    saveVersion: SAVE_FORMAT_VERSION,
    lastPlayedAt:
      typeof slotData.lastPlayedAt === 'string' && slotData.lastPlayedAt.trim()
        ? slotData.lastPlayedAt
        : new Date().toISOString(),
    profile: sanitizedProfile,
    skills: slotData.skills && typeof slotData.skills === 'object' ? slotData.skills : null,
    settings: slotData.settings && typeof slotData.settings === 'object' ? slotData.settings : null,
    statistics: slotData.statistics && typeof slotData.statistics === 'object' ? slotData.statistics : null,
    runHistory: Array.isArray(slotData.runHistory) ? slotData.runHistory.slice(0, 50) : [],
    codex: slotData.codex && typeof slotData.codex === 'object' ? slotData.codex : null,
    tutorial: slotData.tutorial && typeof slotData.tutorial === 'object' ? slotData.tutorial : null,
    activeRun: activeRunCheck.valid ? slotData.activeRun : null,
  };

  return { ok: true, migrated, migratedFromVersion: version };
}

/**
 * Validates and parses an imported JSON backup string safely.
 */
export function parseAndValidateBackupJson(jsonString) {
  if (typeof jsonString !== 'string' || !jsonString.trim()) {
    return { ok: false, reason: 'Import file is empty.' };
  }
  if (jsonString.length > 2_000_000) {
    return { ok: false, reason: 'Import file exceeds maximum allowed size (2 MB).' };
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return { ok: false, reason: 'Malformed JSON: unable to parse backup file.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'Backup JSON must contain a root object.' };
  }

  if (parsed.format && parsed.format !== SAVE_FORMAT_ID) {
    return { ok: false, reason: `Unrecognized backup format "${parsed.format}".` };
  }

  return migrateSavePayload(parsed);
}
