/**
 * DEBUG DUNGEON — Phase 03 UI Controller
 * Connects all 12 screens to GameStateStore, SettingsManager, PlayerProfileStore, ScreenManager, and i18n.
 */

import { CODING_MODES } from '../core/config.js';
import { GAME_SCREENS, AUXILIARY_SCREENS } from '../core/gameState.js';
import { applyTranslations } from '../core/i18n.js';
import { renderPortrait, PORTRAIT_CATALOG } from '../core/pixelPortraits.js';
import { showToast } from './toast.js';

const CODEX_CATEGORIES = Object.freeze({
  monsters: {
    title: 'Monsters',
    phase: 'Phase 07',
    preview: 'Syntax Slime, Logic Goblin, Loop Spider, Array Mimic, Function Wraith, Runtime Demon, Algorithm Beast.',
  },
  bosses: {
    title: 'Bosses (Every 10 Floors)',
    phase: 'Phase 09',
    preview: 'Floor 10 Syntax Overlord, Floor 20 Loop Devourer, Floor 30 Array Colossus, Floor 40 Function Reaper, Floor 50 Algorithm King.',
  },
  items: {
    title: 'Weapons, Armor & Accessories',
    phase: 'Phase 08',
    preview: 'Debugger Blade, Binary Dagger, Compiler Sword, Syntax Armor, Runtime Shield, Null Guardian, Loop Ring, Memory Core.',
  },
  skills: {
    title: 'Combat Skills',
    phase: 'Phase 08',
    preview: 'Basic Attack (unlocked at start), Double Strike, Recursive Slash, Code Breaker, Critical Execution.',
  },
  relics: {
    title: 'Relics',
    phase: 'Phase 08',
    preview: 'Infinite Loop, Broken Compiler, Ancient Algorithm — unique run-defining modifiers.',
  },
  concepts: {
    title: 'Programming Concepts',
    phase: 'Phase 10',
    preview: 'Quick reference for Variables, Operators, Conditions, Loops, Functions, Arrays, Strings, and Algorithms.',
  },
  achievements: {
    title: 'Achievements',
    phase: 'Phase 10',
    preview: 'Permanent milestone records preserved across runs without breaking roguelike fairness.',
  },
});

export class GameController {
  constructor({ eventBus, gameState, settingsManager, profileStore, screenManager }) {
    this.eventBus = eventBus;
    this.gameState = gameState;
    this.settingsManager = settingsManager;
    this.profileStore = profileStore;
    this.screenManager = screenManager;
    this.activeCodexCategory = 'monsters';
  }

  init() {
    // Register all 12 core screens + auxiliary screens (e.g. Phase 11 Skills & Builds) with ScreenManager
    for (const screenId of [...GAME_SCREENS, ...AUXILIARY_SCREENS]) {
      const el = document.getElementById(`screen-${screenId}`);
      const navBtn = document.querySelector(`[data-nav="${screenId}"]`);
      if (el) {
        this.screenManager.register(screenId, el, navBtn);
      }
    }

    // Apply persisted settings immediately to live DOM
    this.settingsManager.applyToDocument();
    applyTranslations(this.settingsManager.getSettings().language);

    this.bindNavigation();
    this.bindModeSelection();
    this.bindProfileControls();
    this.bindSettingsControls();
    this.bindCodexTabs();
    this.bindRunControls();

    // Sync ScreenManager -> GameState
    this.eventBus.on('screen:changed', ({ to }) => {
      if (this.gameState.getState().currentScreen !== to) {
        this.gameState.setScreen(to);
      }
      this.renderHeaderVisibility(to);
    });

    this.gameState.subscribe((state) => {
      this.renderAll(state);
    });

    this.eventBus.on('settings:changed', (settings) => {
      applyTranslations(settings.language);
      this.renderSettingsForm(settings);
    });

    this.screenManager.initFromHash();
    this.renderAll(this.gameState.getState());
    this.renderSettingsForm(this.settingsManager.getSettings());
    this.renderCodexPanel();
  }

