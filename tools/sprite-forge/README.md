# STARLESS SPRITE FORGE — Developer Tool Directory

This directory is reserved for the standalone developer interface of **STARLESS SPRITE FORGE** (scheduled for **Phase 02**).

Keeping the tool entrypoint inside `tools/sprite-forge/` ensures that:
- Asset creation, pixel processing, preview playback, and sprite-sheet export remain decoupled from the player-facing game runtime (`index.html`).
- Lightweight reusable schema and processing ES modules live in `js/sprite-forge/`.
- Exported assets are organized consistently under `assets/` and `data/animations/`.

See [`docs/SPRITE_FORGE_ARCHITECTURE.md`](../../docs/SPRITE_FORGE_ARCHITECTURE.md) for the Phase 01 metadata specification and supported asset formats.
