# Castle of the Winds: Reborn — Repository Summary

On-demand architecture & symbol index for fast, low-token agentic development. Read this once at session start, then `grep -n` + read targeted line ranges.

## 1. Stack, Commands & Standalone Release Pipeline

- **Stack**: TypeScript 5.8 (`strict`), Vite 6 (`vite-plugin-singlefile`), Vitest 3 (`environment: 'node'`), Web Canvas 2D + Web Audio API, Python (`Pillow`) offline SNES atlas builder.
- **Commands**:
  - `npm run dev` — Vite dev server (root `src/`)
  - `npm run typecheck` — `tsc --noEmit`
  - `npm test` — `vitest run` (5 files, 22 tests)
  - `npm run build` — `vite build && node scripts/copy-dist.mjs` (bundles `dist/index.html`, verifies 0 `<script src=` / `<link rel="stylesheet" href=`, copies to root `index.html` ~861 KB)
  - `conda run --no-capture-output -n geo python scripts/build_snes_art_atlas.py` — rebuilds `src/render/blenderAtlasData.ts` (167 WebP `64×64` sprites); delegates/preserves Blender 3D `src/render/titleArtData.ts`
  - `/Applications/Blender.app/Contents/MacOS/Blender -b --python scripts/render_blender_title.py && conda run --no-capture-output -n geo python scripts/pack_title_art.py` — renders & packs Blender 3D title citadel, forged REBORN crest, and 10-frame dwarf Huskarl slash sheet into `src/render/titleArtData.ts`

## 2. File Map (Line Counts & Targeted-Read Flags)

Files marked **[BIG]** (`>500L`) should be searched with `grep -n` and read by line slice only.

