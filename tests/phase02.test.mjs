import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  StorageManager,
  createMemoryStorageBackend,
  computeContentHash,
  STORES,
} from '../tools/sprite-forge/js/storage-manager.js';
import {
  validatePngBytes,
  inspectPixelBuffer,
  nearestNeighborResizeBuffer,
  padTransparentBuffer,
  ORIGINAL_SAMPLE_MATRICES,
} from '../tools/sprite-forge/js/image-processor.js';
import { reorderFrames } from '../tools/sprite-forge/js/animation-editor.js';
import {
  buildAnimationExportMetadata,
  slugifyFilename,
} from '../tools/sprite-forge/js/export-manager.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const FORGE_ROOT = path.join(ROOT, 'tools/sprite-forge');

test('Phase 02 STARLESS SPRITE FORGE directory and modular JS files exist', () => {
  const required = [
    'tools/sprite-forge/index.html',
    'tools/sprite-forge/README.md',
    'tools/sprite-forge/css/forge.css',
    'tools/sprite-forge/data/presets.json',
    'tools/sprite-forge/js/sprite-forge.js',
    'tools/sprite-forge/js/storage-manager.js',
    'tools/sprite-forge/js/image-processor.js',
    'tools/sprite-forge/js/asset-library.js',
    'tools/sprite-forge/js/character-workspace.js',
    'tools/sprite-forge/js/animation-editor.js',
    'tools/sprite-forge/js/sprite-preview.js',
    'tools/sprite-forge/js/palette-manager.js',
    'tools/sprite-forge/js/export-manager.js',
  ];

  for (const rel of required) {
    assert.equal(fs.existsSync(path.join(ROOT, rel)), true, `Missing Phase 02 file: ${rel}`);
  }
});

test('presets.json defines 10 asset categories, 9 animation types, 4 primary + 4 diagonal directions', () => {
  const presets = JSON.parse(
    fs.readFileSync(path.join(FORGE_ROOT, 'data/presets.json'), 'utf8')
  );

  assert.equal(presets.assetCategories.length, 10);
  assert.equal(presets.animationTypes.length, 9);
  assert.equal(presets.directions.primary.length, 4);
  assert.equal(presets.directions.futureDiagonals.length, 4);
  assert.ok(presets.defaultPalettes.length >= 2);
});

test('ImageProcessor validates PNG magic bytes and rejects corrupted or non-PNG files', () => {
  // Minimal valid 24-byte PNG header + IHDR (32x32)
  const validHeader = new Uint8Array(24);
  validHeader.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(validHeader.buffer);
  view.setUint32(16, 32, false);
  view.setUint32(20, 32, false);

  const ok = validatePngBytes(validHeader);
  assert.equal(ok.valid, true);
  assert.equal(ok.width, 32);
  assert.equal(ok.height, 32);

  const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(validatePngBytes(jpegBytes).valid, false);
  assert.equal(validatePngBytes(new Uint8Array([1, 2, 3])).valid, false);
});

test('ImageProcessor inspects transparency, palette extraction, alignment, nearest-neighbor resize & padding', () => {
  // Build a 4x4 sprite with transparent border and 2 opaque pixel colors (#c8a45d and #7c4ee3)
  const rgba = new Uint8ClampedArray(4 * 4 * 4);
  const setPx = (x, y, r, g, b, a) => {
    const i = (y * 4 + x) * 4;
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
    rgba[i + 3] = a;
  };
  setPx(1, 1, 0xc8, 0xa4, 0x5d, 255);
  setPx(2, 1, 0xc8, 0xa4, 0x5d, 255);
  setPx(1, 2, 0x7c, 0x4e, 0xe3, 255);
  setPx(2, 2, 0x7c, 0x4e, 0xe3, 255);

  const report = inspectPixelBuffer(rgba, 4, 4);
  assert.equal(report.width, 4);
  assert.equal(report.height, 4);
  assert.equal(report.hasTransparency, true);
  assert.equal(report.opaquePixels, 4);
  assert.equal(report.colorCount, 2);
  assert.deepEqual(new Set(report.palette), new Set(['#c8a45d', '#7c4ee3']));
  assert.equal(report.alignment.isCentered, true);
  assert.equal(report.bounds.contentWidth, 2);
  assert.equal(report.bounds.contentHeight, 2);

  // Nearest-neighbor resize 4x4 -> 8x8 preserves exact 2 unique colors (zero blur/interpolation!)
  const resized = nearestNeighborResizeBuffer(rgba, 4, 4, 8, 8);
  assert.equal(resized.width, 8);
  assert.equal(resized.height, 8);
  const resizedReport = inspectPixelBuffer(resized.data, 8, 8);
  assert.equal(resizedReport.colorCount, 2, 'Nearest-neighbor resize must not introduce blended colors');
  assert.equal(resizedReport.opaquePixels, 16);

  // Transparent padding +2px on 4x4 -> 8x8 preserves exact 4 opaque pixels
  const padded = padTransparentBuffer(rgba, 4, 4, 2);
  assert.equal(padded.width, 8);
  assert.equal(padded.height, 8);
  const paddedReport = inspectPixelBuffer(padded.data, 8, 8);
  assert.equal(paddedReport.opaquePixels, 4);
  assert.equal(paddedReport.bounds.minX, 3);
  assert.equal(paddedReport.bounds.minY, 3);

  // Verify original Starless placeholder sprite matrices are present
  assert.ok(Object.keys(ORIGINAL_SAMPLE_MATRICES).length >= 6);
});

