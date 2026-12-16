import { ITEM_TEMPLATES } from './data/items';
import type {
  EquipSlot,
  GameState,
  ItemInstance,
  ItemRarity,
  PlayerState,
  UnidentifiedAppearances,
} from './types';

export const EQUIP_SLOT_LABELS: Record<EquipSlot, string> = {
  helm: 'Helm',
  amulet: 'Amulet',
  cloak: 'Cloak',
  weapon: 'Weapon',
  armor: 'Armor',
  shield: 'Shield',
  bracers: 'Bracers',
  belt: 'Belt',
  gloves: 'Gloves',
  ringLeft: 'Left Ring',
  ringRight: 'Right Ring',
  boots: 'Boots',
};

export const RARITY_LABELS: Record<ItemRarity, string> = {
  common: 'Common',
  magic: 'Magic',
  rare: 'Rare',
  legendary: 'Legendary',
};

export function getItemTemplate(item: ItemInstance) {
  return ITEM_TEMPLATES[item.templateId];
}

export function getMaxInventorySlots(player: PlayerState): number {
  return 20 + Math.max(0, player.level - 1) * 2;
}

export function getUsedInventorySlots(player: PlayerState): number {
  return player.inventory.length;
}

export function getItemDisplayName(
  item: ItemInstance,
  identifiedTemplates: readonly string[],
  appearances: UnidentifiedAppearances,
): string {
  const tpl = getItemTemplate(item);
  if (!tpl) return 'Unknown Relic';

  const isTemplateKnown =
    item.identified ||
    identifiedTemplates.includes(item.templateId) ||
    !tpl.requiresIdentification;

  if (!isTemplateKnown) {
    if (tpl.category === 'potion') {
      const desc = appearances.potions[tpl.id] ?? 'Strange Potion';
      return item.quantity > 1 ? `${desc} (×${item.quantity})` : desc;
    }
    if (tpl.category === 'scroll') {
      const desc = appearances.scrolls[tpl.id] ?? 'Runed Scroll';
      return item.quantity > 1 ? `${desc} (×${item.quantity})` : desc;
    }
    const base = `Unidentified ${tpl.name}`;
    return item.quantity > 1 ? `${base} (×${item.quantity})` : base;
  }

  let name = tpl.name;
  if (item.identified && item.enchantment !== 0) {
    const sign = item.enchantment > 0 ? '+' : '';
    name = `${sign}${item.enchantment} ${name}`;
  }
  if (item.identified && item.affixName) {
    name = `${name} ${item.affixName}`;
  }
  if (item.charges !== undefined) {
    name = `${name} [${item.charges}]`;
  }
  if (item.identified && item.cursed) {
    name = `${name} (Cursed)`;
  }
  if (item.quantity > 1) {
    name = `${name} (×${item.quantity})`;
  }
  return name;
}

export function isItemKnown(item: ItemInstance, state: GameState): boolean {
  const tpl = getItemTemplate(item);
  if (!tpl) return false;
  return (
    item.identified ||
    state.identifiedTemplates.includes(item.templateId) ||
    !tpl.requiresIdentification
  );
}

export function canAddItemToInventory(player: PlayerState, item: ItemInstance): boolean {
  const tpl = getItemTemplate(item);
  if (!tpl) return false;
  if (tpl.stackable) {
    const existing = player.inventory.find(
      (c) =>
        c.templateId === item.templateId &&
        c.enchantment === item.enchantment &&
        c.cursed === item.cursed &&
        c.identified === item.identified,
    );
    if (existing) return true;
  }
  return player.inventory.length < getMaxInventorySlots(player);
}

