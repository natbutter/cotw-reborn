---
name: cotw-content-and-balance
description: >-
  Use this skill when adding or modifying Castle of the Winds Reborn items,
  monsters, bosses, spells, archetypes, shop stocks, economy/combat formulas,
  bounties, companion auto-grind, or GameState persistence schemas.
---

# Content, Balance & Engine Schema Workflow

Follow these targeted checklists instead of reading whole data/engine files. Check `REPO_SUMMARY.md` first for exact line anchors.

## 1. Adding or Editing Items (`src/game/data/items.ts`, `src/ui/helpers.ts`)

1. Define/edit the entry in `ITEM_TEMPLATES` (`src/game/data/items.ts`), using an existing `spriteKey` from `src/render/itemsArt.ts` or syncing a new one via the `cotw-snes-sprites` skill.
2. Check category/usage classification in `src/ui/helpers.ts` (`getItemCategoryMeta`, `getItemEffectLine`, `describeItemStats`). All gear maps to `EQUIP`, potions/scrolls/food to `1-USE`, wands to `CHARGES`, tomes to `LEARN`, and treasures to `SELL`.
3. For wands or consumables, reuse existing `effectId` patterns (`zap_frost`, `zap_fire`, `zap_lightning` remain internal-only IDs for save backwards compatibility—keep UI copy free of `"zap"`).
4. If placing Mythic/Legendary showcase items in village shops (`GameEngine.refreshShopInventories`, `src/game/engine.ts:240+`), remember `src/ui/shopSheet.ts` flags items with `price >= 1500` as `MYTHIC VAULT` and `getSellPrice` pays `35%` of buy price (`min 2g`).

## 2. Adding or Editing Monsters, Bosses & Floors (`src/game/data/monsters.ts`, `src/game/data/biomes.ts`, `src/game/dungeon.ts`)

1. Add templates in `MONSTER_TEMPLATES` (`src/game/data/monsters.ts`) with valid `biome` (`village | mines | crypts | jotunheim | muspelheim | abyss`) and a registered `spriteKey`.
2. Verify spawn tiering and floor scaling in `spawnMonsterFromTemplate`, `promoteMonsterElite`, and `generateDungeonFloor(depth, seed, resetCount)` (`src/game/dungeon.ts`).
3. Confirm `tests/sprites.test.ts` covers every new template `spriteKey`.

## 3. Adding or Editing Spells (`src/game/data/spells.ts`, `src/game/engine.ts`, `src/ui/spellSheet.ts`)

1. Add the `SpellDef` to `SPELLS` (`src/game/data/spells.ts`) with valid `school` (`healing | combat | divination | movement | protection`) and `targetType` (`self | bolt | area | item | tile`).
2. Implement spell resolution in `GameEngine.castSpell` (`src/game/engine.ts:1535+`) and verify `spellSheet.ts` formats its scaling summary (`powerBase + spellPower * powerPerInt` where `spellPower` comes from `getDerivedStats`).

## 4. Modifying Combat, Progression, Bounties & Companion Auto-Grind

- **Combat Math**: `src/game/combat.ts` holds `getDerivedStats` (level mastery `0.75` dmg, `0.8` SP, `0.4` AC per level above 1) and `applyDamageMitigation` (`0.58` physical AC reduction; `0.22` elemental AC ward + resistance % clamped `-50..85`).
- **Companion State**: Update `GameEngine.evaluateGrindRisk`, `startCompanionAutoGrind`, `resolveGrindExpedition`, `templeReviveCompanion` (`40g`), and `tavernClaimBounty(viaCourier)` (`src/game/engine.ts`). Note `BountyQuest` has `{ id, title, targetTemplateId, targetName, requiredCount, progress, rewardGold, rewardXp, completed, claimed }` (no `description` field).
- **Schema & Save Migration**: Whenever adding/renaming fields in `src/game/types.ts` (`GameState`, `PlayerState`, `CompanionState`, `LevelState`), initialize safe defaults in `migrateGameState()` (`src/game/storage.ts:128`).

## 5. Verification & Test Gotchas

- Use exact `ArchetypeId` values in tests: `'huskarl' | 'seidr_mage' | 'skald' | 'valkyrie'`.
- When testing `GameEngine` combat/bounty steps on generated floors, inspect walkable cardinal neighbors around `stairsUp` instead of hardcoding `x + 1`.
- Run:
  `npm run typecheck && npm test && npm run build`
