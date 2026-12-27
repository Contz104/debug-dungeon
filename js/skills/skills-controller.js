/**
 * DEBUG DUNGEON — Responsive Skills, Skill Tree & Build Presets UI Controller (Phase 11)
 * Mounts into #screen-skills and synchronizes with CombatController's Active Skill Bar.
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

export class SkillsController {
  constructor({ eventBus, skillManager, profileStore, combatController, gameState }) {
    this.eventBus = eventBus;
    this.skillManager = skillManager;
    this.profileStore = profileStore;
    this.combatController = combatController;
    this.gameState = gameState;

    this.activeBranchId = 'offense';
    this.selectedSkillId = 'act-power-strike';
  }

  async init() {
    try {
      await this.skillManager.loadData({ baseUrl: './data' });
    } catch (err) {
      showToast(`Failed to load skill trees: ${err.message}`);
    }

    this.bindEvents();

    const rerender = () => {
      this.render();
      this.combatController?.renderActiveSkillsBar?.();
    };

    if (this.eventBus) {
      this.eventBus.on('profile:updated', (prof) => {
        this.skillManager.syncFromProfile(prof);
        rerender();
      });
      this.eventBus.on('progression:run-processed', (summary) => {
        if (summary?.profileSnapshot) {
          this.skillManager.syncFromProfile(summary.profileSnapshot);
        }
        rerender();
      });
      this.eventBus.on('skills:points-changed', rerender);
      this.eventBus.on('skills:unlocked', rerender);
      this.eventBus.on('skills:reset', rerender);
      this.eventBus.on('builds:changed', () => {
        this.skillManager.persist();
        rerender();
      });
      this.eventBus.on('screen:changed', ({ to }) => {
        if (to === 'skills') rerender();
      });
    }

    this.render();
  }

  _isInActiveCombat() {
    const snap = this.combatController?.combatManager?.getSnapshot();
    return Boolean(snap && snap.phase !== 'idle' && snap.phase !== 'victory' && snap.phase !== 'defeat');
  }

  bindEvents() {
    document.querySelectorAll('[data-skill-branch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeBranchId = btn.dataset.skillBranch || 'offense';
        this.render();
      });
    });

    document.getElementById('dd-btn-skill-respec')?.addEventListener('click', () => {
      const res = this.skillManager.resetAllSkills({ inCombat: this._isInActiveCombat() });
      showToast(res.success ? `Respec complete! Refunded ${res.refunded} Skill Point(s).` : res.reason);
    });

    document.getElementById('dd-build-preset-select')?.addEventListener('change', (e) => {
      const res = this.skillManager.buildManager.switchPreset(e.target.value, {
        inCombat: this._isInActiveCombat(),
      });
      showToast(res.success ? `Switched to build "${res.activeBuild.name}".` : res.reason);
    });

    document.getElementById('dd-btn-build-create')?.addEventListener('click', () => {
      const input = document.getElementById('dd-build-name-input');
      const name = input?.value.trim() || `Build #${this.skillManager.buildManager.getAllPresets().length + 1}`;
      const res = this.skillManager.buildManager.createPreset(name);
      if (res.success) {
        this.skillManager.buildManager.switchPreset(res.preset.id, { inCombat: this._isInActiveCombat() });
        if (input) input.value = '';
        showToast(`Created build preset "${res.preset.name}".`);
      } else {
        showToast(res.reason);
      }
    });

    document.getElementById('dd-btn-build-rename')?.addEventListener('click', () => {
      const input = document.getElementById('dd-build-name-input');
      const active = this.skillManager.buildManager.getActiveBuild();
      const name = input?.value.trim();
      if (!name) {
        showToast('Enter a new name in the Build Name field first.');
        return;
      }
      const res = this.skillManager.buildManager.renamePreset(active.id, name);
      if (res.success) {
        if (input) input.value = '';
        showToast(`Renamed active build to "${res.preset.name}".`);
      } else {
        showToast(res.reason);
      }
    });
  }

  render() {
    const level = this.skillManager.getPlayerLevel();
    const pm = this.skillManager.pointManager;
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setText('dd-skills-sp-avail', `AVAILABLE SP: ${pm.getAvailable()}`);
    setText('dd-skills-sp-spent', `SPENT: ${pm.getSpent()} / ${pm.getTotalEarned()}`);

    document.querySelectorAll('[data-skill-branch]').forEach((btn) => {
      btn.classList.toggle('pixel-btn--active', btn.dataset.skillBranch === this.activeBranchId);
    });

    this._renderBuildBar();
    this._renderSkillTree(level);
    this._renderSkillInspector(level);
    this._renderActiveBuildSummary();
  }

  _renderBuildBar() {
    const select = document.getElementById('dd-build-preset-select');
    if (!select) return;
    const presets = this.skillManager.buildManager.getAllPresets();
    select.innerHTML = presets
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}" ${p.isActive ? 'selected' : ''}>${escapeHtml(p.name)} (${p.activeSkillIds.length}A / ${p.passiveSkillIds.length}P)</option>`
      )
      .join('');
  }

  _renderSkillTree(playerLevel) {
    const container = document.getElementById('dd-skill-tree-view');
    if (!container) return;
    container.innerHTML = '';

    const branches = this.skillManager.treeManager.getTreeView({ playerLevel });
    const branch = branches.find((b) => b.id === this.activeBranchId) || branches[0];
    if (!branch) return;

    const descEl = document.getElementById('dd-skill-branch-desc');
    if (descEl) {
      descEl.textContent = `${branch.name.toUpperCase()} BRANCH (${branch.unlockedCount}/${branch.totalCount} unlocked): ${branch.description}`;
    }

    for (const tierObj of branch.tiers) {
      const tierRow = document.createElement('div');
      tierRow.className = 'dd-skill-tier';

      const tierLabel = document.createElement('div');
      tierLabel.className = 'dd-skill-tier__label';
      tierLabel.textContent = `TIER ${tierObj.tier}`;
      tierRow.appendChild(tierLabel);

      const nodesWrap = document.createElement('div');
      nodesWrap.className = 'dd-skill-tier__nodes';

      for (const node of tierObj.nodes) {
        const isSelected = node.id === this.selectedSkillId;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `dd-skill-node dd-skill-node--${node.status} ${isSelected ? 'dd-skill-node--selected' : ''}`;
        btn.innerHTML = `
          <div class="dd-inv-card__top">
            <span class="dd-reward-icon">${node.icon}</span>
            <span class="pixel-badge">${node.category.toUpperCase()}</span>
          </div>
          <strong class="dd-inv-card__name">${node.name}</strong>
          <span class="dd-inv-card__meta">Rank ${node.rank}/${node.maxRank} · ${node.skillPointCost} SP</span>
        `;
        btn.addEventListener('click', () => {
          this.selectedSkillId = node.id;
          this.render();
        });
        nodesWrap.appendChild(btn);
      }

      tierRow.appendChild(nodesWrap);
      container.appendChild(tierRow);
    }
  }

  _renderSkillInspector(playerLevel) {
    const panel = document.getElementById('dd-skill-inspector');
    if (!panel) return;
    panel.innerHTML = '';

    const skill = this.skillManager.database.getSkill(this.selectedSkillId);
    if (!skill) {
      panel.innerHTML = '<div class="dd-empty-state">Select a skill node to inspect details, prerequisites, and unlock or equip it.</div>';
      return;
    }

    const rank = this.skillManager.unlockManager.getRank(skill.id);
    const check = this.skillManager.unlockManager.canUnlock(skill.id, { playerLevel });
    const build = this.skillManager.buildManager.getActiveBuild();
    const isEquipped =
      skill.category === 'active'
        ? build.activeSkillIds.includes(skill.id)
        : build.passiveSkillIds.includes(skill.id);

    const head = document.createElement('div');
    head.className = 'dd-section-header';
    head.innerHTML = `<h3 class="dd-section-title">${skill.name}</h3><span class="pixel-badge pixel-badge--gold">${skill.category.toUpperCase()} · T${skill.tier}</span>`;

    const meta = document.createElement('p');
    meta.className = 'font-mono text-muted';
    meta.style.fontSize = 'var(--dd-text-xs)';
    const cdText = skill.category === 'active' ? ` · CD ${skill.cooldown}t · ${skill.energyCost} Energy` : '';
    meta.textContent = `Rank ${rank}/${skill.maxRank} · Cost: ${skill.skillPointCost} SP · Req Lv. ${skill.requiredLevel}${cdText}`;

    const desc = document.createElement('p');
    desc.className = 'text-secondary';
    desc.style.fontSize = 'var(--dd-text-sm)';
    desc.textContent = skill.description;

    const preText = document.createElement('p');
    preText.className = 'font-mono text-purple';
    preText.style.fontSize = 'var(--dd-text-xs)';
    preText.textContent =
      skill.prerequisites.length > 0
        ? `Prerequisites: ${skill.prerequisites.map((id) => this.skillManager.database.getSkill(id)?.name || id).join(', ')}`
        : 'Prerequisites: None (Tier 1 Root Skill)';

    const actions = document.createElement('div');
    actions.className = 'dd-scale-controls';
    actions.style.marginTop = 'var(--dd-space-2)';

    const unlockBtn = document.createElement('button');
    unlockBtn.type = 'button';
    unlockBtn.className = check.ok ? 'pixel-btn pixel-btn--gold' : 'pixel-btn pixel-btn--ghost';
    unlockBtn.disabled = !check.ok;
    unlockBtn.textContent =
      rank >= skill.maxRank ? 'Max Rank' : rank > 0 ? `Upgrade (${skill.skillPointCost} SP)` : `Unlock (${skill.skillPointCost} SP)`;
    unlockBtn.addEventListener('click', () => {
      const res = this.skillManager.unlockOrUpgradeSkill(skill.id, {
        playerLevel,
        inCombat: this._isInActiveCombat(),
      });
      showToast(res.success ? `Unlocked ${skill.name} (Rank ${res.rank})!` : res.reason);
    });
    actions.appendChild(unlockBtn);

    if (rank > 0) {
      const eqBtn = document.createElement('button');
      eqBtn.type = 'button';
      eqBtn.className = isEquipped ? 'pixel-btn pixel-btn--danger' : 'pixel-btn pixel-btn--purple';
      eqBtn.textContent = isEquipped ? 'Remove from Build' : 'Equip to Build';
      eqBtn.addEventListener('click', () => {
        const res = this.skillManager.buildManager.toggleSkillInActiveBuild(skill.id, {
          inCombat: this._isInActiveCombat(),
        });
        showToast(res.success ? `${isEquipped ? 'Removed' : 'Equipped'} ${skill.name} in build.` : res.reason);
      });
      actions.appendChild(eqBtn);
    }

    panel.append(head, meta, desc, preText);
    if (!check.ok && rank < skill.maxRank && check.reason) {
      const lockNote = document.createElement('p');
      lockNote.className = 'font-mono text-crimson';
      lockNote.style.fontSize = 'var(--dd-text-xs)';
      lockNote.textContent = `Locked: ${check.reason}`;
      panel.appendChild(lockNote);
    }
    panel.appendChild(actions);
  }

  _renderActiveBuildSummary() {
    const build = this.skillManager.buildManager.getActiveBuild();
    const limits = this.skillManager.buildManager.getLimits();
    const actEl = document.getElementById('dd-build-active-list');
    const pasEl = document.getElementById('dd-build-passive-list');

    if (actEl) {
      const names = build.activeSkillIds.map((id) => this.skillManager.database.getSkill(id)?.name || id);
      actEl.textContent = names.length
        ? `${names.join(', ')} (${names.length}/${limits.maxActive})`
        : `None equipped (0/${limits.maxActive})`;
    }
    if (pasEl) {
      const names = build.passiveSkillIds.map((id) => {
        const s = this.skillManager.database.getSkill(id);
        const r = this.skillManager.unlockManager.getRank(id);
        return s ? `${s.name} R${r}` : id;
      });
      pasEl.textContent = names.length
        ? `${names.join(', ')} (${names.length}/${limits.maxPassive})`
        : `None equipped (0/${limits.maxPassive})`;
    }
  }
}
