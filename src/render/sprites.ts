import {
  BLENDER_ATLAS_COORDS,
  BLENDER_ATLAS_TILE_SIZE,
  BLENDER_ATLAS_WEBP_DATA_URL,
} from './blenderAtlasData';
import { buildCharacterSprites, CHARACTER_SPRITE_KEYS } from './characters';
import { buildItemSprites, ITEM_SPRITE_KEYS } from './itemsArt';
import { buildTileSprites } from './tiles';

export type SpriteMap = Record<string, HTMLCanvasElement>;

export const ALL_ENTITY_AND_ITEM_KEYS = [
  ...CHARACTER_SPRITE_KEYS,
  ...ITEM_SPRITE_KEYS,
] as const;

export interface SpriteAtlas {
  sprites: SpriteMap;
  dataUrls: Record<string, string>;
  blenderLoaded: boolean;
}

let cachedAtlas: SpriteAtlas | null = null;
const readyListeners = new Set<() => void>();

export function onSpriteAtlasReady(cb: () => void): () => void {
  readyListeners.add(cb);
  return () => readyListeners.delete(cb);
}

export function getSpriteAtlas(): SpriteAtlas {
  if (cachedAtlas) return cachedAtlas;

  const sprites: SpriteMap = {
    ...buildTileSprites(),
    ...buildCharacterSprites(),
    ...buildItemSprites(),
  };

  const dataUrls: Record<string, string> = {};
  for (const [k, canvas] of Object.entries(sprites)) {
    dataUrls[k] = canvas.toDataURL();
  }

  const atlas: SpriteAtlas = { sprites, dataUrls, blenderLoaded: false };
  cachedAtlas = atlas;

  // Decode pre-rendered Blender 3D WebP sprite sheet asynchronously (~5ms)
  if (typeof Image !== 'undefined' && BLENDER_ATLAS_WEBP_DATA_URL) {
    const img = new Image();
    img.onload = () => {
      const sz = BLENDER_ATLAS_TILE_SIZE;
      for (const [key, [col, row]] of Object.entries(BLENDER_ATLAS_COORDS)) {
        const c = document.createElement('canvas');
        c.width = sz;
        c.height = sz;
        const ctx = c.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, col * sz, row * sz, sz, sz, 0, 0, sz, sz);
        atlas.sprites[key] = c;
        atlas.dataUrls[key] = c.toDataURL();
      }
      atlas.blenderLoaded = true;
      for (const cb of readyListeners) cb();
    };
    img.src = BLENDER_ATLAS_WEBP_DATA_URL;
  }

  return atlas;
}

export function getSpriteDataUrl(key: string): string {
  const atlas = getSpriteAtlas();
  return atlas.dataUrls[key] ?? atlas.dataUrls.item_gem ?? '';
}
