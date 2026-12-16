import { describe, expect, it } from 'vitest';
import { generateDungeonFloor, generateVillage } from '../src/game/dungeon';
import { GameEngine } from '../src/game/engine';
import { isWalkableTile } from '../src/game/fov';

function bfsReachable(
  width: number,
  height: number,
  tiles: string[],
  sx: number,
  sy: number,
): Set<number> {
  const visited = new Set<number>();
  const q: number[] = [sy * width + sx];
  visited.add(q[0]);
  let head = 0;
  while (head < q.length) {
    const cur = q[head++];
    const cx = cur % width;
    const cy = Math.floor(cur / width);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const idx = ny * width + nx;
      if (!visited.has(idx) && isWalkableTile(tiles[idx] as Parameters<typeof isWalkableTile>[0])) {
        visited.add(idx);
        q.push(idx);
      }
    }
  }
  return visited;
}

describe('Village & Endless Dungeon Generation', () => {
  it('generates Skaldheim Village with all 7 shops, waygate, and reachable dungeon gate', () => {
    const village = generateVillage(1337);
    expect(village.depth).toBe(0);
    expect(village.stairsDown).toBeDefined();
    expect(village.waygatePos).toBeDefined();

    const expectedShops = [
      'shop_smithy',
      'shop_alchemist',
      'shop_general',
      'shop_sage',
      'shop_temple',
      'shop_bank',
      'shop_tavern',
    ];
    for (const shop of expectedShops) {
      const idx = village.tiles.indexOf(shop as typeof village.tiles[number]);
      expect(idx).toBeGreaterThan(-1);
    }

    const reachable = bfsReachable(village.width, village.height, village.tiles, 15, 12);
    expect(reachable.has(village.stairsDown!.y * village.width + village.stairsDown!.x)).toBe(true);
    expect(reachable.has(village.waygatePos!.y * village.width + village.waygatePos!.x)).toBe(true);
    for (const shop of expectedShops) {
      const idx = village.tiles.indexOf(shop as typeof village.tiles[number]);
      expect(reachable.has(idx)).toBe(true);
    }
  });

  it('guarantees stairs connectivity, waygate on every floor, and milestone bosses across biomes', () => {
    for (const depth of [1, 2, 5, 10, 15, 20, 25]) {
      const level = generateDungeonFloor(depth, 9001);
      expect(level.stairsUp).toBeDefined();
      expect(level.stairsDown).toBeDefined();
      expect(level.waygatePos).toBeDefined();

      const reachable = bfsReachable(
        level.width,
        level.height,
        level.tiles,
        level.stairsUp!.x,
        level.stairsUp!.y,
      );
      const downIdx = level.stairsDown!.y * level.width + level.stairsDown!.x;
      const wgIdx = level.waygatePos!.y * level.width + level.waygatePos!.x;
      expect(reachable.has(downIdx)).toBe(true);
      expect(reachable.has(wgIdx)).toBe(true);

      if (depth % 5 === 0) {
        const bosses = level.monsters.filter((m) => m.isBoss);
        expect(bosses.length).toBe(1);
      }
    }
  });

  it('spawns Champion/Elite promotions, Golden Loot-Dwarves, and Cursed Chests across dungeon seeds', () => {
    let sawElite = false;
    let sawLootDwarf = false;
    let sawCursedChest = false;
    for (let s = 1; s <= 18; s++) {
      const level = generateDungeonFloor(4, 1000 + s);
      if (level.monsters.some((m) => Boolean(m.eliteTier))) sawElite = true;
      if (level.monsters.some((m) => Boolean(m.isLootDwarf))) sawLootDwarf = true;
      if (level.cursedChests.length > 0) sawCursedChest = true;
      if (sawElite && sawLootDwarf && sawCursedChest) break;
    }
    expect(sawElite).toBe(true);
    expect(sawLootDwarf).toBe(true);
    expect(sawCursedChest).toBe(true);
  });

  it('repopulates unlocked lower-level dungeon floors for Fresh Grind runs', () => {
    const engine = GameEngine.createNew({
      name: 'Freya',
      archetype: 'seidr_mage',
      mode: 'classic',
      seed: 555,
    });
    engine.transitionToFloor(1, 'from_above');
    expect(engine.currentLevel.monsters.length).toBeGreaterThan(0);

    engine.currentLevel.monsters = [];
    expect(engine.repopulateFloor(1)).toBe(true);
    expect(engine.state.currentDepth).toBe(1);
    expect(engine.currentLevel.monsters.length).toBeGreaterThan(0);
    expect(engine.state.floorResets?.[1]).toBe(1);
  });
});
