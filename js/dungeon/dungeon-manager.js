/**
 * DEBUG DUNGEON — Endless Dungeon UI Controller (Phase 08)
 * Renders live Floor Progression, Environment Banner, Encounter Card, Special Encounters,
 * Encounter History, Floor Transitions, and Run Summary without exposing internal tools.
 */

import { renderMonsterSprite } from '../combat/monster-combat.js';
import { renderAdvancedEnemySprite } from '../monsters/enemy-sprites.js';
import { showToast } from '../ui/toast.js';
import { ENCOUNTER_STATUS } from './encounter-manager.js';
import { RUN_LIFECYCLE } from './run-state.js';

export class DungeonManagerController {
  constructor({
    eventBus,
    runManager,
    combatController,
    gameState,
    profileStore,
    screenManager,
  }) {
    this.eventBus = eventBus;
    this.runManager = runManager;
    this.combatController = combatController;
    this.gameState = gameState;
    this.profileStore = profileStore;
    this.screenManager = screenManager;
  }

  async init() {
    try {
      await this.runManager.loadData({ baseUrl: './data' });
    } catch (err) {
      showToast(`Failed to load dungeon config: ${err.message}`);
    }

    this.bindEvents();

    this.eventBus.on('run:started', (snap) => this.render(snap));
    this.eventBus.on('run:updated', (snap) => this.render(snap));
    this.eventBus.on('run:floor-advanced', (snap) => {
      this.render(snap);
      showToast(`Entered Floor ${snap.run.currentFloor} — ${snap.run.environment?.name || 'Dungeon'}!`);
    });
    this.eventBus.on('run:ended', (snap) => {
      this.render(snap);
      this.renderRunSummary(snap.run.finalResult);
      if (this.profileStore) {
        this.gameState.updatePlayerInfo(this.profileStore.getProfile());
      }
    });
    this.eventBus.on('run:reset', (snap) => this.render(snap));

    this.eventBus.on('reward:claimed', () => {
      this.runManager.onRewardClaimed();
    });

    this.eventBus.on('screen:changed', ({ to }) => {
      if (to === 'dungeon') {
        const snap = this.runManager.getSnapshot();
        if (snap.run.runStatus === RUN_LIFECYCLE.IDLE) {
          this.startNewEndlessRun();
        } else {
          this.render(snap);
        }
      } else if (to === 'run-summary') {
        this.renderRunSummary(this.runManager.getSnapshot().run.finalResult);
      }
    });
  }

  bindEvents() {
    document.getElementById('dd-btn-enter-encounter')?.addEventListener('click', () => {
      this.enterCurrentEncounter();
    });

    document.getElementById('dd-btn-advance-floor')?.addEventListener('click', () => {
      const res = this.runManager.advanceToNextFloor();
      if (!res.ok) {
        showToast(res.reason);
      }
    });

    document.getElementById('dd-btn-reward-next-floor')?.addEventListener('click', () => {
      const res = this.runManager.advanceToNextFloor();
      if (res.ok) {
        this.screenManager.navigate('dungeon');
      } else {
        showToast(res.reason);
      }
    });

    document.getElementById('dd-btn-dungeon-new-seeded')?.addEventListener('click', () => {
      const seedVal = document.getElementById('dd-dungeon-seed-input')?.value.trim() || null;
      this.startNewEndlessRun(seedVal);
      showToast(`Started new seeded run (${this.runManager.getSnapshot().run.seed}).`);
    });

    document.getElementById('dd-btn-abandon-run')?.addEventListener('click', () => {
      this.runManager.abandonRun();
      this.gameState.clearRun();
      this.screenManager.navigate('main-menu');
      showToast('Run ended. Returned to Main Menu.');
    });
  }

  startNewEndlessRun(customSeed = null) {
    const gs = this.gameState.getState();
    const seedInput = customSeed ?? document.getElementById('dd-mode-seed-input')?.value.trim() ?? '';
    const snap = this.runManager.startRun({
      codingMode: gs.selectedCodingMode,
      seed: seedInput || null,
      playerName: gs.player.name,
    });
    if (this.profileStore) {
      this.gameState.updatePlayerInfo(this.profileStore.getProfile());
    }
    this.render(snap);
    return snap;
  }

