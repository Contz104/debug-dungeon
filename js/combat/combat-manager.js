/**
 * DEBUG DUNGEON — Turn-Based Combat Manager (Phase 05)
 * Connects Phase 04 Coding Challenge Engine validation with turn-based RPG combat.
 */

import { runChallenge } from '../coding-engine/challenge-runner.js';
import { parsePythonToSharedProgram } from '../coding-engine/python-parser.js';
import { compileBlocksToSharedProgram } from '../coding-engine/shared-program.js';
import { executeSharedProgram } from '../coding-engine/python-interpreter.js';
import {
  createPlayerCombatant,
  isPlayerAlive,
  clearPlayerDefend,
  tickPlayerDebuffs,
} from './player-combat.js';
import {
  createMonsterCombatant,
  isMonsterAlive,
} from './monster-combat.js';
import { chooseMonsterAction } from './monster-ai.js';
import { chooseAdvancedEnemyAction } from '../monsters/boss-ai.js';
import { evaluateBossPhaseTransition } from '../monsters/boss-phases.js';
import { tickEnemyCooldownsAndBuffs } from '../monsters/boss-abilities.js';
import {
  selectPrimaryAction,
  resolvePlayerCombatAction,
  resolveMonsterCombatAction,
} from './combat-actions.js';
import { CombatLog } from './combat-log.js';
import { COMBAT_OUTCOMES, createCombatResult } from './combat-results.js';
import { COMBAT_PHASES, CombatStateMachine } from './combat-state.js?v=12.2';

export class CombatManager {
  constructor({ eventBus = null, rng = Math.random, maxLogEntries = 50 } = {}) {
    this.eventBus = eventBus;
    this.rng = rng;
    this.stateMachine = new CombatStateMachine();
    this.log = new CombatLog(maxLogEntries);

    this.player = null;
    this.monster = null;
    this.codingMode = 'veteran';
    this.challengePool = [];
    this.challengeCursor = 0;
    this.currentChallenge = null;
    this.modifierProvider = null;
    this.abilityRegistry = null;
    this.skillManager = null;
    this.synergyContextProvider = null;

    this.lastValidation = null;
    this.lastPlayerFeedback = null;
    this.lastMonsterFeedback = null;
    this.lastPhaseTransition = null;
    this.result = null;

    this.metrics = {
      totalDamageDealt: 0,
      totalDamageTaken: 0,
      challengesSolved: 0,
      challengesFailed: 0,
      criticalHits: 0,
    };
  }

  startCombat({
    player = {},
    monster = 'syntax-slime',
    codingMode = 'veteran',
    challenge = null,
    challengePool = [],
    modifierProvider = null,
    abilityRegistry = null,
    skillManager = null,
    synergyContextProvider = null,
  } = {}) {
    this.modifierProvider = typeof modifierProvider === 'function' ? modifierProvider : null;
    this.abilityRegistry = abilityRegistry || null;
    this.skillManager = skillManager || null;
    this.synergyContextProvider = typeof synergyContextProvider === 'function' ? synergyContextProvider : null;
    this.player = createPlayerCombatant(player);
    this._syncDynamicModifiers();

    if (this.skillManager) {
      const synCtx = this.synergyContextProvider ? this.synergyContextProvider() : {};
      this.skillManager.startCombatSession({
        playerHp: this.player.hp,
        maxHp: this.player.maxHp,
        ownedRelicCount: Array.isArray(synCtx?.ownedRelics) ? synCtx.ownedRelics.length : 0,
      });
    }

    // Preserve pre-constructed Elite / Mini Boss / Boss combatants cleanly
    if (monster && typeof monster === 'object' && monster.tier && monster.status) {
      this.monster = {
        ...monster,
        cooldowns: monster.cooldowns ? { ...monster.cooldowns } : Object.create(null),
        tempBuffs: Array.isArray(monster.tempBuffs) ? monster.tempBuffs.slice() : [],
        triggeredPhases: Array.isArray(monster.triggeredPhases) ? monster.triggeredPhases.slice() : [1],
      };
    } else {
      this.monster = createMonsterCombatant(monster);
    }

    this.codingMode = codingMode;
    this.challengePool = Array.isArray(challengePool) ? challengePool.slice() : [];
    this.challengeCursor = 0;
    this.currentChallenge = challenge || this.challengePool[0] || null;

    this.lastValidation = null;
    this.lastPlayerFeedback = null;
    this.lastMonsterFeedback = null;
    this.lastPhaseTransition = null;
    this.result = null;
    this.metrics = {
      totalDamageDealt: 0,
      totalDamageTaken: 0,
      challengesSolved: 0,
      challengesFailed: 0,
      criticalHits: 0,
    };

    this.log.clear();
    this.stateMachine.beginCombat();

    this.log.add({
      turn: this.stateMachine.turnNumber,
      type: 'system',
      message: `Combat started! ${this.player.name} encounters ${this.monster.name} (${this.monster.hp} HP).`,
    });

    this._emit('combat:started');
    return this.getSnapshot();
  }

