/**
 * DEBUG DUNGEON — Equipment Comparison Utility (Phase 10)
 * Computes stat deltas between a candidate equipment piece and the currently equipped item.
 */

const COMPARED_STATS = [
  { key: 'attack', label: 'Attack', format: (v) => String(v) },
  { key: 'defense', label: 'Defense', format: (v) => String(v) },
  { key: 'maxHp', label: 'Max HP', format: (v) => String(v) },
  { key: 'critChance', label: 'Crit Chance', format: (v) => `${Math.round(v * 100)}%` },
  { key: 'critDamage', label: 'Crit Damage', format: (v) => `+${Math.round(v * 100)}%` },
  { key: 'healMultiplier', label: 'Healing Bonus', format: (v) => `+${Math.round(v * 100)}%` },
  { key: 'goldMultiplier', label: 'Gold Bonus', format: (v) => `+${Math.round(v * 100)}%` },
];

export function compareEquipment(candidateItem, equippedItem = null) {
  const candStats = candidateItem?.stats || {};
  const eqStats = equippedItem?.stats || {};

  const diffs = [];
  for (const spec of COMPARED_STATS) {
    const candVal = Number(candStats[spec.key]) || 0;
    const eqVal = Number(eqStats[spec.key]) || 0;
    if (candVal === 0 && eqVal === 0) continue;

    const delta = Number((candVal - eqVal).toFixed(4));
    const direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'same';
    const sign = delta > 0 ? '+' : '';
    const formattedDelta =
      spec.key === 'critChance' ||
      spec.key === 'critDamage' ||
      spec.key === 'healMultiplier' ||
      spec.key === 'goldMultiplier'
        ? `${sign}${Math.round(delta * 100)}%`
        : `${sign}${delta}`;

    diffs.push({
      stat: spec.key,
      label: spec.label,
      current: eqVal,
      candidate: candVal,
      currentFormatted: spec.format(eqVal),
      candidateFormatted: spec.format(candVal),
      delta,
      deltaFormatted: delta === 0 ? '0' : formattedDelta,
      direction,
    });
  }

  return {
    candidate: candidateItem || null,
    equipped: equippedItem || null,
    diffs,
    hasUpgrade: diffs.some((d) => d.direction === 'up'),
    hasDowngrade: diffs.some((d) => d.direction === 'down'),
  };
}
