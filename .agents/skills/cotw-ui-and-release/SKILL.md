---
name: cotw-ui-and-release
description: >-
  Use this skill when modifying Castle of the Winds Reborn modals, HUD strips,
  inventory/shop/spell/grind sheets, mobile or keyboard controls, CSS, Web Audio,
  standalone index.html build checks, or updating REPO_SUMMARY.md.
---

# UI Sheets, UX Guardrails & Standalone Release Workflow

## 1. UI Module Map (`src/ui/`, `src/styles.css`, `src/audio/sound.ts`)

Read `REPO_SUMMARY.md` for line counts and use `grep -n` before opening large UI files (`app.ts`, `inventorySheet.ts`, `styles.css`).

- `src/ui/app.ts`: `GameApp` root controller, HUD bars (including `#bounty-strip` and `#btn-open-grind`), keyboard + D-pad + hotbar inputs, and `ModalKind` router (`none | inventory | spells | shop | waygate | minimap | grind | death`).
- `src/ui/inventorySheet.ts`: Diablo 3 hero paper-doll (12 equipment slots), flat bag (`20 + 2/Lv`), sort modes (`type`, `upgrades`, `value`, `rarity`, `name`), grouped `.bag-group-title` headings, `.usage-badge` pills, junk salvage, and companion status bar.
- `src/ui/shopSheet.ts`: 7 village shops, `MYTHIC VAULT` (`price >= 1500g`), Temple `Revive Pet (40g)`, and `renderWaygateModal` with remaining foe counts + `Fresh Grind` (`repopulateFloor`).
- `src/ui/grindModal.ts`: `renderAutoGrindModal` for pet floor selection, risk badge (`risk-safe | risk-moderate | risk-risky | risk-deadly`), KO chance, and expected loot/XP.
- `src/ui/spellSheet.ts`, `hotkeyModal.ts`, `minimapModal.ts`, `titleScreen.ts`, `helpers.ts`, `icons.ts`: Specialized modals, formatting helpers, and inline SVG pixel icons (`pxIcon`).
- `src/audio/sound.ts`: Procedural Web Audio SFX and 4 music themes (`village`, `dungeon`, `deep`, `boss`).

## 2. UX & Copy Guardrails

- **Action Clarity**: Every inventory/shop row shows its usage category badge (`EQUIP`, `1-USE`, `CHARGES`, `LEARN`, `SELL`) via `getItemCategoryMeta` and plain-English effect summary via `getItemEffectLine` (`src/ui/helpers.ts`).
- **Disable Invalid Actions**: Grey out / disable buttons (e.g., Rest when unneeded or threatened, Revive Pet when active or `<40g`, Forge when unaffordable) instead of letting players waste gold/turns.
- **No `"zap"` Terminology**: Use `"Channel"` / `"runic bolts"` in all UI strings and logs.
- **Responsive Controls**: Preserve both touch/D-pad ergonomics and desktop keyboard shortcuts.

## 3. Standalone Release Verification & Summary Sync

1. Verify zero user-facing `"zap"` strings:
   `grep -rni "zap" src/ui/ || true` (expect 0 matches)
2. Run full checks:
   `npm run typecheck && npm test && npm run build`
3. Confirm `scripts/copy-dist.mjs` prints `Built standalone index.html (... KB) with 0 external asset references.`
4. Never commit manual edits to root `index.html` without rebuilding from `src/` via `npm run build`.
5. If you added/removed files, changed `GameEngine` / `ModalKind` / formulas, or changed test counts, update `REPO_SUMMARY.md` in the same task.
