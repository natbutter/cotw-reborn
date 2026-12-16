import { ITEM_TEMPLATES } from './data/items';
import type {
  GameSettings,
  GameState,
  HallOfHeroesEntry,
  ItemInstance,
  SaveBundle,
  SaveSlotSummary,
} from './types';

const KEYS = {
  classicSlots: 'cotw_classic_slots_v1',
  ironman: 'cotw_ironman_save_v1',
  hall: 'cotw_hall_of_heroes_v1',
  settings: 'cotw_settings_v1',
};

const DEFAULT_SETTINGS: GameSettings = {
  showDpad: true,
  dpadLeftHanded: false,
  sfxEnabled: true,
  musicEnabled: true,
  zoom: 1.25,
};

function getStorage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    return null;
  }
  return null;
}

export function loadSettings(): GameSettings {
  const s = getStorage();
  if (!s) return { ...DEFAULT_SETTINGS };
  try {
    const raw = s.getItem(KEYS.settings);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  const s = getStorage();
  if (!s) return;
  try {
    s.setItem(KEYS.settings, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function saveGameState(state: GameState): void {
  const s = getStorage();
  if (!s) return;

  if (state.mode === 'ironman') {
    if (state.dead) {
      s.removeItem(KEYS.ironman);
    } else {
      s.setItem(KEYS.ironman, JSON.stringify(state));
    }
    return;
  }

  const all = loadClassicSlotsMap();
  all[state.saveId] = {
    summary: {
      saveId: state.saveId,
      name: state.player.name,
      archetype: state.player.archetype,
      mode: state.mode,
      level: state.player.level,
      currentDepth: state.currentDepth,
      deepestFloor: state.player.deepestFloor,
      turn: state.turn,
      updatedAt: Date.now(),
    },
    state,
  };
  s.setItem(KEYS.classicSlots, JSON.stringify(all));
}

interface StoredClassicRecord {
  summary: SaveSlotSummary;
  state: GameState;
}

function loadClassicSlotsMap(): Record<string, StoredClassicRecord> {
  const s = getStorage();
  if (!s) return {};
  try {
    const raw = s.getItem(KEYS.classicSlots);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, StoredClassicRecord>;
  } catch {
    return {};
  }
}

export function listSaveSlots(): SaveSlotSummary[] {
  const list: SaveSlotSummary[] = [];
  const ironman = loadIronmanSave();
  if (ironman && !ironman.dead) {
    list.push({
      saveId: ironman.saveId,
      name: ironman.player.name,
      archetype: ironman.player.archetype,
      mode: 'ironman',
      level: ironman.player.level,
      currentDepth: ironman.currentDepth,
      deepestFloor: ironman.player.deepestFloor,
      turn: ironman.turn,
      updatedAt: Date.now(),
    });
  }
  const classic = loadClassicSlotsMap();
  for (const rec of Object.values(classic)) {
    list.push(rec.summary);
  }
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function migrateGameState(raw: GameState): GameState {
  const state = raw as GameState & {
    player: GameState['player'] & {
      equipment: Record<string, (ItemInstance & { contents?: ItemInstance[] }) | undefined>;
    };
  };
  const p = state.player;
  if (!Array.isArray(p.inventory)) p.inventory = [];
  if (typeof p.runeDust !== 'number') p.runeDust = 0;
  if (typeof p.lastDungeonDepth !== 'number') p.lastDungeonDepth = p.deepestFloor ?? 0;
  if (typeof p.graceCooldown !== 'number') p.graceCooldown = 0;
  if (!p.companion) {
    p.companion = {
      kind: 'raven',
      active: true,
      x: p.x,
      y: p.y,
      koTurns: 0,
      bountyCourierTurns: 0,
      xp: 0,
      level: 1,
      stance: 'harrier',
    };
  } else {
    if (typeof p.companion.koTurns !== 'number') p.companion.koTurns = 0;
    if (typeof p.companion.bountyCourierTurns !== 'number') p.companion.bountyCourierTurns = 0;
    if (typeof p.companion.xp !== 'number') p.companion.xp = 0;
    if (typeof p.companion.level !== 'number') p.companion.level = 1;
    if (!p.companion.stance) p.companion.stance = 'harrier';
  }
  if (typeof p.wardHp !== 'number') p.wardHp = 0;
  if (typeof p.sagaStreak !== 'number') p.sagaStreak = 0;
  if (!Array.isArray(p.boons)) p.boons = [];
  if (!p.runes || typeof p.runes !== 'object') p.runes = {};
  if (!Array.isArray(p.villageUpgrades)) p.villageUpgrades = [];
  if (!p.bestiaryKills || typeof p.bestiaryKills !== 'object') p.bestiaryKills = {};
  if (!Array.isArray(p.discoveredItems)) p.discoveredItems = [];
  if (typeof p.meleeHitCounter !== 'number') p.meleeHitCounter = 0;
  if (typeof p.bloodPactFloors !== 'number') p.bloodPactFloors = 0;
  if (typeof p.vaultCollapseTurns !== 'number') p.vaultCollapseTurns = 0;
  if (!state.floorResets) {
    state.floorResets = {};
  }

  const flattenLegacyItem = (item: ItemInstance & { contents?: ItemInstance[] }) => {
    if (Array.isArray(item.contents)) {
      for (const child of item.contents) flattenLegacyItem(child);
      delete item.contents;
    }
    if (!ITEM_TEMPLATES[item.templateId]) return;
    if (!item.rarity) {
      item.rarity = ITEM_TEMPLATES[item.templateId].defaultRarity ?? 'common';
    }
    if (!p.inventory.some((x) => x.uid === item.uid)) {
      p.inventory.push(item);
    }
  };

  if (p.equipment) {
    for (const [slot, eq] of Object.entries(p.equipment)) {
      if (!eq) continue;
      const legacyEq = eq as ItemInstance & { contents?: ItemInstance[] };
      if (Array.isArray(legacyEq.contents)) {
        for (const child of legacyEq.contents) flattenLegacyItem(child);
        delete legacyEq.contents;
      }
      if (slot === 'pack' || !ITEM_TEMPLATES[eq.templateId]) {
        delete (p.equipment as Record<string, unknown>)[slot];
      } else if (!eq.rarity) {
        eq.rarity = ITEM_TEMPLATES[eq.templateId].defaultRarity ?? 'common';
      }
    }
  }

  // Normalize inventory items
  p.inventory = p.inventory.filter((it) => Boolean(ITEM_TEMPLATES[it.templateId]));
  for (const it of p.inventory) {
    if (!it.rarity) {
      it.rarity = ITEM_TEMPLATES[it.templateId].defaultRarity ?? 'common';
    }
  }

  // Normalize levels
  for (const lvl of Object.values(state.levels ?? {})) {
    if (!Array.isArray(lvl.cursedChests)) lvl.cursedChests = [];
  }

  return state;
}

export function loadIronmanSave(): GameState | null {
  const s = getStorage();
  if (!s) return null;
  try {
    const raw = s.getItem(KEYS.ironman);
    if (!raw) return null;
    return migrateGameState(JSON.parse(raw) as GameState);
  } catch {
    return null;
  }
}

export function deleteIronmanSave(): void {
  const s = getStorage();
  s?.removeItem(KEYS.ironman);
}

export function loadSaveById(saveId: string): GameState | null {
  const iron = loadIronmanSave();
  if (iron && iron.saveId === saveId) return iron;
  const classic = loadClassicSlotsMap();
  const st = classic[saveId]?.state;
  return st ? migrateGameState(st) : null;
}

export function deleteSaveById(saveId: string): void {
  const s = getStorage();
  if (!s) return;
  const iron = loadIronmanSave();
  if (iron && iron.saveId === saveId) {
    s.removeItem(KEYS.ironman);
    return;
  }
  const classic = loadClassicSlotsMap();
  if (classic[saveId]) {
    delete classic[saveId];
    s.setItem(KEYS.classicSlots, JSON.stringify(classic));
  }
}

export function calculateScore(state: GameState): number {
  const p = state.player;
  return (
    p.level * 250 +
    p.deepestFloor * 400 +
    p.kills * 25 +
    p.bossesSlain.length * 1500 +
    Math.floor((p.gold + state.bankGold) * 0.5)
  );
}

export function recordHallOfHeroes(state: GameState, cause?: string): HallOfHeroesEntry {
  const entry: HallOfHeroesEntry = {
    id: state.saveId,
    name: state.player.name,
    archetype: state.player.archetype,
    mode: state.mode,
    level: state.player.level,
    deepestFloor: state.player.deepestFloor,
    kills: state.player.kills,
    bossesSlain: state.player.bossesSlain.length,
    gold: state.player.gold + state.bankGold,
    score: calculateScore(state),
    causeOfDeath: cause ?? state.deathCause ?? 'Retired to Valhalla',
    timestamp: Date.now(),
  };

  const s = getStorage();
  if (s) {
    const list = loadHallOfHeroes().filter((e) => e.id !== entry.id);
    list.push(entry);
    list.sort((a, b) => b.score - a.score);
    s.setItem(KEYS.hall, JSON.stringify(list.slice(0, 25)));
  }
  return entry;
}

export function loadHallOfHeroes(): HallOfHeroesEntry[] {
  const s = getStorage();
  if (!s) return [];
  try {
    const raw = s.getItem(KEYS.hall);
    if (!raw) return [];
    return JSON.parse(raw) as HallOfHeroesEntry[];
  } catch {
    return [];
  }
}

export function exportSaveJson(state: GameState): string {
  const bundle: SaveBundle = {
    format: 'cotw-reborn-save',
    version: 1,
    exportedAt: Date.now(),
    state,
  };
  return JSON.stringify(bundle, null, 2);
}

export function importSaveJson(raw: string): GameState {
  const parsed = JSON.parse(raw) as Partial<SaveBundle> & Partial<GameState>;
  const state = parsed.format === 'cotw-reborn-save' && parsed.state ? parsed.state : (parsed as GameState);
  if (
    !state ||
    typeof state.saveId !== 'string' ||
    typeof state.currentDepth !== 'number' ||
    !state.player ||
    !state.levels ||
    !state.levels[state.currentDepth]
  ) {
    throw new Error('Invalid Castle of the Winds save file.');
  }
  return migrateGameState(state);
}
