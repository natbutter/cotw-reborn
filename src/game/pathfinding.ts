import { isWalkableTile } from './fov';
import { canAddItemToInventory } from './inventory';
import type { GameState, LevelState } from './types';

export interface PathStep {
  x: number;
  y: number;
}

const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
];

export function findPath(
  level: LevelState,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  opts: {
    avoidMonsters?: boolean;
    avoidTraps?: boolean;
    allowTargetMonster?: boolean;
    requireExplored?: boolean;
    maxNodes?: number;
  } = {},
): PathStep[] | null {
  if (sx === tx && sy === ty) return [];
  const { width, height, tiles, explored, monsters, traps } = level;
  if (tx < 0 || ty < 0 || tx >= width || ty >= height) return null;
  if (!isWalkableTile(tiles[ty * width + tx])) return null;

  const monsterMap = new Set<number>();
  if (opts.avoidMonsters) {
    for (const m of monsters) {
      if (opts.allowTargetMonster && m.x === tx && m.y === ty) continue;
      monsterMap.add(m.y * width + m.x);
    }
  }

  const trapMap = new Set<number>();
  if (opts.avoidTraps) {
    for (const tr of traps) {
      if (tr.revealed && !tr.triggered && !(tr.x === tx && tr.y === ty)) {
        trapMap.add(tr.y * width + tr.x);
      }
    }
  }

  const startIdx = sy * width + sx;
  const goalIdx = ty * width + tx;

  const gScore = new Float32Array(width * height).fill(Infinity);
  const fScore = new Float32Array(width * height).fill(Infinity);
  const cameFrom = new Int32Array(width * height).fill(-1);
  const closed = new Uint8Array(width * height);
  const open: number[] = [startIdx];

  gScore[startIdx] = 0;
  fScore[startIdx] = Math.max(Math.abs(tx - sx), Math.abs(ty - sy));

  let expansions = 0;
  const maxNodes = opts.maxNodes ?? 2400;

  while (open.length > 0 && expansions < maxNodes) {
    expansions++;
    let bestPos = 0;
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestPos]]) bestPos = i;
    }
    const cur = open[bestPos];
    open.splice(bestPos, 1);

    if (cur === goalIdx) {
      const path: PathStep[] = [];
      let p = cur;
      while (p !== startIdx && p !== -1) {
        path.push({ x: p % width, y: Math.floor(p / width) });
        p = cameFrom[p];
      }
      path.reverse();
      return path;
    }

    closed[cur] = 1;
    const cx = cur % width;
    const cy = Math.floor(cur / width);

    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (closed[nIdx]) continue;
      if (!isWalkableTile(tiles[nIdx])) continue;
      if (opts.requireExplored && !explored[nIdx] && nIdx !== goalIdx) continue;
      if (monsterMap.has(nIdx)) continue;
      if (trapMap.has(nIdx)) continue;

      // Prevent diagonal corner-cutting through solid walls
      if (dx !== 0 && dy !== 0) {
        if (
          !isWalkableTile(tiles[cy * width + nx]) ||
          !isWalkableTile(tiles[ny * width + cx])
        ) {
          continue;
        }
      }

      const stepCost = dx !== 0 && dy !== 0 ? 1.05 : 1.0;
      const tentativeG = gScore[cur] + stepCost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = cur;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.max(Math.abs(tx - nx), Math.abs(ty - ny));
        if (!open.includes(nIdx)) {
          open.push(nIdx);
        }
      }
    }
  }

  return null;
}

export function findAutoExploreStep(
  state: GameState,
): { dx: number; dy: number; reason?: string } | { stopReason: string } {
  const level = state.levels[state.currentDepth];
  const { player } = state;
  const { width, height, tiles, explored, visible, monsters, groundItems, traps, telegraphs } = level;

  // Safety checks first
  for (const m of monsters) {
    if (visible[m.y * width + m.x]) {
      return { stopReason: `Enemy spotted: ${m.name}!` };
    }
  }
  if (telegraphs.length > 0) {
    return { stopReason: 'Danger telegraph active!' };
  }
  if (player.hp < Math.ceil(player.maxHp * 0.35)) {
    return { stopReason: 'Low HP — rest or heal before auto-exploring.' };
  }

  const startIdx = player.y * width + player.x;
  const visited = new Uint8Array(width * height);
  const parent = new Int32Array(width * height).fill(-1);
  const queue: number[] = [startIdx];
  visited[startIdx] = 1;

  const trapSet = new Set<number>();
  for (const t of traps) {
    if (t.revealed && !t.triggered) trapSet.add(t.y * width + t.x);
  }

  const lootSet = new Set<number>();
  for (const g of groundItems) {
    const idx = g.y * width + g.x;
    if (explored[idx] && (g.gold || (g.item && canAddItemToInventory(player, g.item)))) {
      lootSet.add(idx);
    }
  }

  let targetIdx = -1;
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    if (cur !== startIdx) {
      if (!explored[cur] || lootSet.has(cur)) {
        targetIdx = cur;
        break;
      }
    }
    const cx = cur % width;
    const cy = Math.floor(cur / width);

    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (visited[nIdx]) continue;
      if (!isWalkableTile(tiles[nIdx])) continue;
      if (trapSet.has(nIdx)) continue;
      if (dx !== 0 && dy !== 0) {
        if (!isWalkableTile(tiles[cy * width + nx]) || !isWalkableTile(tiles[ny * width + cx])) {
          continue;
        }
      }
      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue.push(nIdx);
    }
  }

  if (targetIdx === -1) {
    if (level.stairsDown) {
      if (player.x === level.stairsDown.x && player.y === level.stairsDown.y) {
        return { stopReason: 'Floor explored — standing on Stairs Down!' };
      }
      const pathToStairs = findPath(level, player.x, player.y, level.stairsDown.x, level.stairsDown.y, {
        avoidMonsters: true,
        avoidTraps: true,
      });
      if (pathToStairs && pathToStairs.length > 0) {
        return {
          dx: pathToStairs[0].x - player.x,
          dy: pathToStairs[0].y - player.y,
          reason: 'heading_to_stairs',
        };
      }
    }
    return { stopReason: 'Floor fully explored.' };
  }

  // Reconstruct first step from startIdx
  let step = targetIdx;
  while (parent[step] !== -1 && parent[step] !== startIdx) {
    step = parent[step];
  }
  const sx = step % width;
  const sy = Math.floor(step / width);
  return { dx: sx - player.x, dy: sy - player.y };
}

export function isFloorFullyExplored(state: GameState): boolean {
  const level = state.levels[state.currentDepth];
  if (!level || state.currentDepth === 0) return false;
  const { width, height, tiles, explored } = level;
  const startIdx = state.player.y * width + state.player.x;
  const visited = new Uint8Array(width * height);
  const queue: number[] = [startIdx];
  visited[startIdx] = 1;
  let head = 0;

  while (head < queue.length) {
    const cur = queue[head++];
    if (!explored[cur]) return false;
    const cx = cur % width;
    const cy = Math.floor(cur / width);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nIdx = ny * width + nx;
      if (visited[nIdx] || !isWalkableTile(tiles[nIdx])) continue;
      if (dx !== 0 && dy !== 0) {
        if (!isWalkableTile(tiles[cy * width + nx]) || !isWalkableTile(tiles[ny * width + cx])) {
          continue;
        }
      }
      visited[nIdx] = 1;
      queue.push(nIdx);
    }
  }
  return true;
}
