# DEBUG DUNGEON

> **Every Error Has a Source. Every Source Has a Solution.**

- **Developer:** CONTZ104
- **Studio:** Starless Studio
- **Genre:** Endless Coding Roguelike RPG
- **Platform:** Website First (Desktop, Laptop, Tablet, Mobile Browser), Android APK Potential
- **Visual Style:** Dark Fantasy Pixel Art + Programming Terminal (Obsidian Black, Muted Gold, Mystic Purple)
- **Live Website:** https://contz104.github.io/debug-dungeon/
- **Internal Dev Tool (`tools/sprite-forge/`):** Internal asset-prep tool for Starless Studio (not exposed in the player-facing game UI)

---

## 1. Project Overview

**DEBUG DUNGEON** is an endless turn-based coding roguelike RPG where players descend an infinite dungeon and defeat themed monsters and bosses by solving programming challenges.

Players choose between two equally balanced coding modes:
1. **Apprentice Mode** — Scratch-inspired drag-and-drop visual block coding.
2. **Veteran Mode** — Python-style restricted code editor.

Both modes compile to the exact same shared program representation and run on the same safe restricted interpreter, guaranteeing identical challenges, monsters, combat rules, rewards, and floor progression.

This repository also includes **STARLESS SPRITE FORGE**, Starless Studio's original browser-based pixel-art asset creation, inspection, animation, palette, and export studio.

---

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Markup & App Shell | Semantic HTML5 + Web App Manifest (`manifest.webmanifest`) |
| Styling & Theme | Modular CSS3 with CSS Custom Properties (Mobile-First, Zero Frameworks) |
| Application Logic | Native JavaScript ES Modules (`type="module"`) |
| Data & Schemas | Structured JSON & JSON Schema (`draft-2020-12`) |
| Rendering | HTML5 Canvas 2D (`imageSmoothingEnabled = false`) + DOM |
| Sprite Forge Persistence | Browser `IndexedDB` (`starless-sprite-forge-db`) with content-hash image deduplication |
| Automated Testing | Built-in Node.js test runner (`node --test`) |

No external JavaScript frameworks, bundlers, or backend services (such as Firebase) are required.

---

## 3. Project Structure

```text
projectDD/
├── index.html                   # Phase 01 foundation verification shell
├── manifest.webmanifest         # PWA / Android WebView readiness manifest
├── README.md                    # Project overview, setup, Sprite Forge guide & conventions
├── THIRD_PARTY_NOTICES.md       # License verification & attribution policy
├── docs/
│   ├── ARCHITECTURE.md          # Core system architecture & module contracts
│   └── SPRITE_FORGE_ARCHITECTURE.md  # Sprite metadata schema & asset pipeline spec
├── css/
│   ├── main.css                 # Dark Fantasy Pixel Art tokens & reusable UI primitives
│   ├── menu.css                 # App shell, header, terminal bar, layout preview & cards
│   ├── combat.css               # Turn-based combat arena layout primitives
│   ├── editor.css               # Shared Veteran syntax & Apprentice block tokens
│   ├── sprite-forge.css         # Pixel-perfect canvas & checkerboard viewport styles
│   └── responsive.css           # Mobile-first breakpoints & hover-pointer guards
├── js/
│   ├── main.js                  # Application bootstrapper
│   ├── core/                    # config.js, eventBus.js, stateManager.js, pixelRenderer.js
│   ├── ui/                      # screenManager.js, toast.js
│   ├── sprite-forge/            # Shared metadata schema & validation module
│   └── (combat, coding-engine, visual-editor, monsters, rewards, inventory, dungeon, progression, save-system)
├── data/
│   └── animations/              # sprite-metadata.schema.json
├── assets/                      # Organized original sprites, sheets, palettes, UI & audio
├── tools/
│   └── sprite-forge/            # Standalone STARLESS SPRITE FORGE (Phase 02)
│       ├── index.html
│       ├── README.md
│       ├── css/forge.css
│       ├── data/presets.json
│       └── js/
│           ├── sprite-forge.js
│           ├── storage-manager.js
│           ├── image-processor.js
│           ├── asset-library.js
│           ├── character-workspace.js
│           ├── animation-editor.js
│           ├── sprite-preview.js
│           ├── palette-manager.js
│           └── export-manager.js
└── tests/
    ├── phase01.test.mjs
    └── phase02.test.mjs
```

---

## 4. How to Run Locally

Because DEBUG DUNGEON uses native ES Modules (`type="module"`), serve the repository root over HTTP:

