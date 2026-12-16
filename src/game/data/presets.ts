import type { ArchetypeId, StatBlock } from '../types';

export interface ArchetypePreset {
  id: ArchetypeId;
  name: string;
  subtitle: string;
  spriteKey: string;
  baseStats: StatBlock;
  startingGold: number;
  startingWeapon: string;
  startingArmor: string;
  startingShield?: string;
  startingSpells: string[];
  description: string;
}

export const ARCHETYPE_PRESETS: Record<ArchetypeId, ArchetypePreset> = {
  huskarl: {
    id: 'huskarl',
    name: 'Huskarl',
    subtitle: 'Ironclad Frontline Warrior',
    spriteKey: 'hero_huskarl',
    baseStats: { str: 15, int: 8, con: 14, dex: 11 },
    startingGold: 95,
    startingWeapon: 'short_sword',
    startingArmor: 'leather_jerkin',
    startingShield: 'wooden_shield',
    startingSpells: ['minor_heal'],
    description: 'High strength and stamina. Begins with shield, sword, and Eir’s Touch.',
  },
  seidr_mage: {
    id: 'seidr_mage',
    name: 'Seidr-Mage',
    subtitle: 'Master of Runes & Elements',
    spriteKey: 'hero_mage',
    baseStats: { str: 9, int: 16, con: 10, dex: 13 },
    startingGold: 110,
    startingWeapon: 'staff_seidr',
    startingArmor: 'wolfskin_cloak',
    startingSpells: ['magic_missile', 'frost_bolt', 'minor_heal', 'identify_spell'],
    description: 'Deep mana pool and four starting spells to blast foes from afar.',
  },
  skald: {
    id: 'skald',
    name: 'Skald',
    subtitle: 'Agile Spellsword & Lorekeeper',
    spriteKey: 'hero_skald',
    baseStats: { str: 12, int: 13, con: 11, dex: 12 },
    startingGold: 125,
    startingWeapon: 'dagger',
    startingArmor: 'leather_jerkin',
    startingSpells: ['magic_missile', 'phase_door', 'shield_of_tyr'],
    description: 'Versatile adventurer blending steel, mobility, and runic wards.',
  },
  valkyrie: {
    id: 'valkyrie',
    name: 'Valkyrie',
    subtitle: 'Balanced Battle-Maiden',
    spriteKey: 'hero_valkyrie',
    baseStats: { str: 13, int: 11, con: 13, dex: 11 },
    startingGold: 100,
    startingWeapon: 'spear',
    startingArmor: 'leather_jerkin',
    startingShield: 'wooden_shield',
    startingSpells: ['minor_heal', 'shield_of_tyr'],
    description: 'Well-rounded spear-fighter blessed with Tyr’s protection.',
  },
};

export const NORSE_NAMES = [
  'Sigurd',
  'Astrid',
  'Leif',
  'Freydis',
  'Bjorn',
  'Lagertha',
  'Eirik',
  'Thyra',
  'Ragnar',
  'Sif',
  'Torsten',
  'Ingrid',
  'Hakon',
  'Yrsa',
  'Sven',
  'Runa',
];