test('StorageManager persists across re-instantiation, deduplicates PNGs, GCs orphans, and skips corrupted records', async () => {
  const sharedBackend = createMemoryStorageBackend();
  const storage = new StorageManager(sharedBackend);
  await storage.init();

  const fakePngUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  const firstSave = await storage.saveImage({ dataUrl: fakePngUrl, width: 32, height: 32 });
  const secondSave = await storage.saveImage({ dataUrl: fakePngUrl, width: 32, height: 32 });

  assert.equal(firstSave.deduplicated, false);
  assert.equal(secondSave.deduplicated, true);
  assert.equal(firstSave.record.hash, computeContentHash(fakePngUrl));
  assert.equal((await storage.getAllImages()).length, 1, 'Duplicate image should only be stored once');

  const asset = await storage.saveAsset({
    id: 'asset-slime-1',
    name: 'Syntax Slime',
    category: 'normal-monsters',
    imageHash: firstSave.record.hash,
    width: 32,
    height: 32,
    hasTransparency: true,
    colorCount: 6,
  });

  const character = await storage.saveCharacter({
    id: 'char-hero',
    name: 'Dungeon Adventurer',
    description: 'Baseline hero',
    category: 'player-characters',
    spriteWidth: 32,
    spriteHeight: 32,
    directions: { front: firstSave.record.hash, back: null, left: null, right: null },
  });

  const animation = await storage.saveAnimation({
    id: 'anim-idle',
    name: 'Hero Idle',
    type: 'idle',
    direction: 'front',
    fps: 6,
    loop: true,
    frames: [{ frameId: 'f1', imageHash: firstSave.record.hash, label: 'Idle 1', width: 32, height: 32 }],
  });

  await storage.savePalette({
    id: 'pal-test',
    name: 'Obsidian Gold',
    colors: ['#07070b', '#c8a45d', '#C8A45D', 'not-a-hex'],
  });

  await storage.recordExport({ kind: 'spritesheet', assetName: 'Hero Idle', frameCount: 1, width: 32, height: 32 });

  // Inject a corrupted record to confirm graceful recovery
  sharedBackend._injectCorruptedRecord(STORES.ASSETS, 'corrupt-id', { bad: true });

  // Simulate browser refresh by creating a brand-new StorageManager attached to same backend
  const reloaded = new StorageManager(sharedBackend);
  await reloaded.init();

  const stats = await reloaded.getDashboardStats();
  assert.equal(stats.totalAssets, 1);
  assert.equal(stats.totalCharacters, 1);
  assert.equal(stats.totalAnimations, 1);
  assert.equal(stats.totalSpriteSheets, 1);
  assert.equal(stats.storedUniqueImages, 1);
  assert.ok(reloaded.getCorruptedRecordCount() >= 1);

  const loadedPalettes = await reloaded.getAllPalettes();
  assert.deepEqual(loadedPalettes[0].colors, ['#07070b', '#c8a45d']);

  // Deleting all references cleans up orphaned image blob via GC
  await reloaded.deleteAsset(asset.id);
  assert.equal((await reloaded.getAllImages()).length, 1, 'Image still referenced by character & animation');
  await reloaded.deleteCharacter(character.id);
  await reloaded.deleteAnimation(animation.id);
  assert.equal((await reloaded.getAllImages()).length, 0, 'Unreferenced image blob garbage collected');
});

