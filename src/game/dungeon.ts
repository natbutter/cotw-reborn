import { getBiomeForDepth } from './data/biomes';
import { createItem, pickRandomLootTemplate } from './data/items';
import { getMonsterPoolForBiome, MONSTER_TEMPLATES } from './data/monsters';
import { isWalkableTile } from './fov';
import { makeUid, RNG } from './rng';
import type {
  EliteAffix,
  LevelState,
  MonsterInstance,
  MonsterTemplate,
  ShrineInstance,
  TileType,
  TrapKind,
} from './types';

interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

function setTile(tiles: TileType[], w: number, h: number, x: number, y: number, tile: TileType) {
  if (x >= 0 && y >= 0 && x < w && y < h) {
    tiles[y * w + x] = tile;
  }
}

export function generateVillage(seed: number): LevelState {
  const width = 32;
  const height = 22;
  const tiles: TileType[] = new Array<TileType>(width * height).fill('snow');
  const rng = new RNG(seed ^ 0x51a1d);

  // Outer pine forest border
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        setTile(tiles, width, height, x, y, 'tree');
      } else if (
        (x < 3 || x > width - 4 || y < 2 || y > height - 3) &&
        rng.chance(0.45)
      ) {
        setTile(tiles, width, height, x, y, 'tree');
      }
    }
  }

  // Central cobblestone plaza
  for (let y = 8; y <= 14; y++) {
    for (let x = 10; x <= 21; x++) {
      setTile(tiles, width, height, x, y, 'cobble');
    }
  }
  // North-South & East-West roads
  for (let y = 3; y <= 18; y++) {
    setTile(tiles, width, height, 15, y, 'cobble');
    setTile(tiles, width, height, 16, y, 'cobble');
  }
  for (let x = 4; x <= 27; x++) {
    setTile(tiles, width, height, x, 11, 'cobble');
  }

  // Central Bonfire
  setTile(tiles, width, height, 15, 11, 'bonfire');

  // Frozen pond with wooden bridge on the east side
  for (let y = 14; y <= 18; y++) {
    for (let x = 23; x <= 28; x++) {
      setTile(tiles, width, height, x, y, 'water');
    }
  }
  setTile(tiles, width, height, 25, 14, 'bridge');
  setTile(tiles, width, height, 25, 15, 'bridge');
  setTile(tiles, width, height, 25, 16, 'bridge');
  setTile(tiles, width, height, 25, 17, 'bridge');
  setTile(tiles, width, height, 25, 18, 'bridge');

  // Helper to stamp a small walkable timber building with a service tile
  const stampBuilding = (
    bx: number,
    by: number,
    bw: number,
    bh: number,
    doorX: number,
    doorY: number,
    serviceX: number,
    serviceY: number,
    serviceTile: TileType,
  ) => {
    for (let y = by; y < by + bh; y++) {
      for (let x = bx; x < bx + bw; x++) {
        const border = x === bx || y === by || x === bx + bw - 1 || y === by + bh - 1;
        setTile(tiles, width, height, x, y, border ? 'wall' : 'wood_floor');
      }
    }
    setTile(tiles, width, height, doorX, doorY, 'door_open');
    setTile(tiles, width, height, serviceX, serviceY, serviceTile);
  };

  // North row: Smithy, Temple of Tyr, Sage/Runemaster
  stampBuilding(4, 3, 6, 5, 7, 7, 7, 5, 'shop_smithy');
  stampBuilding(12, 2, 7, 5, 15, 6, 15, 4, 'shop_temple');
  stampBuilding(21, 3, 6, 5, 23, 7, 23, 5, 'shop_sage');

  // West/South/East buildings: Alchemist, General Goods, Dwarven Vault, Mead Hall
  stampBuilding(4, 13, 6, 5, 7, 13, 7, 15, 'shop_alchemist');
  stampBuilding(11, 15, 6, 5, 14, 15, 14, 17, 'shop_general');
  stampBuilding(18, 15, 5, 5, 20, 15, 20, 17, 'shop_bank');
  stampBuilding(23, 9, 6, 4, 23, 11, 26, 10, 'shop_tavern');

  // Clear entrance paths from doors to main cobble roads
  for (let y = 7; y <= 11; y++) {
    setTile(tiles, width, height, 7, y, 'cobble');
    setTile(tiles, width, height, 23, y, 'cobble');
  }
  for (let y = 11; y <= 13; y++) {
    setTile(tiles, width, height, 7, y, 'cobble');
  }
  setTile(tiles, width, height, 14, 14, 'cobble');
  setTile(tiles, width, height, 20, 14, 'cobble');
  setTile(tiles, width, height, 22, 11, 'cobble');

  // Dungeon entrance gate at North-West edge & Runestone Waygate at Plaza edge
  const stairsDown = { x: 16, y: 8 };
  setTile(tiles, width, height, stairsDown.x, stairsDown.y, 'stairs_down');

  const waygatePos = { x: 13, y: 11 };
  setTile(tiles, width, height, waygatePos.x, waygatePos.y, 'waygate');

  return {
    depth: 0,
    biome: 'village',
    width,
    height,
    tiles,
    explored: new Array<boolean>(width * height).fill(true),
    visible: new Array<boolean>(width * height).fill(true),
    monsters: [],
    groundItems: [],
    traps: [],
    shrines: [],
    telegraphs: [],
    cursedChests: [],
    stairsDown,
    waygatePos,
  };
}

