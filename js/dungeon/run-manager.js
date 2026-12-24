/**
 * DEBUG DUNGEON — Endless Run Loop Coordinator (Phase 08)
 * Orchestrates Start Run -> Floor Generation -> Combat/Special Encounter -> Reward -> Next Floor -> Defeat.
 */

import { SeededRandom } from './random-generator.js';
import { FloorManager } from './floor-manager.js';
import { BossScheduler } from './boss-scheduler.js';
import { DifficultyScaler } from './difficulty-scaler.js';
import { EnvironmentManager } from './environment-manager.js';
import { SpecialEncounterManager } from './special-encounter-manager.js';
import { EncounterGenerator } from './encounter-generator.js';
import { EncounterManager, ENCOUNTER_STATUS } from './encounter-manager.js';
import { RunState, RUN_LIFECYCLE } from './run-state.js';

export class RunManager {
  constructor({
    eventBus = null,
    encounterCatalog,
    rewardManager,
    profileStore = null,
    progressionManager = null,
    inventoryManager = null,
    equipmentManager = null,
    consumableManager = null,
    skillManager = null,
  }) {
    this.eventBus = eventBus;
    this.encounterCatalog = encounterCatalog;
    this.rewardManager = rewardManager;
    this.profileStore = profileStore;
    this.progressionManager = progressionManager;
    this.inventoryManager = inventoryManager;
    this.equipmentManager = equipmentManager;
    this.consumableManager = consumableManager;
    this.skillManager = skillManager;

    this.floorManager = new FloorManager();
    this.bossScheduler = new BossScheduler();
    this.difficultyScaler = new DifficultyScaler();
    this.environmentManager = new EnvironmentManager();
    this.specialEncounterManager = new SpecialEncounterManager();
    this.encounterManager = new EncounterManager();
    this.runState = new RunState();

    this.encounterGenerator = new EncounterGenerator({
      bossScheduler: this.bossScheduler,
      difficultyScaler: this.difficultyScaler,
      environmentManager: this.environmentManager,
      specialEncounterManager: this.specialEncounterManager,
      encounterCatalog: this.encounterCatalog,
    });

    this.rng = null;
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

    const [envs, cfg, events, specialEncounters] = await Promise.all([
      fetcher('dungeon/environments.json'),
      fetcher('dungeon/dungeon-config.json'),
      fetcher('dungeon/events.json').catch(() => []),
      fetcher('dungeon/special-encounters.json').catch(() => []),
    ]);

    if (Array.isArray(envs)) this.environmentManager.setEnvironments(envs);
    if (cfg?.environmentSpanFloors) this.environmentManager.spanFloors = cfg.environmentSpanFloors;
    if (cfg?.bossSchedule) this.bossScheduler.setConfig(cfg.bossSchedule);
    if (cfg?.scaling) this.difficultyScaler.setConfig(cfg.scaling);
    if (cfg?.encounterTables) this.encounterGenerator.setEncounterTables(cfg.encounterTables);
    if (Array.isArray(events)) this.specialEncounterManager.setEvents(events);
    if (Array.isArray(specialEncounters)) this.specialEncounterManager.setSpecialEncounters(specialEncounters);

    this.loaded = true;
    return true;
  }

  startRun({ codingMode = 'veteran', seed = null, playerName = 'Adventurer' } = {}) {
    this.rng = new SeededRandom(seed);
    this.bossScheduler.resetHistory();
    this.rewardManager.resetRun();
    this.equipmentManager?.reset();
    this.inventoryManager?.reset();
    this.consumableManager?.reset();

    this.runState.start({
      codingMode,
      seed: this.rng.getSeed(),
      playerName,
    });
    this.floorManager.startRun();
    this.encounterManager.reset();

    if (this.profileStore) {
      const prof = this.profileStore.getProfile();
      this.profileStore.update({
        totalRuns: (prof.totalRuns || 0) + 1,
        highestFloor: Math.max(prof.highestFloor || 0, 1),
      });
    }

    this._generateCurrentFloor();
    this._emit('run:started');
    return this.getSnapshot();
  }

