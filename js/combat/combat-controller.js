/**
 * DEBUG DUNGEON — Turn-Based Combat UI Controller (Phase 05)
 * Mounts into #screen-combat and connects CombatManager + Phase 04 Challenge Engine to the DOM.
 */

import { loadChallengeDatabase } from '../coding-engine/challenge-loader.js';
import { renderPortrait } from '../core/pixelPortraits.js';
import { showToast } from '../ui/toast.js';
import { attachCodeEditor, formatInlineCodeHtml } from '../ui/codeEditor.js';
import { CombatManager } from './combat-manager.js';
import { TEST_MONSTERS, renderMonsterSprite } from './monster-combat.js';
import { COMBAT_PHASES } from './combat-state.js';

export class CombatController {
  constructor({ eventBus, gameState, screenManager, rewardManager = null }) {
    this.eventBus = eventBus;
    this.gameState = gameState;
    this.screenManager = screenManager;
    this.rewardManager = rewardManager;
    this.combatManager = new CombatManager({ eventBus });

    this.challenges = [];
    this.loaded = false;
    this.selectedMonsterId = TEST_MONSTERS[0].id;
    this.intendedAction = 'attack';
    this.codeEditor = null;
  }

  async init() {
    this.populateMonsterSelect();
    this.codeEditor = attachCodeEditor({
      textarea: document.getElementById('dd-combat-code'),
      gutterEl: document.getElementById('dd-combat-code-gutter'),
      highlightEl: document.getElementById('dd-combat-code-highlight'),
      cursorEl: document.getElementById('dd-combat-code-cursor'),
    });
    this.bindEvents();

    this.eventBus.on('screen:changed', ({ to }) => {
      if (to === 'combat') {
        this.onEnterCombatScreen();
      }
    });

    this.eventBus.on('combat:started', (snap) => this.render(snap));
    this.eventBus.on('combat:updated', (snap) => this.render(snap));
    this.eventBus.on('combat:ended', (snap) => {
      if (this.rewardManager) {
        this.rewardManager.tickTemporaryBuffs();
        if (snap.result?.victory) {
          const gs = this.gameState.getState();
          this.rewardManager.createOfferFromCombatResult(snap.result, {
            floor: gs.currentFloor || 1,
            monsterRarity: 'normal',
          });
        } else {
          this.rewardManager.createOfferFromCombatResult(snap.result);
        }
      }
      this.render(snap);
      if (snap.result?.victory) {
        showToast(`Victory! Defeated ${snap.monster.name} — choose a reward!`);
      } else if (snap.result) {
        showToast(`Defeat! ${snap.player.name} fell on Turn ${snap.result.turnsTaken}.`);
      }
    });
  }

  populateMonsterSelect() {
    const select = document.getElementById('dd-combat-monster-select');
    if (!select) return;
    select.innerHTML = TEST_MONSTERS.map(
      (m) => `<option value="${m.id}">${m.name} (${m.maxHp} HP · ${m.type})</option>`
    ).join('');
  }

  bindEvents() {
    document.getElementById('dd-combat-monster-select')?.addEventListener('change', (e) => {
      this.selectedMonsterId = e.target.value;
    });

    document.getElementById('dd-btn-combat-start')?.addEventListener('click', () => {
      this.startNewBattle();
    });

    document.getElementById('dd-combat-stance')?.addEventListener('change', (e) => {
      this.intendedAction = e.target.value;
    });

    document.getElementById('dd-btn-combat-submit')?.addEventListener('click', () => {
      this.handleSubmitSolution();
    });

    document.getElementById('dd-btn-combat-reset-code')?.addEventListener('click', () => {
      const snap = this.combatManager.getSnapshot();
      if (snap.currentChallenge) {
        this._setEditorCode(snap.currentChallenge.starterCode);
      }
    });

    document.getElementById('dd-btn-combat-hint')?.addEventListener('click', () => {
      document.getElementById('dd-combat-hint-text')?.classList.toggle('hidden');
    });

    document.getElementById('dd-btn-combat-rematch')?.addEventListener('click', () => {
      this.startNewBattle();
    });
  }

