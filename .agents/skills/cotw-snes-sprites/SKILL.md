---
name: cotw-snes-sprites
description: >-
  Use this skill when adding or editing Style 02 16-bit SNES pixel sprites,
  biome palettes, procedural fallback canvases, regenerating blenderAtlasData.ts
  or titleArtData.ts, or updating CanvasRenderer entity/companion/tile drawing.
---

# SNES 16-Bit Sprite Atlas & Canvas Rendering Workflow

The game uses **Style 02: 16-Bit SNES Golden Age RPG** visuals: crisp `64×64` pixel art built by `scripts/build_snes_art_atlas.py` + `scripts/snes_shader.py` (hybrid direct Style 02 reference extraction + `PixelSurface64` volumetric heightmap/normal/Bayer-dithered/ink-lined synthesis), packed into `src/render/blenderAtlasData.ts` (`BLENDER_ATLAS_TILE_SIZE = 64`, 164 keys) alongside `src/render/titleArtData.ts`.

## 1. Visual Art Direction (Style 02)

- Sprite grid: `64×64` RGBA (`TILE_SIZE = 64`).
- Crisp dark warm plum-charcoal outline (`OUTLINE_RGB = [32, 22, 36]` / `#201624`), warm top-left key lighting, 5-step hue-shifted SNES color ramps (`RAMPS` in `scripts/snes_shader.py`), and ordered Bayer dithering.
- Biome floor tiles support 4 variants (`_0.._3`) plus carved Celtic knotwork floor inlays (`_rune`).

## 2. Three-Place Sync Checklist for Any New Sprite Key

Never add a sprite key in only one place; `tests/sprites.test.ts` enforces full coverage:

1. **SNES Builder (`scripts/build_snes_art_atlas.py`)**: Add `64×64` sprite generation or clean extraction producing `Image.Image` in `RGBA` mode.
2. **Fallback Keys & Canvas (`src/render/`)**:
   - Characters/monsters/companions: register key in `CHARACTER_SPRITE_KEYS` and draw fallback in `buildCharacterSprites()` (`src/render/characters.ts`).
   - Items/gold: register key in `ITEM_SPRITE_KEYS` and draw fallback in `buildItemSprites()` (`src/render/itemsArt.ts`).
   - Tiles: add key to `buildTileSprites()` (`src/render/tiles.ts`).
3. **Data Reference (`src/game/data/`)**: Assign `spriteKey` in `ARCHETYPE_PRESETS`, `MONSTER_TEMPLATES`, or `ITEM_TEMPLATES`.

## 3. Regenerating the WebP Atlas & Title Art

- **Never hand-edit `src/render/blenderAtlasData.ts` or `src/render/titleArtData.ts`** (`BLENDER_ATLAS_*` symbol names are retained for backwards compatibility).
- Always run with the `geo` conda environment:
  ```bash
  conda run --no-capture-output -n geo python scripts/build_snes_art_atlas.py
  ```
- Ignore legacy scripts (`scripts/generate_snes_atlas.py`, `scripts/render_blender_assets.py`, `scripts/pack_atlas.py`).

## 4. Canvas Rendering Notes (`src/render/canvasRenderer.ts`)

- Inspect functions via `grep -n` rather than reading all 1,225 lines.
- `hitCanvas` is `64×64` (match sprite atlas size).
- Dungeon walls autotile against `#181421` exterior void (`hasOpenNeighbor8`), regular actors render bottom-anchored at `1.20×` (`1.42×` for bosses, `1.14×` for village cottages/trees), and 4-way ambient occlusion + rising torch embers frame open rooms.
- Companion visibility gate: only render when `comp?.active && comp.koTurns <= 0 && comp.bountyCourierTurns <= 0 && !comp.grindExpedition`.

## 5. Verification

```bash
npx vitest run tests/sprites.test.ts && npm run typecheck && npm run build
```
