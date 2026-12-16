import type {
  BoonId,
  CompanionKind,
  GodId,
  RuneId,
  RunewordId,
  VillageUpgradeId,
} from '../types';

export interface BoonDef {
  id: BoonId;
  name: string;
  god: GodId | 'duo';
  godLabel: string;
  requiresGods?: [GodId, GodId];
  summary: string;
  color: string;
}

export const BOONS: Record<BoonId, BoonDef> = {
  thor_storm_crit: {
    id: 'thor_storm_crit',
    name: 'Stormcaller’s Arc',
    god: 'thor',
    godLabel: 'Thor · Storm',
    summary: 'Critical strikes chain lightning to up to 2 nearby foes for 65% weapon damage.',
    color: '#fbbf24',
  },
  thor_thunder_slam: {
    id: 'thor_thunder_slam',
    name: 'Thunderous Impact',
    god: 'thor',
    godLabel: 'Thor · Storm',
    summary: 'Critical melee blows knock enemies back 1 tile, slamming them into walls for bonus stun.',
    color: '#fbbf24',
  },
  thor_overload: {
    id: 'thor_overload',
    name: 'Skyfire Overload',
    god: 'thor',
    godLabel: 'Thor · Storm',
    summary: 'Attacks against Chilled enemies deal +45% bonus lightning damage.',
    color: '#fbbf24',
  },
  skadi_frost_step: {
    id: 'skadi_frost_step',
    name: 'Winter’s Slipstream',
    god: 'skadi',
    godLabel: 'Skadi · Frost',
    summary: 'Stepping away from an adjacent enemy Chills them for 2 turns.',
    color: '#7dd3fc',
  },
  skadi_shatter: {
    id: 'skadi_shatter',
    name: 'Glacial Shatter',
    god: 'skadi',
    godLabel: 'Skadi · Frost',
    summary: 'Defeating a Chilled enemy shatters them in an icy blast damaging adjacent foes.',
    color: '#7dd3fc',
  },
  skadi_glacial_aegis: {
    id: 'skadi_glacial_aegis',
    name: 'Rimeheart Aegis',
    god: 'skadi',
    godLabel: 'Skadi · Frost',
    summary: '+4 AC, +25% Frost Resist, and attackers risk becoming Chilled when striking you.',
    color: '#7dd3fc',
  },
  freyja_ward_overheal: {
    id: 'freyja_ward_overheal',
    name: 'Valkyrie Ward',
    god: 'freyja',
    godLabel: 'Freyja · Brísingamen',
    summary: 'Overhealing converts into a radiant Ward barrier (up to 45% Max HP) that absorbs damage.',
    color: '#f472b6',
  },
  freyja_valkyrie_bond: {
    id: 'freyja_valkyrie_bond',
    name: 'Kindred Fangs',
    god: 'freyja',
    godLabel: 'Freyja · Brísingamen',
    summary: 'Your companion gains +50% damage and shares half your Critical Strike chance.',
    color: '#f472b6',
  },
  freyja_blessed_blade: {
    id: 'freyja_blessed_blade',
    name: 'Sunlit Valor',
    god: 'freyja',
    godLabel: 'Freyja · Brísingamen',
    summary: 'Deal +18% melee damage while above 70% HP, and recover 4 HP on each kill.',
    color: '#f472b6',
  },
  loki_shadow_riposte: {
    id: 'loki_shadow_riposte',
    name: 'Trickster’s Riposte',
    god: 'loki',
    godLabel: 'Loki · Mischief',
    summary: 'Dodging an attack deals a guaranteed Critical Counter-Strike and grants 2 turns of Haste.',
    color: '#c084fc',
  },
  loki_golden_greed: {
    id: 'loki_golden_greed',
    name: 'Midas Mischief',
    god: 'loki',
    godLabel: 'Loki · Mischief',
    summary: 'Foes drop +35% Gold; picking up gold grants 3 turns of Haste.',
    color: '#c084fc',
  },
  loki_trickster_edge: {
    id: 'loki_trickster_edge',
    name: 'Serpent’s Edge',
    god: 'loki',
    godLabel: 'Loki · Mischief',
    summary: '+12% Crit Chance, +10% Dodge Chance, and critical hits pilfer 6–14 Gold.',
    color: '#c084fc',
  },
  duo_permafrost_tempest: {
    id: 'duo_permafrost_tempest',
    name: 'Permafrost Tempest',
    god: 'duo',
    godLabel: 'Duo · Thor + Skadi',
    requiresGods: ['thor', 'skadi'],
    summary: 'Stormcaller chains Chill foes, and Glacial Shatter arcs lightning to nearby enemies.',
    color: '#5eead4',
  },
  duo_valkyrie_storm: {
    id: 'duo_valkyrie_storm',
    name: 'Storm-Winged Valkyrie',
    god: 'duo',
    godLabel: 'Duo · Thor + Freyja',
    requiresGods: ['thor', 'freyja'],
    summary: 'Your companion’s attacks call down crackling thunderbolts (40% chance) for bonus lightning damage.',
    color: '#fde047',
  },
  duo_gilded_aegis: {
    id: 'duo_gilded_aegis',
    name: 'Gilded Brísingamen',
    god: 'duo',
    godLabel: 'Duo · Freyja + Loki',
    requiresGods: ['freyja', 'loki'],
    summary: 'Picking up Gold restores +4 Valkyrie Ward per 25g, protecting your streak.',
    color: '#f9a8d4',
  },
  duo_phantom_frost: {
    id: 'duo_phantom_frost',
    name: 'Phantom Frostbite',
    god: 'duo',
    godLabel: 'Duo · Skadi + Loki',
    requiresGods: ['skadi', 'loki'],
    summary: 'Dodging an attack releases a freezing mist that Chills all adjacent enemies.',
    color: '#a5f3fc',
  },
};