  _setEditorCode(code) {
    if (this.codeEditor) {
      this.codeEditor.setValue(code);
    } else {
      const editor = document.getElementById('dd-combat-code');
      if (editor) editor.value = code;
    }
  }

  async ensureChallengesLoaded() {
    if (this.loaded && this.challenges.length > 0) return true;
    try {
      const all = await loadChallengeDatabase({ baseUrl: './data/challenges' });
      // Prioritize Easy & Normal combat-action challenges first for accessible combat flow
      const priority = ['var-01-weapon-power', 'cond-01-heal-or-attack', 'loop-01-triple-slash', 'op-01-critical-math', 'cond-02-tactical-stance'];
      all.sort((a, b) => {
        const ia = priority.indexOf(a.id);
        const ib = priority.indexOf(b.id);
        if (ia !== -1 || ib !== -1) {
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        }
        return 0;
      });
      this.challenges = all;
      this.loaded = true;
      return true;
    } catch (err) {
      showToast(`Failed to load combat challenges: ${err.message}`);
      return false;
    }
  }

  async onEnterCombatScreen() {
    const ok = await this.ensureChallengesLoaded();
    if (!ok) return;
    const snap = this.combatManager.getSnapshot();
    if (snap.phase === COMBAT_PHASES.IDLE) {
      this.startNewBattle();
    } else {
      this.render(snap);
    }
  }

  async startNewBattle() {
    const ok = await this.ensureChallengesLoaded();
    if (!ok) return;

    const gs = this.gameState.getState();
    const baseMods = this.rewardManager ? this.rewardManager.getCombatModifiers() : null;
    const effectiveMaxHp = gs.playerHp.max + (baseMods?.maxHpBonus || 0);
    const snap = this.combatManager.startCombat({
      player: {
        name: gs.player.name,
        portraitId: gs.player.portraitId,
        hp: effectiveMaxHp,
        maxHp: effectiveMaxHp,
        attack: gs.playerStats.attack,
        defense: gs.playerStats.defense,
        critChance: gs.playerStats.critChance,
        modifiers: baseMods || undefined,
      },
      monster: this.selectedMonsterId,
      codingMode: gs.selectedCodingMode,
      challengePool: this.challenges,
      modifierProvider: this.rewardManager
        ? ({ playerHp, maxHp }) => this.rewardManager.getCombatModifiers({ playerHp, maxHp })
        : null,
    });

    if (snap.currentChallenge) {
      this._setEditorCode(snap.currentChallenge.starterCode);
    }
    this.render(snap);
  }

  handleSubmitSolution() {
    const code = document.getElementById('dd-combat-code')?.value ?? '';
    const beforeChallengeId = this.combatManager.getSnapshot().currentChallenge?.id;

    const outcome = this.combatManager.submitSolution({
      code,
      intendedAction: this.intendedAction,
    });

    const afterSnap = outcome.snapshot;
    if (outcome.accepted && afterSnap.currentChallenge && afterSnap.currentChallenge.id !== beforeChallengeId) {
      this._setEditorCode(afterSnap.currentChallenge.starterCode);
      document.getElementById('dd-combat-hint-text')?.classList.add('hidden');
    }
  }

