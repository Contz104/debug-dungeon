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
import {
  PlayerProfileStore,
  ProgressionManager,
  PostRunProfileController,
} from './progression/index.js';
import { ScreenManager } from './ui/screenManager.js';
import { GameController } from './ui/gameController.js';
import { CombatController } from './combat/combat-controller.js?v=12.2';
import { RewardManager, RewardSelectionController } from './rewards/index.js';
import { RunManager, DungeonManagerController } from './dungeon/index.js';
import {
  InventoryManager,
  EquipmentManager,
  ConsumableManager,
  InventoryController,
} from './inventory/index.js';
import { SkillManager, SkillsController } from './skills/index.js';
import {
  StatisticsManager,
  RunHistoryManager,
  CodexManager,
  SaveManager,
  SaveCodexController,
} from './save-system/index.js';
import { AudioManager, AudioController } from './audio/index.js';
import { VfxManager } from './ui/vfx-manager.js';
import { TutorialManager, TutorialController } from './onboarding/index.js?v=15.1';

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

const rewardManager = new RewardManager({ eventBus });

const inventoryManager = new InventoryManager({
  eventBus,
  rarityManager: rewardManager.rarityManager,
});

const equipmentManager = new EquipmentManager({
  inventoryManager,
  eventBus,
});

const consumableManager = new ConsumableManager({
  inventoryManager,
  eventBus,
});

const skillManager = new SkillManager({
  eventBus,
  profileStore,
});

const combatController = new CombatController({
  eventBus,
  gameState,
  screenManager,
  rewardManager,
  settingsManager,
  equipmentManager,
  consumableManager,
  skillManager,
});

const progressionManager = new ProgressionManager({
  profileStore,
  eventBus,
});

const runManager = new RunManager({
  eventBus,
  encounterCatalog: combatController.encounterCatalog,
  rewardManager,
  profileStore,
  progressionManager,
  inventoryManager,
  equipmentManager,
  consumableManager,
  skillManager,
});
combatController.runManager = runManager;

const inventoryController = new InventoryController({
  eventBus,
  inventoryManager,
  equipmentManager,
  consumableManager,
  rewardManager,
  runManager,
  combatController,
  gameState,
  skillManager,
});

const skillsController = new SkillsController({
  eventBus,
  skillManager,
  profileStore,
  combatController,
  gameState,
});

const postRunController = new PostRunProfileController({
  eventBus,
  progressionManager,
  profileStore,
  gameState,
});

const rewardController = new RewardSelectionController({
  eventBus,
  rewardManager,
  gameState,
  screenManager,
});

const dungeonController = new DungeonManagerController({
  eventBus,
  runManager,
  combatController,
  gameState,
  profileStore,
  screenManager,
});

const statisticsManager = new StatisticsManager({ eventBus });
const runHistoryManager = new RunHistoryManager({ eventBus });
const codexManager = new CodexManager({ eventBus });
const tutorialManager = new TutorialManager({ eventBus, settingsManager });
const audioManager = new AudioManager({ settingsManager, eventBus });
const audioController = new AudioController({
  audioManager,
  eventBus,
  settingsManager,
  combatController,
});
const vfxManager = new VfxManager({ eventBus, settingsManager });

const saveManager = new SaveManager({
  eventBus,
  profileStore,
  settingsManager,
  skillManager,
  statisticsManager,
  runHistoryManager,
  codexManager,
  tutorialManager,
  runManager,
  rewardManager,
  inventoryManager,
  equipmentManager,
  consumableManager,
});

const saveCodexController = new SaveCodexController({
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
});

const tutorialController = new TutorialController({
  tutorialManager,
  screenManager,
  profileStore,
  saveManager,
  settingsManager,
  gameState,
  eventBus,
});

eventBus.on('dungeon:request-new-run', () => {
  dungeonController.startNewEndlessRun();
});

async function bootstrap() {
  const headerCanvas = document.getElementById('dd-header-emblem');
  if (headerCanvas) {
    renderPixelMatrix(headerCanvas, DEBUG_DUNGEON_CREST_16X16, EMBLEM_PALETTE, 2);
  }

  const menuCrest = document.getElementById('dd-menu-crest-canvas');
  if (menuCrest) {
    renderPixelMatrix(menuCrest, DEBUG_DUNGEON_CREST_16X16, EMBLEM_PALETTE, 5);
  }

  rewardController.init();
  inventoryController.init();
  skillsController.init();
  combatController.init();
  dungeonController.init();
  postRunController.init();
  controller.init();
  audioController.init();
  vfxManager.init();
  await saveCodexController.init();
  tutorialController.init();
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
  rewardManager,
  rewardController,
  runManager,
  dungeonController,
  progressionManager,
  postRunController,
  inventoryManager,
  equipmentManager,
  consumableManager,
  inventoryController,
  skillManager,
  skillsController,
  statisticsManager,
  runHistoryManager,
  codexManager,
  saveManager,
  saveCodexController,
  audioManager,
  audioController,
  vfxManager,
  tutorialManager,
  tutorialController,
  bootstrap,
};
