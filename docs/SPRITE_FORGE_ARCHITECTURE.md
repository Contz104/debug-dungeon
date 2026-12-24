# STARLESS SPRITE FORGE — Architecture & Asset Specification

**Owner:** Starless Studio (CONTZ104)  
**Scope:** Phase 01 Preparation (Schema, Supported Formats, Organization Strategy)  
**Implementation Target:** Phase 02 — STARLESS SPRITE FORGE Foundation

---

## 1. Purpose & Separation Policy

**STARLESS SPRITE FORGE** is Starless Studio's original, lightweight pixel-art creation, inspection, processing, and animation export toolkit for **DEBUG DUNGEON**.

- **Runtime Separation:** Sprite Forge lives in `js/sprite-forge/` and `tools/sprite-forge/`. Production gameplay pages (`index.html`) only load exported lightweight PNG/JSON assets—never heavy authoring libraries.
- **No GPU / AI Dependency Required:** All core workflows operate locally in a standard browser using Canvas 2D and manual artwork import. Optional AI generation is deferred and never mandatory.
- **Strict Originality:** Built 100% independently by Starless Studio. No code, prompts, artwork, sample characters, or workflow definitions are copied from external sprite repositories.

---

## 2. Supported Asset Formats

| Pipeline Stage | Format | MIME / Extension | Usage |
|---|---|---|---|
| Manual Import | PNG / WebP | `.png`, `.webp` | Importing original character sheets, concepts, or individual frames |
| Frame Export | Transparent PNG | `.png` | Individual pixel-art frames with crisp nearest-neighbor scaling |
| Sheet Export | Sprite Sheet PNG | `.png` | Grid-assembled animation sheet consumed by the game runtime |
| Strip Export | Animation Strip PNG | `.png` | Single-row horizontal strip per animation state |
| Preview Export | Animated GIF | `.gif` | Shareable looping preview for review and documentation |
| Metadata Export | Structured JSON | `.json` | Engine-ready animation definitions validated by `sprite-metadata.schema.json` |

---

## 3. Sprite & Animation Metadata Format

Formal JSON Schema: [`data/animations/sprite-metadata.schema.json`](../data/animations/sprite-metadata.schema.json)  
Runtime Validator & Factory: [`js/sprite-forge/metadataSchema.js`](../js/sprite-forge/metadataSchema.js)

Every sprite asset metadata record defines:

| Field | Type | Description |
|---|---|---|
| `schemaVersion` | `integer` | Fixed at `1` for forward-compatible migrations |
| `assetId` | `string` | Unique lowercase kebab-case identifier (e.g. `monster-syntax-slime`) |
| `assetName` | `string` | Display name of the character, monster, boss, or asset |
| `category` | `enum` | `character-player`, `character-npc`, `monster-normal`, `monster-elite`, `monster-special`, `boss`, `item`, `skill`, `ui` |
| `filePath` | `string` | Relative repository path (e.g. `assets/spritesheets/monster-syntax-slime.png`) |
| `frameDimensions` | `{ width, height }` | Single frame pixel dimensions (8–512 integer pixels) |
| `paletteId` | `string \| null` | Optional reference to a saved palette in `assets/palettes/` |
| `animations` | `Array<AnimationDef>` | One or more animation sequences |

Each entry in `animations` requires:

| Field | Type | Description |
|---|---|---|
| `animationName` | `enum` | `idle`, `walk`, `run`, `attack`, `hurt`, `defend`, `death`, `cast`, `special` |
| `frameCount` | `integer` | Number of frames in the sequence (`1–64`) |
| `fps` | `integer` | Playback speed in frames per second (`1–60`) |
| `loop` | `boolean` | `true` for looping cycles (e.g. `idle`), `false` for one-shot states (e.g. `death`) |
| `direction` | `enum` | `front`, `back`, `left`, `right`, plus future 8-way diagonals (`front-left`, `front-right`, `back-left`, `back-right`) |
| `row` | `integer` | Optional zero-based row index in a sprite sheet |
| `stripPath` | `string \| null` | Optional standalone strip PNG path |

### Example Metadata Record

```json
{
  "schemaVersion": 1,
  "assetId": "player-adventurer",
  "assetName": "Dungeon Adventurer",
  "category": "character-player",
  "filePath": "assets/spritesheets/player-adventurer.png",
  "frameDimensions": { "width": 32, "height": 32 },
  "paletteId": "starless-obsidian-gold",
  "animations": [
    {
      "animationName": "idle",
      "frameCount": 4,
      "fps": 6,
      "loop": true,
      "direction": "front",
      "row": 0,
      "stripPath": null
    },
    {
      "animationName": "attack",
      "frameCount": 5,
      "fps": 12,
      "loop": false,
      "direction": "right",
      "row": 1,
      "stripPath": null
    }
  ]
}
```

---

## 4. Asset Organization Strategy

```text
assets/
├── characters/
│   ├── player/        # Player character source frames & sprites
│   └── npcs/          # Optional NPC sprites
├── monsters/
│   ├── normal/        # Standard floor monsters (e.g. Syntax Slime, Logic Goblin)
│   ├── elite/         # Enhanced elite variants
│   └── special/       # Event or special-mechanic monsters
├── bosses/            # Floor 10, 20, 30, 40, 50+ boss sprites
├── spritesheets/      # Exported runtime-ready grid sprite sheets
├── animations/        # Individual horizontal animation strips
├── palettes/          # Saved character & theme color palettes (JSON)
├── previews/          # Exported GIF / PNG review previews
├── items/             # Weapons, armor, accessories, consumables, relics
├── skills/            # Combat skill icons
├── dungeon/           # Pixel-art dungeon backdrops and floor tiles
├── ui/                # Pixel UI frames, cursors, emblems
└── audio/             # Original / verified-license SFX & music
```

Naming convention: `<category-prefix>-<kebab-name>[-<animation>][-<direction>].<ext>` (for example, `monster-syntax-slime-idle-front.png`).
