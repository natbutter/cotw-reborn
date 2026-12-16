import { ITEM_TEMPLATES } from '../game/data/items';
import { SPELLS } from '../game/data/spells';
import type { GameEngine } from '../game/engine';
import {
  EQUIP_SLOT_LABELS,
  findConsumableByTemplate,
  getItemDisplayName,
  isItemKnown,
  RARITY_LABELS,
} from '../game/inventory';
import type { EquipSlot, GameState, HotbarBinding, ItemInstance, ItemRarity, ShopId } from '../game/types';
import { pxIcon } from './icons';

export function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const SLOT_LABELS: Record<EquipSlot, string> = EQUIP_SLOT_LABELS;

export const RARITY_COLOR: Record<ItemRarity, string> = {
  common: '#e2e8f0',
  magic: '#60a5fa',
  rare: '#facc15',
  legendary: '#fb923c',
};

export const SHOP_META: Record<ShopId, { title: string; subtitle: string; icon: string }> = {
  shop_smithy: {
    title: 'Brokk’s Smithy',
    subtitle: 'Arms, Shields & Runic Forge',
    icon: pxIcon('anvil', 15),
  },
  shop_alchemist: {
    title: 'Eir’s Apothecary',
    subtitle: 'Healing Draughts & Alchemical Phials',
    icon: pxIcon('potion', 15),
  },
  shop_general: {
    title: 'Skaldheim Outfitter',
    subtitle: 'Belts, Cloaks, Boots & Provisions',
    icon: pxIcon('bag', 15),
  },
  shop_sage: {
    title: 'Mimir’s Runehall',
    subtitle: 'Identify Service, Scrolls, Wands & Tomes',
    icon: pxIcon('scroll', 15),
  },
  shop_temple: {
    title: 'Temple of Tyr',
    subtitle: 'Full Restoration & Curse Breaking',
    icon: pxIcon('sun', 15),
  },
  shop_bank: {
    title: 'Dwarven Vault',
    subtitle: 'Safeguard Gold & Relics Across Descents',
    icon: pxIcon('vault', 15),
  },
  shop_tavern: {
    title: 'The Frost-Horn Mead Hall',
    subtitle: 'Bounties, Mead & Tales of the Deep',
    icon: pxIcon('mug', 15),
  },
};

export type ItemUsageKind = 'equip' | 'single' | 'charges' | 'learn' | 'sell';

export interface ItemCategoryMeta {
  categoryLabel: string;
  usageKind: ItemUsageKind;
  usageBadge: string;
  groupOrder: number;
  groupTitle: string;
}

export function getItemCategoryMeta(item: ItemInstance): ItemCategoryMeta {
  const tpl = ITEM_TEMPLATES[item.templateId];
  if (!tpl) {
    return {
      categoryLabel: 'Relic',
      usageKind: 'sell',
      usageBadge: 'ITEM',
      groupOrder: 3,
      groupTitle: 'Treasure & Relics',
    };
  }
  if (tpl.equipSlot) {
    const slotTitle = tpl.equipSlot === 'ring' ? 'Ring' : SLOT_LABELS[tpl.equipSlot];
    return {
      categoryLabel: `Equippable · ${slotTitle}`,
      usageKind: 'equip',
      usageBadge: 'EQUIP',
      groupOrder: 0,
      groupTitle: 'Equippable Gear',
    };
  }
  if (tpl.category === 'wand') {
    return {
      categoryLabel: 'Multi-Use Wand',
      usageKind: 'charges',
      usageBadge: 'CHARGES',
      groupOrder: 2,
      groupTitle: 'Charged Wands & Tomes',
    };
  }
  if (tpl.category === 'tome') {
    return {
      categoryLabel: 'Spell Tome (Permanent)',
      usageKind: 'learn',
      usageBadge: 'LEARN',
      groupOrder: 2,
      groupTitle: 'Charged Wands & Tomes',
    };
  }
  if (tpl.category === 'treasure') {
    return {
      categoryLabel: 'Sellable Treasure',
      usageKind: 'sell',
      usageBadge: 'SELL',
      groupOrder: 3,
      groupTitle: 'Treasure & Relics',
    };
  }
  const catName =
    tpl.category === 'potion' ? 'Potion' : tpl.category === 'scroll' ? 'Scroll' : 'Provision';
  return {
    categoryLabel: `One-Time Use · ${catName}`,
    usageKind: 'single',
    usageBadge: '1-USE',
    groupOrder: 1,
    groupTitle: 'One-Time Consumables (Potions, Scrolls & Food)',
  };
}