  _generateCurrentFloor() {
    const floor = this.floorManager.currentFloor;
    const enc = this.encounterGenerator.generateFloorEncounter({
      floor,
      rng: this.rng,
    });
    this.runState.currentFloor = floor;
    this.runState.environment = enc.environment;
    this.encounterManager.loadEncounter(enc);
    this.runState.syncLoot(this.rewardManager.getSnapshot());
    return enc;
  }

  beginCurrentEncounter() {
    if (this.runState.runStatus !== RUN_LIFECYCLE.ACTIVE) {
      return { ok: false, reason: 'No active dungeon run.' };
    }
    const res = this.encounterManager.startEncounter();
    if (!res.ok) return res;
    this._emit('run:updated');
    return res;
  }

  resolveSpecialChoice(choiceId) {
    if (this.runState.runStatus !== RUN_LIFECYCLE.ACTIVE) {
      return { success: false, message: 'No active dungeon run.' };
    }
    const enc = this.encounterManager.currentEncounter;
    if (!enc || enc.type !== 'special') {
      return { success: false, message: 'Current encounter is not a special encounter.' };
    }
    if (this.encounterManager.isResolved()) {
      return { success: false, message: 'Special encounter already completed.' };
    }

    const res = this.specialEncounterManager.resolveChoice({
      encounter: enc,
      choiceId,
      runState: this.runState,
      rewardManager: this.rewardManager,
      rng: this.rng.fork(`special-${enc.floor}`),
    });

    if (!res.success) return res;

    this.runState.syncLoot(this.rewardManager.getSnapshot());
    this.runState.recordHistory({
      type: 'special',
      name: enc.specialEncounter.name,
      outcome: res.summary,
    });
    this.encounterManager.markResolved();
    this.floorManager.markFloorCompleted();
    this._emit('run:updated');
    return { ...res, snapshot: this.getSnapshot() };
  }

  /**
   * Called when Phase 05/07 Combat ends during an endless run.
   */
  handleCombatResult(combatResult) {
    if (this.runState.runStatus !== RUN_LIFECYCLE.ACTIVE) {
      return { handled: false, reason: 'No active dungeon run.' };
    }
    const enc = this.encounterManager.currentEncounter;
    if (!combatResult) return { handled: false, reason: 'Missing combatResult.' };

    this.runState.playerHp = Math.max(0, Math.min(this.runState.playerMaxHp, combatResult.player?.remainingHp ?? this.runState.playerHp));
    this.runState.challengesSolved += Number(combatResult.challengesSolved) || 0;

    if (combatResult.victory) {
      this.runState.defeatedMonsters += 1;
      const tier = enc?.type || combatResult.monster?.tier || 'normal';
      if (tier === 'boss') {
        this.runState.defeatedBosses += 1;
      } else if (tier === 'miniboss') {
        this.runState.defeatedMiniBosses += 1;
      } else if (tier === 'elite') {
        this.runState.defeatedElites += 1;
      }

      this.runState.recordHistory({
        type: enc?.type || 'combat',
        name: combatResult.monster?.name || 'Monster',
        outcome: `Victory in ${combatResult.turnsTaken} turn(s)`,
      });

      this.encounterCatalog.createRewardOffer({
        rewardManager: this.rewardManager,
        combatResult,
        enemy: enc?.enemy || combatResult.monster,
        floor: this.floorManager.currentFloor,
        rng: () => this.rng.next(),
      });

      this.runState.syncLoot(this.rewardManager.getSnapshot());
      this.encounterManager.markAwaitingReward();
      this.floorManager.markFloorCompleted();
      this._emit('run:updated');
      return { handled: true, outcome: 'victory', snapshot: this.getSnapshot() };
    }

    // Defeat: end run, preserve finalResult, lock floor progression, update permanent highestFloor
    this.runState.recordHistory({
      type: enc?.type || 'combat',
      name: combatResult.monster?.name || 'Monster',
      outcome: `Defeated on Floor ${this.floorManager.currentFloor}`,
    });
    this.floorManager.lockProgression();
    this.encounterManager.markResolved();
    const finalResult = this.runState.finalize(RUN_LIFECYCLE.DEFEAT);
    let progression = null;

    if (this.progressionManager) {
      progression = this.progressionManager.processCompletedRun(finalResult);
    } else if (this.profileStore) {
      const prof = this.profileStore.getProfile();
      this.profileStore.update({
        highestFloor: Math.max(prof.highestFloor || 0, finalResult.finalFloor),
      });
    }

    this._emit('run:ended');
    return { handled: true, outcome: 'defeat', finalResult, progression, snapshot: this.getSnapshot() };
  }