| File | Lines | Role |
| :--- | ---: | :--- |
| `src/main.ts` | 6 | Entry point mounting `GameApp` |
| `src/index.html` | 15 | App HTML shell bundled by Vite |
| `src/styles.css` | 2,037 | **[BIG]** Style 02 midnight-indigo & gold theme, modals, Saga UI cards, Blender title intro, mobile HUD |
| `src/game/types.ts` | 576 | Core types (`GameState`, `PlayerState`, `CompanionState`, `BoonId`, `RuneId`, `RunewordId`, `EquipSlot`) |
| `src/game/engine.ts` | 3,479 | **[BIG]** `GameEngine` state machine, Boons, Runewords, chemistry, Bargains, combat, AI, shops |
| `src/game/combat.ts` | 181 | `hasLegendaryPower`, `hasBoon`, `hasRuneword`, `getDerivedStats`, `applyDamageMitigation` |
| `src/game/inventory.ts` | 569 | Flat slot bag (`20 + 2/Lv`), compare/upgrade scoring, curse/ID helpers, salvage |
| `src/game/dungeon.ts` | 664 | `generateVillage`, `spawnMonsterFromTemplate`, `promoteMonsterElite`, `generateDungeonFloor` |
| `src/game/fov.ts` | 141 | Shadowcasting field of view |
| `src/game/pathfinding.ts` | 266 | A* pathfinding & auto-explore target selection |
| `src/game/rng.ts` | 52 | Seeded `Rng` helper |
| `src/game/storage.ts` | 331 | `localStorage` slots/Ironman/Hall of Heroes/settings, `migrateGameState`, JSON import/export |
| `src/game/data/biomes.ts` | 118 | `BIOMES`, `getBiomeForDepth` (6 biomes, 5-floor dungeon tiers) |
| `src/game/data/items.ts` | 1,034 | **[BIG]** 65 `ITEM_TEMPLATES`, rarity affixes, legendary powers, shop/loot tables |
| `src/game/data/monsters.ts` | 604 | 23 `MONSTER_TEMPLATES` including biome bosses + loot dwarf |
| `src/game/data/presets.ts` | 87 | 4 `ARCHETYPE_PRESETS`, `NORSE_NAMES` |
| `src/game/data/saga.ts` | 367 | 16 `BOONS` (12 god + 4 Duo), 6 `RUNE_DEFS`, 6 `RUNEWORDS`, 4 `VILLAGE_UPGRADES`, 5 `BARGAIN_EVENTS` |
| `src/game/data/spells.ts` | 228 | 16 `SPELLS` across 5 schools |
| `src/render/sprites.ts` | 75 | `getSpriteAtlas`, `onSpriteAtlasReady` (overlays `BLENDER_ATLAS_*` onto procedural fallback) |
| `src/render/blenderAtlasData.ts` | 673 | **[NEVER FULL-READ]** Generated `64×64` WebP data URL (`BLENDER_ATLAS_TILE_SIZE = 64`, 167 keys) |
| `src/render/titleArtData.ts` | 13 | **[NEVER FULL-READ]** Generated Blender 3D title WebPs (`TITLE_CLASSIC_WEBP_DATA_URL`, `TITLE_KEY_ART_WEBP_DATA_URL`, `TITLE_REBORN_LOGO_WEBP_DATA_URL`, `TITLE_HERO_SLASH_SHEET_WEBP_DATA_URL`, `TITLE_HERO_SLASH_META`) |
| `src/render/canvasRenderer.ts` | 1,362 | **[BIG]** Autotiling, Ao, hit-stop, coin fountains, enemy intent badges, Valkyrie Ward halo, lighting |
| `src/render/tiles.ts` | 922 | **[BIG]** Procedural fallback tile canvases (including `bargain_altar`, `crate`, `explosive_keg`) |
| `src/render/characters.ts` | 687 | **[BIG]** Fallback character sprites + `CHARACTER_SPRITE_KEYS` |
| `src/render/itemsArt.ts` | 689 | **[BIG]** Fallback item sprites + `ITEM_SPRITE_KEYS` |
| `src/render/artUtils.ts` | 211 | Canvas pixel/shading helpers |
| `src/ui/app.ts` | 1,095 | **[BIG]** `GameApp`, HUD (Ward/Streak/Timers), `#bounty-strip`, input/hotbar, modal router (`ModalKind`) |
| `src/ui/inventorySheet.ts` | 899 | **[BIG]** Diablo 3 paper-doll, 12 slots, grouped bag, companion XP/level/stance selector |
| `src/ui/sagaModals.ts` | 223 | `renderBoonModal` (3-card draft), `renderBargainModal` (Loki altars), `renderChronicleModal` (`O`) |
| `src/ui/shopSheet.ts` | 592 | 7 shops, `MYTHIC VAULT`, Smithy Runeforge (`inscribeRuneword`), Mead Hall Village Upgrades |
| `src/ui/spellSheet.ts` | 143 | Spellbook modal (school badges, mana cost, targeting chips, computed effects) |
| `src/ui/grindModal.ts` | 121 | `renderAutoGrindModal` (floor risk tier, KO chance, estimated rewards, dispatch) |
| `src/ui/hotkeyModal.ts` | 235 | 6-slot hotbar visual binder |
| `src/ui/minimapModal.ts` | 124 | Full-floor minimap modal |
| `src/ui/titleScreen.ts` | 1,475 | **[BIG]** Blender 3D dwarf Huskarl slash-through intro over `capsule_616x353.jpg`, REBORN logo slice-in, Replay Intro, archetype picker, classic/ironman/import |
| `src/ui/helpers.ts` | 227 | `getItemCategoryMeta`, `getItemEffectLine`, `describeItemStats`, `SHOP_META`, `SLOT_LABELS` |
| `src/ui/icons.ts` | 322 | Inline pixel SVG icons (`pxIcon`) |
| `src/audio/sound.ts` | 606 | `SoundEngine`: adaptive stems (`setAdaptiveContext`), pentatonic combo tones (`playComboTone`), SFX (incl. `title_rumble`, `title_slash`, `title_shatter`, `title_slam`) |
| `scripts/build_snes_art_atlas.py` | 1,320 | **[BIG]** Active Style 02 `64×64` extractor/generator + WebP atlas packer (preserves Blender 3D `titleArtData.ts`) |
| `scripts/render_blender_title.py` | 1,154 | **[BIG]** Headless Blender 5.3 EEVEE renderer for `reborn_bg.png`, `reborn_logo.png`, and `hero_slash_00..09.png` |
| `scripts/pack_title_art.py` | 140 | Deterministic bloom + WebP packer generating `src/render/titleArtData.ts` + QA previews |
| `scripts/snes_shader.py` | 576 | **[BIG]** `PixelSurface64` heightmap/normal/Bayer/ink-line shader + GrabCut reference extractor |
| `scripts/copy-dist.mjs` | 24 | Single-file verification & copy `dist/index.html` -> `index.html` |
| `scripts/generate_snes_atlas.py` | 1,058 | Legacy `32×32` procedural atlas script (superseded by `build_snes_art_atlas.py`) |
| `scripts/render_blender_assets.py` | 1,175 | Legacy Blender renderer (inactive; replaced by `generate_snes_atlas.py`) |
| `scripts/pack_atlas.py` | 145 | Legacy packer script for `.blender_renders/` (gitignored) |
| `tests/*.test.ts` | 1,066 total | `combat.test.ts` (7), `dungeon.test.ts` (4), `inventory.test.ts` (5), `saga.test.ts` (4), `sprites.test.ts` (2) |

