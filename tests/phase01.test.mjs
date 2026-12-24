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

const ROOT = path.resolve(import.meta.dirname, '..');

test('Project directory structure matches Master GDD architecture', () => {
  const requiredPaths = [
    'index.html',
    'manifest.webmanifest',
    'README.md',
    'THIRD_PARTY_NOTICES.md',
    'docs/ARCHITECTURE.md',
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
  const manifestRaw = fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8');
  const manifest = JSON.parse(manifestRaw);

  assert.equal(manifest.name, 'DEBUG DUNGEON');
  assert.equal(manifest.start_url, './index.html');

  // Verify all local href/src references resolve to real files
  const localRefs = [...html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(localRefs.length >= 8);
  for (const ref of localRefs) {
    assert.equal(
      fs.existsSync(path.join(ROOT, ref)),
      true,
      `Broken local asset reference in index.html: ${ref}`
    );
  }

  // Verify every button in index.html has a known handler attribute or ID wired in main.js
  const buttonTags = [...html.matchAll(/<button\b([^>]*)>/g)].map((m) => m[1]);
  assert.ok(buttonTags.length >= 10);
  for (const attrs of buttonTags) {
    const hasWiredData = /data-(?:nav|navigate|scale|backdrop)="[^"]+"/.test(attrs);
    const idMatch = attrs.match(/id="([^"]+)"/);
    const hasWiredId = idMatch ? mainJs.includes(idMatch[1]) : false;
    assert.equal(
      hasWiredData || hasWiredId,
      true,
      `Unwired button detected in index.html: <button ${attrs}>`
    );
  }
});

