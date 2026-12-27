/**
 * DEBUG DUNGEON — Interactive Onboarding Tutorial & Contextual Hint UI Controller (Phase 15)
 * Renders the guided spotlight modal, keyboard shortcuts (ArrowLeft/ArrowRight/Escape),
 * contextual first-time hint banner, and Main Menu / Settings Replay hooks.
 */

import { TUTORIAL_STEPS } from './tutorial-steps.js';
import { showToast } from '../ui/toast.js';

export class TutorialController {
  constructor({
    tutorialManager,
    screenManager,
    profileStore,
    saveManager = null,
    settingsManager = null,
    gameState = null,
    eventBus,
  }) {
    this.tutorialManager = tutorialManager;
    this.screenManager = screenManager;
    this.profileStore = profileStore;
    this.saveManager = saveManager;
    this.settingsManager = settingsManager;
    this.gameState = gameState;
    this.eventBus = eventBus;

    this._highlightedEl = null;
    this._returnScreen = 'main-menu';
    this._hintTimer = null;
  }

  init() {
    this._bindControls();
    this._bindContextualTriggers();

    // Auto-launch tutorial once for genuine first-time players
    const profile = this.profileStore?.getProfile?.();
    if (this.tutorialManager.shouldAutoLaunch(profile)) {
      this.openTutorial({ replay: false });
    }
  }

  _bindControls() {
    if (typeof document === 'undefined') return;

    document.getElementById('dd-btn-open-tutorial')?.addEventListener('click', () => {
      this.openTutorial({ replay: true });
    });

    document.getElementById('dd-btn-replay-tutorial')?.addEventListener('click', () => {
      this.openTutorial({ replay: true });
    });

    document.getElementById('dd-tut-next')?.addEventListener('click', () => {
      const prevActive = this.tutorialManager.isActive();
      const res = this.tutorialManager.nextStep();
      if (prevActive && !this.tutorialManager.isActive()) {
        this._finishAndRestore(true);
      } else if (res) {
        this.renderStep();
      }
    });

    document.getElementById('dd-tut-prev')?.addEventListener('click', () => {
      this.tutorialManager.prevStep();
      this.renderStep();
    });

    document.getElementById('dd-tut-skip')?.addEventListener('click', () => {
      this.tutorialManager.skip();
      this._finishAndRestore(false);
    });

    document.getElementById('dd-hint-dismiss')?.addEventListener('click', () => {
      this.hideHintBanner();
    });

    // Keyboard accessibility inside tutorial modal
    document.addEventListener('keydown', (e) => {
      if (!this.tutorialManager.isActive()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.tutorialManager.skip();
        this._finishAndRestore(false);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        document.getElementById('dd-tut-next')?.click();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        document.getElementById('dd-tut-prev')?.click();
      }
    });
  }

  _bindContextualTriggers() {
    if (!this.eventBus) return;

    this.eventBus.on('screen:changed', ({ to }) => {
      if (this.tutorialManager.isActive()) return;
      if (to === 'dungeon') {
        this._maybeShowHint('first-dungeon');
      } else if (to === 'reward') {
        this._maybeShowHint('first-reward');
      } else if (to === 'inventory') {
        this._maybeShowHint('first-inventory');
      }
    });

    this.eventBus.on('combat:started', (snap) => {
      if (this.tutorialManager.isActive()) return;
      if (snap?.monster?.tier === 'boss' || snap?.monster?.tier === 'miniboss') {
        this._maybeShowHint('first-boss');
      } else {
        const mode = this.gameState?.getState?.().selectedCodingMode || 'apprentice';
        this._maybeShowHint(mode === 'apprentice' ? 'first-combat-apprentice' : 'first-combat-veteran');
      }
    });

    this.eventBus.on('combat:updated', (snap) => {
      if (snap?.lastPlayerAction?.type === 'code-failed') {
        this._maybeShowHint('first-code-fail');
      }
    });

    this.eventBus.on('dungeon:special-started', () => {
      this._maybeShowHint('first-special-event');
    });

    this.eventBus.on('tutorial:hint', ({ hint }) => {
      this.showHintBanner(hint);
    });
  }

  _maybeShowHint(hintId) {
    const hint = this.tutorialManager.triggerContextualHint(hintId);
    if (hint) {
      this.saveManager?.saveCurrentSlot?.({ includeActiveRun: true });
    }
  }

