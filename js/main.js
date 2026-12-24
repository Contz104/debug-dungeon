/**
 * DEBUG DUNGEON — Phase 01 Application Entry Point
 * Initializes core EventBus, StateManager, ScreenManager, Pixel Renderer, and Foundation Diagnostics.
 */

import {
  APP_META,
  DESIGN_TOKENS,
  ROADMAP_PHASES,
  BASE_CHARACTER_STATS,
  EXECUTION_LIMITS,
  resolveViewportCategory,
} from './core/config.js';
import { EventBus } from './core/eventBus.js';
import { StateManager } from './core/stateManager.js';
import {
  renderPixelMatrix,
  DEBUG_DUNGEON_CREST_16X16,
  EMBLEM_PALETTE,
} from './core/pixelRenderer.js';
import { ScreenManager } from './ui/screenManager.js';
import { showToast } from './ui/toast.js';
import {
  SPRITE_SCHEMA_VERSION,
  SUPPORTED_ASSET_FORMATS,
  ASSET_CATEGORIES,
  ANIMATION_TYPES,
  SPRITE_DIRECTIONS,
  createSpriteAssetMetadata,
  validateSpriteAssetMetadata,
} from './sprite-forge/index.js';

const eventBus = new EventBus(40);
const stateManager = new StateManager(
  {
    activeScreen: 'overview',
    pixelScale: 6,
    pixelBackdrop: 'checker',
    viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 375,
    viewportCategory: resolveViewportCategory(typeof window !== 'undefined' ? window.innerWidth : 375).label,
    hpSamplePercent: 100,
  },
  eventBus
);

const screenManager = new ScreenManager({
  eventBus,
  defaultScreen: 'overview',
});

function formatTime(isoString) {
  return isoString.slice(11, 19);
}

function renderEventLog() {
  const logContainer = document.getElementById('dd-event-log');
  if (!logContainer) return;

  const history = eventBus.getHistory().slice().reverse();
  logContainer.innerHTML = '';

  for (const entry of history) {
    const row = document.createElement('div');
    row.className = 'dd-log-entry';

    const timeEl = document.createElement('span');
    timeEl.className = 'dd-log-entry__time';
    timeEl.textContent = `[${formatTime(entry.timestamp)}]`;

    const msgEl = document.createElement('span');
    const summary = entry.payload && entry.payload.reason
      ? `${entry.eventName} (${entry.payload.reason})`
      : entry.payload && entry.payload.to
        ? `${entry.eventName} -> #${entry.payload.to}`
        : entry.eventName;
    msgEl.textContent = summary;

    row.append(timeEl, msgEl);
    logContainer.appendChild(row);
  }
}

function renderPaletteGrid() {
  const container = document.getElementById('dd-palette-grid');
  if (!container) return;

  container.innerHTML = '';
  for (const swatch of DESIGN_TOKENS.palette) {
    const card = document.createElement('div');
    card.className = 'dd-swatch';

    const chip = document.createElement('div');
    chip.className = 'dd-swatch__chip';
    chip.style.backgroundColor = swatch.hex;

    const name = document.createElement('div');
    name.className = 'dd-swatch__name';
    name.textContent = swatch.name;

    const hex = document.createElement('div');
    hex.className = 'dd-swatch__hex';
    hex.textContent = `${swatch.hex} · ${swatch.role}`;

    card.append(chip, name, hex);
    container.appendChild(card);
  }
}

function renderRoadmap() {
  const container = document.getElementById('dd-roadmap-list');
  if (!container) return;

  container.innerHTML = '';
  for (const phase of ROADMAP_PHASES) {
    const card = document.createElement('article');
    card.className = `dd-phase-card ${phase.status === 'in_progress' ? 'dd-phase-card--current' : ''}`;

    const head = document.createElement('div');
    head.className = 'dd-phase-card__head';

    const title = document.createElement('strong');
    title.className = 'font-mono text-gold';
    title.textContent = `PHASE ${phase.id} — ${phase.name}`;

    const badge = document.createElement('span');
    if (phase.status === 'done') {
      badge.className = 'pixel-badge pixel-badge--emerald';
      badge.textContent = 'COMPLETE';
    } else if (phase.status === 'in_progress') {
      badge.className = 'pixel-badge pixel-badge--gold';
      badge.textContent = 'ACTIVE';
    } else {
      badge.className = 'pixel-badge';
      badge.textContent = 'QUEUED';
    }

    head.append(title, badge);

    const desc = document.createElement('p');
    desc.className = 'text-secondary';
    desc.style.fontSize = 'var(--dd-text-sm)';
    desc.textContent = phase.summary;

    card.append(head, desc);
    container.appendChild(card);
  }
}

