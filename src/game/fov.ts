import type { LevelState, TileType } from './types';

export function isOpaqueTile(tile: TileType): boolean {
  return tile === 'wall' || tile === 'tree' || tile === 'door_closed' || tile === 'void';
}

export function isWalkableTile(tile: TileType): boolean {
  return (
    tile !== 'void' &&
    tile !== 'wall' &&
    tile !== 'tree' &&
    tile !== 'water' &&
    tile !== 'lava' &&
    tile !== 'crate' &&
    tile !== 'explosive_keg'
  );
}

export function computeFov(
  level: LevelState,
  originX: number,
  originY: number,
  radius: number,
): void {
  const { width, height, tiles, visible, explored } = level;
  visible.fill(false);

  const inBounds = (x: number, y: number) => x >= 0 && y >= 0 && x < width && y < height;
  const setVisible = (x: number, y: number) => {
    if (!inBounds(x, y)) return;
    const idx = y * width + x;
    visible[idx] = true;
    explored[idx] = true;
  };

  setVisible(originX, originY);

  const multipliers = [
    [1, 0, 0, -1, -1, 0, 0, 1],
    [0, 1, -1, 0, 0, -1, 1, 0],
    [0, 1, 1, 0, 0, -1, -1, 0],
    [1, 0, 0, 1, -1, 0, 0, -1],
  ];

  const castLight = (
    row: number,
    startSlope: number,
    endSlope: number,
    xx: number,
    xy: number,
    yx: number,
    yy: number,
  ) => {
    if (startSlope < endSlope) return;
    let nextStart = startSlope;
    for (let i = row; i <= radius; i++) {
      let blocked = false;
      const dy = -i;
      for (let dx = -i; dx <= 0; dx++) {
        const lSlope = (dx - 0.5) / (dy + 0.5);
        const rSlope = (dx + 0.5) / (dy - 0.5);
        if (startSlope < rSlope) continue;
        if (endSlope > lSlope) break;

        const sax = dx * xx + dy * xy;
        const say = dx * yx + dy * yy;
        const ax = originX + sax;
        const ay = originY + say;
        if (!inBounds(ax, ay)) continue;

        const distSq = dx * dx + dy * dy;
        if (distSq <= radius * radius) {
          setVisible(ax, ay);
        }

        const opaque = isOpaqueTile(tiles[ay * width + ax]);
        if (blocked) {
          if (opaque) {
            nextStart = rSlope;
          } else {
            blocked = false;
            startSlope = nextStart;
          }
        } else if (opaque && i < radius) {
          blocked = true;
          castLight(i + 1, startSlope, lSlope, xx, xy, yx, yy);
          nextStart = rSlope;
        }
      }
      if (blocked) break;
    }
  };

  for (let oct = 0; oct < 8; oct++) {
    castLight(
      1,
      1.0,
      0.0,
      multipliers[0][oct],
      multipliers[1][oct],
      multipliers[2][oct],
      multipliers[3][oct],
    );
  }
}

export function getLinePoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  let cx = x0;
  let cy = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    points.push({ x: cx, y: cy });
    if (cx === x1 && cy === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
  return points;
}

export function hasLineOfSight(level: LevelState, x0: number, y0: number, x1: number, y1: number): boolean {
  const pts = getLinePoints(x0, y0, x1, y1);
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    if (p.x < 0 || p.y < 0 || p.x >= level.width || p.y >= level.height) return false;
    if (isOpaqueTile(level.tiles[p.y * level.width + p.x])) return false;
  }
  return true;
}
