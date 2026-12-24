# DEBUG DUNGEON

> **Every Error Has a Source. Every Source Has a Solution.**

- **Developer:** CONTZ104
- **Studio:** Starless Studio
- **Genre:** Endless Coding Roguelike RPG
- **Platform:** Website First (Desktop, Laptop, Tablet, Mobile Browser), Android APK Potential
- **Visual Style:** Dark Fantasy Pixel Art + Programming Terminal (Obsidian Black, Muted Gold, Mystic Purple)

---

## 1. Project Overview

**DEBUG DUNGEON** is an endless turn-based coding roguelike RPG where players descend an infinite dungeon and defeat themed monsters and bosses by solving programming challenges.

Players choose between two equally balanced coding modes:
1. **Apprentice Mode** — Scratch-inspired drag-and-drop visual block coding.
2. **Veteran Mode** — Python-style restricted code editor.

Both modes compile to the exact same shared program representation and run on the same safe restricted interpreter, guaranteeing identical challenges, monsters, combat rules, rewards, and floor progression.

This repository also includes **STARLESS SPRITE FORGE**, an original lightweight pixel-art asset pipeline built specifically for Starless Studio.

---

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Markup & App Shell | Semantic HTML5 + Web App Manifest (`manifest.webmanifest`) |
| Styling & Theme | Modular CSS3 with CSS Custom Properties (Mobile-First, Zero Frameworks) |
| Application Logic | Native JavaScript ES Modules (`type="module"`) |
| Data & Schemas | Structured JSON & JSON Schema (`draft-2020-12`) |
| Rendering | HTML5 Canvas 2D (`imageSmoothingEnabled = false`) + DOM |
| Persistence (Phase 10) | Versioned `LocalStorage` (with `IndexedDB` optional for structured assets) |
| Automated Testing | Built-in Node.js test runner (`node --test`) |

No external JavaScript frameworks, bundlers, or backend services (such as Firebase) are required.

---

## 3. Project Structure

```text
projectDD/
├── index.html                   # Temporary Phase 01 foundation verification shell
├── manifest.webmanifest         # PWA / Android WebView readiness manifest
├── README.md                    # Project overview, setup & conventions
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
│   ├── sprite-forge/            # index.js, metadataSchema.js (Phase 01 prep -> Phase 02)
│   ├── combat/                  # Reserved for Phase 04
│   ├── coding-engine/           # Reserved for Phase 05
│   ├── visual-editor/           # Reserved for Phase 06
│   ├── monsters/                # Reserved for Phase 07
│   ├── rewards/                 # Reserved for Phase 08
│   ├── inventory/               # Reserved for Phase 08
│   ├── dungeon/                 # Reserved for Phase 09
│   ├── progression/             # Reserved for Phase 10
│   └── save-system/             # Reserved for Phase 10
├── data/
│   ├── animations/              # sprite-metadata.schema.json
│   ├── challenges/              # Reserved for Phase 07
│   ├── monsters/                # Reserved for Phase 07
│   ├── items/                   # Reserved for Phase 08
│   ├── skills/                  # Reserved for Phase 08
│   └── bosses/                  # Reserved for Phase 09
├── assets/                      # Organized original sprites, sheets, palettes, UI & audio
├── tools/sprite-forge/          # Standalone developer tool directory (Phase 02)
└── tests/                       # Automated Node.js unit & HTTP verification tests
```

---

## 4. How to Run Locally

Because DEBUG DUNGEON uses native ES Modules (`type="module"`), serve the directory over HTTP rather than opening `file://` directly:

```bash
# Option A: Python 3 (built-in)
python -m http.server 8080

# Option B: Node.js npx serve
npx serve . -l 8080
```

Then open `http://localhost:8080/` in a desktop or mobile browser.

### Running Automated Tests

```bash
node --test tests/phase01.test.mjs
```

---

## 5. Development Conventions

- **Modular ES Modules Only:** No global variable pollution; communicate across systems via `EventBus` and `StateManager`.
- **Configuration vs. Logic Separation:** Keep constants, stats, tokens, and security limits inside `js/core/config.js` and structured JSON under `data/`.
- **Zero Unsafe Evaluation:** Never use `eval()` or `new Function()` for player code; all player programs run inside a custom restricted interpreter with instruction, loop, recursion, and timeout caps.
- **Coding Mode Fairness:** Apprentice and Veteran modes must always lower to the same shared program representation and share identical gameplay balance.
- **Mobile-First & Touch-Friendly:** Enforce `>= 44px` touch targets, avoid hover-only controls, prevent horizontal overflow, and preserve crisp `image-rendering: pixelated` scaling.
- **Originality & Licensing:** Default policy is original code and original artwork. Any external asset or font must be verified and recorded in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
- **Honest Incremental Delivery:** Complete phases strictly in roadmap order; never build fake non-functional gameplay buttons.

---

## 6. Planned Game Systems

1. **STARLESS SPRITE FORGE** (Phase 02) — Original pixel-art import, preview studio, animation playback, sprite-sheet assembly, and export pipeline.
2. **Main Menu & Character System** (Phase 03) — Base adventurer stats (`100 HP`, `10 ATK`, `5 DEF`, `5% CRIT`) and Apprentice vs. Veteran mode selection.
3. **Turn-Based Combat Engine** (Phase 04) — Player/monster turn cycle, HP/ATK/DEF math, combat log, victory and defeat resolution.
4. **Programming Engine & Veteran Mode** (Phase 05) — Restricted Python-style parser, safe custom interpreter, syntax-highlighted editor, and test-case validator.
5. **Apprentice Mode & Visual Coding** (Phase 06) — Scratch-inspired drag-and-drop block workspace connected to the shared interpreter.
6. **Monster & Challenge Database** (Phase 07) — Themed monsters, floor-tiered challenges, controlled procedural variations, and original pixel sprites.
7. **Roguelike Reward & Inventory System** (Phase 08) — 3–4 unique randomized reward choices, 5 rarity tiers, equipment, consumables, skills, and relics.
8. **Endless Dungeon & Boss System** (Phase 09) — Infinite floor scaling, bosses every 10 floors, permadeath run reset, and Run Summary.
9. **Save, Statistics, Codex & Audio Polish** (Phase 10) — Versioned `LocalStorage` persistence, lifetime records, achievements, Codex, settings, and original audio.
10. **Full QA & Website Release** (Phase 11) — Cross-mode fairness testing, mobile/desktop QA, asset optimization, and production verification.

---

## 7. Current Phase Status

- **Phase 01 — Project Foundation:** Complete (v0.1.0), awaiting developer confirmation before starting Phase 02.
- **Detailed Architecture Docs:** [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) and [docs/SPRITE_FORGE_ARCHITECTURE.md](./docs/SPRITE_FORGE_ARCHITECTURE.md).
