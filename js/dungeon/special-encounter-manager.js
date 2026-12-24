/**
 * DEBUG DUNGEON — Modular Special Encounter Framework (Phase 08)
 * Provides 3 functional special encounters (Rest Area, Treasure Chamber, Ancient Shrine)
 * that respect RunState, HP clamping, currency rules, and RewardManager.
 */

export const SPECIAL_ENCOUNTER_TYPES = Object.freeze([
  'rest-area',
  'treasure-chamber',
  'ancient-shrine',
]);

export class SpecialEncounterManager {
  constructor() {
    this._events = [];
    this._specialEncounters = [];
    this._lastEncounterKey = null;
  }

  setEvents(events = []) {
    this._events = Array.isArray(events) ? events.map((e) => ({ ...e })) : [];
  }

  setSpecialEncounters(specials = []) {
    this._specialEncounters = Array.isArray(specials) ? specials.map((s) => ({ ...s })) : [];
  }

  getEvents() {
    return this._events.map((e) => ({ ...e }));
  }

  getSpecialEncounters() {
    return this._specialEncounters.map((s) => ({ ...s }));
  }

  createEncounter(type, { floor = 1, rng = null, environment = null } = {}) {
    const f = Math.max(1, Number(floor) || 1);

    // Explicit lookup by Phase 13 Event ID or Special Encounter ID
    if (type && !SPECIAL_ENCOUNTER_TYPES.includes(type)) {
      const matchedEvent = this._events.find((e) => e.id === type);
      if (matchedEvent) {
        return {
          ...matchedEvent,
          type: matchedEvent.id,
          isDataDriven: true,
          floor: f,
          choices: matchedEvent.choices.map((c) => ({ ...c })),
        };
      }
      const matchedSpec = this._specialEncounters.find((s) => s.id === type || s.type === type);
      if (matchedSpec) {
        return {
          ...matchedSpec,
          type: matchedSpec.id,
          isDataDriven: true,
          floor: f,
          choices: matchedSpec.choices.map((c) => ({ ...c })),
        };
      }
    }

    // Dynamic endless selection across core special chambers + Phase 13 events & special encounters
    if (!type && (this._events.length > 0 || this._specialEncounters.length > 0)) {
      const eligibleEvents = this._events.filter(
        (e) => f >= (e.floorRange?.min ?? 1) && f <= (e.floorRange?.max ?? 999)
      );
      const eligibleSpecials = this._specialEncounters.filter(
        (s) => f >= (s.appearance?.minFloor ?? 1)
      );

      const envPreferred = environment?.specialEncounterPool?.length
        ? eligibleSpecials.filter((s) => environment.specialEncounterPool.includes(s.id))
        : [];

      const pool = [
        ...SPECIAL_ENCOUNTER_TYPES.map((k) => ({ kind: 'core', key: k })),
        ...eligibleEvents.map((e) => ({ kind: 'event', key: e.id, def: e })),
        ...(envPreferred.length > 0 ? envPreferred : eligibleSpecials).map((s) => ({
          kind: 'special',
          key: s.id,
          def: s,
        })),
      ];

      const nonRepeating = pool.filter((entry) => entry.key !== this._lastEncounterKey);
      const pickPool = nonRepeating.length > 0 ? nonRepeating : pool;
      const chosen = rng ? rng.pick(pickPool) : pickPool[(f - 1) % pickPool.length];
      this._lastEncounterKey = chosen.key;

      if (chosen.kind === 'event' || chosen.kind === 'special') {
        return {
          ...chosen.def,
          type: chosen.def.id,
          isDataDriven: true,
          floor: f,
          choices: chosen.def.choices.map((c) => ({ ...c })),
        };
      }
      type = chosen.key;
    }

    const chosenType = SPECIAL_ENCOUNTER_TYPES.includes(type)
      ? type
      : rng
        ? rng.pick(SPECIAL_ENCOUNTER_TYPES)
        : SPECIAL_ENCOUNTER_TYPES[(f - 1) % SPECIAL_ENCOUNTER_TYPES.length];

    if (chosenType === 'rest-area') {
      return {
        id: `spec-rest-f${f}`,
        type: 'rest-area',
        name: 'Campfire Rest Area',
        description: 'A quiet alcove warmed by pale golden flames. Catch your breath or study etched runes.',
        icon: 'CAMP',
        choices: [
          {
            id: 'rest-heal',
            label: 'Rest by the Fire',
            effectText: 'Restore 35% of your Maximum HP.',
          },
          {
            id: 'rest-study',
            label: 'Study Arcane Runes',
            effectText: 'Gain +1 permanent Attack for this run.',
          },
        ],
      };
    }

    if (chosenType === 'treasure-chamber') {
      const goldAmount = 20 + f * 5;
      return {
        id: `spec-treasure-f${f}`,
        type: 'treasure-chamber',
        name: 'Treasure Chamber',
        description: 'An unguarded obsidian vault filled with glinting chests and a humming relic pedestal.',
        icon: 'CHEST',
        choices: [
          {
            id: 'treasure-gold',
            label: 'Open Gilded Chest',
            effectText: `Claim +${goldAmount} Gold and 1 Syntax Salve.`,
            goldAmount,
          },
          {
            id: 'treasure-relic',
            label: 'Claim Relic Pedestal',
            effectText: 'Gain a random unowned Relic at the cost of 15% current HP (never lethal).',
          },
        ],
      };
    }

    return {
      id: `spec-shrine-f${f}`,
      type: 'ancient-shrine',
      name: 'Ancient Shrine',
      description: 'A mystic purple obelisk offering run-long vitality in exchange for gold, or a fleeting blessing.',
      icon: 'SHRINE',
      choices: [
        {
          id: 'shrine-offer',
          label: 'Offer 20 Gold',
          effectText: 'Spend 20 Gold for +15 permanent Max HP (requires 20 Gold).',
          goldCost: 20,
        },
        {
          id: 'shrine-blessing',
          label: 'Accept Free Blessing',
          effectText: 'Gain +10% Crit Chance for your next 2 battles.',
        },
      ],
    };
  }