export function addItemToInventory(
  player: PlayerState,
  item: ItemInstance,
): { ok: boolean; stacked?: boolean; reason?: string } {
  const tpl = getItemTemplate(item);
  if (!tpl) return { ok: false, reason: 'Invalid item.' };

  if (tpl.stackable) {
    const existing = player.inventory.find(
      (c) =>
        c.templateId === item.templateId &&
        c.enchantment === item.enchantment &&
        c.cursed === item.cursed &&
        c.identified === item.identified,
    );
    if (existing) {
      existing.quantity += item.quantity;
      return { ok: true, stacked: true };
    }
  }

  const maxSlots = getMaxInventorySlots(player);
  if (player.inventory.length >= maxSlots) {
    return {
      ok: false,
      reason: `Inventory full (${player.inventory.length}/${maxSlots} slots). Salvage or sell spare gear!`,
    };
  }
  player.inventory.push(item);
  return { ok: true, stacked: false };
}

export function findItemInPlayer(
  player: PlayerState,
  itemUid: string,
): { item: ItemInstance; slot?: EquipSlot; inInventory?: boolean } | null {
  for (const [slot, eq] of Object.entries(player.equipment) as Array<[EquipSlot, ItemInstance | undefined]>) {
    if (eq && eq.uid === itemUid) return { item: eq, slot };
  }
  const inv = player.inventory.find((i) => i.uid === itemUid);
  if (inv) return { item: inv, inInventory: true };
  return null;
}

export function resolveEquipSlot(
  player: PlayerState,
  tplSlot: EquipSlot | 'ring',
): EquipSlot {
  if (tplSlot !== 'ring') return tplSlot;
  if (!player.equipment.ringLeft) return 'ringLeft';
  if (!player.equipment.ringRight) return 'ringRight';
  return computeItemPowerScore(player.equipment.ringLeft) <=
    computeItemPowerScore(player.equipment.ringRight)
    ? 'ringLeft'
    : 'ringRight';
}

export function equipItemFromInventory(
  player: PlayerState,
  itemUid: string,
  explicitSlot?: EquipSlot,
): { ok: boolean; message: string; swappedOut?: ItemInstance } {
  const idx = player.inventory.findIndex((i) => i.uid === itemUid);
  if (idx === -1) {
    return { ok: false, message: 'Item is not in your inventory.' };
  }
  const item = player.inventory[idx];
  const tpl = getItemTemplate(item);
  if (!tpl?.equipSlot) {
    return { ok: false, message: `${tpl?.name ?? 'Item'} cannot be equipped.` };
  }

  let targetSlot: EquipSlot;
  if (explicitSlot && (tpl.equipSlot === explicitSlot || (tpl.equipSlot === 'ring' && (explicitSlot === 'ringLeft' || explicitSlot === 'ringRight')))) {
    targetSlot = explicitSlot;
  } else {
    targetSlot = resolveEquipSlot(player, tpl.equipSlot);
  }

  const currentlyEquipped = player.equipment[targetSlot];
  if (currentlyEquipped?.cursed) {
    currentlyEquipped.identified = true;
    return {
      ok: false,
      message: `Cannot remove ${getItemTemplate(currentlyEquipped).name} — it is CURSED!`,
    };
  }

  // Remove new item first so 1-for-1 swapping works even at MaxSlots/MaxSlots!
  player.inventory.splice(idx, 1);
  player.equipment[targetSlot] = item;
  if (item.cursed) {
    item.identified = true;
  }

  let swappedOut: ItemInstance | undefined;
  if (currentlyEquipped) {
    const res = addItemToInventory(player, currentlyEquipped);
    if (!res.ok) swappedOut = currentlyEquipped;
  }

  return {
    ok: true,
    message: item.cursed
      ? `Equipped ${tpl.name} — a cold curse latches onto you!`
      : `Equipped ${tpl.name} into ${EQUIP_SLOT_LABELS[targetSlot]}.`,
    swappedOut,
  };
}

export function unequipItemToInventory(
  player: PlayerState,
  slot: EquipSlot,
): { ok: boolean; message: string; droppedItem?: ItemInstance } {
  const item = player.equipment[slot];
  if (!item) return { ok: false, message: 'Nothing equipped in that slot.' };
  const tpl = getItemTemplate(item);

  if (item.cursed) {
    item.identified = true;
    return { ok: false, message: `${tpl.name} is CURSED and cannot be removed!` };
  }

  delete player.equipment[slot];
  const added = addItemToInventory(player, item);
  if (!added.ok) {
    return {
      ok: true,
      message: `Unequipped ${tpl.name} and dropped it at your feet (inventory full).`,
      droppedItem: item,
    };
  }
  return { ok: true, message: `Unequipped ${tpl.name} to inventory.` };
}

