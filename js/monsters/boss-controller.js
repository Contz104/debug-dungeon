/**
 * DEBUG DUNGEON — Encounter & Boss Controller (Phase 07)
 * Loads Elites, Mini Bosses, Bosses, and Abilities; provides Web Audio placeholder cues.
 */

import { AbilityRegistry } from './boss-abilities.js';
import { EliteManager } from './elite-manager.js';
import { BossManager } from './boss-manager.js';
import { createEncounterRewardOffer } from './boss-rewards.js';

/**
 * Lightweight zero-asset Web Audio placeholder cues (respects Settings Master & SFX volume).
 */
export function playCombatAudioCue(kind, settingsManager = null) {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  const settings = settingsManager ? settingsManager.getSettings() : { masterVolume: 70, sfxVolume: 70 };
  const gainLevel = ((settings.masterVolume / 100) * (settings.sfxVolume / 100)) * 0.12;
  if (gainLevel <= 0.001) return;

  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'boss-intro' ? 'sawtooth' : kind === 'phase' ? 'square' : 'triangle';

    const now = ctx.currentTime;
    const freqMap = {
      'boss-intro': [110, 146.8, 98],
      phase: [220, 330, 196],
      victory: [392, 523.25, 659.25],
      ability: [185, 138],
    };
    const notes = freqMap[kind] || [261.6];
    notes.forEach((f, idx) => osc.frequency.setValueAtTime(f, now + idx * 0.09));

    gain.gain.setValueAtTime(gainLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + notes.length * 0.09 + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + notes.length * 0.09 + 0.14);
    setTimeout(() => ctx.close().catch(() => {}), 600);
  } catch {
    // Ignore autoplay restriction gracefully
  }
}

export class EncounterCatalog {
  constructor() {
    this.abilityRegistry = new AbilityRegistry();
    this.eliteManager = new EliteManager();
    this.bossManager = new BossManager();
    this.loaded = false;
  }

  async loadData({ baseUrl = './data', readJson = null } = {}) {
    if (this.loaded) return true;
    const fetcher =
      readJson ||
      (async (relPath) => {
        const res = await fetch(`${baseUrl.replace(/\/$/, '')}/${relPath}`);
        if (!res.ok) throw new Error(`Failed to load ${relPath} (HTTP ${res.status}).`);
        return res.json();
      });

    const [abilities, elites, miniBosses, bosses] = await Promise.all([
      fetcher('boss-abilities/abilities.json'),
      fetcher('monsters/elites/elites.json'),
      fetcher('monsters/minibosses/minibosses.json'),
      fetcher('bosses/bosses.json'),
    ]);

    this.abilityRegistry.setAbilities(abilities);
    this.eliteManager.setElites(elites);
    this.eliteManager.setMiniBosses(miniBosses);
    this.bossManager.setBosses(bosses);
    this.loaded = true;
    return true;
  }

  getEnemyDefinition(id) {
    return (
      this.bossManager.getBossById(id) ||
      this.eliteManager.getMiniBossById(id) ||
      this.eliteManager.getEliteById(id) ||
      null
    );
  }

  createEnemyCombatant(id) {
    if (this.bossManager.getBossById(id)) {
      return this.bossManager.createBossCombatant(id);
    }
    if (this.eliteManager.getMiniBossById(id) || this.eliteManager.getEliteById(id)) {
      return this.eliteManager.createCombatant(id);
    }
    return null;
  }

  createRewardOffer({ rewardManager, combatResult, enemy, floor = 1, rng = Math.random }) {
    return createEncounterRewardOffer({ rewardManager, combatResult, enemy, floor, rng });
  }
}
