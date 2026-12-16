export type GameMode = 'classic' | 'ironman';

export type ArchetypeId = 'huskarl' | 'seidr_mage' | 'skald' | 'valkyrie';

export type BiomeId =
  | 'village'
  | 'mines'
  | 'crypts'
  | 'jotunheim'
  | 'muspelheim'
  | 'abyss';

export type TileType =
  | 'void'
  | 'wall'
  | 'floor'
  | 'snow'
  | 'cobble'
  | 'wood_floor'
  | 'tree'
  | 'water'
  | 'lava'
  | 'ice'
  | 'bridge'
  | 'door_closed'
  | 'door_open'
  | 'stairs_down'
  | 'stairs_up'
  | 'waygate'
  | 'shrine'
  | 'bonfire'
  | 'cursed_chest'
  | 'bargain_altar'
  | 'crate'
  | 'explosive_keg'
  | 'shop_smithy'
  | 'shop_alchemist'
  | 'shop_general'
  | 'shop_sage'
  | 'shop_temple'
  | 'shop_bank'
  | 'shop_tavern';

export type ShopId =
  | 'shop_smithy'
  | 'shop_alchemist'
  | 'shop_general'
  | 'shop_sage'
  | 'shop_temple'
  | 'shop_bank'
  | 'shop_tavern';

export type EquipSlot =
  | 'helm'
  | 'amulet'
  | 'cloak'
  | 'weapon'
  | 'armor'
  | 'shield'
  | 'bracers'
  | 'belt'
  | 'gloves'
  | 'ringLeft'
  | 'ringRight'
  | 'boots';

export type ItemCategory =
  | 'weapon'
  | 'shield'
  | 'helm'
  | 'armor'
  | 'bracers'
  | 'gloves'
  | 'belt'
  | 'boots'
  | 'cloak'
  | 'amulet'
  | 'ring'
  | 'potion'
  | 'scroll'
  | 'wand'
  | 'food'
  | 'tome'
  | 'treasure';

export type ItemRarity = 'common' | 'magic' | 'rare' | 'legendary';

export type LegendaryPowerId =
  | 'mjolnir_storm'
  | 'gungnir_pierce'
  | 'frostbrand_chill'
  | 'flametongue_cleave'
  | 'skadi_rebuke'
  | 'megingjord_might'
  | 'draupnir_gold'
  | 'valkyrie_grace'
  | 'wind_walker';

export type DamageType = 'physical' | 'fire' | 'frost' | 'lightning' | 'poison' | 'arcane';

export type ResistanceMap = Partial<Record<DamageType, number>>;

export interface StatBlock {
  str: number;
  int: number;
  con: number;
  dex: number;
}

export type SpellSchool = 'healing' | 'combat' | 'divination' | 'movement' | 'protection';
export type SpellTargetType = 'self' | 'bolt' | 'area' | 'item' | 'tile';

export interface SpellDef {
  id: string;
  name: string;
  school: SpellSchool;
  manaCost: number;
  targetType: SpellTargetType;
  range: number;
  radius?: number;
  minLevel: number;
  powerBase: number;
  powerPerInt: number;
  damageType?: DamageType;
  description: string;
  iconKey: string;
}

export interface ItemTemplate {
  id: string;
  name: string;
  category: ItemCategory;
  equipSlot?: EquipSlot | 'ring';
  value: number;
  stackable: boolean;
  spriteKey: string;
  description: string;
  minDepth?: number;
  defaultRarity?: ItemRarity;
  legendaryPowerId?: LegendaryPowerId;
  legendaryPowerText?: string;
  // Combat/Gear stats
  damageMin?: number;
  damageMax?: number;
  damageType?: DamageType;
  ac?: number;
  statBonuses?: Partial<StatBlock>;
  maxHpBonus?: number;
  maxMpBonus?: number;
  resistances?: ResistanceMap;
  // Consumable / Special
  effectId?: string;
  spellId?: string;
  chargesMax?: number;
  alwaysCursed?: boolean;
  requiresIdentification?: boolean;
}

export interface ItemInstance {
  uid: string;
  templateId: string;
  quantity: number;
  rarity: ItemRarity;
  enchantment: number; // -3 to +6
  cursed: boolean;
  identified: boolean;
  charges?: number;
  affixName?: string;
  bonusStats?: Partial<StatBlock>;
  bonusAc?: number;
  bonusDamage?: number;
  bonusResist?: ResistanceMap;
  legendaryPowerId?: LegendaryPowerId;
  legendaryPowerText?: string;
  runewordId?: RunewordId;
  runewordName?: string;
}

export interface GroundItem {
  id: string;
  x: number;
  y: number;
  item?: ItemInstance;
  gold?: number;
}

export type TrapKind = 'spike' | 'frost' | 'flame' | 'teleport' | 'alarm';

export interface TrapInstance {
  id: string;
  x: number;
  y: number;
  kind: TrapKind;
  revealed: boolean;
  triggered: boolean;
}

