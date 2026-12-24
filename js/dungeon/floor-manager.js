/**
 * DEBUG DUNGEON — Endless Floor Progression Manager (Phase 08)
 * Tracks unlimited floor progression with zero hardcoded final floor and strict state guards.
 */

export const FLOOR_STATUS = Object.freeze({
  IDLE: 'idle',
  ACTIVE: 'active',
  COMPLETED: 'completed',
  LOCKED: 'locked',
});

export class FloorManager {
  constructor() {
    this.currentFloor = 0;
    this.highestFloorReached = 0;
    this.completedFloors = 0;
    this.status = FLOOR_STATUS.IDLE;
  }

  startRun() {
    this.currentFloor = 1;
    this.highestFloorReached = 1;
    this.completedFloors = 0;
    this.status = FLOOR_STATUS.ACTIVE;
    return this.getState();
  }

  markFloorCompleted() {
    if (this.status !== FLOOR_STATUS.ACTIVE) {
      return { ok: false, reason: 'Current floor is not active.' };
    }
    this.status = FLOOR_STATUS.COMPLETED;
    this.completedFloors += 1;
    return { ok: true, floor: this.currentFloor };
  }

  advanceFloor() {
    if (this.status === FLOOR_STATUS.LOCKED) {
      return { ok: false, reason: 'Cannot advance floor after run defeat.', floor: this.currentFloor };
    }
    if (this.status !== FLOOR_STATUS.COMPLETED) {
      return { ok: false, reason: 'Complete the current floor encounter before advancing.', floor: this.currentFloor };
    }
    this.currentFloor += 1;
    if (this.currentFloor > this.highestFloorReached) {
      this.highestFloorReached = this.currentFloor;
    }
    this.status = FLOOR_STATUS.ACTIVE;
    return { ok: true, floor: this.currentFloor };
  }

  lockProgression() {
    this.status = FLOOR_STATUS.LOCKED;
  }

  reset() {
    this.currentFloor = 0;
    this.highestFloorReached = 0;
    this.completedFloors = 0;
    this.status = FLOOR_STATUS.IDLE;
  }

  getState() {
    return {
      currentFloor: this.currentFloor,
      highestFloorReached: this.highestFloorReached,
      completedFloors: this.completedFloors,
      status: this.status,
    };
  }
}
