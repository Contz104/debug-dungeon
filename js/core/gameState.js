/**
 * DEBUG DUNGEON — Central Game State Architecture (Phase 03)
 * Modular ES Module state store built on StateManager & EventBus.
 * Manages screen, coding mode, player profile, run state, HP, stats, inventory, equipment, skills, monster & challenge slots.
 */

import { BASE_CHARACTER_STATS, CODING_MODES } from './config.js';
import { StateManager } from './stateManager.js';

export const GAME_SCREENS = Object.freeze([
  'main-menu',
  'mode-selection',
  'player-profile',
  'dungeon',
  'combat',
  'reward',
  'inventory',
  'statistics',
  'codex',
  'settings',
  'run-summary',
  'credits',
]);

export const AUXILIARY_SCREENS = Object.freeze(['skills']);

export const RUN_STATUS = Object.freeze({
  IDLE: 'idle',
  PREPARING: 'preparing',
  ACTIVE: 'active',
  VICTORY: 'victory',
  DEFEAT: 'defeat',
});

export function createInitialGameState(profile = null) {
  const preferredMode =
    profile?.preferredCodingMode === CODING_MODES.VETERAN
      ? CODING_MODES.VETERAN
      : CODING_MODES.APPRENTICE;

  return {
    currentScreen: 'main-menu',
    selectedCodingMode: preferredMode,
    player: {
      name: profile?.name || 'Adventurer',
      portraitId: profile?.portraitId || 'arcane-knight',
      level: Number(profile?.level) || 1,
      totalRuns: Number(profile?.totalRuns) || 0,
      highestFloor: Number(profile?.highestFloor) || 0,
      preferredCodingMode: preferredMode,
    },
    currentRun: null,
    currentFloor: 0,
    playerHp: {
      current: BASE_CHARACTER_STATS.hp,
      max: BASE_CHARACTER_STATS.maxHp,
    },
    playerStats: {
      attack: BASE_CHARACTER_STATS.attack,
      defense: BASE_CHARACTER_STATS.defense,
      critChance: BASE_CHARACTER_STATS.critChance,
    },
    inventory: {
      consumables: [],
      items: [],
      relics: [],
    },
    equipment: {
      weapon: BASE_CHARACTER_STATS.startingWeapon,
      armor: null,
      accessory: null,
    },
    skills: [BASE_CHARACTER_STATS.startingSkill],
    currentMonster: null,
    currentChallenge: null,
    runStatus: RUN_STATUS.IDLE,
  };
}

export class GameStateStore {
  constructor({ eventBus, initialProfile = null } = {}) {
    this._eventBus = eventBus || null;
    this._store = new StateManager(createInitialGameState(initialProfile), eventBus);
  }

  getState() {
    return this._store.getState();
  }

  subscribe(listener) {
    return this._store.subscribe(listener);
  }

  setScreen(screenId) {
    if (!GAME_SCREENS.includes(screenId) && !AUXILIARY_SCREENS.includes(screenId)) {
      throw new RangeError(`Unknown game screen: "${screenId}".`);
    }
    return this._store.patch({ currentScreen: screenId }, `screen:${screenId}`);
  }

  selectCodingMode(mode) {
    if (mode !== CODING_MODES.APPRENTICE && mode !== CODING_MODES.VETERAN) {
      throw new RangeError(`Invalid coding mode: "${mode}".`);
    }
    const current = this._store.getState();
    return this._store.patch(
      {
        selectedCodingMode: mode,
        player: {
          ...current.player,
          preferredCodingMode: mode,
        },
      },
      `mode:${mode}`
    );
  }

  updatePlayerInfo(partialProfile) {
    const current = this._store.getState();
    const mergedPlayer = {
      ...current.player,
      ...partialProfile,
    };
    return this._store.patch(
      {
        player: mergedPlayer,
        selectedCodingMode: mergedPlayer.preferredCodingMode || current.selectedCodingMode,
      },
      'player:updated'
    );
  }

  /**
   * Initializes baseline run state for Phase 03 Run Preparation (without starting Phase 04 combat logic).
   */
  prepareRun(mode = null) {
    const current = this._store.getState();
    const chosenMode =
      mode === CODING_MODES.VETERAN || mode === CODING_MODES.APPRENTICE
        ? mode
        : current.selectedCodingMode;

    const runId = `run-${Date.now().toString(36)}`;
    return this._store.patch(
      {
        selectedCodingMode: chosenMode,
        currentRun: {
          runId,
          codingMode: chosenMode,
          startedAt: new Date().toISOString(),
          monstersDefeated: 0,
          bossesDefeated: 0,
          challengesSolved: 0,
        },
        currentFloor: 1,
        playerHp: {
          current: BASE_CHARACTER_STATS.hp,
          max: BASE_CHARACTER_STATS.maxHp,
        },
        playerStats: {
          attack: BASE_CHARACTER_STATS.attack,
          defense: BASE_CHARACTER_STATS.defense,
          critChance: BASE_CHARACTER_STATS.critChance,
        },
        inventory: {
          consumables: [],
          items: [],
          relics: [],
        },
        equipment: {
          weapon: BASE_CHARACTER_STATS.startingWeapon,
          armor: null,
          accessory: null,
        },
        skills: [BASE_CHARACTER_STATS.startingSkill],
        currentMonster: null,
        currentChallenge: null,
        runStatus: RUN_STATUS.PREPARING,
      },
      'run:prepared'
    );
  }

  clearRun() {
    return this._store.patch(
      {
        currentRun: null,
        currentFloor: 0,
        currentMonster: null,
        currentChallenge: null,
        runStatus: RUN_STATUS.IDLE,
      },
      'run:cleared'
    );
  }
}
