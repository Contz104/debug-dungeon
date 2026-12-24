/**
 * DEBUG DUNGEON — Seeded Reproducible Random Generator (Phase 08)
 * Deterministic Mulberry32 PRNG supporting string or integer seeds.
 */

export function hashSeed(seedInput) {
  if (typeof seedInput === 'number' && Number.isFinite(seedInput)) {
    return (Math.floor(seedInput) >>> 0) || 0x9e3779b9;
  }
  const str = String(seedInput ?? 'starless-default');
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 0x9e3779b9;
}

export class SeededRandom {
  constructor(seed = null) {
    this.rawSeed = seed === null || seed === undefined || seed === ''
      ? `DD-${Date.now().toString(36).toUpperCase()}`
      : String(seed);
    this._state = hashSeed(this.rawSeed);
  }

  getSeed() {
    return this.rawSeed;
  }

  /**
   * Returns a deterministic float in [0, 1).
   */
  next() {
    this._state = (this._state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this._state ^ (this._state >>> 15), 1 | this._state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  nextInt(min, max) {
    const lo = Math.ceil(Number(min));
    const hi = Math.floor(Number(max));
    if (hi <= lo) return lo;
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }

  pick(list) {
    if (!Array.isArray(list) || list.length === 0) return null;
    return list[Math.floor(this.next() * list.length)];
  }

  /**
   * Weighted random pick from [{ value, weight }, ...] with validation.
   */
  weightedPick(entries) {
    if (!Array.isArray(entries) || entries.length === 0) {
      throw new RangeError('weightedPick requires a non-empty entries array.');
    }
    let total = 0;
    for (const item of entries) {
      const w = Number(item.weight);
      if (!Number.isFinite(w) || w < 0) {
        throw new RangeError(`Invalid probability weight: ${item.weight}`);
      }
      total += w;
    }
    if (total <= 0) {
      throw new RangeError('Total probability weight must be greater than zero.');
    }

    let roll = this.next() * total;
    for (const item of entries) {
      const w = Number(item.weight);
      if (roll < w) return item.value;
      roll -= w;
    }
    return entries[entries.length - 1].value;
  }

  fork(salt) {
    return new SeededRandom(`${this.rawSeed}:${salt}`);
  }
}
