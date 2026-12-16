import { describe, expect, it } from 'vitest';
import { applyDamageMitigation } from '../src/game/combat';
import { createItem } from '../src/game/data/items';
import { MONSTER_TEMPLATES } from '../src/game/data/monsters';
import { promoteMonsterElite, spawnMonsterFromTemplate } from '../src/game/dungeon';
import { GameEngine } from '../src/game/engine';
import { isWalkableTile } from '../src/game/fov';
import { addItemToInventory, equipItemFromInventory } from '../src/game/inventory';
import { findAutoExploreStep } from '../src/game/pathfinding';
import { RNG } from '../src/game/rng';
import {
  deleteIronmanSave,
  exportSaveJson,
  importSaveJson,
  loadIronmanSave,
  saveGameState,
} from '../src/game/storage';

describe('Combat, Telegraphs, Recall & Save Persistence', () => {
  it('supports melee combat, XP gain, and level-up stat points', () => {
    const engine = GameEngine.createNew({
      name: 'Bjorn',
      archetype: 'huskarl',
      mode: 'classic',
      seed: 77,
    });
    engine.transitionToFloor(1, 'from_above');
    const level = engine.currentLevel;
    level.monsters = [];

    const rat = spawnMonsterFromTemplate(
      MONSTER_TEMPLATES.cave_rat,
      engine.state.player.x + 1,
      engine.state.player.y,
      1,
      new RNG(77),
    );
    rat.hp = 1;
    level.monsters.push(rat);
    engine.state.player.stats.dex = 25;

    engine.stepPlayerMove(1, 0);
    expect(engine.state.player.kills).toBe(1);
    expect(engine.state.player.xp).toBeGreaterThan(0);

    engine.grantXp(200);
    expect(engine.state.player.level).toBeGreaterThanOrEqual(2);
    expect(engine.state.player.unspentStatPoints).toBeGreaterThanOrEqual(2);
    expect(engine.allocateStat('str')).toBe(true);
  });

  it('creates 1-turn boss telegraphs and executes blast on the following turn', () => {
    const engine = GameEngine.createNew({
      name: 'Thyra',
      archetype: 'valkyrie',
      mode: 'classic',
      seed: 88,
    });
    engine.transitionToFloor(5, 'from_above');
    const level = engine.currentLevel;
    level.monsters = [];

    const boss = spawnMonsterFromTemplate(
      MONSTER_TEMPLATES.boss_grishnak,
      engine.state.player.x + 1,
      engine.state.player.y,
      5,
      new RNG(88),
    );
    boss.cooldownTelegraph = 0;
    boss.alerted = true;
    level.monsters.push(boss);

    const startHp = engine.state.player.hp;
    // Wait 1 turn -> boss winds up telegraph (doesn't deal blast damage yet)
    engine.stepPlayerWait();
    expect(level.telegraphs.length).toBe(1);
    expect(engine.state.player.hp).toBe(startHp);

    // Wait 1 more turn while standing in telegraph tile -> blast hits player
    engine.stepPlayerWait();
    expect(level.telegraphs.length).toBe(0);
    expect(engine.state.player.hp).toBeLessThan(startHp);
  });

  it('handles Word of Recall round-trip and JSON save export/import', () => {
    const engine = GameEngine.createNew({
      name: 'Freydis',
      archetype: 'seidr_mage',
      mode: 'classic',
      seed: 33,
    });
    engine.state.player.knownSpells.push('word_of_recall');
    engine.transitionToFloor(3, 'from_above');
    const anchorX = engine.state.player.x;
    const anchorY = engine.state.player.y;

    expect(engine.castSpell('word_of_recall')).toBe(true);
    expect(engine.state.currentDepth).toBe(0);
    expect(engine.state.player.recallAnchor?.depth).toBe(3);

    engine.state.player.mp = engine.state.player.maxMp;
    expect(engine.castSpell('word_of_recall')).toBe(true);
    expect(engine.state.currentDepth).toBe(3);
    expect(engine.state.player.x).toBe(anchorX);
    expect(engine.state.player.y).toBe(anchorY);

    const json = exportSaveJson(engine.state);
    const restored = importSaveJson(json);
    expect(restored.player.name).toBe('Freydis');
    expect(restored.currentDepth).toBe(3);
  });

  it('allows Classic Temple revive and wipes Ironman save on death', () => {
    const classic = GameEngine.createNew({
      name: 'Sven',
      archetype: 'huskarl',
      mode: 'classic',
      seed: 11,
    });
    classic.state.player.gold = 100;
    classic.transitionToFloor(2, 'from_above');
    classic.state.dead = true;
    classic.state.deathCause = 'Slain by goblin';
    expect(classic.reviveAtTempleClassic()).toBe(true);
    expect(classic.state.dead).toBe(false);
    expect(classic.state.currentDepth).toBe(0);
    expect(classic.state.player.gold).toBe(75);

    // Mock localStorage in node test env
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    };

    const iron = GameEngine.createNew({
      name: 'Ragnar',
      archetype: 'skald',
      mode: 'ironman',
      seed: 12,
    });
    saveGameState(iron.state);
    expect(loadIronmanSave()?.player.name).toBe('Ragnar');

    iron.state.dead = true;
    saveGameState(iron.state);
    expect(loadIronmanSave()).toBeNull();
    deleteIronmanSave();
  });

  it('auto-picks up ground items on step, walks to stairs when fully explored, and unlocks every floor waygate', () => {
    const engine = GameEngine.createNew({
      name: 'Hakon',
      archetype: 'huskarl',
      mode: 'classic',
      seed: 99,
    });
    engine.transitionToFloor(1, 'from_above');
    expect(engine.state.player.unlockedWaygates).toContain(1);
    expect(engine.state.player.lastDungeonDepth).toBe(1);

    const level = engine.currentLevel;
    level.monsters = [];
    // Find a walkable adjacent step
    let stepDx = 0;
    let stepDy = 0;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = engine.state.player.x + dx;
      const ny = engine.state.player.y + dy;
      if (isWalkableTile(level.tiles[ny * level.width + nx])) {
        stepDx = dx;
        stepDy = dy;
        break;
      }
    }
    expect(stepDx !== 0 || stepDy !== 0).toBe(true);

    const tx = engine.state.player.x + stepDx;
    const ty = engine.state.player.y + stepDy;
    const droppedHelm = createItem('gjermundbu_helm', new RNG(5), { identified: true, enchantment: 0, cursed: false });
    level.groundItems = [{ id: 'gnd_test', x: tx, y: ty, item: droppedHelm }];

    engine.stepPlayerMove(stepDx, stepDy);
    // Ground item was auto-picked up into inventory!
    expect(level.groundItems.length).toBe(0);
    expect(engine.state.player.inventory.some((x) => x.uid === droppedHelm.uid)).toBe(true);

    // Mark entire floor explored -> findAutoExploreStep should route toward stairsDown
    level.explored.fill(true);
    const step = findAutoExploreStep(engine.state);
    expect('reason' in step && step.reason === 'heading_to_stairs').toBe(true);

    // Return to village and jump back to last dungeon floor
    engine.transitionToFloor(0, 'waygate');
    expect(engine.state.currentDepth).toBe(0);
    expect(engine.returnToLastDungeon()).toBe(true);
    expect(engine.state.currentDepth).toBe(1);
  });

  it('triggers Legendary Gungnir pierce, Molten Elite explosion & Rune Dust, Loot-Dwarf flee, Cursed Chest & Companion swap', () => {
    const engine = GameEngine.createNew({
      name: 'Odinsson',
      archetype: 'valkyrie',
      mode: 'classic',
      seed: 108,
    });
    engine.transitionToFloor(2, 'from_above');
    const level = engine.currentLevel;
    level.monsters = [];
    level.traps = [];
    level.telegraphs = [];

    // Find a walkable 2-tile east corridor for Gungnir pierce test
    let anchor: { x: number; y: number } | null = null;
    for (let y = 2; y < level.height - 2; y++) {
      for (let x = 2; x < level.width - 4; x++) {
        if (
          isWalkableTile(level.tiles[y * level.width + x]) &&
          isWalkableTile(level.tiles[y * level.width + x + 1]) &&
          isWalkableTile(level.tiles[y * level.width + x + 2])
        ) {
          anchor = { x, y };
          break;
        }
      }
      if (anchor) break;
    }
    expect(anchor).not.toBeNull();
    engine.state.player.x = anchor!.x;
    engine.state.player.y = anchor!.y;

    // Equip Gungnir
    const gungnir = createItem('gungnir', new RNG(10), { identified: true, enchantment: 3, cursed: false });
    addItemToInventory(engine.state.player, gungnir);
    equipItemFromInventory(engine.state.player, gungnir.uid);
    engine.state.player.stats.dex = 24; // guarantee reliable hit

    const frontMob = spawnMonsterFromTemplate(MONSTER_TEMPLATES.cave_rat, anchor!.x + 1, anchor!.y, 2, new RNG(1));
    promoteMonsterElite(frontMob, 'champion', new RNG(2));
    frontMob.affixes = ['molten'];
    frontMob.hp = 1;

    const backMob = spawnMonsterFromTemplate(MONSTER_TEMPLATES.cave_rat, anchor!.x + 2, anchor!.y, 2, new RNG(3));
    const backStartHp = backMob.hp;
    level.monsters.push(frontMob, backMob);

    engine.stepPlayerMove(1, 0);
    // Front molten champion defeated -> Rune Dust gained + Molten Rupture telegraph + back mob pierced
    expect(engine.state.player.runeDust).toBeGreaterThan(0);
    expect(level.telegraphs.some((t) => t.label === 'Molten Rupture')).toBe(true);
    expect(backMob.hp).toBeLessThan(backStartHp);

    // Companion position swap: place companion directly on next step and ensure player steps cleanly without blocking
    const swapX = anchor!.x;
    const swapY = anchor!.y + 1;
    if (isWalkableTile(level.tiles[swapY * level.width + swapX])) {
      engine.state.player.companion = { kind: 'raven', active: true, x: swapX, y: swapY, koTurns: 0, bountyCourierTurns: 0, xp: 0, level: 1, stance: 'harrier' };
      level.traps.push({ id: 'trp_cmp', x: swapX, y: swapY, kind: 'spike', revealed: false, triggered: true });
      const prevPx = engine.state.player.x;
      const prevPy = engine.state.player.y;
      expect(engine.stepPlayerMove(0, 1)).toBe(true);
      expect(engine.state.player.x).toBe(swapX);
      expect(engine.state.player.y).toBe(swapY);
      expect(engine.state.player.companion.x).toBe(prevPx);
      expect(engine.state.player.companion.y).toBe(prevPy);
    }

    // Cursed Runic Chest activation spawns guardians & loot
    level.monsters = [];
    const chestX = anchor!.x + 1;
    const chestY = anchor!.y;
    level.tiles[chestY * level.width + chestX] = 'cursed_chest';
    level.cursedChests = [{ id: 'cc_test', x: chestX, y: chestY, activated: false }];
    engine.state.player.x = anchor!.x;
    engine.state.player.y = anchor!.y;
    const dustBefore = engine.state.player.runeDust;
    expect(engine.stepPlayerMove(1, 0)).toBe(true);
    expect(level.cursedChests[0].activated).toBe(true);
    expect(level.monsters.length).toBeGreaterThan(0);
    expect(engine.state.player.runeDust).toBeGreaterThan(dustBefore);

    // Golden Loot-Dwarf fleeing AI
    level.monsters = [];
    const dwarf = spawnMonsterFromTemplate(MONSTER_TEMPLATES.treasure_dwarf, anchor!.x + 2, anchor!.y, 2, new RNG(5));
    dwarf.isLootDwarf = true;
    dwarf.escapeTurns = 5;
    dwarf.alerted = true;
    level.monsters.push(dwarf);
    engine.state.player.x = anchor!.x;
    engine.state.player.y = anchor!.y;
    engine.stepPlayerWait();
    expect(dwarf.escapeTurns).toBe(4);
  });

  it('applies AC elemental ward mitigation, pet bounty courier auto-claim/reroll, and Companion Auto-Grind', () => {
    // 1. AC elemental ward + resistance
    expect(applyDamageMitigation(20, 'fire', 20, {})).toBe(16);
    expect(applyDamageMitigation(20, 'fire', 20, { fire: 50 })).toBe(8);

    // 2. Pet bounty courier auto-claims & rolls a new bounty
    const engine = GameEngine.createNew({
      name: 'Astrid',
      archetype: 'valkyrie',
      mode: 'classic',
      seed: 101,
    });
    engine.transitionToFloor(1, 'from_above');
    const level = engine.currentLevel;
    level.monsters = [];

    const initialBounty = engine.state.player.bounty!;
    expect(initialBounty).toBeDefined();
    initialBounty.progress = initialBounty.requiredCount - 1;
    const oldBountyId = initialBounty.id;

    const anchor = level.stairsUp!;
    engine.state.player.x = anchor.x;
    engine.state.player.y = anchor.y;
    engine.state.player.stats.dex = 35;
    engine.state.player.stats.str = 25;
    engine.state.player.companion.active = true;
    engine.state.player.companion.koTurns = 0;
    engine.state.player.companion.bountyCourierTurns = 0;

    let stepDx = 1;
    let stepDy = 0;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const tx = anchor.x + dx;
      const ty = anchor.y + dy;
      if (isWalkableTile(level.tiles[ty * level.width + tx])) {
        stepDx = dx;
        stepDy = dy;
        break;
      }
    }

    const tpl = MONSTER_TEMPLATES[initialBounty.targetTemplateId] ?? MONSTER_TEMPLATES.cave_rat;
    const targetMob = spawnMonsterFromTemplate(tpl, anchor.x + stepDx, anchor.y + stepDy, 1, new RNG(8));
    targetMob.templateId = initialBounty.targetTemplateId;
    targetMob.hp = 1;
    targetMob.ac = 0;
    level.monsters.push(targetMob);

    const goldBefore = engine.state.player.gold;
    const xpBefore = engine.state.player.xp;
    engine.stepPlayerMove(stepDx, stepDy);

    expect(targetMob.hp).toBeLessThanOrEqual(0);
    expect(engine.state.player.companion.bountyCourierTurns).toBeGreaterThan(0);
    // Advance turns until courier delivers & auto-rolls new contract
    for (let i = 0; i < 4; i++) {
      level.monsters = [];
      engine.stepPlayerWait();
    }
    expect(engine.state.player.companion.bountyCourierTurns).toBe(0);
    expect(engine.state.player.gold).toBeGreaterThanOrEqual(goldBefore + initialBounty.rewardGold);
    expect(engine.state.player.xp + (engine.state.player.level > 1 ? initialBounty.rewardXp : 0)).toBeGreaterThan(xpBefore);
    expect(engine.state.player.bounty?.id).not.toBe(oldBountyId);
    expect(engine.state.player.bounty?.completed).toBe(false);

    // 3. Companion Auto-Grind risk assessment, execution & Temple revival
    engine.state.player.deepestFloor = 10;
    const safeRisk = engine.evaluateGrindRisk(1);
    const highRisk = engine.evaluateGrindRisk(10);
    expect(highRisk.koChance).toBeGreaterThanOrEqual(safeRisk.koChance);

    expect(engine.startCompanionAutoGrind(1)).toBe(true);
    expect(engine.state.player.companion.grindExpedition).toBeDefined();
    const turns = engine.state.player.companion.grindExpedition!.turnsRemaining;
    const goldPreGrind = engine.state.player.gold;
    for (let i = 0; i < turns + 1; i++) {
      engine.stepPlayerWait();
    }
    expect(engine.state.player.companion.grindExpedition).toBeUndefined();
    expect(engine.state.player.gold >= goldPreGrind || engine.state.player.companion.koTurns > 0).toBe(true);

    // Force KO and verify Tyr's Temple revival
    engine.state.player.companion.koTurns = 12;
    engine.state.player.gold = 100;
    expect(engine.templeReviveCompanion()).toBe(true);
    expect(engine.state.player.companion.koTurns).toBe(0);
    expect(engine.state.player.gold).toBe(60);
  });
});
