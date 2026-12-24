/**
 * DEBUG DUNGEON — Modular Inventory Manager (Phase 10)
 * Loads Weapons, Armour, Accessories, Consumables, Materials, and Phase 06 Items into one unified catalog.
 * Syncs with Phase 06 RewardManager.itemManager to avoid competing item systems.
 */

import { RARITY_ORDER } from '../rewards/rarity-manager.js';
import { DEFAULT_EQUIPMENT_SLOTS, normalizeInventoryCategory } from './equipment-slots.js';
import { InventoryState, DEFAULT_INVENTORY_CAPACITY } from './inventory-state.js';
import { filterAndSortItems } from './inventory-filter.js';

export class InventoryManager {
  constructor({ eventBus = null, capacity = DEFAULT_INVENTORY_CAPACITY, rarityManager = null } = {}) {
    this.eventBus = eventBus;
    this.rarityManager = rarityManager;
    this.state = new InventoryState({ capacity });
    this.slotsConfig = DEFAULT_EQUIPMENT_SLOTS.map((s) => ({ ...s, accepts: s.accepts.slice() }));
    this._catalog = new Map();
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

    const [slotsData, weapons, armour, accessories, consumables, legacyItems] = await Promise.all([
      fetcher('equipment/slots.json'),
      fetcher('items/weapons/weapons.json'),
      fetcher('items/armour/armour.json'),
      fetcher('items/accessories/accessories.json'),
      fetcher('items/consumables/consumables.json'),
      fetcher('items/items.json'),
    ]);

    if (slotsData?.defaultInventoryCapacity) {
      this.state.setCapacity(slotsData.defaultInventoryCapacity);
    }
    if (Array.isArray(slotsData?.slots)) {
      this.slotsConfig = slotsData.slots.map((s) => ({ ...s, accepts: s.accepts.slice() }));
    }

    const merged = [
      ...(Array.isArray(weapons) ? weapons : []),
      ...(Array.isArray(armour) ? armour : []),
      ...(Array.isArray(accessories) ? accessories : []),
      ...(Array.isArray(consumables) ? consumables : []),
      ...(Array.isArray(legacyItems) ? legacyItems : []),
    ];

    this.registerCatalog(merged);
    this.loaded = true;
    return true;
  }

  registerCatalog(items = []) {
    for (const raw of items) {
      if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) continue;
      const validRarity = RARITY_ORDER.includes(raw.rarity) ? raw.rarity : 'common';
      const normalized = {
        ...raw,
        rarity: validRarity,
        inventoryCategory: normalizeInventoryCategory(raw.category),
        stackLimit: Math.max(1, Number(raw.stackLimit) || 1),
      };
      this._catalog.set(normalized.id, normalized);
    }
  }

  getCatalog({ category = 'all' } = {}) {
    const all = Array.from(this._catalog.values()).map((i) => ({ ...i }));
    if (category === 'all') return all;
    const norm = normalizeInventoryCategory(category);
    return all.filter((i) => i.inventoryCategory === norm);
  }

  getEquipmentCatalog() {
    return Array.from(this._catalog.values())
      .filter((i) => Boolean(i.slot))
      .map((i) => ({ ...i }));
  }

  getDefinition(itemId) {
    const found = this._catalog.get(itemId);
    return found ? { ...found } : null;
  }

  addItem(itemOrId, quantity = 1) {
    const def = typeof itemOrId === 'string' ? this._catalog.get(itemOrId) : itemOrId;
    if (!def || !def.id || !this._catalog.has(def.id)) {
      // Allow registering valid explicit item definitions only if they have required id, name, rarity
      if (!def || typeof def.id !== 'string' || typeof def.name !== 'string') {
        return { success: false, reason: 'invalid_item', added: 0, overflow: 0, quantity: 0 };
      }
    }

    const validDef = this._catalog.get(def.id) || {
      ...def,
      rarity: RARITY_ORDER.includes(def.rarity) ? def.rarity : 'common',
      inventoryCategory: normalizeInventoryCategory(def.category),
      stackLimit: Math.max(1, Number(def.stackLimit) || 1),
    };

    const res = this.state.add(validDef, quantity);
    if (res.added > 0) {
      this._emit('inventory:changed', { action: 'add', itemId: validDef.id, ...res });
    }
    return res;
  }

  removeItem(itemId, quantity = 1) {
    const res = this.state.remove(itemId, quantity);
    if (res.success) {
      this._emit('inventory:changed', { action: 'remove', itemId, ...res });
    }
    return res;
  }

  getQuantity(itemId) {
    return this.state.getQuantity(itemId);
  }

  hasItem(itemId, quantity = 1) {
    return this.state.getQuantity(itemId) >= Math.max(1, Math.floor(Number(quantity) || 1));
  }

  getItem(itemId) {
    return this.state.getEntry(itemId);
  }

  getAllItems() {
    return this.state.getAll();
  }

  query({ category = 'all', search = '', sortBy = 'rarity-desc' } = {}) {
    return filterAndSortItems(this.state.getAll(), { category, search, sortBy });
  }

  getUsedSlots() {
    return this.state.getUsedSlots();
  }

  getCapacity() {
    return this.state.getCapacity();
  }

  setCapacity(cap) {
    const next = this.state.setCapacity(cap);
    this._emit('inventory:changed', { action: 'capacity', capacity: next });
    return next;
  }

  isFull() {
    return this.state.isFull();
  }

  canAcceptItem(itemId) {
    const def = this._catalog.get(itemId);
    return def ? this.state.hasSlotFor(def) : false;
  }

  reset() {
    this.state.reset();
    this._emit('inventory:changed', { action: 'reset' });
  }

  getSnapshot() {
    return {
      usedSlots: this.getUsedSlots(),
      capacity: this.getCapacity(),
      isFull: this.isFull(),
      items: this.getAllItems(),
    };
  }

  _emit(eventName, payload) {
    if (this.eventBus) this.eventBus.emit(eventName, payload);
  }
}