export interface RuneDef {
  id: RuneId;
  name: string;
  glyph: string;
  desc: string;
}

export const RUNE_DEFS: Record<RuneId, RuneDef> = {
  ansuz: { id: 'ansuz', name: 'Ansuz', glyph: 'ᚨ', desc: 'Rune of Breath & Odin’s Inspiration' },
  thurisaz: { id: 'thurisaz', name: 'Thurisaz', glyph: 'ᚦ', desc: 'Rune of Giants & Crushing Force' },
  sowilo: { id: 'sowilo', name: 'Sowilo', glyph: 'ᛊ', desc: 'Rune of the Sun & Victory' },
  isa: { id: 'isa', name: 'Isa', glyph: 'ᛁ', desc: 'Rune of Eternal Ice' },
  fehu: { id: 'fehu', name: 'Fehu', glyph: 'ᚠ', desc: 'Rune of Wealth & Golden Hoards' },
  algiz: { id: 'algiz', name: 'Algiz', glyph: 'ᛉ', desc: 'Rune of Sanctuary & Protection' },
};

export interface RunewordDef {
  id: RunewordId;
  name: string;
  slotTypes: Array<'weapon' | 'armor' | 'shield'>;
  runeCost: RuneId[];
  goldCost: number;
  dustCost: number;
  summary: string;
}

export const RUNEWORDS: Record<RunewordId, RunewordDef> = {
  fury_of_fenrir: {
    id: 'fury_of_fenrir',
    name: 'Fury of Fenrir',
    slotTypes: ['weapon'],
    runeCost: ['thurisaz', 'sowilo'],
    goldCost: 180,
    dustCost: 14,
    summary: 'Weapon: Every 3rd melee strike cleaves all adjacent foes for 130% damage.',
  },
  stormcaller_oath: {
    id: 'stormcaller_oath',
    name: 'Stormcaller’s Oath',
    slotTypes: ['weapon'],
    runeCost: ['ansuz', 'thurisaz'],
    goldCost: 220,
    dustCost: 16,
    summary: 'Weapon: Critical strikes knock foes back 1 tile and crackle with bonus lightning.',
  },
  hoard_andvari: {
    id: 'hoard_andvari',
    name: 'Andvari’s Hoard',
    slotTypes: ['weapon'],
    runeCost: ['fehu', 'ansuz'],
    goldCost: 160,
    dustCost: 12,
    summary: 'Weapon: Slain foes drop +40% Gold and +20% Rune Dust.',
  },
  sunfire_aegis: {
    id: 'sunfire_aegis',
    name: 'Sunfire Aegis',
    slotTypes: ['armor'],
    runeCost: ['sowilo', 'algiz'],
    goldCost: 210,
    dustCost: 16,
    summary: 'Armor: +25% Fire Resist and reflects 25% of melee hits back as searing fire.',
  },
  rimeheart_carapace: {
    id: 'rimeheart_carapace',
    name: 'Rimeheart Carapace',
    slotTypes: ['armor'],
    runeCost: ['isa', 'algiz'],
    goldCost: 200,
    dustCost: 15,
    summary: 'Armor: +4 CON, +30% Frost Resist, and chills melee attackers.',
  },
  bulwark_heimdall: {
    id: 'bulwark_heimdall',
    name: 'Bulwark of Heimdall',
    slotTypes: ['shield'],
    runeCost: ['algiz', 'fehu'],
    goldCost: 190,
    dustCost: 14,
    summary: 'Shield: +6 AC and grants +10 Valkyrie Ward whenever entering a new dungeon floor.',
  },
};

export interface VillageUpgradeDef {
  id: VillageUpgradeId;
  name: string;
  goldCost: number;
  dustCost: number;
  summary: string;
  building: 'shop_tavern' | 'shop_smithy';
}