export function spawnMonsterFromTemplate(
  tpl: MonsterTemplate,
  x: number,
  y: number,
  depth: number,
  rng: RNG,
): MonsterInstance {
  // Steady floor scaling F1–20, steeper endless abyss scaling beyond F20
  const extraScale =
    depth > 20
      ? 1 + 19 * 0.055 + (depth - 20) * 0.11
      : 1 + Math.max(0, depth - 1) * 0.055;
  const maxHp = Math.round(tpl.maxHp * extraScale);
  const dmgScale =
    depth > 20
      ? 1 + 19 * 0.04 + (depth - 20) * 0.08
      : 1 + Math.max(0, depth - 1) * 0.04;

  let name = tpl.name;
  let bossTitle = tpl.bossTitle;
  if (tpl.id === 'boss_abyssal') {
    name = `Nidhogg Ascendant (F${depth})`;
    bossTitle = `Mythic Wyrm of Floor ${depth}`;
  }

  return {
    id: makeUid('mob'),
    templateId: tpl.id,
    name,
    isBoss: Boolean(tpl.isBoss),
    bossTitle,
    spriteKey: tpl.spriteKey,
    x,
    y,
    hp: maxHp,
    maxHp,
    ac: tpl.ac + (depth > 20 ? Math.floor((depth - 20) / 3) : 0),
    damageMin: Math.round(tpl.damageMin * dmgScale),
    damageMax: Math.round(tpl.damageMax * dmgScale),
    damageType: tpl.damageType,
    xpValue: Math.round(tpl.xpValue * (depth > 20 ? 1 + (depth - 20) * 0.12 : 1 + Math.max(0, depth - 1) * 0.04)),
    goldMin: Math.round(tpl.goldMin * (1 + depth * 0.10)),
    goldMax: Math.round(tpl.goldMax * (1 + depth * 0.10)),
    speed: tpl.speed,
    aggroRange: tpl.aggroRange,
    alerted: false,
    cooldownSpell: rng.int(0, 1),
    cooldownTelegraph: rng.int(1, 2),
    rangedSpell: tpl.rangedSpell ? { ...tpl.rangedSpell } : undefined,
    telegraphAttack: tpl.telegraphAttack ? { ...tpl.telegraphAttack } : undefined,
    resistances: tpl.resistances ? { ...tpl.resistances } : undefined,
    statusEffects: [],
  };
}

const ALL_ELITE_AFFIXES: EliteAffix[] = ['molten', 'frozen', 'vampiric', 'thunderstruck'];

