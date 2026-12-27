/**
 * DEBUG DUNGEON — Visual Effects (VFX) & Gameplay Feedback Manager (Phase 15)
 * Delivers Dark Fantasy Pixel Art visual effects (slashes, floating numbers, heal particles,
 * skill rune bursts, coding success/failure flashes, enemy defeat dissolve, treasure/rare reveals,
 * relic triggers, level-up bursts, boss shockwaves) while respecting Reduced Motion & capping DOM nodes.
 */

export const MAX_ACTIVE_VFX_NODES = 12;

export class VfxManager {
  constructor({ eventBus, settingsManager = null } = {}) {
    this.eventBus = eventBus;
    this.settingsManager = settingsManager;
    this._activeNodes = new Set();
    this._initialized = false;
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;
    this._bindEventBus();
  }

  isMotionAllowed() {
    const s = this.settingsManager?.getSettings?.() || {};
    if (s.reducedMotion || s.animationsEnabled === false) return false;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return false;
    }
    return true;
  }

  isShakeAllowed() {
    const s = this.settingsManager?.getSettings?.() || {};
    return this.isMotionAllowed() && s.screenShakeEnabled !== false;
  }

  getActiveNodeCount() {
    return this._activeNodes.size;
  }

  _bindEventBus() {
    if (!this.eventBus) return;

    this.eventBus.on('combat:started', (snap) => {
      const monsterCard = document.querySelector('.dd-combatant--monster');
      monsterCard?.classList.remove('dd-vfx-defeated');
      if (snap?.monster?.tier === 'boss' || snap?.monster?.tier === 'miniboss') {
        this.triggerBossEntrance();
      } else if (snap?.monster?.tier === 'elite') {
        this.triggerEliteEntrance();
      }
    });

    this.eventBus.on('combat:updated', (snap) => {
      const pAct = snap?.lastPlayerAction;
      const mAct = snap?.lastMonsterAction;
      const monsterBox = document.querySelector('.dd-combatant--monster .dd-combatant__sprite');
      const playerBox = document.querySelector('.dd-combatant--player .dd-combatant__sprite');
      const editorBox = document.querySelector('#screen-combat .dd-combat-stage > article');

      if (pAct) {
        if (pAct.type === 'code-failed') {
          this.triggerCodeFeedback(editorBox, false);
        } else {
          this.triggerCodeFeedback(editorBox, true);
          if (pAct.damage > 0) {
            this.triggerSlashEffect(monsterBox, Boolean(pAct.isCrit));
            this.spawnFloatingText(
              monsterBox,
              pAct.isCrit ? `CRIT -${pAct.damage}!` : `-${pAct.damage}`,
              pAct.isCrit ? 'crit' : 'dmg'
            );
            this.triggerHitImpact(document.querySelector('.dd-combatant--monster'), Boolean(pAct.isCrit));
            if (pAct.skillName) {
              this.triggerSkillBurst(playerBox, pAct.skillName);
            }
          } else if (pAct.type === 'heal' && pAct.healed > 0) {
            this.triggerHealParticles(playerBox);
            this.spawnFloatingText(playerBox, `+${pAct.healed} HP`, 'heal');
          } else if (pAct.type === 'defend') {
            this.triggerShieldPulse(playerBox);
            this.spawnFloatingText(playerBox, 'SHIELD UP', 'def');
          }
        }
      }

      if (mAct && mAct.damage > 0) {
        setTimeout(() => {
          this.triggerSlashEffect(playerBox, false);
          this.spawnFloatingText(playerBox, `-${mAct.damage}`, 'dmg');
          this.triggerHitImpact(document.querySelector('.dd-combatant--player'), mAct.damage >= 18);
        }, 150);
      }
    });

    this.eventBus.on('combat:phase-changed', () => {
      this.triggerBossEntrance();
    });

    this.eventBus.on('combat:ended', (snap) => {
      if (snap?.result?.outcome === 'victory') {
        const monsterCard = document.querySelector('.dd-combatant--monster');
        monsterCard?.classList.add('dd-vfx-defeated');
        this.triggerBannerFlash('#screen-combat', 'victory');
      } else {
        this.triggerBannerFlash('#screen-combat', 'defeat');
      }
    });

    this.eventBus.on('rewards:generated', (offer) => {
      const hasHighRarity = (offer?.options || []).some((opt) =>
        ['rare', 'epic', 'legendary', 'mythic'].includes(String(opt.rarity || '').toLowerCase())
      );
      this.triggerTreasureReveal(hasHighRarity);
    });

    this.eventBus.on('rewards:claimed', (payload) => {
      const opt = payload?.option;
      if (opt?.kind === 'relic') {
        this.triggerRelicActivation(opt.name || 'Relic');
      } else if (['rare', 'epic', 'legendary', 'mythic'].includes(String(opt?.rarity || '').toLowerCase())) {
        this.triggerTreasureReveal(true);
      }
    });

    this.eventBus.on('progression:level-up', (lvlRes) => {
      this.triggerLevelUpBurst(lvlRes?.newLevel || '');
    });

    this.eventBus.on('progression:run-processed', (summary) => {
      if (Array.isArray(summary?.newlyCompletedMilestones) && summary.newlyCompletedMilestones.length > 0) {
        this.triggerAchievementUnlock(summary.newlyCompletedMilestones[0].name || 'Milestone Unlocked');
      }
    });

    this.eventBus.on('dungeon:special-resolved', () => {
      this.triggerTreasureReveal(false);
    });
  }

  _registerTransientNode(el, durationMs) {
    if (!el) return;
    // Evict oldest node if active pool exceeds cap to guarantee zero DOM leaks
    if (this._activeNodes.size >= MAX_ACTIVE_VFX_NODES) {
      const oldest = this._activeNodes.values().next().value;
      if (oldest) {
        oldest.remove();
        this._activeNodes.delete(oldest);
      }
    }
    this._activeNodes.add(el);
    setTimeout(() => {
      el.remove();
      this._activeNodes.delete(el);
    }, durationMs);
  }

  _pulseClass(el, className, durationMs = 450) {
    if (!el || !this.isMotionAllowed()) return;
    el.classList.remove(className);
    // Force single frame reset only when element is connected
    if (el.isConnected) {
      void el.offsetWidth;
    }
    el.classList.add(className);
    setTimeout(() => el.classList.remove(className), durationMs);
  }

  spawnFloatingText(anchorEl, text, variant = 'dmg') {
    if (typeof document === 'undefined' || !anchorEl) return null;
    anchorEl.style.position = anchorEl.style.position || 'relative';
    const node = document.createElement('span');
    node.className = `dd-vfx-float dd-vfx-float--${variant}`;
    node.textContent = text;
    node.setAttribute('aria-hidden', 'true');
    anchorEl.appendChild(node);
    this._registerTransientNode(node, this.isMotionAllowed() ? 880 : 400);
    return node;
  }

  triggerSlashEffect(anchorEl, isCrit = false) {
    if (typeof document === 'undefined' || !anchorEl || !this.isMotionAllowed()) return null;
    anchorEl.style.position = anchorEl.style.position || 'relative';
    const slash = document.createElement('span');
    slash.className = isCrit ? 'dd-vfx-slash dd-vfx-slash--crit' : 'dd-vfx-slash';
    slash.setAttribute('aria-hidden', 'true');
    anchorEl.appendChild(slash);
    this._registerTransientNode(slash, 420);
    return slash;
  }

  triggerHitImpact(cardEl, heavy = false) {
    if (!cardEl) return;
    this._pulseClass(cardEl, 'dd-vfx-hit-flash', 340);
    if (heavy && this.isShakeAllowed()) {
      const arena = document.querySelector('.dd-combat-arena');
      this._pulseClass(arena, 'dd-vfx-arena-shake', 360);
    }
  }

  triggerHealParticles(anchorEl) {
    if (typeof document === 'undefined' || !anchorEl || !this.isMotionAllowed()) return;
    anchorEl.style.position = anchorEl.style.position || 'relative';
    for (let i = 0; i < 4; i += 1) {
      const p = document.createElement('span');
      p.className = 'dd-vfx-particle dd-vfx-particle--heal';
      p.style.left = `${18 + i * 18}%`;
      p.style.animationDelay = `${i * 65}ms`;
      p.setAttribute('aria-hidden', 'true');
      anchorEl.appendChild(p);
      this._registerTransientNode(p, 760);
    }
  }

  triggerShieldPulse(anchorEl) {
    this._pulseClass(anchorEl, 'dd-vfx-shield-pulse', 520);
  }

  triggerSkillBurst(anchorEl, skillName = '') {
    if (typeof document === 'undefined' || !anchorEl || !this.isMotionAllowed()) return;
    anchorEl.style.position = anchorEl.style.position || 'relative';
    const ring = document.createElement('span');
    ring.className = 'dd-vfx-skill-ring';
    ring.setAttribute('aria-hidden', 'true');
    anchorEl.appendChild(ring);
    this._registerTransientNode(ring, 560);
    if (skillName) {
      this.spawnFloatingText(anchorEl, skillName.toUpperCase(), 'skill');
    }
  }

  triggerCodeFeedback(editorEl, success) {
    if (!editorEl) return;
    this._pulseClass(editorEl, success ? 'dd-vfx-code-ok' : 'dd-vfx-code-err', 480);
  }

  triggerTreasureReveal(isHighRarity = false) {
    if (typeof document === 'undefined') return;
    const rewardScreen = document.getElementById('screen-reward') || document.getElementById('screen-dungeon');
    this._pulseClass(
      rewardScreen,
      isHighRarity ? 'dd-vfx-rare-reveal' : 'dd-vfx-treasure-open',
      650
    );
  }

  triggerRelicActivation(relicName = 'Relic') {
    if (typeof document === 'undefined') return;
    const host = document.getElementById('screen-reward') || document.getElementById('screen-combat');
    if (host) {
      this._pulseClass(host, 'dd-vfx-relic-pulse', 550);
    }
  }

  triggerLevelUpBurst(newLevel = '') {
    if (typeof document === 'undefined') return;
    const target = document.getElementById('screen-run-summary') || document.getElementById('dd-stage');
    this._pulseClass(target, 'dd-vfx-levelup-aura', 900);
    if (target && newLevel) {
      this.spawnFloatingText(target, `LEVEL UP! LV. ${newLevel}`, 'crit');
    }
  }

  triggerBossEntrance() {
    if (typeof document === 'undefined') return;
    const stage = document.getElementById('screen-combat');
    this._pulseClass(stage, 'dd-vfx-boss-shockwave', 700);
    if (this.isShakeAllowed()) {
      this._pulseClass(document.querySelector('.dd-combat-arena'), 'dd-vfx-arena-shake', 420);
    }
  }

  triggerEliteEntrance() {
    if (typeof document === 'undefined') return;
    const arena = document.querySelector('.dd-combat-arena');
    this._pulseClass(arena, 'dd-vfx-rare-reveal', 620);
    if (arena) {
      this.spawnFloatingText(arena, 'ELITE ENCOUNTER', 'skill');
    }
  }

  triggerAchievementUnlock(label = 'Milestone Unlocked') {
    if (typeof document === 'undefined') return;
    const stage = document.getElementById('screen-run-summary') || document.getElementById('dd-stage');
    this._pulseClass(stage, 'dd-vfx-levelup-aura', 820);
    if (stage) {
      this.spawnFloatingText(stage, `ACHIEVEMENT: ${label}`, 'crit');
    }
  }

  triggerBannerFlash(selector, mode) {
    if (typeof document === 'undefined') return;
    const el = document.querySelector(selector);
    this._pulseClass(el, mode === 'victory' ? 'dd-vfx-victory-glow' : 'dd-vfx-defeat-fade', 720);
  }
}
