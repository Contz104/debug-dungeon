/**
 * DEBUG DUNGEON — Player Profile & Post-Run Progression UI Controller (Phase 09)
 * Renders permanent Player Profile (Level, XP bar, Codex Shards, Titles, Cosmetics, Milestones, Unlocks)
 * and the Post-Run Progression summary screen without exposing any internal dev tools.
 */

import { showToast } from '../ui/toast.js';

const ALL_COSMETIC_CLASSES = [
  'dd-cosmetic--obsidian',
  'dd-cosmetic--gold-crest',
  'dd-cosmetic--mystic-rune',
  'dd-cosmetic--crimson-seal',
  'dd-cosmetic--archon',
  'dd-cosmetic--abyssal-gold',
];

export class PostRunProfileController {
  constructor({ eventBus, progressionManager, profileStore, gameState }) {
    this.eventBus = eventBus;
    this.progressionManager = progressionManager;
    this.profileStore = profileStore;
    this.gameState = gameState;
  }

  async init() {
    try {
      await this.progressionManager.loadData({ baseUrl: './data' });
    } catch (err) {
      showToast(`Failed to load progression data: ${err.message}`);
    }

    if (this.eventBus) {
      this.eventBus.on('profile:updated', (profile) => {
        this.renderProfile(profile);
      });

      this.eventBus.on('progression:run-processed', (summary) => {
        if (this.gameState && summary?.profileSnapshot) {
          this.gameState.updatePlayerInfo(summary.profileSnapshot);
        }
        this.renderPostRunSummary(summary);
        this.renderProfile(summary?.profileSnapshot || this.profileStore.getProfile());
      });

      this.eventBus.on('screen:changed', ({ to }) => {
        if (to === 'player-profile' || to === 'main-menu') {
          this.renderProfile(this.profileStore.getProfile());
        } else if (to === 'run-summary') {
          this.renderPostRunSummary(this.progressionManager.getLastSummary());
        }
      });
    }

    this.renderProfile(this.profileStore.getProfile());
    this.renderPostRunSummary(this.progressionManager.getLastSummary());
  }

  renderProfile(profile = null) {
    const prof = profile || this.profileStore.getProfile();
    const selectedTitle = this.progressionManager.titleManager.getSelectedTitle();
    const selectedCosmetic = this.progressionManager.cosmeticManager.getSelectedCosmetic();

    const setText = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    };

    // Main Menu status strip additions
    setText('dd-menu-player-title', selectedTitle?.name || 'The Debugger');
    setText('dd-menu-codex-shards', `${prof.codexShards} Shards`);

    // Player Profile Identity & Level/XP
    setText('dd-prof-id', prof.playerId || 'DD-PLR-0000');
    setText('dd-prof-level', `Lv. ${prof.level}`);
    setText('dd-prof-title-badge', selectedTitle?.name || 'The Debugger');
    setText('dd-prof-xp-text', `${prof.currentXp} / ${prof.xpToNextLevel} XP (Total: ${prof.totalXp} XP)`);

    const xpFill = document.getElementById('dd-prof-xp-fill');
    if (xpFill) {
      const pct = Math.min(100, Math.round((prof.currentXp / Math.max(1, prof.xpToNextLevel)) * 100));
      xpFill.style.width = `${pct}%`;
    }

    // Apply visual-only cosmetic frame class to portrait frame
    const frameEl = document.getElementById('dd-profile-portrait-frame');
    if (frameEl) {
      frameEl.classList.remove(...ALL_COSMETIC_CLASSES);
      if (selectedCosmetic?.cssClass) {
        frameEl.classList.add(selectedCosmetic.cssClass);
      }
    }

    // Permanent Currency & Lifetime Statistics
    setText('dd-prof-shards', `${prof.codexShards} Codex Shards`);
    setText('dd-prof-shards-total', `${prof.totalCodexShardsEarned} Earned Lifetime`);
    setText('dd-prof-runs', String(prof.totalRuns));
    setText('dd-prof-floor', `Floor ${prof.highestFloor}`);
    setText('dd-prof-victories', String(prof.totalVictories));
    setText('dd-prof-defeats', String(prof.totalDefeats));
    setText('dd-prof-monsters', String(prof.totalMonstersDefeated));
    setText('dd-prof-bosses', String(prof.totalBossesDefeated));
    setText('dd-prof-gold', `${prof.totalGoldEarned} Gold`);