  openTutorial({ replay = false } = {}) {
    this.hideHintBanner();
    this._returnScreen = this.screenManager?.getActiveScreen?.() || 'main-menu';
    this.tutorialManager.start({ replay });
    this.renderStep();
  }

  renderStep() {
    if (typeof document === 'undefined') return;
    const overlay = document.getElementById('dd-tutorial-overlay');
    const step = this.tutorialManager.getCurrentStep();
    const state = this.tutorialManager.getState();

    this._clearSpotlight();

    if (!overlay || !step) {
      overlay?.classList.add('hidden');
      return;
    }

    // Preview the relevant screen gently behind the modal
    if (step.screen && this.screenManager && this.screenManager.getActiveScreen() !== step.screen) {
      this.screenManager.navigate(step.screen, { updateHash: false });
    }

    overlay.classList.remove('hidden');

    const badgeEl = document.getElementById('dd-tut-badge');
    const titleEl = document.getElementById('dd-tut-title');
    const bodyEl = document.getElementById('dd-tut-body');
    const tipEl = document.getElementById('dd-tut-tip');
    const actionEl = document.getElementById('dd-tut-action');
    const progressEl = document.getElementById('dd-tut-progress');
    const prevBtn = document.getElementById('dd-tut-prev');
    const nextBtn = document.getElementById('dd-tut-next');

    if (badgeEl) badgeEl.textContent = step.badge;
    if (titleEl) titleEl.textContent = step.title;
    if (bodyEl) bodyEl.textContent = step.body;
    if (tipEl) tipEl.textContent = `TIP: ${step.tip}`;
    if (actionEl) actionEl.textContent = step.actionHint;

    if (progressEl) {
      progressEl.innerHTML = TUTORIAL_STEPS.map((_, idx) => {
        const cls =
          idx < state.stepIndex
            ? 'dd-tutorial-dot dd-tutorial-dot--done'
            : idx === state.stepIndex
              ? 'dd-tutorial-dot dd-tutorial-dot--active'
              : 'dd-tutorial-dot';
        return `<span class="${cls}"></span>`;
      }).join('');
    }

    if (prevBtn) prevBtn.disabled = state.stepIndex === 0;
    if (nextBtn) {
      const isLast = state.stepIndex === TUTORIAL_STEPS.length - 1;
      nextBtn.textContent = isLast ? 'Finish Tutorial' : 'Next Step ->';
    }

    // Apply visual spotlight to target element if visible
    if (step.spotlightSelector) {
      const target = document.querySelector(step.spotlightSelector);
      if (target) {
        target.classList.add('dd-tutorial-spotlight');
        this._highlightedEl = target;
      }
    }

    nextBtn?.focus?.();
  }

  _clearSpotlight() {
    if (this._highlightedEl) {
      this._highlightedEl.classList.remove('dd-tutorial-spotlight');
      this._highlightedEl = null;
    }
  }

  _finishAndRestore(completed) {
    this._clearSpotlight();
    document.getElementById('dd-tutorial-overlay')?.classList.add('hidden');
    if (this.screenManager) {
      this.screenManager.navigate(this._returnScreen || 'main-menu', { updateHash: false });
    }
    this.saveManager?.saveCurrentSlot?.({ includeActiveRun: false });
    showToast(
      completed
        ? 'Tutorial complete! Press Start Run whenever you are ready to enter Floor 1.'
        : 'Tutorial skipped. You can replay it anytime from Main Menu or Settings.'
    );
  }

  showHintBanner(hint) {
    if (typeof document === 'undefined' || !hint) return;
    const banner = document.getElementById('dd-contextual-hint-bar');
    const titleEl = document.getElementById('dd-hint-title');
    const textEl = document.getElementById('dd-hint-text');
    if (!banner || !titleEl || !textEl) return;

    titleEl.textContent = hint.title;
    textEl.textContent = hint.text;
    banner.classList.remove('hidden');

    if (this._hintTimer) clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => this.hideHintBanner(), 11000);
  }

  hideHintBanner() {
    if (this._hintTimer) {
      clearTimeout(this._hintTimer);
      this._hintTimer = null;
    }
    document.getElementById('dd-contextual-hint-bar')?.classList.add('hidden');
  }
}