```bash
# Option A: Python 3 (built-in)
python -m http.server 8080

# Option B: Node.js npx serve
npx serve . -l 8080
```

- Main Foundation Shell: `http://localhost:8080/`
- **STARLESS SPRITE FORGE:** `http://localhost:8080/tools/sprite-forge/index.html`

### Running Automated Tests

```bash
node --test tests/phase01.test.mjs tests/phase02.test.mjs tests/phase03.test.mjs tests/phase04.test.mjs tests/phase05.test.mjs tests/phase06.test.mjs tests/phase07.test.mjs tests/phase08.test.mjs tests/phase09.test.mjs tests/phase10.test.mjs tests/phase11.test.mjs tests/phase12.test.mjs tests/phase13.test.mjs tests/phase14.test.mjs
```

---

## 5. STARLESS SPRITE FORGE — Internal Developer Tool (Phase 02)

> **Architectural Boundary:** STARLESS SPRITE FORGE inside this repository is an **internal development tool** for Starless Studio (CONTZ104) to prepare pixel-art assets for DEBUG DUNGEON. It is **not** a player-facing feature and is intentionally excluded from the Main Menu, Settings, Codex, Credits, and gameplay screens. A more advanced standalone version is planned as a separate future project after DEBUG DUNGEON is completed.

### How Developers Access It
- **Local:** Start a local HTTP server (`python -m http.server 8080`) and open `http://localhost:8080/tools/sprite-forge/index.html`.
- For quick testing, click **Load Sample Sprites** in the top bar to populate IndexedDB with original Starless Studio placeholder PNGs (*Dungeon Adventurer* and *Syntax Slime*), a sample character, and 2 sample animations.

### How to Import & Process Sprites (Asset Library)
1. Open **2. Asset Library**.
2. Choose one of the 10 asset categories (`Player Characters`, `NPCs`, `Normal Monsters`, `Elite Monsters`, `Bosses`, `Items`, `Weapons`, `Armor`, `Visual Effects`, `Environment`).
3. Click **+ Import PNG(s)** to upload one or multiple PNG files. Files are validated using PNG binary signature bytes and deduplicated in IndexedDB by content hash.
4. Use the search bar and category filter to locate sprites, click **Inspect** to view dimensions, transparency, color count, and center alignment, edit metadata, or delete with inline confirmation.
5. In the **Non-Destructive Pixel Processing** panel, enter a target width/height for **Preview Nearest Resize** or pixels for **Preview +Pad (px)**. Inspect the **Before vs. After** canvases before choosing **Save As New Asset**, **Replace Original**, or **Discard Preview**.

### How to Manage Characters (Character Workspace)
1. Open **3. Characters** and click **+ New Character**.
2. Edit Name, Description, Category, Sprite Width/Height, and Color Palette, then click **Save Character Metadata**.
3. Under **Directional Sprites**, upload PNGs directly or pick from the Asset Library for **Front**, **Back**, **Left**, and **Right**. Four diagonal slots (`Front-Left`, `Front-Right`, `Back-Left`, `Back-Right`) are pre-structured in the data model for future expansion.
4. Attach or detach animations under **Animation Collection**.

### How to Create Animations (Animation Editor)
1. Open **4. Animations**, pick one of the 9 animation types (`Idle`, `Walk`, `Run`, `Attack`, `Hurt`, `Defend`, `Death`, `Cast`, `Special`), enter a name, and click **+ Add Animation**.
2. Import multiple PNG frames via **+ Import PNG Frames** or append sprites via **+ Add Frame from Library**.
3. Reorder frames (`◀` / `▶`), delete frames (`×`), adjust **FPS** (`1–30`), select **Loop** or **One-Shot**, and click **Save Settings**.
4. Use **Play**, **Pause**, **Stop**, **◀ Prev**, and **Next ▶** to inspect crisp nearest-neighbor playback on the HTML5 Canvas.

### How to Preview Sprites & Sheets (Sprite Preview Studio)
1. Open **5. Preview Studio** and toggle between **Animation Preview** and **Single Sprite**.
2. Switch backgrounds (**Transparent**, **Dark**, **Light**), integer nearest-neighbor zoom (**2x–12x**), playback speed (**0.25x–2.0x**), frame scrubber, and **Sprite Sheet Grid Preview** columns.

### How to Manage Palettes (Palette Manager)
1. Open **6. Palettes**.
2. Select any imported sprite and click **Extract Palette from Sprite** to pull unique HEX swatches automatically, or enter a name and click **+ New Palette**.
3. Click **Copy** on any swatch to copy its HEX code, add/remove colors, rename or delete palettes, and click **Associate with Asset** to bind a palette to a sprite.

