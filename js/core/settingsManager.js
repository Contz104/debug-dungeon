/**
 * DEBUG DUNGEON — Settings Manager (LocalStorage Persistence + Live UI Effects)
 * Categories: Audio, Display, Gameplay, Accessibility.
 */

export const SETTINGS_STORAGE_KEY = 'debug_dungeon_settings_v1';

export const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: 2,
  masterVolume: 80,
  musicVolume: 70,
  sfxVolume: 85,
  muted: false,
  animationsEnabled: true,
  screenShakeEnabled: true,
  reducedMotion: false,
  contextualHintsEnabled: true,
  textSize: 'medium', // 'small' | 'medium' | 'large'
  language: 'en', // 'en' | 'ms'
});

const VALID_TEXT_SIZES = new Set(['small', 'medium', 'large']);
const VALID_LANGUAGES = new Set(['en', 'ms']);

function clampPercent(val, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function sanitizeSettings(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_SETTINGS };
  }
  return {
    schemaVersion: 2,
    masterVolume: clampPercent(raw.masterVolume, DEFAULT_SETTINGS.masterVolume),
    musicVolume: clampPercent(raw.musicVolume, DEFAULT_SETTINGS.musicVolume),
    sfxVolume: clampPercent(raw.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    muted: typeof raw.muted === 'boolean' ? raw.muted : DEFAULT_SETTINGS.muted,
    animationsEnabled:
      typeof raw.animationsEnabled === 'boolean'
        ? raw.animationsEnabled
        : DEFAULT_SETTINGS.animationsEnabled,
    screenShakeEnabled:
      typeof raw.screenShakeEnabled === 'boolean'
        ? raw.screenShakeEnabled
        : DEFAULT_SETTINGS.screenShakeEnabled,
    reducedMotion:
      typeof raw.reducedMotion === 'boolean'
        ? raw.reducedMotion
        : DEFAULT_SETTINGS.reducedMotion,
    contextualHintsEnabled:
      typeof raw.contextualHintsEnabled === 'boolean'
        ? raw.contextualHintsEnabled
        : DEFAULT_SETTINGS.contextualHintsEnabled,
    textSize: VALID_TEXT_SIZES.has(raw.textSize) ? raw.textSize : DEFAULT_SETTINGS.textSize,
    language: VALID_LANGUAGES.has(raw.language) ? raw.language : DEFAULT_SETTINGS.language,
  };
}

export class SettingsManager {
  constructor({ storage = null, eventBus = null } = {}) {
    this._storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    this._eventBus = eventBus;
    this._settings = this.load();
  }

  load() {
    if (!this._storage) return { ...DEFAULT_SETTINGS };
    try {
      const raw = this._storage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw);
      return sanitizeSettings(parsed);
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  getSettings() {
    return { ...this._settings };
  }

  update(partial) {
    this._settings = sanitizeSettings({ ...this._settings, ...partial });
    this._persist();
    this.applyToDocument();
    if (this._eventBus) {
      this._eventBus.emit('settings:changed', this.getSettings());
    }
    return this.getSettings();
  }

  reset() {
    this._settings = { ...DEFAULT_SETTINGS };
    this._persist();
    this.applyToDocument();
    if (this._eventBus) {
      this._eventBus.emit('settings:changed', this.getSettings());
    }
    return this.getSettings();
  }

  _persist() {
    if (!this._storage) return;
    try {
      this._storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this._settings));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  /**
   * Applies Display & Accessibility settings directly to the live DOM.
   */
  applyToDocument(doc = typeof document !== 'undefined' ? document : null) {
    if (!doc || !doc.documentElement) return;
    const root = doc.documentElement;
    const effectiveAnimOff = !this._settings.animationsEnabled || this._settings.reducedMotion;
    root.dataset.textSize = this._settings.textSize;
    root.dataset.animations = effectiveAnimOff ? 'off' : 'on';
    root.dataset.screenShake =
      this._settings.screenShakeEnabled && !this._settings.reducedMotion ? 'on' : 'off';
    root.dataset.reducedMotion = this._settings.reducedMotion ? 'on' : 'off';
    root.dataset.muted = this._settings.muted ? 'on' : 'off';
    root.lang = this._settings.language;
  }
}
