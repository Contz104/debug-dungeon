/**
 * DEBUG DUNGEON — Audio UI & EventBus Controller (Phase 15)
 * Wires AudioManager to user gesture unlock, single delegated UI click SFX,
 * screen/combat/boss/event/reward/progression BGM & SFX transitions, and header Mute button.
 */

export class AudioController {
  constructor({ audioManager, eventBus, settingsManager, combatController = null }) {
    this.audioManager = audioManager;
    this.eventBus = eventBus;
    this.settingsManager = settingsManager;
    this.combatController = combatController;
    this._initialized = false;
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;

    this._bindGestureUnlock();
    this._bindDelegatedUiSfx();
    this._bindSettingsAndMuteControls();
    this._bindEventBusAudioCues();

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        this.audioManager.handleVisibilityChange(document.hidden);
      });
    }

    this.renderMuteState();
  }

  _bindGestureUnlock() {
    if (typeof window === 'undefined') return;
    const unlock = () => {
      this.audioManager.unlockFromUserGesture();
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }

  _bindDelegatedUiSfx() {
    if (typeof document === 'undefined') return;

    // Single delegated listener — prevents duplicate listeners and memory leaks
    document.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button, .dd-ve-palette-btn, .dd-ve-cat-btn');
      if (!btn || btn.disabled) return;
      this.audioManager.unlockFromUserGesture();
      if (btn.id === 'dd-btn-header-mute' || btn.id === 'dd-btn-test-audio') return;
      if (btn.dataset.nav || btn.dataset.navigate) {
        this.audioManager.playSfx('nav');
      } else {
        this.audioManager.playSfx('button');
      }
    });

    // Subtle throttled key sound inside Veteran code editor
    document.addEventListener('keydown', (e) => {
      if (e.target?.id === 'dd-combat-code' && e.key && e.key.length === 1) {
        this.audioManager.playSfx('editor-key');
      }
    });
  }

  _bindSettingsAndMuteControls() {
    if (typeof document === 'undefined') return;

    document.getElementById('dd-btn-header-mute')?.addEventListener('click', () => {
      this.audioManager.unlockFromUserGesture();
      const muted = this.audioManager.toggleMute();
      this.renderMuteState();
      if (!muted) {
        this.audioManager.playSfx('button');
      }
    });

    document.getElementById('dd-set-muted')?.addEventListener('change', (e) => {
      this.settingsManager.update({ muted: e.target.checked });
      this.audioManager.syncVolumes();
      this.renderMuteState();
    });

    document.getElementById('dd-btn-test-audio')?.addEventListener('click', () => {
      this.audioManager.unlockFromUserGesture();
      this.audioManager.playSfx('reward');
    });

    this.eventBus.on('settings:changed', () => {
      this.audioManager.syncVolumes();
      this.renderMuteState();
    });
  }

  _bindEventBusAudioCues() {
    this.eventBus.on('screen:changed', ({ to }) => {
      switch (to) {
        case 'main-menu':
        case 'mode-selection':
        case 'player-profile':
        case 'statistics':
        case 'codex':
        case 'settings':
        case 'credits':
        case 'skills':
          this.audioManager.setMusicContext('main-menu');
          break;
        case 'dungeon':
        case 'inventory':
          this.audioManager.setMusicContext('dungeon');
          break;
        case 'reward':
          this.audioManager.setMusicContext('event');
          break;
        case 'run-summary':
          this.audioManager.setMusicContext('defeat');
          break;
        default:
          break;
      }
    });

    this.eventBus.on('combat:started', (snap) => {
      const tier = snap?.monster?.tier || 'normal';
      if (tier === 'boss') {
        this.audioManager.setMusicContext('boss');
        this.audioManager.playSfx('boss-intro');
      } else if (tier === 'elite' || tier === 'miniboss') {
        this.audioManager.setMusicContext('elite');
        this.audioManager.playSfx('boss-intro');
      } else {
        this.audioManager.setMusicContext('combat');
      }
    });

    this.eventBus.on('combat:updated', (snap) => {
      const pAct = snap?.lastPlayerAction;
      if (pAct) {
        if (pAct.type === 'code-failed') {
          this.audioManager.playSfx('code-fail');
        } else if (pAct.type === 'heal') {
          this.audioManager.playSfx('heal');
        } else if (pAct.type === 'defend') {
          this.audioManager.playSfx('defend');
        } else if (pAct.isCrit) {
          this.audioManager.playSfx('player-crit');
        } else if (pAct.damage > 0) {
          this.audioManager.playSfx('player-attack');
        } else {
          this.audioManager.playSfx('code-success');
        }
      }

      const mAct = snap?.lastMonsterAction;
      if (mAct && mAct.damage > 0) {
        setTimeout(() => this.audioManager.playSfx('take-damage'), 140);
      } else if (mAct && mAct.type === 'defend') {
        setTimeout(() => this.audioManager.playSfx('defend'), 120);
      }
    });

    this.eventBus.on('combat:phase-changed', () => {
      this.audioManager.playSfx('boss-intro');
    });

    this.eventBus.on('combat:ended', (snap) => {
      if (snap?.result?.outcome === 'victory') {
        this.audioManager.setMusicContext('victory');
        this.audioManager.playSfx('victory');
      } else {
        this.audioManager.setMusicContext('defeat');
        this.audioManager.playSfx('defeat');
      }
    });

    this.eventBus.on('rewards:generated', () => {
      this.audioManager.playSfx('reward');
    });

    this.eventBus.on('rewards:claimed', (payload) => {
      if (payload?.option?.kind === 'relic') {
        this.audioManager.playSfx('relic-trigger');
      } else {
        this.audioManager.playSfx('item-collect');
      }
    });

    this.eventBus.on('inventory:updated', () => {
      this.audioManager.playSfx('item-collect');
    });

    this.eventBus.on('progression:level-up', () => {
      this.audioManager.playSfx('level-up');
    });

    this.eventBus.on('dungeon:special-resolved', () => {
      this.audioManager.setMusicContext('event');
      this.audioManager.playSfx('reward');
    });

    this.eventBus.on('tutorial:step', () => {
      this.audioManager.playSfx('tutorial-step');
    });
  }

  renderMuteState() {
    if (typeof document === 'undefined') return;
    const muted = this.audioManager.isMuted();
    const btn = document.getElementById('dd-btn-header-mute');
    if (btn) {
      btn.textContent = muted ? 'AUDIO: OFF' : 'AUDIO: ON';
      btn.setAttribute('aria-pressed', String(muted));
      btn.classList.toggle('pixel-btn--danger', muted);
    }
    const chk = document.getElementById('dd-set-muted');
    if (chk) chk.checked = Boolean(this.settingsManager?.getSettings?.().muted);
  }
}
