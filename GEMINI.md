---
description: Core workspace rules and token-saving navigation for Castle of the Winds Reborn.
---

# Castle of the Winds: Reborn — Workspace Rules

Standalone TypeScript + Vite single-file browser Norse roguelike (**Style 02: 16-Bit SNES Golden Age RPG**) compiling into root `index.html` with zero external asset references.

## Token-Saving Workflow (Read First in Fresh Sessions)

1. **Read `REPO_SUMMARY.md` first** before running directory scans or broad greps; it indexes every module, line count, domain type, `GameEngine` line anchor, balance formula, and pitfall.
2. **Never full-read large files** (`src/game/engine.ts` ~2,657L, `src/render/canvasRenderer.ts` ~1,225L, `src/ui/app.ts` ~1,038L, `src/game/data/items.ts` ~1,034L, `src/ui/inventorySheet.ts` ~877L, `src/styles.css` ~36KB). Use `grep -n` first, then `read_file` with targeted `StartLine`/`EndLine` ranges.
3. **Skip reading `src/render/blenderAtlasData.ts`** (~661L) and `src/render/titleArtData.ts` (huge base64 WebP strings) unless checking `BLENDER_ATLAS_COORDS` keys via `grep`.
4. **Activate the relevant skill under `.agents/skills/`** when working in that area:
   - `cotw-content-and-balance`: items, monsters, spells, economy, combat formulas, bounties, auto-grind, or `GameState` schema.
   - `cotw-snes-sprites`: SNES `64×64` sprites, fallback canvases, `build_snes_art_atlas.py`, biomes, or `CanvasRenderer`.
   - `cotw-ui-and-release`: modals, HUD, controls, CSS, Web Audio, standalone build verification, or updating `REPO_SUMMARY.md`.

## Non-Negotiable Project Invariants

- **Single-File Build**: Never edit root `index.html` or `dist/` directly. `npm run build` compiles `src/index.html` via `vite-plugin-singlefile` and `scripts/copy-dist.mjs` copies it to root `index.html` with `0 external asset references`.
- **Sprite Atlas Sync**: Never hand-edit `src/render/blenderAtlasData.ts` or `src/render/titleArtData.ts`. Regenerate via `conda run --no-capture-output -n geo python scripts/build_snes_art_atlas.py` and keep `CHARACTER_SPRITE_KEYS` / `ITEM_SPRITE_KEYS` synchronized (`tests/sprites.test.ts`).
- **Save Backwards Compatibility**: Any new field on `GameState`, `PlayerState`, `CompanionState`, or `LevelState` must be defaulted in `migrateGameState()` (`src/game/storage.ts`). Keep internal `effectId` strings `zap_frost`, `zap_fire`, and `zap_lightning` unchanged for old saves.
- **Terminology**: Zero user-facing `"zap"` or `"zaps"` strings in `src/ui/` or player-visible logs; use `"Channel"` or `"runic bolts"`.
- **Python Environment**: Always run Python scripts via `conda run --no-capture-output -n geo python <args>`.

## Verification Gate & Summary Maintenance

- After code changes, run:
  `npm run typecheck && npm test && npm run build`
  (plus `grep -rni "zap" src/ui/ || true` when touching UI or copy).
- Keep `REPO_SUMMARY.md` current whenever adding/removing files, changing `GameEngine` / `ModalKind` / schema types, altering combat/economy formulas, or changing test counts.
