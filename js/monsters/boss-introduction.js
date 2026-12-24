/**
 * DEBUG DUNGEON — Boss Introduction Presentation Controller (Phase 07)
 * Renders Boss Name, Title, Lore, Pixel Artwork, Threat Indicator, and Start Battle button.
 */

import { renderAdvancedEnemySprite } from './enemy-sprites.js';

export class BossIntroductionController {
  constructor({ onStartBossBattle, onCancel } = {}) {
    this.onStartBossBattle = onStartBossBattle;
    this.onCancel = onCancel;
    this.pendingBoss = null;
  }

  bindEvents() {
    document.getElementById('dd-btn-boss-intro-start')?.addEventListener('click', () => {
      const boss = this.pendingBoss;
      this.hide();
      if (boss && this.onStartBossBattle) {
        this.onStartBossBattle(boss);
      }
    });

    document.getElementById('dd-btn-boss-intro-cancel')?.addEventListener('click', () => {
      this.hide();
      if (this.onCancel) this.onCancel();
    });
  }

  show(bossDef) {
    if (!bossDef) return;
    this.pendingBoss = bossDef;

    const panel = document.getElementById('dd-boss-intro-panel');
    if (!panel) {
      if (this.onStartBossBattle) this.onStartBossBattle(bossDef);
      return;
    }

    const setText = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setText('dd-boss-intro-name', bossDef.name);
    setText('dd-boss-intro-title', bossDef.title || 'Dungeon Boss');
    setText('dd-boss-intro-lore', bossDef.lore || '');
    setText('dd-boss-intro-threat', `THREAT: ${bossDef.threatLevel || 'EXTREME'}`);
    setText(
      'dd-boss-intro-stats',
      `HP ${bossDef.maxHp} · ATK ${bossDef.attack} · DEF ${bossDef.defense} · ${bossDef.phases?.length || 1} PHASES`
    );

    const canvas = document.getElementById('dd-boss-intro-canvas');
    if (canvas) {
      renderAdvancedEnemySprite(canvas, bossDef.id, 'boss', 6);
    }

    panel.classList.remove('hidden');
  }

  hide() {
    this.pendingBoss = null;
    document.getElementById('dd-boss-intro-panel')?.classList.add('hidden');
  }
}