  /**
   * Resolves a player's special encounter decision strictly through RunState & RewardManager.
   */
  resolveChoice({ encounter, choiceId, runState, rewardManager, rng = null }) {
    if (!encounter || !Array.isArray(encounter.choices)) {
      return { success: false, message: 'Invalid special encounter.' };
    }
    const choice = encounter.choices.find((c) => c.id === choiceId);
    if (!choice) {
      return { success: false, message: `Unknown special encounter choice "${choiceId}".` };
    }

    // Phase 13 data-driven Event / Special Encounter choice resolution
    if (encounter.isDataDriven || choice.consequences || choice.rewards) {
      return this._resolveDataDrivenChoice({ choice, runState, rewardManager, rng });
    }

    switch (choice.id) {
      case 'rest-heal': {
        const healAmt = Math.max(10, Math.round(runState.playerMaxHp * 0.35));
        const before = runState.playerHp;
        runState.playerHp = Math.min(runState.playerMaxHp, runState.playerHp + healAmt);
        const gained = runState.playerHp - before;
        return {
          success: true,
          summary: `Rested at Campfire and restored +${gained} HP (${runState.playerHp}/${runState.playerMaxHp} HP).`,
        };
      }

      case 'rest-study': {
        rewardManager.permanentUpgrades.push({
          id: `camp-atk-${Date.now().toString(36)}`,
          name: 'Campfire Study',
          stat: 'attack',
          value: 1,
        });
        return {
          success: true,
          summary: 'Studied ancient runes and gained +1 permanent Attack for this run.',
        };
      }

      case 'treasure-gold': {
        const mods = rewardManager.getCombatModifiers({
          playerHp: runState.playerHp,
          maxHp: runState.playerMaxHp,
        });
        const totalGold = Math.round((choice.goldAmount || 25) * Math.max(1, mods.goldMultiplier));
        rewardManager.currencyManager.addGold(totalGold, 'treasure-chamber');
        if (rewardManager.itemManager.getDefinition('item-syntax-salve')) {
          rewardManager.itemManager.addItem('item-syntax-salve', 1);
        }
        return {
          success: true,
          summary: `Opened the gilded chest for +${totalGold} Gold and 1 Syntax Salve!`,
        };
      }

      case 'treasure-relic': {
        const owned = new Set(rewardManager.relicManager.getOwnedIds());
        const pool = rewardManager.relicManager
          .getCatalog()
          .filter((r) => !r.bossExclusive && !owned.has(r.id));

        if (pool.length === 0) {
          const fallbackGold = 35;
          rewardManager.currencyManager.addGold(fallbackGold, 'treasure-fallback');
          return {
            success: true,
            summary: `All standard relics owned — claimed +${fallbackGold} Gold instead.`,
          };
        }

        const picked = rng ? rng.pick(pool) : pool[0];
        const hpCost = Math.max(1, Math.floor(runState.playerHp * 0.15));
        runState.playerHp = Math.max(1, runState.playerHp - hpCost);
        rewardManager.relicManager.addRelic(picked.id);
        return {
          success: true,
          summary: `Paid ${hpCost} HP at the pedestal and acquired Relic: ${picked.name}!`,
        };
      }

      case 'shrine-offer': {
        const cost = choice.goldCost || 20;
        const spend = rewardManager.currencyManager.removeGold(cost, 'ancient-shrine');
        if (!spend.success) {
          return {
            success: false,
            message: `Not enough gold (requires ${cost} Gold; you have ${rewardManager.currencyManager.getGold()} Gold).`,
          };
        }
        rewardManager.permanentUpgrades.push({
          id: `shrine-hp-${Date.now().toString(36)}`,
          name: 'Shrine Vitality',
          stat: 'maxHp',
          value: 15,
        });
        runState.playerMaxHp += 15;
        runState.playerHp = Math.min(runState.playerMaxHp, runState.playerHp + 15);
        return {
          success: true,
          summary: `Offered ${cost} Gold at the Shrine for +15 Max HP (${runState.playerHp}/${runState.playerMaxHp} HP)!`,
        };
      }

      case 'shrine-blessing': {
        rewardManager.tempBuffs.push({
          id: `shrine-crit-${Date.now().toString(36)}`,
          name: 'Shrine Focus',
          stat: 'critChance',
          value: 0.1,
          remainingBattles: 2,
        });
        return {
          success: true,
          summary: 'Received Shrine Focus: +10% Crit Chance for your next 2 battles!',
        };
      }

      default:
        return { success: false, message: 'Unsupported choice.' };
    }
  }

