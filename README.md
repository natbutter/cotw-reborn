# Castle of the Winds: Reborn

A modern, mobile-first, standalone browser remake of the 1993 Norse roguelike classic **Castle of the Winds**, compiled into a single self-contained `index.html` for instant local play or static GitHub Pages hosting.

Built in a Golden Age RPG style (`64×64` baked pixel sprite atlas + procedural Web Audio SFX and adaptive Norse soundtrack), it combines the tactical grid dungeon crawl, unidentified loot, spellbooks, and village hub of the 1993 original with modern roguelite synergies, interactive floor chemistry, and zero-friction mobile/desktop QoL.

---

## How to Play

### 1. Create Your Hero & Choose a Mode
From the title screen, pick a Norse archetype and game mode (or import/resume a saved run):
- **Huskarl** *(STR 15 / INT 8 / CON 14 / DEX 11)* — Ironclad frontline warrior starting with sword, shield, and *Eir’s Touch*.
- **Seidr-Mage** *(STR 9 / INT 16 / CON 10 / DEX 13)* — Ranged caster starting with deep mana and 4 spells (*Rune Bolt*, *Niflheim Lance*, *Eir’s Touch*, *Odin’s Sight*).
- **Skald** *(STR 12 / INT 13 / CON 11 / DEX 12)* — Agile spellsword blending blade, *Phase Door*, *Shield of Tyr*, and extra starting gold.
- **Valkyrie** *(STR 13 / INT 11 / CON 13 / DEX 11)* — Balanced spear-and-shield fighter protected by *Tyr’s* wards.

**Modes**:
- **Classic** — Multiple manual save slots; fallen heroes can revive at the Temple of Tyr.
- **Ironman** — Single permadeath slot; final deeds are immortalized in the **Hall of Heroes**.

---

### 2. Prepare in Skaldheim Village
You begin in **Skaldheim Village**, a walkable hub with quick-visit building pills, permanent **Village Upgrades**, and a **Runestone Waygate** to jump directly to unlocked dungeon floors:
- **Brokk’s Smithy** (`shop_smithy`) — Buy/sell gear, temper equipped slots (`+1`), gamble **Mystery Relics** with **Rune Dust**, unlock **Brokk’s Elder Runeforge**, and engrave **Elder Futhark Runewords** onto weapons, armor, and shields.
- **Eir’s Apothecary** (`shop_alchemist`) — Healing draughts, resistance phials, and restorative potions.
- **Skaldheim Outfitter** (`shop_general`) — Cloaks, belts, boots, and provisions.
- **Mimir’s Runehall** (`shop_sage`) — Identify unknown items, scrolls, multi-charge wands, and spell tomes.
- **Temple of Tyr** (`shop_temple`) — Full healing, curse removal, and Spirit Companion revival (`40g`).
- **Dwarven Vault** (`shop_bank`) — Store gold and spare relics safely across descents.
- **The Frost-Horn Mead Hall** (`shop_tavern`) — Accept/claim rolling **Bounties** (or dispatch your pet to courier them automatically) and fund permanent **Village Upgrades** (*Mead Hall Trophy Alcove*, *Skaldheim Beast-Yard*, *Hearth of Eir*).

---

### 3. Descend the Biome Tiers
Every 5 floors form a distinct Norse realm with escalating monsters, **Champion/Elite** affixes (`molten`, `frozen`, `vampiric`, `thunderstruck`), **Fleeing Golden Loot-Dwarves**, **Cursed Runic Chests**, and a guardian boss:

| Depth | Biome | Boss |
| :--- | :--- | :--- |
| Surface | Skaldheim Village | Hub & Services |
| Floors 1–5 | Abandoned Copper Mines | *Grishnak* |
| Floors 6–10 | Frost-Crowned Draugr Crypts | *Jarl Halvdan* |
| Floors 11–15 | Jotunheim Ice Caverns | *Hrungnir* |
| Floors 16–20 | Muspelheim Forges | *Surtur's Avatar* |
| Floors 21+ | Endless Niflheim Abyss | *Ascended Mythic Bosses* (every 5th floor) |