export function getItemEffectLine(state: GameState, item: ItemInstance): string {
  const tpl = ITEM_TEMPLATES[item.templateId];
  if (!tpl) return '';
  if (!isItemKnown(item, state)) {
    return tpl.equipSlot
      ? 'Unidentified gear — inspect via Scroll of Identify or Mimir’s Runehall.'
      : 'Unidentified — use directly to test or visit Mimir’s Runehall to reveal.';
  }
  if (tpl.category === 'tome' && tpl.spellId && SPELLS[tpl.spellId]) {
    const sp = SPELLS[tpl.spellId];
    return `Teaches ${sp.name} (${sp.manaCost} MP): ${sp.description}`;
  }
  if (tpl.category === 'wand') {
    const chg = item.charges ?? tpl.chargesMax ?? 0;
    return `${tpl.description} (${chg} charges remaining — targets a visible tile).`;
  }
  return tpl.description;
}

export function describeItemStats(state: GameState, item: ItemInstance): string {
  const tpl = ITEM_TEMPLATES[item.templateId];
  if (!tpl) return '';
  if (!isItemKnown(item, state)) {
    return tpl.equipSlot ? `Unidentified (${getItemCategoryMeta(item).categoryLabel})` : 'Unidentified (1-Use)';
  }

  const parts: string[] = [];
  if (item.rarity && item.rarity !== 'common') {
    parts.push(RARITY_LABELS[item.rarity]);
  }
  if (tpl.damageMin !== undefined && tpl.damageMax !== undefined) {
    const min = Math.max(1, tpl.damageMin + item.enchantment + (item.bonusDamage ?? 0));
    const max = Math.max(min, tpl.damageMax + item.enchantment + (item.bonusDamage ?? 0));
    parts.push(`${min}–${max} ${tpl.damageType ?? 'phys'} dmg`);
  }
  if (tpl.ac) {
    parts.push(`AC ${tpl.ac + item.enchantment + (item.bonusAc ?? 0)}`);
  } else if ((tpl.category === 'ring' || tpl.category === 'amulet') && item.enchantment !== 0) {
    parts.push(`AC ${item.enchantment > 0 ? '+' : ''}${item.enchantment}`);
  }
  const bonusParts: string[] = [];
  for (const statKey of ['str', 'int', 'con', 'dex'] as const) {
    const total = (tpl.statBonuses?.[statKey] ?? 0) + (item.bonusStats?.[statKey] ?? 0);
    if (total !== 0) bonusParts.push(`${total > 0 ? '+' : ''}${total} ${statKey.toUpperCase()}`);
  }
  if (bonusParts.length > 0) parts.push(bonusParts.join(' '));
  if (tpl.maxHpBonus) parts.push(`+${tpl.maxHpBonus} HP`);
  if (tpl.maxMpBonus) parts.push(`+${tpl.maxMpBonus} MP`);
  if (item.cursed) parts.push('CURSED');
  if (parts.length === 0) parts.push(getItemEffectLine(state, item));
  return parts.join(' · ');
}

export function getHotbarBindingInfo(
  engine: GameEngine,
  binding: HotbarBinding | null,
): { spriteKey: string; label: string; sub: string; empty: boolean } {
  if (!binding) {
    return { spriteKey: '', label: 'Empty Slot', sub: 'Tap to assign', empty: true };
  }
  if (binding.kind === 'spell') {
    const s = SPELLS[binding.id];
    if (!s) return { spriteKey: 'scroll_magic', label: binding.id, sub: 'Spell', empty: false };
    return {
      spriteKey: s.iconKey,
      label: s.name,
      sub: `${s.manaCost} MP`,
      empty: false,
    };
  }
  const tpl = ITEM_TEMPLATES[binding.id];
  const carried = findConsumableByTemplate(engine.state.player, binding.id);
  const qty = carried
    ? carried.charges !== undefined
      ? carried.charges
      : engine.state.player.inventory
          .filter((i) => i.templateId === binding.id)
          .reduce((acc, i) => acc + i.quantity, 0)
    : 0;
  return {
    spriteKey: tpl?.spriteKey ?? 'potion_red',
    label: tpl?.name ?? binding.id,
    sub: carried ? (carried.charges !== undefined ? `${qty} chg` : `×${qty}`) : 'Empty (0)',
    empty: false,
  };
}

export function formatItemName(state: GameState, item: ItemInstance): string {
  return getItemDisplayName(item, state.identifiedTemplates, state.appearances);
}