  _resolveDataDrivenChoice({ choice, runState, rewardManager, rng = null }) {
    const req = choice.requirements || {};
    const cons = choice.consequences || {};
    const rew = choice.rewards || {};

    // 1. Validate requirements transparently before deducting anything
    const goldCost = Math.max(0, Number(cons.goldCost ?? req.gold ?? 0));
    if (goldCost > 0 && !rewardManager.currencyManager.hasGold(goldCost)) {
      return {
        success: false,
        message: `Requires ${goldCost} Gold (you currently have ${rewardManager.currencyManager.getGold()} Gold).`,
      };
    }

    if (req.minHp && runState.playerHp < req.minHp) {
      return {
        success: false,
        message: `Requires at least ${req.minHp} HP (you currently have ${runState.playerHp} HP).`,
      };
    }

    // 2. Apply consequences cleanly (HP costs are always non-lethal, min 1 HP)
    const notes = [];
    if (goldCost > 0) {
      rewardManager.currencyManager.removeGold(goldCost, 'dungeon-event');
      notes.push(`spent ${goldCost} Gold`);
    }
    if (cons.hpCost > 0) {
      const loss = Math.min(Math.max(0, runState.playerHp - 1), Math.floor(cons.hpCost));
      runState.playerHp = Math.max(1, runState.playerHp - loss);
      notes.push(`paid ${loss} HP`);
    }
    if (cons.hpPercentCost > 0) {
      const loss = Math.max(1, Math.floor(runState.playerHp * cons.hpPercentCost));
      const applied = Math.min(Math.max(0, runState.playerHp - 1), loss);
      runState.playerHp = Math.max(1, runState.playerHp - applied);
      notes.push(`paid ${applied} HP`);
    }

    // 3. Apply rewards through existing RewardManager / InventoryManager / RunState
    if (rew.gold > 0) {
      const mods = rewardManager.getCombatModifiers({
        playerHp: runState.playerHp,
        maxHp: runState.playerMaxHp,
      });
      const totalGold = Math.round(rew.gold * Math.max(1, mods.goldMultiplier));
      rewardManager.currencyManager.addGold(totalGold, 'dungeon-event');
      notes.push(`+${totalGold} Gold`);
    }

    if (rew.healFlat > 0) {
      const before = runState.playerHp;
      runState.playerHp = Math.min(runState.playerMaxHp, runState.playerHp + Math.floor(rew.healFlat));
      notes.push(`+${runState.playerHp - before} HP`);
    }

    if (rew.healPercent > 0) {
      const amt = Math.max(1, Math.round(runState.playerMaxHp * rew.healPercent));
      const before = runState.playerHp;
      runState.playerHp = Math.min(runState.playerMaxHp, runState.playerHp + amt);
      notes.push(`+${runState.playerHp - before} HP`);
    }

    if (Array.isArray(rew.items)) {
      for (const entry of rew.items) {
        const qty = entry.quantity || 1;
        if (rewardManager.inventoryManager && rewardManager.inventoryManager.getDefinition(entry.id)) {
          const added = rewardManager.inventoryManager.addItem(entry.id, qty);
          if (added.success) {
            const def = rewardManager.inventoryManager.getDefinition(entry.id);
            notes.push(`+${added.added} ${def.name}`);
          }
        } else if (rewardManager.itemManager.getDefinition(entry.id)) {
          const added = rewardManager.itemManager.addItem(entry.id, qty);
          if (added.added > 0) {
            notes.push(`+${added.added} ${rewardManager.itemManager.getDefinition(entry.id).name}`);
          }
        }
      }
    }

    if (rew.randomRelic) {
      const owned = new Set(rewardManager.relicManager.getOwnedIds());
      const pool = rewardManager.relicManager.getCatalog().filter((r) => !r.bossExclusive && !owned.has(r.id));
      if (pool.length > 0) {
        const picked = rng ? rng.pick(pool) : pool[0];
        rewardManager.relicManager.addRelic(picked.id);
        notes.push(`Relic: ${picked.name}`);
      } else {
        rewardManager.currencyManager.addGold(40, 'relic-fallback');
        notes.push('+40 Gold (all standard relics owned)');
      }
    }

    if (rew.randomEquipment && rewardManager.inventoryManager) {
      const eqPool = rewardManager.inventoryManager.getEquipmentCatalog();
      if (eqPool.length > 0) {
        const picked = rng ? rng.pick(eqPool) : eqPool[0];
        const res = rewardManager.inventoryManager.addItem(picked.id, 1);
        if (res.success) {
          notes.push(`Equipment: ${picked.name}`);
        } else {
          rewardManager.currencyManager.addGold(35, 'equip-full-fallback');
          notes.push('+35 Gold (inventory full)');
        }
      }
    }

    if (rew.runUpgrade) {
      rewardManager.permanentUpgrades.push({
        id: `evt-upg-${Date.now().toString(36)}`,
        ...rew.runUpgrade,
      });
      if (rew.runUpgrade.stat === 'maxHp') {
        runState.playerMaxHp += rew.runUpgrade.value;
        runState.playerHp = Math.min(runState.playerMaxHp, runState.playerHp + rew.runUpgrade.value);
      }
      notes.push(`+${rew.runUpgrade.value} ${rew.runUpgrade.stat}`);
    }

    if (rew.tempBuff) {
      rewardManager.tempBuffs.push({
        id: `evt-buff-${Date.now().toString(36)}`,
        name: rew.tempBuff.name,
        stat: rew.tempBuff.stat,
        value: rew.tempBuff.value,
        remainingBattles: rew.tempBuff.durationBattles || 2,
      });
      notes.push(`Buff: ${rew.tempBuff.name}`);
    }

    return {
      success: true,
      summary: `${choice.label}: ${notes.join(', ') || 'completed'}.`,
    };
  }
}