  setChallenge(challenge) {
    this.currentChallenge = challenge;
    this.lastValidation = null;
    this._emit('combat:updated');
  }

  _syncDynamicModifiers() {
    if (!this.modifierProvider || !this.player) return;
    const mods = this.modifierProvider({
      playerHp: this.player.hp,
      maxHp: this.player.maxHp,
    });
    if (mods && typeof mods === 'object') {
      this.player.modifiers = {
        ...this.player.modifiers,
        ...mods,
      };
    }
  }

  _pickNextChallenge() {
    if (this.challengePool.length === 0) return;
    this.challengeCursor = (this.challengeCursor + 1) % this.challengePool.length;
    this.currentChallenge = this.challengePool[this.challengeCursor];
  }

  /**
   * Core Turn Flow:
   * Validate code/blocks via Phase 04 engine -> Resolve player action -> Check victory
   * -> Resolve single monster turn -> Expire temporary defend -> Check defeat -> Next turn.
   */
  submitSolution({ code = '', blocks = null, intendedAction = 'attack', selectedSkillId = null, limits = {} } = {}) {
    if (this.stateMachine.isEnded()) {
      return {
        accepted: false,
        reason: 'Combat has already ended.',
        snapshot: this.getSnapshot(),
      };
    }

    if (!this.stateMachine.canAcceptPlayerAction()) {
      return {
        accepted: false,
        reason: 'Cannot execute another action during this turn.',
        snapshot: this.getSnapshot(),
      };
    }

    if (!isPlayerAlive(this.player)) {
      return {
        accepted: false,
        reason: 'Defeated player cannot execute combat actions.',
        snapshot: this.getSnapshot(),
      };
    }

    if (!this.currentChallenge) {
      return {
        accepted: false,
        reason: 'No active coding challenge assigned for this turn.',
        snapshot: this.getSnapshot(),
      };
    }

    // Pre-check active skill readiness (cooldown/energy) BEFORE locking the turn
    if (selectedSkillId && this.skillManager) {
      const build = this.skillManager.buildManager.getActiveBuild();
      const skillCheck = this.skillManager.activeSkillManager.canUseSkill(selectedSkillId, {
        player: this.player,
        monster: this.monster,
        combatEnded: this.stateMachine.isEnded(),
        equippedActiveIds: build.activeSkillIds,
      });
      if (!skillCheck.ok) {
        return {
          accepted: false,
          reason: skillCheck.reason,
          snapshot: this.getSnapshot(),
        };
      }
    }

    const turn = this.stateMachine.turnNumber;
    this.log.add({
      turn,
      type: 'challenge',
      message: `${this.player.name} submitted a solution for "${this.currentChallenge.name}".`,
    });

    // Step 5: Phase 04 Coding Challenge Engine validates BEFORE any combat action executes
    const validation = runChallenge({
      challenge: this.currentChallenge,
      codingMode: this.codingMode,
      code,
      blocks,
      limits,
    });
    this.lastValidation = validation;

    if (!validation.success) {
      this.metrics.challengesFailed += 1;
      const errSummary = validation.feedback?.category || 'Validation Failed';
      this.log.add({
        turn,
        type: 'error',
        message: `Challenge failed (${errSummary}): ${validation.feedback?.message || 'Try again.'}`,
      });
      const punish = this.punishFailedCode(errSummary);
      return {
        accepted: false,
        reason: 'Challenge validation failed.',
        validation,
        monsterOutcome: punish.monsterOutcome,
        result: punish.result,
        snapshot: this.getSnapshot(),
      };
    }

    // Lock turn to prevent duplicate player actions
    this.stateMachine.markPlayerActed();
    this.metrics.challengesSolved += 1;
    this.log.add({
      turn,
      type: 'success',
      message: `Challenge solved (${validation.passed}/${validation.total} tests passed)!`,
    });

    // Step 6 & 7: Resolve Player Combat Action
    // When a validated challenge uses live combat queries (no external puzzle inputs),
    // evaluate once against live player/monster HP so conditional combat logic reacts to the real battle.
    let effectiveActions = validation.generatedGameActions;
    const firstTc = this.currentChallenge.testCases?.[0];
    const hasCustomInputs = firstTc?.inputs && Object.keys(firstTc.inputs).length > 0;
    const usesLiveQueries =
      !hasCustomInputs &&
      Array.isArray(this.currentChallenge.allowedOperations) &&
      (this.currentChallenge.allowedOperations.includes('get_player_hp') ||
        this.currentChallenge.allowedOperations.includes('get_enemy_hp'));

    if (usesLiveQueries) {
      try {
        const liveProgram =
          this.codingMode === 'apprentice' && Array.isArray(blocks)
            ? compileBlocksToSharedProgram(blocks)
            : parsePythonToSharedProgram(code);
        const liveExec = executeSharedProgram(liveProgram, {
          context: { playerHp: this.player.hp, enemyHp: this.monster.hp },
          allowedFunctions: this.currentChallenge.allowedOperations,
          limits,
        });
        if (liveExec.actions.length > 0) {
          effectiveActions = liveExec.actions;
        }
      } catch {
        // Fallback safely to validated actions
      }
    }

    // Refresh conditional relic/buff modifiers dynamically against live HP before resolving turn
    this._syncDynamicModifiers();

    let playerOutcome;
    if (selectedSkillId && this.skillManager) {
      const synCtx = this.synergyContextProvider ? this.synergyContextProvider({ playerHp: this.player.hp, maxHp: this.player.maxHp }) : {};
      const skillOutcome = this.skillManager.executeActiveSkill({
        skillId: selectedSkillId,
        player: this.player,
        monster: this.monster,
        combatEnded: false,
        equipmentMods: synCtx?.equipmentMods || null,
        relicMods: synCtx?.relicMods || null,
        equippedSlots: synCtx?.equippedSlots || null,
        ownedRelics: synCtx?.ownedRelics || [],
        rng: this.rng,
      });
      if (!skillOutcome.executed) {
        // Fallback safely to normal action if skill unexpectedly refused after validation
        const action = selectPrimaryAction(effectiveActions, intendedAction);
        playerOutcome = resolvePlayerCombatAction({
          player: this.player,
          monster: this.monster,
          action,
          rng: this.rng,
        });
      } else {
        playerOutcome = skillOutcome;
      }
    } else {
      const action = selectPrimaryAction(effectiveActions, intendedAction);
      playerOutcome = resolvePlayerCombatAction({
        player: this.player,
        monster: this.monster,
        action,
        rng: this.rng,
      });
    }
    this.lastPlayerFeedback = playerOutcome;

    if (playerOutcome.type === 'skill') {
      this.metrics.totalDamageDealt += playerOutcome.damage || 0;
      if (playerOutcome.isCritical) this.metrics.criticalHits += 1;
      const synNote = playerOutcome.synergyTriggers?.length
        ? ` [${playerOutcome.synergyTriggers.join('; ')}]`
        : '';
      this.log.add({
        turn,
        type: playerOutcome.isCritical ? 'crit' : playerOutcome.healed > 0 && !playerOutcome.damage ? 'heal' : 'player',
        message: `${playerOutcome.summary}${synNote}`,
      });
    } else if (playerOutcome.type === 'attack') {
      this.metrics.totalDamageDealt += playerOutcome.damage;
      if (playerOutcome.isCritical) {
        this.metrics.criticalHits += 1;
        this.log.add({
          turn,
          type: 'crit',
          message: `CRITICAL HIT! ${this.player.name} struck ${this.monster.name} for ${playerOutcome.damage} damage!`,
        });
      } else {
        this.log.add({
          turn,
          type: 'player',
          message: `${this.player.name} attacked ${this.monster.name} for ${playerOutcome.damage} damage.`,
        });
      }
    } else if (playerOutcome.type === 'defend') {
      this.log.add({
        turn,
        type: 'player',
        message: `${this.player.name} raised a defensive guard (+${playerOutcome.defenseBonus} DEF & damage mitigation for next enemy turn).`,
      });
    } else if (playerOutcome.type === 'heal') {
      this.log.add({
        turn,
        type: 'heal',
        message: `${this.player.name} healed for +${playerOutcome.healed} HP (${this.player.hp}/${this.player.maxHp} HP).`,
      });
    }

    // Clear temporary weakening debuffs on player after player's action resolves
    tickPlayerDebuffs(this.player);
    this.lastPhaseTransition = null;

    // Step 8: Check Monster Defeat (Victory)
    if (!isMonsterAlive(this.monster)) {
      clearPlayerDefend(this.player);
      this.stateMachine.transition(COMBAT_PHASES.VICTORY);
      this.log.add({
        turn,
        type: 'victory',
        message: `${this.monster.name} was defeated! Victory achieved in ${turn} turn(s).`,
      });
      this.result = createCombatResult({
        outcome: COMBAT_OUTCOMES.VICTORY,
        turnsTaken: turn,
        ...this.metrics,
        monster: this.monster,
        player: this.player,
        codingMode: this.codingMode,
      });
      this.result.monster.tier = this.monster.tier || 'normal';
      this.result.monster.exclusiveRelicId = this.monster.exclusiveRelicId || null;
      this.result.monster.rewardConfig = this.monster.rewardConfig || null;
      this._emit('combat:ended');
      return {
        accepted: true,
        validation,
        playerOutcome,
        monsterOutcome: null,
        phaseTransition: null,
        result: this.result,
        snapshot: this.getSnapshot(),
      };
    }

    // Step 8.5: Evaluate Boss Phase Transition (between finished player action & monster turn, preserving exact HP)
    const phaseTransition = evaluateBossPhaseTransition(this.monster);
    if (phaseTransition.transitioned) {
      this.lastPhaseTransition = phaseTransition;
      this.log.add({
        turn,
        type: 'phase',
        message: phaseTransition.logMessage,
      });
      this._emit('combat:phase-changed');
    }

    // Step 9: Monster Turn (strictly once per turn)
    this.stateMachine.transition(COMBAT_PHASES.MONSTER_TURN);
    this.stateMachine.markMonsterActed();
    this._syncDynamicModifiers();
    tickEnemyCooldownsAndBuffs(this.monster);

    const usesAdvancedAi =
      this.abilityRegistry &&
      Array.isArray(this.monster.abilityIds) &&
      this.monster.abilityIds.length > 0;
    const aiDecision = usesAdvancedAi
      ? chooseAdvancedEnemyAction(this.monster, this.player, turn, this.abilityRegistry)
      : chooseMonsterAction(this.monster, this.player, turn);

    const monsterOutcome = resolveMonsterCombatAction({
      monster: this.monster,
      player: this.player,
      aiAction: aiDecision,
      rng: this.rng,
    });
    this.lastMonsterFeedback = monsterOutcome;

    if (monsterOutcome.type === 'defend') {
      this.log.add({
        turn,
        type: 'monster',
        message: `${this.monster.name} used ${monsterOutcome.name} (+${monsterOutcome.defenseBonus} DEF).`,
      });
    } else if (monsterOutcome.type === 'buff') {
      this.log.add({
        turn,
        type: 'monster',
        message: `${this.monster.name} activated ${monsterOutcome.name} (+${monsterOutcome.buff.value} ${monsterOutcome.buff.stat.toUpperCase()} for ${monsterOutcome.buff.remainingTurns} turns)!`,
      });
    } else if (monsterOutcome.type === 'weaken') {
      this.metrics.totalDamageTaken += monsterOutcome.damage || 0;
      const dmgNote = monsterOutcome.damage > 0 ? ` and dealt ${monsterOutcome.damage} damage` : '';
      this.log.add({
        turn,
        type: 'monster',
        message: `${this.monster.name} cast ${monsterOutcome.name} (-${monsterOutcome.debuff.value} Player ${monsterOutcome.debuff.stat.toUpperCase()})${dmgNote}!`,
      });
    } else if (monsterOutcome.type === 'ability') {
      this.metrics.totalDamageTaken += monsterOutcome.damage;
      const hitsNote = monsterOutcome.hits > 1 ? ` (${monsterOutcome.hits} hits)` : '';
      const guardedNote = monsterOutcome.blockedByDefend ? ' (reduced by Defend!)' : '';
      this.log.add({
        turn,
        type: 'monster',
        message: `${this.monster.name} unleashed ${monsterOutcome.name}${hitsNote} for ${monsterOutcome.damage} damage${guardedNote}!`,
      });
    } else if (monsterOutcome.type === 'attack' || monsterOutcome.type === 'special') {
      this.metrics.totalDamageTaken += monsterOutcome.damage;
      const guardedNote = monsterOutcome.blockedByDefend ? ' (reduced by Defend!)' : '';
      this.log.add({
        turn,
        type: 'monster',
        message: `${this.monster.name} used ${monsterOutcome.name} and dealt ${monsterOutcome.damage} damage${guardedNote}.`,
      });
    }

    // Expire player's temporary defensive stance right after monster's turn (prevents permanent stacking)
    clearPlayerDefend(this.player);

    // Step 10: Check Player Defeat
    if (!isPlayerAlive(this.player)) {
      this.stateMachine.transition(COMBAT_PHASES.DEFEAT);
      this.log.add({
        turn,
        type: 'defeat',
        message: `${this.player.name} fell in battle on Turn ${turn}.`,
      });
      this.result = createCombatResult({
        outcome: COMBAT_OUTCOMES.DEFEAT,
        turnsTaken: turn,
        ...this.metrics,
        monster: this.monster,
        player: this.player,
        codingMode: this.codingMode,
      });
      this._emit('combat:ended');
      return {
        accepted: true,
        validation,
        playerOutcome,
        monsterOutcome,
        result: this.result,
        snapshot: this.getSnapshot(),
      };
    }

    // Step 11: Advance to next turn, tick skill cooldowns/energy, & rotate challenge
    if (this.skillManager) {
      this.skillManager.endCombatTurn();
    }
    this.stateMachine.advanceTurn();
    this._pickNextChallenge();
    this._emit('combat:updated');

    return {
      accepted: true,
      validation,
      playerOutcome,
      monsterOutcome,
      result: null,
      snapshot: this.getSnapshot(),
    };
  }

