/**
 * DEBUG DUNGEON — Save Slots, Backup, Continue Run, Statistics, Run History & Codex UI Controller (Phase 14)
 * Connects SaveManager, StatisticsManager, RunHistoryManager, and CodexManager to live gameplay & DOM.
 */

import { showToast } from '../ui/toast.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${rem}s`;
  if (mins > 0) return `${mins}m ${rem}s`;
  return `${rem}s`;
}

function formatTimestamp(iso) {
  if (!iso) return 'Never';
  try {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? 'Unknown' : d.toLocaleString();
  } catch {
    return 'Unknown';
  }
}

export class SaveCodexController {
  constructor({
    eventBus,
    saveManager,
    statisticsManager,
    runHistoryManager,
    codexManager,
    progressionManager,
    profileStore,
    rewardManager,
    inventoryManager,
    combatController,
    dungeonController,
    gameState,
    screenManager,
  }) {
    this.eventBus = eventBus;
    this.saveManager = saveManager;
    this.statisticsManager = statisticsManager;
    this.runHistoryManager = runHistoryManager;
    this.codexManager = codexManager;
    this.progressionManager = progressionManager;
    this.profileStore = profileStore;
    this.rewardManager = rewardManager;
    this.inventoryManager = inventoryManager;
    this.combatController = combatController;
    this.dungeonController = dungeonController;
    this.gameState = gameState;
    this.screenManager = screenManager;

    this.activeCodexTab = 'overview';
    this.codexSearch = '';
    this.codexFilter = 'all';
    this.pendingDeleteSlotId = null;
    this.selectedHistoryRunId = null;
  }

