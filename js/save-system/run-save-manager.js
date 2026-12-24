/**
 * DEBUG DUNGEON — Active Run Checkpoint Save & Restore Manager (Phase 14)
 * Captures and restores temporary active runs (floor, seed, HP, encounter, inventory,
 * equipment, relics, buffs, currency, active skill build) without corrupting permanent data.
 */

import { SeededRandom } from '../dungeon/random-generator.js';
import { RUN_LIFECYCLE } from '../dungeon/run-state.js';
import { validateActiveRunSnapshot } from './save-schema.js';

export class RunSaveManager {
  /**
   * Captures a validated JSON-serializable snapshot of the currently active run.
   * Returns null if no run is active.
   */
  captureActiveRun({
    runManager,
    rewardManager,
    inventoryManager = null,
    equipmentManager = null,
    consumableManager = null,
    skillManager = null,
  }) {
    if (!runManager) return null;
    const snap = runManager.getSnapshot();
    if (!snap?.run || snap.run.runStatus !== RUN_LIFECYCLE.ACTIVE) {
      return null;
    }

    const equippedSlots = {};
    if (equipmentManager) {
      const eq = equipmentManager.getEquipped();
      for (const [slotId, item] of Object.entries(eq)) {
        equippedSlots[slotId] = item ? item.id : null;
      }
    }

    const inventoryEntries = inventoryManager
      ? inventoryManager.getAllItems().map((it) => ({ id: it.id, quantity: it.quantity }))
      : [];

    const payload = {
      savedAt: new Date().toISOString(),
      run: snap.run,
      floor: snap.floor,
      encounter: snap.encounter,
      bossHistory: {
        lastBossId: runManager.bossScheduler?.lastBossId || null,
        lastMiniBossId: runManager.bossScheduler?.lastMiniBossId || null,
      },
      reward: {
        gold: rewardManager?.currencyManager?.getGold() || 0,
        resources: rewardManager?.currencyManager?.getResources() || {},
        ownedRelicIds: rewardManager?.relicManager?.getOwnedIds() || [],
        tempBuffs: rewardManager?.tempBuffs?.map((b) => ({ ...b })) || [],
        permanentUpgrades: rewardManager?.permanentUpgrades?.map((u) => ({ ...u })) || [],
        pendingOffer: rewardManager?.getPendingOffer() || null,
      },
      inventory: inventoryEntries,
      equipment: equippedSlots,
      consumableBuffs: consumableManager ? consumableManager.getActiveBuffs() : [],
      activeBuildId: skillManager ? skillManager.buildManager.getActiveBuild().id : null,
    };

    const check = validateActiveRunSnapshot(payload);
    return check.valid ? payload : null;
  }

