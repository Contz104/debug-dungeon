/**
 * DEBUG DUNGEON — Turn-Based Combat UI Controller (Phase 05)
 * Mounts into #screen-combat and connects CombatManager + Phase 04 Challenge Engine to the DOM.
 */

import { loadChallengeDatabase } from '../coding-engine/challenge-loader.js';
import { renderPortrait } from '../core/pixelPortraits.js';
import { showToast } from '../ui/toast.js';
import { attachCodeEditor, formatInlineCodeHtml } from '../ui/codeEditor.js';
import { CombatManager } from './combat-manager.js?v=12.2';
import { TEST_MONSTERS, renderMonsterSprite } from './monster-combat.js';
import { COMBAT_PHASES } from './combat-state.js';
import {
  EncounterCatalog,
  BossIntroductionController,
  renderAdvancedEnemySprite,
  playCombatAudioCue,
  getEnemyEffectiveAttack,
  getEnemyEffectiveDefense,
} from '../monsters/index.js';
import { calculatePlayerStats } from '../inventory/stat-calculator.js';
import { VisualEditorController } from '../visual-editor/index.js?v=12.1';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class CombatController {
  constructor({
    eventBus,
    gameState,
    screenManager,
    rewardManager = null,
    settingsManager = null,
    runManager = null,
    equipmentManager = null,
    consumableManager = null,
    skillManager = null,
  }) {
    this.eventBus = eventBus;
    this.gameState = gameState;
    this.screenManager = screenManager;
    this.rewardManager = rewardManager;
    this.settingsManager = settingsManager;
    this.runManager = runManager;
    this.equipmentManager = equipmentManager;
    this.consumableManager = consumableManager;
    this.skillManager = skillManager;
    this.selectedSkillId = null;
    this.activeRunEncounter = null;
    this.combatManager = new CombatManager({ eventBus });
    this.encounterCatalog = new EncounterCatalog();
    this.bossIntro = new BossIntroductionController({
      onStartBossBattle: (bossDef) => {
        if (this.activeRunEncounter && this.activeRunEncounter.enemy?.id === bossDef.id) {
          this._launchRunBattle(this.activeRunEncounter, this.runManager?.getSnapshot().run);
        } else {
          this._launchBattleForEnemy(bossDef.id);
        }
      },
    });

    this.challenges = [];
    this.loaded = false;
    this.selectedMonsterId = TEST_MONSTERS[0].id;
    this.intendedAction = 'attack';
    this.codeEditor = null;
    this.visualEditor = null;
    this.isExecuting = false;
    this.lastBlockErrors = null;
  }

  async init() {
    try {
      await this.encounterCatalog.loadData({ baseUrl: './data' });
    } catch {
      // Fallback safely to base test monsters if fetch unavailable
    }
    this.populateMonsterSelect();
    this.bossIntro.bindEvents();
    this.codeEditor = attachCodeEditor({
      textarea: document.getElementById('dd-combat-code'),
      gutterEl: document.getElementById('dd-combat-code-gutter'),
      highlightEl: document.getElementById('dd-combat-code-highlight'),
      cursorEl: document.getElementById('dd-combat-code-cursor'),
    });
    this.visualEditor = new VisualEditorController({
      rootEl: document.getElementById('dd-apprentice-editor-panel'),
    });
    this.visualEditor.init();
    this.bindEvents();

    this.eventBus.on('screen:changed', ({ to }) => {
      if (to === 'combat') {
        this.onEnterCombatScreen();
      }
    });

    this.eventBus.on('combat:started', (snap) => this.render(snap));
    this.eventBus.on('combat:updated', (snap) => this.render(snap));
    this.eventBus.on('combat:phase-changed', (snap) => {
      playCombatAudioCue('phase', this.settingsManager);
      this.render(snap);
      if (snap.lastPhaseTransition?.logMessage) {
        showToast(snap.lastPhaseTransition.logMessage);
      }
    });
    this.eventBus.on('combat:ended', (snap) => {
      if (this.rewardManager) {
        this.rewardManager.tickTemporaryBuffs();
      }
      if (this.activeRunEncounter && this.runManager) {
        this.runManager.handleCombatResult(snap.result);
        this.activeRunEncounter = null;
      } else if (this.rewardManager) {
        const gs = this.gameState.getState();
        this.encounterCatalog.createRewardOffer({
          rewardManager: this.rewardManager,
          combatResult: snap.result,
          enemy: snap.monster,
          floor: gs.currentFloor || 1,
        });
      }
      this.render(snap);
      if (snap.result?.victory) {
        playCombatAudioCue('victory', this.settingsManager);
        showToast(`Victory! Defeated ${snap.monster.name} — choose a reward!`);
      } else if (snap.result) {
        showToast(`Defeat! ${snap.player.name} fell on Turn ${snap.result.turnsTaken}.`);
      }
    });
  }

  populateMonsterSelect() {
    const select = document.getElementById('dd-combat-monster-select');
    if (!select) return;

    const normalOpts = TEST_MONSTERS.map(
      (m) => `<option value="${m.id}">${m.name} (${m.maxHp} HP)</option>`
    ).join('');
    const eliteOpts = this.encounterCatalog.eliteManager.getAllElites().map(
      (e) => `<option value="${e.id}">[ELITE] ${e.name} (${e.maxHp} HP)</option>`
    ).join('');
    const miniOpts = this.encounterCatalog.eliteManager.getAllMiniBosses().map(
      (m) => `<option value="${m.id}">[MINI BOSS] ${m.name} (${m.maxHp} HP)</option>`
    ).join('');
    const bossOpts = this.encounterCatalog.bossManager.getAllBosses().map(
      (b) => `<option value="${b.id}">[BOSS] ${b.name} (${b.maxHp} HP)</option>`
    ).join('');

    select.innerHTML = `
      <optgroup label="Normal Monsters">${normalOpts}</optgroup>
      ${eliteOpts ? `<optgroup label="Elite Monsters">${eliteOpts}</optgroup>` : ''}
      ${miniOpts ? `<optgroup label="Mini Bosses">${miniOpts}</optgroup>` : ''}
      ${bossOpts ? `<optgroup label="Boss Battles">${bossOpts}</optgroup>` : ''}
    `;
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
      if (this.isExecuting) return;
      const snap = this.combatManager.getSnapshot();
      this.lastBlockErrors = null;
      if (snap.codingMode === 'apprentice') {
        this.visualEditor?.resetStarter();
      } else if (snap.currentChallenge) {
        this._setEditorCode(snap.currentChallenge.starterCode);
      }
      this._setConsoleOutput('Editor reset for current challenge.');
    });

    document.getElementById('dd-btn-combat-clear')?.addEventListener('click', () => {
      if (this.isExecuting) return;
      const snap = this.combatManager.getSnapshot();
      this.lastBlockErrors = null;
      if (snap.codingMode === 'apprentice') {
        this.visualEditor?.clearWorkspace();
        this._setConsoleOutput('Apprentice block workspace cleared.');
      } else {
        this.codeEditor?.clear();
        this._setConsoleOutput('Veteran code editor cleared.');
      }
    });

    document.getElementById('dd-btn-combat-indent')?.addEventListener('click', () => {
      if (!this.isExecuting) this.codeEditor?.indent();
    });

    document.getElementById('dd-btn-combat-outdent')?.addEventListener('click', () => {
      if (!this.isExecuting) this.codeEditor?.outdent();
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

  async startRunEncounter({ encounter, runState }) {
    if (!encounter || !encounter.enemy) return;
    this.activeRunEncounter = encounter;
    if (encounter.type === 'boss') {
      playCombatAudioCue('boss-intro', this.settingsManager);
      this.bossIntro.show(encounter.enemy);
      return;
    }
    this.bossIntro.hide();
    await this._launchRunBattle(encounter, runState);
  }

  _getCombinedModifiers({ playerHp = 100, maxHp = 100 } = {}) {
    const eqMods = this.equipmentManager ? this.equipmentManager.getModifiers({ playerHp, maxHp }) : null;
    const relMods = this.rewardManager ? this.rewardManager.getCombatModifiers({ playerHp, maxHp }) : null;
    const ownedRelics = this.rewardManager ? this.rewardManager.relicManager.getOwnedRelics() : [];
    const pasMods = this.skillManager
      ? this.skillManager.getPassiveModifiers({ playerHp, maxHp, ownedRelicCount: ownedRelics.length })
      : null;
    const consBuffs = this.consumableManager ? this.consumableManager.getActiveBuffs() : [];
    return calculatePlayerStats({
      equipmentModifiers: eqMods,
      relicModifiers: relMods,
      passiveSkillModifiers: pasMods,
      consumableBuffs: consBuffs,
    }).modifiers;
  }

  _getSynergyContext({ playerHp = 100, maxHp = 100 } = {}) {
    return {
      equipmentMods: this.equipmentManager ? this.equipmentManager.getModifiers({ playerHp, maxHp }) : null,
      relicMods: this.rewardManager ? this.rewardManager.getCombatModifiers({ playerHp, maxHp }) : null,
      equippedSlots: this.equipmentManager ? this.equipmentManager.getEquipped() : null,
      ownedRelics: this.rewardManager ? this.rewardManager.relicManager.getOwnedRelics() : [],
    };
  }

  async _launchRunBattle(encounter, runState) {
    const ok = await this.ensureChallengesLoaded();
    if (!ok) return;

    let pool = this.challenges;
    if (encounter.challengeDifficulties?.length) {
      const filtered = this.challenges.filter((c) =>
        encounter.challengeDifficulties.includes(c.difficulty)
      );
      if (filtered.length > 0) pool = filtered;
    }

    const gs = this.gameState.getState();
    const baseMods = this._getCombinedModifiers({
      playerHp: runState?.playerHp ?? gs.playerHp.max,
      maxHp: runState?.playerMaxHp ?? gs.playerHp.max,
    });
    const maxHp = gs.playerHp.max + (baseMods?.maxHpBonus || 0);
    const currentHp = Math.max(1, Math.min(maxHp, runState?.playerHp ?? maxHp));

    const snap = this.combatManager.startCombat({
      player: {
        name: gs.player.name,
        portraitId: gs.player.portraitId,
        hp: currentHp,
        maxHp,
        attack: gs.playerStats.attack,
        defense: gs.playerStats.defense,
        critChance: gs.playerStats.critChance,
        modifiers: baseMods || undefined,
      },
      monster: encounter.enemy,
      codingMode: runState?.codingMode || gs.selectedCodingMode,
      challengePool: pool,
      modifierProvider: ({ playerHp, maxHp: mh }) => this._getCombinedModifiers({ playerHp, maxHp: mh }),
      abilityRegistry: this.encounterCatalog.abilityRegistry,
      skillManager: this.skillManager,
      synergyContextProvider: (hpInfo) => this._getSynergyContext(hpInfo),
    });
    this.selectedSkillId = null;

    if (snap.currentChallenge) {
      this._setEditorCode(snap.currentChallenge.starterCode);
    }
    this.render(snap);
  }

  async startNewBattle() {
    this.activeRunEncounter = null;
    const bossDef = this.encounterCatalog.bossManager.getBossById(this.selectedMonsterId);
    if (bossDef) {
      playCombatAudioCue('boss-intro', this.settingsManager);
      this.bossIntro.show(bossDef);
      return;
    }
    this.bossIntro.hide();
    await this._launchBattleForEnemy(this.selectedMonsterId);
  }

  async _launchBattleForEnemy(enemyId) {
    const ok = await this.ensureChallengesLoaded();
    if (!ok) return;

    const advancedEnemy = this.encounterCatalog.createEnemyCombatant(enemyId);
    const enemy = advancedEnemy || enemyId;

    // Match boss/elite challenge pool difficulty when configured, keeping Apprentice & Veteran parity
    let pool = this.challenges;
    if (advancedEnemy?.challengeDifficulties?.length) {
      const filtered = this.challenges.filter((c) =>
        advancedEnemy.challengeDifficulties.includes(c.difficulty)
      );
      if (filtered.length > 0) pool = filtered;
    }

    const gs = this.gameState.getState();
    const baseMods = this._getCombinedModifiers({ playerHp: gs.playerHp.max, maxHp: gs.playerHp.max });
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
      monster: enemy,
      codingMode: gs.selectedCodingMode,
      challengePool: pool,
      modifierProvider: ({ playerHp, maxHp }) => this._getCombinedModifiers({ playerHp, maxHp }),
      abilityRegistry: this.encounterCatalog.abilityRegistry,
      skillManager: this.skillManager,
      synergyContextProvider: (hpInfo) => this._getSynergyContext(hpInfo),
    });
    this.selectedSkillId = null;

    if (snap.currentChallenge) {
      this._setEditorCode(snap.currentChallenge.starterCode);
    }
    this.render(snap);
  }

  _setConsoleOutput(text) {
    const outEl = document.getElementById('dd-combat-output-console');
    if (outEl) outEl.textContent = text;
  }

  _setExecutingLock(flag) {
    this.isExecuting = Boolean(flag);
    const submitBtn = document.getElementById('dd-btn-combat-submit');
    const resetBtn = document.getElementById('dd-btn-combat-reset-code');
    const clearBtn = document.getElementById('dd-btn-combat-clear');
    if (submitBtn) submitBtn.disabled = this.isExecuting;
    if (resetBtn) resetBtn.disabled = this.isExecuting;
    if (clearBtn) clearBtn.disabled = this.isExecuting;
    this.codeEditor?.setReadOnly(this.isExecuting);
    this.visualEditor?.setReadOnly(this.isExecuting);
  }

  handleSubmitSolution() {
    if (this.isExecuting) return;
    this._setExecutingLock(true);
    this.lastBlockErrors = null;
    this.codeEditor?.clearErrorLine();

    try {
      const snap = this.combatManager.getSnapshot();
      const beforeChallengeId = snap.currentChallenge?.id;
      let outcome;

      if (snap.codingMode === 'apprentice' && this.visualEditor) {
        const compiled = this.visualEditor.compileCurrentProgram();
        if (!compiled.ok) {
          this.lastBlockErrors = compiled.errors;
          const first = compiled.errors[0];
          const punish = this.combatManager.punishFailedCode('Invalid Block Structure');
          const dmgNote = punish.monsterOutcome?.damage
            ? `\nNO MERCY! ${snap.monster?.name || 'Monster'} struck you for -${punish.monsterOutcome.damage} HP!`
            : '';
          this._setConsoleOutput(
            `[INVALID BLOCK STRUCTURE]\n${first.message}\nHint: ${first.hint}${dmgNote}`
          );
          if (punish.monsterOutcome?.damage) {
            showToast(`NO MERCY! ${snap.monster?.name || 'Monster'} hit you for -${punish.monsterOutcome.damage} HP!`);
          }
          this.render(this.combatManager.getSnapshot());
          return;
        }
        outcome = this.combatManager.submitSolution({
          blocks: compiled.compilerBlocks,
          intendedAction: this.intendedAction,
          selectedSkillId: this.selectedSkillId,
        });
      } else {
        const code = document.getElementById('dd-combat-code')?.value ?? '';
        outcome = this.combatManager.submitSolution({
          code,
          intendedAction: this.intendedAction,
          selectedSkillId: this.selectedSkillId,
        });
      }

      if (outcome.accepted) {
        this.selectedSkillId = null;
      } else if (outcome.monsterOutcome?.damage) {
        showToast(`NO MERCY! ${outcome.snapshot?.monster?.name || 'Monster'} hit you for -${outcome.monsterOutcome.damage} HP!`);
      } else if (outcome.reason && !outcome.validation) {
        showToast(outcome.reason);
      }

      const afterSnap = outcome.snapshot;
      if (outcome.validation) {
        const v = outcome.validation;
        const lines = [];
        lines.push(`Status: ${v.success ? 'PASSED' : (v.feedback?.category || v.executionStatus).toUpperCase()} (${v.passed}/${v.total} tests passed)`);
        if (v.executionResults?.outputs?.length) {
          lines.push(`Output:\n  ${v.executionResults.outputs.join('\n  ')}`);
        }
        if (!v.success && v.feedback) {
          if (v.feedback.location?.line && afterSnap.codingMode === 'veteran') {
            this.codeEditor?.setErrorLine(v.feedback.location.line);
          }
          lines.push(`Details: ${v.feedback.explanation || v.feedback.message}`);
          if (v.feedback.hint) lines.push(`Hint: ${v.feedback.hint}`);
          if (outcome.monsterOutcome?.damage) {
            lines.push(`NO MERCY! ${afterSnap.monster?.name || 'Monster'} exploited your error for -${outcome.monsterOutcome.damage} HP!`);
          }
        }
        this._setConsoleOutput(lines.join('\n'));
      }

      if (outcome.accepted && afterSnap.currentChallenge && afterSnap.currentChallenge.id !== beforeChallengeId) {
        if (afterSnap.codingMode === 'apprentice') {
          this.visualEditor?.resetStarter();
        } else {
          this._setEditorCode(afterSnap.currentChallenge.starterCode);
        }
        document.getElementById('dd-combat-hint-text')?.classList.add('hidden');
      }
    } finally {
      this._setExecutingLock(false);
      // Preserve ended-battle disabled state
      const curPhase = this.combatManager.getSnapshot().phase;
      const submitBtn = document.getElementById('dd-btn-combat-submit');
      if (submitBtn && (curPhase === COMBAT_PHASES.VICTORY || curPhase === COMBAT_PHASES.DEFEAT)) {
        submitBtn.disabled = true;
      }
    }
  }

  render(snap) {
    if (!snap || !snap.player || !snap.monster) return;

    const isApprentice = snap.codingMode === 'apprentice';
    const modeLabel = isApprentice ? 'APPRENTICE (VISUAL BLOCKS)' : 'VETERAN (PYTHON EDITOR)';
    this._setText('dd-combat-mode-readout', modeLabel);
    this._setText('dd-combat-hp-readout', `${snap.player.hp} / ${snap.player.maxHp} HP`);

    // Toggle Apprentice Visual Block Editor vs Veteran Python Code Editor cleanly
    document.getElementById('dd-apprentice-editor-panel')?.classList.toggle('hidden', !isApprentice);
    document.getElementById('dd-veteran-editor-panel')?.classList.toggle('hidden', isApprentice);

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
      `ATK ${effAtk} · DEF ${effDef}${snap.player.defending ? ` (+${snap.player.defenseBonus})` : ''}${snap.player.shield > 0 ? ` · SHIELD ${snap.player.shield}` : ''} · CRIT ${Math.round(effCrit * 100)}%`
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

    // Monster / Elite / Boss Panel
    const mCard = document.getElementById('dd-c-monster-card');
    if (mCard) {
      mCard.classList.toggle('dd-combatant--boss', snap.monster.tier === 'boss');
      mCard.classList.toggle('dd-combatant--elite', snap.monster.tier === 'elite' || snap.monster.tier === 'miniboss');
    }

    const tierPrefix =
      snap.monster.tier === 'boss'
        ? 'BOSS · '
        : snap.monster.tier === 'miniboss'
          ? 'MINI BOSS · '
          : snap.monster.tier === 'elite'
            ? 'ELITE · '
            : '';

    this._setText('dd-c-monster-name', snap.monster.name);
    this._setText('dd-c-monster-type', `${tierPrefix}${snap.monster.type.toUpperCase()}`);
    this._setText('dd-c-monster-hp-text', `${snap.monster.hp} / ${snap.monster.maxHp} HP`);
    this._setText(
      'dd-c-monster-stats',
      `ATK ${getEnemyEffectiveAttack(snap.monster)} · DEF ${getEnemyEffectiveDefense(snap.monster)}`
    );

    const phaseBadge = document.getElementById('dd-c-boss-phase-badge');
    if (phaseBadge) {
      if (snap.monster.tier === 'boss' && snap.monster.totalPhases > 1) {
        phaseBadge.classList.remove('hidden');
        phaseBadge.textContent = `PHASE ${snap.monster.currentPhase} / ${snap.monster.totalPhases}${snap.monster.phaseName ? ` · ${snap.monster.phaseName.toUpperCase()}` : ''}`;
      } else {
        phaseBadge.classList.add('hidden');
      }
    }

    const phaseBanner = document.getElementById('dd-boss-phase-banner');
    if (phaseBanner) {
      if (snap.lastPhaseTransition?.transitioned) {
        phaseBanner.textContent = snap.lastPhaseTransition.logMessage;
        phaseBanner.classList.remove('hidden');
      } else {
        phaseBanner.classList.add('hidden');
      }
    }

    const mFill = document.getElementById('dd-c-monster-hp-fill');
    if (mFill) {
      mFill.style.width = `${Math.round((snap.monster.hp / snap.monster.maxHp) * 100)}%`;
      mFill.classList.toggle('pixel-bar__fill--purple', snap.monster.tier === 'boss');
    }

    const mCanvas = document.getElementById('dd-c-monster-canvas');
    if (mCanvas) {
      if (snap.monster.tier && snap.monster.tier !== 'normal') {
        renderAdvancedEnemySprite(mCanvas, snap.monster.id, snap.monster.tier, 4);
      } else {
        renderMonsterSprite(mCanvas, snap.monster.id, 4);
      }
    }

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

    // Challenge Panel (never exposes hidden test answers or solutionReference)
    if (snap.currentChallenge) {
      const ch = snap.currentChallenge;
      this._setText('dd-combat-ch-name', ch.name);
      this._setText('dd-combat-ch-desc', ch.description || '');
      this._setText('dd-combat-ch-meta', `${ch.concept} · ${ch.difficulty}`);
      const instrEl = document.getElementById('dd-combat-ch-instructions');
      if (instrEl) instrEl.innerHTML = formatInlineCodeHtml(ch.instructions);

      const ioEl = document.getElementById('dd-combat-ch-io');
      if (ioEl) {
        const firstPublic = ch.testCases?.[0];
        const inputsKeys = firstPublic?.inputs ? Object.keys(firstPublic.inputs) : [];
        const inputStr = inputsKeys.length > 0 ? `Inputs: ${inputsKeys.join(', ')}` : 'Inputs: Live Combat State';
        const hasExpectedOutput = Array.isArray(ch.expectedOutput)
          ? ch.expectedOutput.length > 0
          : Boolean(ch.expectedOutput);
        const expectedStr = hasExpectedOutput
          ? `Expected Output: ${Array.isArray(ch.expectedOutput) ? ch.expectedOutput.join(' / ') : ch.expectedOutput}`
          : `Tests: ${ch.testCases?.length || 1} case(s)`;
        ioEl.textContent = `${inputStr} · ${expectedStr}`;
      }

      this._setText('dd-combat-ch-allowed', ch.allowedOperations.join(', ') || 'None');
      this._setText('dd-combat-hint-text', `Hint: ${ch.hint}`);
    }

    // Challenge Validation Status (including Apprentice Invalid Block Structure feedback)
    const statusEl = document.getElementById('dd-combat-validation-status');
    const feedbackBox = document.getElementById('dd-combat-error-box');
    if (statusEl && feedbackBox) {
      if (this.lastBlockErrors && this.lastBlockErrors.length > 0) {
        const first = this.lastBlockErrors[0];
        statusEl.className = 'pixel-badge pixel-badge--crimson';
        statusEl.textContent = 'INVALID BLOCK STRUCTURE';
        feedbackBox.innerHTML = `<strong>[${escapeHtml(first.category)}]</strong> ${escapeHtml(first.message)}<br /><span class="text-gold">Hint: ${escapeHtml(first.hint)}</span>`;
        feedbackBox.classList.remove('hidden');
      } else if (!snap.lastValidation) {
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
        feedbackBox.innerHTML = `<strong>[${escapeHtml(fb?.category || 'Error')}]${escapeHtml(loc)}</strong> ${escapeHtml(fb?.explanation || '')}<br /><span class="text-gold">Hint: ${escapeHtml(fb?.hint || '')}</span>`;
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

    this.renderActiveSkillsBar();
  }

  renderActiveSkillsBar() {
    if (!this.skillManager) return;
    const energyState = this.skillManager.resourceManager.getState();
    this._setText(
      'dd-combat-energy-text',
      `${energyState.currentEnergy} / ${energyState.maxEnergy} ENERGY (+${energyState.regenPerTurn}/turn)`
    );
    const eFill = document.getElementById('dd-combat-energy-fill');
    if (eFill) {
      eFill.style.width = `${Math.round((energyState.currentEnergy / Math.max(1, energyState.maxEnergy)) * 100)}%`;
    }

    const bar = document.getElementById('dd-combat-skills-bar');
    if (!bar) return;
    bar.innerHTML = '';

    const activeSkills = this.skillManager.getEquippedActiveSkills();
    if (activeSkills.length === 0) {
      bar.innerHTML = '<span class="font-mono text-muted" style="font-size: var(--dd-text-xs);">No active skills equipped — unlock &amp; equip skills in the Skills &amp; Builds screen.</span>';
      return;
    }

    // Clear selection if selected skill is no longer ready
    if (this.selectedSkillId && !activeSkills.some((s) => s.id === this.selectedSkillId && s.isReady)) {
      this.selectedSkillId = null;
    }

    for (const s of activeSkills) {
      const selected = this.selectedSkillId === s.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = selected
        ? 'pixel-btn pixel-btn--gold pixel-btn--active'
        : s.isReady
          ? 'pixel-btn pixel-btn--purple'
          : 'pixel-btn pixel-btn--ghost';
      btn.style.fontSize = 'var(--dd-text-xs)';
      btn.disabled = !s.isReady;
      const cdNote = s.remainingCooldown > 0 ? ` [CD ${s.remainingCooldown}t]` : ` [${s.energyCost}E]`;
      btn.textContent = `${selected ? '★ ' : ''}${s.name}${cdNote}`;
      btn.addEventListener('click', () => {
        this.selectedSkillId = selected ? null : s.id;
        this.renderActiveSkillsBar();
        showToast(
          this.selectedSkillId
            ? `Channelling "${s.name}" — solve the challenge to cast it!`
            : 'Cancelled skill channel (normal combat action).'
        );
      });
      bar.appendChild(btn);
    }
  }

  _setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }
}
