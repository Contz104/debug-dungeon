/**
 * DEBUG DUNGEON — Main Game Entry Point (Phase 03 Foundation)
 * Bootstraps EventBus, SettingsManager, PlayerProfileStore, GameStateStore,
 * 12-Screen ScreenManager, Pixel Crest Renderer, and GameController.
 * Developer: CONTZ104 | Studio: Starless Studio
 */

import { APP_META } from './core/config.js';
import { EventBus } from './core/eventBus.js';
import { GameStateStore } from './core/gameState.js';
import { SettingsManager } from './core/settingsManager.js';
import {
  renderPixelMatrix,
  DEBUG_DUNGEON_CREST_16X16,
  EMBLEM_PALETTE,
} from './core/pixelRenderer.js';
import { PlayerProfileStore } from './progression/playerProfile.js';
import { ScreenManager } from './ui/screenManager.js';
import { GameController } from './ui/gameController.js';
import { CombatController } from './combat/combat-controller.js';

const eventBus = new EventBus(50);
const settingsManager = new SettingsManager({ eventBus });
const profileStore = new PlayerProfileStore({ eventBus });
const gameState = new GameStateStore({
  eventBus,
  initialProfile: profileStore.getProfile(),
});
const screenManager = new ScreenManager({
  eventBus,
  defaultScreen: 'main-menu',
});

const controller = new GameController({
  eventBus,
  gameState,
  settingsManager,
  profileStore,
  screenManager,
});

const combatController = new CombatController({
  eventBus,
  gameState,
  screenManager,
});

function bootstrap() {
  const headerCanvas = document.getElementById('dd-header-emblem');
  if (headerCanvas) {
    renderPixelMatrix(headerCanvas, DEBUG_DUNGEON_CREST_16X16, EMBLEM_PALETTE, 2);
  }

  const menuCrest = document.getElementById('dd-menu-crest-canvas');
  if (menuCrest) {
    renderPixelMatrix(menuCrest, DEBUG_DUNGEON_CREST_16X16, EMBLEM_PALETTE, 5);
  }

  combatController.init();
  controller.init();
  eventBus.emit('app:bootstrapped', { version: APP_META.version, phase: APP_META.phase });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
}

export {
  eventBus,
  settingsManager,
  profileStore,
  gameState,
  screenManager,
  controller,
  combatController,
  bootstrap,
};
