/**
 * DEBUG DUNGEON — Procedural Dungeon Encounter Generator (Phase 08)
 * Uses seeded PRNG, BossScheduler, DifficultyScaler, EnvironmentManager, and existing enemy DBs.
 */

import { TEST_MONSTERS, createMonsterCombatant } from '../combat/monster-combat.js';

export const DEFAULT_ENCOUNTER_TABLES = Object.freeze({
  early: { maxFloor: 2, weights: { normal: 80, elite: 0, special: 20 } },
  standard: { maxFloor: 9, weights: { normal: 56, elite: 24, special: 20 } },
  deep: { maxFloor: null, weights: { normal: 45, elite: 35, special: 20 } },
});

export class EncounterGenerator {
  constructor({
    bossScheduler,
    difficultyScaler,
    environmentManager,
    specialEncounterManager,
    encounterCatalog,
    encounterTables = DEFAULT_ENCOUNTER_TABLES,
  }) {
    this.bossScheduler = bossScheduler;
    this.difficultyScaler = difficultyScaler;
    this.environmentManager = environmentManager;
    this.specialEncounterManager = specialEncounterManager;
    this.encounterCatalog = encounterCatalog;
    this.encounterTables = encounterTables || DEFAULT_ENCOUNTER_TABLES;
  }

  setEncounterTables(tables) {
    if (tables && typeof tables === 'object') {
      this.encounterTables = tables;
    }
  }

  getWeightsForFloor(floor) {
    const f = Math.max(1, Math.floor(Number(floor) || 1));
    const table =
      f <= (this.encounterTables.early?.maxFloor ?? 2)
        ? this.encounterTables.early
        : f <= (this.encounterTables.standard?.maxFloor ?? 9)
          ? this.encounterTables.standard
          : this.encounterTables.deep;

    const weights = { ...(table?.weights || DEFAULT_ENCOUNTER_TABLES.standard.weights) };

    // Respect configured minimum unlock floors
    if (f < (this.bossScheduler.config.eliteMinFloor ?? 3)) {
      weights.elite = 0;
    }
    if (f < (this.bossScheduler.config.specialMinFloor ?? 2)) {
      weights.special = 0;
    }
    return weights;
  }

  generateFloorEncounter({ floor = 1, rng }) {
    const f = Math.max(1, Math.floor(Number(floor) || 1));
    const floorRng = rng.fork(`floor-${f}`);
    const environment = this.environmentManager.getEnvironmentForFloor(f, rng);

    // 1. Check Boss / Mini Boss schedule first
    const milestone = this.bossScheduler.getMilestoneType(f);

    if (milestone === 'boss') {
      const bosses = this.encounterCatalog.bossManager.getAllBosses();
      const chosenDef = this.bossScheduler.selectBossForFloor(f, bosses, floorRng);
      if (!chosenDef) throw new Error('Boss database is empty; cannot generate boss encounter.');
      const rawBoss = this.encounterCatalog.bossManager.createBossCombatant(chosenDef.id);
      const scaledBoss = this.difficultyScaler.scaleEnemy(rawBoss, f);
      return {
        encounterId: `enc-f${f}-boss-${scaledBoss.id}`,
        floor: f,
        type: 'boss',
        environment,
        enemy: scaledBoss,
        specialEncounter: null,
        challengeDifficulties: this.difficultyScaler.getChallengeDifficultiesForFloor(f, 'boss'),
      };
    }

    if (milestone === 'miniboss') {
      const miniBosses = this.encounterCatalog.eliteManager.getAllMiniBosses();
      const chosenDef = this.bossScheduler.selectMiniBossForFloor(f, miniBosses, floorRng);
      if (chosenDef) {
        const rawMini = this.encounterCatalog.eliteManager.createCombatant(chosenDef.id);
        const scaledMini = this.difficultyScaler.scaleEnemy(rawMini, f);
        return {
          encounterId: `enc-f${f}-miniboss-${scaledMini.id}`,
          floor: f,
          type: 'miniboss',
          environment,
          enemy: scaledMini,
          specialEncounter: null,
          challengeDifficulties: this.difficultyScaler.getChallengeDifficultiesForFloor(f, 'miniboss'),
        };
      }
    }

    // 2. Weighted encounter type roll (normal / elite / special)
    const weights = this.getWeightsForFloor(f);
    const entries = Object.entries(weights)
      .filter(([, w]) => w > 0)
      .map(([value, weight]) => ({ value, weight }));

    const rolledType = floorRng.weightedPick(entries);

    if (rolledType === 'special') {
      const special = this.specialEncounterManager.createEncounter(null, { floor: f, rng: floorRng });
      return {
        encounterId: `enc-f${f}-special-${special.type}`,
        floor: f,
        type: 'special',
        environment,
        enemy: null,
        specialEncounter: special,
        challengeDifficulties: [],
      };
    }

    if (rolledType === 'elite') {
      const elites = this.encounterCatalog.eliteManager.getAllElites();
      if (elites.length > 0) {
        // Prefer elites associated with the current environment when available
        const envMatches = elites.filter((e) => environment.encounterPool?.includes(e.id));
        const chosenDef = floorRng.pick(envMatches.length > 0 ? envMatches : elites);
        const rawElite = this.encounterCatalog.eliteManager.createCombatant(chosenDef.id);
        const scaledElite = this.difficultyScaler.scaleEnemy(rawElite, f);
        return {
          encounterId: `enc-f${f}-elite-${scaledElite.id}`,
          floor: f,
          type: 'elite',
          environment,
          enemy: scaledElite,
          specialEncounter: null,
          challengeDifficulties: this.difficultyScaler.getChallengeDifficultiesForFloor(f, 'elite'),
        };
      }
    }

    // Default: Normal Monster (validating against TEST_MONSTERS pool)
    const envNormalMatches = TEST_MONSTERS.filter((m) => environment.encounterPool?.includes(m.id));
    const chosenNormal = floorRng.pick(envNormalMatches.length > 0 ? envNormalMatches : TEST_MONSTERS);
    const rawNormal = createMonsterCombatant(chosenNormal);
    rawNormal.tier = 'normal';
    const scaledNormal = this.difficultyScaler.scaleEnemy(rawNormal, f);

    return {
      encounterId: `enc-f${f}-normal-${scaledNormal.id}`,
      floor: f,
      type: 'normal',
      environment,
      enemy: scaledNormal,
      specialEncounter: null,
      challengeDifficulties: this.difficultyScaler.getChallengeDifficultiesForFloor(f, 'normal'),
    };
  }
}