export function removeCurseFromPlayer(state: GameState): number {
  let count = 0;
  const uncurse = (item: ItemInstance) => {
    if (item.cursed) {
      item.cursed = false;
      item.identified = true;
      if (item.enchantment < 0) item.enchantment = 0;
      count++;
    }
  };
  for (const eq of Object.values(state.player.equipment)) {
    if (eq) uncurse(eq);
  }
  for (const it of state.player.inventory) {
    uncurse(it);
  }
  return count;
}

export function identifyAllCarried(state: GameState): number {
  let count = 0;
  const idItem = (item: ItemInstance) => {
    if (!item.identified) {
      item.identified = true;
      count++;
    }
    if (!state.identifiedTemplates.includes(item.templateId)) {
      state.identifiedTemplates.push(item.templateId);
    }
  };
  for (const eq of Object.values(state.player.equipment)) {
    if (eq) idItem(eq);
  }
  for (const it of state.player.inventory) {
    idItem(it);
  }
  return count;
}

export function findConsumableByTemplate(
  player: PlayerState,
  templateId: string,
): ItemInstance | null {
  return player.inventory.find((c) => c.templateId === templateId) ?? null;
}

export function consumeOneItem(player: PlayerState, itemUid: string): ItemInstance | null {
  const idx = player.inventory.findIndex((c) => c.uid === itemUid);
  if (idx === -1) return null;
  const target = player.inventory[idx];
  if (target.quantity > 1) {
    target.quantity -= 1;
    return { ...target, quantity: 1 };
  }
  player.inventory.splice(idx, 1);
  return target;
}

export function countUnidentifiedCarried(state: GameState): number {
  let count = 0;
  for (const eq of Object.values(state.player.equipment)) {
    if (eq && !eq.identified) count++;
  }
  for (const it of state.player.inventory) {
    if (!it.identified) count++;
  }
  return count;
}

export function countCursedCarried(state: GameState): number {
  let count = 0;
  for (const eq of Object.values(state.player.equipment)) {
    if (eq?.cursed) count++;
  }
  for (const it of state.player.inventory) {
    if (it.cursed) count++;
  }
  return count;
}

export interface GearComparison {
  targetSlot: EquipSlot;
  slotLabel: string;
  verdict: 'upgrade' | 'empty_slot' | 'sidegrade' | 'downgrade' | 'cursed' | 'unknown';
  deltaScore: number;
  statDiffs: string[];
  currentItem?: ItemInstance;
  blockedByCurse?: boolean;
}

export function computeItemPowerScore(item: ItemInstance): number {
  const tpl = getItemTemplate(item);
  if (!tpl) return 0;

  let score = 0;
  if (tpl.damageMin !== undefined && tpl.damageMax !== undefined) {
    const avg = (tpl.damageMin + tpl.damageMax) / 2 + item.enchantment + (item.bonusDamage ?? 0);
    score += avg * 3.0;
    if (tpl.damageType && tpl.damageType !== 'physical') score += 3;
  }

  if (tpl.ac) {
    score += (tpl.ac + item.enchantment) * 3.5;
  } else if (tpl.category === 'ring' || tpl.category === 'amulet') {
    score += item.enchantment * 3.5;
  }
  score += (item.bonusAc ?? 0) * 3.5;

  const stats = {
    str: (tpl.statBonuses?.str ?? 0) + (item.bonusStats?.str ?? 0),
    int: (tpl.statBonuses?.int ?? 0) + (item.bonusStats?.int ?? 0),
    con: (tpl.statBonuses?.con ?? 0) + (item.bonusStats?.con ?? 0),
    dex: (tpl.statBonuses?.dex ?? 0) + (item.bonusStats?.dex ?? 0),
  };
  score += (stats.str + stats.int + stats.con + stats.dex) * 4.0;
  score += (tpl.maxHpBonus ?? 0) * 0.4;
  score += (tpl.maxMpBonus ?? 0) * 0.45;

  for (const r of [tpl.resistances, item.bonusResist]) {
    if (!r) continue;
    for (const val of Object.values(r)) {
      if (val) score += val * 0.25;
    }
  }

  if (item.legendaryPowerId || tpl.legendaryPowerId) {
    score += 12;
  }

  if (item.cursed) score -= 40;
  return Math.round(score * 10) / 10;
}

