/**
 * DEBUG DUNGEON — Centralized Web Audio Engine (Phase 15)
 * Handles original BGM sequencing, throttled SFX synthesis, browser autoplay unlocking,
 * volume/mute persistence via SettingsManager, and tab-visibility power saving.
 */

import { BGM_TRACKS, midiToFreq } from './bgm-tracks.js';
import { SFX_DEFINITIONS } from './sfx-library.js';

export const MAX_CONCURRENT_SFX = 6;

export class AudioManager {
  constructor({ settingsManager = null, eventBus = null, audioContextFactory = null } = {}) {
    this.settingsManager = settingsManager;
    this.eventBus = eventBus;
    this._audioContextFactory = audioContextFactory;

    this._ctx = null;
    this._masterGain = null;
    this._musicGain = null;
    this._sfxGain = null;

    this._unlocked = false;
    this._currentTrackId = null;
    this._desiredTrackId = 'main-menu';
    this._bgmTimer = null;
    this._bgmStepIndex = 0;
    this._pausedByVisibility = false;

    this._lastSfxTime = new Map();
    this._activeSfxVoices = 0;
  }

  getAudioSettings() {
    const s = this.settingsManager?.getSettings?.() || {};
    return {
      masterVolume: typeof s.masterVolume === 'number' ? s.masterVolume : 80,
      musicVolume: typeof s.musicVolume === 'number' ? s.musicVolume : 70,
      sfxVolume: typeof s.sfxVolume === 'number' ? s.sfxVolume : 85,
      muted: Boolean(s.muted),
    };
  }

  isMuted() {
    const s = this.getAudioSettings();
    return s.muted || s.masterVolume <= 0;
  }

  isUnlocked() {
    return this._unlocked;
  }

  getCurrentTrack() {
    return this._currentTrackId;
  }

  getDesiredTrack() {
    return this._desiredTrackId;
  }

  /**
   * Called strictly after a real user gesture (pointerdown / click / keydown)
   * to comply with browser autoplay restrictions without forcing playback early.
   */
  unlockFromUserGesture() {
    if (this._unlocked) {
      if (this._ctx && this._ctx.state === 'suspended' && typeof this._ctx.resume === 'function') {
        this._ctx.resume().catch(() => {});
      }
      return true;
    }

    const ctx = this._ensureContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume().catch(() => {});
    }

    this._unlocked = true;
    this.syncVolumes();

    if (this._desiredTrackId && !this._pausedByVisibility) {
      this._startBgmLoop(this._desiredTrackId);
    }

