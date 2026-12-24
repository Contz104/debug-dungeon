# STARLESS SPRITE FORGE — Developer Asset Studio

**Owner:** Starless Studio (CONTZ104)  
**Phase:** 02 — STARLESS SPRITE FORGE Foundation  
**Live Tool URL:** https://contz104.github.io/debug-dungeon/tools/sprite-forge/

---

## Overview

**STARLESS SPRITE FORGE** is Starless Studio's original, lightweight, browser-based pixel-art asset pipeline built for **DEBUG DUNGEON**. It stays strictly isolated from the player-facing game runtime (`../../index.html`) while reusing Starless Studio's Dark Fantasy Pixel Art design tokens.

### Sections
1. **Dashboard Overview:** Live counts for Total Assets, Total Characters, Total Animations, Total Sprite Sheets, deduplicated IndexedDB storage telemetry, and Recently Imported Assets.
2. **Asset Library & Image Processor:** Import PNGs (validated via PNG signature bytes), organize across 10 categories, search/filter, inspect dimensions/transparency/color count/alignment, preview non-destructive nearest-neighbor resizing or transparent padding before saving, and delete with confirmation.
3. **Character Workspace:** Create and edit character metadata (ID, Name, Description, Category, Width, Height, Palette), assign **Front / Back / Left / Right** PNG sprites (import or pick from Asset Library), reserve future diagonal slots, and link animations.
4. **Animation Editor:** Create animations across 9 types (`Idle`, `Walk`, `Run`, `Attack`, `Hurt`, `Defend`, `Death`, `Cast`, `Special`), import multiple PNG frames or add from library, reorder/delete frames, adjust FPS and Loop/One-Shot, and play back on crisp nearest-neighbor Canvas.
5. **Sprite Preview Studio:** Preview single sprites or animations on Transparent (checker), Dark, or Light backgrounds with 2x–12x integer nearest-neighbor zoom (`imageSmoothingEnabled = false`), playback speed controls (`0.25x`–`2.0x`), frame scrubber, and Sprite Sheet Grid Preview.
6. **Palette Manager:** Extract HEX palettes from imported sprites, copy HEX values with one click, build custom palettes, rename/delete palettes, and associate palettes with library assets.
7. **Export Manager:** Real downloadable Individual PNG frames, Batch Animation Frames PNG, Animation Strip PNG, Grid Sprite Sheet PNG, Library Grid Sheet PNG, and Engine-Ready JSON Animation Metadata.

## Local Access
Serve the repository root over HTTP (`python -m http.server 8080`) and open:
`http://localhost:8080/tools/sprite-forge/index.html`

Click **Load Sample Sprites** in the top bar to test all workflows immediately using Starless Studio's original Adventurer and Syntax Slime placeholder PNGs.
