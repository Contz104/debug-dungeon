/**
 * DEBUG DUNGEON — Endless Dungeon Environment Manager (Phase 08)
 * Selects visual themes & modifiers across endless floors without consecutive visual repetition.
 */

export const DEFAULT_ENVIRONMENTS = Object.freeze([
  {
    id: 'env-forgotten-crypt',
    name: 'Forgotten Crypt',
    description: 'Cold obsidian tombs lit by dying golden braziers.',
    theme: 'crypt',
    accentColor: '#c8a45d',
    bgGradient: 'linear-gradient(135deg, rgba(200, 164, 93, 0.14), rgba(13, 13, 20, 0.96))',
    encounterPool: ['syntax-slime', 'logic-goblin'],
    modifier: { label: 'Ancient Dust (+5% Gold)', goldBonusPercent: 0.05 },
  },
  {
    id: 'env-shadow-cavern',
    name: 'Shadow Cavern',
    description: 'Subterranean tunnels glowing with mystic purple crystals.',
    theme: 'cavern',
    accentColor: '#9c72f5',
    bgGradient: 'linear-gradient(135deg, rgba(124, 78, 227, 0.22), rgba(11, 10, 18, 0.96))',
    encounterPool: ['loop-spider', 'syntax-slime'],
    modifier: { label: 'Resonant Echo (+1 Bonus ATK)', attackBonus: 1 },
  },
]);

export class EnvironmentManager {
  constructor(environments = DEFAULT_ENVIRONMENTS, spanFloors = 5) {
    this._environments = [];
    this.spanFloors = Math.max(1, Number(spanFloors) || 5);
    this.setEnvironments(environments);
  }

  setEnvironments(list = DEFAULT_ENVIRONMENTS) {
    const valid = Array.isArray(list) && list.length > 0 ? list : DEFAULT_ENVIRONMENTS;
    this._environments = valid.map((e) => ({ ...e }));
  }

  getAll() {
    return this._environments.map((e) => ({ ...e }));
  }

  /**
   * Deterministically chooses an environment for a given floor biome span,
   * avoiding immediate consecutive duplicates across endless runs.
   */
  getEnvironmentForFloor(floor, rng = null) {
    const f = Math.max(1, Math.floor(Number(floor) || 1));
    const list = this._environments;
    if (list.length === 1) return { ...list[0] };

    const biomeBlock = Math.floor((f - 1) / this.spanFloors);
    if (!rng) {
      return { ...list[biomeBlock % list.length] };
    }

    // Derive deterministic selection per biome block so all floors in a 5-floor zone share the same biome
    const blockRng = rng.fork(`env-block-${biomeBlock}`);
    const prevBlockRng = biomeBlock > 0 ? rng.fork(`env-block-${biomeBlock - 1}`) : null;
    const prevIndex = prevBlockRng ? prevBlockRng.nextInt(0, list.length - 1) : -1;

    let idx = blockRng.nextInt(0, list.length - 1);
    if (idx === prevIndex) {
      idx = (idx + 1) % list.length;
    }
    return { ...list[idx] };
  }
}