export interface ShrineInstance {
  id: string;
  x: number;
  y: number;
  kind: 'odin' | 'thor' | 'freya' | 'tyr';
  used: boolean;
}

export interface CursedChestInstance {
  id: string;
  x: number;
  y: number;
  activated: boolean;
}

export type EliteAffix = 'molten' | 'frozen' | 'vampiric' | 'thunderstruck';

export type GodId = 'thor' | 'skadi' | 'freyja' | 'loki';

export type BoonId =
  | 'thor_storm_crit'
  | 'thor_thunder_slam'
  | 'thor_overload'
  | 'skadi_frost_step'
  | 'skadi_shatter'
  | 'skadi_glacial_aegis'
  | 'freyja_ward_overheal'
  | 'freyja_valkyrie_bond'
  | 'freyja_blessed_blade'
  | 'loki_shadow_riposte'
  | 'loki_golden_greed'
  | 'loki_trickster_edge'
  | 'duo_permafrost_tempest'
  | 'duo_valkyrie_storm'
  | 'duo_gilded_aegis'
  | 'duo_phantom_frost';

export type RuneId = 'ansuz' | 'thurisaz' | 'sowilo' | 'isa' | 'fehu' | 'algiz';

export type RunewordId =
  | 'fury_of_fenrir'
  | 'stormcaller_oath'
  | 'sunfire_aegis'
  | 'bulwark_heimdall'
  | 'rimeheart_carapace'
  | 'hoard_andvari';

export type VillageUpgradeId =
  | 'mead_hall_trophies'
  | 'smithy_runeforge'
  | 'kennel_training'
  | 'valhalla_hearth';

export type CompanionKind = 'raven' | 'wolf';
export type CompanionStance = 'scout' | 'vanguard' | 'harrier';

export type GrindRiskTier = 'safe' | 'moderate' | 'risky' | 'deadly';

export interface CompanionGrindExpedition {
  targetDepth: number;
  turnsRemaining: number;
  totalTurns: number;
  riskTier: GrindRiskTier;
}

export interface CompanionState {
  kind: CompanionKind;
  active: boolean;
  x: number;
  y: number;
  koTurns: number;
  bountyCourierTurns: number;
  xp: number;
  level: number;
  stance: CompanionStance;
  grindExpedition?: CompanionGrindExpedition;
}

export interface TelegraphInstance {
  id: string;
  sourceId: string;
  sourceName: string;
  tiles: Array<{ x: number; y: number }>;
  damageMin: number;
  damageMax: number;
  damageType: DamageType;
  turnsRemaining: number;
  label: string;
}

export interface MonsterTemplate {
  id: string;
  name: string;
  biome: BiomeId;
  tier: number;
  isBoss?: boolean;
  bossTitle?: string;
  spriteKey: string;
  maxHp: number;
  ac: number;
  damageMin: number;
  damageMax: number;
  damageType: DamageType;
  xpValue: number;
  goldMin: number;
  goldMax: number;
  speed: number; // 1.0 standard
  aggroRange: number;
  rangedSpell?: {
    name: string;
    range: number;
    damageMin: number;
    damageMax: number;
    damageType: DamageType;
    cooldown: number;
  };
  telegraphAttack?: {
    name: string;
    pattern: 'ring' | 'line' | 'cross' | 'nova';
    radius: number;
    damageMin: number;
    damageMax: number;
    damageType: DamageType;
    cooldown: number;
  };
  resistances?: ResistanceMap;
  description: string;
}

export interface MonsterInstance {
  id: string;
  templateId: string;
  name: string;
  isBoss: boolean;
  bossTitle?: string;
  eliteTier?: 'champion' | 'elite';
  affixes?: EliteAffix[];
  isLootDwarf?: boolean;
  escapeTurns?: number;
  spriteKey: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  ac: number;
  damageMin: number;
  damageMax: number;
  damageType: DamageType;
  xpValue: number;
  goldMin: number;
  goldMax: number;
  speed: number;
  aggroRange: number;
  alerted: boolean;
  cooldownSpell: number;
  cooldownTelegraph: number;
  rangedSpell?: MonsterTemplate['rangedSpell'];
  telegraphAttack?: MonsterTemplate['telegraphAttack'];
  resistances?: ResistanceMap;
  statusEffects: StatusEffect[];
}

export type StatusKind =
  | 'shield'
  | 'haste'
  | 'regen'
  | 'strength'
  | 'poison'
  | 'burn'
  | 'chill'
  | 'stun'
  | 'resist_all'
  | 'invis';

export interface StatusEffect {
  kind: StatusKind;
  turns: number;
  magnitude: number;
}

export interface HotbarBinding {
  kind: 'spell' | 'item';
  id: string; // spellId or item templateId
}

