import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  APP_META,
  BASE_CHARACTER_STATS,
  CODING_MODES,
  EXECUTION_LIMITS,
  ROADMAP_PHASES,
  resolveViewportCategory,
} from '../js/core/config.js';
import { EventBus } from '../js/core/eventBus.js';
import { StateManager } from '../js/core/stateManager.js';
import {
  renderPixelMatrix,
  DEBUG_DUNGEON_CREST_16X16,
  EMBLEM_PALETTE,
} from '../js/core/pixelRenderer.js';
import { ScreenManager } from '../js/ui/screenManager.js';
import {
  SPRITE_SCHEMA_VERSION,
  SUPPORTED_ASSET_FORMATS,
  ASSET_CATEGORIES,
  SPRITE_DIRECTIONS,
  ANIMATION_TYPES,
  resolveAssetDirectory,
  createSpriteAssetMetadata,
  validateSpriteAssetMetadata,
} from '../js/sprite-forge/index.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('Project directory structure matches Master GDD architecture', () => {
  const requiredPaths = [
    'index.html',
    'manifest.webmanifest',
    'README.md',
    'THIRD_PARTY_NOTICES.md',
    'docs/ARCHITECTURE.md',
    'docs/SPRITE_FORGE_ARCHITECTURE.md',
    'css/main.css',
    'css/menu.css',
    'css/combat.css',
    'css/editor.css',
    'css/sprite-forge.css',
    'css/responsive.css',
    'js/main.js',
    'js/core/config.js',
    'js/core/eventBus.js',
    'js/core/stateManager.js',
    'js/core/pixelRenderer.js',
    'js/ui/screenManager.js',
    'js/ui/toast.js',
    'js/sprite-forge/index.js',
    'js/sprite-forge/metadataSchema.js',
    'data/animations/sprite-metadata.schema.json',
    'tools/sprite-forge/README.md',
    'assets/characters/player',
    'assets/monsters/normal',
    'assets/bosses',
    'assets/spritesheets',
    'assets/palettes',
    'data/challenges',
    'data/monsters',
    'data/items',
    'data/skills',
    'data/bosses',
    'data/animations',
    'tools/sprite-forge',
  ];

  for (const rel of requiredPaths) {
    assert.equal(
      fs.existsSync(path.join(ROOT, rel)),
      true,
      `Expected path to exist: ${rel}`
    );
  }
});

test('Core config exposes canonical GDD metadata, stats, and security limits', () => {
  assert.equal(APP_META.title, 'DEBUG DUNGEON');
  assert.equal(APP_META.studio, 'Starless Studio');
  assert.equal(APP_META.developer, 'CONTZ104');
  assert.equal(BASE_CHARACTER_STATS.hp, 100);
  assert.equal(BASE_CHARACTER_STATS.attack, 10);
  assert.equal(BASE_CHARACTER_STATS.defense, 5);
  assert.equal(BASE_CHARACTER_STATS.critChance, 0.05);
  assert.equal(CODING_MODES.APPRENTICE, 'apprentice');
  assert.equal(CODING_MODES.VETERAN, 'veteran');
  assert.ok(EXECUTION_LIMITS.maxInstructions > 0);
  assert.ok(EXECUTION_LIMITS.maxLoopIterations > 0);
  assert.equal(ROADMAP_PHASES.length, 11);
});

test('Responsive breakpoint resolver classifies mobile, tablet, laptop, desktop', () => {
  assert.equal(resolveViewportCategory(360).id, 'mobile');
  assert.equal(resolveViewportCategory(768).id, 'tablet');
  assert.equal(resolveViewportCategory(1024).id, 'laptop');
  assert.equal(resolveViewportCategory(1440).id, 'desktop');
});

test('EventBus supports on, once, off, emit, and bounded history', () => {
  const bus = new EventBus(3);
  const received = [];

  const unsubscribe = bus.on('ping', (payload) => received.push(payload.id));
  bus.once('ping', (payload) => received.push(`once:${payload.id}`));

  bus.emit('ping', { id: 1 });
  bus.emit('ping', { id: 2 });
  unsubscribe();
  bus.emit('ping', { id: 3 });
  bus.emit('ping', { id: 4 });

  assert.deepEqual(received, [1, 'once:1', 2]);
  assert.equal(bus.getHistory().length, 3);
  assert.equal(bus.getHistory()[0].payload.id, 2);
});

test('StateManager enforces snapshot isolation, patching, subscriptions, and reset', () => {
  const bus = new EventBus();
  const store = new StateManager({ floor: 1, mode: 'apprentice' }, bus);

  const snapshot = store.getState();
  snapshot.floor = 999;
  assert.equal(store.getState().floor, 1, 'Mutating returned state must not mutate store');

  let notified = 0;
  store.subscribe(() => {
    notified += 1;
  });

  store.patch({ floor: 2 }, 'advance');
  assert.equal(store.getState().floor, 2);
  assert.equal(notified, 1);

  store.reset();
  assert.equal(store.getState().floor, 1);
  assert.equal(notified, 2);
});