## 3. Core Domain Types (`src/game/types.ts`)

- **`ArchetypeId`**: `'huskarl' | 'seidr_mage' | 'skald' | 'valkyrie'` *(exact IDs — never use aliases like shieldmaiden)*
- **`BiomeId` progression** (`src/game/data/biomes.ts`):
  - `village` (`depth <= 0`), `mines` (`1–5`, *Grishnak*), `crypts` (`6–10`, *Jarl Halvdan*), `jotunheim` (`11–15`, *Hrungnir*), `muspelheim` (`16–20`, *Surtur's Avatar*), `abyss` (`21+`, *Endless Niflheim Abyss* bosses every 5th floor).
- **`EquipSlot` (12 slots)**: `helm`, `amulet`, `cloak`, `weapon`, `armor`, `shield`, `bracers`, `belt`, `gloves`, `ringLeft`, `ringRight`, `boots`. *(Legacy `pack` slot removed & migrated to flat inventory).*
- **`ItemCategory` (17)**: `weapon`, `shield`, `helm`, `armor`, `bracers`, `gloves`, `belt`, `boots`, `cloak`, `amulet`, `ring`, `potion`, `scroll`, `wand`, `food`, `tome`, `treasure`.
- **`ItemRarity`**: `'common' | 'magic' | 'rare' | 'legendary'`.
- **`ShopId` (7)**: `shop_smithy`, `shop_alchemist`, `shop_general`, `shop_sage`, `shop_temple`, `shop_bank`, `shop_tavern`.
- **`ModalKind` (`src/ui/app.ts:36`)**: `'none' | 'inventory' | 'spells' | 'shop' | 'waygate' | 'minimap' | 'grind' | 'boon' | 'bargain' | 'chronicle' | 'death'`.
- **`CompanionState`**: `{ kind: 'raven' | 'wolf', active, x, y, koTurns, bountyCourierTurns, xp, level, stance: 'scout' | 'vanguard' | 'harrier', grindExpedition? }` where `CompanionGrindExpedition` has `{ targetDepth, turnsRemaining, totalTurns, riskTier: 'safe' | 'moderate' | 'risky' | 'deadly' }`.
- **Saga Systems (`src/game/data/saga.ts`, `src/game/engine.ts`)**: 16 `BOONS` (Thor/Skadi/Freyja/Loki + 4 Duo Boons) drafted on Shrines/Bosses (`offerBoonChoices`/`pickBoon`); 6 Elder Futhark `RUNE_DEFS` & 6 `RUNEWORDS` (`inscribeRuneword`); 4 `VILLAGE_UPGRADES` (`purchaseVillageUpgrade`); 5 `BARGAIN_EVENTS` (`resolveBargainChoice`); `wardHp` overheal barrier; `sagaStreak` momentum (`×1.25 / ×1.5 / ×2.0`, resets on village return); knockback wall-slam `stun`, elemental tile chemistry (lightning+water shock, frost+lava `bridge`), breakable `crate`, kickable `explosive_keg`, enemy intent badges (`getMonsterIntent`), bestiary `+10%` bonus at 5+ kills.
- **`BountyQuest`**: `{ id, title, targetTemplateId, targetName, requiredCount, progress, rewardGold, rewardXp, completed, claimed }` *(no `description` field)*.
- **`GameState` extras**: `floorResets?: Record<number, number>` increments when Waygate `Fresh Grind` repopulates a floor.

## 4. `GameEngine` Line Anchors (`src/game/engine.ts`)

- `L61–374`: Constructor, visual event queue (`consumeVisualEvents`), `getDerived`, `updateFov`, `refreshShopInventories` (includes Mythic Vault stock), `rollTavernBounty`.
- `L375–700`: `stepPlayerMove`, `stepPlayerWait`, `stepTowardsTile`, `stepAutoExplore` (paths to `stairs_down` once cleared), `stepSafeRest`, `pickupAllAtPlayer`, `descendStairs`/`ascendStairs`/`transitionToFloor`, `useWaygateTo`, `repopulateFloor`, `returnToLastDungeon`, `equipAllUpgrades`, `prayAtShrine`.
- `L998–1112`: `grantXp`, `allocateStat`, `equipItem`, `unequipSlot`, `dropItem`, `salvageItem`, `salvageJunk`.
- `L1113–1302`: `getCompanionName`, `isCompanionPresentOnMap`, `setCompanion`, `evaluateGrindRisk`, `startCompanionAutoGrind`, `resolveGrindExpedition`.
- `L1303–1860`: `smithyTemperSlot`, `smithyForgeMystery`, `useItem`, `castSpell`, `useHotbarSlot`.
- `L1861–2080`: `buyFromShop`, `sellToShop`, `getBuyPrice`, `getSellPrice`, `sageIdentifyAll`, `templeHeal`, `templeRemoveCurses`, `bank*`, `templeReviveCompanion`, `tavernClaimBounty(viaCourier)`.
- `L2626`: `reviveAtTempleClassic`.

## 5. Key Formulas & Balance Constants

- **Derived Stats (`src/game/combat.ts:22-129`)**:
  - Level mastery: `levelDmg = floor((level - 1) * 0.75)`, `levelSp = floor((level - 1) * 0.8)`, `levelAc = floor((level - 1) * 0.4)`.
  - `spellPower = max(0, effectiveStats.int - 8) + levelSp`.
  - `maxHp = max(15, 18 + (lv-1)*(5 + floor(con/3)) + con*2 + maxHpBonus)`; `maxMp = max(6, 8 + (lv-1)*(3 + floor(int/4)) + int*2 + maxMpBonus)`.
  - `dodgeChance` clamped `0.02..0.55` (`+0.08` `wind_walker`, `+0.10` `loki_trickster_edge`); `critChance` clamped `0.05..0.55` (`+0.12` `loki_trickster_edge`, `+0.04/boss` `mead_hall_trophies`).
- **Damage Mitigation (`src/game/combat.ts:131-147`)**:
  - Physical: `max(1, rawDamage - floor(ac * 0.58))`.
  - Elemental/Arcane: `warded = max(1, rawDamage - floor(ac * 0.22))`, then `max(1, round(warded * (1 - clamp(resist, -50, 85)/100)))`.
- **XP Curve (`src/game/engine.ts:1004`)**: `nextLevelXp = round(100 * 1.26^(level - 1) + (level - 1) * 35)`; `+2` stat points & `40%` HP/MP restore per level.
- **Inventory (`src/game/inventory.ts:37-39`)**: `getMaxInventorySlots(player) = 20 + max(0, player.level - 1) * 2`.
- **Economy**: `getSellPrice` = `max(2, floor(getBuyPrice * 0.35))`; Mythic Vault shop showcase (`price >= 1500g` badge in `shopSheet.ts`); Temple companion revival `40g`.
- **UI Usage Categories (`src/ui/helpers.ts:69-155`)**: `getItemCategoryMeta` classifies into `EQUIP`, `1-USE`, `CHARGES`, `LEARN`, `SELL`; `getItemEffectLine` returns plain-English effect strings (`tpl.description` / spell description / remaining wand charges).

## 6. Rendering, Persistence & Gotchas

- **Companion Rendering Gate (`src/render/canvasRenderer.ts:906`)**: Companion draws only when `comp?.active && comp.koTurns <= 0 && comp.bountyCourierTurns <= 0 && !comp.grindExpedition`.
- **Atlas Architecture & Legacy Names**: `src/render/blenderAtlasData.ts` (`BLENDER_ATLAS_TILE_SIZE = 64`, `167` sprites) and `src/render/titleArtData.ts` are built by `scripts/build_snes_art_atlas.py` + `scripts/snes_shader.py` (hybrid Style 02 reference extraction + `PixelSurface64` heightmap/normal/dithered SNES synthesis). `BLENDER_ATLAS_*` symbol names remain for compatibility; `CanvasRenderer.hitCanvas` is `64×64`, dungeon perimeter walls autotile over `#181421` void, floors cycle 4 variants + carved Celtic inlays, and actors/bosses draw at `1.20×`/`1.42×` 3/4 scale. `SCRATCH_DIR` in `build_snes_art_atlas.py` writes QA sheet previews locally.
- **Save Keys (`src/game/storage.ts:11-16`)**: `cotw_classic_slots_v1`, `cotw_ironman_save_v1`, `cotw_hall_of_heroes_v1`, `cotw_settings_v1`. Always add field defaults inside `migrateGameState()`.
- **Internal `zap_*` Effect IDs**: `src/game/data/items.ts:752,764,776` keep `zap_frost`, `zap_fire`, `zap_lightning` IDs strictly internal for save compatibility; keep `"zap"` completely absent from `src/ui/` and logs.