  async init() {
    if (this.saveManager.skillManager?.loadData) {
      try {
        await this.saveManager.skillManager.loadData({ baseUrl: './data' });
      } catch {
        // Ignore if running in headless test without fetch
      }
    }
    this.saveManager.initializeActiveSlot();
    this.bindStaticEvents();
    this.bindGameplayTelemetry();

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        this.saveManager.saveCurrentSlot({ includeActiveRun: true });
      });
    }

    this.renderAll();
  }

  bindStaticEvents() {
    // Main Menu Continue Saved Run button
    document.getElementById('dd-btn-continue-run')?.addEventListener('click', () => {
      const res = this.saveManager.continueSavedRun();
      if (res.restored) {
        const snap = res.snapshot;
        this.gameState.selectCodingMode(snap.run.codingMode);
        this.dungeonController.render(snap);
        this.screenManager.navigate('dungeon');
        showToast(`Continued saved run on Floor ${snap.run.currentFloor}!`);
      } else {
        showToast(res.reason || 'Unable to restore saved run.');
      }
    });

    // Manual Checkpoint Save button inside Dungeon
    document.getElementById('dd-btn-save-manual')?.addEventListener('click', () => {
      const res = this.saveManager.saveCurrentSlot({ includeActiveRun: true });
      showToast(res.hasActiveRun ? 'Active dungeon run checkpoint saved!' : 'Profile & progress saved!');
      this.renderContinueButton();
      this.renderSaveSlots();
    });

    // Export Backup JSON
    document.getElementById('dd-btn-save-export')?.addEventListener('click', () => {
      const exp = this.saveManager.exportSaveJson();
      if (!exp.ok) {
        showToast(exp.reason);
        return;
      }
      const box = document.getElementById('dd-save-backup-text');
      if (box) box.value = exp.json;

      // Trigger downloadable JSON file cleanly
      try {
        const blob = new Blob([exp.json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `debug-dungeon-backup-${this.saveManager.getActiveSlotId()}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        // Fallback: text already placed in textarea
      }
      this._setBackupStatus('Backup JSON exported successfully.', 'emerald');
      showToast('Exported save backup JSON.');
    });

    // Import Backup JSON (from textarea or uploaded file)
    document.getElementById('dd-btn-save-import')?.addEventListener('click', () => {
      const raw = document.getElementById('dd-save-backup-text')?.value ?? '';
      this._handleImportJson(raw);
    });

    document.getElementById('dd-save-import-file')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '');
        const box = document.getElementById('dd-save-backup-text');
        if (box) box.value = text;
        this._handleImportJson(text);
      };
      reader.readAsText(file);
    });

    // Track Hint clicks cleanly
    document.getElementById('dd-btn-combat-hint')?.addEventListener('click', () => {
      this.statisticsManager.recordHintUsed();
      this.saveManager.saveCurrentSlot({ includeActiveRun: true });
    });

    // Codex Tabs, Search & Filter
    document.querySelectorAll('[data-codex-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCodexTab = btn.dataset.codexCat || 'overview';
        this.codexFilter = 'all';
        this.renderCodex();
      });
    });

    document.getElementById('dd-codex-search')?.addEventListener('input', (e) => {
      this.codexSearch = e.target.value;
      this.renderCodex();
    });
  }

  _handleImportJson(rawText) {
    const res = this.saveManager.importSaveJson(rawText, this.saveManager.getActiveSlotId());
    if (res.success) {
      this.gameState.updatePlayerInfo(this.profileStore.getProfile());
      this._setBackupStatus(
        `Imported "${res.profileName}" into ${res.slotId.toUpperCase()} (schema v${res.migratedFromVersion}).`,
        'emerald'
      );
      showToast(`Imported save profile "${res.profileName}"!`);
      this.renderAll();
    } else {
      this._setBackupStatus(`Import rejected: ${res.reason}`, 'crimson');
      showToast(`Import failed: ${res.reason}`);
    }
  }

  _setBackupStatus(message, tone = 'gold') {
    const el = document.getElementById('dd-save-backup-status');
    if (!el) return;
    el.className = `font-mono text-${tone}`;
    el.textContent = message;
  }

  bindGameplayTelemetry() {
    if (!this.eventBus) return;

    this.eventBus.on('run:started', (snap) => {
      this.statisticsManager.recordRunStarted(snap?.run?.codingMode);
      this.saveManager.saveCurrentSlot({ includeActiveRun: true });
      this.renderContinueButton();
    });

    this.eventBus.on('run:floor-advanced', (snap) => {
      this.statisticsManager.recordFloorCompleted(snap?.run?.currentFloor || 1);
      this.saveManager.saveCurrentSlot({ includeActiveRun: true });
      this.renderContinueButton();
    });

    this.eventBus.on('run:updated', () => {
      this.saveManager.saveCurrentSlot({ includeActiveRun: true });
      this.renderContinueButton();
    });

    this.eventBus.on('run:ended', (snap) => {
      const finalResult = snap?.run?.finalResult;
      if (finalResult) {
        this.statisticsManager.recordRunCompleted(finalResult);
        this.runHistoryManager.recordRun(finalResult);
      }
      this.saveManager.clearActiveRunCheckpoint();
      this.saveManager.saveCurrentSlot({ includeActiveRun: false });
      this.renderAll();
    });

    this.eventBus.on('run:reset', () => {
      this.saveManager.clearActiveRunCheckpoint();
      this.saveManager.saveCurrentSlot({ includeActiveRun: false });
      this.renderContinueButton();
      this.renderSaveSlots();
    });

    // Combat discovery & combat telemetry
    this.eventBus.on('combat:started', (snap) => {
      if (snap?.monster?.id) {
        this.codexManager.discoverMonster(snap.monster.id, { encountered: true, defeated: false });
      }
      this.statisticsManager.resetChallengeAttemptStreak();
    });

    this.eventBus.on('combat:updated', (snap) => {
      if (snap?.lastValidation) {
        const isFirst = !this.statisticsManager._currentChallengeFailed;
        this.statisticsManager.recordChallengeAttempt({ success: snap.lastValidation.success });
        if (snap.lastValidation.challengeId) {
          this.codexManager.recordChallengeResult(snap.lastValidation.challengeId, {
            codingMode: snap.codingMode,
            success: snap.lastValidation.success,
            isFirstAttempt: isFirst,
            instructionsUsed: snap.lastValidation.executionResults?.instructionsUsed || 0,
          });
        }
      }
      if (snap?.lastPlayerFeedback || snap?.lastMonsterFeedback) {
        this.statisticsManager.recordCombatTurn({
          damageDealt: snap.lastPlayerFeedback?.damage || 0,
          healingPerformed: snap.lastPlayerFeedback?.healed || 0,
          damageReceived: snap.lastMonsterFeedback?.damage || 0,
        });
      }
    });

    this.eventBus.on('combat:ended', (snap) => {
      if (snap?.result?.victory && snap?.monster?.id) {
        this.codexManager.discoverMonster(snap.monster.id, { encountered: false, defeated: true });
        this.statisticsManager.recordMonsterDefeated(snap.monster.tier || 'normal');
      }
      this.saveManager.saveCurrentSlot({ includeActiveRun: true });
    });

    // Collection discoveries (Relics, Items, Equipment, Gold)
    this.eventBus.on('relics:changed', (payload) => {
      if (payload?.relic?.id) {
        this.codexManager.discoverRelic(payload.relic.id);
        this.statisticsManager.syncCollectionCounts({
          relicsDiscovered: this.codexManager.getDiscoveredRelicsCount(),
          equipmentDiscovered: this.codexManager.getDiscoveredEquipmentCount(this.inventoryManager),
        });
      }
    });

    this.eventBus.on('inventory:changed', (payload) => {
      if (payload?.action === 'add' && payload?.itemId) {
        this.codexManager.discoverItem(payload.itemId, payload.added || 1);
        const def = this.inventoryManager.getDefinition(payload.itemId);
        if (def?.inventoryCategory === 'consumables') {
          this.statisticsManager.recordConsumableCollected(payload.added || 1);
        }
        this.statisticsManager.syncCollectionCounts({
          relicsDiscovered: this.codexManager.getDiscoveredRelicsCount(),
          equipmentDiscovered: this.codexManager.getDiscoveredEquipmentCount(this.inventoryManager),
        });
      }
      if (payload?.action !== 'reset') {
        this.saveManager.saveCurrentSlot({ includeActiveRun: true });
      }
    });

    this.eventBus.on('currency:changed', (payload) => {
      if (payload?.delta > 0) {
        this.statisticsManager.recordGoldCollected(payload.delta);
      }
    });

    this.eventBus.on('equipment:changed', (payload) => {
      if (payload?.action !== 'reset') {
        this.saveManager.saveCurrentSlot({ includeActiveRun: true });
      }
    });

    this.eventBus.on('profile:updated', () => {
      this.saveManager.saveCurrentSlot({ includeActiveRun: false });
      this.renderSaveSlots();
    });

    this.eventBus.on('screen:changed', ({ to }) => {
      if (to === 'main-menu') this.renderContinueButton();
      if (to === 'player-profile') this.renderSaveSlots();
      if (to === 'statistics') this.renderStatisticsScreen();
      if (to === 'codex') this.renderCodex();
    });
  }

  renderAll() {
    this.renderContinueButton();
    this.renderSaveSlots();
    this.renderStatisticsScreen();
    this.renderCodex();
  }

  renderContinueButton() {
    const btn = document.getElementById('dd-btn-continue-run');
    if (!btn) return;
    const preview = this.saveManager.getSavedRunPreview();
    if (preview) {
      btn.classList.remove('hidden');
      btn.textContent = `Continue Saved Run (Floor ${preview.floor} · ${preview.codingMode.toUpperCase()})`;
    } else {
      btn.classList.add('hidden');
    }
  }

  renderSaveSlots() {
    const grid = document.getElementById('dd-save-slots-list');
    if (!grid) return;
    grid.innerHTML = '';

    const slots = this.saveManager.getSlotSummaries();
    for (const s of slots) {
      const card = document.createElement('div');
      card.className = `dd-unlock-item ${s.isActive ? 'dd-unlock-item--unlocked' : ''}`;
      card.style.flexDirection = 'column';
      card.style.alignItems = 'stretch';
      card.style.gap = '8px';

      const top = document.createElement('div');
      top.className = 'dd-screen-bar';
      top.innerHTML = `
        <div>
          <strong class="${s.isActive ? 'text-gold' : 'text-primary'}">${escapeHtml(s.slotId.toUpperCase())} — ${escapeHtml(s.name)}</strong>
          <span class="text-muted" style="display:block; font-size:0.7rem;">
            ${s.occupied ? `Lv. ${s.level} · Best Floor ${s.highestFloor} · ${s.totalRuns} Runs · Last: ${escapeHtml(formatTimestamp(s.lastPlayedAt))}` : 'No saved profile yet.'}
          </span>
        </div>
        <div class="dd-scale-controls">
          ${s.isActive ? '<span class="pixel-badge pixel-badge--gold">ACTIVE</span>' : ''}
          ${s.hasActiveRun ? `<span class="pixel-badge pixel-badge--emerald">RUN F${s.activeRunFloor}</span>` : ''}
        </div>
      `;

      const actions = document.createElement('div');
      actions.className = 'dd-scale-controls';

      if (!s.occupied) {
        const newBtn = document.createElement('button');
        newBtn.type = 'button';
        newBtn.className = 'pixel-btn pixel-btn--gold';
        newBtn.textContent = 'Create Profile';
        newBtn.addEventListener('click', () => {
          const nameInput = document.getElementById('dd-profile-name-input');
          const res = this.saveManager.createNewProfile(s.slotId, nameInput?.value.trim() || `Adventurer ${s.slotId.slice(-1)}`);
          if (res.success) {
            this.gameState.updatePlayerInfo(this.profileStore.getProfile());
            showToast(`Created profile in ${s.slotId.toUpperCase()}!`);
            this.renderAll();
          } else {
            showToast(res.reason);
          }
        });
        actions.appendChild(newBtn);
      } else {
        if (!s.isActive) {
          const loadBtn = document.createElement('button');
          loadBtn.type = 'button';
          loadBtn.className = 'pixel-btn pixel-btn--purple';
          loadBtn.textContent = 'Load Slot';
          loadBtn.addEventListener('click', () => {
            const res = this.saveManager.loadSlot(s.slotId);
            if (res.success) {
              this.gameState.updatePlayerInfo(this.profileStore.getProfile());
              showToast(`Loaded ${s.slotId.toUpperCase()} (${s.name}).`);
              this.renderAll();
            }
          });
          actions.appendChild(loadBtn);
        }

        if (s.hasActiveRun) {
          const contBtn = document.createElement('button');
          contBtn.type = 'button';
          contBtn.className = 'pixel-btn pixel-btn--gold';
          contBtn.textContent = `Continue F${s.activeRunFloor}`;
          contBtn.addEventListener('click', () => {
            const res = this.saveManager.continueSavedRun(s.slotId);
            if (res.restored) {
              this.dungeonController.render(res.snapshot);
              this.screenManager.navigate('dungeon');
              showToast(`Continued run on Floor ${res.snapshot.run.currentFloor}!`);
            } else {
              showToast(res.reason);
            }
          });
          actions.appendChild(contBtn);
        }

        if (this.pendingDeleteSlotId === s.slotId) {
          const confirmBtn = document.createElement('button');
          confirmBtn.type = 'button';
          confirmBtn.className = 'pixel-btn pixel-btn--danger';
          confirmBtn.textContent = 'Confirm Delete';
          confirmBtn.addEventListener('click', () => {
            this.pendingDeleteSlotId = null;
            this.saveManager.deleteSlot(s.slotId, { confirmed: true });
            this.gameState.updatePlayerInfo(this.profileStore.getProfile());
            showToast(`Deleted save ${s.slotId.toUpperCase()}.`);
            this.renderAll();
          });

          const cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.className = 'pixel-btn pixel-btn--ghost';
          cancelBtn.textContent = 'Cancel';
          cancelBtn.addEventListener('click', () => {
            this.pendingDeleteSlotId = null;
            this.renderSaveSlots();
          });
          actions.append(confirmBtn, cancelBtn);
        } else {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'pixel-btn pixel-btn--ghost';
          delBtn.textContent = 'Delete';
          delBtn.addEventListener('click', () => {
            this.pendingDeleteSlotId = s.slotId;
            this.renderSaveSlots();
          });
          actions.appendChild(delBtn);
        }
      }

      card.append(top, actions);
      grid.appendChild(card);
    }
  }

  renderStatisticsScreen() {
    const st = this.statisticsManager.getStats();
    const prof = this.profileStore.getProfile();
    const records = this.runHistoryManager.getPersonalRecords();
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    // General
    setText('dd-stat-playtime', formatDuration(st.general.totalPlaytimeSec));
    setText('dd-stat-total-runs', String(Math.max(st.general.totalRuns, prof.totalRuns)));
    setText('dd-stat-win-loss', `${Math.max(st.general.totalVictories, prof.totalVictories)} W · ${Math.max(st.general.totalDefeats, prof.totalDefeats)} L`);
    setText('dd-stat-highest-floor', String(Math.max(st.general.highestFloor, prof.highestFloor)));
    setText('dd-stat-floors-done', String(st.general.totalFloorsCompleted));

    // Combat
    setText('dd-stat-monsters', String(Math.max(st.combat.monstersDefeated, prof.totalMonstersDefeated)));
    setText('dd-stat-elites', String(Math.max(st.combat.elitesDefeated, prof.totalElitesDefeated)));
    setText('dd-stat-bosses', String(Math.max(st.combat.bossesDefeated, prof.totalBossesDefeated)));
    setText('dd-stat-dmg-dealt', String(st.combat.totalDamageDealt));
    setText('dd-stat-dmg-taken', String(st.combat.totalDamageReceived));
    setText('dd-stat-healed', String(st.combat.totalHealingPerformed));

    // Coding
    setText('dd-stat-ch-done', `${st.coding.challengesCompleted} / ${st.coding.challengesAttempted}`);
    setText('dd-stat-first-try', String(st.coding.firstAttemptSuccesses));
    setText('dd-stat-failed', String(st.coding.failedAttempts));
    setText('dd-stat-hints', String(st.coding.hintsUsed));
    setText('dd-stat-mode-usage', `Apprentice: ${st.coding.apprenticeModeUsage} · Veteran: ${st.coding.veteranModeUsage}`);

    // Collection
    setText('dd-stat-relics', String(this.codexManager.getDiscoveredRelicsCount()));
    setText('dd-stat-equip', String(this.codexManager.getDiscoveredEquipmentCount(this.inventoryManager)));
    setText('dd-stat-consumables', String(st.collection.consumablesCollected));
    setText('dd-stat-gold', `${Math.max(st.collection.totalGoldCollected, prof.totalGoldEarned)} Gold`);

    // Best Run highlight
    const bestEl = document.getElementById('dd-history-best-run');
    if (bestEl) {
      bestEl.textContent = records.bestRun
        ? `Best Run: Floor ${records.bestRun.finalFloor} (${records.bestRun.codingMode.toUpperCase()}) · ${records.bestRun.monstersDefeated} Monsters · ${records.bestRun.challengesCompleted} Challenges`
        : 'Complete a dungeon run to establish your Personal Best record.';
    }

    this._renderRunHistoryList(document.getElementById('dd-run-history-list'));
  }

  _renderRunHistoryList(container) {
    if (!container) return;
    container.innerHTML = '';
    const history = this.runHistoryManager.getHistory();
    if (history.length === 0) {
      container.innerHTML = '<div class="dd-empty-state">No completed dungeon runs recorded yet.</div>';
      return;
    }

    for (const run of history) {
      const row = document.createElement('div');
      row.className = 'dd-unlock-item dd-unlock-item--unlocked';
      row.innerHTML = `
        <div class="dd-unlock-item__info">
          <strong class="text-gold">Floor ${run.finalFloor} · ${escapeHtml(run.outcome.toUpperCase())} (${escapeHtml(run.codingMode.toUpperCase())})</strong>
          <span class="text-muted">${escapeHtml(formatTimestamp(run.endedAt))} · ${escapeHtml(formatDuration(run.durationSec))} · ${run.monstersDefeated} Monsters · ${run.bossesDefeated} Bosses · ${run.challengesCompleted} Challenges · ${run.goldCollected} Gold</span>
        </div>
        <span class="pixel-badge pixel-badge--purple">${escapeHtml(run.seed || run.runId.slice(-6))}</span>
      `;
      container.appendChild(row);
    }
  }

  async renderCodex() {
    const contentEl = document.getElementById('dd-codex-content');
    const summaryEl = document.getElementById('dd-codex-summary-badge');
    if (!contentEl) return;

    document.querySelectorAll('[data-codex-cat]').forEach((btn) => {
      btn.classList.toggle('pixel-btn--active', btn.dataset.codexCat === this.activeCodexTab);
    });

    await this.combatController?.ensureChallengesLoaded?.();
    const allChallenges = this.combatController?.challenges || [];
    const monsters = this.codexManager.getMonsterEntries(this.combatController?.encounterCatalog, {
      search: this.codexSearch,
    });
    const items = this.codexManager.getItemEntries(this.inventoryManager, {
      search: this.codexSearch,
    });
    const relics = this.codexManager.getRelicEntries(this.rewardManager, {
      search: this.codexSearch,
    });
    const chEntries = this.codexManager.getChallengeEntries(allChallenges, {
      search: this.codexSearch,
    });

    const mDisc = monsters.filter((m) => m.discovered).length;
    const iDisc = items.filter((i) => i.discovered).length;
    const rDisc = relics.filter((r) => r.discovered).length;
    const cDone = chEntries.filter((c) => c.completed).length;

    contentEl.innerHTML = '';

    if (this.activeCodexTab === 'overview') {
      if (summaryEl) summaryEl.textContent = 'DISCOVERY OVERVIEW';
      contentEl.innerHTML = `
        <div class="dd-stat-row"><span>Monsters Discovered</span><strong class="text-gold">${mDisc} / ${monsters.length}</strong></div>
        <div class="dd-stat-row"><span>Items &amp; Equipment Discovered</span><strong class="text-emerald">${iDisc} / ${items.length}</strong></div>
        <div class="dd-stat-row"><span>Relics Discovered</span><strong class="text-purple">${rDisc} / ${relics.length}</strong></div>
        <div class="dd-stat-row"><span>Coding Challenges Completed</span><strong class="text-cyan">${cDone} / ${chEntries.length}</strong></div>
        <div class="dd-stat-row"><span>Completed Runs Recorded</span><strong class="text-gold">${this.runHistoryManager.getHistory().length}</strong></div>
      `;
      return;
    }

    if (this.activeCodexTab === 'monsters') {
      if (summaryEl) summaryEl.textContent = `${mDisc} / ${monsters.length} DISCOVERED`;
      for (const m of monsters) {
        const card = document.createElement('div');
        card.className = `dd-unlock-item ${m.discovered ? 'dd-unlock-item--unlocked' : 'dd-unlock-item--locked'}`;
        card.innerHTML = `
          <div class="dd-unlock-item__info">
            <strong class="${m.discovered ? 'text-gold' : 'text-muted'}">${m.name}</strong>
            <span class="text-secondary">${m.description}</span>
            <span class="text-muted">${m.statsSummary}${m.discovered && m.abilities.length ? ` · Abilities: ${m.abilities.join(', ')}` : ''}</span>
          </div>
          <span class="pixel-badge ${m.discovered ? 'pixel-badge--purple' : ''}">${m.discovered ? `Seen ${m.encounters} · Slain ${m.defeats}` : 'LOCKED'}</span>
        `;
        contentEl.appendChild(card);
      }
      return;
    }

    if (this.activeCodexTab === 'items') {
      if (summaryEl) summaryEl.textContent = `${iDisc} / ${items.length} DISCOVERED`;
      for (const it of items) {
        const card = document.createElement('div');
        card.className = `dd-unlock-item ${it.discovered ? 'dd-unlock-item--unlocked' : 'dd-unlock-item--locked'}`;
        card.innerHTML = `
          <div class="dd-unlock-item__info">
            <strong class="${it.discovered ? 'text-gold' : 'text-muted'}">${it.name}</strong>
            <span class="text-secondary">${it.description}</span>
            <span class="text-muted">${it.effectSummary}</span>
          </div>
          <span class="pixel-badge">${it.discovered ? `${it.rarity.toUpperCase()} · ×${it.timesCollected}` : 'UNDISCOVERED'}</span>
        `;
        contentEl.appendChild(card);
      }
      return;
    }

    if (this.activeCodexTab === 'relics') {
      if (summaryEl) summaryEl.textContent = `${rDisc} / ${relics.length} DISCOVERED`;
      for (const r of relics) {
        const card = document.createElement('div');
        card.className = `dd-unlock-item ${r.discovered ? 'dd-unlock-item--unlocked' : 'dd-unlock-item--locked'}`;
        card.innerHTML = `
          <div class="dd-unlock-item__info">
            <strong class="${r.discovered ? 'text-purple' : 'text-muted'}">${r.name}</strong>
            <span class="text-secondary">${r.description}</span>
          </div>
          <span class="pixel-badge">${r.discovered ? r.rarity.toUpperCase() : 'UNDISCOVERED'}</span>
        `;
        contentEl.appendChild(card);
      }
      return;
    }

    if (this.activeCodexTab === 'challenges') {
      if (summaryEl) summaryEl.textContent = `${cDone} / ${chEntries.length} COMPLETED`;
      for (const ch of chEntries) {
        const modeTags = [];
        if (ch.apprenticeCompleted) modeTags.push('APPRENTICE ✓');
        if (ch.veteranCompleted) modeTags.push('VETERAN ✓');
        const card = document.createElement('div');
        card.className = `dd-unlock-item ${ch.completed ? 'dd-unlock-item--unlocked' : 'dd-unlock-item--locked'}`;
        card.innerHTML = `
          <div class="dd-unlock-item__info">
            <strong class="${ch.completed ? 'text-emerald' : 'text-muted'}">${ch.name}</strong>
            <span class="text-secondary">${ch.description}</span>
            <span class="text-muted">${ch.concept} · ${ch.difficulty}${ch.discovered ? ` · Attempts: ${ch.attempts}` : ''}${ch.firstAttemptSuccess ? ' · 1st-Try ★' : ''}${modeTags.length ? ` · ${modeTags.join(' / ')}` : ''}</span>
          </div>
          <span class="pixel-badge ${ch.completed ? 'pixel-badge--emerald' : ''}">${ch.completed ? 'SOLVED' : ch.discovered ? 'ATTEMPTED' : 'HIDDEN'}</span>
        `;
        contentEl.appendChild(card);
      }
      return;
    }

    if (this.activeCodexTab === 'achievements') {
      const milestones = this.progressionManager.milestoneManager.getAllWithStatus(this.profileStore.getProfile());
      const done = milestones.filter((m) => m.completed).length;
      if (summaryEl) summaryEl.textContent = `${done} / ${milestones.length} ACHIEVED`;
      for (const m of milestones) {
        const card = document.createElement('div');
        card.className = `dd-unlock-item ${m.completed ? 'dd-unlock-item--unlocked' : 'dd-unlock-item--locked'}`;
        card.innerHTML = `
          <div class="dd-unlock-item__info">
            <strong class="${m.completed ? 'text-emerald' : 'text-muted'}">${m.name}</strong>
            <span class="text-secondary">${m.description}</span>
          </div>
          <span class="pixel-badge ${m.completed ? 'pixel-badge--emerald' : ''}">${m.completed ? 'UNLOCKED' : `${m.progress}/${m.target}`}</span>
        `;
        contentEl.appendChild(card);
      }
      return;
    }

    if (this.activeCodexTab === 'history') {
      if (summaryEl) summaryEl.textContent = `${this.runHistoryManager.getHistory().length} RUN(S)`;
      this._renderRunHistoryList(contentEl);
      return;
    }

    if (this.activeCodexTab === 'statistics') {
      const st = this.statisticsManager.getStats();
      if (summaryEl) summaryEl.textContent = 'CAREER SNAPSHOT';
      contentEl.innerHTML = `
        <div class="dd-stat-row"><span>Total Playtime</span><strong class="text-gold">${formatDuration(st.general.totalPlaytimeSec)}</strong></div>
        <div class="dd-stat-row"><span>Total Runs / Highest Floor</span><strong class="text-emerald">${st.general.totalRuns} Runs · Floor ${st.general.highestFloor}</strong></div>
        <div class="dd-stat-row"><span>Combat Totals</span><strong class="text-crimson">${st.combat.monstersDefeated} Slain · ${st.combat.totalDamageDealt} DMG Dealt · ${st.combat.totalHealingPerformed} Healed</strong></div>
        <div class="dd-stat-row"><span>Coding Mastery</span><strong class="text-purple">${st.coding.challengesCompleted} Solved · ${st.coding.firstAttemptSuccesses} 1st-Try · ${st.coding.hintsUsed} Hints</strong></div>
      `;
    }
  }
}