You can revisit cleared floors via the **Waygate** (including **Fresh Grind** floor resets) to hunt elites, farm Runes/Rune Dust, or complete bounties.

---

### 4. Combat, Synergies & Dungeon Systems
- **Tactical Turn-Based Combat & Intents**: Alerted enemies display live intent badges (`ATK`, `CAST`, `AOE`, `STUN`, `FLEE`), while bosses telegraph heavy AoE attacks one turn ahead so you can step out of danger.
- **Knockback & Floor Chemistry**: Heavy hits, thunderbolts, and blasts knock foes backward (`wall/obstacle slam` triggers a turn of **Stun**). Lightning shocks connected `water` puddles, frost cools bubbling `lava` into walkable `bridge` tiles, crates smash open for supplies, and kicking or blasting red `explosive_keg` barrels triggers chain detonations.
- **Aesir Boons & Duo Boons**: Praying at Dungeon Shrines and slaying bosses grants 3-card blessing drafts from **Thor** (storm lightning chains, thunder slams), **Skadi** (slipstream chill, glacial shatter, rime aegis), **Freyja** (**Valkyrie Ward** overheal barriers, companion fury, sunlit sustain), and **Loki** (dodge counter-crits, Midas gold haste, Serpent pilfering) — plus 4 cross-god **Duo Boons**.
- **Loki’s Bargain Altars & Saga Momentum**: Risk/reward 3-choice shrines (*Mimir’s Well*, *Muspel Ember-Altar*, *Dice of the Three Norns*, *Valkyrie Trial Stone* with timed collapse escapes, *Dwarven Smuggler Cache*). Slaying enemies builds **Saga Momentum** (`×1.25 / ×1.50 / ×2.00` gold & XP), which resets when you return safely to Skaldheim.
- **Diablo-Style Paper-Doll & Flat Inventory**: Manage **12 equipment slots** (`helm`, `amulet`, `cloak`, `weapon`, `armor`, `shield`, `bracers`, `belt`, `gloves`, `ringLeft`, `ringRight`, `boots`) around your character portrait with click-to-compare slot pulsing, upgrade highlights, and a **flat 20-slot inventory (`+2` capacity per level)**. Walk over items to auto-loot, Salvage Junk into **Rune Dust**, and check **Mythic Vault** (`>= 1500g`) ultra-rare shop gear.
- **Spirit Companion & Auto-Grind**: Summon **Huginn the Raven** or **Fenrir-Kin Wolf** (`Lv. 1–5` progression), switch stances (`Scout` / `Vanguard` / `Harrier`), let your pet auto-claim finished bounties, or send them on **Auto-Grind** expeditions to lower floors (balancing XP/gold yield against KO risk).
- **Skald’s Chronicle (`O`)**: Inspect active Boons, collected Elder Runes, item discovery progress, and **Bestiary Mastery** (`5+` kills against a monster type grants `+10%` bonus damage against it).

---

## Controls

### Desktop Keyboard
| Key(s) | Action |
| :--- | :--- |
| `WASD` / `Arrow Keys` / `Q E Z C` | Move / Bump-Attack (8 directions) |
| `H J K L` + `Y U B N` / `Numpad` | Vi-style & Numpad 8-way movement |
| `Space` or `.` | Wait 1 turn |
| `G` | Context action (loot, Waygate, stairs, shop, shrine) |
| `>` / `<` | Descend / Ascend stairs while standing on them |
| `X` | Toggle Auto-Explore (paths to stairs once floor is cleared) |
| `R` | Toggle Safe Rest (auto-stops if danger appears) |
| `I` or `P` | Hero Paper-Doll & Inventory |
| `V` or `K` | Spellbook (16 spells across 5 schools) |
| `M` | Full-floor Minimap |
| `O` | Skald’s Chronicle (Boons, Runes, Discovery, Bestiary) |
| `1` – `6` | Trigger bound Hotbar spell or consumable (click `✎` to rebind) |
| `Esc` | Cancel spell targeting or close modal |

### Touch / Mobile
- **Tap any tile** to move, pathfind, inspect, attack, or target spells.
- **Toggleable 8-way D-pad** (supports left/right-hand layout swap in Settings), **dynamic Context button**, and visual **6-slot Action Bar (`✎`)**.