  /**
   * Restores a validated active run snapshot back into all live gameplay managers.
   * Strictly rejects invalid/corrupted snapshots and never double-counts totalRuns.
   */
  restoreActiveRun(
    snapshot,
    {
      runManager,
      rewardManager,
      inventoryManager = null,
      equipmentManager = null,
      consumableManager = null,
      skillManager = null,
    }
  ) {
    const check = validateActiveRunSnapshot(snapshot);
    if (!check.valid) {
      return { restored: false, reason: check.reason };
    }

    // 1. Reset temporary run subsystems cleanly before hydrating
    rewardManager.resetRun();
    equipmentManager?.reset();
    inventoryManager?.reset();
    consumableManager?.reset();

    // 2. Restore run gold, resources, relics, upgrades, buffs & pending reward offer
    const rew = snapshot.reward || {};
    if (rew.gold > 0) rewardManager.currencyManager.addGold(rew.gold, 'save-restore');
    for (const [resKey, amt] of Object.entries(rew.resources || {})) {
      if (amt > 0) rewardManager.currencyManager.addResource(resKey, amt);
    }
    for (const relicId of rew.ownedRelicIds || []) {
      if (rewardManager.relicManager.getDefinition(relicId)) {
        rewardManager.relicManager.addRelic(relicId);
      }
    }
    rewardManager.tempBuffs = Array.isArray(rew.tempBuffs) ? rew.tempBuffs.map((b) => ({ ...b })) : [];
    rewardManager.permanentUpgrades = Array.isArray(rew.permanentUpgrades)
      ? rew.permanentUpgrades.map((u) => ({ ...u }))
      : [];
    rewardManager.pendingOffer = rew.pendingOffer ? structuredClone(rew.pendingOffer) : null;

    // 3. Restore Inventory & Equipped 7 Slots
    if (inventoryManager) {
      for (const entry of snapshot.inventory || []) {
        if (entry?.id && inventoryManager.getDefinition(entry.id)) {
          inventoryManager.addItem(entry.id, entry.quantity || 1);
        }
      }
    }

    if (equipmentManager && inventoryManager) {
      for (const [slotId, itemId] of Object.entries(snapshot.equipment || {})) {
        if (!itemId || !inventoryManager.getDefinition(itemId)) continue;
        // Temporarily add to inventory & equip into exact slot cleanly
        const hadSpace = inventoryManager.canAcceptItem(itemId);
        if (!hadSpace) {
          inventoryManager.setCapacity(inventoryManager.getCapacity() + 1);
        }
        inventoryManager.addItem(itemId, 1);
        equipmentManager.equip(itemId, slotId);
        if (!hadSpace) {
          inventoryManager.setCapacity(Math.max(1, inventoryManager.getCapacity() - 1));
        }
      }
    }

    if (consumableManager && Array.isArray(snapshot.consumableBuffs)) {
      consumableManager.activeBuffs = snapshot.consumableBuffs
        .filter((b) => b && (b.remainingBattles ?? 0) > 0)
        .map((b) => ({ ...b }));
    }

    if (skillManager && snapshot.activeBuildId) {
      skillManager.buildManager.switchPreset(snapshot.activeBuildId, { inCombat: false });
    }

    // 4. Restore RunManager, SeededRandom, FloorManager, BossScheduler, EncounterManager, RunState
    const r = snapshot.run;
    runManager.rng = new SeededRandom(r.seed);
    runManager.bossScheduler.resetHistory();
    if (snapshot.bossHistory) {
      runManager.bossScheduler.lastBossId = snapshot.bossHistory.lastBossId || null;
      runManager.bossScheduler.lastMiniBossId = snapshot.bossHistory.lastMiniBossId || null;
    }

    const rs = runManager.runState;
    rs.runId = r.runId;
    rs.seed = r.seed;
    rs.playerName = r.playerName || 'Adventurer';
    rs.codingMode = r.codingMode;
    rs.currentFloor = r.currentFloor;
    rs.environment = r.environment ? { ...r.environment } : null;
    rs.playerHp = r.playerHp;
    rs.playerMaxHp = r.playerMaxHp;
    rs.playerStats = r.playerStats ? { ...r.playerStats } : rs.playerStats;
    rs.encounterHistory = Array.isArray(r.encounterHistory) ? r.encounterHistory.slice() : [];
    rs.defeatedMonsters = r.defeatedMonsters || 0;
    rs.defeatedElites = r.defeatedElites || 0;
    rs.defeatedMiniBosses = r.defeatedMiniBosses || 0;
    rs.defeatedBosses = r.defeatedBosses || 0;
    rs.challengesSolved = r.challengesSolved || 0;
    rs.runStatus = RUN_LIFECYCLE.ACTIVE;
    rs.startedAt = r.startedAt || new Date().toISOString();
    rs.endedAt = null;
    rs.finalResult = null;
    rs.syncLoot(rewardManager.getSnapshot());
    // Restore exact saved HP after syncLoot
    rs.playerMaxHp = Math.max(rs.playerMaxHp, r.playerMaxHp);
    rs.playerHp = Math.max(1, Math.min(rs.playerMaxHp, r.playerHp));

    // Floor & Encounter State
    const fState = snapshot.floor || {};
    runManager.floorManager.currentFloor = r.currentFloor;
    runManager.floorManager.floorCompleted = Boolean(fState.floorCompleted);
    runManager.floorManager.locked = false;

    if (snapshot.encounter?.encounter) {
      runManager.encounterManager.currentEncounter = structuredClone(snapshot.encounter.encounter);
      runManager.encounterManager.status = snapshot.encounter.status || 'ready';
    } else {
      runManager._generateCurrentFloor();
    }

    runManager._emit('run:updated');
    return { restored: true, snapshot: runManager.getSnapshot() };
  }
}
