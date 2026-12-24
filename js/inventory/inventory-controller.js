/**
 * DEBUG DUNGEON — Responsive Inventory, Equipment & Item UI Controller (Phase 10)
 * Mounts into #screen-inventory and the in-combat consumables quick bar.
 */

import { BASE_CHARACTER_STATS } from '../core/config.js';
import { showToast } from '../ui/toast.js';
import { EQUIPMENT_SLOT_IDS, getSlotDefinition } from './equipment-slots.js';
import { calculatePlayerStats } from './stat-calculator.js';
import { buildItemInspection } from './item-inspector.js';
import { RUN_LIFECYCLE } from '../dungeon/run-state.js';

export class InventoryController {
  constructor({
    eventBus,
    inventoryManager,
    equipmentManager,
    consumableManager,
    rewardManager,
    runManager,
    combatController,
    gameState,
    skillManager = null,
  }) {
    this.eventBus = eventBus;
    this.inventoryManager = inventoryManager;
    this.equipmentManager = equipmentManager;
    this.consumableManager = consumableManager;
    this.rewardManager = rewardManager;
    this.runManager = runManager;
    this.combatController = combatController;
    this.gameState = gameState;
    this.skillManager = skillManager;

    this.activeCategory = 'all';
    this.sortBy = 'rarity-desc';
    this.searchTerm = '';
    this.selected = null; // { source: 'inventory' | 'equipped', itemId, slotId }
  }

  async init() {
    try {
      await this.inventoryManager.loadData({ baseUrl: './data' });
      if (this.rewardManager) {
        this.rewardManager.attachInventoryManager(this.inventoryManager);
      }
    } catch (err) {
      showToast(`Failed to load inventory catalogs: ${err.message}`);
    }

    this.bindEvents();

    const rerender = () => {
      this._syncRunStats();
      this.render();
      this.renderCombatConsumablesBar();
    };

    if (this.eventBus) {
      this.eventBus.on('inventory:changed', rerender);
      this.eventBus.on('equipment:changed', rerender);
      this.eventBus.on('consumable:used', rerender);
      this.eventBus.on('consumable:buffs-expired', rerender);
      this.eventBus.on('consumable:reset', rerender);
      this.eventBus.on('reward:claimed', rerender);
      this.eventBus.on('reward:run-reset', rerender);
      this.eventBus.on('run:started', rerender);
      this.eventBus.on('run:updated', rerender);
      this.eventBus.on('combat:started', () => this.renderCombatConsumablesBar());
      this.eventBus.on('combat:updated', () => this.renderCombatConsumablesBar());
      this.eventBus.on('combat:ended', () => {
        this.consumableManager.tickBattleEnd();
        rerender();
      });
      this.eventBus.on('screen:changed', ({ to }) => {
        if (to === 'inventory') rerender();
        if (to === 'combat') this.renderCombatConsumablesBar();
      });
    }

    this.render();
    this.renderCombatConsumablesBar();
  }