function getItemSummaryNumbers(item: ItemInstance) {
  const tpl = getItemTemplate(item);
  const dmgAvg =
    tpl?.damageMin !== undefined && tpl?.damageMax !== undefined
      ? (tpl.damageMin + tpl.damageMax) / 2 + item.enchantment + (item.bonusDamage ?? 0)
      : 0;
  const ac =
    (tpl?.ac ? tpl.ac + item.enchantment : tpl?.category === 'ring' || tpl?.category === 'amulet' ? item.enchantment : 0) +
    (item.bonusAc ?? 0);
  const str = (tpl?.statBonuses?.str ?? 0) + (item.bonusStats?.str ?? 0);
  const int = (tpl?.statBonuses?.int ?? 0) + (item.bonusStats?.int ?? 0);
  const con = (tpl?.statBonuses?.con ?? 0) + (item.bonusStats?.con ?? 0);
  const dex = (tpl?.statBonuses?.dex ?? 0) + (item.bonusStats?.dex ?? 0);
  return { dmgAvg, ac, str, int, con, dex };
}

export function compareItemToEquipped(
  player: PlayerState,
  item: ItemInstance,
  state: GameState,
  explicitSlot?: EquipSlot,
): GearComparison | null {
  const tpl = getItemTemplate(item);
  if (!tpl?.equipSlot) return null;

  const targetSlot =
    explicitSlot && (tpl.equipSlot === explicitSlot || (tpl.equipSlot === 'ring' && (explicitSlot === 'ringLeft' || explicitSlot === 'ringRight')))
      ? explicitSlot
      : resolveEquipSlot(player, tpl.equipSlot);

  const currentItem = player.equipment[targetSlot];
  const slotLabel = EQUIP_SLOT_LABELS[targetSlot];
  const blockedByCurse = Boolean(currentItem?.cursed);

  if (!isItemKnown(item, state)) {
    return {
      targetSlot,
      slotLabel,
      verdict: 'unknown',
      deltaScore: 0,
      statDiffs: ['Identify first'],
      currentItem,
      blockedByCurse,
    };
  }

  if (item.cursed) {
    return {
      targetSlot,
      slotLabel,
      verdict: 'cursed',
      deltaScore: -99,
      statDiffs: ['Cursed!'],
      currentItem,
      blockedByCurse,
    };
  }

  if (!currentItem) {
    const n = getItemSummaryNumbers(item);
    const diffs: string[] = [`Empty ${slotLabel} slot`];
    if (n.dmgAvg > 0) diffs.push(`${n.dmgAvg.toFixed(0)} Avg Dmg`);
    if (n.ac !== 0) diffs.push(`${n.ac > 0 ? '+' : ''}${n.ac} AC`);
    return {
      targetSlot,
      slotLabel,
      verdict: 'empty_slot',
      deltaScore: Math.max(1, computeItemPowerScore(item)),
      statDiffs: diffs,
      blockedByCurse: false,
    };
  }

  const candScore = computeItemPowerScore(item);
  const curScore = computeItemPowerScore(currentItem);
  const deltaScore = Math.round((candScore - curScore) * 10) / 10;

  const a = getItemSummaryNumbers(item);
  const b = getItemSummaryNumbers(currentItem);
  const diffs: string[] = [];
  const pushDiff = (delta: number, label: string) => {
    const rounded = Math.round(delta * 10) / 10;
    if (rounded !== 0) diffs.push(`${rounded > 0 ? '+' : ''}${rounded} ${label}`);
  };
  pushDiff(a.dmgAvg - b.dmgAvg, 'Dmg');
  pushDiff(a.ac - b.ac, 'AC');
  pushDiff(a.str - b.str, 'STR');
  pushDiff(a.int - b.int, 'INT');
  pushDiff(a.con - b.con, 'CON');
  pushDiff(a.dex - b.dex, 'DEX');
  if (diffs.length === 0) diffs.push('Equal stats');

  let verdict: GearComparison['verdict'] = 'sidegrade';
  if (deltaScore > 0.5) verdict = 'upgrade';
  else if (deltaScore < -0.5) verdict = 'downgrade';

  return {
    targetSlot,
    slotLabel,
    verdict,
    deltaScore,
    statDiffs: diffs,
    currentItem,
    blockedByCurse,
  };
}

