import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { EventBus } from '../js/core/eventBus.js';
import {
  GAME_SCREENS,
  RUN_STATUS,
  GameStateStore,
} from '../js/core/gameState.js';
import {
  SettingsManager,
  SETTINGS_STORAGE_KEY,
} from '../js/core/settingsManager.js';
import {
  PlayerProfileStore,
  PROFILE_STORAGE_KEY,
  PORTRAIT_IDS,
} from '../js/progression/playerProfile.js';
import { getTranslation, applyTranslations } from '../js/core/i18n.js';
import { renderPortrait } from '../js/core/pixelPortraits.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function createMockLocalStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

test('index.html defines all 12 Phase 03 game screens and Main Menu elements', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  assert.equal(GAME_SCREENS.length, 12);
  for (const screenId of GAME_SCREENS) {
    assert.equal(
      html.includes(`id="screen-${screenId}"`),
      true,
      `Missing screen section in index.html: screen-${screenId}`
    );
  }

  for (const label of [
    'DEBUG DUNGEON',
    'ENDLESS CODING ROGUELIKE RPG',
    'STARLESS STUDIO',
    'Start Run',
    'Statistics',
    'Codex',
    'Settings',
    'Credits',
    'APPRENTICE MODE',
    'VETERAN MODE',
  ]) {
    assert.equal(html.includes(label), true, `Missing required Main Menu / Mode label: ${label}`);
  }

  // Enforce strict architectural separation: internal Sprite Forge must NOT be exposed in player-facing index.html
  assert.equal(
    /sprite-forge|sprite forge/i.test(html),
    false,
    'Internal STARLESS SPRITE FORGE must not be exposed in player-facing index.html'
  );
});

test('GameStateStore implements full state schema, screen transitions, mode selection, and run preparation', () => {
  const bus = new EventBus();
  const store = new GameStateStore({ eventBus: bus });
  const initial = store.getState();

  // Verify all 13 required GameState properties exist
  for (const key of [
    'currentScreen',
    'selectedCodingMode',
    'player',
    'currentRun',
    'currentFloor',
    'playerHp',
    'playerStats',
    'inventory',
    'equipment',
    'skills',
    'currentMonster',
    'currentChallenge',
    'runStatus',
  ]) {
    assert.ok(key in initial, `Missing GameState property: ${key}`);
  }

  assert.equal(initial.currentScreen, 'main-menu');
  assert.equal(initial.runStatus, RUN_STATUS.IDLE);

  store.setScreen('mode-selection');
  assert.equal(store.getState().currentScreen, 'mode-selection');
  assert.throws(() => store.setScreen('unknown-screen'), RangeError);

  store.selectCodingMode('veteran');
  assert.equal(store.getState().selectedCodingMode, 'veteran');
  assert.equal(store.getState().player.preferredCodingMode, 'veteran');
  assert.throws(() => store.selectCodingMode('invalid-mode'), RangeError);

  const prepared = store.prepareRun('veteran');
  assert.equal(prepared.runStatus, RUN_STATUS.PREPARING);
  assert.equal(prepared.currentFloor, 1);
  assert.equal(prepared.currentRun.codingMode, 'veteran');
  assert.equal(prepared.playerHp.current, 100);
  assert.equal(prepared.equipment.weapon, 'Basic Weapon');
  assert.deepEqual(prepared.skills, ['Basic Attack']);

  const cleared = store.clearRun();
  assert.equal(cleared.runStatus, RUN_STATUS.IDLE);
  assert.equal(cleared.currentRun, null);
  assert.equal(cleared.currentFloor, 0);
});

test('PlayerProfileStore persists updates across refresh and recovers from corrupted storage', () => {
  const storage = createMockLocalStorage();
  const profileStore = new PlayerProfileStore({ storage });

  profileStore.update({
    name: 'ContzHero',
    portraitId: 'shadow-coder',
    preferredCodingMode: 'veteran',
  });

  // Simulate browser refresh by creating new store on same LocalStorage
  const reloaded = new PlayerProfileStore({ storage });
  const prof = reloaded.getProfile();
  assert.equal(prof.name, 'ContzHero');
  assert.equal(prof.portraitId, 'shadow-coder');
  assert.equal(prof.preferredCodingMode, 'veteran');
  assert.equal(prof.level, 1);

  // Corrupted storage recovery
  storage.setItem(PROFILE_STORAGE_KEY, '{corrupt json');
  const recovered = new PlayerProfileStore({ storage });
  assert.equal(recovered.getProfile().name, 'Adventurer');
});

test('SettingsManager persists all 4 categories, applies live DOM effects, and recovers safely', () => {
  const storage = createMockLocalStorage();
  const bus = new EventBus();
  const manager = new SettingsManager({ storage, eventBus: bus });

  manager.update({
    masterVolume: 55,
    musicVolume: 40,
    sfxVolume: 90,
    animationsEnabled: false,
    screenShakeEnabled: false,
    textSize: 'large',
    language: 'ms',
  });

  // Simulate refresh
  const reloaded = new SettingsManager({ storage });
  const loaded = reloaded.getSettings();
  assert.equal(loaded.masterVolume, 55);
  assert.equal(loaded.musicVolume, 40);
  assert.equal(loaded.sfxVolume, 90);
  assert.equal(loaded.animationsEnabled, false);
  assert.equal(loaded.screenShakeEnabled, false);
  assert.equal(loaded.textSize, 'large');
  assert.equal(loaded.language, 'ms');

  // Verify live DOM attributes applied
  const mockDoc = { documentElement: { dataset: {}, lang: '' } };
  reloaded.applyToDocument(mockDoc);
  assert.equal(mockDoc.documentElement.dataset.textSize, 'large');
  assert.equal(mockDoc.documentElement.dataset.animations, 'off');
  assert.equal(mockDoc.documentElement.dataset.screenShake, 'off');
  assert.equal(mockDoc.documentElement.lang, 'ms');

  // Reset & corruption recovery
  reloaded.reset();
  assert.equal(reloaded.getSettings().textSize, 'medium');
  storage.setItem(SETTINGS_STORAGE_KEY, 'not-json');
  const recovered = new SettingsManager({ storage });
  assert.equal(recovered.getSettings().masterVolume, 80);
});

test('Localization (EN/BM) and pixel portraits render cleanly', () => {
  assert.equal(getTranslation('en', 'menuStartRun'), 'Start Run');
  assert.equal(getTranslation('ms', 'menuStartRun'), 'Mula Larian');

  const node = { dataset: { i18n: 'menuSettings' }, textContent: '' };
  applyTranslations('ms', { querySelectorAll: () => [node] });
  assert.equal(node.textContent, 'Tetapan');

  for (const id of PORTRAIT_IDS) {
    const fakeCtx = { imageSmoothingEnabled: true, fillStyle: '', clearRect() {}, fillRect() {} };
    const fakeCanvas = { width: 0, height: 0, getContext: () => fakeCtx };
    const dims = renderPortrait(fakeCanvas, id, 4);
    assert.equal(dims.width, 64);
    assert.equal(dims.height, 64);
    assert.equal(fakeCtx.imageSmoothingEnabled, false);
  }
});

test('Phase 03 modules contain zero eval() or new Function() calls', () => {
  const files = [
    'js/main.js',
    'js/core/gameState.js',
    'js/core/settingsManager.js',
    'js/core/i18n.js',
    'js/core/pixelPortraits.js',
    'js/progression/playerProfile.js',
    'js/ui/gameController.js',
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/\beval\s*\(|new\s+Function\s*\(/.test(src), false, `Forbidden eval in ${rel}`);
  }
});
