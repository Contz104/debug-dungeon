/**
 * DEBUG DUNGEON — Original Procedural Sound Effects Library (Phase 15)
 * Synthesizes 20 distinct retro dark-fantasy SFX cues with built-in cooldown anti-spam guards.
 */

export const SFX_DEFINITIONS = Object.freeze({
  button: {
    cooldownMs: 45,
    steps: [{ type: 'triangle', freq: 520, freqEnd: 640, dur: 0.045, gain: 0.12, delay: 0 }],
  },
  nav: {
    cooldownMs: 70,
    steps: [
      { type: 'triangle', freq: 440, dur: 0.05, gain: 0.11, delay: 0 },
      { type: 'triangle', freq: 587, dur: 0.06, gain: 0.11, delay: 0.04 },
    ],
  },
  'editor-key': {
    cooldownMs: 55,
    steps: [{ type: 'square', freq: 680, freqEnd: 740, dur: 0.025, gain: 0.055, delay: 0 }],
  },
  'code-run': {
    cooldownMs: 120,
    steps: [
      { type: 'square', freq: 330, dur: 0.06, gain: 0.11, delay: 0 },
      { type: 'square', freq: 440, dur: 0.06, gain: 0.11, delay: 0.055 },
      { type: 'triangle', freq: 660, dur: 0.09, gain: 0.13, delay: 0.11 },
    ],
  },
  'code-success': {
    cooldownMs: 150,
    steps: [
      { type: 'triangle', freq: 523.25, dur: 0.08, gain: 0.16, delay: 0 },
      { type: 'triangle', freq: 659.25, dur: 0.09, gain: 0.16, delay: 0.075 },
      { type: 'triangle', freq: 783.99, dur: 0.14, gain: 0.17, delay: 0.15 },
    ],
  },
  'code-fail': {
    cooldownMs: 180,
    steps: [
      { type: 'sawtooth', freq: 240, freqEnd: 175, dur: 0.13, gain: 0.15, delay: 0 },
      { type: 'sawtooth', freq: 165, freqEnd: 115, dur: 0.18, gain: 0.15, delay: 0.12 },
    ],
  },
  'player-attack': {
    cooldownMs: 120,
    steps: [
      { type: 'sawtooth', freq: 480, freqEnd: 160, dur: 0.11, gain: 0.17, delay: 0 },
      { type: 'square', freq: 220, freqEnd: 95, dur: 0.09, gain: 0.14, delay: 0.05 },
    ],
  },
  'player-crit': {
    cooldownMs: 150,
    steps: [
      { type: 'sawtooth', freq: 640, freqEnd: 220, dur: 0.12, gain: 0.19, delay: 0 },
      { type: 'square', freq: 880, freqEnd: 520, dur: 0.14, gain: 0.16, delay: 0.06 },
      { type: 'triangle', freq: 1046, dur: 0.16, gain: 0.16, delay: 0.12 },
    ],
  },
  'monster-attack': {
    cooldownMs: 140,
    steps: [
      { type: 'sawtooth', freq: 195, freqEnd: 78, dur: 0.15, gain: 0.18, delay: 0 },
      { type: 'square', freq: 120, freqEnd: 62, dur: 0.14, gain: 0.14, delay: 0.08 },
    ],
  },
  'take-damage': {
    cooldownMs: 130,
    steps: [
      { type: 'sawtooth', freq: 170, freqEnd: 82, dur: 0.12, gain: 0.17, delay: 0 },
      { type: 'triangle', freq: 110, freqEnd: 55, dur: 0.14, gain: 0.15, delay: 0.07 },
    ],
  },
  heal: {
    cooldownMs: 150,
    steps: [
      { type: 'sine', freq: 440, dur: 0.09, gain: 0.15, delay: 0 },
      { type: 'sine', freq: 554.37, dur: 0.1, gain: 0.15, delay: 0.07 },
      { type: 'sine', freq: 659.25, dur: 0.16, gain: 0.16, delay: 0.14 },
    ],
  },
  defend: {
    cooldownMs: 140,
    steps: [
      { type: 'triangle', freq: 260, freqEnd: 390, dur: 0.1, gain: 0.16, delay: 0 },
      { type: 'square', freq: 520, dur: 0.11, gain: 0.11, delay: 0.07 },
    ],
  },
  reward: {
    cooldownMs: 180,
    steps: [
      { type: 'triangle', freq: 587.33, dur: 0.09, gain: 0.15, delay: 0 },
      { type: 'triangle', freq: 739.99, dur: 0.09, gain: 0.15, delay: 0.08 },
      { type: 'triangle', freq: 880, dur: 0.14, gain: 0.16, delay: 0.16 },
      { type: 'sine', freq: 1174.66, dur: 0.2, gain: 0.14, delay: 0.24 },
    ],
  },
  'level-up': {
    cooldownMs: 250,
    steps: [
      { type: 'triangle', freq: 523.25, dur: 0.1, gain: 0.17, delay: 0 },
      { type: 'triangle', freq: 659.25, dur: 0.1, gain: 0.17, delay: 0.09 },
      { type: 'triangle', freq: 783.99, dur: 0.1, gain: 0.17, delay: 0.18 },
      { type: 'triangle', freq: 1046.5, dur: 0.28, gain: 0.19, delay: 0.27 },
    ],
  },
  'item-collect': {
    cooldownMs: 110,
    steps: [
      { type: 'triangle', freq: 659.25, dur: 0.07, gain: 0.14, delay: 0 },
      { type: 'sine', freq: 987.77, dur: 0.12, gain: 0.15, delay: 0.06 },
    ],
  },
  'relic-trigger': {
    cooldownMs: 180,
    steps: [
      { type: 'sine', freq: 523.25, dur: 0.09, gain: 0.14, delay: 0 },
      { type: 'triangle', freq: 783.99, dur: 0.11, gain: 0.15, delay: 0.07 },
      { type: 'sine', freq: 1046.5, dur: 0.16, gain: 0.15, delay: 0.14 },
    ],
  },
  'boss-intro': {
    cooldownMs: 400,
    steps: [
      { type: 'sawtooth', freq: 110, freqEnd: 82.4, dur: 0.28, gain: 0.2, delay: 0 },
      { type: 'square', freq: 164.8, freqEnd: 110, dur: 0.24, gain: 0.15, delay: 0.16 },
      { type: 'sawtooth', freq: 73.4, dur: 0.36, gain: 0.2, delay: 0.34 },
    ],
  },
  victory: {
    cooldownMs: 300,
    steps: [
      { type: 'triangle', freq: 523.25, dur: 0.1, gain: 0.16, delay: 0 },
      { type: 'triangle', freq: 659.25, dur: 0.1, gain: 0.16, delay: 0.1 },
      { type: 'triangle', freq: 783.99, dur: 0.12, gain: 0.16, delay: 0.2 },
      { type: 'triangle', freq: 1046.5, dur: 0.3, gain: 0.18, delay: 0.32 },
    ],
  },
  defeat: {
    cooldownMs: 300,
    steps: [
      { type: 'triangle', freq: 329.63, dur: 0.18, gain: 0.16, delay: 0 },
      { type: 'triangle', freq: 293.66, dur: 0.18, gain: 0.15, delay: 0.18 },
      { type: 'triangle', freq: 246.94, dur: 0.22, gain: 0.15, delay: 0.36 },
      { type: 'sine', freq: 196.0, dur: 0.36, gain: 0.15, delay: 0.56 },
    ],
  },
  'tutorial-step': {
    cooldownMs: 90,
    steps: [
      { type: 'sine', freq: 587.33, dur: 0.06, gain: 0.12, delay: 0 },
      { type: 'sine', freq: 880, dur: 0.09, gain: 0.12, delay: 0.055 },
    ],
  },
});

export const SFX_NAMES = Object.freeze(Object.keys(SFX_DEFINITIONS));
