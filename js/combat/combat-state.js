/**
 * DEBUG DUNGEON — Combat State Machine & Transition Guards (Phase 05)
 * Prevents duplicate actions, out-of-order turns, and actions after combat ends.
 */

export const COMBAT_PHASES = Object.freeze({
  IDLE: 'idle',
  PLAYER_TURN: 'player_turn',
  RESOLVING_PLAYER: 'resolving_player',
  MONSTER_TURN: 'monster_turn',
  VICTORY: 'victory',
  DEFEAT: 'defeat',
});

const ALLOWED_TRANSITIONS = Object.freeze({
  [COMBAT_PHASES.IDLE]: [COMBAT_PHASES.PLAYER_TURN],
  [COMBAT_PHASES.PLAYER_TURN]: [COMBAT_PHASES.RESOLVING_PLAYER, COMBAT_PHASES.DEFEAT, COMBAT_PHASES.IDLE],
  [COMBAT_PHASES.RESOLVING_PLAYER]: [COMBAT_PHASES.MONSTER_TURN, COMBAT_PHASES.VICTORY, COMBAT_PHASES.PLAYER_TURN],
  [COMBAT_PHASES.MONSTER_TURN]: [COMBAT_PHASES.PLAYER_TURN, COMBAT_PHASES.DEFEAT],
  [COMBAT_PHASES.VICTORY]: [COMBAT_PHASES.IDLE, COMBAT_PHASES.PLAYER_TURN],
  [COMBAT_PHASES.DEFEAT]: [COMBAT_PHASES.IDLE, COMBAT_PHASES.PLAYER_TURN],
});

export class CombatStateMachine {
  constructor() {
    this.phase = COMBAT_PHASES.IDLE;
    this.turnNumber = 0;
    this.playerActedThisTurn = false;
    this.monsterActedTurn = 0;
  }

  isActive() {
    return (
      this.phase === COMBAT_PHASES.PLAYER_TURN ||
      this.phase === COMBAT_PHASES.RESOLVING_PLAYER ||
      this.phase === COMBAT_PHASES.MONSTER_TURN
    );
  }

  isEnded() {
    return this.phase === COMBAT_PHASES.VICTORY || this.phase === COMBAT_PHASES.DEFEAT;
  }

  canAcceptPlayerAction() {
    return this.phase === COMBAT_PHASES.PLAYER_TURN && !this.playerActedThisTurn;
  }

  canRunMonsterTurn() {
    return this.phase === COMBAT_PHASES.MONSTER_TURN && this.monsterActedTurn < this.turnNumber;
  }

  transition(nextPhase) {
    const allowed = ALLOWED_TRANSITIONS[this.phase] || [];
    if (!allowed.includes(nextPhase)) {
      throw new Error(`Invalid combat state transition: ${this.phase} -> ${nextPhase}.`);
    }
    this.phase = nextPhase;
    if (nextPhase === COMBAT_PHASES.PLAYER_TURN) {
      this.playerActedThisTurn = false;
    }
    return this.phase;
  }

  beginCombat() {
    this.phase = COMBAT_PHASES.IDLE;
    this.turnNumber = 1;
    this.playerActedThisTurn = false;
    this.monsterActedTurn = 0;
    this.transition(COMBAT_PHASES.PLAYER_TURN);
  }

  markPlayerActed() {
    if (!this.canAcceptPlayerAction()) {
      throw new Error('Cannot execute multiple player actions in a single turn.');
    }
    this.playerActedThisTurn = true;
    this.transition(COMBAT_PHASES.RESOLVING_PLAYER);
  }

  markMonsterActed() {
    if (!this.canRunMonsterTurn()) {
      throw new Error('Monster turn already executed for this turn.');
    }
    this.monsterActedTurn = this.turnNumber;
  }

  advanceTurn() {
    this.turnNumber += 1;
    this.transition(COMBAT_PHASES.PLAYER_TURN);
  }
}