  bindNavigation() {
    document.querySelectorAll('[data-navigate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.navigate;
        if (target) {
          this.screenManager.navigate(target);
        }
      });
    });

    window.addEventListener('hashchange', () => this.screenManager.initFromHash());
  }

  bindModeSelection() {
    document.querySelectorAll('[data-select-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.selectMode;
        if (mode !== CODING_MODES.APPRENTICE && mode !== CODING_MODES.VETERAN) return;
        this.gameState.selectCodingMode(mode);
        this.profileStore.update({ preferredCodingMode: mode });
        const label = mode === CODING_MODES.APPRENTICE ? 'Apprentice Mode (Visual Blocks)' : 'Veteran Mode (Python-Style Editor)';
        showToast(`Selected ${label}.`);
      });
    });

    document.getElementById('dd-btn-enter-dungeon')?.addEventListener('click', () => {
      const mode = this.gameState.getState().selectedCodingMode;
      this.gameState.prepareRun(mode);
      this.eventBus.emit('dungeon:request-new-run', { codingMode: mode });
      this.screenManager.navigate('dungeon');
      showToast(`Run started in ${mode.toUpperCase()} mode!`);
    });
  }

  bindProfileControls() {
    document.getElementById('dd-btn-save-profile')?.addEventListener('click', () => {
      const nameInput = document.getElementById('dd-profile-name-input');
      const modeSelect = document.getElementById('dd-profile-mode-select');
      const name = nameInput?.value.trim() || 'Adventurer';
      const preferredCodingMode =
        modeSelect?.value === CODING_MODES.VETERAN ? CODING_MODES.VETERAN : CODING_MODES.APPRENTICE;

      const updated = this.profileStore.update({ name, preferredCodingMode });
      this.gameState.updatePlayerInfo(updated);
      showToast(`Saved profile for "${updated.name}".`);
    });

    document.querySelectorAll('[data-portrait-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const portraitId = btn.dataset.portraitId;
        const updated = this.profileStore.update({ portraitId });
        this.gameState.updatePlayerInfo(updated);
        showToast(`Portrait switched to ${PORTRAIT_CATALOG[portraitId]?.label || portraitId}.`);
      });
    });
  }

  bindSettingsControls() {
    const bindRange = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => {
        this.settingsManager.update({ [key]: Number(el.value) });
      });
    };

    bindRange('dd-set-master-vol', 'masterVolume');
    bindRange('dd-set-music-vol', 'musicVolume');
    bindRange('dd-set-sfx-vol', 'sfxVolume');

    document.getElementById('dd-set-animations')?.addEventListener('change', (e) => {
      this.settingsManager.update({ animationsEnabled: e.target.checked });
      showToast(`Animations ${e.target.checked ? 'enabled' : 'disabled'}.`);
    });

    document.getElementById('dd-set-screen-shake')?.addEventListener('change', (e) => {
      this.settingsManager.update({ screenShakeEnabled: e.target.checked });
      showToast(`Screen shake ${e.target.checked ? 'enabled' : 'disabled'}.`);
    });

    document.getElementById('dd-set-reduced-motion')?.addEventListener('change', (e) => {
      this.settingsManager.update({ reducedMotion: e.target.checked });
      showToast(`Reduced motion ${e.target.checked ? 'enabled' : 'disabled'}.`);
    });

    document.getElementById('dd-set-contextual-hints')?.addEventListener('change', (e) => {
      this.settingsManager.update({ contextualHintsEnabled: e.target.checked });
      showToast(`Contextual hints ${e.target.checked ? 'enabled' : 'disabled'}.`);
    });

    document.getElementById('dd-set-text-size')?.addEventListener('change', (e) => {
      this.settingsManager.update({ textSize: e.target.value });
      showToast(`Text size set to ${e.target.value.toUpperCase()}.`);
    });

    document.getElementById('dd-set-language')?.addEventListener('change', (e) => {
      this.settingsManager.update({ language: e.target.value });
      showToast(e.target.value === 'ms' ? 'Bahasa ditukar ke Bahasa Melayu.' : 'Language set to English.');
    });

    document.getElementById('dd-btn-reset-settings')?.addEventListener('click', () => {
      this.settingsManager.reset();
      showToast('Settings reset to defaults.');
    });
  }

  bindCodexTabs() {
    document.querySelectorAll('[data-codex-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCodexCategory = btn.dataset.codexCat || 'monsters';
        this.renderCodexPanel();
      });
    });
  }

  bindRunControls() {
    document.getElementById('dd-btn-abandon-run')?.addEventListener('click', () => {
      this.gameState.clearRun();
      this.screenManager.navigate('main-menu');
      showToast('Returned to Main Menu.');
    });
  }

  renderHeaderVisibility(screenId) {
    const badge = document.getElementById('dd-header-screen-badge');
    if (badge) {
      badge.textContent = screenId.replace('-', ' ').toUpperCase();
    }
  }

  renderAll(state) {
    const modeLabel =
      state.selectedCodingMode === CODING_MODES.VETERAN ? 'VETERAN (PYTHON)' : 'APPRENTICE (BLOCKS)';

    // Main Menu status strip
    this._setText('dd-menu-player-name', state.player.name);
    this._setText('dd-menu-mode-badge', modeLabel);
    this._setText('dd-menu-highest-floor', `Floor ${state.player.highestFloor}`);

    // Mode Selection card highlighting
    const appCard = document.getElementById('dd-card-apprentice');
    const vetCard = document.getElementById('dd-card-veteran');
    appCard?.classList.toggle('dd-mode-card--selected', state.selectedCodingMode === CODING_MODES.APPRENTICE);
    vetCard?.classList.toggle('dd-mode-card--selected', state.selectedCodingMode === CODING_MODES.VETERAN);
    this._setText('dd-selected-mode-readout', modeLabel);

    // Player Profile screen
    const nameInput = document.getElementById('dd-profile-name-input');
    if (nameInput && document.activeElement !== nameInput) {
      nameInput.value = state.player.name;
    }
    const modeSelect = document.getElementById('dd-profile-mode-select');
    if (modeSelect) modeSelect.value = state.player.preferredCodingMode;

    this._setText('dd-prof-level', `Lv. ${state.player.level}`);
    this._setText('dd-prof-runs', String(state.player.totalRuns));
    this._setText('dd-prof-floor', `Floor ${state.player.highestFloor}`);
    this._setText('dd-prof-mode', modeLabel);
    this._setText(
      'dd-prof-base-stats',
      `HP ${state.playerHp.max} · ATK ${state.playerStats.attack} · DEF ${state.playerStats.defense} · CRIT ${Math.round(state.playerStats.critChance * 100)}%`
    );

    const portraitCanvas = document.getElementById('dd-profile-portrait');
    if (portraitCanvas) {
      renderPortrait(portraitCanvas, state.player.portraitId, 5);
    }
    document.querySelectorAll('[data-portrait-id]').forEach((btn) => {
      btn.classList.toggle('pixel-btn--active', btn.dataset.portraitId === state.player.portraitId);
    });

    // Statistics screen
    this._setText('dd-stat-highest-floor', String(state.player.highestFloor));
    this._setText('dd-stat-total-runs', String(state.player.totalRuns));
    this._setText('dd-stat-pref-mode', modeLabel);

    // Dungeon, Combat, Inventory, Run Summary placeholders (live GameState snapshot)
    this._setText('dd-dungeon-run-id', state.currentRun?.runId || 'NOT STARTED');
    this._setText('dd-dungeon-floor', `Floor ${state.currentFloor || 1}`);
    this._setText('dd-dungeon-mode', modeLabel);
    this._setText('dd-dungeon-status', state.runStatus.toUpperCase());
    this._setText('dd-dungeon-hp', `${state.playerHp.current} / ${state.playerHp.max} HP`);
    this._setText(
      'dd-dungeon-stats',
      `ATK ${state.playerStats.attack} · DEF ${state.playerStats.defense} · CRIT ${Math.round(state.playerStats.critChance * 100)}%`
    );

    this._setText('dd-combat-mode-readout', modeLabel);
    this._setText('dd-combat-hp-readout', `${state.playerHp.current} / ${state.playerHp.max} HP`);

    this._setText('dd-inv-weapon', state.equipment.weapon || 'None');
    this._setText('dd-inv-armor', state.equipment.armor || 'Empty Slot');
    this._setText('dd-inv-accessory', state.equipment.accessory || 'Empty Slot');
    this._setText('dd-inv-skills', state.skills.join(', '));

    this._setText('dd-summary-mode', modeLabel);
    this._setText('dd-summary-floor', `Floor ${state.currentFloor}`);
    this._setText('dd-summary-status', state.runStatus.toUpperCase());
  }

  renderSettingsForm(settings) {
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = String(val);
    };
    const setChecked = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(val);
    };

    setVal('dd-set-master-vol', settings.masterVolume);
    setVal('dd-set-music-vol', settings.musicVolume);
    setVal('dd-set-sfx-vol', settings.sfxVolume);
    this._setText('dd-set-master-val', `${settings.masterVolume}%`);
    this._setText('dd-set-music-val', `${settings.musicVolume}%`);
    this._setText('dd-set-sfx-val', `${settings.sfxVolume}%`);

    setChecked('dd-set-animations', settings.animationsEnabled);
    setChecked('dd-set-screen-shake', settings.screenShakeEnabled);
    setChecked('dd-set-reduced-motion', settings.reducedMotion);
    setChecked('dd-set-contextual-hints', settings.contextualHintsEnabled);
    setChecked('dd-set-muted', settings.muted);
    setVal('dd-set-text-size', settings.textSize);
    setVal('dd-set-language', settings.language);
  }

  renderCodexPanel() {
    const entry = CODEX_CATEGORIES[this.activeCodexCategory] || CODEX_CATEGORIES.monsters;
    this._setText('dd-codex-title', entry.title);
    this._setText('dd-codex-phase', `SCHEDULED: ${entry.phase.toUpperCase()}`);
    this._setText('dd-codex-body', entry.preview);

    document.querySelectorAll('[data-codex-cat]').forEach((btn) => {
      btn.classList.toggle('pixel-btn--active', btn.dataset.codexCat === this.activeCodexCategory);
    });
  }

  _setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }
}
