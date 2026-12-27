/**
 * DEBUG DUNGEON — Progressive Difficulty Scaler (Phase 08)
 * Gradual, overflow-safe endless floor scaling identical for Apprentice & Veteran modes.
 */

export const DEFAULT_SCALING_CONFIG = Object.freeze({
  hpPerFloor: 0.09,
  attackPerFloor: 0.055,
  defensePerFloor: 0.045,
  eliteExtraMultiplier: 1.04,
  bossExtraMultiplier: 1.06,
  maxSafeHp: 1000000,
  maxSafeStat: 50000,
});

function clampSafeInt(value, min, max) {
  if (!Number.isFinite(value)) return max;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export class DifficultyScaler {
  constructor(config = DEFAULT_SCALING_CONFIG) {
    this.config = { ...DEFAULT_SCALING_CONFIG, ...config };
  }

  setConfig(config) {
    if (config && typeof config === 'object') {
      this.config = { ...DEFAULT_SCALING_CONFIG, ...config };
    }
  }

  /**
   * Computes gradual, sub-exponential floor multipliers (Floor 1 = 1.0x baseline).
   */
  getMultipliers(floor, tier = 'normal') {
    const f = Math.max(1, Math.floor(Number(floor) || 1));
    const depth = f - 1;
    // Gradual curve: linear growth + gentle logarithmic bend, never uncontrolled exponential
    const curve = Math.log1p(depth) * 0.1;

    let hpMult = 1 + depth * this.config.hpPerFloor + curve;
    let atkMult = 1 + depth * this.config.attackPerFloor + curve * 0.5;
    let defMult = 1 + depth * this.config.defensePerFloor + curve * 0.35;

    if (tier === 'elite' || tier === 'miniboss') {
      hpMult *= this.config.eliteExtraMultiplier;
      atkMult *= 1 + (this.config.eliteExtraMultiplier - 1) * 0.7;
    } else if (tier === 'boss') {
      hpMult *= this.config.bossExtraMultiplier;
      atkMult *= 1 + (this.config.bossExtraMultiplier - 1) * 0.75;
    }

    return {
      floor: f,
      hpMultiplier: Number(hpMult.toFixed(3)),
      attackMultiplier: Number(atkMult.toFixed(3)),
      defenseMultiplier: Number(defMult.toFixed(3)),
      rewardMultiplier: Number((1 + depth * 0.1).toFixed(3)),
    };
  }

  /**
   * Returns a scaled copy of an enemy combatant for the given floor (never mutating catalog templates).
   */
  scaleEnemy(enemy, floor) {
    if (!enemy || typeof enemy !== 'object') {
      throw new TypeError('scaleEnemy requires a valid enemy object.');
    }
    const tier = enemy.tier || 'normal';
    const mult = this.getMultipliers(floor, tier);

    const maxHp = clampSafeInt(enemy.maxHp * mult.hpMultiplier, 1, this.config.maxSafeHp);
    const attack = clampSafeInt(enemy.attack * mult.attackMultiplier, 1, this.config.maxSafeStat);
    const defense = clampSafeInt(enemy.defense * mult.defenseMultiplier, 0, this.config.maxSafeStat);

    return {
      ...enemy,
      hp: maxHp,
      maxHp,
      attack,
      defense,
      scaledFloor: mult.floor,
      scalingMultipliers: mult,
    };
  }

  /**
   * Maps floor depth to coding challenge difficulty tiers (identical for Apprentice & Veteran).
   */
  getChallengeDifficultiesForFloor(floor, tier = 'normal') {
    const f = Math.max(1, Math.floor(Number(floor) || 1));
    if (tier === 'boss') {
      return f >= 20 ? ['Hard', 'Expert'] : ['Normal', 'Hard'];
    }
    if (f <= 3) return ['Easy'];
    if (f <= 9) return ['Easy', 'Normal'];
    if (f <= 20) return ['Normal', 'Hard'];
    return ['Hard', 'Expert'];
  }
}