test('PixelRenderer draws crisp integer-scaled matrices with smoothing disabled', () => {
  const drawCalls = [];
  const fakeCtx = {
    imageSmoothingEnabled: true,
    fillStyle: '',
    clearRect() {},
    fillRect(x, y, w, h) {
      drawCalls.push({ x, y, w, h, color: this.fillStyle });
    },
  };
  const fakeCanvas = {
    width: 0,
    height: 0,
    getContext(type) {
      assert.equal(type, '2d');
      return fakeCtx;
    },
  };

  const dims = renderPixelMatrix(fakeCanvas, DEBUG_DUNGEON_CREST_16X16, EMBLEM_PALETTE, 4);
  assert.equal(dims.width, 64);
  assert.equal(dims.height, 64);
  assert.equal(fakeCtx.imageSmoothingEnabled, false);
  assert.ok(drawCalls.length > 50);
  assert.ok(drawCalls.every((c) => c.w === 4 && c.h === 4));
});

test('ScreenManager switches active screens and updates ARIA attributes', () => {
  const createMockEl = () => {
    const classes = new Set();
    const attrs = new Map();
    const listeners = {};
    return {
      classList: {
        toggle(name, force) {
          if (force) classes.add(name);
          else classes.delete(name);
        },
        contains(name) {
          return classes.has(name);
        },
      },
      setAttribute(k, v) {
        attrs.set(k, v);
      },
      getAttribute(k) {
        return attrs.get(k);
      },
      addEventListener(evt, fn) {
        listeners[evt] = fn;
      },
      click() {
        listeners.click?.();
      },
    };
  };

  const bus = new EventBus();
  const router = new ScreenManager({ eventBus: bus, defaultScreen: 'overview' });
  const s1 = createMockEl();
  const s2 = createMockEl();
  const b1 = createMockEl();
  const b2 = createMockEl();

  router.register('overview', s1, b1);
  router.register('design-system', s2, b2);

  router.navigate('overview', { updateHash: false });
  assert.equal(router.getActiveScreen(), 'overview');
  assert.equal(s1.classList.contains('dd-screen--active'), true);
  assert.equal(s2.getAttribute('aria-hidden'), 'true');
  assert.equal(b1.getAttribute('aria-current'), 'page');

  b2.click();
  assert.equal(router.getActiveScreen(), 'design-system');
  assert.equal(s2.classList.contains('dd-screen--active'), true);
  assert.equal(s1.getAttribute('aria-hidden'), 'true');
  assert.equal(b2.getAttribute('aria-current'), 'page');
});

test('HTML references, manifest JSON, and button wiring are valid and complete', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const mainJs = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');
  const controllerJs = fs.readFileSync(path.join(ROOT, 'js/ui/gameController.js'), 'utf8');
  const combatControllerJs = fs.readFileSync(path.join(ROOT, 'js/combat/combat-controller.js'), 'utf8');
  const bossIntroJs = fs.readFileSync(path.join(ROOT, 'js/monsters/boss-introduction.js'), 'utf8');
  const dungeonMgrJs = fs.readFileSync(path.join(ROOT, 'js/dungeon/dungeon-manager.js'), 'utf8');
  const invCtrlJs = fs.readFileSync(path.join(ROOT, 'js/inventory/inventory-controller.js'), 'utf8');
  const skillsCtrlJs = fs.readFileSync(path.join(ROOT, 'js/skills/skills-controller.js'), 'utf8');
  const veCtrlJs = fs.readFileSync(path.join(ROOT, 'js/visual-editor/visual-editor-controller.js'), 'utf8');
  const saveCtrlJs = fs.readFileSync(path.join(ROOT, 'js/save-system/save-codex-controller.js'), 'utf8');
  const audioCtrlJs = fs.readFileSync(path.join(ROOT, 'js/audio/audio-controller.js'), 'utf8');
  const tutorialCtrlJs = fs.readFileSync(path.join(ROOT, 'js/onboarding/tutorial-controller.js'), 'utf8');
  const wiredJs = `${mainJs}\n${controllerJs}\n${combatControllerJs}\n${bossIntroJs}\n${dungeonMgrJs}\n${invCtrlJs}\n${skillsCtrlJs}\n${veCtrlJs}\n${saveCtrlJs}\n${audioCtrlJs}\n${tutorialCtrlJs}`;
  const manifestRaw = fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8');
  const manifest = JSON.parse(manifestRaw);

  assert.equal(manifest.name, 'DEBUG DUNGEON');
  assert.equal(manifest.start_url, './index.html');

  // Verify all local href/src references resolve to real files
  const localRefs = [...html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(localRefs.length >= 7);
  for (const ref of localRefs) {
    const cleanRef = ref.split('?')[0];
    assert.equal(
      fs.existsSync(path.join(ROOT, cleanRef)),
      true,
      `Broken local asset reference in index.html: ${ref}`
    );
  }

  // Verify every button in index.html has a known handler attribute or ID wired in JS
  const buttonTags = [...html.matchAll(/<button\b([^>]*)>/g)].map((m) => m[1]);
  assert.ok(buttonTags.length >= 10);
  for (const attrs of buttonTags) {
    const hasWiredData = /data-(?:nav|navigate|scale|backdrop|select-mode|portrait-id|codex-cat|inv-cat|skill-branch|ve-cat)="[^"]+"/.test(attrs);
    const idMatch = attrs.match(/id="([^"]+)"/);
    const hasWiredId = idMatch ? wiredJs.includes(idMatch[1]) : false;
    assert.equal(
      hasWiredData || hasWiredId,
      true,
      `Unwired button detected in index.html: <button ${attrs}>`
    );
  }

  // Verify core Starless Studio branding persists in main application shell
  for (const requiredText of [
    'DEBUG DUNGEON',
    'EVERY ERROR HAS A SOURCE.',
    'EVERY SOURCE HAS A SOLUTION.',
    'STARLESS STUDIO',
  ]) {
    assert.equal(
      html.includes(requiredText),
      true,
      `Expected core branding text missing: ${requiredText}`
    );
  }
});

