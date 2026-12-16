import { getBiomeForDepth } from '../game/data/biomes';
import { ITEM_TEMPLATES } from '../game/data/items';
import { isWalkableTile } from '../game/fov';
import type { DamageType, GameState, ShopId, TileType, VisualEvent } from '../game/types';
import { hash2d } from './artUtils';
import { getSpriteAtlas } from './sprites';

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  duration: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  duration: number;
}

interface WeatherMote {
  nx: number; // normalized viewport 0..1
  ny: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

interface ProjectileAnim {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  damageType: DamageType;
  age: number;
  duration: number;
}

interface SlashArcAnim {
  x: number;
  y: number;
  angle: number;
  color: string;
  age: number;
  duration: number;
}

interface ShockwaveAnim {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  age: number;
  duration: number;
}

interface HitFlash {
  x: number;
  y: number;
  age: number;
  duration: number;
}

interface FloorDecal {
  depth: number;
  x: number;
  y: number;
  kind: 'blood' | 'scorch' | 'frost';
  seed: number;
}

interface CoinFountainCoin {
  sx: number;
  sy: number;
  peakX: number;
  peakY: number;
  age: number;
  delay: number;
  duration: number;
}

const DMG_COLORS: Record<DamageType, string> = {
  physical: '#f87171',
  fire: '#fb923c',
  frost: '#38bdf8',
  lightning: '#fde047',
  poison: '#84cc16',
  arcane: '#c084fc',
};

const SHOP_SHORT_LABELS: Record<ShopId, string> = {
  shop_smithy: 'Smithy',
  shop_alchemist: 'Alchemist',
  shop_general: 'Outfitter',
  shop_sage: 'Runehall',
  shop_temple: 'Temple',
  shop_bank: 'Vault',
  shop_tavern: 'Mead Hall',
};

export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private zoom = 1.25;
  private camX = 0;
  private camY = 0;
  private camInitialized = false;

  private playerTweenFromX = 0;
  private playerTweenFromY = 0;
  private playerTweenTime = 1;
  private playerFacing: -1 | 1 = 1;
  private lungeDx = 0;
  private lungeDy = 0;
  private lungeTime = 1;
  private shakeTime = 0;
  private flashColor = '';
  private flashTime = 0;

  private floatTexts: FloatingText[] = [];
  private particles: Particle[] = [];
  private projectiles: ProjectileAnim[] = [];
  private slashArcs: SlashArcAnim[] = [];
  private shockwaves: ShockwaveAnim[] = [];
  private weatherMotes: WeatherMote[] = [];
  private hitFlashes: HitFlash[] = [];
  private floorDecals: FloorDecal[] = [];
  private coinFountains: CoinFountainCoin[] = [];
  private hitstopTime = 0;
  private currentRenderDepth = 0;

  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;
  private hitCanvas: HTMLCanvasElement;
  private hitCtx: CanvasRenderingContext2D;
  private ditherPattern: CanvasPattern | null = null;

  private targetHighlightTiles: Array<{ x: number; y: number }> = [];
  private hoverTile: { x: number; y: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d')!;
    this.hitCanvas = document.createElement('canvas');
    this.hitCanvas.width = 64;
    this.hitCanvas.height = 64;
    this.hitCtx = this.hitCanvas.getContext('2d')!;
    this.ditherPattern = this.buildDitherPattern();
    for (let i = 0; i < 42; i++) {
      this.weatherMotes.push({
        nx: Math.random(),
        ny: Math.random(),
        vx: (Math.random() - 0.5) * 0.04,
        vy: 0.02 + Math.random() * 0.05,
        size: 1.5 + Math.random() * 1.5,
        alpha: 0.28 + Math.random() * 0.45,
      });
    }
  }

  private buildDitherPattern(): CanvasPattern | null {
    const p = document.createElement('canvas');
    p.width = 4;
    p.height = 4;
    const pctx = p.getContext('2d')!;
    pctx.fillStyle = 'rgba(7, 9, 17, 0.38)';
    pctx.fillRect(0, 0, 1, 1);
    pctx.fillRect(2, 2, 1, 1);
    pctx.fillRect(2, 0, 1, 1);
    pctx.fillRect(0, 2, 1, 1);
    return this.ctx.createPattern(p, 'repeat');
  }

  setZoom(zoom: number) {
    this.zoom = zoom;
  }

  setTargetHighlights(tiles: Array<{ x: number; y: number }>) {
    this.targetHighlightTiles = tiles;
  }

  setHoverTile(tile: { x: number; y: number } | null) {
    this.hoverTile = tile;
  }