test('AnimationEditor frame reordering handles valid and boundary moves safely', () => {
  const frames = [{ id: 'A' }, { id: 'B' }, { id: 'C' }];
  assert.deepEqual(reorderFrames(frames, 0, 2).map((f) => f.id), ['B', 'C', 'A']);
  assert.deepEqual(reorderFrames(frames, 2, 1).map((f) => f.id), ['A', 'C', 'B']);
  assert.deepEqual(reorderFrames(frames, 0, -1).map((f) => f.id), ['A', 'B', 'C']);
  assert.deepEqual(frames.map((f) => f.id), ['A', 'B', 'C'], 'Original array must not be mutated');
});

test('ExportManager builds complete JSON animation metadata with all required Phase 02 fields', () => {
  const meta = buildAnimationExportMetadata(
    {
      id: 'anim-slime-bounce',
      name: 'Syntax Slime Bounce',
      type: 'idle',
      direction: 'front',
      fps: 8,
      loop: true,
      frames: [
        { frameId: 'f1', label: 'Squash' },
        { frameId: 'f2', label: 'Stretch' },
        { frameId: 'f3', label: 'Land' },
      ],
    },
    32,
    32,
    2
  );

  assert.equal(meta.assetId, 'anim-slime-bounce');
  assert.equal(meta.assetName, 'Syntax Slime Bounce');
  assert.equal(meta.frameWidth, 32);
  assert.equal(meta.frameHeight, 32);
  assert.equal(meta.frameCount, 3);
  assert.equal(meta.fps, 8);
  assert.equal(meta.loop, true);
  assert.equal(meta.direction, 'front');
  assert.equal(meta.frameOrder.length, 3);
  assert.deepEqual(meta.frameOrder[2], {
    index: 2,
    frameId: 'f3',
    label: 'Land',
    column: 0,
    row: 1,
    x: 0,
    y: 32,
  });
  assert.equal(slugifyFilename('Syntax Slime Bounce!'), 'syntax-slime-bounce');
});

test('Sprite Forge HTML links, button wiring, security (no eval), and CSS hover guards pass', () => {
  const html = fs.readFileSync(path.join(FORGE_ROOT, 'index.html'), 'utf8');
  const forgeCss = fs.readFileSync(path.join(FORGE_ROOT, 'css/forge.css'), 'utf8');

  // Verify every local href/src in tools/sprite-forge/index.html resolves
  const localRefs = [...html.matchAll(/(?:href|src)="((?:\.\.\/|\.\/)[^"]+)"/g)].map((m) => m[1]);
  assert.ok(localRefs.length >= 6);
  for (const ref of localRefs) {
    const resolved = path.resolve(FORGE_ROOT, ref);
    assert.equal(fs.existsSync(resolved), true, `Broken reference in tools/sprite-forge/index.html: ${ref}`);
  }

  // Read all Sprite Forge JS files combined
  const jsFiles = fs
    .readdirSync(path.join(FORGE_ROOT, 'js'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => fs.readFileSync(path.join(FORGE_ROOT, 'js', f), 'utf8'));
  const allJs = jsFiles.join('\n');

  // Verify zero eval() or new Function()
  assert.equal(/\beval\s*\(|new\s+Function\s*\(/.test(allJs), false, 'Forbidden eval/new Function detected');

  // Verify every <button> in tools/sprite-forge/index.html is wired
  const buttons = [...html.matchAll(/<button\b([^>]*)>/g)].map((m) => m[1]);
  assert.ok(buttons.length >= 30);
  for (const attrs of buttons) {
    const hasData = /data-(?:sf-nav|sf-jump|prev-bg|prev-zoom)="[^"]+"/.test(attrs);
    const idMatch = attrs.match(/id="([^"]+)"/);
    const hasWiredId = idMatch ? allJs.includes(idMatch[1]) : false;
    assert.equal(
      hasData || hasWiredId,
      true,
      `Unwired button in tools/sprite-forge/index.html: <button ${attrs}>`
    );
  }

  // Verify no unguarded :hover rules in forge.css
  assert.equal(forgeCss.includes(':hover'), false, 'Unguarded :hover rule found in forge.css');
});
