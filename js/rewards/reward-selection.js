/**
 * DEBUG DUNGEON — Reward Selection UI Controller (Phase 06)
 * Connects RewardManager to #screen-reward, #screen-dungeon loot HUD, and post-victory flow.
 */

import { showToast } from '../ui/toast.js';

export class RewardSelectionController {
  constructor({ eventBus, rewardManager, gameState, screenManager }) {
    this.eventBus = eventBus;
    this.rewardManager = rewardManager;
    this.gameState = gameState;
    this.screenManager = screenManager;
  }

  async init() {
    try {
      await this.rewardManager.loadData({ baseUrl: './data' });
    } catch (err) {
      showToast(`Failed to load reward tables: ${err.message}`);
    }

    this.eventBus.on('reward:offer-created', () => this.render());
    this.eventBus.on('reward:claimed', ({ reward }) => {
      this.render();
      showToast(`Claimed ${reward.rarityLabel} reward: ${reward.name}!`);
    });
    this.eventBus.on('reward:run-reset', () => this.render());
    this.eventBus.on('currency:changed', () => this.renderLootSummary());
    this.eventBus.on('relics:changed', () => this.renderLootSummary());
    this.eventBus.on('items:changed', () => this.renderLootSummary());

    this.eventBus.on('state:changed', ({ reason }) => {
      if (reason === 'run:cleared') {
        this.rewardManager.resetRun();
      }
    });

    this.eventBus.on('screen:changed', ({ to }) => {
      if (to === 'reward' || to === 'dungeon' || to === 'inventory') {
        this.render();
      }
    });

    this.render();
  }

  render() {
    this.renderRewardScreen();
    this.renderLootSummary();
  }

  renderRewardScreen() {
    const statusEl = document.getElementById('dd-reward-status-banner');
    const gridEl = document.getElementById('dd-reward-choices-grid');
    const continueBar = document.getElementById('dd-reward-continue-bar');
    if (!gridEl || !statusEl) return;

    const offer = this.rewardManager.getPendingOffer();
    gridEl.innerHTML = '';

    if (!offer) {
      statusEl.textContent =
        'No victory reward pending. Defeat a monster in the Combat Arena to unlock reward selection (defeat grants no rewards).';
      if (continueBar) continueBar.classList.add('hidden');
      return;
    }

    if (offer.claimed) {
      statusEl.textContent = `Reward claimed from ${offer.monsterName}: ${offer.claimedReward?.name}. Continue your run!`;
      if (continueBar) continueBar.classList.remove('hidden');
    } else {
      statusEl.textContent = `Victory over ${offer.monsterName} (Floor ${offer.floor})! Select ONE reward below:`;
      if (continueBar) continueBar.classList.add('hidden');
    }

    for (const choice of offer.choices) {
      const isClaimedCard = offer.claimed && offer.claimedReward?.rewardId === choice.rewardId;
      const isLockedCard = offer.claimed && !isClaimedCard;

      const card = document.createElement('article');
      card.className = `dd-reward-card ${choice.rarityClass} ${isClaimedCard ? 'dd-reward-card--claimed' : ''} ${isLockedCard ? 'dd-reward-card--locked' : ''}`;

      const top = document.createElement('div');
      top.className = 'dd-section-header';

      const icon = document.createElement('span');
      icon.className = 'dd-reward-icon';
      icon.textContent = choice.icon || choice.type.toUpperCase();

      const badge = document.createElement('span');
      badge.className = `pixel-badge ${choice.rarityClass}`;
      badge.textContent = choice.rarityLabel;

      top.append(icon, badge);

      const title = document.createElement('h3');
      title.className = 'dd-section-title';
      title.style.color = choice.rarityColor;
      title.textContent = choice.name;

      const desc = document.createElement('p');
      desc.className = 'text-secondary';
      desc.style.fontSize = 'var(--dd-text-sm)';
      desc.textContent = choice.description;

      const effect = document.createElement('p');
      effect.className = 'font-mono text-gold';
      effect.style.fontSize = 'var(--dd-text-xs)';
      effect.textContent = choice.effectSummary;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = isClaimedCard ? 'pixel-btn pixel-btn--gold' : 'pixel-btn pixel-btn--purple';
      btn.disabled = offer.claimed;
      btn.textContent = isClaimedCard ? 'Claimed ✓' : offer.claimed ? 'Locked' : 'Select Reward';
      btn.addEventListener('click', () => {
        const res = this.rewardManager.claimReward(choice.rewardId);
        if (!res.success) {
          showToast(res.reason);
        }
      });

      card.append(top, title, desc, effect, btn);
      gridEl.appendChild(card);
    }
  }

  renderLootSummary() {
    const snap = this.rewardManager.getSnapshot();
    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setText('dd-run-gold', `${snap.gold} Gold`);
    setText('dd-run-relics-count', `${snap.relics.length} Relic(s)`);
    setText('dd-run-items-count', `${snap.items.reduce((s, i) => s + i.quantity, 0)} Item(s)`);
    setText(
      'dd-run-active-mods',
      `+${snap.modifiers.attackBonus} ATK · +${snap.modifiers.defenseBonus} DEF · +${snap.modifiers.maxHpBonus} MaxHP · +${Math.round(snap.modifiers.critChanceBonus * 100)}% CRIT`
    );

    const relicList = document.getElementById('dd-inv-relics-list');
    if (relicList) {
      relicList.textContent = snap.relics.length
        ? snap.relics.map((r) => `${r.name} [${r.rarity}]`).join(', ')
        : 'None acquired yet';
    }

    const itemList = document.getElementById('dd-inv-items-list');
    if (itemList) {
      itemList.textContent = snap.items.length
        ? snap.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')
        : 'None collected yet';
    }
  }
}