  enterCurrentEncounter() {
    const snap = this.runManager.getSnapshot();
    const enc = snap.encounter.encounter;
    if (!enc) return;

    if (snap.run.runStatus !== RUN_LIFECYCLE.ACTIVE) {
      showToast('This run has ended. Start a new run to continue.');
      return;
    }

    if (enc.type === 'special') {
      this.runManager.beginCurrentEncounter();
      return;
    }

    // Launch real Combat Encounter in #screen-combat with this floor's scaled enemy & live run HP!
    this.runManager.beginCurrentEncounter();
    this.screenManager.navigate('combat');
    this.combatController.startRunEncounter({
      encounter: enc,
      runState: snap.run,
    });
  }

  render(snap) {
    if (!snap) return;
    const { run, encounter, loot } = snap;
    const enc = encounter.encounter;

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    // Environment Hero Banner
    const envBanner = document.getElementById('dd-dungeon-env-banner');
    if (envBanner && run.environment) {
      envBanner.style.background = run.environment.bgGradient;
      envBanner.style.borderColor = run.environment.accentColor;
    }
    setText('dd-dungeon-floor-badge', `FLOOR ${run.currentFloor || 1}`);
    setText('dd-dungeon-env-name', run.environment?.name || 'Forgotten Crypt');
    setText('dd-dungeon-env-desc', run.environment?.description || '');
    setText('dd-dungeon-env-mod', run.environment?.modifier?.label || 'Standard Dungeon Conditions');
    setText('dd-dungeon-seed-badge', `SEED: ${run.seed || '--'}`);

    // Run Status & Progress
    setText('dd-dungeon-run-id', run.runId || 'NOT STARTED');
    setText('dd-dungeon-floor', `Floor ${run.currentFloor || 1}`);
    setText('dd-dungeon-mode', run.codingMode === 'apprentice' ? 'APPRENTICE (BLOCKS)' : 'VETERAN (PYTHON)');
    setText('dd-dungeon-status', run.runStatus.toUpperCase());
    setText('dd-dungeon-hp', `${run.playerHp} / ${run.playerMaxHp} HP`);
    setText('dd-dungeon-defeated', `${run.defeatedMonsters} Monsters · ${run.defeatedBosses} Bosses`);

    const hpFill = document.getElementById('dd-dungeon-hp-fill');
    if (hpFill) {
      hpFill.style.width = `${Math.round((run.playerHp / Math.max(1, run.playerMaxHp)) * 100)}%`;
    }

    setText('dd-run-gold', `${loot.gold} Gold`);
    setText('dd-run-relics-count', `${loot.relics.length} Relic(s)`);
    setText('dd-run-items-count', `${loot.items.reduce((s, i) => s + i.quantity, 0)} Item(s)`);
    setText(
      'dd-run-active-mods',
      `+${loot.modifiers.attackBonus} ATK · +${loot.modifiers.defenseBonus} DEF · +${loot.modifiers.maxHpBonus} MaxHP · +${Math.round(loot.modifiers.critChanceBonus * 100)}% CRIT`
    );

    // Current Encounter Card
    const encTypeEl = document.getElementById('dd-enc-type-badge');
    const encTitleEl = document.getElementById('dd-enc-title');
    const encDescEl = document.getElementById('dd-enc-desc');
    const encStatsEl = document.getElementById('dd-enc-stats');
    const encCanvas = document.getElementById('dd-enc-canvas');
    const enterBtn = document.getElementById('dd-btn-enter-encounter');
    const claimBtn = document.getElementById('dd-btn-dungeon-claim-reward');
    const advBtn = document.getElementById('dd-btn-advance-floor');
    const specialBox = document.getElementById('dd-special-encounter-box');
    const defeatBox = document.getElementById('dd-dungeon-defeat-box');

    if (defeatBox) {
      defeatBox.classList.toggle('hidden', run.runStatus !== RUN_LIFECYCLE.DEFEAT);
    }

    if (enc) {
      if (encTypeEl) encTypeEl.textContent = `${enc.type.toUpperCase()} ENCOUNTER`;
      if (enc.type === 'special' && enc.specialEncounter) {
        if (encTitleEl) encTitleEl.textContent = enc.specialEncounter.name;
        if (encDescEl) encDescEl.textContent = enc.specialEncounter.description;
        if (encStatsEl) encStatsEl.textContent = `Special Chamber · Floor ${enc.floor}`;
        if (encCanvas) {
          const ctx = encCanvas.getContext('2d');
          ctx.clearRect(0, 0, encCanvas.width, encCanvas.height);
        }
      } else if (enc.enemy) {
        if (encTitleEl) encTitleEl.textContent = enc.enemy.name;
        if (encDescEl) {
          encDescEl.textContent =
            enc.enemy.lore || enc.enemy.description || `A scaled ${enc.enemy.type} adversary guarding Floor ${enc.floor}.`;
        }
        if (encStatsEl) {
          encStatsEl.textContent = `HP ${enc.enemy.maxHp} · ATK ${enc.enemy.attack} · DEF ${enc.enemy.defense} · Challenges: ${enc.challengeDifficulties.join('/')}`;
        }
        if (encCanvas) {
          if (enc.enemy.tier && enc.enemy.tier !== 'normal') {
            renderAdvancedEnemySprite(encCanvas, enc.enemy.id, enc.enemy.tier, 4);
          } else {
            renderMonsterSprite(encCanvas, enc.enemy.id, 4);
          }
        }
      }
    }

    const isActiveRun = run.runStatus === RUN_LIFECYCLE.ACTIVE;
    const isSpecialReady =
      isActiveRun &&
      enc?.type === 'special' &&
      (encounter.status === ENCOUNTER_STATUS.READY || encounter.status === ENCOUNTER_STATUS.IN_PROGRESS);

    if (enterBtn) {
      const canEnterCombat = isActiveRun && enc && enc.type !== 'special' && encounter.status === ENCOUNTER_STATUS.READY;
      enterBtn.classList.toggle('hidden', !canEnterCombat);
    }

    if (claimBtn) {
      claimBtn.classList.toggle('hidden', !(isActiveRun && encounter.status === ENCOUNTER_STATUS.AWAITING_REWARD));
    }

    if (advBtn) {
      const canAdvance = isActiveRun && encounter.status === ENCOUNTER_STATUS.RESOLVED;
      advBtn.classList.toggle('hidden', !canAdvance);
      advBtn.textContent = `Advance to Floor ${(run.currentFloor || 1) + 1} →`;
    }

    // Special Encounter Choices Panel
    if (specialBox) {
      specialBox.innerHTML = '';
      if (isSpecialReady && enc.specialEncounter) {
        specialBox.classList.remove('hidden');
        for (const ch of enc.specialEncounter.choices) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pixel-btn pixel-btn--purple';
          btn.style.width = '100%';
          btn.textContent = `${ch.label} — ${ch.effectText}`;
          btn.addEventListener('click', () => {
            const res = this.runManager.resolveSpecialChoice(ch.id);
            showToast(res.success ? res.summary : res.message);
          });
          specialBox.appendChild(btn);
        }
      } else {
        specialBox.classList.add('hidden');
      }
    }

