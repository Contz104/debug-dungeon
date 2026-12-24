/**
 * DEBUG DUNGEON — Modular Reward Generator (Phase 06)
 * Produces 3–4 unique reward choices from configurable reward tables & rarity probabilities.
 * Guarantees coding mode parity (no Apprentice/Veteran drop bias) and zero duplicate offers.
 */

function pickOne(list, rng) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * list.length);
  return list[idx];
}

function formatStatEffect(stat, value) {
  if (stat === 'critChance') return `+${Math.round(value * 100)}% Crit Chance`;
  if (stat === 'maxHp') return `+${value} Max HP`;
  if (stat === 'defense') return `+${value} Defense`;
  return `+${value} Attack`;
}

export class RewardGenerator {
  constructor({ rarityManager, rewardTables, relicManager, itemManager, inventoryManager = null }) {
    this.rarityManager = rarityManager;
    this.rewardTables = rewardTables;
    this.relicManager = relicManager;
    this.itemManager = itemManager;
    this.inventoryManager = inventoryManager;
  }

  generateChoices({
    floor = 1,
    monsterType = 'Syntax',
    monsterRarity = 'normal',
    ownedRelicIds = [],
    goldMultiplier = 1,
    choiceCount = null,
    rng = Math.random,
  } = {}) {
    const table = this.rewardTables.getTable(monsterRarity);
    const targetCount = Math.max(1, Math.min(4, Number(choiceCount) || table.choiceCount || 3));
    const ownedSet = new Set(ownedRelicIds);

    const choices = [];
    const usedKeys = new Set();
    const usedCategories = [];

    let safety = 0;
    while (choices.length < targetCount && safety < 32) {
      safety += 1;

      // Prefer distinct categories first for rich roguelike variety; allow repeats only if pool exhausted
      const category = this.rewardTables.rollCategory({
        monsterRarity,
        monsterType,
        excludeCategories: safety < 18 ? usedCategories : [],
        rng,
      });

      const rarity = this.rarityManager.rollRarity({
        floor,
        rarityShift: table.rarityShift || 0,
        rng,
      });

      const candidate = this._buildCandidate({
        category,
        rarity,
        table,
        floor,
        ownedSet,
        usedKeys,
        goldMultiplier,
        rng,
      });

      if (candidate && !usedKeys.has(candidate.uniqueKey)) {
        usedKeys.add(candidate.uniqueKey);
        usedCategories.push(category);
        choices.push({
          ...candidate,
          rewardId: `rew-${choices.length + 1}-${candidate.uniqueKey}`,
        });
      }
    }

    return choices;
  }

  _buildCandidate({ category, rarity, table, floor, ownedSet, usedKeys, goldMultiplier, rng }) {
    switch (category) {
      case 'relic':
        return this._buildRelicChoice({ rarity, ownedSet, usedKeys, rng });
      case 'equipment':
        return this._buildEquipmentChoice({ rarity, usedKeys, rng });
      case 'healing_item':
        return this._buildItemChoice({ itemCategory: 'healing', rarity, usedKeys, rng });
      case 'resource':
        return this._buildItemChoice({ itemCategory: 'resource', rarity, usedKeys, rng });
      case 'temp_buff':
        return this._buildTempBuffChoice({ rarity, usedKeys, rng });
      case 'run_upgrade':
        return this._buildRunUpgradeChoice({ rarity, usedKeys, rng });
      case 'gold':
      default:
        return this._buildGoldChoice({ rarity, table, floor, goldMultiplier, rng });
    }
  }

