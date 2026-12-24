/**
 * DEBUG DUNGEON — Inventory Filtering & Sorting Utilities (Phase 10)
 * Reuses Phase 06 RARITY_ORDER for consistent rarity sorting.
 */

import { RARITY_ORDER } from '../rewards/rarity-manager.js';
import { normalizeInventoryCategory } from './equipment-slots.js';

function rarityRank(rarityId) {
  const idx = RARITY_ORDER.indexOf(String(rarityId || 'common').toLowerCase());
  return idx === -1 ? 0 : idx;
}

export function filterAndSortItems(
  items = [],
  { category = 'all', search = '', sortBy = 'rarity-desc' } = {}
) {
  const normCat = String(category || 'all').toLowerCase();
  const term = String(search || '').trim().toLowerCase();

  let list = items.filter((item) => {
    if (!item) return false;
    const itemCat = normalizeInventoryCategory(item.inventoryCategory || item.category);
    if (normCat !== 'all' && itemCat !== normCat) return false;
    if (term) {
      const hay = `${item.name || ''} ${item.description || ''} ${item.rarity || ''} ${itemCat}`.toLowerCase();
      if (!hay.includes(term)) return false;
    }
    return true;
  });

  list = list.slice();
  switch (sortBy) {
    case 'rarity-asc':
      list.sort((a, b) => rarityRank(a.rarity) - rarityRank(b.rarity) || a.name.localeCompare(b.name));
      break;
    case 'name-asc':
      list.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case 'category':
      list.sort(
        (a, b) =>
          normalizeInventoryCategory(a.inventoryCategory || a.category).localeCompare(
            normalizeInventoryCategory(b.inventoryCategory || b.category)
          ) || rarityRank(b.rarity) - rarityRank(a.rarity)
      );
      break;
    case 'quantity-desc':
      list.sort((a, b) => (b.quantity || 1) - (a.quantity || 1) || a.name.localeCompare(b.name));
      break;
    case 'rarity-desc':
    default:
      list.sort((a, b) => rarityRank(b.rarity) - rarityRank(a.rarity) || a.name.localeCompare(b.name));
      break;
  }

  return list;
}