  /**
   * NO MERCY rule: Whenever the player executes invalid/failing code or blocks,
   * the monster immediately punishes the mistake with a counter-attack!
   * Identical across Apprentice and Veteran modes.
   */
  punishFailedCode(errorLabel = 'Code Error') {
    if (this.stateMachine.isEnded() || !isPlayerAlive(this.player) || !isMonsterAlive(this.monster)) {
      return { punished: false, monsterOutcome: null, result: this.result };
    }

    const turn = this.stateMachine.turnNumber;
    this._syncDynamicModifiers();

    const counterOutcome = resolveMonsterCombatAction({
      monster: this.monster,
      player: this.player,
      aiAction: {
        type: 'attack',
        name: 'Error Punish',
        multiplier: 1,
      },
      rng: this.rng,
    });

    this.lastMonsterFeedback = counterOutcome;
    this.metrics.totalDamageTaken += counterOutcome.damage || 0;

    this.log.add({
      turn,
      type: 'monster',
      message: `NO MERCY! ${this.monster.name} exploited your ${errorLabel} and struck for ${counterOutcome.damage} damage!`,
    });

    clearPlayerDefend(this.player);

    if (!isPlayerAlive(this.player)) {
      this.stateMachine.transition(COMBAT_PHASES.DEFEAT);
      this.log.add({
        turn,
        type: 'defeat',
        message: `${this.player.name} was defeated by a syntax/logic error counter-attack on Turn ${turn}!`,
      });
      this.result = createCombatResult({
        outcome: COMBAT_OUTCOMES.DEFEAT,
        turnsTaken: turn,
        ...this.metrics,
        monster: this.monster,
        player: this.player,
        codingMode: this.codingMode,
      });
      this._emit('combat:ended');
      return { punished: true, monsterOutcome: counterOutcome, result: this.result };
    }

    this._emit('combat:updated');
    return { punished: true, monsterOutcome: counterOutcome, result: null };
  }

  getSnapshot() {
    return {
      phase: this.stateMachine.phase,
      turnNumber: this.stateMachine.turnNumber,
      codingMode: this.codingMode,
      player: this.player ? { ...this.player } : null,
      monster: this.monster ? { ...this.monster } : null,
      currentChallenge: this.currentChallenge,
      lastValidation: this.lastValidation,
      lastPlayerFeedback: this.lastPlayerFeedback,
      lastMonsterFeedback: this.lastMonsterFeedback,
      lastPhaseTransition: this.lastPhaseTransition,
      log: this.log.getEntries(),
      result: this.result,
      metrics: { ...this.metrics },
    };
  }

  _emit(eventName) {
    if (this.eventBus) {
      this.eventBus.emit(eventName, this.getSnapshot());
    }
  }
}
