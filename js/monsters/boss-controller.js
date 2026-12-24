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
    this._expandedMonsters = new Map();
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

    const [abilities, elites, miniBosses, bosses, expanded] = await Promise.all([
      fetcher('boss-abilities/abilities.json'),
      fetcher('monsters/elites/elites.json'),
      fetcher('monsters/minibosses/minibosses.json'),
      fetcher('bosses/bosses.json'),
      fetcher('monsters/expanded/monsters.json').catch(() => []),
    ]);

    this.abilityRegistry.setAbilities(abilities);
    this.eliteManager.setElites(elites);
    this.eliteManager.setMiniBosses(miniBosses);
    this.bossManager.setBosses(bosses);
    this.setExpandedMonsters(expanded);
    this.loaded = true;
    return true;
  }

  setExpandedMonsters(list = []) {
    this._expandedMonsters = new Map();
    for (const m of Array.isArray(list) ? list : []) {
      if (m && typeof m.id === 'string') {
        this._expandedMonsters.set(m.id, { ...m });
      }
    }
  }

  getExpandedMonsters({ category = null } = {}) {
    const all = Array.from(this._expandedMonsters.values()).map((m) => ({ ...m }));
    if (!category) return all;
    return all.filter((m) => m.category === category);
  }

  getExpandedMonsterById(id) {
    const m = this._expandedMonsters.get(id);
    return m ? { ...m } : null;
  }

  getExpandedMonstersForFloor(floor = 1, { eliteOnly = false, normalOnly = false } = {}) {
    const f = Math.max(1, Math.floor(Number(floor) || 1));
    return this.getExpandedMonsters().filter((m) => {
      const minF = m.floorRange?.min ?? 1;
      const maxF = m.floorRange?.max ?? 999;
      if (f < minF || f > maxF) return false;
      const isEliteTier = m.category === 'Elite' || m.category === 'Rare Encounter';
      if (eliteOnly) return isEliteTier;
      if (normalOnly) return !isEliteTier;
      return true;
    });
  }

  getEnemyDefinition(id) {
    return (
      this.bossManager.getBossById(id) ||
      this.eliteManager.getMiniBossById(id) ||
      this.eliteManager.getEliteById(id) ||
      this.getExpandedMonsterById(id) ||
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
    const exp = this.getExpandedMonsterById(id);
    if (exp) {
      const isEliteTier = exp.category === 'Elite' || exp.category === 'Rare Encounter';
      return {
        id: exp.id,
        name: exp.name,
        type: exp.type || exp.category || 'Syntax',
        category: exp.category,
        description: exp.description,
        tier: isEliteTier ? 'elite' : 'normal',
        maxHp: exp.maxHp,
        hp: exp.maxHp,
        attack: exp.attack,
        defense: exp.defense,
        attackBehaviour: exp.attackBehaviour || 'balanced',
        abilityIds: Array.isArray(exp.abilityIds) ? exp.abilityIds.slice() : [],
        difficulty: exp.difficulty || 'Normal',
        rewardConfig: exp.rewardConfig ? { ...exp.rewardConfig } : { monsterRarity: isEliteTier ? 'elite' : 'normal' },
        status: 'active',
        defending: false,
        defenseBonus: 0,
        defendedLastTurn: false,
        cooldowns: Object.create(null),
        tempBuffs: [],
        triggeredPhases: [1],
      };
    }
    return null;
  }

  createRewardOffer({ rewardManager, combatResult, enemy, floor = 1, rng = Math.random }) {
    return createEncounterRewardOffer({ rewardManager, combatResult, enemy, floor, rng });
  }
}
