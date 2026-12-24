# DEBUG DUNGEON — Technical Architecture Documentation

**Studio:** Starless Studio  
**Developer:** CONTZ104  
**Document Scope:** Phase 01 Project Foundation & Modular Architecture Blueprint

---

## 1. Architectural Principles

1. **Zero-Build Native Web Stack:** Pure HTML5, modular CSS3, native JavaScript ES Modules (`type="module"`), and structured JSON data files. Runs on any modern desktop/mobile browser and wraps cleanly into an Android WebView / Capacitor APK without heavy runtime dependencies.
2. **Strict Modular Separation:** Core runtime, combat, coding engines, visual block editor, progression, save system, UI, and the developer-only **Starless Sprite Forge** live in isolated folders and communicate through the `EventBus` and `StateManager`.
3. **Coding Mode Fairness Parity:** Both **Apprentice Mode** (`js/visual-editor/`) and **Veteran Mode** (`js/coding-engine/`) must lower player input into the exact same Shared Program Representation (AST/IR) and execute on the exact same restricted interpreter.
4. **Safe Code Execution:** Unrestricted `eval()` and `new Function()` are strictly forbidden. Execution limits (`maxInstructions`, `maxLoopIterations`, `maxCallDepth`, `timeoutMs`) are centrally defined in `js/core/config.js`.
5. **Runtime vs. Tooling Separation:** `tools/sprite-forge/` and `js/sprite-forge/` remain isolated from production gameplay bundles so asset authoring never bloats the player runtime.

---

## 2. Directory Layout

```text
projectDD/
├── index.html                   # Application shell & Phase 01 Foundation Inspector
├── manifest.webmanifest         # PWA / Android WebView manifest
├── README.md                    # Developer quickstart & project overview
├── THIRD_PARTY_NOTICES.md       # License & attribution registry
├── docs/
│   ├── ARCHITECTURE.md               # This technical specification
│   └── SPRITE_FORGE_ARCHITECTURE.md  # Sprite Forge metadata schema & asset strategy
├── css/
│   ├── main.css                 # Dark Fantasy Pixel Art design tokens & UI primitives
│   ├── menu.css                 # App shell, header, nav, hero, cards, footer
│   ├── combat.css               # Combat arena & combatant bar layout primitives
│   ├── editor.css               # Shared Veteran syntax & Apprentice block tokens
│   ├── sprite-forge.css         # Pixel-perfect canvas & checkerboard viewport styles
│   └── responsive.css           # Mobile-first breakpoints & pointer/hover guards
├── js/
│   ├── main.js                  # Application bootstrapper
│   ├── core/
│   │   ├── config.js            # App metadata, design tokens, stats, sandbox limits
│   │   ├── eventBus.js          # Decoupled pub/sub event channel with bounded history
│   │   ├── stateManager.js      # Shallow-immutable reactive state store
│   │   └── pixelRenderer.js     # Nearest-neighbor integer-scale pixel matrix renderer
│   ├── ui/
│   │   ├── screenManager.js     # Accessible screen router with URL hash sync
│   │   └── toast.js             # ARIA-live toast notifications
│   ├── combat/                  # Phase 04 — Turn-based combat engine
│   ├── dungeon/                 # Phase 09 — Endless floor & boss progression
│   ├── monsters/                # Phase 07 — Monster models & attack patterns
│   ├── rewards/                 # Phase 08 — Randomized unique reward generator
│   ├── inventory/               # Phase 08 — Equipment, skills, consumables, relics
│   ├── coding-engine/           # Phase 05 — Parser, shared IR, safe interpreter, validator
│   ├── visual-editor/           # Phase 06 — Scratch-inspired drag-and-drop block workspace
│   ├── progression/             # Phase 10 — Statistics, Codex, achievements
│   ├── save-system/             # Phase 10 — Versioned LocalStorage / IndexedDB persistence
│   └── sprite-forge/            # Phase 01 schema prep (index.js, metadataSchema.js) -> Phase 02
├── data/                        # Structured JSON definitions (including animations/sprite-metadata.schema.json)
├── assets/                      # Organized original sprites, palettes, sheets, UI, audio
├── tools/sprite-forge/          # Standalone developer entry point for Starless Sprite Forge (Phase 02)
└── tests/                       # Automated Node.js unit & invariant tests
```

---

## 3. Core Foundation Modules (Phase 01)

### `js/core/config.js`
Exports frozen domain constants:
- `APP_META`: Title, studio, developer, tagline, version, save schema version.
- `DESIGN_TOKENS`: Canonical Obsidian Black, Muted Gold, Mystic Purple, semantic, and rarity tokens.
- `CODING_MODES`: `apprentice` and `veteran`.
- `BASE_CHARACTER_STATS`: Starting adventurer baseline (`HP: 100`, `Attack: 10`, `Defense: 5`, `Crit: 5%`, `Basic Weapon`, `Basic Attack`).
- `EXECUTION_LIMITS`: Hard security guardrails (`maxInstructions: 2000`, `maxLoopIterations: 500`, `maxCallDepth: 32`, `timeoutMs: 1000`).
- `ROADMAP_PHASES` & `resolveViewportCategory(width)`: Responsive breakpoint classification (`mobile`, `tablet`, `laptop`, `desktop`).

### `js/core/eventBus.js`
Provides `on(event, fn)`, `once(event, fn)`, `off(event, fn)`, `emit(event, payload)`, `getHistory()`, and `clear()`. Decouples UI events from gameplay engines and maintains a bounded diagnostic ring buffer.

### `js/core/stateManager.js`
Provides `getState()`, `patch(partial, reason)`, `subscribe(listener)`, and `reset(reason)`. Deep-clones snapshots to prevent accidental mutation leaks and emits `state:changed` events on the `EventBus`.

### `js/core/pixelRenderer.js`
Provides `renderPixelMatrix(canvas, matrix, palette, scale)` with `ctx.imageSmoothingEnabled = false` and integer scaling, establishing crisp nearest-neighbor pixel rendering ahead of Phase 02 (Starless Sprite Forge).

### `js/ui/screenManager.js`
Manages single-page multi-screen transitions, toggles `.dd-screen--active`, updates `aria-hidden` and `aria-current="page"`, and synchronizes URL hash state (`#overview`, `#design-system`, `#architecture`).

---

## 4. Shared Coding Execution Pipeline (Target Phases 05–06)

```text
Apprentice Visual Blocks ──┐
                           ├──► Shared Program Representation (JSON AST)
Veteran Python-Style Code ─┘              │
                                          ▼
                            Restricted Safe Interpreter
                      (Instruction, Loop, Recursion & Time Limits)
                                          │
                                          ▼
                                 Test Case Validator
                                          │
                                          ▼
                              Turn-Based Combat Engine
```

---

## 5. Responsive & Mobile / Android APK Readiness

- **Mobile-First CSS:** Base rules target narrow mobile screens (`< 640px`), scaling up cleanly at `640px` (tablet), `1024px` (laptop), and `1280px` (desktop).
- **Touch Targets:** Interactive controls enforce `--dd-touch-min: 44px` and `touch-action: manipulation`.
- **No Hover-Only Dependencies:** Hover effects are wrapped inside `@media (hover: hover) and (pointer: fine)`.
- **Safe Area Insets:** `env(safe-area-inset-*)` padding prevents notch/navigation bar clipping inside Android APK WebViews.
- **Pixel Fidelity:** `.pixel-art` and `.pixel-canvas` enforce `image-rendering: pixelated; image-rendering: crisp-edges;`.