export interface BountyQuest {
  id: string;
  title: string;
  targetTemplateId: string;
  targetName: string;
  requiredCount: number;
  progress: number;
  rewardGold: number;
  rewardXp: number;
  completed: boolean;
  claimed: boolean;
}

export interface PlayerState {
  name: string;
  archetype: ArchetypeId;
  spriteKey: string;
  x: number;
  y: number;
  level: number;
  xp: number;
  nextLevelXp: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  gold: number;
  stats: StatBlock;
  unspentStatPoints: number;
  equipment: Partial<Record<EquipSlot, ItemInstance>>;
  inventory: ItemInstance[];
  runeDust: number;
  companion: CompanionState;
  graceCooldown: number;
  knownSpells: string[];
  hotbar: Array<HotbarBinding | null>;
  statusEffects: StatusEffect[];
  kills: number;
  bossesSlain: string[];
  deepestFloor: number;
  lastDungeonDepth: number;
  unlockedWaygates: number[]; // floors e.g. [0, 1, 2, ...]
  recallAnchor?: { depth: number; x: number; y: number };
  bounty: BountyQuest | null;
  wardHp: number;
  sagaStreak: number;
  boons: BoonId[];
  pendingBoonChoices?: BoonId[];
  pendingBargainId?: string;
  runes: Partial<Record<RuneId, number>>;
  villageUpgrades: VillageUpgradeId[];
  bestiaryKills: Record<string, number>;
  discoveredItems: string[];
  meleeHitCounter: number;
  bloodPactFloors: number;
  vaultCollapseTurns: number;
}

export interface LevelState {
  depth: number;
  biome: BiomeId;
  width: number;
  height: number;
  tiles: TileType[];
  explored: boolean[];
  visible: boolean[];
  monsters: MonsterInstance[];
  groundItems: GroundItem[];
  traps: TrapInstance[];
  shrines: ShrineInstance[];
  telegraphs: TelegraphInstance[];
  cursedChests: CursedChestInstance[];
  stairsUp?: { x: number; y: number };
  stairsDown?: { x: number; y: number };
  waygatePos?: { x: number; y: number };
}

export interface LogEntry {
  turn: number;
  text: string;
  tone: 'info' | 'combat' | 'loot' | 'magic' | 'danger' | 'victory';
}

export interface UnidentifiedAppearances {
  potions: Record<string, string>; // templateId -> "Crimson Vial"
  scrolls: Record<string, string>; // templateId -> "Scroll of 'THOR-GALDR'"
}

export interface GameState {
  version: number;
  saveId: string;
  seed: number;
  turn: number;
  mode: GameMode;
  currentDepth: number;
  levels: Record<number, LevelState>;
  floorResets?: Record<number, number>;
  player: PlayerState;
  bankGold: number;
  bankItems: ItemInstance[];
  identifiedTemplates: string[];
  appearances: UnidentifiedAppearances;
  shopInventories: Partial<Record<ShopId, ItemInstance[]>>;
  shopRefreshTurn: number;
  log: LogEntry[];
  dead: boolean;
  deathCause?: string;
}

export interface VisualEvent {
  type:
    | 'move'
    | 'lunge'
    | 'projectile'
    | 'aoe'
    | 'float_text'
    | 'shake'
    | 'sfx'
    | 'flash'
    | 'hitstop'
    | 'coin_fountain'
    | 'combo_sfx';
  x?: number;
  y?: number;
  fromX?: number;
  fromY?: number;
  toX?: number;
  toY?: number;
  text?: string;
  color?: string;
  damageType?: DamageType;
  radius?: number;
  sfx?: string;
  count?: number;
  comboStep?: number;
  comboKind?: 'hit' | 'coin';
}

export interface DerivedStats {
  effectiveStats: StatBlock;
  ac: number;
  damageMin: number;
  damageMax: number;
  damageType: DamageType;
  spellPower: number;
  dodgeChance: number;
  critChance: number;
  resistances: ResistanceMap;
  maxHp: number;
  maxMp: number;
  speedPenalty: number;
}

export interface HallOfHeroesEntry {
  id: string;
  name: string;
  archetype: ArchetypeId;
  mode: GameMode;
  level: number;
  deepestFloor: number;
  kills: number;
  bossesSlain: number;
  gold: number;
  score: number;
  causeOfDeath: string;
  timestamp: number;
}

export interface GameSettings {
  showDpad: boolean;
  dpadLeftHanded: boolean;
  sfxEnabled: boolean;
  musicEnabled: boolean;
  zoom: number; // 1 | 1.25 | 1.5 | 2
}

export interface SaveSlotSummary {
  saveId: string;
  name: string;
  archetype: ArchetypeId;
  mode: GameMode;
  level: number;
  currentDepth: number;
  deepestFloor: number;
  turn: number;
  updatedAt: number;
}

export interface SaveBundle {
  format: 'cotw-reborn-save';
  version: number;
  exportedAt: number;
  state: GameState;
}
