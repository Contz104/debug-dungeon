/**
 * DEBUG DUNGEON — Consumable Usage & Temporary Effect Manager (Phase 10)
 * Consumes healing potions, emergency recovery kits, and combat elixirs safely.
 * Enforces state restrictions, quantity checks, and non-stacking temporary effects.
 */

import { applyPlayerHeal, isPlayerAlive } from '../combat/player-combat.js';

export class ConsumableManager {
  constructor({ inventoryManager, eventBus = null }) {
    this.inventoryManager = inventoryManager;
    this.eventBus = eventBus;
    this.activeBuffs = []; // [{ buffKey, itemId, name, stat, value, remainingBattles }]
  }

  getActiveBuffs() {
    return this.activeBuffs.map((b) => ({ ...b }));
  }

  hasActiveBuff(buffKey) {
    return this.activeBuffs.some((b) => b.buffKey === buffKey && b.remainingBattles > 0);
  }

  /**
   * Uses a consumable item from inventory against either a live Combat player or active RunState.
   */
  useConsumable(
    itemId,
    {
      inCombat = false,
      runActive = false,
      combatPlayer = null,
      runState = null,
      healMultiplier = 1,
    } = {}
  ) {
    if (!inCombat && !runActive) {
      return {
        success: false,
        reason: 'Consumables can only be used during an active dungeon run or combat.',
      };
    }

    const owned = this.inventoryManager.getItem(itemId);
    if (!owned || owned.quantity < 1) {
      return { success: false, reason: 'Consumable is unavailable in inventory.' };
    }

    const effect = owned.effect;
    const isConsumable =
      owned.inventoryCategory === 'consumables' ||
      owned.category === 'consumables' ||
      owned.category === 'consumable' ||
      owned.category === 'healing';

    if (!isConsumable || !effect) {
      return { success: false, reason: `"${owned.name}" is not a usable consumable item.` };
    }

    // Check target vitality
    if (inCombat && combatPlayer && !isPlayerAlive(combatPlayer)) {
      return { success: false, reason: 'Defeated players cannot use consumables.' };
    }
    if (!inCombat && runState && runState.playerHp <= 0) {
      return { success: false, reason: 'Cannot use consumables after defeat.' };
    }

    // 1. Immediate Heal or Emergency Recovery
    if (effect.type === 'heal' || effect.type === 'emergency_heal') {
      const targetHp = inCombat && combatPlayer ? combatPlayer.hp : runState?.playerHp ?? 0;
      const targetMaxHp = inCombat && combatPlayer ? combatPlayer.maxHp : runState?.playerMaxHp ?? 100;
      const hasDebuffs = Boolean(
        effect.clearDebuffs && inCombat && combatPlayer && Array.isArray(combatPlayer.debuffs) && combatPlayer.debuffs.length > 0
      );

      if (targetHp >= targetMaxHp && !hasDebuffs) {
        return { success: false, reason: 'HP is already full; consumable not wasted.' };
      }

      const scaledHeal = Math.max(1, Math.round((Number(effect.value) || 0) * Math.max(0.5, Number(healMultiplier) || 1)));
      let healed = 0;
      let clearedDebuffs = 0;

      if (inCombat && combatPlayer) {
        const res = applyPlayerHeal(combatPlayer, scaledHeal);
        healed = res.healed;
        if (effect.clearDebuffs && Array.isArray(combatPlayer.debuffs)) {
          clearedDebuffs = combatPlayer.debuffs.length;
          combatPlayer.debuffs = [];
        }
        if (runState) {
          runState.playerHp = Math.min(runState.playerMaxHp, combatPlayer.hp);
        }
      } else if (runState) {
        const before = runState.playerHp;
        runState.playerHp = Math.min(runState.playerMaxHp, runState.playerHp + scaledHeal);
        healed = runState.playerHp - before;
      }

      this.inventoryManager.removeItem(itemId, 1);

      const summary =
        clearedDebuffs > 0
          ? `Used ${owned.name}: restored +${healed} HP and cleared ${clearedDebuffs} debuff(s).`
          : `Used ${owned.name}: restored +${healed} HP.`;

      this._emit('consumable:used', { item: owned, healed, clearedDebuffs, summary });
      return { success: true, kind: effect.type, healed, clearedDebuffs, summary };
    }

    // 2. Temporary Combat Buff (prevents duplicate stacking of the same buffKey)
    if (effect.type === 'temp_buff') {
      const buffKey = effect.buffKey || `cons_${owned.id}`;
      if (this.hasActiveBuff(buffKey)) {
        return {
          success: false,
          reason: `${owned.name} effect is already active and cannot stack.`,
        };
      }

      const buff = {
        buffKey,
        itemId: owned.id,
        name: owned.name,
        stat: effect.stat,
        value: Number(effect.value) || 0,
        remainingBattles: Math.max(1, Math.floor(Number(effect.durationBattles) || 2)),
      };

      this.inventoryManager.removeItem(itemId, 1);
      this.activeBuffs.push(buff);

      const valLabel =
        buff.stat === 'critChance' ? `+${Math.round(buff.value * 100)}% CRIT` : `+${buff.value} ${buff.stat.toUpperCase()}`;
      const summary = `Used ${owned.name}: ${valLabel} for ${buff.remainingBattles} battle(s).`;

      this._emit('consumable:used', { item: owned, buff, summary });
      return { success: true, kind: 'temp_buff', buff, summary };
    }

    return { success: false, reason: `Unsupported consumable effect "${effect.type}".` };
  }

  /**
   * Decrements active consumable temporary buff durations at battle end and clears expired ones.
   */
  tickBattleEnd() {
    const expired = [];
    const remaining = [];
    for (const buff of this.activeBuffs) {
      const next = (buff.remainingBattles ?? 0) - 1;
      if (next > 0) {
        remaining.push({ ...buff, remainingBattles: next });
      } else {
        expired.push(buff);
      }
    }
    this.activeBuffs = remaining;
    if (expired.length > 0) {
      this._emit('consumable:buffs-expired', { expired });
    }
    return expired;
  }

  reset() {
    this.activeBuffs = [];
    this._emit('consumable:reset', {});
  }

  _emit(eventName, payload) {
    if (this.eventBus) this.eventBus.emit(eventName, payload);
  }
}