  _buildGoldChoice({ rarity, table, floor, goldMultiplier, rng }) {
    const [minG, maxG] = table.goldBase || [12, 22];
    const base = minG + Math.floor(rng() * (maxG - minG + 1));
    const scaled = (base + Math.max(0, floor - 1) * (table.goldPerFloor || 3)) * rarity.valueMultiplier;
    const amount = Math.max(5, Math.round(scaled * Math.max(1, goldMultiplier)));

    return {
      uniqueKey: `gold-${rarity.id}-${amount}`,
      type: 'gold',
      name: `${rarity.label} Gold Cache`,
      description: `Collect ${amount} gold coins from the fallen monster.`,
      rarity: rarity.id,
      rarityLabel: rarity.label,
      rarityColor: rarity.color,
      rarityClass: rarity.cssClass,
      icon: 'GOLD',
      effectSummary: `+${amount} Gold`,
      payload: { amount },
    };
  }

  _buildRelicChoice({ rarity, ownedSet, usedKeys, rng }) {
    const catalog = this.relicManager.getCatalog();
    const available = catalog.filter(
      (r) => !r.bossExclusive && !ownedSet.has(r.id) && !usedKeys.has(`relic-${r.id}`)
    );
    if (available.length === 0) return null;

    // Prefer exact rolled rarity; gracefully fall back to nearest available unowned relic
    const exact = available.filter((r) => r.rarity === rarity.id);
    const chosen = pickOne(exact.length > 0 ? exact : available, rng);
    if (!chosen) return null;

    const tier = this.rarityManager.getTier(chosen.rarity);
    return {
      uniqueKey: `relic-${chosen.id}`,
      type: 'relic',
      name: chosen.name,
      description: chosen.description,
      rarity: tier.id,
      rarityLabel: tier.label,
      rarityColor: tier.color,
      rarityClass: tier.cssClass,
      icon: chosen.icon || 'RELIC',
      effectSummary: chosen.triggerCondition
        ? `Relic (Conditional: ${chosen.triggerCondition.replaceAll('_', ' ')})`
        : 'Passive Run Relic',
      payload: { relicId: chosen.id, relic: chosen },
    };
  }

  _buildEquipmentChoice({ rarity, usedKeys, rng }) {
    if (!this.inventoryManager) return null;
    const pool = this.inventoryManager
      .getEquipmentCatalog()
      .filter((eq) => !usedKeys.has(`equip-${eq.id}`));
    if (pool.length === 0) return null;

    const exact = pool.filter((eq) => eq.rarity === rarity.id);
    const chosen = pickOne(exact.length > 0 ? exact : pool, rng);
    if (!chosen) return null;

    const tier = this.rarityManager.getTier(chosen.rarity);
    const statParts = [];
    const s = chosen.stats || {};
    if (s.attack) statParts.push(`+${s.attack} ATK`);
    if (s.defense) statParts.push(`+${s.defense} DEF`);
    if (s.maxHp) statParts.push(`+${s.maxHp} Max HP`);
    if (s.critChance) statParts.push(`+${Math.round(s.critChance * 100)}% CRIT`);
    if (chosen.specialEffect?.label) statParts.push(chosen.specialEffect.label);

    return {
      uniqueKey: `equip-${chosen.id}`,
      type: 'equipment',
      name: chosen.name,
      description: chosen.description,
      rarity: tier.id,
      rarityLabel: tier.label,
      rarityColor: tier.color,
      rarityClass: tier.cssClass,
      icon: chosen.icon || 'GEAR',
      effectSummary: `Equipment (${String(chosen.slot || 'gear').toUpperCase()}): ${statParts.join(' · ') || 'Run Gear'}`,
      payload: { itemId: chosen.id, quantity: 1, item: chosen },
    };
  }

