import type { BiomeId } from '../types';

export interface BiomeConfig {
  id: BiomeId;
  name: string;
  subtitle: string;
  floorRangeLabel: string;
  floorBg: string;
  floorAlt: string;
  wallTop: string;
  wallFace: string;
  accentColor: string;
  ambientDarkness: number; // 0..0.9
  shadowColor: string;
  torchTint: string;
  bossTemplateId?: string;
}

export const BIOMES: Record<BiomeId, BiomeConfig> = {
  village: {
    id: 'village',
    name: 'Skaldheim Village',
    subtitle: 'Snow-Bound Haven at the Mountain Foot',
    floorRangeLabel: 'Surface',
    floorBg: '#cad9e8',
    floorAlt: '#b6cadc',
    wallTop: '#7a6855',
    wallFace: '#54483a',
    accentColor: '#f5c242',
    ambientDarkness: 0.08,
    shadowColor: 'rgba(24, 19, 36, 0.08)',
    torchTint: 'rgba(255, 205, 115, 0.30)',
  },
  mines: {
    id: 'mines',
    name: 'Abandoned Copper Mines',
    subtitle: 'Timbered Shafts & Goblin Burrows',
    floorRangeLabel: 'Floors 1–5',
    floorBg: '#998256',
    floorAlt: '#877149',
    wallTop: '#6e5c45',
    wallFace: '#47392a',
    accentColor: '#e09145',
    ambientDarkness: 0.22,
    shadowColor: 'rgba(20, 15, 30, 0.26)',
    torchTint: 'rgba(255, 194, 96, 0.38)',
    bossTemplateId: 'boss_grishnak',
  },
  crypts: {
    id: 'crypts',
    name: 'Frost-Crowned Draugr Crypts',
    subtitle: 'Runic Barrows of Fallen Jarls',
    floorRangeLabel: 'Floors 6–10',
    floorBg: '#526b78',
    floorAlt: '#465d69',
    wallTop: '#485c6b',
    wallFace: '#2a3742',
    accentColor: '#5eead4',
    ambientDarkness: 0.25,
    shadowColor: 'rgba(16, 20, 34, 0.30)',
    torchTint: 'rgba(130, 224, 232, 0.32)',
    bossTemplateId: 'boss_halvdan',
  },
  jotunheim: {
    id: 'jotunheim',
    name: 'Jotunheim Ice Caverns',
    subtitle: 'Glacial Vaults of the Frost Giants',
    floorRangeLabel: 'Floors 11–15',
    floorBg: '#6ca0cc',
    floorAlt: '#5b8eb8',
    wallTop: '#5689b8',
    wallFace: '#335b82',
    accentColor: '#bae6fd',
    ambientDarkness: 0.22,
    shadowColor: 'rgba(18, 28, 48, 0.24)',
    torchTint: 'rgba(160, 228, 255, 0.30)',
    bossTemplateId: 'boss_hrungnir',
  },
  muspelheim: {
    id: 'muspelheim',
    name: 'Muspelheim Forges',
    subtitle: 'Basalt Citadels Above Boiling Magma',
    floorRangeLabel: 'Floors 16–20',
    floorBg: '#663c38',
    floorAlt: '#57312e',
    wallTop: '#5c322c',
    wallFace: '#381b19',
    accentColor: '#fb923c',
    ambientDarkness: 0.24,
    shadowColor: 'rgba(28, 14, 20, 0.28)',
    torchTint: 'rgba(255, 140, 72, 0.34)',
    bossTemplateId: 'boss_surtur',
  },
  abyss: {
    id: 'abyss',
    name: 'Endless Niflheim Abyss',
    subtitle: 'Primeval Void Beyond the Nine Realms',
    floorRangeLabel: 'Floors 21+',
    floorBg: '#503c70',
    floorAlt: '#42305e',
    wallTop: '#4c396e',
    wallFace: '#2b1e42',
    accentColor: '#facc15',
    ambientDarkness: 0.32,
    shadowColor: 'rgba(22, 14, 36, 0.36)',
    torchTint: 'rgba(196, 138, 255, 0.32)',
    bossTemplateId: 'boss_abyssal',
  },
};

export function getBiomeForDepth(depth: number): BiomeConfig {
  if (depth <= 0) return BIOMES.village;
  if (depth <= 5) return BIOMES.mines;
  if (depth <= 10) return BIOMES.crypts;
  if (depth <= 15) return BIOMES.jotunheim;
  if (depth <= 20) return BIOMES.muspelheim;
  return BIOMES.abyss;
}
