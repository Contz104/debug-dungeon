/**
 * DEBUG DUNGEON — Original Procedural Dark-Fantasy Chiptune BGM Compositions (Phase 15)
 * 100% original Starless Studio (CONTZ104) synthesizer sequences. Zero external audio files required.
 * Covers all 8 gameplay music contexts:
 * main-menu, dungeon, combat, elite, boss, event, victory, defeat.
 */

// MIDI note helper -> frequency in Hz
export function midiToFreq(midi) {
  if (!Number.isFinite(midi) || midi <= 0) return 0;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export const BGM_TRACK_IDS = Object.freeze([
  'main-menu',
  'dungeon',
  'combat',
  'elite',
  'boss',
  'event',
  'victory',
  'defeat',
]);

/**
 * Each track defines tempo (BPM), loop flag, lead waveform/notes, bass waveform/notes,
 * and optional chime/pad notes (0 = rest).
 */
export const BGM_TRACKS = Object.freeze({
  'main-menu': {
    id: 'main-menu',
    title: 'Obsidian Nocturne',
    bpm: 86,
    loop: true,
    leadWave: 'triangle',
    bassWave: 'sine',
    leadGain: 0.14,
    bassGain: 0.16,
    lead: [57, 0, 60, 64, 67, 0, 64, 60, 55, 0, 59, 62, 64, 0, 62, 59],
    bass: [45, 0, 0, 0, 45, 0, 48, 0, 43, 0, 0, 0, 40, 0, 43, 0],
  },
  dungeon: {
    id: 'dungeon',
    title: 'Whispers of the Crypt',
    bpm: 96,
    loop: true,
    leadWave: 'triangle',
    bassWave: 'triangle',
    leadGain: 0.12,
    bassGain: 0.15,
    lead: [50, 0, 53, 0, 57, 55, 53, 0, 48, 0, 52, 0, 55, 53, 52, 0],
    bass: [38, 0, 38, 0, 41, 0, 38, 0, 36, 0, 36, 0, 40, 0, 36, 0],
  },
  combat: {
    id: 'combat',
    title: 'Syntax Duel',
    bpm: 132,
    loop: true,
    leadWave: 'square',
    bassWave: 'triangle',
    leadGain: 0.085,
    bassGain: 0.16,
    lead: [62, 62, 65, 69, 67, 65, 64, 62, 60, 62, 64, 67, 65, 64, 62, 0],
    bass: [38, 45, 38, 45, 41, 48, 41, 48, 36, 43, 36, 43, 40, 47, 45, 43],
  },
  elite: {
    id: 'elite',
    title: 'Corrupted Sentinel',
    bpm: 140,
    loop: true,
    leadWave: 'sawtooth',
    bassWave: 'square',
    leadGain: 0.07,
    bassGain: 0.11,
    lead: [64, 0, 67, 64, 70, 69, 67, 64, 62, 0, 65, 62, 69, 67, 65, 62],
    bass: [40, 40, 47, 40, 46, 46, 43, 40, 38, 38, 45, 38, 43, 41, 40, 38],
  },
  boss: {
    id: 'boss',
    title: "Overlord's Reckoning",
    bpm: 152,
    loop: true,
    leadWave: 'sawtooth',
    bassWave: 'square',
    leadGain: 0.08,
    bassGain: 0.13,
    lead: [62, 65, 69, 70, 69, 65, 64, 61, 62, 69, 74, 73, 70, 69, 65, 64],
    bass: [38, 38, 50, 38, 46, 46, 45, 37, 38, 38, 50, 49, 46, 45, 41, 40],
  },
  event: {
    id: 'event',
    title: 'Mystic Terminal',
    bpm: 84,
    loop: true,
    leadWave: 'sine',
    bassWave: 'triangle',
    leadGain: 0.13,
    bassGain: 0.12,
    lead: [69, 0, 72, 0, 76, 0, 72, 69, 67, 0, 71, 0, 74, 0, 71, 67],
    bass: [45, 0, 0, 52, 45, 0, 0, 0, 43, 0, 0, 50, 43, 0, 0, 0],
  },
  victory: {
    id: 'victory',
    title: 'Source Resolved',
    bpm: 124,
    loop: false,
    leadWave: 'triangle',
    bassWave: 'sine',
    leadGain: 0.14,
    bassGain: 0.14,
    lead: [60, 64, 67, 72, 0, 71, 72, 76],
    bass: [48, 0, 55, 48, 0, 55, 48, 60],
  },
  defeat: {
    id: 'defeat',
    title: 'Fatal Exception',
    bpm: 78,
    loop: false,
    leadWave: 'triangle',
    bassWave: 'sine',
    leadGain: 0.13,
    bassGain: 0.14,
    lead: [64, 62, 60, 57, 55, 53, 52, 45],
    bass: [45, 0, 43, 0, 41, 0, 40, 33],
  },
});