    // Encounter History Feed
    const histEl = document.getElementById('dd-dungeon-history');
    if (histEl) {
      histEl.innerHTML = '';
      if (run.encounterHistory.length === 0) {
        histEl.innerHTML = `<div class="dd-combat-log-row">Floor 1 generated — enter the encounter to begin your endless descent!</div>`;
      } else {
        for (const item of run.encounterHistory.slice().reverse()) {
          const row = document.createElement('div');
          row.className = 'dd-combat-log-row';
          row.textContent = `[F${item.floor} · ${String(item.type).toUpperCase()}] ${item.name} — ${item.outcome}`;
          histEl.appendChild(row);
        }
      }
    }
  }

  renderRunSummary(finalResult) {
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    if (!finalResult) return;
    setText('dd-summary-mode', finalResult.codingMode === 'apprentice' ? 'APPRENTICE (BLOCKS)' : 'VETERAN (PYTHON)');
    setText('dd-summary-floor', `Floor ${finalResult.finalFloor}`);
    setText('dd-summary-status', finalResult.status.toUpperCase());
    setText('dd-summary-seed', finalResult.seed || '--');
    setText('dd-summary-monsters', `${finalResult.defeatedMonsters} Monsters · ${finalResult.defeatedBosses} Bosses`);
    setText('dd-summary-challenges', String(finalResult.challengesSolved));
    setText('dd-summary-loot', `${finalResult.goldCollected} Gold · ${finalResult.relicsCount} Relic(s) · ${finalResult.itemsCount} Item(s)`);
    setText('dd-summary-duration', `${finalResult.durationSec}s`);
  }
}
