/**
 * DEBUG DUNGEON — Bounded Combat Log (Phase 05)
 * Records readable combat events with a strict maximum capacity so memory stays bounded.
 */

export class CombatLog {
  constructor(maxEntries = 50) {
    this.maxEntries = Math.max(10, Number(maxEntries) || 50);
    this._entries = [];
    this._seq = 0;
  }

  add({ turn = 1, type = 'info', message = '' }) {
    this._seq += 1;
    const entry = {
      id: this._seq,
      turn,
      type,
      message: String(message),
      timestamp: new Date().toISOString(),
    };
    this._entries.push(entry);
    if (this._entries.length > this.maxEntries) {
      this._entries.shift();
    }
    return entry;
  }

  getEntries() {
    return this._entries.slice();
  }

  clear() {
    this._entries = [];
  }
}