test('STARLESS SPRITE FORGE schema JSON, factory, validator, and directory resolver work', () => {
  const schemaPath = path.join(ROOT, 'data/animations/sprite-metadata.schema.json');
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));

  assert.equal(schema.properties.schemaVersion.const, SPRITE_SCHEMA_VERSION);
  assert.ok(schema.required.includes('assetId'));
  assert.ok(schema.required.includes('assetName'));
  assert.ok(schema.required.includes('category'));
  assert.ok(schema.required.includes('filePath'));
  assert.ok(schema.required.includes('frameDimensions'));
  assert.ok(schema.required.includes('animations'));

  const animRequired = schema.properties.animations.items.required;
  for (const field of ['animationName', 'frameCount', 'fps', 'loop', 'direction']) {
    assert.ok(animRequired.includes(field), `Schema animation missing required field: ${field}`);
  }

  assert.equal(resolveAssetDirectory('character-player'), 'assets/characters/player');
  assert.equal(resolveAssetDirectory('boss'), 'assets/bosses');
  assert.throws(() => resolveAssetDirectory('invalid-category'), RangeError);

  const validAsset = createSpriteAssetMetadata({
    assetId: 'monster-syntax-slime',
    assetName: 'Syntax Slime',
    category: 'monster-normal',
    filePath: 'assets/spritesheets/monster-syntax-slime.png',
    frameDimensions: { width: 32, height: 32 },
    paletteId: 'slime-emerald',
    animations: [
      { animationName: 'idle', frameCount: 4, fps: 6, loop: true, direction: 'front' },
      { animationName: 'attack', frameCount: 5, fps: 12, loop: false, direction: 'left' },
    ],
  });

  const validResult = validateSpriteAssetMetadata(validAsset);
  assert.equal(validResult.valid, true);
  assert.equal(validResult.errors.length, 0);

  const invalidResult = validateSpriteAssetMetadata({
    schemaVersion: 99,
    assetId: 'Bad ID!',
    assetName: '',
    category: 'unknown',
    filePath: '/etc/passwd',
    frameDimensions: { width: 2, height: 999 },
    animations: [{ animationName: 'fly', frameCount: 0, fps: 120, loop: 'yes', direction: 'up' }],
  });
  assert.equal(invalidResult.valid, false);
  assert.ok(invalidResult.errors.length >= 6);

  assert.ok(SUPPORTED_ASSET_FORMATS.export.length >= 5);
  assert.ok(ASSET_CATEGORIES.includes('boss'));
  assert.ok(ANIMATION_TYPES.includes('idle'));
  assert.ok(SPRITE_DIRECTIONS.includes('front'));
});

test('CSS enforces mobile-first touch targets, pixel rendering, and hover pointer guards', () => {
  const mainCss = fs.readFileSync(path.join(ROOT, 'css/main.css'), 'utf8');
  const responsiveCss = fs.readFileSync(path.join(ROOT, 'css/responsive.css'), 'utf8');

  assert.ok(mainCss.includes('--dd-touch-min: 44px;'));
  assert.ok(mainCss.includes('image-rendering: pixelated;'));
  assert.ok(mainCss.includes('overflow-x: hidden;'));
  assert.ok(responsiveCss.includes('@media (hover: hover) and (pointer: fine)'));

  // Ensure main.css does not introduce unguarded :hover rules
  assert.equal(mainCss.includes(':hover'), false, 'Unguarded :hover rule found in css/main.css');
});