  bindEvents() {
    document.querySelectorAll('[data-inv-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCategory = btn.dataset.invCat || 'all';
        this.render();
      });
    });

    document.getElementById('dd-inv-sort')?.addEventListener('change', (e) => {
      this.sortBy = e.target.value;
      this.render();
    });

    document.getElementById('dd-inv-search')?.addEventListener('input', (e) => {
      this.searchTerm = e.target.value;
      this.render();
    });
  }

  _getCurrentHpPair() {
    const runSnap = this.runManager?.getSnapshot()?.run;
    const combatSnap = this.combatController?.combatManager?.getSnapshot();
    const inCombat = combatSnap && combatSnap.phase !== 'idle' && combatSnap.phase !== 'victory' && combatSnap.phase !== 'defeat';
    if (inCombat && combatSnap.player) {
      return { playerHp: combatSnap.player.hp, maxHp: combatSnap.player.maxHp };
    }
    if (runSnap && runSnap.runStatus === RUN_LIFECYCLE.ACTIVE) {
      return { playerHp: runSnap.playerHp, maxHp: runSnap.playerMaxHp };
    }
    return { playerHp: BASE_CHARACTER_STATS.hp, maxHp: BASE_CHARACTER_STATS.maxHp };
  }

  computeCurrentStats() {
    const { playerHp, maxHp } = this._getCurrentHpPair();
    const eqMods = this.equipmentManager.getModifiers({ playerHp, maxHp });
    const relMods = this.rewardManager ? this.rewardManager.getCombatModifiers({ playerHp, maxHp }) : null;
    const ownedRelicCount = this.rewardManager ? this.rewardManager.relicManager.getOwnedRelics().length : 0;
    const pasMods = this.skillManager
      ? this.skillManager.getPassiveModifiers({ playerHp, maxHp, ownedRelicCount })
      : null;
    return calculatePlayerStats({
      baseStats: BASE_CHARACTER_STATS,
      equipmentModifiers: eqMods,
      relicModifiers: relMods,
      passiveSkillModifiers: pasMods,
      consumableBuffs: this.consumableManager.getActiveBuffs(),
    });
  }

  _syncRunStats() {
    const calc = this.computeCurrentStats();
    // Sync runState maxHp safely when equipment changes during an active run
    if (this.runManager?.runState && this.runManager.runState.runStatus === RUN_LIFECYCLE.ACTIVE) {
      const rs = this.runManager.runState;
      const nextMax = calc.final.maxHp;
      if (nextMax !== rs.playerMaxHp) {
        const delta = nextMax - rs.playerMaxHp;
        rs.playerMaxHp = Math.max(1, nextMax);
        rs.playerHp = Math.max(1, Math.min(rs.playerMaxHp, delta > 0 ? rs.playerHp + delta : rs.playerHp));
      }
      rs.playerStats = {
        attack: calc.final.attack,
        defense: calc.final.defense,
        critChance: calc.final.critChance,
      };
    }

    // Sync live combatant modifiers if currently inside a battle
    const cm = this.combatController?.combatManager;
    if (cm?.player && !cm.stateMachine.isEnded()) {
      cm._syncDynamicModifiers();
      const nextMax = calc.final.maxHp;
      if (nextMax !== cm.player.maxHp) {
        const delta = nextMax - cm.player.maxHp;
        cm.player.maxHp = Math.max(1, nextMax);
        cm.player.hp = Math.max(1, Math.min(cm.player.maxHp, delta > 0 ? cm.player.hp + delta : cm.player.hp));
      }
      this.combatController.render(cm.getSnapshot());
    }
  }

  useConsumableItem(itemId, { fromCombat = false } = {}) {
    const cm = this.combatController?.combatManager;
    const combatSnap = cm?.getSnapshot();
    const inCombat = Boolean(
      cm?.player &&
        combatSnap &&
        combatSnap.phase !== 'idle' &&
        combatSnap.phase !== 'victory' &&
        combatSnap.phase !== 'defeat'
    );
    const runSnap = this.runManager?.getSnapshot()?.run;
    const runActive = Boolean(runSnap && runSnap.runStatus === RUN_LIFECYCLE.ACTIVE);

    const calc = this.computeCurrentStats();
    const res = this.consumableManager.useConsumable(itemId, {
      inCombat: fromCombat || inCombat,
      runActive,
      combatPlayer: inCombat ? cm.player : null,
      runState: runActive ? this.runManager.runState : null,
      healMultiplier: calc.final.healMultiplier,
    });

    showToast(res.success ? res.summary : res.reason);

    if (res.success) {
      if (inCombat && cm) {
        cm.log.add({
          turn: cm.stateMachine.turnNumber,
          type: 'heal',
          message: res.summary,
        });
        cm._syncDynamicModifiers();
        this.combatController.render(cm.getSnapshot());
      }
      if (this.runManager && runActive) {
        this.runManager._emit('run:updated');
      }
    }
    return res;
  }

  render() {
    const snap = this.inventoryManager.getSnapshot();
    const equipped = this.equipmentManager.getEquipped();
    const calc = this.computeCurrentStats();

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    // Capacity & Full Banner
    setText('dd-inv-capacity-badge', `SLOTS: ${snap.usedSlots} / ${snap.capacity}`);
    const fullBanner = document.getElementById('dd-inv-full-banner');
    if (fullBanner) fullBanner.classList.toggle('hidden', !snap.isFull);

    // Highlight active category tab
    document.querySelectorAll('[data-inv-cat]').forEach((btn) => {
      btn.classList.toggle('pixel-btn--active', btn.dataset.invCat === this.activeCategory);
    });

    // Final Calculated Stats Readout (Base + Equipment + Relics + Buffs)
    setText('dd-inv-stat-hp', `${calc.final.maxHp} (Base ${calc.base.maxHp} + ${calc.modifiers.maxHpBonus})`);
    setText('dd-inv-stat-atk', `${calc.final.attack} (Base ${calc.base.attack} + ${calc.modifiers.attackBonus})`);
    setText('dd-inv-stat-def', `${calc.final.defense} (Base ${calc.base.defense} + ${calc.modifiers.defenseBonus})`);
    setText(
      'dd-inv-stat-crit',
      `${Math.round(calc.final.critChance * 100)}% (Crit ×${calc.final.critDamage.toFixed(2)})`
    );
    setText(
      'dd-inv-stat-bonuses',
      `Heal ×${calc.final.healMultiplier.toFixed(2)} · Gold ×${calc.final.goldMultiplier.toFixed(2)}`
    );

    // Active Consumable Buffs strip
    const buffsEl = document.getElementById('dd-inv-active-buffs');
    if (buffsEl) {
      const buffs = this.consumableManager.getActiveBuffs();
      buffsEl.textContent = buffs.length
        ? buffs.map((b) => `${b.name} (${b.remainingBattles} battle(s))`).join(' · ')
        : 'None active';
    }

    // Legacy slot summary text IDs (preserved for compatibility)
    setText('dd-inv-weapon', equipped.weapon ? equipped.weapon.name : 'Basic Weapon');
    setText('dd-inv-armor', equipped.chest ? equipped.chest.name : 'Empty Slot');
    setText('dd-inv-accessory', equipped.accessory1 ? equipped.accessory1.name : 'Empty Slot');

    this._renderEquipmentSlots(equipped);
    this._renderItemGrid();
    this._renderInspector();
  }

  _renderEquipmentSlots(equipped) {
    const grid = document.getElementById('dd-equip-slots-grid');
    if (!grid) return;
    grid.innerHTML = '';

    for (const slotId of EQUIPMENT_SLOT_IDS) {
      const slotDef = getSlotDefinition(slotId, this.inventoryManager.slotsConfig);
      const item = equipped[slotId];
      const tier = item && this.rewardManager ? this.rewardManager.rarityManager.getTier(item.rarity) : null;
      const isSelected = this.selected?.source === 'equipped' && this.selected.slotId === slotId;

      const card = document.createElement('div');
      card.className = `dd-equip-slot ${item ? 'dd-equip-slot--filled' : ''} ${tier ? tier.cssClass : ''} ${isSelected ? 'dd-equip-slot--selected' : ''}`;

      const head = document.createElement('div');
      head.className = 'dd-equip-slot__head';
      head.innerHTML = `<span class="text-muted">${slotDef?.label || slotId}</span>${tier ? `<span class="pixel-badge ${tier.cssClass}">${tier.label}</span>` : '<span class="pixel-badge">EMPTY</span>'}`;

      const nameEl = document.createElement('strong');
      nameEl.className = item ? 'text-gold' : 'text-muted';
      if (tier) nameEl.style.color = tier.color;
      nameEl.textContent = item ? item.name : '— Empty —';

      card.append(head, nameEl);

      if (item) {
        card.addEventListener('click', () => {
          this.selected = { source: 'equipped', itemId: item.id, slotId };
          this.render();
        });
      }

      grid.appendChild(card);
    }
  }

  _renderItemGrid() {
    const grid = document.getElementById('dd-inv-items-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const items = this.inventoryManager.query({
      category: this.activeCategory,
      search: this.searchTerm,
      sortBy: this.sortBy,
    });

    if (items.length === 0) {
      grid.innerHTML = `<div class="dd-empty-state">No items found in this category. Defeat dungeon enemies or explore special chambers to collect Weapons, Armour, Accessories, and Consumables.</div>`;
      return;
    }

    for (const item of items) {
      const tier = this.rewardManager
        ? this.rewardManager.rarityManager.getTier(item.rarity)
        : { label: item.rarity, color: '#c8a45d', cssClass: 'dd-rarity--common' };
      const isSelected = this.selected?.source === 'inventory' && this.selected.itemId === item.id;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `dd-inv-card ${tier.cssClass} ${isSelected ? 'dd-inv-card--selected' : ''}`;
      card.innerHTML = `
        <div class="dd-inv-card__top">
          <span class="dd-reward-icon">${item.icon || 'ITEM'}</span>
          <span class="pixel-badge ${tier.cssClass}">×${item.quantity}</span>
        </div>
        <strong class="dd-inv-card__name" style="color:${tier.color};">${item.name}</strong>
        <span class="dd-inv-card__meta">${tier.label} · ${String(item.inventoryCategory || item.category).toUpperCase()}</span>
      `;
      card.addEventListener('click', () => {
        this.selected = { source: 'inventory', itemId: item.id, slotId: null };
        this.render();
      });
      grid.appendChild(card);
    }
  }

  _renderInspector() {
    const panel = document.getElementById('dd-inv-inspector');
    if (!panel) return;
    panel.innerHTML = '';

    let item = null;
    let quantity = 1;
    let equippedSlotId = null;

    if (this.selected?.source === 'equipped') {
      item = this.equipmentManager.getEquippedInSlot(this.selected.slotId);
      equippedSlotId = this.selected.slotId;
    } else if (this.selected?.source === 'inventory') {
      item = this.inventoryManager.getItem(this.selected.itemId);
      quantity = item?.quantity || 0;
    }

    if (!item) {
      this.selected = null;
      panel.innerHTML = `<div class="dd-empty-state">Select any item from your Inventory or an Equipped Slot to inspect details, compare stats, equip, or use consumables.</div>`;
      return;
    }

    const info = buildItemInspection(item, {
      quantity,
      equippedSlotId,
      equipmentManager: this.equipmentManager,
      rarityManager: this.rewardManager?.rarityManager,
      slotsConfig: this.inventoryManager.slotsConfig,
    });

    const head = document.createElement('div');
    head.className = 'dd-section-header';
    head.innerHTML = `
      <h3 class="dd-section-title" style="color:${info.rarityColor};">${info.name}</h3>
      <span class="pixel-badge ${info.rarityClass}">${info.rarityLabel}</span>
    `;

    const meta = document.createElement('p');
    meta.className = 'font-mono text-muted';
    meta.style.fontSize = 'var(--dd-text-xs)';
    meta.textContent = `Category: ${String(info.category).toUpperCase()} · Qty: ${info.quantity} / ${info.stackLimit}${info.slot ? ` · Slot: ${info.slot.toUpperCase()}` : ''}${info.equippedSlotId ? ` · EQUIPPED (${info.equippedSlotId.toUpperCase()})` : ''}`;

    const desc = document.createElement('p');
    desc.className = 'text-secondary';
    desc.style.fontSize = 'var(--dd-text-sm)';
    desc.textContent = info.description;

    panel.append(head, meta, desc);

    if (info.statLines.length > 0) {
      const statsEl = document.createElement('div');
      statsEl.className = 'dd-terminal-bar';
      statsEl.textContent = `Stats: ${info.statLines.join(' · ')}`;
      panel.appendChild(statsEl);
    }

    if (info.specialEffectLabel) {
      const fxEl = document.createElement('p');
      fxEl.className = 'font-mono text-purple';
      fxEl.style.fontSize = 'var(--dd-text-xs)';
      fxEl.textContent = `Special Effect: ${info.specialEffectLabel}`;
      panel.appendChild(fxEl);
    }

    // Equipment Comparison Diffs
    if (info.comparisons.length > 0) {
      for (const cmp of info.comparisons) {
        const cmpBox = document.createElement('div');
        cmpBox.className = 'dd-compare-box';
        const cmpHead = document.createElement('div');
        cmpHead.className = 'font-mono text-gold';
        cmpHead.style.fontSize = 'var(--dd-text-xs)';
        cmpHead.textContent = `Compare vs ${cmp.slotLabel}: ${cmp.equipped ? cmp.equipped.name : 'Empty Slot'}`;
        cmpBox.appendChild(cmpHead);

        for (const d of cmp.diffs) {
          const row = document.createElement('div');
          row.className = 'dd-compare-row';
          const deltaClass =
            d.direction === 'up' ? 'text-emerald' : d.direction === 'down' ? 'text-crimson' : 'text-muted';
          row.innerHTML = `<span>${d.label}</span><span>${d.currentFormatted} → ${d.candidateFormatted} <strong class="${deltaClass}">(${d.deltaFormatted})</strong></span>`;
          cmpBox.appendChild(row);
        }
        panel.appendChild(cmpBox);
      }
    }

    // Action Buttons (Equip / Equip Slot 1 / 2 / Unequip / Use)
    const actions = document.createElement('div');
    actions.className = 'dd-scale-controls';
    actions.style.marginTop = 'var(--dd-space-2)';

    if (info.actions.canEquip) {
      if (info.compatibleSlots.length === 1) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pixel-btn pixel-btn--gold';
        btn.textContent = 'Equip';
        btn.addEventListener('click', () => {
          const res = this.equipmentManager.equip(info.id, info.compatibleSlots[0]);
          showToast(res.success ? `Equipped ${info.name}.` : res.reason);
          if (res.success) this.selected = { source: 'equipped', itemId: info.id, slotId: res.slotId };
        });
        actions.appendChild(btn);
      } else {
        for (const slotId of info.compatibleSlots) {
          const slotDef = getSlotDefinition(slotId, this.inventoryManager.slotsConfig);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pixel-btn pixel-btn--gold';
          btn.textContent = `Equip (${slotDef?.label || slotId})`;
          btn.addEventListener('click', () => {
            const res = this.equipmentManager.equip(info.id, slotId);
            showToast(res.success ? `Equipped ${info.name} in ${slotDef?.label || slotId}.` : res.reason);
            if (res.success) this.selected = { source: 'equipped', itemId: info.id, slotId: res.slotId };
          });
          actions.appendChild(btn);
        }
      }
    }

    if (info.actions.canUnequip) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pixel-btn pixel-btn--danger';
      btn.textContent = 'Unequip';
      btn.addEventListener('click', () => {
        const res = this.equipmentManager.unequip(info.equippedSlotId);
        showToast(res.success ? `Unequipped ${info.name}.` : res.reason);
        if (res.success) this.selected = { source: 'inventory', itemId: info.id, slotId: null };
      });
      actions.appendChild(btn);
    }

    if (info.actions.canUse) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pixel-btn pixel-btn--purple';
      btn.textContent = 'Use Consumable';
      btn.addEventListener('click', () => {
        this.useConsumableItem(info.id, { fromCombat: false });
      });
      actions.appendChild(btn);
    }

    panel.appendChild(actions);
  }

  renderCombatConsumablesBar() {
    const bar = document.getElementById('dd-combat-consumables-bar');
    if (!bar) return;
    bar.innerHTML = '';

    const consumables = this.inventoryManager.query({ category: 'consumables', sortBy: 'rarity-desc' });
    if (consumables.length === 0) {
      bar.innerHTML = '<span class="font-mono text-muted" style="font-size: var(--dd-text-xs);">No consumables in bag.</span>';
      return;
    }

    for (const item of consumables) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pixel-btn pixel-btn--purple';
      btn.style.fontSize = 'var(--dd-text-xs)';
      btn.textContent = `${item.name} ×${item.quantity}`;
      btn.addEventListener('click', () => {
        this.useConsumableItem(item.id, { fromCombat: true });
      });
      bar.appendChild(btn);
    }
  }
}