---

## Architecture at a Glance

- **Simulation & Game Rules (`src/game/`)**
  - [`src/game/engine.ts`](./src/game/engine.ts) — Core `GameEngine` state machine (turns, combat, Boons, Bargains, Runewords, tile chemistry, AI, shops, bounties, auto-grind).
  - [`src/game/combat.ts`](./src/game/combat.ts) & [`src/game/inventory.ts`](./src/game/inventory.ts) — Derived combat stats, damage mitigation, flat slot bag helpers, item comparison, salvage.
  - [`src/game/dungeon.ts`](./src/game/dungeon.ts), [`src/game/fov.ts`](./src/game/fov.ts), [`src/game/pathfinding.ts`](./src/game/pathfinding.ts) — Biome floor generation, shadowcasting FOV, A* navigation.
  - [`src/game/storage.ts`](./src/game/storage.ts) — `localStorage` persistence, Classic/Ironman saves, JSON export/import, backwards-compatible `migrateGameState()`.
  - [`src/game/data/`](./src/game/data/) — Static definitions for items (`items.ts`), monsters (`monsters.ts`), spells (`spells.ts`), archetypes (`presets.ts`), biomes (`biomes.ts`), and Saga Boons/Runewords/Upgrades/Bargains (`saga.ts`).
- **Rendering & Art (`src/render/`)**
  - [`src/render/canvasRenderer.ts`](./src/render/canvasRenderer.ts) — 2D canvas renderer (autotiled walls, Celtic floor inlays, hit-stop frames, coin fountains, Valkyrie Ward halo, enemy intents, dynamic torchlight).
  - [`src/render/blenderAtlasData.ts`](./src/render/blenderAtlasData.ts) & [`src/render/titleArtData.ts`](./src/render/titleArtData.ts) — Generated `64×64` WebP sprite atlas (`167` sprites) and title key-art backdrop overlaid onto procedural Canvas fallbacks (`tiles.ts`, `characters.ts`, `itemsArt.ts`).
- **UI & Audio (`src/ui/`, `src/audio/`)**
  - [`src/ui/app.ts`](./src/ui/app.ts) — Main HUD, input bindings, targeting mode, hotbar triggers, modal routing.
  - [`src/ui/inventorySheet.ts`](./src/ui/inventorySheet.ts), [`src/ui/shopSheet.ts`](./src/ui/shopSheet.ts), [`src/ui/sagaModals.ts`](./src/ui/sagaModals.ts), [`src/ui/spellSheet.ts`](./src/ui/spellSheet.ts), [`src/ui/grindModal.ts`](./src/ui/grindModal.ts) — Modals and sheets.
  - [`src/audio/sound.ts`](./src/audio/sound.ts) — Zero-asset Web Audio API synthesizer with pentatonic combo SFX and adaptive dungeon/combat/streak music layers.
- **Asset Pipeline & Tests (`scripts/`, `tests/`)**
  - [`scripts/build_snes_art_atlas.py`](./scripts/build_snes_art_atlas.py) + [`scripts/snes_shader.py`](./scripts/snes_shader.py) — Offline Python Style 02 pixel-atlas generator.
  - [`tests/`](./tests/) — Vitest suites for combat (`combat.test.ts`), dungeon generation (`dungeon.test.ts`), inventory (`inventory.test.ts`), Saga systems (`saga.test.ts`), and sprite parity (`sprites.test.ts`).

---

## Running, Hosting & Development

### Play / Host Instantly
The root [`index.html`](./index.html) is a completely self-contained bundle with **zero external script, stylesheet, font, or image requests**. Open it directly in a browser or enable GitHub Pages on the repository root.

### Local Development & Verification
```bash
npm install
npm run dev         # Start Vite dev server (src/)
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm test            # Run Vitest unit & integration suites
npm run build       # Bundle single-file dist/index.html & copy to root index.html
```

To regenerate the offline Style 02 sprite atlas & title backdrop (requires Python + Pillow in the `geo` conda environment):
```bash
conda run --no-capture-output -n geo python scripts/build_snes_art_atlas.py
```