export interface UpgradeCandidate {
  item: ItemInstance;
  comparison: GearComparison;
}

export function getAvailableUpgrades(state: GameState): UpgradeCandidate[] {
  const out: UpgradeCandidate[] = [];
  for (const item of state.player.inventory) {
    const cmp = compareItemToEquipped(state.player, item, state);
    if (!cmp || cmp.blockedByCurse) continue;
    if (cmp.verdict === 'upgrade' || cmp.verdict === 'empty_slot') {
      out.push({ item, comparison: cmp });
    }
  }
  return out.sort((a, b) => b.comparison.deltaScore - a.comparison.deltaScore);
}

// === SALVAGE & RUNE DUST ===
export function getSalvageDustValue(item: ItemInstance): number {
  const r = item.rarity ?? 'common';
  const base = r === 'legendary' ? 28 : r === 'rare' ? 12 : r === 'magic' ? 5 : 2;
  return base + Math.max(0, item.enchantment);
}

export function isSalvageJunkCandidate(state: GameState, item: ItemInstance): boolean {
  const tpl = getItemTemplate(item);
  if (!tpl?.equipSlot) return false;
  if (!isItemKnown(item, state) || item.cursed) return false;
  if (item.rarity === 'legendary') return false; // Protect legendaries from bulk salvage
  const cmp = compareItemToEquipped(state.player, item, state);
  return Boolean(cmp && cmp.verdict === 'downgrade');
}

export function previewSalvageJunk(state: GameState): { count: number; dust: number } {
  let count = 0;
  let dust = 0;
  for (const it of state.player.inventory) {
    if (isSalvageJunkCandidate(state, it)) {
      count++;
      dust += getSalvageDustValue(it);
    }
  }
  return { count, dust };
}

export function salvageInventoryItem(
  state: GameState,
  itemUid: string,
): { ok: boolean; dust: number; item?: ItemInstance; reason?: string } {
  const idx = state.player.inventory.findIndex((i) => i.uid === itemUid);
  if (idx === -1) return { ok: false, dust: 0, reason: 'Item not found in inventory.' };
  const item = state.player.inventory[idx];
  const tpl = getItemTemplate(item);
  if (!tpl?.equipSlot) return { ok: false, dust: 0, reason: 'Only equipment can be salvaged.' };
  if (item.cursed && item.identified) return { ok: false, dust: 0, reason: 'Cannot salvage cursed gear.' };

  const dust = getSalvageDustValue(item);
  state.player.inventory.splice(idx, 1);
  state.player.runeDust += dust;
  return { ok: true, dust, item };
}

export function salvageAllJunk(state: GameState): { count: number; dustGained: number } {
  const keep: ItemInstance[] = [];
  let count = 0;
  let dustGained = 0;
  for (const item of state.player.inventory) {
    if (isSalvageJunkCandidate(state, item)) {
      count++;
      dustGained += getSalvageDustValue(item);
    } else {
      keep.push(item);
    }
  }
  state.player.inventory = keep;
  state.player.runeDust += dustGained;
  return { count, dustGained };
}