function renderPixelPreview(state) {
  const canvas = document.getElementById('dd-pixel-preview-canvas');
  const viewport = document.getElementById('dd-pixel-viewport');
  const label = document.getElementById('dd-pixel-scale-label');
  if (!canvas || !viewport) return;

  const dims = renderPixelMatrix(
    canvas,
    DEBUG_DUNGEON_CREST_16X16,
    EMBLEM_PALETTE,
    state.pixelScale
  );

  viewport.classList.remove(
    'dd-pixel-viewport--checker',
    'dd-pixel-viewport--dark',
    'dd-pixel-viewport--light'
  );
  viewport.classList.add(`dd-pixel-viewport--${state.pixelBackdrop}`);

  if (label) {
    label.textContent = `${state.pixelScale}x (${dims.width}×${dims.height}px)`;
  }

  document.querySelectorAll('[data-scale]').forEach((btn) => {
    const active = Number(btn.dataset.scale) === state.pixelScale;
    btn.classList.toggle('pixel-btn--active', active);
  });

  document.querySelectorAll('[data-backdrop]').forEach((btn) => {
    const active = btn.dataset.backdrop === state.pixelBackdrop;
    btn.classList.toggle('pixel-btn--active', active);
  });
}

function renderViewportMetrics(state) {
  const widthEl = document.getElementById('dd-viewport-width');
  const bpEl = document.getElementById('dd-viewport-bp');
  const dprEl = document.getElementById('dd-viewport-dpr');
  const badgeEl = document.getElementById('dd-layout-mode-badge');

  if (widthEl) widthEl.textContent = `${state.viewportWidth}px`;
  if (bpEl) bpEl.textContent = state.viewportCategory;
  if (dprEl) dprEl.textContent = `${window.devicePixelRatio || 1}x`;
  if (badgeEl) badgeEl.textContent = `${state.viewportCategory.toUpperCase()} · ${state.viewportWidth}px`;
}

function renderSampleHpBar(state) {
  const fill = document.getElementById('dd-sample-hp-fill');
  const label = document.getElementById('dd-sample-hp-label');
  if (fill) fill.style.width = `${state.hpSamplePercent}%`;
  if (label) label.textContent = `${state.hpSamplePercent} / ${BASE_CHARACTER_STATS.maxHp} HP`;
}

function renderCoreConstants() {
  const statsEl = document.getElementById('dd-baseline-stats');
  if (statsEl) {
    statsEl.textContent =
      `HP ${BASE_CHARACTER_STATS.maxHp} | ATK ${BASE_CHARACTER_STATS.attack} | DEF ${BASE_CHARACTER_STATS.defense} | CRIT ${Math.round(BASE_CHARACTER_STATS.critChance * 100)}%`;
  }

  const limitsEl = document.getElementById('dd-security-limits');
  if (limitsEl) {
    limitsEl.textContent =
      `Max Ops: ${EXECUTION_LIMITS.maxInstructions} | Max Loop: ${EXECUTION_LIMITS.maxLoopIterations} | Timeout: ${EXECUTION_LIMITS.timeoutMs}ms`;
  }

  const sfSummaryEl = document.getElementById('dd-sf-summary');
  const sfStatusEl = document.getElementById('dd-sf-schema-status');
  if (sfSummaryEl) {
    const sample = createSpriteAssetMetadata({
      assetId: 'player-adventurer',
      assetName: 'Dungeon Adventurer',
      category: 'character-player',
      filePath: 'assets/spritesheets/player-adventurer.png',
      frameDimensions: { width: 32, height: 32 },
      paletteId: 'starless-obsidian-gold',
      animations: [
        { animationName: 'idle', frameCount: 4, fps: 6, loop: true, direction: 'front' },
      ],
    });
    const check = validateSpriteAssetMetadata(sample);
    if (sfStatusEl) {
      sfStatusEl.textContent = check.valid ? `SCHEMA v${SPRITE_SCHEMA_VERSION} VALID` : 'SCHEMA ERROR';
    }
    const exportList = SUPPORTED_ASSET_FORMATS.export.map((f) => f.id.toUpperCase()).join(', ');
    sfSummaryEl.textContent =
      `Categories: ${ASSET_CATEGORIES.length} | Animations: ${ANIMATION_TYPES.length} | Directions: ${SPRITE_DIRECTIONS.length} | Export Targets: ${exportList}`;
  }
}

