/**
 * DEBUG DUNGEON — Interactive Tutorial & Contextual Hint Manager (Phase 15)
 * Tracks first-time player onboarding state, skip/replay support, contextual one-time hints,
 * and serializes cleanly into the Phase 14 Save System.
 */

import { TUTORIAL_STEPS, CONTEXTUAL_HINTS } from './tutorial-steps.js';

export function createDefaultTutorialState() {
  return {
    completed: false,
    skipped: false,
    completedAt: null,
    seenHints: [],
  };
}

export class TutorialManager {
  constructor({ eventBus = null, settingsManager = null } = {}) {
    this.eventBus = eventBus;
    this.settingsManager = settingsManager;
    this._state = createDefaultTutorialState();
    this._active = false;
    this._stepIndex = 0;
  }

  getState() {
    return {
      ...this._state,
      seenHints: [...this._state.seenHints],
      active: this._active,
      stepIndex: this._stepIndex,
      totalSteps: TUTORIAL_STEPS.length,
    };
  }

  getCurrentStep() {
    if (!this._active) return null;
    return TUTORIAL_STEPS[this._stepIndex] || null;
  }

  isActive() {
    return this._active;
  }

  /**
   * Returns true ONLY for genuinely new players who haven't completed or skipped
   * the tutorial and have 0 completed runs — never interrupts experienced players.
   */
  shouldAutoLaunch(profile) {
    if (this._state.completed || this._state.skipped) return false;
    const totalRuns = Number(profile?.totalRuns || 0);
    if (totalRuns > 0) return false;
    return true;
  }

  start({ replay = false } = {}) {
    this._active = true;
    this._stepIndex = 0;
    this._emit('tutorial:started', { replay, step: this.getCurrentStep(), index: 0 });
    return this.getCurrentStep();
  }

  nextStep() {
    if (!this._active) return null;
    if (this._stepIndex >= TUTORIAL_STEPS.length - 1) {
      return this.complete();
    }
    this._stepIndex += 1;
    const step = this.getCurrentStep();
    this._emit('tutorial:step', { step, index: this._stepIndex, total: TUTORIAL_STEPS.length });
    return step;
  }

  prevStep() {
    if (!this._active) return null;
    this._stepIndex = Math.max(0, this._stepIndex - 1);
    const step = this.getCurrentStep();
    this._emit('tutorial:step', { step, index: this._stepIndex, total: TUTORIAL_STEPS.length });
    return step;
  }

  skip() {
    this._active = false;
    this._state.skipped = true;
    this._emit('tutorial:skipped', this.getState());
    return this.getState();
  }

  complete() {
    this._active = false;
    this._state.completed = true;
    this._state.skipped = false;
    this._state.completedAt = new Date().toISOString();
    this._emit('tutorial:completed', this.getState());
    return this.getState();
  }

  /**
   * Returns a contextual hint object if it has not been shown before and hints are enabled.
   */
  triggerContextualHint(hintId) {
    const hint = CONTEXTUAL_HINTS[hintId];
    if (!hint) return null;

    const settings = this.settingsManager?.getSettings?.() || {};
    if (settings.contextualHintsEnabled === false) return null;
    if (this._active) return null;
    if (this._state.seenHints.includes(hintId)) return null;

    this._state.seenHints.push(hintId);
    this._emit('tutorial:hint', { hint });
    return hint;
  }

  resetHints() {
    this._state.seenHints = [];
    this._emit('tutorial:updated', this.getState());
  }

  reset() {
    this._state = createDefaultTutorialState();
    this._active = false;
    this._stepIndex = 0;
    this._emit('tutorial:updated', this.getState());
  }

  serialize() {
    return {
      completed: Boolean(this._state.completed),
      skipped: Boolean(this._state.skipped),
      completedAt: this._state.completedAt || null,
      seenHints: [...this._state.seenHints],
    };
  }

  hydrate(raw) {
    const base = createDefaultTutorialState();
    if (raw && typeof raw === 'object') {
      base.completed = Boolean(raw.completed);
      base.skipped = Boolean(raw.skipped);
      base.completedAt = typeof raw.completedAt === 'string' ? raw.completedAt : null;
      base.seenHints = Array.isArray(raw.seenHints)
        ? [...new Set(raw.seenHints.filter((id) => Boolean(CONTEXTUAL_HINTS[id])))]
        : [];
    }
    this._state = base;
    this._active = false;
    this._stepIndex = 0;
    this._emit('tutorial:updated', this.getState());
  }

  _emit(name, payload) {
    if (this.eventBus) this.eventBus.emit(name, payload);
  }
}