  _buildItemChoice({ itemCategory, rarity, usedKeys, rng }) {
    let catalog = this.itemManager.getCatalog().filter(
      (item) => item.category === itemCategory && !usedKeys.has(`item-${item.id}`)
    );
    if (this.inventoryManager && itemCategory === 'healing') {
      const consExtra = this.inventoryManager
        .getCatalog({ category: 'consumables' })
        .filter((item) => !usedKeys.has(`item-${item.id}`));
      const seen = new Set(catalog.map((i) => i.id));
      for (const extra of consExtra) {
        if (!seen.has(extra.id)) {
          seen.add(extra.id);
          catalog.push(extra);
        }
      }
    }
    if (catalog.length === 0) return null;

    const exact = catalog.filter((i) => i.rarity === rarity.id);
    const chosen = pickOne(exact.length > 0 ? exact : catalog, rng);
    if (!chosen) return null;

    const tier = this.rarityManager.getTier(chosen.rarity);
    const qty = itemCategory === 'resource' ? Math.max(1, Math.round(rarity.valueMultiplier)) : 1;

    return {
      uniqueKey: `item-${chosen.id}`,
      type: itemCategory === 'resource' ? 'resource' : 'item',
      name: qty > 1 ? `${chosen.name} ×${qty}` : chosen.name,
      description: chosen.description,
      rarity: tier.id,
      rarityLabel: tier.label,
      rarityColor: tier.color,
      rarityClass: tier.cssClass,
      icon: chosen.icon || 'ITEM',
      effectSummary:
        chosen.effect?.type === 'heal' || chosen.effect?.type === 'emergency_heal'
          ? `Consumable · Restores ${chosen.effect.value} HP`
          : chosen.effect?.type === 'temp_buff'
            ? `Consumable · Temporary Combat Elixir`
            : `Collectible Resource (+${qty})`,
      payload: { itemId: chosen.id, quantity: qty, item: chosen },
    };
  }

  _buildTempBuffChoice({ rarity, usedKeys, rng }) {
    const templates = this.rewardTables
      .getTempBuffTemplates()
      .filter((t) => !usedKeys.has(`buff-${t.id}`));
    const tpl = pickOne(templates, rng);
    if (!tpl) return null;

    const scaledVal =
      tpl.stat === 'critChance'
        ? Number((tpl.baseValue * rarity.valueMultiplier).toFixed(2))
        : Math.max(1, Math.round(tpl.baseValue * rarity.valueMultiplier));

    return {
      uniqueKey: `buff-${tpl.id}`,
      type: 'temp_buff',
      name: `${rarity.label} ${tpl.name}`,
      description: tpl.description,
      rarity: rarity.id,
      rarityLabel: rarity.label,
      rarityColor: rarity.color,
      rarityClass: rarity.cssClass,
      icon: 'BUFF',
      effectSummary: `${formatStatEffect(tpl.stat, scaledVal)} (${tpl.durationBattles} battles)`,
      payload: {
        id: `${tpl.id}-${Date.now().toString(36)}`,
        name: tpl.name,
        stat: tpl.stat,
        value: scaledVal,
        remainingBattles: tpl.durationBattles,
      },
    };
  }

  _buildRunUpgradeChoice({ rarity, usedKeys, rng }) {
    const templates = this.rewardTables
      .getRunUpgradeTemplates()
      .filter((t) => !usedKeys.has(`upgrade-${t.id}`));
    const tpl = pickOne(templates, rng);
    if (!tpl) return null;

    const scaledVal =
      tpl.stat === 'critChance'
        ? Number((tpl.baseValue * rarity.valueMultiplier).toFixed(2))
        : Math.max(1, Math.round(tpl.baseValue * rarity.valueMultiplier));

    return {
      uniqueKey: `upgrade-${tpl.id}`,
      type: 'run_upgrade',
      name: `${rarity.label} ${tpl.name}`,
      description: tpl.description,
      rarity: rarity.id,
      rarityLabel: rarity.label,
      rarityColor: rarity.color,
      rarityClass: rarity.cssClass,
      icon: 'UPGRADE',
      effectSummary: `Permanent Run Bonus: ${formatStatEffect(tpl.stat, scaledVal)}`,
      payload: {
        id: tpl.id,
        name: tpl.name,
        stat: tpl.stat,
        value: scaledVal,
      },
    };
  }
}