export const VILLAGE_UPGRADES: Record<VillageUpgradeId, VillageUpgradeDef> = {
  mead_hall_trophies: {
    id: 'mead_hall_trophies',
    name: 'Mead Hall Trophy Alcove',
    goldCost: 220,
    dustCost: 10,
    building: 'shop_tavern',
    summary: 'Mount slain Boss heads for +4% Crit Chance and +10% Gold per Boss Trophy.',
  },
  smithy_runeforge: {
    id: 'smithy_runeforge',
    name: 'Brokk’s Elder Runeforge',
    goldCost: 260,
    dustCost: 14,
    building: 'shop_smithy',
    summary: 'Unlocks Elder Futhark Runeword engraving on equipped Weapons, Armor & Shields.',
  },
  kennel_training: {
    id: 'kennel_training',
    name: 'Skaldheim Beast-Yard',
    goldCost: 180,
    dustCost: 8,
    building: 'shop_tavern',
    summary: 'Companion gains +50% XP and +40% Auto-Grind yield.',
  },
  valhalla_hearth: {
    id: 'valhalla_hearth',
    name: 'Hearth of Eir',
    goldCost: 240,
    dustCost: 12,
    building: 'shop_tavern',
    summary: 'Begin each descent with +25 Valkyrie Ward and +15% faster passive mana recovery.',
  },
};

export interface BargainChoiceDef {
  label: string;
  hint: string;
}

export interface BargainEventDef {
  id: string;
  title: string;
  lore: string;
  choices: [BargainChoiceDef, BargainChoiceDef, BargainChoiceDef];
}

export const BARGAIN_EVENTS: Record<string, BargainEventDef> = {
  mimir_well: {
    id: 'mimir_well',
    title: 'Mimir’s Shadowed Well',
    lore: 'Cool runic water shimmers inside a carved basalt basin. Loki whispers that wisdom always has a price.',
    choices: [
      { label: 'Drink Deeply', hint: '+2 INT permanently, +25 MP; lose 20% current HP.' },
      { label: 'Gather Pure Dew', hint: 'Receive a random Elder Futhark Rune & +12 Rune Dust.' },
      { label: 'Wash Weapons', hint: 'Enchant equipped weapon +1.' },
    ],
  },
  surtur_pact: {
    id: 'surtur_pact',
    title: 'Ember-Altar of Muspel',
    lore: 'Flames dance atop an obsidian slab. Greater danger calls forth greater glory.',
    choices: [
      { label: 'Swear the Blood Pact', hint: 'Next 2 floors spawn an extra Elite foe; gain +120 Gold & +18 Dust now.' },
      { label: 'Claim Ash-Blessing', hint: 'Gain +4 STR for 30 turns and an Aesir Boon choice!' },
      { label: 'Quench the Brazier', hint: 'Heal 40% HP & gain +18 Valkyrie Ward.' },
    ],
  },
  norns_dice: {
    id: 'norns_dice',
    title: 'Dice of the Three Norns',
    lore: 'Three carved bone dice clatter across the flagstone. Fate favors the bold—mostly.',
    choices: [
      { label: 'Wager Fate (25% Gold)', hint: '70% chance: +2 Enchantment on equipped gear & +2 Runes! 30% chance: lose wager.' },
      { label: 'Accept Safe Tithe', hint: 'Gain +65 Gold & +10 Valkyrie Ward.' },
      { label: 'Ask for Boon', hint: 'Roll an immediate 3-card Aesir Boon choice.' },
    ],
  },
  valkyrie_crucible: {
    id: 'valkyrie_crucible',
    title: 'Valkyrie Trial Stone',
    lore: 'A radiant spear-mark splits the altar. Choosers of the Slain watch your valor.',
    choices: [
      { label: 'Seize Vault Spoils (Collapse!)', hint: 'Gain +150g & a Rare+ relic immediately, but tremors trigger in 15 turns!' },
      { label: 'Embrace the Ward', hint: 'Gain +35 Valkyrie Ward and remove all curses.' },
      { label: 'Honor the Fallen', hint: '+120 XP & +10% Saga Streak boost (+4 streak).' },
    ],
  },
  dwarven_vault: {
    id: 'dwarven_vault',
    title: 'Dwarven Smuggler Cache',
    lore: 'Behind a loose keystone lies Brokk’s forgotten contraband ledger and locked iron box.',
    choices: [
      { label: 'Crack the Coin Box', hint: 'Gain +110 Gold & +2 random Elder Runes.' },
      { label: 'Salvage Scrap Relics', hint: 'Gain +20 Rune Dust & +1 Companion Level XP boost.' },
      { label: 'Leave an Offering', hint: 'Identify all carried items & gain an Aesir Boon choice.' },
    ],
  },
};

export function getSagaMultiplier(streak: number): number {
  if (streak >= 22) return 2.0;
  if (streak >= 12) return 1.5;
  if (streak >= 5) return 1.25;
  return 1.0;
}

export function getCompanionNextXp(level: number): number {
  return 40 + (level - 1) * 35;
}

export function getCompanionTitle(kind: CompanionKind, level: number): string {
  if (kind === 'raven') {
    if (level >= 4) return 'Huginn, All-Father’s Eye';
    if (level >= 2) return 'Huginn, Storm-Wing';
    return 'Huginn the Raven';
  }
  if (level >= 4) return 'Fenrir-Kin, Frost Alpha';
  if (level >= 2) return 'Fenrir-Kin, Runehound';
  return 'Fenrir-Kin Wolf';
}