  render(snap) {
    if (!snap || !snap.player || !snap.monster) return;

    const modeLabel = snap.codingMode === 'veteran' ? 'VETERAN (PYTHON)' : 'APPRENTICE (SHARED ENGINE)';
    this._setText('dd-combat-mode-readout', modeLabel);
    this._setText('dd-combat-hp-readout', `${snap.player.hp} / ${snap.player.maxHp} HP`);

    // Turn indicator
    const turnBadge = document.getElementById('dd-combat-turn-badge');
    if (turnBadge) {
      if (snap.phase === COMBAT_PHASES.VICTORY) {
        turnBadge.className = 'pixel-badge pixel-badge--emerald';
        turnBadge.textContent = `VICTORY · TURN ${snap.turnNumber}`;
      } else if (snap.phase === COMBAT_PHASES.DEFEAT) {
        turnBadge.className = 'pixel-badge pixel-badge--crimson';
        turnBadge.textContent = `DEFEAT · TURN ${snap.turnNumber}`;
      } else {
        turnBadge.className = 'pixel-badge pixel-badge--gold';
        turnBadge.textContent = `TURN ${snap.turnNumber} · PLAYER TURN`;
      }
    }

    // Player Panel (display effective modified stats while preserving base stats underneath)
    const effAtk = snap.player.attack + (snap.player.modifiers?.attackBonus || 0);
    const effDef = snap.player.defense + (snap.player.modifiers?.defenseBonus || 0);
    const effCrit = Math.min(1, snap.player.critChance + (snap.player.modifiers?.critChanceBonus || 0));
    this._setText('dd-c-player-name', snap.player.name);
    this._setText('dd-c-player-hp-text', `${snap.player.hp} / ${snap.player.maxHp} HP`);
    this._setText(
      'dd-c-player-stats',
      `ATK ${effAtk} · DEF ${effDef}${snap.player.defending ? ` (+${snap.player.defenseBonus})` : ''} · CRIT ${Math.round(effCrit * 100)}%`
    );
    const pFill = document.getElementById('dd-c-player-hp-fill');
    if (pFill) pFill.style.width = `${Math.round((snap.player.hp / snap.player.maxHp) * 100)}%`;

    const pCanvas = document.getElementById('dd-c-player-canvas');
    if (pCanvas) renderPortrait(pCanvas, snap.player.portraitId, 4);

    const pFeedback = document.getElementById('dd-c-player-feedback');
    if (pFeedback) {
      if (snap.lastMonsterFeedback && snap.lastMonsterFeedback.damage > 0) {
        pFeedback.textContent = `-${snap.lastMonsterFeedback.damage} HP${snap.lastMonsterFeedback.blockedByDefend ? ' (GUARDED)' : ''}`;
        pFeedback.className = 'dd-combat-float dd-combat-float--dmg';
      } else if (snap.lastPlayerFeedback?.type === 'heal') {
        pFeedback.textContent = `+${snap.lastPlayerFeedback.healed} HP HEALED`;
        pFeedback.className = 'dd-combat-float dd-combat-float--heal';
      } else if (snap.lastPlayerFeedback?.type === 'defend') {
        pFeedback.textContent = `GUARDING (+${snap.lastPlayerFeedback.defenseBonus} DEF)`;
        pFeedback.className = 'dd-combat-float dd-combat-float--def';
      } else {
        pFeedback.textContent = snap.player.status.toUpperCase();
        pFeedback.className = 'dd-combat-float';
      }
    }

    // Monster Panel
    this._setText('dd-c-monster-name', snap.monster.name);
    this._setText('dd-c-monster-type', snap.monster.type.toUpperCase());
    this._setText('dd-c-monster-hp-text', `${snap.monster.hp} / ${snap.monster.maxHp} HP`);
    this._setText(
      'dd-c-monster-stats',
      `ATK ${snap.monster.attack} · DEF ${snap.monster.defense}${snap.monster.defending ? ` (+${snap.monster.defenseBonus})` : ''}`
    );
    const mFill = document.getElementById('dd-c-monster-hp-fill');
    if (mFill) mFill.style.width = `${Math.round((snap.monster.hp / snap.monster.maxHp) * 100)}%`;

    const mCanvas = document.getElementById('dd-c-monster-canvas');
    if (mCanvas) renderMonsterSprite(mCanvas, snap.monster.id, 4);

    const mFeedback = document.getElementById('dd-c-monster-feedback');
    if (mFeedback) {
      if (snap.lastPlayerFeedback?.type === 'attack') {
        mFeedback.textContent = snap.lastPlayerFeedback.isCritical
          ? `CRITICAL -${snap.lastPlayerFeedback.damage} HP!`
          : `-${snap.lastPlayerFeedback.damage} HP`;
        mFeedback.className = snap.lastPlayerFeedback.isCritical
          ? 'dd-combat-float dd-combat-float--crit'
          : 'dd-combat-float dd-combat-float--dmg';
      } else if (snap.monster.defending) {
        mFeedback.textContent = `DEFENDING (+${snap.monster.defenseBonus} DEF)`;
        mFeedback.className = 'dd-combat-float dd-combat-float--def';
      } else {
        mFeedback.textContent = snap.monster.status.toUpperCase();
        mFeedback.className = 'dd-combat-float';
      }
    }

    // Challenge Panel
    if (snap.currentChallenge) {
      const ch = snap.currentChallenge;
      this._setText('dd-combat-ch-name', ch.name);
      this._setText('dd-combat-ch-meta', `${ch.concept} · ${ch.difficulty}`);
      const instrEl = document.getElementById('dd-combat-ch-instructions');
      if (instrEl) instrEl.innerHTML = formatInlineCodeHtml(ch.instructions);
      this._setText('dd-combat-ch-allowed', ch.allowedOperations.join(', ') || 'None');
      this._setText('dd-combat-hint-text', `Hint: ${ch.hint}`);
    }

    // Challenge Validation Status
    const statusEl = document.getElementById('dd-combat-validation-status');
    const feedbackBox = document.getElementById('dd-combat-error-box');
    if (statusEl && feedbackBox) {
      if (!snap.lastValidation) {
        statusEl.className = 'pixel-badge';
        statusEl.textContent = 'AWAITING SOLUTION';
        feedbackBox.classList.add('hidden');
      } else if (snap.lastValidation.success) {
        statusEl.className = 'pixel-badge pixel-badge--emerald';
        statusEl.textContent = `SOLVED (${snap.lastValidation.passed}/${snap.lastValidation.total})`;
        feedbackBox.classList.add('hidden');
      } else {
        statusEl.className = 'pixel-badge pixel-badge--crimson';
        statusEl.textContent = `FAILED (${snap.lastValidation.passed}/${snap.lastValidation.total})`;
        const fb = snap.lastValidation.feedback;
        const loc = fb?.location ? ` (Line ${fb.location.line})` : '';
        feedbackBox.innerHTML = `<strong>[${fb?.category || 'Error'}]${loc}</strong> ${fb?.explanation || ''}<br /><span class="text-gold">Hint: ${fb?.hint || ''}</span>`;
        feedbackBox.classList.remove('hidden');
      }
    }

    // Disable submit button when combat ended
    const submitBtn = document.getElementById('dd-btn-combat-submit');
    if (submitBtn) {
      submitBtn.disabled = snap.phase === COMBAT_PHASES.VICTORY || snap.phase === COMBAT_PHASES.DEFEAT;
    }

    // Combat Result Banner
    const resultPanel = document.getElementById('dd-combat-result-panel');
    const claimRewardBtn = document.getElementById('dd-btn-combat-claim-reward');
    if (resultPanel) {
      if (snap.result) {
        resultPanel.classList.remove('hidden');
        this._setText(
          'dd-combat-result-title',
          snap.result.victory ? 'VICTORY — MONSTER DEFEATED!' : 'DEFEAT — ADVENTURER FALLEN'
        );
        this._setText(
          'dd-combat-result-summary',
          `Turns: ${snap.result.turnsTaken} · Damage Dealt: ${snap.result.totalDamageDealt} · Damage Taken: ${snap.result.totalDamageTaken} · Challenges Solved: ${snap.result.challengesSolved}`
        );
        if (claimRewardBtn) {
          claimRewardBtn.classList.toggle('hidden', !snap.result.victory);
        }
      } else {
        resultPanel.classList.add('hidden');
      }
    }

    // Combat Log
    const logEl = document.getElementById('dd-combat-log-list');
    if (logEl) {
      logEl.innerHTML = '';
      for (const entry of snap.log.slice().reverse()) {
        const row = document.createElement('div');
        row.className = `dd-combat-log-row dd-combat-log-row--${entry.type}`;
        row.textContent = `[T${entry.turn}] ${entry.message}`;
        logEl.appendChild(row);
      }
    }
  }

  _setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }
}