    if (this.eventBus) {
      this.eventBus.emit('audio:unlocked', { track: this._desiredTrackId });
    }
    return true;
  }

  _ensureContext() {
    if (this._ctx) return this._ctx;

    let Ctx = null;
    if (typeof this._audioContextFactory === 'function') {
      try {
        this._ctx = this._audioContextFactory();
      } catch {
        return null;
      }
    } else if (typeof window !== 'undefined') {
      Ctx = window.AudioContext || window.webkitAudioContext || null;
      if (!Ctx) return null;
      try {
        this._ctx = new Ctx();
      } catch {
        return null;
      }
    } else {
      return null;
    }

    if (!this._ctx || typeof this._ctx.createGain !== 'function') {
      this._ctx = null;
      return null;
    }

    this._masterGain = this._ctx.createGain();
    this._musicGain = this._ctx.createGain();
    this._sfxGain = this._ctx.createGain();

    this._musicGain.connect(this._masterGain);
    this._sfxGain.connect(this._masterGain);
    this._masterGain.connect(this._ctx.destination);

    this.syncVolumes();
    return this._ctx;
  }

  syncVolumes() {
    const { masterVolume, musicVolume, sfxVolume, muted } = this.getAudioSettings();
    const masterScalar = muted ? 0 : Math.max(0, Math.min(1, masterVolume / 100));
    const musicScalar = Math.max(0, Math.min(1, musicVolume / 100));
    const sfxScalar = Math.max(0, Math.min(1, sfxVolume / 100));

    if (this._ctx && this._masterGain && this._musicGain && this._sfxGain) {
      const now = this._ctx.currentTime || 0;
      this._setGainSmooth(this._masterGain.gain, masterScalar, now);
      this._setGainSmooth(this._musicGain.gain, musicScalar, now);
      this._setGainSmooth(this._sfxGain.gain, sfxScalar, now);
    }

    if (muted || masterVolume <= 0 || musicVolume <= 0) {
      this._stopBgmTimerOnly();
    } else if (this._unlocked && this._desiredTrackId && !this._bgmTimer && !this._pausedByVisibility) {
      this._startBgmLoop(this._desiredTrackId);
    }
  }

  _setGainSmooth(param, value, now) {
    if (!param) return;
    if (typeof param.setTargetAtTime === 'function') {
      param.setTargetAtTime(value, now, 0.02);
    } else {
      param.value = value;
    }
  }

  toggleMute() {
    if (!this.settingsManager) return false;
    const nextMuted = !this.getAudioSettings().muted;
    this.settingsManager.update({ muted: nextMuted });
    this.syncVolumes();
    return nextMuted;
  }

  /**
   * Switches active background music context cleanly.
   * If not yet unlocked by a user gesture, stores desired track until unlocked.
   */
  setMusicContext(trackId) {
    if (!BGM_TRACKS[trackId]) return false;
    this._desiredTrackId = trackId;

    if (!this._unlocked || this._pausedByVisibility) {
      return true;
    }

    const { muted, masterVolume, musicVolume } = this.getAudioSettings();
    if (muted || masterVolume <= 0 || musicVolume <= 0) {
      this._currentTrackId = trackId;
      this._stopBgmTimerOnly();
      return true;
    }

    if (this._currentTrackId === trackId && this._bgmTimer) {
      return true;
    }

    this._startBgmLoop(trackId);
    return true;
  }

  stopMusic() {
    this._stopBgmTimerOnly();
    this._currentTrackId = null;
  }

  _stopBgmTimerOnly() {
    if (this._bgmTimer) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  _startBgmLoop(trackId) {
    const track = BGM_TRACKS[trackId];
    if (!track || !this._ctx || !this._musicGain) return;

    this._stopBgmTimerOnly();
    this._currentTrackId = trackId;
    this._bgmStepIndex = 0;

    // 8th-note step duration in ms
    const stepMs = Math.max(120, Math.round((60000 / track.bpm) / 2));
    const stepSec = stepMs / 1000;

    const tick = () => {
      if (!this._ctx || this._pausedByVisibility || this.isMuted()) return;
      const { musicVolume } = this.getAudioSettings();
      if (musicVolume <= 0) return;

      const idx = this._bgmStepIndex;
      if (idx >= track.lead.length) {
        if (!track.loop) {
          this._stopBgmTimerOnly();
          return;
        }
        this._bgmStepIndex = 0;
      }

      const stepIdx = this._bgmStepIndex;
      const leadMidi = track.lead[stepIdx] || 0;
      const bassMidi = track.bass[stepIdx] || 0;
      const now = this._ctx.currentTime || 0;

      if (leadMidi > 0) {
        this._scheduleTone(
          midiToFreq(leadMidi),
          track.leadWave,
          now,
          stepSec * 0.85,
          track.leadGain,
          this._musicGain
        );
      }
      if (bassMidi > 0) {
        this._scheduleTone(
          midiToFreq(bassMidi),
          track.bassWave,
          now,
          stepSec * 0.92,
          track.bassGain,
          this._musicGain
        );
      }

      this._bgmStepIndex += 1;
    };

    tick();
    this._bgmTimer = setInterval(tick, stepMs);
  }

  /**
   * Plays a named SFX cue with cooldown throttling and polyphony capping
   * so repeated sounds never overlap harshly or become annoying.
   */
  playSfx(sfxName, { nowMs = Date.now() } = {}) {
    const def = SFX_DEFINITIONS[sfxName];
    if (!def) return { played: false, reason: 'unknown-sfx' };

    const { muted, masterVolume, sfxVolume } = this.getAudioSettings();
    if (muted || masterVolume <= 0 || sfxVolume <= 0) {
      return { played: false, reason: 'muted' };
    }

    const lastPlayed = this._lastSfxTime.get(sfxName) || 0;
    if (nowMs - lastPlayed < def.cooldownMs) {
      return { played: false, reason: 'throttled' };
    }

    if (this._activeSfxVoices >= MAX_CONCURRENT_SFX) {
      return { played: false, reason: 'voice-cap' };
    }

    if (!this._unlocked || !this._ctx || !this._sfxGain) {
      return { played: false, reason: 'locked' };
    }

    this._lastSfxTime.set(sfxName, nowMs);
    this._activeSfxVoices += 1;

    const baseTime = this._ctx.currentTime || 0;
    let totalDur = 0.05;

    for (const step of def.steps) {
      const start = baseTime + (step.delay || 0);
      const dur = step.dur || 0.08;
      totalDur = Math.max(totalDur, (step.delay || 0) + dur);
      this._scheduleTone(
        step.freq,
        step.type || 'triangle',
        start,
        dur,
        step.gain || 0.14,
        this._sfxGain,
        step.freqEnd || null
      );
    }

    setTimeout(() => {
      this._activeSfxVoices = Math.max(0, this._activeSfxVoices - 1);
    }, Math.ceil(totalDur * 1000) + 20);

    return { played: true, sfxName };
  }

  _scheduleTone(freq, wave, startTime, duration, peakGain, destNode, freqEnd = null) {
    if (!this._ctx || !destNode || freq <= 0) return;
    try {
      const osc = this._ctx.createOscillator();
      const gain = this._ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, startTime);
      if (freqEnd && freqEnd > 0) {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, startTime + duration);
      }

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.015, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(destNode);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    } catch {
      // Ignore Web Audio edge errors cleanly
    }
  }

  handleVisibilityChange(hidden) {
    this._pausedByVisibility = Boolean(hidden);
    if (this._pausedByVisibility) {
      this._stopBgmTimerOnly();
    } else if (this._unlocked && this._desiredTrackId && !this.isMuted()) {
      this._startBgmLoop(this._desiredTrackId);
    }
  }

  destroy() {
    this._stopBgmTimerOnly();
    if (this._ctx && typeof this._ctx.close === 'function') {
      this._ctx.close().catch(() => {});
    }
    this._ctx = null;
    this._unlocked = false;
  }
}