  onRewardClaimed() {
    if (this.runState.runStatus !== RUN_LIFECYCLE.ACTIVE) return;
    this.runState.syncLoot(this.rewardManager.getSnapshot());
    if (this.encounterManager.status === ENCOUNTER_STATUS.AWAITING_REWARD) {
      this.encounterManager.markResolved();
    }
    this._emit('run:updated');
  }

  advanceToNextFloor() {
    if (this.runState.runStatus !== RUN_LIFECYCLE.ACTIVE) {
      return { ok: false, reason: 'Run is not active; cannot advance floors.' };
    }
    if (this.encounterManager.status === ENCOUNTER_STATUS.AWAITING_REWARD) {
      return { ok: false, reason: 'Claim your victory reward before advancing to the next floor.' };
    }

    const adv = this.floorManager.advanceFloor();
    if (!adv.ok) return adv;

    // Apply Survival Utility skill (Camp Recovery) on floor advance cleanly
    if (this.skillManager) {
      const pasMods = this.skillManager.getPassiveModifiers({
        playerHp: this.runState.playerHp,
        maxHp: this.runState.playerMaxHp,
      });
      if (pasMods.floorAdvanceHealRatio > 0 && this.runState.playerHp < this.runState.playerMaxHp) {
        const healAmt = Math.max(1, Math.round(this.runState.playerMaxHp * pasMods.floorAdvanceHealRatio));
        this.runState.playerHp = Math.min(this.runState.playerMaxHp, this.runState.playerHp + healAmt);
      }
    }

    if (this.profileStore) {
      const prof = this.profileStore.getProfile();
      if (adv.floor > (prof.highestFloor || 0)) {
        this.profileStore.update({ highestFloor: adv.floor });
      }
    }

    const nextEnc = this._generateCurrentFloor();
    this._emit('run:floor-advanced');
    return { ok: true, floor: adv.floor, encounter: nextEnc, snapshot: this.getSnapshot() };
  }

  abandonRun() {
    const wasActive = this.runState.runStatus === RUN_LIFECYCLE.ACTIVE;
    const finalResult = wasActive
      ? this.runState.finalize(RUN_LIFECYCLE.ABANDONED)
      : this.runState.finalResult;

    if (wasActive && finalResult && this.progressionManager) {
      const hasProgress =
        finalResult.finalFloor > 1 ||
        finalResult.defeatedMonsters > 0 ||
        finalResult.challengesSolved > 0;
      if (hasProgress) {
        this.progressionManager.processCompletedRun(finalResult);
      }
    }

    this.floorManager.reset();
    this.encounterManager.reset();
    this.rewardManager.resetRun();
    this.equipmentManager?.reset();
    this.inventoryManager?.reset();
    this.consumableManager?.reset();
    this.runState.reset();
    this._emit('run:reset');
    return finalResult;
  }

  getSnapshot() {
    return {
      run: this.runState.getSnapshot(),
      floor: this.floorManager.getState(),
      encounter: this.encounterManager.getState(),
      loot: this.rewardManager.getSnapshot(),
    };
  }

  _emit(eventName) {
    if (this.eventBus) {
      this.eventBus.emit(eventName, this.getSnapshot());
    }
  }
}