  private getTilePx(dpr: number): number {
    return Math.round(38 * this.zoom * dpr);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  ingestEvents(events: VisualEvent[]) {
    for (const ev of events) {
      if (ev.type === 'move' && ev.fromX !== undefined && ev.fromY !== undefined) {
        this.playerTweenFromX = ev.fromX;
        this.playerTweenFromY = ev.fromY;
        this.playerTweenTime = 0;
        if (ev.toX !== undefined && ev.toX !== ev.fromX) {
          this.playerFacing = ev.toX < ev.fromX ? -1 : 1;
        }
      } else if (
        ev.type === 'lunge' &&
        ev.fromX !== undefined &&
        ev.fromY !== undefined &&
        ev.toX !== undefined &&
        ev.toY !== undefined
      ) {
        this.lungeDx = (ev.toX - ev.fromX) * 0.42;
        this.lungeDy = (ev.toY - ev.fromY) * 0.42;
        this.lungeTime = 0;
        if (ev.toX !== ev.fromX) {
          this.playerFacing = ev.toX < ev.fromX ? -1 : 1;
        }
        this.slashArcs.push({
          x: ev.toX,
          y: ev.toY,
          angle: Math.atan2(ev.toY - ev.fromY, ev.toX - ev.fromX),
          color: '#f8fafc',
          age: 0,
          duration: 0.2,
        });
        this.hitFlashes.push({ x: ev.toX, y: ev.toY, age: 0, duration: 0.11 });
        this.pushDecal(ev.toX, ev.toY, 'blood');
      } else if (ev.type === 'float_text' && ev.x !== undefined && ev.y !== undefined && ev.text) {
        this.floatTexts.push({
          x: ev.x,
          y: ev.y,
          text: ev.text,
          color: ev.color ?? '#f8fafc',
          age: 0,
          duration: 0.95,
        });
      } else if (
        ev.type === 'projectile' &&
        ev.fromX !== undefined &&
        ev.fromY !== undefined &&
        ev.toX !== undefined &&
        ev.toY !== undefined
      ) {
        const dtType = ev.damageType ?? 'arcane';
        const col = DMG_COLORS[dtType];
        this.projectiles.push({
          fromX: ev.fromX,
          fromY: ev.fromY,
          toX: ev.toX,
          toY: ev.toY,
          color: col,
          damageType: dtType,
          age: 0,
          duration: dtType === 'lightning' ? 0.16 : 0.2,
        });
        this.spawnBurst(ev.toX, ev.toY, col, 12);
        this.hitFlashes.push({ x: ev.toX, y: ev.toY, age: 0, duration: 0.11 });
        if (dtType === 'fire' || dtType === 'frost') {
          this.pushDecal(ev.toX, ev.toY, dtType === 'fire' ? 'scorch' : 'frost');
        }
      } else if (ev.type === 'aoe' && ev.x !== undefined && ev.y !== undefined) {
        const col = DMG_COLORS[ev.damageType ?? 'fire'];
        const rad = ev.radius ?? 2;
        this.spawnBurst(ev.x, ev.y, col, 30, rad * 1.45);
        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          maxRadius: rad + 0.6,
          color: col,
          age: 0,
          duration: 0.34,
        });
        if (ev.damageType === 'fire' || ev.damageType === 'frost') {
          this.pushDecal(ev.x, ev.y, ev.damageType === 'fire' ? 'scorch' : 'frost');
        }
      } else if (ev.type === 'shake') {
        this.shakeTime = 0.22;
      } else if (ev.type === 'hitstop') {
        this.hitstopTime = 0.045;
      } else if (ev.type === 'coin_fountain' && ev.x !== undefined && ev.y !== undefined) {
        const total = Math.min(14, ev.count ?? 8);
        for (let i = 0; i < total; i++) {
          const ang = (i / total) * Math.PI * 2 + Math.random() * 0.4;
          const dist = 0.7 + Math.random() * 1.1;
          this.coinFountains.push({
            sx: ev.x + 0.5,
            sy: ev.y + 0.5,
            peakX: ev.x + 0.5 + Math.cos(ang) * dist,
            peakY: ev.y + 0.5 + Math.sin(ang) * dist - 0.35,
            age: 0,
            delay: i * 0.035,
            duration: 0.62,
          });
        }
      } else if (ev.type === 'flash') {
        this.flashColor = ev.color ?? 'rgba(220,38,38,0.3)';
        this.flashTime = 0.18;
      }
    }
  }

  private spawnBurst(tx: number, ty: number, color: string, count: number, spread = 1.6) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.9 + Math.random() * 2.4) * spread;
      this.particles.push({
        x: tx + 0.5,
        y: ty + 0.5,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        size: 2.5 + Math.random() * 3.5,
        age: 0,
        duration: 0.35 + Math.random() * 0.25,
      });
    }
  }

  private pushDecal(x: number, y: number, kind: FloorDecal['kind']) {
    if (this.floorDecals.some((d) => d.depth === this.currentRenderDepth && d.x === x && d.y === y)) {
      return;
    }
    this.floorDecals.push({
      depth: this.currentRenderDepth,
      x,
      y,
      kind,
      seed: Math.floor(Math.random() * 1000),
    });
    if (this.floorDecals.length > 64) {
      this.floorDecals.shift();
    }
  }

  screenToTile(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sx = (clientX - rect.left) * dpr;
    const sy = (clientY - rect.top) * dpr;
    const tilePx = this.getTilePx(dpr);
    const wx = (sx - this.canvas.width / 2) / tilePx + this.camX;
    const wy = (sy - this.canvas.height / 2) / tilePx + this.camY;
    return { x: Math.floor(wx), y: Math.floor(wy) };
  }

  render(state: GameState, rawDt: number, nowSec: number) {
    this.resize();
    this.currentRenderDepth = state.currentDepth;
    const ctx = this.ctx;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const tilePx = this.getTilePx(dpr);
    const level = state.levels[state.currentDepth];
    const biome = getBiomeForDepth(state.currentDepth);
    const { sprites } = getSpriteAtlas();
    const animFrame = Math.floor(nowSec * 2.8) % 2;

    let dt = rawDt;
    if (this.hitstopTime > 0) {
      this.hitstopTime = Math.max(0, this.hitstopTime - rawDt);
      dt = 0;
    }

    // Advance tweens & hit-flashes
    this.playerTweenTime = Math.min(1, this.playerTweenTime + dt / 0.085);
    this.lungeTime = Math.min(1, this.lungeTime + dt / 0.12);
    this.shakeTime = Math.max(0, this.shakeTime - dt);
    this.flashTime = Math.max(0, this.flashTime - dt);
    this.hitFlashes = this.hitFlashes
      .map((hf) => ({ ...hf, age: hf.age + dt }))
      .filter((hf) => hf.age < hf.duration);

    const p = state.player;
    const tweenT = 1 - Math.pow(1 - this.playerTweenTime, 3);
    const lungeFactor = this.lungeTime < 1 ? Math.sin(this.lungeTime * Math.PI) : 0;
    const drawPxX =
      this.playerTweenFromX + (p.x - this.playerTweenFromX) * tweenT + this.lungeDx * lungeFactor;
    const drawPxY =
      this.playerTweenFromY + (p.y - this.playerTweenFromY) * tweenT + this.lungeDy * lungeFactor;

    if (!this.camInitialized) {
      this.camX = p.x + 0.5;
      this.camY = p.y + 0.5;
      this.playerTweenFromX = p.x;
      this.playerTweenFromY = p.y;
      this.camInitialized = true;
    } else {
      const targetCamX = drawPxX + 0.5;
      const targetCamY = drawPxY + 0.5;
      const lerp = 1 - Math.exp(-14 * dt);
      this.camX += (targetCamX - this.camX) * lerp;
      this.camY += (targetCamY - this.camY) * lerp;
    }

    const shakeX = this.shakeTime > 0 ? (Math.random() - 0.5) * 11 * dpr : 0;
    const shakeY = this.shakeTime > 0 ? (Math.random() - 0.5) * 11 * dpr : 0;

    // Crisp nearest-neighbor 16-bit SNES pixel art over deep Style 02 stone void
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#181421';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const halfW = this.canvas.width / 2;
    const halfH = this.canvas.height / 2;
    const originX = Math.round(halfW - this.camX * tilePx + shakeX);
    const originY = Math.round(halfH - this.camY * tilePx + shakeY);

    const minTileX = Math.max(0, Math.floor((0 - originX) / tilePx) - 1);
    const maxTileX = Math.min(level.width - 1, Math.ceil((this.canvas.width - originX) / tilePx) + 1);
    const minTileY = Math.max(0, Math.floor((0 - originY) / tilePx) - 1);
    const maxTileY = Math.min(level.height - 1, Math.ceil((this.canvas.height - originY) / tilePx) + 1);

    const tileAt = (tx: number, ty: number): TileType => {
      if (tx < 0 || ty < 0 || tx >= level.width || ty >= level.height) return 'wall';
      return level.tiles[ty * level.width + tx];
    };

    const hasOpenNeighbor8 = (tx: number, ty: number): boolean => {
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue;
          const nt = tileAt(tx + ox, ty + oy);
          if (nt !== 'wall' && nt !== 'void') return true;
        }
      }
      return false;
    };

    const getTileSprite = (tile: TileType, x: number, y: number): HTMLCanvasElement | undefined => {
      const h = hash2d(x, y, level.depth + 13);
      switch (tile) {
        case 'wall': {
          const south = tileAt(x, y + 1);
          const isSouthOpen = south !== 'wall' && south !== 'void';
          if (level.depth === 0) {
            return isSouthOpen ? sprites.tile_wall_village_front : sprites.tile_wall_village_top;
          }
          if (isSouthOpen) {
            const v = Math.floor(h * 2) % 2;
            return sprites[`tile_wall_front_${biome.id}_${v}`];
          }
          return sprites[`tile_wall_top_${biome.id}_0`];
        }
        case 'floor': {
          if (
            level.depth > 0 &&
            hash2d(x, y, 919) > 0.86 &&
            isWalkableTile(tileAt(x - 1, y)) &&
            isWalkableTile(tileAt(x + 1, y)) &&
            isWalkableTile(tileAt(x, y - 1)) &&
            isWalkableTile(tileAt(x, y + 1)) &&
            sprites[`tile_floor_${biome.id}_rune`]
          ) {
            return sprites[`tile_floor_${biome.id}_rune`];
          }
          const v = Math.floor(h * 4) % 4;
          return sprites[`tile_floor_${biome.id}_${v}`] ?? sprites[`tile_floor_${biome.id}_${v % 2}`];
        }
        case 'snow': {
          const v = Math.floor(h * 2) % 2;
          return sprites[`tile_snow_${v}`];
        }
        case 'cobble':
          return sprites.tile_cobble_0;
        case 'wood_floor':
          return sprites.tile_wood;
        case 'tree': {
          const v = Math.floor(h * 2) % 2;
          return sprites[`tile_tree_${v}`];
        }
        case 'water':
          return sprites[`tile_water_${animFrame}`];
        case 'lava':
          return sprites[`tile_lava_${animFrame}`];
        case 'ice':
          return sprites.tile_ice;
        case 'bridge':
          return sprites.tile_bridge;
        case 'door_closed':
          return sprites.tile_door_closed;
        case 'door_open':
          return sprites.tile_door_open;
        case 'stairs_down':
          return sprites.tile_stairs_down;
        case 'stairs_up':
          return sprites.tile_stairs_up;
        case 'waygate':
          return sprites.tile_waygate;
        case 'bonfire':
          return sprites[`tile_bonfire_${animFrame}`];
        case 'shrine':
          return sprites.tile_shrine;
        case 'cursed_chest':
          return sprites.tile_cursed_chest;
        case 'bargain_altar':
          return sprites.tile_bargain_altar;
        case 'crate':
          return sprites.tile_crate;
        case 'explosive_keg':
          return sprites.tile_explosive_keg;
        case 'shop_smithy':
          return sprites.tile_shop_smithy;
        case 'shop_alchemist':
          return sprites.tile_shop_alchemist;
        case 'shop_general':
          return sprites.tile_shop_general;
        case 'shop_sage':
          return sprites.tile_shop_sage;
        case 'shop_temple':
          return sprites.tile_shop_temple;
        case 'shop_bank':
          return sprites.tile_shop_bank;
        case 'shop_tavern':
          return sprites.tile_shop_tavern;
        default:
          return sprites[`tile_floor_${biome.id}_0`];
      }
    };

    const lightSources: Array<{ wx: number; wy: number; radius: number; color: string }> = [];
    const villageSigns: Array<{ x: number; y: number; label: string; accent: string }> = [];

    // 1. Draw Tiles + 2.5D Cast Wall Shadows + Collect Lights
    for (let y = minTileY; y <= maxTileY; y++) {
      for (let x = minTileX; x <= maxTileX; x++) {
        const idx = y * level.width + x;
        if (!level.explored[idx]) continue;
        const tile = level.tiles[idx];
        const sx = originX + x * tilePx;
        const sy = originY + y * tilePx;

        // Style 02 clean framing: deep uncarved rock stays pure dark void instead of noisy repeated blocks
        if (level.depth > 0 && tile === 'wall' && !hasOpenNeighbor8(x, y)) {
          continue;
        }

        // Draw underlying ground tile for transparent 3D prop tiles
        let baseGround: HTMLCanvasElement | undefined;
        if (tile === 'tree') baseGround = sprites.tile_snow_0;
        else if (tile === 'bonfire' || (tile === 'waygate' && level.depth === 0)) baseGround = sprites.tile_cobble_0;
        else if (tile.startsWith('shop_')) baseGround = sprites.tile_wood;
        else if (
          tile === 'shrine' ||
          tile === 'door_closed' ||
          tile === 'door_open' ||
          tile === 'waygate' ||
          tile === 'cursed_chest' ||
          tile === 'bargain_altar' ||
          tile === 'crate' ||
          tile === 'explosive_keg'
        ) {
          baseGround = sprites[`tile_floor_${biome.id}_0`];
        }
        if (baseGround) {
          ctx.drawImage(baseGround, sx, sy, tilePx, tilePx);
        }

        const sprite = getTileSprite(tile, x, y);
        if (sprite) {
          if (tile === 'tree' || tile.startsWith('shop_')) {
            const propScale = 1.14;
            const pw = tilePx * propScale;
            const ph = tilePx * propScale;
            ctx.drawImage(sprite, sx - tilePx * 0.07, sy - tilePx * 0.14, pw, ph);
          } else {
            ctx.drawImage(sprite, sx, sy, tilePx, tilePx);
          }
        }

        // Subtle perimeter wall trim facing open rooms
        if (tile === 'wall' && level.depth > 0) {
          const southOpen = tileAt(x, y + 1) !== 'wall' && tileAt(x, y + 1) !== 'void';
          if (southOpen) {
            ctx.fillStyle = 'rgba(255, 240, 200, 0.14)';
            ctx.fillRect(sx, sy, tilePx, Math.max(1, Math.round(tilePx * 0.05)));
            ctx.fillStyle = 'rgba(8, 6, 14, 0.45)';
            ctx.fillRect(sx, sy + tilePx - Math.max(1, Math.round(tilePx * 0.05)), tilePx, Math.max(1, Math.round(tilePx * 0.05)));
          }
        }

        // Multi-directional 2.5D ambient occlusion shadows onto walkable floors
        if (isWalkableTile(tile)) {
          const north = tileAt(x, y - 1);
          const south = tileAt(x, y + 1);
          const west = tileAt(x - 1, y);
          const east = tileAt(x + 1, y);
          if (north === 'wall' || north === 'tree') {
            const sh = ctx.createLinearGradient(sx, sy, sx, sy + tilePx * 0.38);
            sh.addColorStop(0, 'rgba(10, 8, 18, 0.56)');
            sh.addColorStop(1, 'rgba(10, 8, 18, 0)');
            ctx.fillStyle = sh;
            ctx.fillRect(sx, sy, tilePx, tilePx * 0.38);
          }
          if (west === 'wall' || west === 'tree') {
            const sh = ctx.createLinearGradient(sx, sy, sx + tilePx * 0.18, sy);
            sh.addColorStop(0, 'rgba(10, 8, 18, 0.30)');
            sh.addColorStop(1, 'rgba(10, 8, 18, 0)');
            ctx.fillStyle = sh;
            ctx.fillRect(sx, sy, tilePx * 0.18, tilePx);
          }
          if (east === 'wall' || east === 'tree') {
            const sh = ctx.createLinearGradient(sx + tilePx, sy, sx + tilePx * 0.82, sy);
            sh.addColorStop(0, 'rgba(10, 8, 18, 0.26)');
            sh.addColorStop(1, 'rgba(10, 8, 18, 0)');
            ctx.fillStyle = sh;
            ctx.fillRect(sx + tilePx * 0.82, sy, tilePx * 0.18, tilePx);
          }
          if (south === 'wall') {
            const sh = ctx.createLinearGradient(sx, sy + tilePx, sx, sy + tilePx * 0.88);
            sh.addColorStop(0, 'rgba(10, 8, 18, 0.22)');
            sh.addColorStop(1, 'rgba(10, 8, 18, 0)');
            ctx.fillStyle = sh;
            ctx.fillRect(sx, sy + tilePx * 0.88, tilePx, tilePx * 0.12);
          }
        }

        // Wall torches on select dungeon front walls + rising amber pixel embers
        if (
          level.depth > 0 &&
          tile === 'wall' &&
          isWalkableTile(tileAt(x, y + 1)) &&
          hash2d(x, y, 777) > 0.78
        ) {
          const torchSpr = sprites[`tile_wall_torch_${animFrame}`];
          if (torchSpr) ctx.drawImage(torchSpr, sx + tilePx * 0.08, sy + tilePx * 0.04, tilePx * 0.84, tilePx * 0.88);
          if (level.visible[idx]) {
            lightSources.push({
              wx: x + 0.5,
              wy: y + 0.72,
              radius: 4.3,
              color: 'rgba(255, 186, 82, 0.34)',
            });
            const ep1 = (nowSec * 1.4 + x * 0.37) % 1;
            const ep2 = (nowSec * 1.9 + y * 0.53 + 0.5) % 1;
            const emberSz = Math.max(2, Math.round(tilePx / 20));
            ctx.fillStyle = `rgba(255, 224, 120, ${(1 - ep1) * 0.85})`;
            ctx.fillRect(
              Math.round(sx + tilePx * (0.46 + Math.sin(ep1 * 6) * 0.04)),
              Math.round(sy + tilePx * (0.28 - ep1 * 0.22)),
              emberSz,
              emberSz,
            );
            ctx.fillStyle = `rgba(255, 158, 52, ${(1 - ep2) * 0.75})`;
            ctx.fillRect(
              Math.round(sx + tilePx * (0.52 - Math.cos(ep2 * 6) * 0.04)),
              Math.round(sy + tilePx * (0.25 - ep2 * 0.2)),
              emberSz,
              emberSz,
            );
          }
        }

        // Collect environmental lights & village labels
        if (level.visible[idx]) {
          if (tile === 'bonfire') {
            lightSources.push({ wx: x + 0.5, wy: y + 0.5, radius: 5.5, color: 'rgba(255, 168, 65, 0.36)' });
          } else if (tile === 'lava') {
            lightSources.push({ wx: x + 0.5, wy: y + 0.5, radius: 2.8, color: 'rgba(249, 115, 22, 0.24)' });
          } else if (tile === 'waygate') {
            lightSources.push({ wx: x + 0.5, wy: y + 0.5, radius: 3.6, color: 'rgba(56, 189, 248, 0.28)' });
          } else if (tile === 'shrine') {
            lightSources.push({ wx: x + 0.5, wy: y + 0.5, radius: 2.8, color: 'rgba(250, 204, 21, 0.22)' });
          } else if (tile === 'cursed_chest') {
            lightSources.push({ wx: x + 0.5, wy: y + 0.5, radius: 3.3, color: 'rgba(56, 189, 248, 0.36)' });
          } else if (tile === 'bargain_altar') {
            lightSources.push({ wx: x + 0.5, wy: y + 0.5, radius: 3.2, color: 'rgba(192, 132, 252, 0.34)' });
          } else if (tile === 'explosive_keg') {
            lightSources.push({ wx: x + 0.5, wy: y + 0.5, radius: 1.9, color: 'rgba(251, 146, 60, 0.25)' });
          }
        }

        if (level.depth === 0) {
          if (tile.startsWith('shop_')) {
            villageSigns.push({ x, y, label: SHOP_SHORT_LABELS[tile as ShopId], accent: '#f3cd7a' });
          } else if (tile === 'stairs_down') {
            villageSigns.push({ x, y, label: 'Mines (F1)', accent: '#fb923c' });
          } else if (tile === 'waygate') {
            villageSigns.push({ x, y, label: 'Waygate', accent: '#7dd3fc' });
          }
        }

        // Pixel-dithered warm twilight veil for explored-but-unseen tiles
        if (!level.visible[idx]) {
          ctx.fillStyle = 'rgba(24, 19, 34, 0.48)';
          ctx.fillRect(sx, sy, tilePx, tilePx);
          if (this.ditherPattern) {
            ctx.fillStyle = this.ditherPattern;
            ctx.fillRect(sx, sy, tilePx, tilePx);
          }
        }
      }
    }

    // 1.5 Floor Decals (pixel blood splatters, scorch marks, frost crystals)
    for (const dec of this.floorDecals) {
      if (dec.depth !== level.depth) continue;
      const idx = dec.y * level.width + dec.x;
      if (!level.explored[idx]) continue;
      const dx = originX + dec.x * tilePx;
      const dy = originY + dec.y * tilePx;
      const unit = Math.max(2, Math.round(tilePx / 12));
      ctx.save();
      ctx.globalAlpha = level.visible[idx] ? 0.68 : 0.34;
      ctx.fillStyle =
        dec.kind === 'blood' ? '#7f1d1d' : dec.kind === 'scorch' ? '#1c1917' : '#38bdf8';
      for (let i = 0; i < 4; i++) {
        const ox = ((dec.seed * (i + 3) * 17) % 8) + 2;
        const oy = ((dec.seed * (i + 5) * 31) % 7) + 3;
        ctx.fillRect(
          Math.round(dx + (ox / 12) * tilePx),
          Math.round(dy + (oy / 12) * tilePx),
          unit,
          unit,
        );
      }
      ctx.restore();
    }

    // 2. Revealed Traps
    for (const tr of level.traps) {
      if (!tr.revealed || tr.triggered) continue;
      if (!level.explored[tr.y * level.width + tr.x]) continue;
      const sx = originX + tr.x * tilePx;
      const sy = originY + tr.y * tilePx;
      if (sprites.tile_trap) ctx.drawImage(sprites.tile_trap, sx, sy, tilePx, tilePx);
    }

    // 3. Telegraphs (Pulsing crimson/amber hazard runes)
    const telPulse = 0.3 + 0.22 * Math.sin(nowSec * 9);
    for (const tel of level.telegraphs) {
      for (const t of tel.tiles) {
        if (!level.visible[t.y * level.width + t.x]) continue;
        const sx = originX + t.x * tilePx;
        const sy = originY + t.y * tilePx;
        ctx.fillStyle = `rgba(239, 68, 68, ${telPulse})`;
        ctx.fillRect(sx, sy, tilePx, tilePx);
        ctx.strokeStyle = '#fca5a5';
        ctx.lineWidth = Math.max(2, dpr * 1.5);
        ctx.strokeRect(sx + 2, sy + 2, tilePx - 4, tilePx - 4);
        // Inner warning rune ring
        ctx.beginPath();
        ctx.arc(sx + tilePx / 2, sy + tilePx / 2, tilePx * 0.28, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 4. Targeting highlight / hover reticle
    for (const ht of this.targetHighlightTiles) {
      const sx = originX + ht.x * tilePx;
      const sy = originY + ht.y * tilePx;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.fillRect(sx, sy, tilePx, tilePx);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = Math.max(1.5, dpr);
      ctx.strokeRect(sx + 1, sy + 1, tilePx - 2, tilePx - 2);
    }
    if (this.hoverTile) {
      const sx = originX + this.hoverTile.x * tilePx;
      const sy = originY + this.hoverTile.y * tilePx;
      ctx.strokeStyle = 'rgba(243, 205, 122, 0.78)';
      ctx.lineWidth = Math.max(1.5, dpr);
      ctx.strokeRect(sx + 1.5, sy + 1.5, tilePx - 3, tilePx - 3);
    }

    // 5. Ground Items (contact shadow + Diablo 3 loot beams + gentle float)
    for (const g of level.groundItems) {
      const idx = g.y * level.width + g.x;
      if (!level.visible[idx]) continue;
      const sx = originX + g.x * tilePx;
      const sy = originY + g.y * tilePx;

      // Diablo 3 vertical loot beams for rare & legendary drops
      const rarity = g.item?.rarity;
      if (rarity === 'legendary' || rarity === 'rare') {
        const isLeg = rarity === 'legendary';
        lightSources.push({
          wx: g.x + 0.5,
          wy: g.y + 0.5,
          radius: isLeg ? 2.4 : 1.7,
          color: isLeg ? 'rgba(251, 146, 60, 0.28)' : 'rgba(250, 204, 21, 0.18)',
        });
        const beamH = tilePx * (isLeg ? 1.85 : 1.15);
        const beamW = tilePx * (isLeg ? 0.32 : 0.2);
        const pulse = 0.72 + 0.25 * Math.sin(nowSec * (isLeg ? 6.5 : 4.5) + g.x);
        const bx = sx + tilePx * 0.5;
        const by = sy + tilePx * 0.78;
        const grad = ctx.createLinearGradient(bx, by, bx, by - beamH);
        grad.addColorStop(0, isLeg ? `rgba(251, 146, 60, ${0.85 * pulse})` : `rgba(250, 204, 21, ${0.58 * pulse})`);
        grad.addColorStop(0.55, isLeg ? `rgba(249, 115, 22, ${0.38 * pulse})` : `rgba(234, 179, 8, ${0.2 * pulse})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(bx - beamW / 2, by - beamH, beamW, beamH);
        if (isLeg) {
          ctx.fillStyle = `rgba(254, 215, 170, ${0.9 * pulse})`;
          ctx.beginPath();
          ctx.arc(bx, by - tilePx * 0.08, tilePx * 0.14, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const key = g.gold ? 'item_gold' : g.item ? getGroundItemSpriteKey(g.item.templateId) : 'item_gem';
      const spr = sprites[key] ?? sprites.item_gem;
      if (spr) {
        const bob = Math.sin(nowSec * 3.5 + g.x + g.y) * tilePx * 0.03;
        // Shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
        ctx.beginPath();
        ctx.ellipse(sx + tilePx * 0.5, sy + tilePx * 0.82, tilePx * 0.26, tilePx * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
        const pad = Math.round(tilePx * 0.14);
        ctx.drawImage(spr, sx + pad, sy + pad + bob, tilePx - pad * 2, tilePx - pad * 2);
      }
    }

    // 6. Monsters (grounded shadow + elite/loot-dwarf auras + breathing bob + HP bar)
    for (const m of level.monsters) {
      const idx = m.y * level.width + m.x;
      if (!level.visible[idx]) continue;
      const sx = originX + m.x * tilePx;
      const sy = originY + m.y * tilePx;
      const spr = sprites[m.spriteKey] ?? sprites.mob_goblin;
      const bob = Math.sin(nowSec * 3.2 + m.x * 1.7 + m.y) * tilePx * 0.025;
      const faceLeft = p.x < m.x;

      if (m.eliteTier) {
        const isElite = m.eliteTier === 'elite';
        const ringPulse = 0.6 + 0.35 * Math.sin(nowSec * 5.2 + m.x);
        ctx.save();
        ctx.strokeStyle = isElite
          ? `rgba(250, 204, 21, ${ringPulse})`
          : `rgba(96, 165, 250, ${ringPulse})`;
        ctx.lineWidth = Math.max(2, dpr * 1.8);
        ctx.beginPath();
        ctx.ellipse(sx + tilePx * 0.5, sy + tilePx * 0.84, tilePx * 0.39, tilePx * 0.15, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (m.isLootDwarf) {
        const glint = 0.45 + 0.4 * Math.sin(nowSec * 7 + m.x);
        const g = ctx.createRadialGradient(
          sx + tilePx * 0.5,
          sy + tilePx * 0.55,
          tilePx * 0.08,
          sx + tilePx * 0.5,
          sy + tilePx * 0.55,
          tilePx * 0.56,
        );
        g.addColorStop(0, `rgba(250, 204, 21, ${0.42 * glint})`);
        g.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx + tilePx * 0.5, sy + tilePx * 0.55, tilePx * 0.56, 0, Math.PI * 2);
        ctx.fill();
      }

      if (m.isBoss) {
        const aura = 0.22 + 0.08 * Math.sin(nowSec * 4.5);
        const g = ctx.createRadialGradient(
          sx + tilePx / 2,
          sy + tilePx / 2,
          tilePx * 0.1,
          sx + tilePx / 2,
          sy + tilePx / 2,
          tilePx * 0.65,
        );
        g.addColorStop(0, `rgba(250, 204, 21, ${aura})`);
        g.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx + tilePx / 2, sy + tilePx / 2, tilePx * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ground contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(sx + tilePx * 0.5, sy + tilePx * 0.86, tilePx * 0.34, tilePx * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Draw monster (flipped toward player) with heroic 3/4 SNES overlap + crisp 64x64 hit-flash
      const mScale = m.isBoss ? 1.42 : 1.2;
      const mW = tilePx * mScale;
      const mH = tilePx * mScale;
      const mDrawX = sx - tilePx * ((mScale - 1) * 0.5);
      const mDrawY = sy - tilePx * (mScale - 1) + bob;

      const isHitFlashing = this.hitFlashes.some((hf) => hf.x === m.x && hf.y === m.y);
      ctx.save();
      if (faceLeft) {
        ctx.translate(mDrawX + mW, mDrawY);
        ctx.scale(-1, 1);
        ctx.drawImage(spr, 0, 0, mW, mH);
      } else {
        ctx.drawImage(spr, mDrawX, mDrawY, mW, mH);
      }
      ctx.restore();

      if (isHitFlashing) {
        const hctx = this.hitCtx;
        hctx.clearRect(0, 0, 64, 64);
        hctx.globalCompositeOperation = 'source-over';
        hctx.imageSmoothingEnabled = false;
        hctx.save();
        if (faceLeft) {
          hctx.translate(64, 0);
          hctx.scale(-1, 1);
          hctx.drawImage(spr, 0, 0, 64, 64);
        } else {
          hctx.drawImage(spr, 0, 0, 64, 64);
        }
        hctx.restore();
        hctx.globalCompositeOperation = 'source-atop';
        hctx.fillStyle = '#ffffff';
        hctx.fillRect(0, 0, 64, 64);
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.drawImage(this.hitCanvas, mDrawX, mDrawY, mW, mH);
        ctx.restore();
      }

      // Monster HP bar cleanly above scaled 3/4 sprite head
      const barY = sy - tilePx * (m.isBoss ? 0.44 : 0.24) - Math.max(4, Math.round(4 * dpr));
      if (m.hp < m.maxHp || m.isBoss || m.eliteTier || m.isLootDwarf) {
        const bw = tilePx - 4;
        const bh = Math.max(4, Math.round(4 * dpr));
        const bx = sx + 2;
        const by = barY;
        ctx.fillStyle = '#070a10';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = m.isBoss || m.isLootDwarf || m.eliteTier === 'elite'
          ? '#f59e0b'
          : m.eliteTier === 'champion'
            ? '#60a5fa'
            : '#ef4444';
        ctx.fillRect(bx, by, Math.max(1, Math.round(bw * (m.hp / m.maxHp))), bh);
      }

      // Tactical Enemy Intent Badge on alerted visible foes
      if (m.alerted) {
        const distP = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
        const isStunned = m.statusEffects.some((e) => e.kind === 'stun');
        let intentTxt = '';
        let intentCol = '#94a3b8';
        if (isStunned) {
          intentTxt = '★ STUN';
          intentCol = '#fbbf24';
        } else if (m.isLootDwarf) {
          intentTxt = '» FLEE';
          intentCol = '#facc15';
        } else if (
          m.telegraphAttack &&
          m.cooldownTelegraph <= 0 &&
          distP <= m.telegraphAttack.radius + 1 &&
          !level.telegraphs.some((t) => t.sourceId === m.id)
        ) {
          intentTxt = '⚠ AOE';
          intentCol = '#fb923c';
        } else if (distP <= 1) {
          intentTxt = '⚔ ATK';
          intentCol = '#f87171';
        } else if (m.rangedSpell && m.cooldownSpell <= 0 && distP <= m.rangedSpell.range) {
          intentTxt = '⚡ CAST';
          intentCol = '#c084fc';
        }
        if (intentTxt) {
          ctx.save();
          ctx.font = `800 ${Math.max(9, Math.round(9 * dpr))}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          const ix = sx + tilePx * 0.5;
          const iy = barY - 5 * dpr;
          ctx.lineWidth = Math.max(2, Math.round(2.5 * dpr));
          ctx.strokeStyle = '#070a10';
          ctx.strokeText(intentTxt, ix, iy);
          ctx.fillStyle = intentCol;
          ctx.fillText(intentTxt, ix, iy);
          ctx.restore();
        }
      }
    }

    // 6.5 Spirit Companion
    const comp = p.companion;
    if (comp?.active && comp.koTurns <= 0 && comp.bountyCourierTurns <= 0 && !comp.grindExpedition) {
      const cIdx = comp.y * level.width + comp.x;
      if (cIdx >= 0 && cIdx < level.visible.length && level.visible[cIdx]) {
        const csx = originX + comp.x * tilePx;
        const csy = originY + comp.y * tilePx;
        const compSpr = sprites[comp.kind === 'raven' ? 'pet_raven' : 'pet_wolf'];
        const cBob = Math.sin(nowSec * 4.5 + 1.2) * tilePx * (comp.kind === 'raven' ? 0.05 : 0.02);
        // Subtle cyan spirit ring
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.beginPath();
        ctx.ellipse(csx + tilePx * 0.5, csy + tilePx * 0.84, tilePx * 0.26, tilePx * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
        if (compSpr) {
          const pad = Math.round(tilePx * 0.1);
          ctx.drawImage(compSpr, csx + pad, csy + pad + cBob, tilePx - pad * 2, tilePx - pad * 2);
        }
      }
    }

    // 7. Player (contact shadow + heroic 3/4 SNES scale + idle breath + directional facing)
    const psx = originX + drawPxX * tilePx;
    const psy = originY + drawPxY * tilePx;
    const playerBob = Math.sin(nowSec * 3.4) * tilePx * 0.022;
    const playerSpr = sprites[p.spriteKey] ?? sprites.hero_huskarl;
    const pScale = 1.2;
    const pW = tilePx * pScale;
    const pH = tilePx * pScale;
    const pDrawX = psx - tilePx * 0.1;
    const pDrawY = psy - tilePx * 0.22 + playerBob;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(psx + tilePx * 0.5, psy + tilePx * 0.87, tilePx * 0.36, tilePx * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    if (this.playerFacing < 0) {
      ctx.translate(pDrawX + pW, pDrawY);
      ctx.scale(-1, 1);
      ctx.drawImage(playerSpr, 0, 0, pW, pH);
    } else {
      ctx.drawImage(playerSpr, pDrawX, pDrawY, pW, pH);
    }
    ctx.restore();

    if (p.wardHp > 0) {
      const wpulse = 0.45 + 0.25 * Math.sin(nowSec * 5.5);
      ctx.save();
      ctx.strokeStyle = `rgba(244, 114, 182, ${wpulse})`;
      ctx.lineWidth = Math.max(1.8, 2.2 * dpr);
      ctx.beginPath();
      ctx.ellipse(psx + tilePx * 0.5, psy + tilePx * 0.52, tilePx * 0.44, tilePx * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Real Chiaroscuro Darkness Mask + Additive Torchlight & Spell Bloom
    const lw = Math.max(1, Math.floor(this.canvas.width * 0.5));
    const lh = Math.max(1, Math.floor(this.canvas.height * 0.5));
    if (this.lightCanvas.width !== lw || this.lightCanvas.height !== lh) {
      this.lightCanvas.width = lw;
      this.lightCanvas.height = lh;
    }

    const torchRadius =
      tilePx * (state.currentDepth === 0 ? 7.6 : 6.2) * (0.96 + 0.04 * Math.sin(nowSec * 11));
    const playerCx = psx + tilePx / 2;
    const playerCy = psy + tilePx / 2;

    const lctx = this.lightCtx;
    lctx.save();
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, lw, lh);
    lctx.fillStyle = biome.shadowColor;
    lctx.fillRect(0, 0, lw, lh);

    // Punch warm pools of light through the darkness
    lctx.globalCompositeOperation = 'destination-out';
    const punchLight = (cx: number, cy: number, radius: number, strength = 1) => {
      const scx = cx * 0.5;
      const scy = cy * 0.5;
      const sr = Math.max(1, radius * 0.5);
      const grad = lctx.createRadialGradient(scx, scy, sr * 0.14, scx, scy, sr);
      grad.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
      grad.addColorStop(0.55, `rgba(0, 0, 0, ${0.72 * strength})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      lctx.fillStyle = grad;
      lctx.beginPath();
      lctx.arc(scx, scy, sr, 0, Math.PI * 2);
      lctx.fill();
    };
    punchLight(playerCx, playerCy, torchRadius, 1);
    for (const ls of lightSources) {
      const lx = originX + ls.wx * tilePx;
      const ly = originY + ls.wy * tilePx;
      const r = ls.radius * tilePx * (0.96 + 0.04 * Math.sin(nowSec * 9 + ls.wx));
      punchLight(lx, ly, r, 0.92);
    }
    lctx.restore();

    // Composite darkness mask onto viewport
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.lightCanvas, 0, 0, this.canvas.width, this.canvas.height);

    // Additive warm torch & magic bloom pass
    ctx.globalCompositeOperation = 'lighter';
    const pGrad = ctx.createRadialGradient(
      playerCx,
      playerCy,
      tilePx * 0.25,
      playerCx,
      playerCy,
      torchRadius * 0.92,
    );
    pGrad.addColorStop(0, biome.torchTint);
    pGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(playerCx, playerCy, torchRadius * 0.92, 0, Math.PI * 2);
    ctx.fill();

    for (const ls of lightSources) {
      const lx = originX + ls.wx * tilePx;
      const ly = originY + ls.wy * tilePx;
      const r = ls.radius * tilePx * (0.96 + 0.04 * Math.sin(nowSec * 9 + ls.wx));
      const g = ctx.createRadialGradient(lx, ly, tilePx * 0.08, lx, ly, r);
      g.addColorStop(0, ls.color);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 9. Ambient Biome Weather Pixel Motes (snow / embers / wisps)
    const moteColor =
      biome.id === 'village'
        ? '235, 241, 250'
        : biome.id === 'muspelheim'
          ? '251, 146, 60'
          : biome.id === 'jotunheim'
            ? '186, 230, 253'
            : biome.id === 'crypts'
              ? '106, 209, 227'
              : biome.id === 'abyss'
                ? '192, 132, 252'
                : '224, 175, 118';
    for (const wm of this.weatherMotes) {
      wm.nx = (wm.nx + wm.vx * dt + 1) % 1;
      const dirY = biome.id === 'muspelheim' ? -wm.vy : wm.vy;
      wm.ny = (wm.ny + dirY * dt + 1) % 1;
      const pxSz = Math.max(2, Math.round(wm.size * dpr));
      ctx.fillStyle = `rgba(${moteColor}, ${wm.alpha})`;
      ctx.fillRect(Math.round(wm.nx * this.canvas.width), Math.round(wm.ny * this.canvas.height), pxSz, pxSz);
    }

    // 10. Melee Slash Arcs
    const nextArcs: SlashArcAnim[] = [];
    for (const sa of this.slashArcs) {
      sa.age += dt;
      if (sa.age < sa.duration) {
        const t = sa.age / sa.duration;
        const cx = originX + (sa.x + 0.5) * tilePx;
        const cy = originY + (sa.y + 0.5) * tilePx;
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = sa.color;
        ctx.lineWidth = (5 - t * 3) * dpr;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, tilePx * (0.42 + t * 0.18), sa.angle - 1.1, sa.angle + 1.1);
        ctx.stroke();
        ctx.restore();
        nextArcs.push(sa);
      }
    }
    this.slashArcs = nextArcs;

    // 11. Shockwave Rings
    const nextWaves: ShockwaveAnim[] = [];
    for (const sw of this.shockwaves) {
      sw.age += dt;
      if (sw.age < sw.duration) {
        const t = sw.age / sw.duration;
        const cx = originX + (sw.x + 0.5) * tilePx;
        const cy = originY + (sw.y + 0.5) * tilePx;
        ctx.save();
        ctx.globalAlpha = (1 - t) * 0.85;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = (4.5 - t * 3) * dpr;
        ctx.beginPath();
        ctx.arc(cx, cy, tilePx * sw.maxRadius * t, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        nextWaves.push(sw);
      }
    }
    this.shockwaves = nextWaves;

    // 12. Projectiles (with jagged lightning arcs) & Particles
    const nextProj: ProjectileAnim[] = [];
    for (const pr of this.projectiles) {
      pr.age += dt;
      if (pr.age < pr.duration) {
        const t = pr.age / pr.duration;
        const fx = originX + (pr.fromX + 0.5) * tilePx;
        const fy = originY + (pr.fromY + 0.5) * tilePx;
        const tx = originX + (pr.toX + 0.5) * tilePx;
        const ty = originY + (pr.toY + 0.5) * tilePx;

        if (pr.damageType === 'lightning') {
          ctx.save();
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 2.6 * dpr;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          for (let seg = 1; seg <= 4; seg++) {
            const st = seg / 5;
            const jx = (Math.random() - 0.5) * tilePx * 0.3;
            const jy = (Math.random() - 0.5) * tilePx * 0.3;
            ctx.lineTo(fx + (tx - fx) * st + jx, fy + (ty - fy) * st + jy);
          }
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.restore();
        } else {
          const cx = fx + (tx - fx) * t;
          const cy = fy + (ty - fy) * t;
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.arc(cx, cy, 6 * dpr, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(cx, cy, 2.5 * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
        nextProj.push(pr);
      }
    }
    this.projectiles = nextProj;

    const nextParticles: Particle[] = [];
    for (const pt of this.particles) {
      pt.age += dt;
      if (pt.age < pt.duration) {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        const alpha = 1 - pt.age / pt.duration;
        const sz = Math.max(2, Math.round(pt.size * dpr));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(originX + pt.x * tilePx - sz / 2), Math.round(originY + pt.y * tilePx - sz / 2), sz, sz);
        ctx.globalAlpha = 1;
        nextParticles.push(pt);
      }
    }
    this.particles = nextParticles;

    // 12.5 Magnetic Coin Fountains (burst & curve cleanly toward player)
    const nextCoins: CoinFountainCoin[] = [];
    for (const c of this.coinFountains) {
      if (c.delay > 0) {
        c.delay -= dt;
        nextCoins.push(c);
        continue;
      }
      c.age += dt;
      if (c.age < c.duration) {
        const t = c.age / c.duration;
        let wx: number;
        let wy: number;
        if (t < 0.42) {
          const k = t / 0.42;
          wx = c.sx + (c.peakX - c.sx) * k;
          wy = c.sy + (c.peakY - c.sy) * k - Math.sin(k * Math.PI) * 0.45;
        } else {
          const k = (t - 0.42) / 0.58;
          const ease = k * k;
          wx = c.peakX + (drawPxX + 0.5 - c.peakX) * ease;
          wy = c.peakY + (drawPxY + 0.5 - c.peakY) * ease;
        }
        const cx = Math.round(originX + wx * tilePx);
        const cy = Math.round(originY + wy * tilePx);
        const sz = Math.max(3, Math.round(tilePx * 0.14));
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(cx - sz / 2, cy - sz / 2, sz, sz);
        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(cx - sz / 4, cy - sz / 4, Math.max(1, sz / 2), Math.max(1, sz / 2));
        nextCoins.push(c);
      }
    }
    this.coinFountains = nextCoins;

    // 13. Skaldheim Village World-Space Iron & Brass Signposts (Depth 0)
    if (villageSigns.length > 0) {
      ctx.save();
      ctx.font = `700 ${Math.round(10 * dpr)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const s of villageSigns) {
        const cx = Math.round(originX + (s.x + 0.5) * tilePx);
        const cy = Math.round(originY + s.y * tilePx - 6 * dpr);
        const tw = Math.round(ctx.measureText(s.label).width + 14 * dpr);
        const th = Math.round(15 * dpr);
        const bx = Math.round(cx - tw / 2);
        const by = Math.round(cy - th / 2);
        ctx.fillStyle = 'rgba(35, 27, 46, 0.94)';
        ctx.fillRect(bx, by, tw, th);
        ctx.strokeStyle = '#e0b254';
        ctx.lineWidth = Math.max(1, Math.round(dpr));
        ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, th - 1);
        ctx.fillStyle = s.accent;
        ctx.fillText(s.label, cx, cy + 0.5);
      }
      ctx.restore();
    }

    // 14. Floating Pixel-Outlined Combat Text
    const nextTexts: FloatingText[] = [];
    ctx.font = `800 ${Math.round(13 * dpr)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    for (const ft of this.floatTexts) {
      ft.age += dt;
      if (ft.age < ft.duration) {
        const t = ft.age / ft.duration;
        const tx = Math.round(originX + (ft.x + 0.5) * tilePx);
        const ty = Math.round(originY + (ft.y + 0.1 - t * 0.9) * tilePx);
        ctx.globalAlpha = Math.max(0, 1 - t * 0.85);
        ctx.lineWidth = Math.round(3 * dpr);
        ctx.strokeStyle = '#060810';
        ctx.strokeText(ft.text, tx, ty);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, tx, ty);
        ctx.globalAlpha = 1;
        nextTexts.push(ft);
      }
    }
    this.floatTexts = nextTexts;

    // 15. Soft SNES Twilight Edge Vignette
    const vig = ctx.createRadialGradient(
      halfW,
      halfH,
      Math.min(this.canvas.width, this.canvas.height) * 0.36,
      halfW,
      halfH,
      Math.max(this.canvas.width, this.canvas.height) * 0.76,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(16, 12, 24, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    if (this.flashTime > 0) {
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
}

function getGroundItemSpriteKey(templateId: string): string {
  return ITEM_TEMPLATES[templateId]?.spriteKey ?? 'item_gem';
}