export function promoteMonsterElite(
  mob: MonsterInstance,
  tier: 'champion' | 'elite',
  rng: RNG,
): MonsterInstance {
  const count = tier === 'elite' ? 2 : 1;
  const affixes = rng.shuffle(ALL_ELITE_AFFIXES).slice(0, count);
  const hpMult = tier === 'elite' ? 2.2 : 1.6;
  const xpMult = tier === 'elite' ? 2.6 : 1.8;
  const dmgMult = tier === 'elite' ? 1.3 : 1.15;

  mob.eliteTier = tier;
  mob.affixes = affixes;
  mob.name = `${tier === 'elite' ? 'Elite' : 'Champion'} ${mob.name}`;
  mob.maxHp = Math.round(mob.maxHp * hpMult);
  mob.hp = mob.maxHp;
  mob.xpValue = Math.round(mob.xpValue * xpMult);
  mob.damageMin = Math.round(mob.damageMin * dmgMult);
  mob.damageMax = Math.round(mob.damageMax * dmgMult);
  return mob;
}

export function generateDungeonFloor(depth: number, seed: number, resetCount = 0): LevelState {
  const rng = new RNG(seed ^ (depth * 0x9e3779b1) ^ (resetCount * 0x517cc1b7));
  const biomeCfg = getBiomeForDepth(depth);
  const isBossFloor = depth > 0 && depth % 5 === 0;

  const width = isBossFloor ? 42 : Math.min(48, 34 + Math.floor(depth / 3) * 2);
  const height = isBossFloor ? 32 : Math.min(36, 26 + Math.floor(depth / 4) * 2);
  const tiles: TileType[] = new Array<TileType>(width * height).fill('wall');

  const rooms: Room[] = [];
  const targetRooms = isBossFloor ? 9 : 11 + Math.min(6, Math.floor(depth / 3));

  const overlaps = (r: Room) =>
    rooms.some(
      (o) =>
        r.x <= o.x + o.w + 1 &&
        r.x + r.w + 1 >= o.x &&
        r.y <= o.y + o.h + 1 &&
        r.y + r.h + 1 >= o.y,
    );

  const carveRoom = (r: Room, floorTile: TileType = 'floor') => {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        setTile(tiles, width, height, x, y, floorTile);
      }
    }
  };

  // Reserve a grand Boss Chamber on milestone floors
  let bossRoom: Room | null = null;
  if (isBossFloor) {
    const bw = 11;
    const bh = 9;
    const bx = width - bw - 3;
    const by = Math.floor((height - bh) / 2);
    bossRoom = {
      x: bx,
      y: by,
      w: bw,
      h: bh,
      cx: Math.floor(bx + bw / 2),
      cy: Math.floor(by + bh / 2),
    };
    rooms.push(bossRoom);
    carveRoom(bossRoom);
  }

  for (let attempt = 0; attempt < 160 && rooms.length < targetRooms; attempt++) {
    const rw = rng.int(4, 8);
    const rh = rng.int(4, 7);
    const rx = rng.int(2, width - rw - 3);
    const ry = rng.int(2, height - rh - 3);
    const room: Room = {
      x: rx,
      y: ry,
      w: rw,
      h: rh,
      cx: Math.floor(rx + rw / 2),
      cy: Math.floor(ry + rh / 2),
    };
    if (!overlaps(room)) {
      rooms.push(room);
      carveRoom(room);
    }
  }

  // Fallback in the unlikely case few rooms placed
  if (rooms.length < 3) {
    const fallback: Room = { x: 3, y: 3, w: 8, h: 6, cx: 7, cy: 6 };
    rooms.push(fallback);
    carveRoom(fallback);
  }

  // Sort rooms left-to-right (keeping bossRoom last if present)
  const normalRooms = bossRoom ? rooms.filter((r) => r !== bossRoom) : rooms;
  normalRooms.sort((a, b) => a.cx - b.cx);
  const orderedRooms = bossRoom ? [...normalRooms, bossRoom] : normalRooms;

  const carveCorridor = (x1: number, y1: number, x2: number, y2: number) => {
    let cx = x1;
    let cy = y1;
    const horizFirst = rng.chance(0.5);
    const stepX = () => {
      while (cx !== x2) {
        setTile(tiles, width, height, cx, cy, 'floor');
        cx += cx < x2 ? 1 : -1;
      }
    };
    const stepY = () => {
      while (cy !== y2) {
        setTile(tiles, width, height, cx, cy, 'floor');
        cy += cy < y2 ? 1 : -1;
      }
    };
    if (horizFirst) {
      stepX();
      stepY();
    } else {
      stepY();
      stepX();
    }
    setTile(tiles, width, height, x2, y2, 'floor');
  };

  for (let i = 1; i < orderedRooms.length; i++) {
    const a = orderedRooms[i - 1];
    const b = orderedRooms[i];
    carveCorridor(a.cx, a.cy, b.cx, b.cy);
  }
  // Add 1-2 extra loops for tactical flanking
  if (orderedRooms.length >= 4) {
    const loopA = orderedRooms[0];
    const loopB = orderedRooms[Math.min(orderedRooms.length - 1, 2)];
    carveCorridor(loopA.cx, loopA.cy, loopB.cx, loopB.cy);
  }

  // Biome flavor tiles (ice patches in Jotunheim, lava pools with bridges in Muspelheim, doors)
  for (const r of orderedRooms) {
    if (r === orderedRooms[0] || r === bossRoom) continue;
    if (biomeCfg.id === 'jotunheim' && r.w >= 6 && r.h >= 5 && rng.chance(0.45)) {
      for (let y = r.y + 1; y < r.y + r.h - 1; y++) {
        for (let x = r.x + 1; x < r.x + r.w - 1; x++) {
          if (rng.chance(0.4)) setTile(tiles, width, height, x, y, 'ice');
        }
      }
    }
    if (biomeCfg.id === 'muspelheim' && r.w >= 6 && r.h >= 6 && rng.chance(0.4)) {
      // Corner decorative lava tiles that never block center corridors
      setTile(tiles, width, height, r.x + 1, r.y + 1, 'lava');
      setTile(tiles, width, height, r.x + r.w - 2, r.y + r.h - 2, 'lava');
    }
  }

  // Place stairs
  const startRoom = orderedRooms[0];
  const endRoom = orderedRooms[orderedRooms.length - 1];
  const stairsUp = { x: startRoom.cx, y: startRoom.cy };
  const stairsDown = isBossFloor
    ? { x: endRoom.cx + 3, y: endRoom.cy }
    : { x: endRoom.cx, y: endRoom.cy };

  setTile(tiles, width, height, stairsUp.x, stairsUp.y, 'stairs_up');
  setTile(tiles, width, height, stairsDown.x, stairsDown.y, 'stairs_down');

  // Waygate on every floor (adjacent to stairsUp in startRoom)
  let waygatePos: { x: number; y: number } | undefined;
  for (const [ox, oy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const wx = stairsUp.x + ox;
    const wy = stairsUp.y + oy;
    if (
      wx > 0 &&
      wy > 0 &&
      wx < width - 1 &&
      wy < height - 1 &&
      !(wx === stairsDown.x && wy === stairsDown.y) &&
      isWalkableTile(tiles[wy * width + wx])
    ) {
      waygatePos = { x: wx, y: wy };
      setTile(tiles, width, height, wx, wy, 'waygate');
      break;
    }
  }

  // Verify connectivity via BFS from stairsUp; carve emergency corridor if anything was cut off
  const checkConnected = (): boolean => {
    const visited = new Uint8Array(width * height);
    const q: number[] = [stairsUp.y * width + stairsUp.x];
    visited[q[0]] = 1;
    let head = 0;
    while (head < q.length) {
      const c = q[head++];
      const cx = c % width;
      const cy = Math.floor(c / width);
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
        if (!visited[idx] && isWalkableTile(tiles[idx])) {
          visited[idx] = 1;
          q.push(idx);
        }
      }
    }
    for (const r of orderedRooms) {
      if (!visited[r.cy * width + r.cx]) return false;
    }
    return visited[stairsDown.y * width + stairsDown.x] === 1;
  };

  if (!checkConnected()) {
    for (let i = 1; i < orderedRooms.length; i++) {
      carveCorridor(
        orderedRooms[i - 1].cx,
        orderedRooms[i - 1].cy,
        orderedRooms[i].cx,
        orderedRooms[i].cy,
      );
    }
    setTile(tiles, width, height, stairsUp.x, stairsUp.y, 'stairs_up');
    setTile(tiles, width, height, stairsDown.x, stairsDown.y, 'stairs_down');
  }

  const level: LevelState = {
    depth,
    biome: biomeCfg.id,
    width,
    height,
    tiles,
    explored: new Array<boolean>(width * height).fill(false),
    visible: new Array<boolean>(width * height).fill(false),
    monsters: [],
    groundItems: [],
    traps: [],
    shrines: [],
    telegraphs: [],
    cursedChests: [],
    stairsUp,
    stairsDown,
    waygatePos,
  };

  const occupied = new Set<string>([
    `${stairsUp.x},${stairsUp.y}`,
    `${stairsDown.x},${stairsDown.y}`,
  ]);
  if (waygatePos) occupied.add(`${waygatePos.x},${waygatePos.y}`);

  const findFreeTileInRoom = (r: Room): { x: number; y: number } | null => {
    for (let t = 0; t < 20; t++) {
      const fx = rng.int(r.x, r.x + r.w - 1);
      const fy = rng.int(r.y, r.y + r.h - 1);
      const key = `${fx},${fy}`;
      if (!occupied.has(key) && isWalkableTile(tiles[fy * width + fx])) {
        occupied.add(key);
        return { x: fx, y: fy };
      }
    }
    return null;
  };

  // Spawn milestone Boss in Boss Chamber
  if (isBossFloor && bossRoom && biomeCfg.bossTemplateId) {
    const bossTpl = MONSTER_TEMPLATES[biomeCfg.bossTemplateId];
    if (bossTpl) {
      const bx = bossRoom.cx;
      const by = bossRoom.cy;
      occupied.add(`${bx},${by}`);
      level.monsters.push(spawnMonsterFromTemplate(bossTpl, bx, by, depth, rng));

      // Guarded mythic chest / loot behind the boss
      const chestPos = findFreeTileInRoom(bossRoom);
      if (chestPos) {
        level.groundItems.push({
          id: makeUid('gnd'),
          x: chestPos.x,
          y: chestPos.y,
          item: createItem(pickRandomLootTemplate(depth + 3, rng), rng, {
            depth: depth + 2,
            allowMythic: true,
          }),
        });
      }
      const goldPos = findFreeTileInRoom(bossRoom);
      if (goldPos) {
        level.groundItems.push({
          id: makeUid('gnd'),
          x: goldPos.x,
          y: goldPos.y,
          gold: rng.int(75, 160) + depth * 12,
        });
      }
    }
  }

  // Spawn regular monsters across rooms (skip startRoom)
  const pool = getMonsterPoolForBiome(biomeCfg.id);
  for (let i = 1; i < orderedRooms.length; i++) {
    const r = orderedRooms[i];
    if (r === bossRoom) continue;
    const count = rng.int(1, depth >= 6 ? 3 : 2);
    for (let c = 0; c < count; c++) {
      const pos = findFreeTileInRoom(r);
      if (!pos) break;
      const tpl = rng.pick(pool);
      const mob = spawnMonsterFromTemplate(tpl, pos.x, pos.y, depth, rng);
      if (depth >= 2) {
        const roll = rng.next();
        if (roll < 0.06) promoteMonsterElite(mob, 'elite', rng);
        else if (roll < 0.20) promoteMonsterElite(mob, 'champion', rng);
      }
      level.monsters.push(mob);
    }

    // Loot piles & Gold
    if (rng.chance(0.55)) {
      const pos = findFreeTileInRoom(r);
      if (pos) {
        if (rng.chance(0.55)) {
          level.groundItems.push({
            id: makeUid('gnd'),
            x: pos.x,
            y: pos.y,
            item: createItem(pickRandomLootTemplate(depth, rng), rng, { depth }),
          });
        } else {
          level.groundItems.push({
            id: makeUid('gnd'),
            x: pos.x,
            y: pos.y,
            gold: rng.int(12, 35) + depth * 4,
          });
        }
      }
    }

    // Occasional Shrine
    if (rng.chance(0.14) && level.shrines.length < 2) {
      const pos = findFreeTileInRoom(r);
      if (pos) {
        setTile(tiles, width, height, pos.x, pos.y, 'shrine');
        const kinds: ShrineInstance['kind'][] = ['odin', 'thor', 'freya', 'tyr'];
        level.shrines.push({
          id: makeUid('shr'),
          x: pos.x,
          y: pos.y,
          kind: rng.pick(kinds),
          used: false,
        });
      }
    }

    // Traps
    if (rng.chance(0.32)) {
      const pos = findFreeTileInRoom(r);
      if (pos) {
        const trapKinds: TrapKind[] = ['spike', 'frost', 'flame', 'teleport', 'alarm'];
        level.traps.push({
          id: makeUid('trp'),
          x: pos.x,
          y: pos.y,
          kind: rng.pick(trapKinds),
          revealed: false,
          triggered: false,
        });
      }
    }
  }

  // Golden Loot-Dwarf (25% chance per floor)
  if (orderedRooms.length > 2 && rng.chance(0.25)) {
    const dwarfRoom = rng.pick(orderedRooms.slice(1));
    const dPos = findFreeTileInRoom(dwarfRoom);
    if (dPos) {
      const dwarf = spawnMonsterFromTemplate(MONSTER_TEMPLATES.treasure_dwarf, dPos.x, dPos.y, depth, rng);
      dwarf.isLootDwarf = true;
      dwarf.escapeTurns = 10;
      level.monsters.push(dwarf);
    }
  }

  // Cursed Runic Chest (40% chance per floor)
  if (orderedRooms.length > 2 && rng.chance(0.40)) {
    const chestRoom = rng.pick(orderedRooms.slice(1));
    if (chestRoom !== bossRoom) {
      const cPos = findFreeTileInRoom(chestRoom);
      if (cPos) {
        setTile(tiles, width, height, cPos.x, cPos.y, 'cursed_chest');
        level.cursedChests.push({
          id: makeUid('cc'),
          x: cPos.x,
          y: cPos.y,
          activated: false,
        });
      }
    }
  }

  // Destructible Crates & Explosive Mining Kegs (interior tiles so doorways stay clear)
  const interiorFreeTile = (r: Room): { x: number; y: number } | null => {
    for (let t = 0; t < 10; t++) {
      const pos = findFreeTileInRoom(r);
      if (!pos) return null;
      if (pos.x > r.x && pos.x < r.x + r.w - 1 && pos.y > r.y && pos.y < r.y + r.h - 1) {
        return pos;
      }
    }
    return null;
  };

  let cratesPlaced = 0;
  let kegsPlaced = 0;
  for (let i = 1; i < orderedRooms.length; i++) {
    const r = orderedRooms[i];
    if (cratesPlaced < 4 && rng.chance(0.42)) {
      const pos = interiorFreeTile(r);
      if (pos) {
        setTile(tiles, width, height, pos.x, pos.y, 'crate');
        cratesPlaced++;
      }
    }
    if (kegsPlaced < 2 && rng.chance(0.26)) {
      const pos = interiorFreeTile(r);
      if (pos) {
        setTile(tiles, width, height, pos.x, pos.y, 'explosive_keg');
        kegsPlaced++;
      }
    }
  }

  // Loki's Bargain Altar (55% chance per dungeon floor)
  if (orderedRooms.length > 2 && rng.chance(0.55)) {
    const bargainRoom = rng.pick(orderedRooms.slice(1));
    if (bargainRoom !== bossRoom) {
      const bPos = findFreeTileInRoom(bargainRoom);
      if (bPos) {
        setTile(tiles, width, height, bPos.x, bPos.y, 'bargain_altar');
      }
    }
  }

  return level;
}