### How to Export Assets (Export Manager)
1. Open **7. Export Manager**.
2. Preview the assembled sprite sheet and live JSON animation metadata (`assetId`, `assetName`, `frameWidth`, `frameHeight`, `frameCount`, `fps`, `loop`, `direction`, `sheetLayout`, `frameOrder`).
3. Download real files via **Download PNG Frame**, **Download Library Grid Sheet**, **Download Anim Strip PNG**, **Download Grid Sheet PNG**, **Download All Frames PNG**, or **Download JSON Metadata**.

### Current Limitations (Phase 02)
- IndexedDB storage is local to the current browser profile and origin (clearing browser site data clears local assets).
- Animated GIF binary encoding, indexed-PNG quantization, pixel-by-pixel drawing tools, and optional external AI generation workflows are intentionally deferred.
- Diagonal character direction slots are schema-ready in IndexedDB but inactive in the UI until future expansion.

### Future Sprite Forge Features
- Direct pixel canvas editor & palette-swap color remapping.
- Animated GIF preview export & ZIP project backup/import.
- Diagonal 8-way direction activation and optional external AI pipeline integration.

---

## 6. Development Conventions

- **Modular ES Modules Only:** No global variable pollution; communicate cleanly across isolated modules.
- **Configuration vs. Logic Separation:** Keep constants, tokens, and schemas inside `js/core/config.js`, `data/`, and `tools/sprite-forge/data/presets.json`.
- **Zero Unsafe Evaluation:** Never use `eval()` or `new Function()`.
- **Coding Mode Fairness:** Apprentice and Veteran modes must share identical gameplay balance and compile to the same program representation.
- **Mobile-First & Touch-Friendly:** Enforce `>= 44px` touch targets, avoid hover-only controls, prevent horizontal overflow, and preserve crisp `image-rendering: pixelated` scaling.
- **Originality & Licensing:** All code and assets are original unless explicitly documented in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

---

## 7. Planned Game Systems & Phase Status

- **Phase 01 — Project Foundation:** Complete.
- **Phase 02 — STARLESS SPRITE FORGE Foundation:** Complete.
- **Phase 03 — Main Game Foundation & Navigation:** Complete.
- **Phase 04 — Coding Challenge Engine Foundation:** Complete.
- **Phase 05 — Turn-Based Combat System Foundation:** Complete.
- **Phase 06 — Loot, Relics & Reward System:** Complete.
- **Phase 07 — Elite Enemies & Boss Battle System:** Complete.
- **Phase 08 — Endless Dungeon Generation & Progression:** Complete.
- **Phase 09 — Permanent Progression & Player Profile:** Complete.
- **Phase 10 — Inventory, Equipment & Item Management:** Complete.
- **Phase 11 — Skills, Abilities & Build System:** Complete.
- **Phase 12 — Apprentice & Veteran Coding Interface:** Complete.
- **Phase 13 — Game Content & Dungeon Expansion:** Complete.
- **Phase 14 — Save System, Statistics & Codex:** Complete.
- **Phase 15 — Audio, Visual Polish, Mobile Optimisation & New Player Onboarding:** Complete (v0.15.0 — Original Web Audio chiptune BGM across 8 contexts + 20 throttled SFX with autoplay gesture unlock & Mute toggle, VFX Manager with attack slashes, floating damage numbers, heal particles, skill runes, code success/failure flashes, enemy defeat dissolve, treasure/rare/relic/level-up/boss bursts, 9-step Interactive New Player Tutorial with spotlight + 8 one-time Contextual Hints persisted in Save System, Reduced Motion & keyboard accessibility, mobile touch & responsive optimization), awaiting developer confirmation before starting Phase 16.
- **Phase 16 — Next Phase:** Queued.
- **Phase 05 — Programming Engine & Veteran Mode:** Queued.
- **Phase 06 — Apprentice Mode & Visual Coding:** Queued.
- **Phase 07 — Monster & Challenge Database:** Queued.
- **Phase 08 — Roguelike Reward System:** Queued.
- **Phase 09 — Endless Dungeon System:** Queued.
- **Phase 10 — Save, Statistics & Polish:** Queued.
- **Phase 11 — Testing & Website Release:** Queued.

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) and [docs/SPRITE_FORGE_ARCHITECTURE.md](./docs/SPRITE_FORGE_ARCHITECTURE.md) for full technical specifications.
