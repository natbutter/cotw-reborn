import { describe, expect, it } from 'vitest';
import { createItem } from '../src/game/data/items';
import { GameEngine } from '../src/game/engine';
import {
  addItemToInventory,
  compareItemToEquipped,
  equipItemFromInventory,
  getAvailableUpgrades,
  getMaxInventorySlots,
  getUsedInventorySlots,
  identifyAllCarried,
  previewSalvageJunk,
  removeCurseFromPlayer,
  salvageAllJunk,
  unequipItemToInventory,
} from '../src/game/inventory';
import { RNG } from '../src/game/rng';
import { migrateGameState } from '../src/game/storage';
import { getItemCategoryMeta, getItemEffectLine } from '../src/ui/helpers';

describe('Flat Slot Inventory, Comparison, Salvage & Migration', () => {
  it('starts with 20 slots, expands +2 per level, stacks consumables, and supports 1-for-1 swaps at full slots', () => {
    const engine = GameEngine.createNew({
      name: 'Sigurd',
      archetype: 'huskarl',
      mode: 'classic',
      seed: 42,
    });
    const p = engine.state.player;
    expect(getMaxInventorySlots(p)).toBe(20);

    engine.grantXp(200);
    expect(p.level).toBe(2);
    expect(getMaxInventorySlots(p)).toBe(22);

    // Reset level 1 / fill to cap (20) to verify stacking and 1-for-1 equipment swap
    p.level = 1;
    p.inventory = [];
    const rng = new RNG(101);
    const pot1 = createItem('potion_healing', rng, { quantity: 1, identified: true });
    const pot2 = createItem('potion_healing', rng, { quantity: 2, identified: true });
    expect(addItemToInventory(p, pot1).ok).toBe(true);
    expect(addItemToInventory(p, pot2)).toEqual({ ok: true, stacked: true });
    expect(getUsedInventorySlots(p)).toBe(1);
    expect(p.inventory[0].quantity).toBe(3);

    // Fill remaining 19 slots with weapons/shields until 20/20
    while (getUsedInventorySlots(p) < getMaxInventorySlots(p)) {
      const filler = createItem('dagger', rng, { identified: true, enchantment: 0, cursed: false });
      expect(addItemToInventory(p, filler).ok).toBe(true);
    }
    expect(getUsedInventorySlots(p)).toBe(20);

    const extra = createItem('dagger', rng, { identified: true, enchantment: 0, cursed: false });
    expect(addItemToInventory(p, extra).ok).toBe(false);

    // Equip an item while at 20/20 -> 1-for-1 swap keeps count at 20 without dropping
    const broadsword = createItem('broad_sword', rng, { identified: true, enchantment: 1, cursed: false });
    p.inventory[p.inventory.length - 1] = broadsword;
    const prevWeaponUid = p.equipment.weapon?.uid;
    const eqRes = equipItemFromInventory(p, broadsword.uid);
    expect(eqRes.ok).toBe(true);
    expect(eqRes.swappedOut).toBeUndefined();
    expect(p.equipment.weapon?.uid).toBe(broadsword.uid);
    expect(p.inventory.some((i) => i.uid === prevWeaponUid)).toBe(true);
    expect(getUsedInventorySlots(p)).toBe(20);
  });

  it('supports explicit ringLeft and ringRight equipping and locks cursed items', () => {
    const engine = GameEngine.createNew({
      name: 'Leif',
      archetype: 'skald',
      mode: 'classic',
      seed: 55,
    });
    const p = engine.state.player;
    const rng = new RNG(55);
    const ring1 = createItem('ring_might', rng, { identified: true, enchantment: 0, cursed: false });
    const cursedRing = createItem('ring_burden', rng, { identified: false });
    addItemToInventory(p, ring1);
    addItemToInventory(p, cursedRing);

    expect(equipItemFromInventory(p, ring1.uid, 'ringRight').ok).toBe(true);
    expect(p.equipment.ringRight?.uid).toBe(ring1.uid);
    expect(p.equipment.ringLeft).toBeUndefined();

    expect(equipItemFromInventory(p, cursedRing.uid).ok).toBe(true);
    expect(p.equipment.ringLeft?.cursed).toBe(true);
    expect(unequipItemToInventory(p, 'ringLeft').ok).toBe(false);

    expect(removeCurseFromPlayer(engine.state)).toBe(1);
    expect(unequipItemToInventory(p, 'ringLeft').ok).toBe(true);

    const unknownPot = createItem('potion_haste', rng, { identified: false });
    addItemToInventory(p, unknownPot);
    expect(identifyAllCarried(engine.state)).toBeGreaterThanOrEqual(1);
    expect(engine.state.identifiedTemplates).toContain('potion_haste');
  });

  it('compares carried gear, salvages weaker gear while protecting Legendaries, and tempers/forges via Brokk', () => {
    const engine = GameEngine.createNew({
      name: 'Sigurd',
      archetype: 'huskarl',
      mode: 'classic',
      seed: 42,
    });
    const p = engine.state.player;
    const rng = new RNG(202);

    const broadsword = createItem('broad_sword', rng, {
      identified: true,
      enchantment: 1,
      cursed: false,
      forceRarity: 'rare',
    });
    const dagger = createItem('dagger', rng, {
      identified: true,
      enchantment: 0,
      cursed: false,
      forceRarity: 'common',
    });
    const gungnir = createItem('gungnir', rng, { identified: true, enchantment: 1, cursed: false });
    const helm = createItem('gjermundbu_helm', rng, { identified: true, enchantment: 0, cursed: false });
    const unknownRing = createItem('ring_might', rng, { identified: false, enchantment: 0, cursed: false });
    const cursedAmulet = createItem('amulet_strangling', rng, { identified: true, cursed: true });

    expect(compareItemToEquipped(p, broadsword, engine.state)?.verdict).toBe('upgrade');
    expect(compareItemToEquipped(p, dagger, engine.state)?.verdict).toBe('downgrade');
    expect(compareItemToEquipped(p, helm, engine.state)?.verdict).toBe('empty_slot');
    expect(compareItemToEquipped(p, unknownRing, engine.state)?.verdict).toBe('unknown');
    expect(compareItemToEquipped(p, cursedAmulet, engine.state)?.verdict).toBe('cursed');

    addItemToInventory(p, broadsword);
    addItemToInventory(p, helm);
    addItemToInventory(p, dagger);
    addItemToInventory(p, gungnir);

    const upgrades = getAvailableUpgrades(engine.state);
    expect(upgrades.map((u) => u.item.templateId)).toContain('gungnir');
    expect(upgrades.map((u) => u.item.templateId)).toContain('gjermundbu_helm');
    expect(upgrades.map((u) => u.item.templateId)).not.toContain('dagger');

    // Equip upgrades -> weaker dagger remains as junk salvage candidate, Legendaries protected
    expect(engine.equipAllUpgrades()).toBeGreaterThanOrEqual(2);

    const weakerHelm = createItem('leather_cap', rng, {
      identified: true,
      enchantment: 0,
      cursed: false,
      forceRarity: 'common',
    });
    addItemToInventory(p, weakerHelm);

    // Even a low-rarity downgrade vs equipped should salvage, while an unequipped legendary should NOT bulk-salvage
    const legArmor = createItem('valkyrie_plate', rng, { identified: true, enchantment: 0, cursed: false });
    addItemToInventory(p, legArmor);

    const preview = previewSalvageJunk(engine.state);
    expect(preview.count).toBeGreaterThanOrEqual(2);
    const salvageRes = salvageAllJunk(engine.state);
    expect(salvageRes.count).toBe(preview.count);
    expect(p.runeDust).toBe(salvageRes.dustGained);
    expect(p.inventory.some((i) => i.uid === legArmor.uid)).toBe(true);

    // Brokk's Smithy tempering & mystery forging
    p.runeDust = 100;
    p.gold = 300;
    const prevEnch = p.equipment.weapon!.enchantment;
    expect(engine.smithyTemperSlot('weapon')).toBe(true);
    expect(p.equipment.weapon!.enchantment).toBe(prevEnch + 1);

    const countBefore = p.inventory.length;
    expect(engine.smithyForgeMystery()).toBe(true);
    expect(p.inventory.length).toBe(countBefore + 1);
    const forged = p.inventory[p.inventory.length - 1];
    expect(['rare', 'legendary']).toContain(forged.rarity);
  });

  it('migrates legacy nested pack/belt container saves into flat inventory', () => {
    const engine = GameEngine.createNew({
      name: 'LegacyHero',
      archetype: 'huskarl',
      mode: 'classic',
      seed: 12,
    });
    const raw = JSON.parse(JSON.stringify(engine.state));
    raw.player.inventory = [];
    delete raw.player.runeDust;
    delete raw.player.companion;

    const legacyPotion = createItem('potion_healing', new RNG(5), { quantity: 1, identified: true });
    raw.player.equipment.pack = {
      uid: 'old_pack',
      templateId: 'adventurer_pack',
      quantity: 1,
      enchantment: 0,
      cursed: false,
      identified: true,
      contents: [legacyPotion],
    };

    const migrated = migrateGameState(raw);
    expect((migrated.player.equipment as Record<string, unknown>).pack).toBeUndefined();
    expect(migrated.player.inventory.some((i) => i.uid === legacyPotion.uid)).toBe(true);
    expect(migrated.player.runeDust).toBe(0);
    expect(migrated.player.companion.kind).toBe('raven');
  });

  it('stocks exorbitant Mythic shop relics, balances sell prices, and labels item usage categories clearly', () => {
    const engine = GameEngine.createNew({
      name: 'Leif',
      archetype: 'skald',
      mode: 'classic',
      seed: 314,
    });

    const smithyStock = engine.state.shopInventories.shop_smithy ?? [];
    expect(smithyStock.some((it) => engine.getBuyPrice(it) >= 1500)).toBe(true);

    const shield = createItem('iron_kite_shield', new RNG(5), { identified: true });
    const buy = engine.getBuyPrice(shield);
    const sell = engine.getSellPrice(shield);
    expect(sell).toBeGreaterThan(0);
    expect(sell).toBeLessThan(buy);
    expect(Math.abs(sell / buy - 0.35)).toBeLessThan(0.15);

    const pot = createItem('potion_healing', new RNG(6), { identified: true });
    const wand = createItem('wand_fire', new RNG(7), { identified: true });
    const tome = createItem('tome_fireball', new RNG(8), { identified: true });
    const gem = createItem('amber_idol', new RNG(9), { identified: true });

    expect(getItemCategoryMeta(shield).usageBadge).toBe('EQUIP');
    expect(getItemCategoryMeta(pot).usageBadge).toBe('1-USE');
    expect(getItemCategoryMeta(wand).usageBadge).toBe('CHARGES');
    expect(getItemCategoryMeta(tome).usageBadge).toBe('LEARN');
    expect(getItemCategoryMeta(gem).usageBadge).toBe('SELL');

    expect(getItemCategoryMeta(pot).categoryLabel).toContain('One-Time Use');
    expect(getItemEffectLine(engine.state, pot)).toContain('Restores');
    expect(getItemEffectLine(engine.state, wand)).toContain('charges remaining');
    expect(getItemEffectLine(engine.state, tome)).toContain('Teaches');
    expect(getItemCategoryMeta(gem).categoryLabel).toBe('Sellable Treasure');
  });
});