function bindInteractiveControls() {
  // Quick CTA navigation buttons inside Overview screen
  document.querySelectorAll('[data-navigate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      screenManager.navigate(btn.dataset.navigate);
    });
  });

  // Pixel scale buttons
  document.querySelectorAll('[data-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const scale = Number(btn.dataset.scale);
      stateManager.patch({ pixelScale: scale }, `pixel-scale:${scale}x`);
    });
  });

  // Pixel backdrop buttons
  document.querySelectorAll('[data-backdrop]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const backdrop = btn.dataset.backdrop;
      stateManager.patch({ pixelBackdrop: backdrop }, `pixel-backdrop:${backdrop}`);
    });
  });

  // Interactive HP Bar primitive tester
  const dmgBtn = document.getElementById('dd-btn-sample-dmg');
  const healBtn = document.getElementById('dd-btn-sample-heal');
  if (dmgBtn) {
    dmgBtn.addEventListener('click', () => {
      const current = stateManager.getState().hpSamplePercent;
      const next = Math.max(0, current - 20);
      stateManager.patch({ hpSamplePercent: next }, 'ui-primitive:hp-damage-test');
    });
  }
  if (healBtn) {
    healBtn.addEventListener('click', () => {
      const current = stateManager.getState().hpSamplePercent;
      const next = Math.min(100, current + 20);
      stateManager.patch({ hpSamplePercent: next }, 'ui-primitive:hp-heal-test');
    });
  }

  // EventBus live ping button & reset state button
  const pingBtn = document.getElementById('dd-btn-emit-ping');
  if (pingBtn) {
    pingBtn.addEventListener('click', () => {
      eventBus.emit('foundation:diagnostic-ping', {
        source: 'user-action',
        version: APP_META.version,
      });
      showToast('EventBus ping emitted & recorded in diagnostic log.');
      renderEventLog();
    });
  }

  const resetBtn = document.getElementById('dd-btn-reset-state');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      stateManager.reset('user:reset-foundation-state');
      showToast('Foundation state reset to defaults.');
    });
  }

  // Responsive viewport resize observer
  const handleResize = () => {
    const width = window.innerWidth;
    const bp = resolveViewportCategory(width);
    const current = stateManager.getState();
    if (current.viewportWidth !== width || current.viewportCategory !== bp.label) {
      stateManager.patch(
        { viewportWidth: width, viewportCategory: bp.label },
        `viewport:${bp.id}`
      );
    }
  };
  window.addEventListener('resize', handleResize);
  window.addEventListener('hashchange', () => screenManager.initFromHash());
}

function bootstrap() {
  // Render header pixel emblem
  const headerCanvas = document.getElementById('dd-header-emblem');
  if (headerCanvas) {
    renderPixelMatrix(headerCanvas, DEBUG_DUNGEON_CREST_16X16, EMBLEM_PALETTE, 2);
  }

  // Register foundation screens
  const screenIds = ['overview', 'design-system', 'architecture'];
  for (const id of screenIds) {
    const section = document.getElementById(`screen-${id}`);
    const navBtn = document.querySelector(`[data-nav="${id}"]`);
    if (section) {
      screenManager.register(id, section, navBtn);
    }
  }

  eventBus.on('screen:changed', ({ to }) => {
    if (stateManager.getState().activeScreen !== to) {
      stateManager.patch({ activeScreen: to }, `screen:${to}`);
    }
    renderEventLog();
  });

  stateManager.subscribe((next) => {
    renderPixelPreview(next);
    renderViewportMetrics(next);
    renderSampleHpBar(next);
    renderEventLog();
  });

  renderPaletteGrid();
  renderRoadmap();
  renderCoreConstants();
  bindInteractiveControls();

  const initialState = stateManager.getState();
  renderPixelPreview(initialState);
  renderViewportMetrics(initialState);
  renderSampleHpBar(initialState);

  screenManager.initFromHash();
  eventBus.emit('app:bootstrapped', { version: APP_META.version, phase: APP_META.phase });
  renderEventLog();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
}

export { eventBus, stateManager, screenManager, bootstrap };
