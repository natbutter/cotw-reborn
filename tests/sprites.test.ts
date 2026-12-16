import { describe, expect, it } from 'vitest';
import { ITEM_TEMPLATES } from '../src/game/data/items';
import { MONSTER_TEMPLATES } from '../src/game/data/monsters';
import { ARCHETYPE_PRESETS } from '../src/game/data/presets';
import { BLENDER_ATLAS_COORDS } from '../src/render/blenderAtlasData';
import { CHARACTER_SPRITE_KEYS } from '../src/render/characters';
import { ITEM_SPRITE_KEYS } from '../src/render/itemsArt';

describe('Blender 3D & Procedural Sprite Art Coverage', () => {
  it('defines a unique sprite key and Blender render for every hero archetype, monster, and boss', () => {
    const charSet = new Set<string>(CHARACTER_SPRITE_KEYS);

    for (const preset of Object.values(ARCHETYPE_PRESETS)) {
      expect(charSet.has(preset.spriteKey)).toBe(true);
      expect(BLENDER_ATLAS_COORDS[preset.spriteKey]).toBeDefined();
    }
    for (const mob of Object.values(MONSTER_TEMPLATES)) {
      expect(charSet.has(mob.spriteKey)).toBe(true);
      expect(BLENDER_ATLAS_COORDS[mob.spriteKey]).toBeDefined();
    }
  });

  it('defines a bespoke sprite key and Blender render for every item template and core tiles', () => {
    const itemSet = new Set<string>(ITEM_SPRITE_KEYS);
    expect(itemSet.has('item_gold')).toBe(true);
    expect(BLENDER_ATLAS_COORDS.item_gold).toBeDefined();

    for (const tpl of Object.values(ITEM_TEMPLATES)) {
      expect(itemSet.has(tpl.spriteKey)).toBe(true);
      expect(BLENDER_ATLAS_COORDS[tpl.spriteKey]).toBeDefined();
    }

    for (const tileKey of [
      'tile_floor_mines_0',
      'tile_wall_front_mines_0',
      'tile_wall_village_front',
      'tile_stairs_down',
      'tile_stairs_up',
      'tile_waygate',
      'tile_cursed_chest',
      'tile_bargain_altar',
      'tile_crate',
      'tile_explosive_keg',
      'tile_shop_smithy',
      'tile_shop_tavern',
    ]) {
      expect(BLENDER_ATLAS_COORDS[tileKey]).toBeDefined();
    }

    for (const companionOrHeroExtra of ['pet_raven', 'pet_wolf', 'mob_loot_dwarf', 'item_gungnir']) {
      expect(BLENDER_ATLAS_COORDS[companionOrHeroExtra]).toBeDefined();
    }
    const charSet = new Set<string>(CHARACTER_SPRITE_KEYS);
    expect(charSet.has('pet_raven')).toBe(true);
    expect(charSet.has('pet_wolf')).toBe(true);
    expect(charSet.has('mob_loot_dwarf')).toBe(true);
    expect(itemSet.has('item_gungnir')).toBe(true);
  });
});