    this._renderTitles(prof);
    this._renderCosmetics(prof);
    this._renderMilestones(prof);
    this._renderUnlocks(prof);
  }

  _renderTitles() {
    const container = document.getElementById('dd-prof-titles-list');
    if (!container) return;
    container.innerHTML = '';

    const titles = this.progressionManager.titleManager.getAllTitles();
    for (const title of titles) {
      const card = document.createElement('div');
      card.className = `dd-unlock-item ${title.unlocked ? 'dd-unlock-item--unlocked' : 'dd-unlock-item--locked'}`;

      const info = document.createElement('div');
      info.className = 'dd-unlock-item__info';

      const nameEl = document.createElement('strong');
      nameEl.className = title.selected ? 'text-gold' : title.unlocked ? 'text-primary' : 'text-muted';
      nameEl.textContent = title.selected ? `${title.name} (EQUIPPED)` : title.name;

      const descEl = document.createElement('span');
      descEl.className = 'text-muted';
      descEl.textContent = title.description;

      info.appendChild(nameEl);
      info.appendChild(descEl);

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = title.selected
        ? 'pixel-btn pixel-btn--gold pixel-btn--active'
        : title.unlocked
          ? 'pixel-btn pixel-btn--purple'
          : 'pixel-btn pixel-btn--ghost';
      actionBtn.disabled = !title.unlocked || title.selected;
      actionBtn.textContent = title.selected ? 'Equipped' : title.unlocked ? 'Equip' : 'Locked';
      actionBtn.addEventListener('click', () => {
        const res = this.progressionManager.titleManager.equipTitle(title.id);
        if (res.success) {
          if (this.gameState) this.gameState.updatePlayerInfo(this.profileStore.getProfile());
          showToast(`Equipped title "${title.name}".`);
        } else {
          showToast(res.reason);
        }
      });

      card.appendChild(info);
      card.appendChild(actionBtn);
      container.appendChild(card);
    }
  }

  _renderCosmetics() {
    const container = document.getElementById('dd-prof-cosmetics-list');
    if (!container) return;
    container.innerHTML = '';

    const cosmetics = this.progressionManager.cosmeticManager.getAllCosmetics();
    for (const cos of cosmetics) {
      const card = document.createElement('div');
      card.className = `dd-unlock-item ${cos.unlocked ? 'dd-unlock-item--unlocked' : 'dd-unlock-item--locked'}`;

      const info = document.createElement('div');
      info.className = 'dd-unlock-item__info';

      const nameEl = document.createElement('strong');
      nameEl.className = cos.selected ? 'text-gold' : cos.unlocked ? 'text-primary' : 'text-muted';
      nameEl.textContent = cos.selected ? `${cos.name} (ACTIVE)` : cos.name;

      const descEl = document.createElement('span');
      descEl.className = 'text-muted';
      descEl.textContent = cos.description;

      info.appendChild(nameEl);
      info.appendChild(descEl);

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = cos.selected
        ? 'pixel-btn pixel-btn--gold pixel-btn--active'
        : cos.unlocked
          ? 'pixel-btn pixel-btn--purple'
          : 'pixel-btn pixel-btn--ghost';
      actionBtn.disabled = !cos.unlocked || cos.selected;
      actionBtn.textContent = cos.selected ? 'Active' : cos.unlocked ? 'Apply' : 'Locked';
      actionBtn.addEventListener('click', () => {
        const res = this.progressionManager.cosmeticManager.equipCosmetic(cos.id);
        if (res.success) {
          if (this.gameState) this.gameState.updatePlayerInfo(this.profileStore.getProfile());
          showToast(`Applied cosmetic "${cos.name}" (visual only).`);
        } else {
          showToast(res.reason);
        }
      });

      card.appendChild(info);
      card.appendChild(actionBtn);
      container.appendChild(card);
    }
  }

  _renderMilestones(prof) {
    const container = document.getElementById('dd-prof-milestones-list');
    if (!container) return;
    container.innerHTML = '';

    const milestones = this.progressionManager.milestoneManager.getAllWithStatus(prof);
    const completedCount = milestones.filter((m) => m.completed).length;
    const badge = document.getElementById('dd-prof-milestones-badge');
    if (badge) badge.textContent = `${completedCount} / ${milestones.length} COMPLETED`;

    for (const m of milestones) {
      const card = document.createElement('div');
      card.className = `dd-unlock-item ${m.completed ? 'dd-unlock-item--unlocked' : 'dd-unlock-item--locked'}`;

      const info = document.createElement('div');
      info.className = 'dd-unlock-item__info';

      const nameEl = document.createElement('strong');
      nameEl.className = m.completed ? 'text-emerald' : 'text-secondary';
      nameEl.textContent = m.name;

      const descEl = document.createElement('span');
      descEl.className = 'text-muted';
      descEl.textContent = `${m.description} · Reward: +${m.reward?.codexShards || 0} Codex Shards`;

      info.appendChild(nameEl);
      info.appendChild(descEl);

      const statusEl = document.createElement('span');
      statusEl.className = m.completed ? 'pixel-badge pixel-badge--emerald' : 'pixel-badge';
      statusEl.textContent = m.completed ? 'COMPLETE' : `${m.progress} / ${m.target}`;

      card.appendChild(info);
      card.appendChild(statusEl);
      container.appendChild(card);
    }
  }

  _renderUnlocks(prof) {
    const container = document.getElementById('dd-prof-unlocks-list');
    if (!container) return;
    container.innerHTML = '';

    const unlocks = this.progressionManager.unlockManager.getAllWithStatus(prof);
    const unlockedCount = unlocks.filter((u) => u.unlocked).length;
    const badge = document.getElementById('dd-prof-unlocks-badge');
    if (badge) badge.textContent = `${unlockedCount} / ${unlocks.length} UNLOCKED`;

    for (const u of unlocks) {
      const card = document.createElement('div');
      card.className = `dd-unlock-item ${u.unlocked ? 'dd-unlock-item--unlocked' : 'dd-unlock-item--locked'}`;

      const info = document.createElement('div');
      info.className = 'dd-unlock-item__info';

      const nameEl = document.createElement('strong');
      nameEl.className = u.unlocked ? 'text-gold' : 'text-muted';
      nameEl.textContent = u.name;

      const descEl = document.createElement('span');
      descEl.className = 'text-muted';
      descEl.textContent = `[${String(u.category || 'unlock').toUpperCase()}] ${u.description}`;

      info.appendChild(nameEl);
      info.appendChild(descEl);

      const badgeEl = document.createElement('span');
      badgeEl.className = u.unlocked ? 'pixel-badge pixel-badge--gold' : 'pixel-badge';
      badgeEl.textContent = u.unlocked ? 'UNLOCKED' : 'LOCKED';

      card.appendChild(info);
      card.appendChild(badgeEl);
      container.appendChild(card);
    }
  }

  renderPostRunSummary(summary) {
    const setText = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value;
    };

    const levelUpBanner = document.getElementById('dd-postrun-levelup-banner');
    const milestonesEl = document.getElementById('dd-postrun-milestones');
    const unlocksEl = document.getElementById('dd-postrun-unlocks');
    const xpFill = document.getElementById('dd-postrun-xp-fill');

    if (!summary) {
      if (levelUpBanner) levelUpBanner.classList.add('hidden');
      setText('dd-postrun-xp', '+0 XP');
      setText('dd-postrun-xp-breakdown', 'Complete a dungeon run to earn permanent Experience and Codex Shards.');
      setText('dd-postrun-shards', '+0 Codex Shards');
      const prof = this.profileStore.getProfile();
      setText('dd-postrun-level-progress', `Lv. ${prof.level} · ${prof.currentXp} / ${prof.xpToNextLevel} XP`);
      if (xpFill) {
        xpFill.style.width = `${Math.min(100, Math.round((prof.currentXp / Math.max(1, prof.xpToNextLevel)) * 100))}%`;
      }
      if (milestonesEl) milestonesEl.innerHTML = '<div class="text-muted">No new milestones completed in this run.</div>';
      if (unlocksEl) unlocksEl.innerHTML = '<div class="text-muted">No new content unlocked in this run.</div>';
      return;
    }

    if (levelUpBanner) {
      levelUpBanner.classList.toggle('hidden', !summary.leveledUp);
      if (summary.leveledUp) {
        const gained = summary.levelResult.levelsGained;
        levelUpBanner.textContent =
          gained > 1
            ? `MULTI LEVEL UP! Lv. ${summary.levelResult.previousLevel} → Lv. ${summary.levelResult.newLevel} (+${gained} Levels)`
            : `LEVEL UP! Reached Player Level ${summary.levelResult.newLevel}!`;
      }
    }

    setText('dd-postrun-xp', `+${summary.xpGained} XP`);
    const parts = [];
    const b = summary.xpBreakdown || {};
    if (b.floorsXp) parts.push(`Floors +${b.floorsXp}`);
    if (b.monstersXp) parts.push(`Monsters +${b.monstersXp}`);
    if (b.elitesXp) parts.push(`Elites +${b.elitesXp}`);
    if (b.miniBossesXp) parts.push(`Mini Bosses +${b.miniBossesXp}`);
    if (b.bossesXp) parts.push(`Bosses +${b.bossesXp}`);
    if (b.challengesXp) parts.push(`Challenges +${b.challengesXp}`);
    if (b.victoryBonus) parts.push(`Victory +${b.victoryBonus}`);
    setText('dd-postrun-xp-breakdown', parts.length > 0 ? parts.join(' · ') : 'Run participation');

    const shardDetail =
      summary.milestoneShards > 0
        ? `+${summary.totalShardsGained} Codex Shards (Run +${summary.shardBreakdown.totalShards} · Milestones +${summary.milestoneShards})`
        : `+${summary.totalShardsGained} Codex Shards`;
    setText('dd-postrun-shards', shardDetail);

    const prof = summary.profileSnapshot || this.profileStore.getProfile();
    setText('dd-postrun-level-progress', `Lv. ${prof.level} · ${prof.currentXp} / ${prof.xpToNextLevel} XP`);
    if (xpFill) {
      xpFill.style.width = `${Math.min(100, Math.round((prof.currentXp / Math.max(1, prof.xpToNextLevel)) * 100))}%`;
    }

    if (milestonesEl) {
      milestonesEl.innerHTML = '';
      if (!summary.newlyCompletedMilestones || summary.newlyCompletedMilestones.length === 0) {
        milestonesEl.innerHTML = '<div class="text-muted">No new milestones completed in this run.</div>';
      } else {
        for (const m of summary.newlyCompletedMilestones) {
          const row = document.createElement('div');
          row.className = 'dd-unlock-item dd-unlock-item--unlocked';
          row.innerHTML = `<div class="dd-unlock-item__info"><strong class="text-emerald">${m.name}</strong><span class="text-muted">${m.description}</span></div><span class="pixel-badge pixel-badge--gold">+${m.reward?.codexShards || 0} SHARDS</span>`;
          milestonesEl.appendChild(row);
        }
      }
    }

    if (unlocksEl) {
      unlocksEl.innerHTML = '';
      if (!summary.newlyUnlockedContent || summary.newlyUnlockedContent.length === 0) {
        unlocksEl.innerHTML = '<div class="text-muted">No new content unlocked in this run.</div>';
      } else {
        for (const u of summary.newlyUnlockedContent) {
          const row = document.createElement('div');
          row.className = 'dd-unlock-item dd-unlock-item--unlocked';
          row.innerHTML = `<div class="dd-unlock-item__info"><strong class="text-gold">${u.name}</strong><span class="text-muted">${u.description || ''}</span></div><span class="pixel-badge pixel-badge--purple">${String(u.category || 'UNLOCK').toUpperCase()}</span>`;
          unlocksEl.appendChild(row);
        }
      }
    }
  }
}
