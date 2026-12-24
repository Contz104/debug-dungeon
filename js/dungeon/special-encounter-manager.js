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
  createEncounter(type, { floor = 1, rng = null } = {}) {
    const f = Math.max(1, Number(floor) || 1);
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
}
