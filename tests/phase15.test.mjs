/**
 * DEBUG DUNGEON — Phase 15 Automated Verification Suite
 * Verifies:
 * - Procedural Web Audio BGM (all 8 contexts) & SFX library (all 20 cues)
 * - Browser autoplay restriction compliance, mute persistence, cooldown throttling & voice caps
 * - SettingsManager Phase 15 fields (muted, reducedMotion, contextualHintsEnabled) & DOM sync
 * - VfxManager reduced-motion & screen-shake guards + bounded transient VFX node pool
 * - Interactive Onboarding Tutorial (9 steps, auto-launch ONLY for first-time players,
 *   skip/complete/replay, save-system persistence across browser reload, contextual hints)
 * - Mobile optimisation & accessibility CSS/HTML checks (zero unguarded :hover, touch-action,
 *   focus-visible, reduced-motion, skip link, crisp pixel rendering)
 * - Security & Internal Tool Separation (zero eval/new Function, zero Sprite Forge leaks)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { EventBus } from '../js/core/eventBus.js';
import { SettingsManager } from '../js/core/settingsManager.js';
import { PlayerProfileStore } from '../js/progression/index.js';
import {
  BGM_TRACK_IDS,
  BGM_TRACKS,
  SFX_DEFINITIONS,
  SFX_NAMES,
  AudioManager,
  MAX_CONCURRENT_SFX,
} from '../js/audio/index.js';
import { VfxManager, MAX_ACTIVE_VFX_NODES } from '../js/ui/vfx-manager.js';
import {
  TUTORIAL_STEPS,
  CONTEXTUAL_HINTS,
  TutorialManager,
} from '../js/onboarding/index.js';
import {
  StatisticsManager,
  RunHistoryManager,
  CodexManager,
  SaveManager,
} from '../js/save-system/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function createMemoryStorage() {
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

function createFakeAudioContext() {
  const createdOscs = [];
  const makeGain = () => ({
    gain: {
      value: 1,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime(v) {
        this.value = v;
      },
    },
    connect() {},
  });
  return {
    state: 'suspended',
    currentTime: 0,
    destination: {},
    resumed: false,
    closed: false,
    createdOscs,
    async resume() {
      this.state = 'running';
      this.resumed = true;
    },
    async close() {
      this.closed = true;
    },
    createGain() {
      return makeGain();
    },
    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {},
        start() {},
        stop() {},
      };
      createdOscs.push(osc);
      return osc;
    },
  };
}

test('Phase 15.1: BGM tracks cover all 8 required gameplay contexts & SFX library covers all gameplay cues', () => {
  const requiredTracks = ['main-menu', 'dungeon', 'combat', 'elite', 'boss', 'event', 'victory', 'defeat'];
  assert.deepEqual([...BGM_TRACK_IDS], requiredTracks);
  for (const id of requiredTracks) {
    const t = BGM_TRACKS[id];
    assert.ok(t && t.lead.length >= 8 && t.bass.length >= 8, `Invalid BGM track "${id}"`);
  }

  const requiredSfx = [
    'button',
    'nav',
    'editor-key',
    'code-run',
    'code-success',
    'code-fail',
    'player-attack',
    'player-crit',
    'monster-attack',
    'take-damage',
    'heal',
    'defend',
    'reward',
    'level-up',
    'item-collect',
    'relic-trigger',
    'boss-intro',
    'victory',
    'defeat',
    'tutorial-step',
  ];
  for (const sfx of requiredSfx) {
    assert.ok(SFX_DEFINITIONS[sfx], `Missing SFX definition "${sfx}"`);
    assert.ok(SFX_NAMES.includes(sfx));
  }
});

test('Phase 15.2: AudioManager obeys autoplay policy, throttles spam, respects Mute & Settings persistence', () => {
  const storage = createMemoryStorage();
  const eventBus = new EventBus(20);
  const settings = new SettingsManager({ storage, eventBus });
  const fakeCtx = createFakeAudioContext();

  const audio = new AudioManager({
    settingsManager: settings,
    eventBus,
    audioContextFactory: () => fakeCtx,
  });

  // Must NOT auto-play or create AudioContext before user interaction
  assert.equal(audio.isUnlocked(), false);
  const preUnlock = audio.playSfx('button', { nowMs: 1000 });
  assert.equal(preUnlock.played, false);
  assert.equal(preUnlock.reason, 'locked');

  // Switch context before unlock stores desired track without forcing playback
  audio.setMusicContext('boss');
  assert.equal(audio.getDesiredTrack(), 'boss');
  assert.equal(audio.getCurrentTrack(), null);

  // Unlock after user gesture starts desired BGM cleanly
  assert.equal(audio.unlockFromUserGesture(), true);
  assert.equal(audio.isUnlocked(), true);
  assert.equal(fakeCtx.resumed, true);
  assert.equal(audio.getCurrentTrack(), 'boss');

  // SFX plays cleanly and prevents excessive overlapping via cooldown throttling
  const first = audio.playSfx('button', { nowMs: 2000 });
  assert.equal(first.played, true);
  const throttled = audio.playSfx('button', { nowMs: 2010 });
  assert.equal(throttled.played, false);
  assert.equal(throttled.reason, 'throttled');

  // Mute disables playback completely & persists in SettingsManager
  assert.equal(audio.toggleMute(), true);
  assert.equal(settings.getSettings().muted, true);
  const mutedRes = audio.playSfx('reward', { nowMs: 5000 });
  assert.equal(mutedRes.played, false);
  assert.equal(mutedRes.reason, 'muted');

  // Verify persistence after simulated reload
  const reloadedSettings = new SettingsManager({ storage });
  assert.equal(reloadedSettings.getSettings().muted, true);

  audio.destroy();
  assert.equal(fakeCtx.closed, true);
  assert.ok(MAX_CONCURRENT_SFX >= 4);
});

test('Phase 15.3: SettingsManager persists reducedMotion, contextualHintsEnabled & applies DOM flags', () => {
  const storage = createMemoryStorage();
  const settings = new SettingsManager({ storage });
  const fakeDoc = { documentElement: { dataset: {}, lang: 'en' } };

  settings.update({ reducedMotion: true, contextualHintsEnabled: false, textSize: 'large' });
  settings.applyToDocument(fakeDoc);

  assert.equal(fakeDoc.documentElement.dataset.reducedMotion, 'on');
  assert.equal(fakeDoc.documentElement.dataset.animations, 'off');
  assert.equal(fakeDoc.documentElement.dataset.screenShake, 'off');
  assert.equal(fakeDoc.documentElement.dataset.textSize, 'large');

  const reloaded = new SettingsManager({ storage });
  assert.equal(reloaded.getSettings().reducedMotion, true);
  assert.equal(reloaded.getSettings().contextualHintsEnabled, false);
});

test('Phase 15.4: VfxManager respects reducedMotion & screenShake settings and caps active DOM nodes', () => {
  const storage = createMemoryStorage();
  const settings = new SettingsManager({ storage });
  const vfx = new VfxManager({ eventBus: new EventBus(10), settingsManager: settings });

  assert.equal(vfx.isMotionAllowed(), true);
  assert.equal(vfx.isShakeAllowed(), true);
  assert.ok(MAX_ACTIVE_VFX_NODES >= 8);

  settings.update({ screenShakeEnabled: false });
  assert.equal(vfx.isMotionAllowed(), true);
  assert.equal(vfx.isShakeAllowed(), false);

  settings.update({ reducedMotion: true });
  assert.equal(vfx.isMotionAllowed(), false);
  assert.equal(vfx.isShakeAllowed(), false);
});

test('Phase 15.5: Interactive New Player Tutorial covers all core topics, has in-modal visual previews, auto-launches once & persists via Save System', () => {
  assert.equal(TUTORIAL_STEPS.length, 9);
  for (const step of TUTORIAL_STEPS) {
    assert.ok(typeof step.previewHtml === 'string' && step.previewHtml.includes('dd-ss-frame'), `Step "${step.id}" missing in-modal visual preview`);
  }
  const fullText = TUTORIAL_STEPS.map((s) => `${s.title} ${s.body} ${s.tip}`).join(' ').toLowerCase();
  for (const topic of ['apprentice', 'veteran', 'floor', 'monster', 'challenge', 'reward', 'save']) {
    assert.ok(fullText.includes(topic), `Tutorial missing explanation for "${topic}"`);
  }

  const storage = createMemoryStorage();
  const eventBus = new EventBus(20);
  const settings = new SettingsManager({ storage, eventBus });
  const profileStore = new PlayerProfileStore({ storage, eventBus });
  const tutA = new TutorialManager({ eventBus, settingsManager: settings });
  const saveA = new SaveManager({
    storage,
    eventBus,
    profileStore,
    settingsManager: settings,
    statisticsManager: new StatisticsManager({ eventBus }),
    runHistoryManager: new RunHistoryManager({ eventBus }),
    codexManager: new CodexManager({ eventBus }),
    tutorialManager: tutA,
  });
  saveA.initializeActiveSlot();

  // Brand-new player (0 runs, not completed/skipped) triggers auto-launch
  assert.equal(tutA.shouldAutoLaunch(profileStore.getProfile()), true);

  // Step through tutorial & complete
  tutA.start();
  assert.equal(tutA.isActive(), true);
  assert.equal(tutA.getCurrentStep().id, 'welcome');
  tutA.nextStep();
  assert.equal(tutA.getCurrentStep().id, 'start-run');
  tutA.prevStep();
  assert.equal(tutA.getCurrentStep().id, 'welcome');
  tutA.complete();
  assert.equal(tutA.isActive(), false);
  assert.equal(tutA.shouldAutoLaunch(profileStore.getProfile()), false);

  // Trigger contextual hint once — second trigger returns null (never nags!)
  const firstHint = tutA.triggerContextualHint('first-dungeon');
  assert.equal(firstHint.id, 'first-dungeon');
  assert.equal(tutA.triggerContextualHint('first-dungeon'), null);
  assert.ok(Object.keys(CONTEXTUAL_HINTS).length >= 8);

  // Persist into Phase 14 Save System and verify after simulated refresh
  saveA.saveCurrentSlot({ includeActiveRun: false });

  const tutB = new TutorialManager({ eventBus, settingsManager: settings });
  const saveB = new SaveManager({
    storage,
    eventBus,
    profileStore: new PlayerProfileStore({ storage, eventBus }),
    settingsManager: settings,
    statisticsManager: new StatisticsManager({ eventBus }),
    runHistoryManager: new RunHistoryManager({ eventBus }),
    codexManager: new CodexManager({ eventBus }),
    tutorialManager: tutB,
  });
  saveB.initializeActiveSlot();

  assert.equal(tutB.getState().completed, true);
  assert.equal(tutB.shouldAutoLaunch({ totalRuns: 0 }), false, 'Completed tutorial must never auto-interrupt on reload');
  assert.equal(tutB.triggerContextualHint('first-dungeon'), null, 'Seen contextual hint stays persisted');

  // Replay works anytime when requested manually
  tutB.start({ replay: true });
  assert.equal(tutB.isActive(), true);
  tutB.skip();
  assert.equal(tutB.isActive(), false);
});

test('Phase 15.6: Mobile optimisation, accessibility, CSS hover-guard, security & Sprite Forge separation invariants', () => {
  const polishCss = fs.readFileSync(path.join(ROOT, 'css', 'polish.css'), 'utf8');
  assert.equal(/:hover/.test(polishCss), false, 'polish.css must not contain unguarded :hover selectors');
  assert.equal(/dd-tutorial-spotlight/.test(polishCss), false, 'Tutorial must not use z-index spotlight that can overlay modal buttons');
  assert.match(polishCss, /touch-action:\s*manipulation/);
  assert.match(polishCss, /prefers-reduced-motion:\s*reduce/);
  assert.match(polishCss, /:focus-visible/);
  assert.match(polishCss, /image-rendering:\s*pixelated/);

  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(indexHtml, /dd-skip-link/);
  assert.match(indexHtml, /dd-tutorial-overlay/);
  assert.match(indexHtml, /dd-contextual-hint-bar/);
  assert.match(indexHtml, /dd-btn-header-mute/);
  assert.match(indexHtml, /dd-btn-open-tutorial/);
  assert.match(indexHtml, /dd-btn-replay-tutorial/);
  assert.match(indexHtml, /dd-set-reduced-motion/);
  assert.equal(/sprite-forge|sprite forge|challenge-tester/i.test(indexHtml), false);

  const checkDirs = [
    path.join(ROOT, 'js', 'audio'),
    path.join(ROOT, 'js', 'onboarding'),
  ];
  for (const dir of checkDirs) {
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
      const src = fs.readFileSync(path.join(dir, file), 'utf8');
      assert.equal(/\beval\s*\(/.test(src), false, `${file} must never call eval()`);
      assert.equal(/new\s+Function\s*\(/.test(src), false, `${file} must never call new Function()`);
    }
  }
  const vfxSrc = fs.readFileSync(path.join(ROOT, 'js', 'ui', 'vfx-manager.js'), 'utf8');
  assert.equal(/\beval\s*\(/.test(vfxSrc), false);
  assert.equal(/new\s+Function\s*\(/.test(vfxSrc), false);
});
