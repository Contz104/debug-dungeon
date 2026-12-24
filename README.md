# DEBUG DUNGEON

> **Every Error Has a Source. Every Source Has a Solution.**

- **Developer:** CONTZ104
- **Studio:** Starless Studio
- **Genre:** Endless Programming Roguelike RPG
- **Platform:** Website First (Desktop, Laptop, Tablet, Mobile Browser) with Android APK Packaging Readiness
- **Technology:** HTML5, CSS3, Vanilla JavaScript (ES Modules), JSON
- **Visual Style:** Dark Fantasy Pixel Art (Obsidian Black, Muted Gold, Mystic Purple)

---

## Project Overview

DEBUG DUNGEON is an endless turn-based programming roguelike RPG. Players descend through an endless dungeon solving programming challenges to execute combat actions against themed monsters and bosses using either:

1. **Apprentice Mode** — Scratch-inspired visual block coding.
2. **Veteran Mode** — Python-style restricted code editor.

Both modes compile to the same internal program representation, run on the same safe restricted interpreter, and obey strict fairness parity rules (identical challenges, monsters, combat math, rewards, and floor scaling).

The repository also hosts **STARLESS SPRITE FORGE**, an original lightweight developer asset pipeline for creating, inspecting, processing, and exporting pixel-art sprites and animations.

---

## Current Development Status

- **Phase 01 — Project Foundation:** Complete (awaiting developer confirmation before Phase 02).
- **Phases 02–11:** Queued per Master GDD roadmap.

---

## Running Locally

Because DEBUG DUNGEON uses native JavaScript ES Modules (`type="module"`), serve the workspace through any local HTTP server:

```bash
# Using Python 3
python -m http.server 8080
```

Then open `http://localhost:8080/` in your browser.

---

## Running Tests

```bash
node --test tests/phase01.test.mjs
```

---

## Project Structure

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for the complete technical architecture, module contracts, design tokens, and security model.

---

## Licensing & Originality

All source code and pixel-art assets in DEBUG DUNGEON and STARLESS SPRITE FORGE are original works by Starless Studio (CONTZ104). Any external fonts or future approved third-party dependencies are documented in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
