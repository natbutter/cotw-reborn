import { applyDamageMitigation, getDerivedStats, hasBoon, hasLegendaryPower, hasRuneword } from './combat';
import { getBiomeForDepth } from './data/biomes';
import { createItem, generateRunAppearances, ITEM_TEMPLATES, pickRandomLootTemplate } from './data/items';
import { getMonsterPoolForBiome, MONSTER_TEMPLATES } from './data/monsters';
import { ARCHETYPE_PRESETS } from './data/presets';
import {
  BARGAIN_EVENTS,
  BOONS,
  getCompanionNextXp,
  getCompanionTitle,
  getSagaMultiplier,
  RUNE_DEFS,
  RUNEWORDS,
  VILLAGE_UPGRADES,
} from './data/saga';
import { SPELLS } from './data/spells';
import { generateDungeonFloor, generateVillage, promoteMonsterElite, spawnMonsterFromTemplate } from './dungeon';
import { computeFov, getLinePoints, hasLineOfSight, isWalkableTile } from './fov';
import {
  addItemToInventory,
  compareItemToEquipped,
  computeItemPowerScore,
  consumeOneItem,
  equipItemFromInventory,
  findConsumableByTemplate,
  findItemInPlayer,
  getAvailableUpgrades,
  getItemDisplayName,
  getItemTemplate,
  identifyAllCarried,
  removeCurseFromPlayer,
  salvageAllJunk,
  salvageInventoryItem,
  unequipItemToInventory,
} from './inventory';
import { findAutoExploreStep, findPath } from './pathfinding';
import { makeUid, RNG } from './rng';
import { migrateGameState } from './storage';
import type {
  ArchetypeId,
  BoonId,
  BountyQuest,
  CompanionKind,
  CompanionStance,
  DamageType,
  EquipSlot,
  GameMode,
  GameState,
  GodId,
  GrindRiskTier,
  ItemInstance,
  LevelState,
  LogEntry,
  MonsterInstance,
  RuneId,
  RunewordId,
  ShopId,
  StatBlock,
  TelegraphInstance,
  VillageUpgradeId,
  VisualEvent,
} from './types';

export interface CreateNewGameOptions {
  name: string;
  archetype: ArchetypeId;
  mode: GameMode;
  stats?: StatBlock;
  seed?: number;
}

export class GameEngine {
  state: GameState;
  private rng: RNG;
  private events: VisualEvent[] = [];

  constructor(state: GameState) {
    this.state = migrateGameState(state);
    this.rng = new RNG(this.state.seed ^ (this.state.turn + 1));
    this.syncPlayerMaxResources();
    this.updateFov();
  }

  static createNew(opts: CreateNewGameOptions): GameEngine {
    const seed = opts.seed ?? Math.floor(Math.random() * 0x7fffffff);
    const rng = new RNG(seed);
    const preset = ARCHETYPE_PRESETS[opts.archetype];
    const stats = opts.stats ? { ...opts.stats } : { ...preset.baseStats };

    const appearances = generateRunAppearances(rng);
    const village = generateVillage(seed);

    const belt = createItem('leather_belt', rng, {
      identified: true,
      enchantment: 0,
      cursed: false,
      forceRarity: 'common',
    });
    const weapon = createItem(preset.startingWeapon, rng, {
      identified: true,
      enchantment: 0,
      cursed: false,
      forceRarity: 'common',
    });
    const armor = createItem(preset.startingArmor, rng, {
      identified: true,
      enchantment: 0,
      cursed: false,
      forceRarity: 'common',
    });
    const shield = preset.startingShield
      ? createItem(preset.startingShield, rng, {
          identified: true,
          enchantment: 0,
          cursed: false,
          forceRarity: 'common',
        })
      : undefined;

    const healingPot = createItem('potion_healing', rng, { quantity: 2, identified: true });
    const idScroll = createItem('scroll_identify', rng, { quantity: 1, identified: true });
    const recallScroll = createItem('scroll_recall', rng, { quantity: 1, identified: true });
    const rations = createItem('rations', rng, { quantity: 2, identified: true });

    const hotbar: GameState['player']['hotbar'] = [
      preset.startingSpells[0] ? { kind: 'spell', id: preset.startingSpells[0] } : null,
      preset.startingSpells[1] ? { kind: 'spell', id: preset.startingSpells[1] } : null,
      { kind: 'item', id: 'potion_healing' },
      { kind: 'item', id: 'scroll_recall' },
      preset.startingSpells[2] ? { kind: 'spell', id: preset.startingSpells[2] } : null,
      { kind: 'item', id: 'rations' },
    ];

    const state: GameState = {
      version: 1,
      saveId: makeUid('save'),
      seed,
      turn: 0,
      mode: opts.mode,
      currentDepth: 0,
      levels: { 0: village },
      floorResets: {},
      player: {
        name: opts.name.trim() || 'Sigurd',
        archetype: opts.archetype,
        spriteKey: preset.spriteKey,
        x: 15,
        y: 12,
        level: 1,
        xp: 0,
        nextLevelXp: 100,
        hp: 40,
        maxHp: 40,
        mp: 20,
        maxMp: 20,
        gold: preset.startingGold,
        stats,
        unspentStatPoints: 0,
        equipment: {
          weapon,
          armor,
          ...(shield ? { shield } : {}),
          belt,
        },
        inventory: [healingPot, idScroll, recallScroll, rations],
        runeDust: 0,
        companion: {
          kind: 'raven',
          active: true,
          x: 14,
          y: 12,
          koTurns: 0,
          bountyCourierTurns: 0,
          xp: 0,
          level: 1,
          stance: 'harrier',
        },
        graceCooldown: 0,
        knownSpells: [...preset.startingSpells],
        hotbar,
        statusEffects: [],
        kills: 0,
        bossesSlain: [],
        deepestFloor: 0,
        lastDungeonDepth: 0,
        unlockedWaygates: [0],
        bounty: null,
        wardHp: 0,
        sagaStreak: 0,
        boons: [],
        runes: {},
        villageUpgrades: [],
        bestiaryKills: {},
        discoveredItems: [
          weapon.templateId,
          armor.templateId,
          ...(shield ? [shield.templateId] : []),
          belt.templateId,
          'potion_healing',
          'scroll_identify',
          'scroll_recall',
          'rations',
        ],
        meleeHitCounter: 0,
        bloodPactFloors: 0,
        vaultCollapseTurns: 0,
      },
      bankGold: 0,
      bankItems: [],
      identifiedTemplates: ['potion_healing', 'scroll_identify', 'scroll_recall'],
      appearances,
      shopInventories: {},
      shopRefreshTurn: -999,
      log: [
        {
          turn: 0,
          text: `Welcome to Skaldheim, ${opts.name.trim() || 'Sigurd'}. Visit the shops or enter the northern mine gate!`,
          tone: 'info',
        },
      ],
      dead: false,
    };

    const engine = new GameEngine(state);
    engine.refreshShopInventories(true);
    engine.rollTavernBounty();
    engine.syncPlayerMaxResources(true);
    return engine;
  }

  get currentLevel(): LevelState {
    return this.state.levels[this.state.currentDepth];
  }

  consumeVisualEvents(): VisualEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  private emit(ev: VisualEvent) {
    this.events.push(ev);
  }

  addLog(text: string, tone: LogEntry['tone'] = 'info') {
    this.state.log.unshift({ turn: this.state.turn, text, tone });
    if (this.state.log.length > 100) {
      this.state.log.length = 100;
    }
  }

  getDerived() {
    return getDerivedStats(this.state.player);
  }

  syncPlayerMaxResources(fillToFull = false) {
    const d = this.getDerived();
    this.state.player.maxHp = d.maxHp;
    this.state.player.maxMp = d.maxMp;
    if (fillToFull) {
      this.state.player.hp = d.maxHp;
      this.state.player.mp = d.maxMp;
    } else {
      this.state.player.hp = Math.min(this.state.player.hp, d.maxHp);
      this.state.player.mp = Math.min(this.state.player.mp, d.maxMp);
    }
  }

  updateFov() {
    const level = this.currentLevel;
    const radius = level.depth === 0 ? 11 : 8;
    computeFov(level, this.state.player.x, this.state.player.y, radius);
  }

  getVisibleMonsters(): MonsterInstance[] {
    const level = this.currentLevel;
    return level.monsters.filter((m) => level.visible[m.y * level.width + m.x]);
  }

  itemName(item: ItemInstance): string {
    return getItemDisplayName(item, this.state.identifiedTemplates, this.state.appearances);
  }

  // === SHOP & BOUNTY MANAGEMENT ===
  refreshShopInventories(force = false) {
    if (!force && this.state.turn - this.state.shopRefreshTurn < 120) return;
    this.state.shopRefreshTurn = this.state.turn;
    const depth = Math.max(1, this.state.player.deepestFloor);

    const makeStock = (ids: string[], count: number): ItemInstance[] => {
      const list: ItemInstance[] = [];
      const eligible = ids.filter((id) => (ITEM_TEMPLATES[id]?.minDepth ?? 0) <= depth + 3);
      for (let i = 0; i < count; i++) {
        const id = this.rng.pick(eligible.length > 0 ? eligible : ids);
        list.push(createItem(id, this.rng, { depth, identified: true, cursed: false }));
      }
      return list;
    };

    this.state.shopInventories = {
      shop_smithy: [
        ...makeStock(
          [
            'dagger',
            'short_sword',
            'hand_axe',
            'spear',
            'broad_sword',
            'war_hammer',
            'wooden_shield',
            'iron_kite_shield',
            'leather_jerkin',
            'ring_mail',
            'scale_hauberk',
            'leather_cap',
            'gjermundbu_helm',
            'iron_bracers',
            'gauntlets_strength',
            'boots_traveler',
          ],
          7,
        ),
        // Exorbitant Mythic Vault Forge Relics (chase gear!)
        createItem(this.rng.pick(['gungnir', 'mjolnir_echo', 'frostbrand', 'flametongue']), this.rng, {
          depth: Math.max(8, depth + 4),
          enchantment: 3,
          identified: true,
          cursed: false,
          forceRarity: 'legendary',
        }),
        createItem(this.rng.pick(['valkyrie_plate', 'aegis_frost']), this.rng, {
          depth: Math.max(8, depth + 4),
          enchantment: 2,
          identified: true,
          cursed: false,
          forceRarity: 'legendary',
        }),
      ],
      shop_alchemist: [
        createItem('potion_healing', this.rng, { quantity: 3, identified: true }),
        createItem('potion_mana', this.rng, { quantity: 2, identified: true }),
        createItem('potion_greater_healing', this.rng, { quantity: 1, identified: true }),
        ...makeStock(['potion_haste', 'potion_strength', 'potion_resistance', 'potion_regen'], 4),
      ],
      shop_general: [
        createItem('rations', this.rng, { quantity: 4, identified: true }),
        createItem('mead_horn', this.rng, { quantity: 2, identified: true }),
        createItem('leather_belt', this.rng, { identified: true, enchantment: 0, cursed: false }),
        createItem('war_belt', this.rng, { identified: true, cursed: false }),
        createItem('wolfskin_cloak', this.rng, { identified: true, cursed: false }),
        createItem('boots_traveler', this.rng, { identified: true, cursed: false }),
        ...makeStock(['amulet_vitality', 'ring_protection', 'ring_might'], 2),
        createItem(this.rng.pick(['megingjord_belt', 'ring_draupnir', 'boots_striding']), this.rng, {
          depth: Math.max(7, depth + 4),
          enchantment: 2,
          identified: true,
          cursed: false,
          forceRarity: 'legendary',
        }),
      ],
      shop_sage: [
        createItem('scroll_identify', this.rng, { quantity: 2, identified: true }),
        createItem('scroll_recall', this.rng, { quantity: 2, identified: true }),
        createItem('scroll_remove_curse', this.rng, { quantity: 1, identified: true }),
        ...makeStock(
          [
            'scroll_magic_map',
            'scroll_phase',
            'scroll_enchant_weapon',
            'scroll_enchant_armor',
            'wand_frost',
            'wand_fire',
            'tome_fireball',
            'tome_lightning',
            'tome_recall',
            'tome_shield',
            'tome_heal_greater',
            'tome_dimension_door',
          ],
          6,
        ),
        createItem(this.rng.pick(['crown_of_seidr', 'wand_lightning']), this.rng, {
          depth: Math.max(7, depth + 4),
          enchantment: 3,
          identified: true,
          cursed: false,
          forceRarity: 'rare',
        }),
      ],
    };
  }

  rollTavernBounty() {
    const d = Math.max(1, this.state.player.deepestFloor);
    const biome = getBiomeForDepth(d);
    const candidates = Object.values(MONSTER_TEMPLATES).filter(
      (m) =>
        !m.isBoss &&
        m.id !== 'treasure_dwarf' &&
        (m.biome === biome.id || m.tier <= Math.max(3, Math.ceil(d / 2) + 1)),
    );
    const target = this.rng.pick(candidates);
    const count = this.rng.int(3, 5);
    const bounty: BountyQuest = {
      id: makeUid('bnty'),
      title: `Skaldheim Bounty: ${target.name}`,
      targetTemplateId: target.id,
      targetName: target.name,
      requiredCount: count,
      progress: 0,
      rewardGold: 55 + target.tier * 22,
      rewardXp: 45 + target.tier * 25,
      completed: false,
      claimed: false,
    };
    this.state.player.bounty = bounty;
  }

  // === MOVEMENT & ACTIONS ===
  stepPlayerMove(dx: number, dy: number): boolean {
    if (this.state.dead) return false;
    if (dx === 0 && dy === 0) return this.stepPlayerWait();

    const level = this.currentLevel;
    const nx = this.state.player.x + dx;
    const ny = this.state.player.y + dy;

    if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) return false;

    const monster = level.monsters.find((m) => m.x === nx && m.y === ny);
    if (monster) {
      this.performMeleeAttack(monster);
      this.endPlayerTurn();
      return true;
    }

    const tile = level.tiles[ny * level.width + nx];
    if (tile === 'door_closed') {
      level.tiles[ny * level.width + nx] = 'door_open';
      this.emit({ type: 'sfx', sfx: 'door' });
      this.addLog('You open the door.', 'info');
      this.endPlayerTurn();
      return true;
    }

    if (tile === 'crate') {
      this.smashCrateAt(nx, ny);
      this.endPlayerTurn();
      return true;
    }

    if (tile === 'explosive_keg') {
      this.kickExplosiveKeg(nx, ny, dx, dy);
      this.endPlayerTurn();
      return true;
    }

    if (!isWalkableTile(tile)) {
      this.emit({ type: 'sfx', sfx: 'bump' });
      return false;
    }

    const prevX = this.state.player.x;
    const prevY = this.state.player.y;

    // Skadi's Winter Slipstream: stepping away from adjacent foes chills them!
    if (hasBoon(this.state.player, 'skadi_frost_step')) {
      for (const m of level.monsters) {
        if (m.hp <= 0) continue;
        const wasAdj = Math.max(Math.abs(m.x - prevX), Math.abs(m.y - prevY)) <= 1;
        const nowDist = Math.max(Math.abs(m.x - nx), Math.abs(m.y - ny));
        if (wasAdj && nowDist > 1) {
          this.addStatusEffect(m.statusEffects, 'chill', 3, 2);
          this.emit({ type: 'float_text', x: m.x, y: m.y, text: 'FROST STEP', color: '#7dd3fc' });
        }
      }
    }

    const comp = this.state.player.companion;
    if (this.isCompanionPresentOnMap() && comp.x === nx && comp.y === ny) {
      comp.x = prevX;
      comp.y = prevY;
    }
    this.state.player.x = nx;
    this.state.player.y = ny;

    this.emit({ type: 'move', fromX: prevX, fromY: prevY, toX: nx, toY: ny });
    this.emit({ type: 'sfx', sfx: level.depth === 0 ? 'step_snow' : 'step' });

    if (tile === 'cursed_chest') {
      this.activateCursedChest(nx, ny);
    } else if (tile === 'bargain_altar') {
      this.activateBargainAltar(nx, ny);
    }

    // Auto-collect gold & items on step
    this.autoPickupAt(nx, ny);
    // Check traps
    this.checkTrapAt(nx, ny);

    if (!this.state.dead) {
      // Ice slide flavor (optional single nudge if safe unless Wind Walker equipped)
      if (tile === 'ice' && !hasLegendaryPower(this.state.player, 'wind_walker') && this.rng.chance(0.25)) {
        this.addLog('Your boots slip briefly on the glacial ice!', 'info');
      }
      this.endPlayerTurn();
    }
    return true;
  }

  stepPlayerWait(): boolean {
    if (this.state.dead) return false;
    this.endPlayerTurn();
    return true;
  }

  stepTowardsTile(tx: number, ty: number): { moved: boolean; arrived: boolean; blockedReason?: string } {
    if (this.state.dead) return { moved: false, arrived: false };
    const { x, y } = this.state.player;
    if (x === tx && y === ty) return { moved: false, arrived: true };

    const level = this.currentLevel;
    const targetMob = level.monsters.find((m) => m.x === tx && m.y === ty);
    if (targetMob && Math.abs(tx - x) <= 1 && Math.abs(ty - y) <= 1) {
      const ok = this.stepPlayerMove(tx - x, ty - y);
      return { moved: ok, arrived: true };
    }

    const path = findPath(level, x, y, tx, ty, {
      avoidMonsters: true,
      avoidTraps: true,
      allowTargetMonster: Boolean(targetMob),
      requireExplored: level.depth > 0,
    });
    if (!path || path.length === 0) {
      return { moved: false, arrived: false, blockedReason: 'No clear path to target.' };
    }
    const next = path[0];
    const ok = this.stepPlayerMove(next.x - x, next.y - y);
    const arrived = this.state.player.x === tx && this.state.player.y === ty;
    return { moved: ok, arrived };
  }

  stepAutoExplore(): { moved: boolean; stopReason?: string } {
    if (this.state.dead) return { moved: false, stopReason: 'You are dead.' };
    if (this.state.currentDepth === 0) {
      return { moved: false, stopReason: 'In Skaldheim Village — enter the dungeon north of the bonfire!' };
    }
    const res = findAutoExploreStep(this.state);
    if ('stopReason' in res) {
      this.addLog(res.stopReason, 'info');
      return { moved: false, stopReason: res.stopReason };
    }
    const ok = this.stepPlayerMove(res.dx, res.dy);
    return { moved: ok };
  }

  stepSafeRest(): { rested: boolean; stopReason?: string } {
    if (this.state.dead) return { rested: false, stopReason: 'Dead.' };
    if (this.getVisibleMonsters().length > 0) {
      const msg = 'Cannot rest with enemies in sight!';
      this.addLog(msg, 'danger');
      return { rested: false, stopReason: msg };
    }
    if (this.currentLevel.telegraphs.length > 0) {
      return { rested: false, stopReason: 'Cannot rest during an incoming attack!' };
    }
    if (this.state.player.hp >= this.state.player.maxHp && this.state.player.mp >= this.state.player.maxMp) {
      return { rested: false, stopReason: 'Health and Mana are already full.' };
    }
    // Rest regenerates extra HP/MP in village or quiet dungeon
    this.state.player.hp = Math.min(this.state.player.maxHp, this.state.player.hp + 2);
    this.state.player.mp = Math.min(this.state.player.maxMp, this.state.player.mp + 2);
    this.endPlayerTurn();
    return { rested: true };
  }

  // === INTERACTIONS & TRANSITIONS ===
  getCurrentTile(): string {
    const l = this.currentLevel;
    return l.tiles[this.state.player.y * l.width + this.state.player.x];
  }

  getGroundItemsAtPlayer() {
    const { x, y } = this.state.player;
    return this.currentLevel.groundItems.filter((g) => g.x === x && g.y === y);
  }

  pickupAllAtPlayer(): boolean {
    const level = this.currentLevel;
    const { x, y } = this.state.player;
    const here = level.groundItems.filter((g) => g.x === x && g.y === y);
    if (here.length === 0) return false;

    let pickedAny = false;
    for (const g of here) {
      if (g.gold) {
        this.collectGoldAt(x, y, g.gold);
        level.groundItems = level.groundItems.filter((item) => item.id !== g.id);
        pickedAny = true;
      } else if (g.item) {
        const res = addItemToInventory(this.state.player, g.item);
        if (res.ok) {
          this.recordDiscoveredItem(g.item.templateId);
          this.addLog(`Picked up ${this.itemName(g.item)}${res.stacked ? ' (stacked)' : ''}.`, 'loot');
          this.emit({ type: 'sfx', sfx: 'pickup' });
          level.groundItems = level.groundItems.filter((item) => item.id !== g.id);
          pickedAny = true;
        } else {
          this.addLog(`Could not pick up ${this.itemName(g.item)}: ${res.reason}`, 'danger');
        }
      }
    }
    return pickedAny;
  }

  private collectGoldAt(x: number, y: number, gold: number) {
    const p = this.state.player;
    p.gold += gold;
    this.addLog(`Picked up ${gold} gold.`, 'loot');
    this.emit({ type: 'float_text', x, y, text: `+${gold}g`, color: '#f6d365' });
    this.emit({ type: 'sfx', sfx: 'coin' });
    this.emit({ type: 'combo_sfx', comboStep: (p.sagaStreak % 8) + 1, comboKind: 'coin' });
    if (hasBoon(p, 'loki_golden_greed')) {
      this.addStatusEffect(p.statusEffects, 'haste', 3, 4);
    }
    if (hasBoon(p, 'duo_gilded_aegis')) {
      const wardGain = Math.max(1, Math.round((gold / 25) * 4));
      this.grantWard(wardGain);
    }
  }

  private recordDiscoveredItem(templateId: string) {
    if (!this.state.player.discoveredItems.includes(templateId)) {
      this.state.player.discoveredItems.push(templateId);
    }
  }

  private autoPickupAt(x: number, y: number) {
    const level = this.currentLevel;
    const here = level.groundItems.filter((g) => g.x === x && g.y === y);
    for (const g of here) {
      if (g.gold) {
        this.collectGoldAt(x, y, g.gold);
        level.groundItems = level.groundItems.filter((it) => it.id !== g.id);
      } else if (g.item) {
        const res = addItemToInventory(this.state.player, g.item);
        if (res.ok) {
          this.recordDiscoveredItem(g.item.templateId);
          const cmp = compareItemToEquipped(this.state.player, g.item, this.state);
          const isUpgrade = cmp && (cmp.verdict === 'upgrade' || cmp.verdict === 'empty_slot');
          if (isUpgrade) {
            this.addLog(
              `Looted ${this.itemName(g.item)} [${cmp.slotLabel} — UPGRADE!].`,
              'victory',
            );
            this.emit({ type: 'float_text', x, y, text: `▲ ${cmp.slotLabel} Upgrade!`, color: '#4ade80' });
          } else {
            this.addLog(`Looted ${this.itemName(g.item)}${res.stacked ? ' (stacked)' : ''}.`, 'loot');
          }
          this.emit({ type: 'sfx', sfx: 'pickup' });
          level.groundItems = level.groundItems.filter((it) => it.id !== g.id);
        } else {
          this.addLog(`Inventory full — left ${this.itemName(g.item)} on the ground.`, 'danger');
        }
      }
    }
  }

  descendStairs(): boolean {
    const tile = this.getCurrentTile();
    if (tile !== 'stairs_down') {
      this.addLog('There are no stairs descending here.', 'info');
      return false;
    }
    const nextDepth = this.state.currentDepth + 1;
    this.transitionToFloor(nextDepth, 'from_above');
    return true;
  }

  ascendStairs(): boolean {
    const tile = this.getCurrentTile();
    if (tile !== 'stairs_up') {
      this.addLog('There are no stairs ascending here.', 'info');
      return false;
    }
    const prevDepth = Math.max(0, this.state.currentDepth - 1);
    this.transitionToFloor(prevDepth, 'from_below');
    return true;
  }

  transitionToFloor(targetDepth: number, entry: 'from_above' | 'from_below' | 'waygate') {
    const isNewLevel = !this.state.levels[targetDepth];
    if (isNewLevel) {
      this.state.levels[targetDepth] = generateDungeonFloor(targetDepth, this.state.seed);
    }
    this.state.currentDepth = targetDepth;
    const level = this.currentLevel;
    const p = this.state.player;
    p.vaultCollapseTurns = 0;

    if (targetDepth > 0) {
      p.lastDungeonDepth = targetDepth;
      if (targetDepth > p.deepestFloor) {
        p.deepestFloor = targetDepth;
      }
      if (!p.unlockedWaygates.includes(targetDepth)) {
        p.unlockedWaygates.push(targetDepth);
        p.unlockedWaygates.sort((a, b) => a - b);
        this.addLog(`Waygate attuned for Floor ${targetDepth}!`, 'magic');
      }
      if (p.villageUpgrades.includes('valhalla_hearth') && isNewLevel) {
        this.grantWard(25);
      }
      if (hasRuneword(p, 'bulwark_heimdall')) {
        this.grantWard(10);
      }
      if (isNewLevel && p.bloodPactFloors > 0) {
        p.bloodPactFloors -= 1;
        const candidate = level.monsters.find((m) => !m.isBoss && !m.eliteTier && !m.isLootDwarf);
        if (candidate) {
          promoteMonsterElite(candidate, 'elite', this.rng);
          this.addLog(`Blood Pact of Surtur empowered ${candidate.name} on Floor ${targetDepth}!`, 'danger');
        }
      }
    }

    if (entry === 'from_above' && level.stairsUp) {
      p.x = level.stairsUp.x;
      p.y = level.stairsUp.y;
    } else if (entry === 'from_below' && level.stairsDown) {
      p.x = level.stairsDown.x;
      p.y = level.stairsDown.y;
    } else if (entry === 'waygate' && level.waygatePos) {
      p.x = level.waygatePos.x;
      p.y = level.waygatePos.y;
    } else if (targetDepth === 0) {
      p.x = 15;
      p.y = 11;
    }

    this.repositionCompanionNearPlayer();

    const biome = getBiomeForDepth(targetDepth);
    this.emit({ type: 'sfx', sfx: 'stairs' });
    this.addLog(
      targetDepth === 0
        ? `Returned to ${biome.name}.`
        : `Entered Floor ${targetDepth}: ${biome.name}.`,
      targetDepth > 0 && targetDepth % 5 === 0 ? 'danger' : 'info',
    );
    if (targetDepth === 0) {
      if (p.sagaStreak >= 5) {
        this.addLog(
          `Banked your spoils safely in Skaldheim (ended ×${getSagaMultiplier(p.sagaStreak).toFixed(2)} Saga streak of ${p.sagaStreak}).`,
          'victory',
        );
      }
      p.sagaStreak = 0;
      this.refreshShopInventories(false);
    }
    this.updateFov();
  }

  useWaygateTo(depth: number): boolean {
    if (!this.state.player.unlockedWaygates.includes(depth)) {
      this.addLog('That Waygate has not been attuned yet.', 'info');
      return false;
    }
    this.transitionToFloor(depth, 'waygate');
    this.emit({ type: 'sfx', sfx: 'teleport' });
    return true;
  }

  repopulateFloor(depth: number): boolean {
    if (depth <= 0 || !this.state.player.unlockedWaygates.includes(depth)) {
      this.addLog('Reach a floor’s Waygate first before repopulating it.', 'info');
      return false;
    }
    this.state.floorResets ??= {};
    const resetCount = (this.state.floorResets[depth] ?? 0) + 1;
    this.state.floorResets[depth] = resetCount;
    this.state.levels[depth] = generateDungeonFloor(depth, this.state.seed, resetCount);
    this.transitionToFloor(depth, 'waygate');
    this.emit({ type: 'sfx', sfx: 'magic' });
    this.addLog(`Floor ${depth} repopulated with fresh monsters & treasure (Run #${resetCount})!`, 'magic');
    return true;
  }

  returnToLastDungeon(): boolean {
    const target = this.state.player.lastDungeonDepth || this.state.player.deepestFloor || 1;
    if (target <= 0) {
      this.transitionToFloor(1, 'from_above');
      return true;
    }
    if (this.state.player.unlockedWaygates.includes(target)) {
      return this.useWaygateTo(target);
    }
    this.transitionToFloor(target, 'from_above');
    return true;
  }

  equipAllUpgrades(): number {
    let equipped = 0;
    // Iterate greedily until no non-cursed upgrade remains
    for (let guard = 0; guard < 16; guard++) {
      const upgrades = getAvailableUpgrades(this.state);
      if (upgrades.length === 0) break;
      const best = upgrades[0];
      if (!this.equipItem(best.item.uid)) break;
      equipped++;
    }
    return equipped;
  }

  prayAtShrine(): boolean {
    const level = this.currentLevel;
    const shrine = level.shrines.find(
      (s) => s.x === this.state.player.x && s.y === this.state.player.y,
    );
    if (!shrine) return false;
    if (shrine.used) {
      this.addLog('The shrine’s blessing has already been claimed.', 'info');
      return false;
    }
    shrine.used = true;
    this.emit({ type: 'sfx', sfx: 'heal' });
    if (shrine.kind === 'odin') {
      const n = identifyAllCarried(this.state);
      this.state.player.mp = this.state.player.maxMp;
      this.addLog(`Shrine of Odin: Mana restored and ${n} item(s) identified!`, 'magic');
    } else if (shrine.kind === 'thor') {
      this.addStatusEffect(this.state.player.statusEffects, 'strength', 25, 4);
      this.addLog('Shrine of Thor: Thunderous strength surges (+4 STR for 25 turns)!', 'magic');
    } else if (shrine.kind === 'freya') {
      this.grantHeal(this.state.player.maxHp, false);
      this.addStatusEffect(this.state.player.statusEffects, 'regen', 15, 4);
      this.addLog('Shrine of Freya: Wounds mended and vitality blooms!', 'magic');
    } else {
      const uncursed = removeCurseFromPlayer(this.state);
      this.addStatusEffect(this.state.player.statusEffects, 'shield', 25, 5);
      this.addLog(`Shrine of Tyr: Ward granted (+5 AC)${uncursed ? ` & ${uncursed} curse(s) broken` : ''}!`, 'magic');
    }
    this.syncPlayerMaxResources();
    this.offerBoonChoices();
    return true;
  }

  // === SAGA MECHANICS: BOONS, BARGAINS, PROPS, CHEMISTRY, RUNEWORDS & UPGRADES ===
  grantWard(amount: number) {
    if (amount <= 0) return;
    const p = this.state.player;
    const maxWard = Math.max(15, Math.round(p.maxHp * 0.45));
    const prev = p.wardHp;
    p.wardHp = Math.min(maxWard, prev + amount);
    const gained = p.wardHp - prev;
    if (gained > 0) {
      this.emit({ type: 'float_text', x: p.x, y: p.y, text: `+${gained} Ward`, color: '#f472b6' });
    }
  }

  private grantHeal(amount: number, showText = true): number {
    if (amount <= 0) return 0;
    const p = this.state.player;
    const missing = Math.max(0, p.maxHp - p.hp);
    const healed = Math.min(missing, amount);
    const overflow = Math.max(0, amount - missing);
    p.hp += healed;
    if (showText && healed > 0) {
      this.emit({ type: 'float_text', x: p.x, y: p.y, text: `+${healed} HP`, color: '#4ade80' });
    }
    if (overflow > 0 && hasBoon(p, 'freyja_ward_overheal')) {
      this.grantWard(overflow);
    }
    return healed;
  }

  private grantRune(runeId?: RuneId): RuneId {
    const allIds = Object.keys(RUNE_DEFS) as RuneId[];
    const chosen = runeId ?? this.rng.pick(allIds);
    this.state.player.runes[chosen] = (this.state.player.runes[chosen] ?? 0) + 1;
    const def = RUNE_DEFS[chosen];
    this.addLog(`Obtained Elder Futhark Rune: ${def.glyph} ${def.name}!`, 'loot');
    return chosen;
  }

  offerBoonChoices() {
    const p = this.state.player;
    if (p.pendingBoonChoices && p.pendingBoonChoices.length > 0) return;
    const ownedGods = new Set<GodId>();
    for (const bid of p.boons) {
      const def = BOONS[bid];
      if (def && def.god !== 'duo') ownedGods.add(def.god);
    }
    const candidates = (Object.keys(BOONS) as BoonId[]).filter((id) => {
      if (p.boons.includes(id)) return false;
      const def = BOONS[id];
      if (def.god === 'duo' && def.requiresGods) {
        return ownedGods.has(def.requiresGods[0]) && ownedGods.has(def.requiresGods[1]);
      }
      return true;
    });
    if (candidates.length === 0) return;
    const choices = this.rng.shuffle(candidates).slice(0, 3);
    p.pendingBoonChoices = choices;
    this.emit({ type: 'sfx', sfx: 'boon' });
    this.addLog('The Aesir offer you a Blessing — choose your Boon!', 'magic');
  }

  pickBoon(boonId: BoonId): boolean {
    const p = this.state.player;
    const def = BOONS[boonId];
    if (!def) return false;
    if (!p.boons.includes(boonId)) {
      p.boons.push(boonId);
    }
    p.pendingBoonChoices = undefined;
    this.syncPlayerMaxResources(false);
    this.emit({ type: 'sfx', sfx: 'boon' });
    this.emit({ type: 'float_text', x: p.x, y: p.y, text: `${def.name}!`, color: def.color });
    this.addLog(`Aesir Blessing claimed: ${def.name} — ${def.summary}`, 'victory');
    return true;
  }

  deferBoonChoices() {
    this.state.player.pendingBoonChoices = undefined;
  }

  private activateBargainAltar(x: number, y: number) {
    const level = this.currentLevel;
    level.tiles[y * level.width + x] = 'floor';
    const keys = Object.keys(BARGAIN_EVENTS);
    this.state.player.pendingBargainId = this.rng.pick(keys);
    this.emit({ type: 'sfx', sfx: 'magic' });
    this.addLog('You approach Loki’s Bargain Altar — weigh your fate!', 'magic');
  }

  resolveBargainChoice(choiceIndex: number): boolean {
    const p = this.state.player;
    const evId = p.pendingBargainId;
    if (!evId) return false;
    p.pendingBargainId = undefined;

    if (evId === 'mimir_well') {
      if (choiceIndex === 0) {
        const loss = Math.max(2, Math.floor(p.hp * 0.2));
        p.hp = Math.max(1, p.hp - loss);
        p.stats.int += 2;
        this.syncPlayerMaxResources(false);
        p.mp = Math.min(p.maxMp, p.mp + 25);
        this.addLog(`Mimir’s Well: +2 INT & +25 MP (-${loss} HP).`, 'magic');
      } else if (choiceIndex === 1) {
        this.grantRune();
        p.runeDust += 12;
        this.addLog('Mimir’s Dew: +1 Rune & +12 Rune Dust.', 'loot');
      } else {
        const w = p.equipment.weapon;
        if (w) {
          w.enchantment = Math.min(6, w.enchantment + 1);
          w.identified = true;
          this.addLog(`Washed ${this.itemName(w)} in the runic waters (+1 Enchantment)!`, 'victory');
        } else {
          p.gold += 75;
          this.addLog('Found 75g nestled at the well’s edge.', 'loot');
        }
      }
    } else if (evId === 'surtur_pact') {
      if (choiceIndex === 0) {
        p.bloodPactFloors += 2;
        p.gold += 120;
        p.runeDust += 18;
        this.addLog('Blood Pact sealed! +120g & +18 Dust, but the next 2 floors empower an extra Elite!', 'danger');
      } else if (choiceIndex === 1) {
        this.addStatusEffect(p.statusEffects, 'strength', 30, 4);
        this.addLog('Ash-Blessing: +4 STR for 30 turns!', 'magic');
        this.offerBoonChoices();
      } else {
        this.grantHeal(Math.ceil(p.maxHp * 0.4));
        this.grantWard(18);
        this.addLog('Quenched the brazier for healing & +18 Ward.', 'magic');
      }
    } else if (evId === 'norns_dice') {
      if (choiceIndex === 0) {
        const wager = Math.floor(p.gold * 0.25);
        p.gold = Math.max(0, p.gold - wager);
        if (this.rng.chance(0.7)) {
          const slots = Object.values(p.equipment).filter((it): it is ItemInstance => Boolean(it));
          if (slots.length > 0) {
            const pick = this.rng.pick(slots);
            pick.enchantment = Math.min(6, pick.enchantment + 2);
            pick.identified = true;
            this.addLog(`Norns smiled! ${this.itemName(pick)} empowered +2 & gained 2 Runes!`, 'victory');
          }
          this.grantRune();
          this.grantRune();
        } else {
          this.addLog(`The Norns snicker — lost ${wager}g on the roll!`, 'danger');
        }
      } else if (choiceIndex === 1) {
        p.gold += 65;
        this.grantWard(10);
        this.addLog('Safe Tithe: +65g & +10 Valkyrie Ward.', 'loot');
      } else {
        this.offerBoonChoices();
      }
    } else if (evId === 'valkyrie_crucible') {
      if (choiceIndex === 0) {
        p.gold += 150;
        p.vaultCollapseTurns = 15;
        const relic = createItem(pickRandomLootTemplate(this.currentLevel.depth + 3, this.rng), this.rng, {
          depth: this.currentLevel.depth + 3,
          allowMythic: true,
          forceRarity: this.rng.chance(0.3) ? 'legendary' : 'rare',
        });
        const res = addItemToInventory(p, relic);
        if (!res.ok) {
          this.currentLevel.groundItems.push({ id: makeUid('gnd'), x: p.x, y: p.y, item: relic });
        }
        this.emit({ type: 'coin_fountain', x: p.x, y: p.y, count: 10 });
        this.addLog('Seized Vault Spoils (+150g + Relic)! Ceilings groan — reach stairs in 15 turns!', 'danger');
      } else if (choiceIndex === 1) {
        this.grantWard(35);
        const u = removeCurseFromPlayer(this.state);
        this.addLog(`Embraced Valkyrie Ward (+35 Ward${u ? `, ${u} curse(s) broken` : ''}).`, 'victory');
      } else {
        p.sagaStreak += 4;
        this.grantXp(120);
        this.addLog('Honored the Fallen: +120 XP & +4 Saga Momentum!', 'victory');
      }
    } else {
      // dwarven_vault
      if (choiceIndex === 0) {
        p.gold += 110;
        this.grantRune();
        this.grantRune();
        this.emit({ type: 'coin_fountain', x: p.x, y: p.y, count: 8 });
      } else if (choiceIndex === 1) {
        p.runeDust += 20;
        this.grantCompanionXp(35);
        this.addLog('Salvaged +20 Rune Dust & trained your companion!', 'loot');
      } else {
        identifyAllCarried(this.state);
        this.offerBoonChoices();
      }
    }

    this.syncPlayerMaxResources(false);
    this.emit({ type: 'sfx', sfx: 'magic' });
    return true;
  }

  private smashCrateAt(x: number, y: number) {
    const level = this.currentLevel;
    level.tiles[y * level.width + x] = 'floor';
    this.emit({ type: 'sfx', sfx: 'crate_break' });
    const roll = this.rng.next();
    if (roll < 0.42) {
      const gold = this.rng.int(10, 28) + level.depth * 4;
      level.groundItems.push({ id: makeUid('gnd'), x, y, gold });
      this.addLog(`Smashed crate — uncovered ${gold} gold!`, 'loot');
    } else if (roll < 0.72) {
      const dust = this.rng.int(3, 8);
      this.state.player.runeDust += dust;
      this.emit({ type: 'float_text', x, y, text: `+${dust} Dust`, color: '#c084fc' });
      this.addLog(`Smashed crate — salvaged +${dust} Rune Dust!`, 'loot');
    } else if (roll < 0.90) {
      level.groundItems.push({
        id: makeUid('gnd'),
        x,
        y,
        item: createItem(pickRandomLootTemplate(level.depth, this.rng), this.rng, { depth: level.depth }),
      });
      this.addLog('Smashed crate — supplies tumbled out!', 'loot');
    } else {
      const pool = getMonsterPoolForBiome(level.biome);
      const mob = spawnMonsterFromTemplate(pool[0], x, y, level.depth, this.rng);
      mob.alerted = true;
      level.monsters.push(mob);
      this.addLog(`A ${mob.name} leapt out of the smashed crate!`, 'danger');
    }
  }

  private kickExplosiveKeg(kx: number, ky: number, dx: number, dy: number) {
    const level = this.currentLevel;
    const tx = kx + dx;
    const ty = ky + dy;
    const inBounds = tx > 0 && ty > 0 && tx < level.width - 1 && ty < level.height - 1;
    const targetTile = inBounds ? level.tiles[ty * level.width + tx] : 'wall';
    const mobHit = level.monsters.find((m) => m.x === tx && m.y === ty);

    if (inBounds && isWalkableTile(targetTile) && !mobHit && targetTile !== 'cursed_chest') {
      level.tiles[ky * level.width + kx] = 'floor';
      level.tiles[ty * level.width + tx] = 'explosive_keg';
      this.emit({ type: 'sfx', sfx: 'bump' });
      this.addLog('You kick the blasting-keg across the flagstones!', 'info');
    } else {
      this.detonateKeg(kx, ky);
    }
  }

  detonateKeg(cx: number, cy: number) {
    const level = this.currentLevel;
    if (level.tiles[cy * level.width + cx] === 'explosive_keg') {
      level.tiles[cy * level.width + cx] = 'floor';
    }
    this.emit({ type: 'aoe', x: cx, y: cy, radius: 1, damageType: 'fire' });
    this.emit({ type: 'sfx', sfx: 'keg_boom' });
    this.emit({ type: 'shake' });
    this.emit({ type: 'hitstop' });
    this.addLog('BOOM! Dwarven blasting-keg detonates!', 'danger');

    const dmgPower = 18 + level.depth * 3;
    const mobs = level.monsters.filter(
      (m) => m.hp > 0 && Math.max(Math.abs(m.x - cx), Math.abs(m.y - cy)) <= 1,
    );
    for (const m of [...mobs]) {
      this.damageMonster(m, dmgPower, 'fire', 'Blasting Keg');
      if (m.hp > 0) {
        this.applyKnockback(m, Math.sign(m.x - cx), Math.sign(m.y - cy), 1);
      }
    }
    const p = this.state.player;
    if (Math.max(Math.abs(p.x - cx), Math.abs(p.y - cy)) <= 1) {
      this.damagePlayer(Math.round(dmgPower * 0.45), 'fire', 'blasting keg blast');
    }
    // Chain-detonate adjacent kegs or melt ice
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (ox === 0 && oy === 0) continue;
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx > 0 && ny > 0 && nx < level.width - 1 && ny < level.height - 1) {
          if (level.tiles[ny * level.width + nx] === 'explosive_keg') {
            this.detonateKeg(nx, ny);
          } else if (level.tiles[ny * level.width + nx] === 'ice') {
            level.tiles[ny * level.width + nx] = 'water';
          }
        }
      }
    }
  }

  applyKnockback(monster: MonsterInstance, dx: number, dy: number, tiles = 1) {
    if (monster.hp <= 0 || (dx === 0 && dy === 0)) return;
    const level = this.currentLevel;
    for (let step = 0; step < tiles; step++) {
      const nx = monster.x + dx;
      const ny = monster.y + dy;
      if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) break;
      const nt = level.tiles[ny * level.width + nx];

      if (nt === 'explosive_keg') {
        this.detonateKeg(nx, ny);
        return;
      }
      if (nt === 'lava') {
        monster.x = nx;
        monster.y = ny;
        this.addStatusEffect(monster.statusEffects, 'burn', 3, 4);
        this.damageMonster(monster, 18 + level.depth * 2, 'fire', 'Magma Plunge');
        return;
      }
      if (!isWalkableTile(nt) || level.monsters.some((m) => m.id !== monster.id && m.x === nx && m.y === ny) || (nx === this.state.player.x && ny === this.state.player.y)) {
        // Wall or obstacle slam -> bonus damage + 1 turn stun!
        this.addStatusEffect(monster.statusEffects, 'stun', 2, 1);
        this.emit({ type: 'sfx', sfx: 'wall_slam' });
        this.emit({ type: 'shake' });
        this.emit({ type: 'float_text', x: monster.x, y: monster.y, text: 'WALL SLAM!', color: '#fbbf24' });
        this.damageMonster(monster, 6 + level.depth, 'physical', 'Wall Slam');
        return;
      }

      monster.x = nx;
      monster.y = ny;
      const trap = level.traps.find((t) => t.x === nx && t.y === ny && !t.triggered);
      if (trap) {
        trap.revealed = true;
        trap.triggered = true;
        this.emit({ type: 'sfx', sfx: 'trap' });
        this.damageMonster(monster, 10 + level.depth * 2, trap.kind === 'flame' ? 'fire' : trap.kind === 'frost' ? 'frost' : 'physical', `Shoved into ${trap.kind} trap`);
        if (monster.hp <= 0) return;
      }
    }
  }

  private applyElementalTileChemistry(tx: number, ty: number, damageType: DamageType, power: number) {
    const level = this.currentLevel;
    if (tx < 0 || ty < 0 || tx >= level.width || ty >= level.height) return;
    const tile = level.tiles[ty * level.width + tx];

    if ((damageType === 'fire' || damageType === 'lightning') && tile === 'explosive_keg') {
      this.detonateKeg(tx, ty);
      return;
    }
    if (damageType === 'fire' && tile === 'ice') {
      level.tiles[ty * level.width + tx] = 'water';
      this.emit({ type: 'float_text', x: tx, y: ty, text: 'MELTED!', color: '#7dd3fc' });
      return;
    }
    if (damageType === 'frost' && tile === 'lava') {
      level.tiles[ty * level.width + tx] = 'bridge';
      this.emit({ type: 'float_text', x: tx, y: ty, text: 'COOLED BASALT!', color: '#93c5fd' });
      return;
    }
    if (damageType === 'lightning' && tile === 'water') {
      // Electrify connected water puddle (up to 12 tiles)
      const queue: Array<[number, number]> = [[tx, ty]];
      const visited = new Set<string>([`${tx},${ty}`]);
      const puddle: Array<[number, number]> = [];
      while (queue.length > 0 && puddle.length < 12) {
        const [cx, cy] = queue.shift()!;
        puddle.push([cx, cy]);
        for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nx = cx + ox;
          const ny = cy + oy;
          const k = `${nx},${ny}`;
          if (!visited.has(k) && nx >= 0 && ny >= 0 && nx < level.width && ny < level.height && level.tiles[ny * level.width + nx] === 'water') {
            visited.add(k);
            queue.push([nx, ny]);
          }
        }
      }
      this.emit({ type: 'sfx', sfx: 'thunder' });
      this.emit({ type: 'float_text', x: tx, y: ty, text: 'ELECTRIFIED!', color: '#fde047' });
      for (const [wx, wy] of puddle) {
        const mob = level.monsters.find((m) => m.x === wx && m.y === wy && m.hp > 0);
        if (mob) {
          this.damageMonster(mob, Math.max(8, Math.round(power * 0.85)), 'lightning', 'Electrified Water');
        }
      }
    }
  }

  getMonsterIntent(m: MonsterInstance): { kind: 'stun' | 'flee' | 'aoe' | 'bolt' | 'melee' | 'move'; label: string; color: string } {
    const p = this.state.player;
    const level = this.currentLevel;
    const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
    if (m.statusEffects.some((e) => e.kind === 'stun')) {
      return { kind: 'stun', label: 'STUN', color: '#fbbf24' };
    }
    if (m.isLootDwarf) {
      return { kind: 'flee', label: 'FLEE', color: '#facc15' };
    }
    if (
      m.telegraphAttack &&
      m.cooldownTelegraph <= 0 &&
      dist <= m.telegraphAttack.radius + 1 &&
      !level.telegraphs.some((t) => t.sourceId === m.id)
    ) {
      return { kind: 'aoe', label: 'AOE!', color: '#f97316' };
    }
    if (dist <= 1) {
      return { kind: 'melee', label: 'ATK', color: '#ef4444' };
    }
    const canSee = dist <= m.aggroRange && hasLineOfSight(level, m.x, m.y, p.x, p.y);
    if (m.rangedSpell && m.cooldownSpell <= 0 && canSee && dist <= m.rangedSpell.range) {
      return { kind: 'bolt', label: 'CAST', color: '#c084fc' };
    }
    return { kind: 'move', label: 'ADV', color: '#94a3b8' };
  }

  purchaseVillageUpgrade(upgradeId: VillageUpgradeId): boolean {
    const p = this.state.player;
    const def = VILLAGE_UPGRADES[upgradeId];
    if (!def) return false;
    if (p.villageUpgrades.includes(upgradeId)) {
      this.addLog(`${def.name} is already built!`, 'info');
      return false;
    }
    if (p.gold < def.goldCost || p.runeDust < def.dustCost) {
      this.addLog(`${def.name} requires ${def.goldCost}g and ${def.dustCost} Rune Dust.`, 'danger');
      return false;
    }
    p.gold -= def.goldCost;
    p.runeDust -= def.dustCost;
    p.villageUpgrades.push(upgradeId);
    if (upgradeId === 'valhalla_hearth') {
      this.grantWard(25);
    }
    this.syncPlayerMaxResources(false);
    this.emit({ type: 'sfx', sfx: 'boss_kill' });
    this.addLog(`Constructed ${def.name} in Skaldheim!`, 'victory');
    return true;
  }

  inscribeRuneword(slot: EquipSlot, runewordId: RunewordId): boolean {
    const p = this.state.player;
    const rw = RUNEWORDS[runewordId];
    if (!rw) return false;
    if (!p.villageUpgrades.includes('smithy_runeforge')) {
      this.addLog('Build Brokk’s Elder Runeforge upgrade first to engrave Runewords!', 'danger');
      return false;
    }
    const item = p.equipment[slot];
    if (!item) {
      this.addLog(`No gear equipped in ${slot} to engrave.`, 'info');
      return false;
    }
    const tpl = getItemTemplate(item);
    if (!tpl || !rw.slotTypes.includes(tpl.category as 'weapon' | 'armor' | 'shield')) {
      this.addLog(`${rw.name} can only be engraved on: ${rw.slotTypes.join('/')}.`, 'danger');
      return false;
    }
    if (p.gold < rw.goldCost || p.runeDust < rw.dustCost) {
      this.addLog(`${rw.name} requires ${rw.goldCost}g & ${rw.dustCost} Dust.`, 'danger');
      return false;
    }
    for (const rId of rw.runeCost) {
      if ((p.runes[rId] ?? 0) < 1) {
        this.addLog(`Missing Elder Rune ${RUNE_DEFS[rId].glyph} ${RUNE_DEFS[rId].name}!`, 'danger');
        return false;
      }
    }
    p.gold -= rw.goldCost;
    p.runeDust -= rw.dustCost;
    for (const rId of rw.runeCost) {
      p.runes[rId] = Math.max(0, (p.runes[rId] ?? 0) - 1);
    }
    item.runewordId = rw.id;
    item.runewordName = rw.name;
    this.syncPlayerMaxResources(false);
    this.emit({ type: 'sfx', sfx: 'boon' });
    this.addLog(`Engraved Runeword [${rw.name}] onto ${this.itemName(item)}!`, 'victory');
    return true;
  }

  setCompanionStance(stance: CompanionStance) {
    this.state.player.companion.stance = stance;
    this.emit({ type: 'sfx', sfx: 'magic' });
    this.addLog(`${this.getCompanionName()} shifts into ${stance.toUpperCase()} stance.`, 'magic');
  }

  private grantCompanionXp(amount: number) {
    const p = this.state.player;
    const comp = p.companion;
    if (!comp?.active || comp.level >= 5) return;
    const mult = p.villageUpgrades.includes('kennel_training') ? 1.5 : 1.0;
    comp.xp += Math.round(amount * mult);
    while (comp.level < 5 && comp.xp >= getCompanionNextXp(comp.level)) {
      comp.xp -= getCompanionNextXp(comp.level);
      comp.level += 1;
      const newTitle = getCompanionTitle(comp.kind, comp.level);
      this.emit({ type: 'sfx', sfx: 'level_up' });
      this.emit({ type: 'float_text', x: comp.x, y: comp.y, text: `PET LV.${comp.level}!`, color: '#7dd3fc' });
      this.addLog(`${newTitle} evolved to Level ${comp.level}!`, 'victory');
    }
  }

  // === COMBAT ===
  private performMeleeAttack(monster: MonsterInstance) {
    const d = this.getDerived();
    const { player } = this.state;
    const level = this.currentLevel;

    this.emit({
      type: 'lunge',
      fromX: player.x,
      fromY: player.y,
      toX: monster.x,
      toY: monster.y,
    });

    // Hit check
    const hitChance = Math.min(0.96, Math.max(0.55, 0.78 + (d.effectiveStats.dex - 10) * 0.015 - monster.ac * 0.012));
    if (!this.rng.chance(hitChance)) {
      this.emit({ type: 'float_text', x: monster.x, y: monster.y, text: 'MISS', color: '#9aa5b1' });
      this.emit({ type: 'sfx', sfx: 'miss' });
      this.addLog(`You swing at ${monster.name}, but miss.`, 'combat');
      return;
    }

    player.meleeHitCounter += 1;
    const isCrit = this.rng.chance(d.critChance);
    let raw = this.rng.int(d.damageMin, d.damageMax);
    if (isCrit) raw = Math.round(raw * 1.65);

    const hasFrostbrand = hasLegendaryPower(player, 'frostbrand_chill');
    const isTargetChilled = monster.statusEffects.some((e) => e.kind === 'chill');
    if (hasFrostbrand && isTargetChilled) {
      raw = Math.round(raw * 1.35);
    }
    if ((player.bestiaryKills[monster.templateId] ?? 0) >= 5) {
      raw = Math.round(raw * 1.1);
    }
    if (hasBoon(player, 'freyja_blessed_blade') && player.hp >= player.maxHp * 0.7) {
      raw = Math.round(raw * 1.18);
    }

    const dmg = applyDamageMitigation(raw, d.damageType, monster.ac, monster.resistances);
    monster.hp -= dmg;
    monster.alerted = true;

    this.emit({
      type: 'float_text',
      x: monster.x,
      y: monster.y,
      text: isCrit ? `CRIT -${dmg}` : `-${dmg}`,
      color: isCrit ? '#fbbf24' : '#f87171',
    });
    this.emit({ type: 'sfx', sfx: isCrit ? 'crit' : 'hit' });
    if (isCrit) {
      this.emit({ type: 'shake' });
      this.emit({ type: 'hitstop' });
      this.emit({ type: 'combo_sfx', comboStep: Math.max(1, player.sagaStreak % 8), comboKind: 'hit' });
    }

    this.addLog(
      `You ${isCrit ? 'critically ' : ''}strike ${monster.name} for ${dmg} ${d.damageType} damage.`,
      'combat',
    );

    // Thor Skyfire Overload: bonus lightning damage vs Chilled targets
    if (isTargetChilled && hasBoon(player, 'thor_overload') && monster.hp > 0) {
      this.damageMonster(monster, Math.max(4, Math.round(raw * 0.45)), 'lightning', 'Skyfire Overload');
    }

    if (hasFrostbrand && monster.hp > 0) {
      this.addStatusEffect(monster.statusEffects, 'chill', 3, 2);
      monster.cooldownSpell += 1;
      this.emit({ type: 'float_text', x: monster.x, y: monster.y, text: 'CHILLED', color: '#7dd3fc' });
    }

    // Runeword: Fury of Fenrir — every 3rd melee strike cleaves all adjacent foes!
    if (hasRuneword(player, 'fury_of_fenrir') && player.meleeHitCounter % 3 === 0) {
      const fenrirTargets = level.monsters.filter(
        (m) => m.id !== monster.id && m.hp > 0 && Math.max(Math.abs(m.x - player.x), Math.abs(m.y - player.y)) <= 1,
      );
      if (fenrirTargets.length > 0) {
        this.emit({ type: 'float_text', x: player.x, y: player.y, text: 'FENRIR CLEAVE!', color: '#fb923c' });
        for (const ft of fenrirTargets) {
          this.damageMonster(ft, Math.max(6, Math.round(raw * 1.3)), 'physical', 'Fury of Fenrir');
        }
      }
    }

    // Thor / Stormcaller's Oath knockback on crit
    if (isCrit && monster.hp > 0 && (hasBoon(player, 'thor_thunder_slam') || hasRuneword(player, 'stormcaller_oath'))) {
      this.applyKnockback(monster, Math.sign(monster.x - player.x), Math.sign(monster.y - player.y), 1);
    }

    // Loki Trickster's Edge: crits pilfer gold
    if (isCrit && hasBoon(player, 'loki_trickster_edge')) {
      const pilfer = this.rng.int(6, 14);
      player.gold += pilfer;
      this.emit({ type: 'float_text', x: monster.x, y: monster.y, text: `+${pilfer}g`, color: '#facc15' });
    }

    // Gungnir: pierce line behind struck enemy
    if (hasLegendaryPower(player, 'gungnir_pierce')) {
      const dx = Math.sign(monster.x - player.x);
      const dy = Math.sign(monster.y - player.y);
      const behind = level.monsters.find(
        (m) => m.id !== monster.id && m.x === monster.x + dx && m.y === monster.y + dy && m.hp > 0,
      );
      if (behind) {
        this.damageMonster(behind, Math.max(4, Math.round(raw * 0.75)), 'lightning', 'Gungnir’s Spear');
      }
    }

    // Flametongue: fire cleave onto adjacent enemies
    if (hasLegendaryPower(player, 'flametongue_cleave')) {
      const cleaveTargets = level.monsters.filter(
        (m) =>
          m.id !== monster.id &&
          m.hp > 0 &&
          Math.max(Math.abs(m.x - monster.x), Math.abs(m.y - monster.y)) <= 1,
      );
      for (const adj of cleaveTargets) {
        this.damageMonster(adj, Math.max(3, Math.round(dmg * 0.45)), 'fire', 'Flametongue Cleave');
      }
    }

    // Mjolnir Echo or Thor Stormcaller's Arc: crit chains lightning to nearby enemies
    if (isCrit && (hasLegendaryPower(player, 'mjolnir_storm') || hasBoon(player, 'thor_storm_crit'))) {
      const stormTargets = level.monsters
        .filter(
          (m) =>
            m.id !== monster.id &&
            m.hp > 0 &&
            Math.max(Math.abs(m.x - monster.x), Math.abs(m.y - monster.y)) <= 3,
        )
        .slice(0, 2);
      for (const st of stormTargets) {
        this.emit({
          type: 'projectile',
          fromX: monster.x,
          fromY: monster.y,
          toX: st.x,
          toY: st.y,
          damageType: 'lightning',
        });
        this.damageMonster(st, Math.max(5, Math.round(dmg * 0.65)), 'lightning', 'Stormcaller Arc');
        if (hasBoon(player, 'duo_permafrost_tempest') && st.hp > 0) {
          this.addStatusEffect(st.statusEffects, 'chill', 3, 2);
        }
      }
    }

    if (monster.hp <= 0) {
      this.handleMonsterDefeated(monster, true);
    }
  }

  private damageMonster(monster: MonsterInstance, raw: number, damageType: DamageType, sourceLabel: string) {
    const dmg = applyDamageMitigation(raw, damageType, monster.ac, monster.resistances);
    monster.hp -= dmg;
    monster.alerted = true;
    this.emit({
      type: 'float_text',
      x: monster.x,
      y: monster.y,
      text: `-${dmg}`,
      color: damageType === 'fire' ? '#fb923c' : damageType === 'frost' ? '#7dd3fc' : '#c084fc',
    });
    this.addLog(`${sourceLabel} hits ${monster.name} for ${dmg} ${damageType} damage.`, 'magic');
    if (monster.hp <= 0) {
      this.handleMonsterDefeated(monster);
    }
  }

  private handleMonsterDefeated(monster: MonsterInstance, wasMelee = false) {
    const level = this.currentLevel;
    level.monsters = level.monsters.filter((m) => m.id !== monster.id);
    // Cancel any active telegraphs from this defeated monster
    level.telegraphs = level.telegraphs.filter((t) => t.sourceId !== monster.id);

    const p = this.state.player;
    p.kills += 1;
    p.bestiaryKills[monster.templateId] = (p.bestiaryKills[monster.templateId] ?? 0) + 1;
    if (level.depth > 0) {
      p.sagaStreak += 1;
    }
    const streakMult = getSagaMultiplier(p.sagaStreak);

    if (wasMelee && hasLegendaryPower(p, 'megingjord_might')) {
      this.grantHeal(6);
    }
    if (hasBoon(p, 'freyja_blessed_blade')) {
      this.grantHeal(4);
    }

    // Skadi Glacial Shatter: chilled kills explode in an ice nova!
    if (hasBoon(p, 'skadi_shatter') && monster.statusEffects.some((e) => e.kind === 'chill')) {
      this.emit({ type: 'aoe', x: monster.x, y: monster.y, radius: 1, damageType: 'frost' });
      this.emit({ type: 'sfx', sfx: 'shatter' });
      this.emit({ type: 'float_text', x: monster.x, y: monster.y, text: 'SHATTER!', color: '#7dd3fc' });
      const adj = level.monsters.filter(
        (m) => m.hp > 0 && Math.max(Math.abs(m.x - monster.x), Math.abs(m.y - monster.y)) <= 1,
      );
      const isDuo = hasBoon(p, 'duo_permafrost_tempest');
      for (const a of [...adj]) {
        this.damageMonster(a, 10 + p.level * 2, isDuo ? 'lightning' : 'frost', isDuo ? 'Permafrost Tempest' : 'Glacial Shatter');
        if (a.hp > 0) this.addStatusEffect(a.statusEffects, 'chill', 3, 2);
      }
    }

    if (monster.isBoss) {
      if (!p.bossesSlain.includes(monster.name)) {
        p.bossesSlain.push(monster.name);
      }
      this.addLog(`VICTORY! You have slain ${monster.name}!`, 'victory');
      this.emit({ type: 'sfx', sfx: 'boss_kill' });
      this.emit({ type: 'shake' });
      this.emit({ type: 'hitstop' });
      this.emit({ type: 'coin_fountain', x: monster.x, y: monster.y, count: 12 });
      this.grantRune();
      this.grantRune();
      this.offerBoonChoices();
    } else if (monster.isLootDwarf) {
      this.addLog(`JACKPOT! You felled the ${monster.name}! (+${monster.xpValue} XP)`, 'victory');
      this.emit({ type: 'sfx', sfx: 'level_up' });
      this.emit({ type: 'coin_fountain', x: monster.x, y: monster.y, count: 10 });
      this.grantRune();
    } else {
      this.addLog(`${monster.name} is slain! (+${Math.round(monster.xpValue * streakMult)} XP)`, 'combat');
      if (monster.eliteTier === 'elite') {
        this.emit({ type: 'coin_fountain', x: monster.x, y: monster.y, count: 6 });
        if (this.rng.chance(0.45)) this.grantRune();
      }
    }

    // Molten elite death explosion telegraph
    if (monster.affixes?.includes('molten')) {
      const tiles: Array<{ x: number; y: number }> = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const tx = monster.x + dx;
          const ty = monster.y + dy;
          if (tx >= 0 && ty >= 0 && tx < level.width && ty < level.height) {
            if (isWalkableTile(level.tiles[ty * level.width + tx])) {
              tiles.push({ x: tx, y: ty });
            }
          }
        }
      }
      if (tiles.length > 0) {
        level.telegraphs.push({
          id: makeUid('tel'),
          sourceId: monster.id,
          sourceName: monster.name,
          tiles,
          damageMin: 8 + Math.floor(level.depth * 1.2),
          damageMax: 14 + Math.floor(level.depth * 1.6),
          damageType: 'fire',
          turnsRemaining: 2,
          label: 'Molten Rupture',
        });
        this.addLog(`${monster.name} leaves a scorching Molten Core — step clear!`, 'danger');
      }
    }

    // Bounty progress & automatic companion courier dispatch
    const bounty = p.bounty;
    if (bounty && !bounty.completed && bounty.targetTemplateId === monster.templateId) {
      bounty.progress = Math.min(bounty.requiredCount, bounty.progress + 1);
      if (bounty.progress >= bounty.requiredCount) {
        bounty.completed = true;
        if (this.isCompanionPresentOnMap()) {
          p.companion.bountyCourierTurns = 2;
          this.addLog(
            `Bounty complete! ${this.getCompanionName()} darts to Skaldheim to claim ${bounty.rewardGold}g and fetch a fresh contract!`,
            'victory',
          );
          this.emit({ type: 'sfx', sfx: 'magic' });
        } else {
          this.addLog(`Bounty complete! Visit Skaldheim’s Mead Hall to claim ${bounty.rewardGold}g and a new bounty!`, 'victory');
        }
      }
    }

    // Drop Gold / Rune Dust / Loot (scaled by Saga Streak + Boons + Runewords)
    let gold = this.rng.int(monster.goldMin, monster.goldMax);
    let goldMult = streakMult;
    if (hasLegendaryPower(p, 'draupnir_gold')) {
      goldMult *= 1.6;
      p.runeDust += 1;
    }
    if (hasBoon(p, 'loki_golden_greed')) goldMult *= 1.35;
    if (hasRuneword(p, 'hoard_andvari')) {
      goldMult *= 1.4;
      p.runeDust += 1;
    }
    if (p.villageUpgrades.includes('mead_hall_trophies') && p.bossesSlain.length > 0) {
      goldMult *= 1 + Math.min(0.5, p.bossesSlain.length * 0.1);
    }
    gold = Math.round(gold * goldMult);
    if (gold > 0) {
      level.groundItems.push({ id: makeUid('gnd'), x: monster.x, y: monster.y, gold });
    }

    if (monster.eliteTier) {
      let dustGain = monster.eliteTier === 'elite' ? this.rng.int(8, 15) : this.rng.int(3, 7);
      if (hasRuneword(p, 'hoard_andvari')) dustGain = Math.round(dustGain * 1.2);
      p.runeDust += dustGain;
      this.emit({ type: 'float_text', x: monster.x, y: monster.y, text: `+${dustGain} Dust`, color: '#a855f7' });
      this.addLog(`${monster.eliteTier === 'elite' ? 'Elite' : 'Champion'} dropped +${dustGain} Rune Dust!`, 'loot');
      level.groundItems.push({
        id: makeUid('gnd'),
        x: monster.x,
        y: monster.y,
        item: createItem(pickRandomLootTemplate(level.depth + 2, this.rng), this.rng, {
          depth: level.depth + 2,
          allowMythic: monster.eliteTier === 'elite',
          forceRarity: monster.eliteTier === 'elite' ? 'rare' : 'magic',
        }),
      });
    } else if (monster.isLootDwarf) {
      const dustGain = this.rng.int(12, 20);
      p.runeDust += dustGain;
      level.groundItems.push({ id: makeUid('gnd'), x: monster.x, y: monster.y, gold: this.rng.int(65, 130) + level.depth * 10 });
      level.groundItems.push({
        id: makeUid('gnd'),
        x: monster.x,
        y: monster.y,
        item: createItem('potion_healing', this.rng, { quantity: 2, identified: true }),
      });
      level.groundItems.push({
        id: makeUid('gnd'),
        x: monster.x,
        y: monster.y,
        item: createItem(pickRandomLootTemplate(level.depth + 3, this.rng), this.rng, {
          depth: level.depth + 3,
          allowMythic: true,
          forceRarity: this.rng.chance(0.35) ? 'legendary' : 'rare',
        }),
      });
      this.addLog(`Loot-Dwarf burst open: +${dustGain} Rune Dust & gleaming treasure!`, 'victory');
    } else if (monster.isBoss || this.rng.chance(streakMult >= 1.5 ? 0.42 : 0.30)) {
      level.groundItems.push({
        id: makeUid('gnd'),
        x: monster.x,
        y: monster.y,
        item: createItem(pickRandomLootTemplate(level.depth + (monster.isBoss ? 2 : 0), this.rng), this.rng, {
          depth: level.depth + (monster.isBoss ? 2 : 0),
          allowMythic: monster.isBoss || level.depth >= 3,
        }),
      });
    }

    this.grantXp(Math.round(monster.xpValue * streakMult));
    this.grantCompanionXp(monster.isBoss ? 30 : monster.eliteTier ? 14 : 6);
  }

  grantXp(amount: number) {
    const p = this.state.player;
    p.xp += amount;
    while (p.xp >= p.nextLevelXp) {
      p.xp -= p.nextLevelXp;
      p.level += 1;
      p.nextLevelXp = Math.round(100 * Math.pow(1.26, p.level - 1) + (p.level - 1) * 35);
      p.unspentStatPoints += 2;
      this.syncPlayerMaxResources(false);
      p.hp = Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * 0.4));
      p.mp = Math.min(p.maxMp, p.mp + Math.ceil(p.maxMp * 0.4));
      this.addLog(`LEVEL UP! You reached Level ${p.level} (+2 Stat Points)!`, 'victory');
      this.emit({ type: 'float_text', x: p.x, y: p.y, text: `LEVEL ${p.level}!`, color: '#facc15' });
      this.emit({ type: 'sfx', sfx: 'level_up' });
    }
  }

  allocateStat(stat: keyof StatBlock): boolean {
    if (this.state.player.unspentStatPoints <= 0) return false;
    this.state.player.stats[stat] += 1;
    this.state.player.unspentStatPoints -= 1;
    this.syncPlayerMaxResources(false);
    this.emit({ type: 'sfx', sfx: 'heal' });
    return true;
  }

  // === ITEMS & INVENTORY ACTIONS ===
  equipItem(itemUid: string, explicitSlot?: EquipSlot): boolean {
    const res = equipItemFromInventory(this.state.player, itemUid, explicitSlot);
    this.addLog(res.message, res.ok ? 'info' : 'danger');
    if (res.swappedOut) {
      this.currentLevel.groundItems.push({
        id: makeUid('gnd'),
        x: this.state.player.x,
        y: this.state.player.y,
        item: res.swappedOut,
      });
      this.addLog(`Dropped ${this.itemName(res.swappedOut)} on the floor (inventory full).`, 'info');
    }
    if (res.ok) {
      this.emit({ type: 'sfx', sfx: 'equip' });
      this.syncPlayerMaxResources(false);
    }
    return res.ok;
  }

  unequipSlot(slot: EquipSlot): boolean {
    const res = unequipItemToInventory(this.state.player, slot);
    this.addLog(res.message, res.ok ? 'info' : 'danger');
    if (res.droppedItem) {
      this.currentLevel.groundItems.push({
        id: makeUid('gnd'),
        x: this.state.player.x,
        y: this.state.player.y,
        item: res.droppedItem,
      });
    }
    if (res.ok) {
      this.emit({ type: 'sfx', sfx: 'equip' });
      this.syncPlayerMaxResources(false);
    }
    return res.ok;
  }

  dropItem(itemUid: string): boolean {
    const idx = this.state.player.inventory.findIndex((i) => i.uid === itemUid);
    if (idx === -1) return false;
    const [removed] = this.state.player.inventory.splice(idx, 1);
    this.currentLevel.groundItems.push({
      id: makeUid('gnd'),
      x: this.state.player.x,
      y: this.state.player.y,
      item: removed,
    });
    this.emit({ type: 'sfx', sfx: 'drop' });
    this.addLog(`Dropped ${this.itemName(removed)}.`, 'info');
    return true;
  }

  salvageItem(itemUid: string): boolean {
    const res = salvageInventoryItem(this.state, itemUid);
    if (!res.ok || !res.item) {
      this.addLog(res.reason ?? 'Cannot salvage that item.', 'danger');
      return false;
    }
    this.emit({ type: 'sfx', sfx: 'coin' });
    this.emit({
      type: 'float_text',
      x: this.state.player.x,
      y: this.state.player.y,
      text: `+${res.dust} Dust`,
      color: '#c084fc',
    });
    this.addLog(`Salvaged ${this.itemName(res.item)} into +${res.dust} Rune Dust.`, 'loot');
    return true;
  }

  salvageJunk(): number {
    const res = salvageAllJunk(this.state);
    if (res.count === 0) {
      this.addLog('No weaker junk gear in your inventory to salvage.', 'info');
      return 0;
    }
    this.emit({ type: 'sfx', sfx: 'coin' });
    this.emit({
      type: 'float_text',
      x: this.state.player.x,
      y: this.state.player.y,
      text: `+${res.dustGained} Dust`,
      color: '#c084fc',
    });
    this.addLog(`Salvaged ${res.count} weaker item(s) into +${res.dustGained} Rune Dust.`, 'loot');
    return res.count;
  }

  getCompanionName(): string {
    return this.state.player.companion.kind === 'raven' ? 'Huginn' : 'Fenrir-Kin';
  }

  isCompanionPresentOnMap(): boolean {
    const c = this.state.player.companion;
    return Boolean(c?.active && c.koTurns <= 0 && c.bountyCourierTurns <= 0 && !c.grindExpedition);
  }

  setCompanion(kind: CompanionKind, active = true) {
    const c = this.state.player.companion;
    if (c.koTurns > 0) {
      this.addLog(`${this.getCompanionName()} is recovering (${c.koTurns}t remaining). Visit the Temple to heal early!`, 'danger');
      return;
    }
    if (c.grindExpedition) {
      this.addLog(`${this.getCompanionName()} is away grinding Floor ${c.grindExpedition.targetDepth} (${c.grindExpedition.turnsRemaining}t left).`, 'info');
      return;
    }
    c.kind = kind;
    c.active = active;
    this.repositionCompanionNearPlayer();
    this.emit({ type: 'sfx', sfx: 'magic' });
    this.addLog(
      active
        ? `Spirit Companion set: ${kind === 'raven' ? 'Huginn the Raven (spots traps & strikes foes with runic bolts)' : 'Fenrir-Kin Wolf (hunts & bites foes)'}.`
        : 'Spirit Companion dismissed to rest.',
      'magic',
    );
  }

  evaluateGrindRisk(targetDepth: number): {
    riskTier: GrindRiskTier;
    koChance: number;
    turns: number;
    estGold: [number, number];
    estXp: [number, number];
    estDust: [number, number];
  } {
    const p = this.state.player;
    let equipScore = 0;
    for (const eq of Object.values(p.equipment)) {
      if (eq) equipScore += computeItemPowerScore(eq);
    }
    const heroPower = p.level + Math.floor(equipScore / 18);
    const delta = targetDepth - heroPower;

    let riskTier: GrindRiskTier = 'safe';
    let koChance = 0.08;
    let turns = 10;
    if (delta >= 5) {
      riskTier = 'deadly';
      koChance = 0.74;
      turns = 16;
    } else if (delta >= 3) {
      riskTier = 'risky';
      koChance = 0.46;
      turns = 14;
    } else if (delta >= 1) {
      riskTier = 'moderate';
      koChance = 0.22;
      turns = 12;
    }

    const gMin = Math.round(32 + targetDepth * 22);
    const gMax = Math.round(64 + targetDepth * 38);
    const xMin = Math.round(36 + targetDepth * 24);
    const xMax = Math.round(68 + targetDepth * 38);
    const dMin = Math.max(2, Math.floor(targetDepth / 2) + 2);
    const dMax = dMin + 4 + Math.floor(targetDepth / 3);
    return {
      riskTier,
      koChance,
      turns,
      estGold: [gMin, gMax],
      estXp: [xMin, xMax],
      estDust: [dMin, dMax],
    };
  }

  startCompanionAutoGrind(targetDepth: number): boolean {
    const p = this.state.player;
    const c = p.companion;
    const maxAllowed = Math.max(1, p.deepestFloor || 1);
    if (!c.active) {
      this.addLog('Summon your Spirit Companion first before sending them to grind.', 'info');
      return false;
    }
    if (c.koTurns > 0) {
      this.addLog(`${this.getCompanionName()} is knocked out for ${c.koTurns} more turns!`, 'danger');
      return false;
    }
    if (c.grindExpedition) {
      this.addLog(`${this.getCompanionName()} is already grinding Floor ${c.grindExpedition.targetDepth}.`, 'info');
      return false;
    }
    if (targetDepth < 1 || targetDepth > maxAllowed) {
      this.addLog(`You have only unlocked floors 1–${maxAllowed} to grind.`, 'danger');
      return false;
    }
    const evalRes = this.evaluateGrindRisk(targetDepth);
    c.bountyCourierTurns = 0;
    c.grindExpedition = {
      targetDepth,
      turnsRemaining: evalRes.turns,
      totalTurns: evalRes.turns,
      riskTier: evalRes.riskTier,
    };
    this.emit({ type: 'sfx', sfx: 'magic' });
    this.addLog(
      `Sent ${this.getCompanionName()} to auto-grind Floor ${targetDepth} (${evalRes.riskTier.toUpperCase()} risk · ${evalRes.turns} turns).`,
      evalRes.riskTier === 'deadly' || evalRes.riskTier === 'risky' ? 'danger' : 'magic',
    );
    return true;
  }

  private resolveGrindExpedition() {
    const p = this.state.player;
    const c = p.companion;
    const exp = c.grindExpedition;
    if (!exp) return;
    c.grindExpedition = undefined;

    const evalRes = this.evaluateGrindRisk(exp.targetDepth);
    const failed = this.rng.chance(evalRes.koChance);

    if (failed) {
      const koDuration =
        exp.riskTier === 'deadly' ? 35 : exp.riskTier === 'risky' ? 28 : exp.riskTier === 'moderate' ? 22 : 16;
      c.koTurns = koDuration;
      const scrapGold = Math.round(evalRes.estGold[0] * 0.3);
      const scrapDust = Math.max(1, Math.floor(evalRes.estDust[0] * 0.5));
      p.gold += scrapGold;
      p.runeDust += scrapDust;
      this.emit({ type: 'sfx', sfx: 'player_hit' });
      this.emit({ type: 'float_text', x: p.x, y: p.y, text: `${this.getCompanionName()} KO!`, color: '#f87171' });
      this.addLog(
        `CRITICAL HAZARD: ${this.getCompanionName()} was overwhelmed on Floor ${exp.targetDepth} and knocked out for ${koDuration} turns! Salvaged +${scrapGold}g & +${scrapDust} Dust.`,
        'danger',
      );
      return;
    }

    const kennelMult = p.villageUpgrades.includes('kennel_training') ? 1.4 : 1.0;
    const gold = Math.round(this.rng.int(evalRes.estGold[0], evalRes.estGold[1]) * kennelMult);
    const xp = Math.round(this.rng.int(evalRes.estXp[0], evalRes.estXp[1]) * kennelMult);
    const dust = Math.round(this.rng.int(evalRes.estDust[0], evalRes.estDust[1]) * kennelMult);
    p.gold += gold;
    p.runeDust += dust;

    const lootCount = this.rng.chance(0.45) ? 2 : 1;
    const lootNames: string[] = [];
    for (let i = 0; i < lootCount; i++) {
      const item = createItem(pickRandomLootTemplate(exp.targetDepth, this.rng), this.rng, {
        depth: exp.targetDepth,
        allowMythic: exp.targetDepth >= 4,
      });
      const addRes = addItemToInventory(p, item);
      if (addRes.ok) {
        lootNames.push(this.itemName(item));
      } else {
        this.currentLevel.groundItems.push({ id: makeUid('gnd'), x: p.x, y: p.y, item });
        lootNames.push(`${this.itemName(item)} (at feet)`);
      }
    }

    // Check if auto-grind biome matches active bounty target
    const b = p.bounty;
    if (b && !b.completed) {
      const targetTpl = MONSTER_TEMPLATES[b.targetTemplateId];
      const floorBiome = getBiomeForDepth(exp.targetDepth).id;
      if (targetTpl && targetTpl.biome === floorBiome) {
        const credit = this.rng.int(1, 2);
        b.progress = Math.min(b.requiredCount, b.progress + credit);
        if (b.progress >= b.requiredCount) {
          b.completed = true;
          this.tavernClaimBounty(true);
        }
      }
    }

    this.grantXp(xp);
    this.grantCompanionXp(25);
    this.repositionCompanionNearPlayer();
    this.emit({ type: 'sfx', sfx: 'coin' });
    this.emit({ type: 'float_text', x: p.x, y: p.y, text: `+${gold}g +${xp}XP`, color: '#facc15' });
    this.addLog(
      `${this.getCompanionName()} returned triumphant from Floor ${exp.targetDepth}: +${gold}g, +${xp} XP, +${dust} Dust${lootNames.length ? `, Loot: ${lootNames.join(', ')}` : ''}!`,
      'victory',
    );
  }

  smithyTemperSlot(slot: EquipSlot): boolean {
    const p = this.state.player;
    const item = p.equipment[slot];
    if (!item) {
      this.addLog('No item equipped in that slot to temper.', 'info');
      return false;
    }
    if (item.enchantment >= 6) {
      this.addLog(`${this.itemName(item)} is already tempered to +6 max.`, 'info');
      return false;
    }
    const dustCost = 15 + Math.max(0, item.enchantment) * 10;
    const goldCost = 40;
    if (p.runeDust < dustCost || p.gold < goldCost) {
      this.addLog(`Tempering requires ${dustCost} Rune Dust and ${goldCost}g.`, 'danger');
      return false;
    }
    p.runeDust -= dustCost;
    p.gold -= goldCost;
    item.enchantment += 1;
    item.cursed = false;
    item.identified = true;
    this.syncPlayerMaxResources(false);
    this.emit({ type: 'sfx', sfx: 'level_up' });
    this.addLog(`Brokk’s Runic Anvil tempers ${this.itemName(item)}!`, 'magic');
    return true;
  }

  smithyForgeMystery(): boolean {
    const p = this.state.player;
    const dustCost = 25;
    const goldCost = 60;
    if (p.runeDust < dustCost || p.gold < goldCost) {
      this.addLog(`Reforging a Mystery Relic costs ${dustCost} Rune Dust and ${goldCost}g.`, 'danger');
      return false;
    }
    const forgeDepth = Math.max(2, p.deepestFloor || p.level);
    const forceRarity = this.rng.chance(0.25) ? 'legendary' : 'rare';
    const rolled = createItem(pickRandomLootTemplate(forgeDepth + 1, this.rng), this.rng, {
      depth: forgeDepth + 1,
      identified: true,
      cursed: false,
      allowMythic: true,
      forceRarity,
    });
    const addRes = addItemToInventory(p, rolled);
    if (!addRes.ok) {
      this.addLog(`Cannot forge: ${addRes.reason}`, 'danger');
      return false;
    }
    p.runeDust -= dustCost;
    p.gold -= goldCost;
    this.emit({ type: 'sfx', sfx: forceRarity === 'legendary' ? 'boss_kill' : 'level_up' });
    this.addLog(`Brokk forged ${this.itemName(rolled)} from Runic Dust!`, forceRarity === 'legendary' ? 'victory' : 'loot');
    return true;
  }

  useItem(itemUid: string, targetX?: number, targetY?: number): boolean {
    if (this.state.dead) return false;
    const found = findItemInPlayer(this.state.player, itemUid);
    if (!found) return false;
    const item = found.item;
    const tpl = getItemTemplate(item);
    if (!tpl) return false;

    if (tpl.category === 'tome' && tpl.spellId) {
      if (this.state.player.knownSpells.includes(tpl.spellId)) {
        this.addLog(`You already know ${SPELLS[tpl.spellId]?.name}.`, 'info');
        return false;
      }
      consumeOneItem(this.state.player, itemUid);
      this.state.player.knownSpells.push(tpl.spellId);
      const spellName = SPELLS[tpl.spellId]?.name ?? tpl.spellId;
      this.addLog(`Studied ${tpl.name} and learned ${spellName}!`, 'magic');
      this.emit({ type: 'sfx', sfx: 'level_up' });
      this.endPlayerTurn();
      return true;
    }

    if (tpl.category === 'wand') {
      if ((item.charges ?? 0) <= 0) {
        this.addLog(`${tpl.name} is out of charges.`, 'info');
        return false;
      }
      if (targetX === undefined || targetY === undefined) return false;
      item.charges = (item.charges ?? 1) - 1;
      const dmgType: DamageType =
        tpl.effectId === 'zap_fire'
          ? 'fire'
          : tpl.effectId === 'zap_lightning'
            ? 'lightning'
            : 'frost';
      this.fireBoltEffect(targetX, targetY, this.rng.int(14, 24) + Math.floor(this.getDerived().spellPower * 0.5), dmgType, tpl.name);
      this.endPlayerTurn();
      return true;
    }

    if (!tpl.effectId) return false;

    // Consume 1 unit & auto-identify template if potion/scroll
    consumeOneItem(this.state.player, itemUid);
    if (tpl.requiresIdentification && !this.state.identifiedTemplates.includes(tpl.id)) {
      this.state.identifiedTemplates.push(tpl.id);
      this.addLog(`Identified: ${tpl.name}!`, 'magic');
    }

    this.applyConsumableEffect(tpl.effectId);
    if (!this.state.dead) {
      this.endPlayerTurn();
    }
    return true;
  }

  private applyConsumableEffect(effectId: string) {
    const p = this.state.player;
    switch (effectId) {
      case 'heal_minor': {
        const heal = this.rng.int(22, 34);
        this.grantHeal(heal);
        this.emit({ type: 'sfx', sfx: 'heal' });
        this.addLog(`You drink a healing draught (+${heal} HP).`, 'magic');
        break;
      }
      case 'heal_major': {
        const heal = this.rng.int(55, 80);
        this.grantHeal(heal);
        p.statusEffects = p.statusEffects.filter((e) => e.kind !== 'poison');
        this.emit({ type: 'sfx', sfx: 'heal' });
        this.addLog(`You feel surging vitality (+${heal} HP, poison purged).`, 'magic');
        break;
      }
      case 'mana_restore': {
        const mp = this.rng.int(20, 30);
        p.mp = Math.min(p.maxMp, p.mp + mp);
        this.emit({ type: 'float_text', x: p.x, y: p.y, text: `+${mp} MP`, color: '#60a5fa' });
        this.emit({ type: 'sfx', sfx: 'heal' });
        this.addLog(`Your mind clears (+${mp} MP).`, 'magic');
        break;
      }
      case 'haste':
        this.addStatusEffect(p.statusEffects, 'haste', 15, 4);
        this.emit({ type: 'sfx', sfx: 'magic' });
        this.addLog('Swiftness flows through your limbs (+4 DEX)!', 'magic');
        break;
      case 'strength_boost':
        this.addStatusEffect(p.statusEffects, 'strength', 20, 4);
        this.emit({ type: 'sfx', sfx: 'magic' });
        this.addLog('Bear-strength fills your muscles (+4 STR)!', 'magic');
        break;
      case 'resist_all':
        this.addStatusEffect(p.statusEffects, 'resist_all', 25, 35);
        this.emit({ type: 'sfx', sfx: 'magic' });
        this.addLog('Elemental wards shimmer around you!', 'magic');
        break;
      case 'regen':
        this.addStatusEffect(p.statusEffects, 'regen', 18, 4);
        this.emit({ type: 'sfx', sfx: 'heal' });
        this.addLog('Your wounds begin knitting rapidly.', 'magic');
        break;
      case 'poison_self':
        this.addStatusEffect(p.statusEffects, 'poison', 8, 3);
        this.emit({ type: 'sfx', sfx: 'trap' });
        this.addLog('Ugh! That was Bane-Venom — you are poisoned!', 'danger');
        break;
      case 'identify_all': {
        const count = identifyAllCarried(this.state);
        this.emit({ type: 'sfx', sfx: 'magic' });
        this.addLog(`Runic insight reveals ${count} item(s).`, 'magic');
        break;
      }
      case 'remove_curse': {
        const count = removeCurseFromPlayer(this.state);
        this.emit({ type: 'sfx', sfx: 'heal' });
        this.addLog(count > 0 ? `Broke ${count} curse(s)!` : 'No curses were bound to you.', 'magic');
        break;
      }
      case 'word_of_recall':
        this.executeWordOfRecall();
        break;
      case 'magic_map':
        this.revealEntireFloor();
        break;
      case 'phase_door':
        this.executeRandomBlink(6);
        break;
      case 'enchant_weapon': {
        const w = p.equipment.weapon;
        if (w) {
          w.enchantment += 1;
          w.cursed = false;
          w.identified = true;
          this.emit({ type: 'sfx', sfx: 'level_up' });
          this.addLog(`Your weapon glows! Now ${this.itemName(w)}.`, 'magic');
        } else {
          this.addLog('You have no weapon equipped to enchant.', 'info');
        }
        break;
      }
      case 'enchant_armor': {
        const a = p.equipment.armor;
        if (a) {
          a.enchantment += 1;
          a.cursed = false;
          a.identified = true;
          this.emit({ type: 'sfx', sfx: 'level_up' });
          this.addLog(`Your armor gleams! Now ${this.itemName(a)}.`, 'magic');
        } else {
          this.addLog('You have no armor equipped to enchant.', 'info');
        }
        break;
      }
      case 'fire_nova':
        this.executeAoeSpell(p.x, p.y, 3, 28 + this.getDerived().spellPower, 'fire', 'Surtur’s Wrath');
        break;
      case 'eat_ration':
        p.hp = Math.min(p.maxHp, p.hp + 12);
        p.mp = Math.min(p.maxMp, p.mp + 8);
        this.emit({ type: 'sfx', sfx: 'pickup' });
        this.addLog('You eat smoked venison (+12 HP, +8 MP).', 'info');
        break;
      case 'drink_mead':
        p.hp = Math.min(p.maxHp, p.hp + 18);
        p.mp = Math.min(p.maxMp, p.mp + 15);
        this.emit({ type: 'sfx', sfx: 'heal' });
        this.addLog('Skald’s Mead warms your bones (+18 HP, +15 MP)!', 'info');
        break;
    }
  }

  // === SPELLS ===
  castSpell(spellId: string, targetX?: number, targetY?: number): boolean {
    if (this.state.dead) return false;
    const spell = SPELLS[spellId];
    if (!spell) return false;
    const p = this.state.player;
    if (!p.knownSpells.includes(spellId)) {
      this.addLog(`You don't know ${spell.name}.`, 'info');
      return false;
    }
    if (p.mp < spell.manaCost) {
      this.addLog(`Not enough Mana for ${spell.name} (${spell.manaCost} MP required).`, 'danger');
      return false;
    }

    const d = this.getDerived();
    const power = Math.round(spell.powerBase + d.spellPower * spell.powerPerInt);

    if (spell.targetType === 'self') {
      p.mp -= spell.manaCost;
      switch (spell.id) {
        case 'minor_heal':
          this.grantHeal(power);
          this.emit({ type: 'sfx', sfx: 'heal' });
          this.addLog(`Eir’s Touch heals you for ${power} HP.`, 'magic');
          break;
        case 'greater_heal':
          this.grantHeal(power);
          p.statusEffects = p.statusEffects.filter((e) => e.kind !== 'poison');
          this.emit({ type: 'sfx', sfx: 'heal' });
          this.addLog(`Eir’s Renewal restores ${power} HP and purges poison!`, 'magic');
          break;
        case 'cure_affliction':
          p.statusEffects = p.statusEffects.filter(
            (e) => e.kind !== 'poison' && e.kind !== 'burn' && e.kind !== 'chill',
          );
          this.grantHeal(power);
          this.emit({ type: 'sfx', sfx: 'heal' });
          this.addLog(`Afflictions cleansed (+${power} HP).`, 'magic');
          break;
        case 'frost_nova':
          this.executeAoeSpell(p.x, p.y, spell.radius ?? 2, power, 'frost', spell.name);
          break;
        case 'identify_spell': {
          const n = identifyAllCarried(this.state);
          this.emit({ type: 'sfx', sfx: 'magic' });
          this.addLog(`Odin’s Sight identified ${n} item(s).`, 'magic');
          break;
        }
        case 'magic_map':
          this.revealEntireFloor();
          break;
        case 'remove_curse_spell': {
          const n = removeCurseFromPlayer(this.state);
          this.emit({ type: 'sfx', sfx: 'heal' });
          this.addLog(n > 0 ? `Break Hex shattered ${n} curse(s)!` : 'No curses detected.', 'magic');
          break;
        }
        case 'phase_door':
          this.executeRandomBlink(6);
          break;
        case 'word_of_recall':
          this.executeWordOfRecall();
          break;
        case 'shield_of_tyr':
          this.addStatusEffect(p.statusEffects, 'shield', 18, Math.max(4, power));
          this.emit({ type: 'sfx', sfx: 'magic' });
          this.addLog(`Shield of Tyr raises your AC by ${Math.max(4, power)}!`, 'magic');
          break;
        case 'elemental_ward':
          this.addStatusEffect(p.statusEffects, 'resist_all', 20, Math.min(60, power));
          this.emit({ type: 'sfx', sfx: 'magic' });
          this.addLog(`Elemental Ward grants +${Math.min(60, power)}% resistances!`, 'magic');
          break;
      }
      this.endPlayerTurn();
      return true;
    }

    // Targeted spells
    if (targetX === undefined || targetY === undefined) return false;
    const dist = Math.max(Math.abs(targetX - p.x), Math.abs(targetY - p.y));
    if (dist > spell.range) {
      this.addLog(`${spell.name} target is out of range (max ${spell.range}).`, 'info');
      return false;
    }
    const level = this.currentLevel;
    if (!hasLineOfSight(level, p.x, p.y, targetX, targetY)) {
      this.addLog('Target is blocked by obstacles.', 'info');
      return false;
    }

    if (spell.id === 'dimension_door') {
      if (
        !isWalkableTile(level.tiles[targetY * level.width + targetX]) ||
        level.monsters.some((m) => m.x === targetX && m.y === targetY)
      ) {
        this.addLog('Cannot teleport into an occupied or solid tile.', 'danger');
        return false;
      }
      p.mp -= spell.manaCost;
      p.x = targetX;
      p.y = targetY;
      this.emit({ type: 'sfx', sfx: 'teleport' });
      this.addLog('You step across the Bifrost!', 'magic');
      this.updateFov();
      this.endPlayerTurn();
      return true;
    }

    p.mp -= spell.manaCost;
    if (spell.targetType === 'area') {
      this.emit({
        type: 'projectile',
        fromX: p.x,
        fromY: p.y,
        toX: targetX,
        toY: targetY,
        damageType: spell.damageType ?? 'fire',
      });
      this.executeAoeSpell(
        targetX,
        targetY,
        spell.radius ?? 2,
        power,
        spell.damageType ?? 'fire',
        spell.name,
      );
    } else if (spell.id === 'chain_lightning') {
      const hitMob = this.fireBoltEffect(targetX, targetY, power, 'lightning', spell.name);
      if (hitMob) {
        // Arc to up to 2 nearby enemies within 3 tiles
        const arcTargets = level.monsters
          .filter(
            (m) =>
              m.id !== hitMob.id &&
              Math.max(Math.abs(m.x - hitMob.x), Math.abs(m.y - hitMob.y)) <= 3,
          )
          .slice(0, 2);
        for (const arc of arcTargets) {
          this.emit({
            type: 'projectile',
            fromX: hitMob.x,
            fromY: hitMob.y,
            toX: arc.x,
            toY: arc.y,
            damageType: 'lightning',
          });
          this.damageMonster(arc, Math.round(power * 0.7), 'lightning', 'Chain Lightning arc');
        }
      }
    } else {
      this.fireBoltEffect(targetX, targetY, power, spell.damageType ?? 'arcane', spell.name);
    }

    this.endPlayerTurn();
    return true;
  }

  useHotbarSlot(index: number, targetX?: number, targetY?: number): { ok: boolean; needsTarget?: 'bolt' | 'area' | 'tile'; promptName?: string } {
    const binding = this.state.player.hotbar[index];
    if (!binding) return { ok: false };

    if (binding.kind === 'spell') {
      const spell = SPELLS[binding.id];
      if (!spell) return { ok: false };
      if (spell.targetType !== 'self' && (targetX === undefined || targetY === undefined)) {
        return { ok: false, needsTarget: spell.targetType === 'item' ? 'bolt' : spell.targetType, promptName: spell.name };
      }
      return { ok: this.castSpell(binding.id, targetX, targetY) };
    }

    // Item binding (by templateId)
    const item = findConsumableByTemplate(this.state.player, binding.id);
    if (!item) {
      this.addLog(`Out of ${ITEM_TEMPLATES[binding.id]?.name ?? 'item'}.`, 'info');
      return { ok: false };
    }
    const tpl = getItemTemplate(item);
    if (tpl?.category === 'wand' && (targetX === undefined || targetY === undefined)) {
      return { ok: false, needsTarget: 'bolt', promptName: tpl.name };
    }
    return { ok: this.useItem(item.uid, targetX, targetY) };
  }

  private fireBoltEffect(
    targetX: number,
    targetY: number,
    power: number,
    damageType: DamageType,
    label: string,
  ): MonsterInstance | null {
    const level = this.currentLevel;
    const p = this.state.player;
    const line = getLinePoints(p.x, p.y, targetX, targetY);
    let endX = targetX;
    let endY = targetY;
    let hitMob: MonsterInstance | null = null;

    for (let i = 1; i < line.length; i++) {
      const pt = line[i];
      const ptTile = level.tiles[pt.y * level.width + pt.x];
      if (ptTile === 'explosive_keg' && (damageType === 'fire' || damageType === 'lightning')) {
        endX = pt.x;
        endY = pt.y;
        this.detonateKeg(pt.x, pt.y);
        return null;
      }
      if (!isWalkableTile(ptTile) && ptTile !== 'water' && ptTile !== 'lava') {
        break;
      }
      endX = pt.x;
      endY = pt.y;
      const m = level.monsters.find((mob) => mob.x === pt.x && mob.y === pt.y);
      if (m) {
        hitMob = m;
        break;
      }
    }

    this.emit({
      type: 'projectile',
      fromX: p.x,
      fromY: p.y,
      toX: endX,
      toY: endY,
      damageType,
    });
    this.emit({
      type: 'sfx',
      sfx: damageType === 'fire' ? 'fireball' : damageType === 'lightning' ? 'lightning' : 'frost',
    });

    this.applyElementalTileChemistry(endX, endY, damageType, power);

    if (hitMob) {
      this.damageMonster(hitMob, power, damageType, label);
    } else if (endX === targetX && endY === targetY) {
      this.addLog(`${label} strikes the dungeon floor.`, 'info');
    } else {
      this.addLog(`${label} strikes stone harmlessly.`, 'info');
    }
    return hitMob;
  }

  private executeAoeSpell(
    cx: number,
    cy: number,
    radius: number,
    power: number,
    damageType: DamageType,
    label: string,
  ) {
    const level = this.currentLevel;
    this.emit({ type: 'aoe', x: cx, y: cy, radius, damageType });
    this.emit({ type: 'sfx', sfx: damageType === 'fire' ? 'fireball' : 'frost' });
    this.emit({ type: 'shake' });

    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        this.applyElementalTileChemistry(cx + dx, cy + dy, damageType, power);
      }
    }

    const targets = level.monsters.filter(
      (m) => Math.max(Math.abs(m.x - cx), Math.abs(m.y - cy)) <= radius,
    );
    if (targets.length === 0) {
      this.addLog(`${label} blasts empty air.`, 'info');
      return;
    }
    for (const m of [...targets]) {
      this.damageMonster(m, power, damageType, label);
    }
  }

  private revealEntireFloor() {
    const level = this.currentLevel;
    for (let i = 0; i < level.explored.length; i++) {
      level.explored[i] = true;
    }
    for (const tr of level.traps) {
      tr.revealed = true;
    }
    this.emit({ type: 'sfx', sfx: 'magic' });
    this.addLog('Huginn’s vision reveals the entire floor and all hidden traps!', 'magic');
  }

  private executeRandomBlink(maxDist: number) {
    const level = this.currentLevel;
    const p = this.state.player;
    const candidates: Array<{ x: number; y: number }> = [];
    for (let dy = -maxDist; dy <= maxDist; dy++) {
      for (let dx = -maxDist; dx <= maxDist; dx++) {
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (nx <= 0 || ny <= 0 || nx >= level.width - 1 || ny >= level.height - 1) continue;
        if (dx === 0 && dy === 0) continue;
        if (!isWalkableTile(level.tiles[ny * level.width + nx])) continue;
        if (level.monsters.some((m) => m.x === nx && m.y === ny)) continue;
        candidates.push({ x: nx, y: ny });
      }
    }
    if (candidates.length === 0) {
      this.addLog('Phase Door fizzles — nowhere to blink!', 'info');
      return;
    }
    const dest = this.rng.pick(candidates);
    p.x = dest.x;
    p.y = dest.y;
    this.emit({ type: 'sfx', sfx: 'teleport' });
    this.addLog('You blink across space!', 'magic');
    this.updateFov();
  }

  private executeWordOfRecall() {
    const p = this.state.player;
    if (this.state.currentDepth > 0) {
      p.recallAnchor = { depth: this.state.currentDepth, x: p.x, y: p.y };
      this.transitionToFloor(0, 'waygate');
      this.addLog(`Word of Recall returns you to Skaldheim (Floor ${p.recallAnchor.depth} anchored).`, 'magic');
    } else if (p.recallAnchor) {
      const anchor = p.recallAnchor;
      p.recallAnchor = undefined;
      this.transitionToFloor(anchor.depth, 'from_above');
      const level = this.currentLevel;
      if (
        isWalkableTile(level.tiles[anchor.y * level.width + anchor.x]) &&
        !level.monsters.some((m) => m.x === anchor.x && m.y === anchor.y)
      ) {
        p.x = anchor.x;
        p.y = anchor.y;
        this.updateFov();
      }
      this.addLog(`Recalled back to Floor ${anchor.depth}!`, 'magic');
    } else {
      this.addLog('You are already in Skaldheim with no anchored dungeon floor.', 'info');
    }
    this.emit({ type: 'sfx', sfx: 'teleport' });
  }

  // === VILLAGE SERVICES ===
  buyFromShop(shopId: ShopId, itemUid: string): boolean {
    const stock = this.state.shopInventories[shopId];
    if (!stock) return false;
    const idx = stock.findIndex((i) => i.uid === itemUid);
    if (idx === -1) return false;
    const item = stock[idx];
    const price = this.getBuyPrice(item);
    if (this.state.player.gold < price) {
      this.addLog(`Need ${price} gold (you have ${this.state.player.gold}g).`, 'danger');
      return false;
    }

    const clone: ItemInstance = { ...item, uid: makeUid('itm'), quantity: 1, identified: true };
    const packRes = addItemToInventory(this.state.player, clone);
    if (!packRes.ok) {
      this.addLog(`Cannot carry purchase: ${packRes.reason}`, 'danger');
      return false;
    }

    this.state.player.gold -= price;
    if (item.quantity > 1) {
      item.quantity -= 1;
    } else {
      stock.splice(idx, 1);
    }
    if (!this.state.identifiedTemplates.includes(clone.templateId)) {
      this.state.identifiedTemplates.push(clone.templateId);
    }
    this.emit({ type: 'sfx', sfx: 'coin' });
    this.addLog(`Bought ${this.itemName(clone)} for ${price}g.`, 'loot');
    return true;
  }

  sellToShop(itemUid: string): boolean {
    const found = findItemInPlayer(this.state.player, itemUid);
    if (!found || !found.inInventory) {
      this.addLog('Unequip an item before selling it.', 'info');
      return false;
    }
    const item = found.item;
    if (item.cursed) {
      item.identified = true;
      this.addLog('Merchants refuse to touch cursed goods!', 'danger');
      return false;
    }
    const sold = consumeOneItem(this.state.player, itemUid);
    if (!sold) return false;
    const price = this.getSellPrice(sold);
    this.state.player.gold += price;
    this.emit({ type: 'sfx', sfx: 'coin' });
    this.addLog(`Sold ${this.itemName(sold)} for ${price}g.`, 'loot');
    return true;
  }

  getBuyPrice(item: ItemInstance): number {
    const tpl = getItemTemplate(item);
    const rarityMult =
      item.rarity === 'legendary'
        ? 4.8
        : item.rarity === 'rare'
          ? 2.5
          : item.rarity === 'magic'
            ? 1.55
            : 1.0;
    const ench = item.enchantment;
    const enchBonus = ench > 0 ? ench * 45 + ench * ench * 28 : 0;
    const bonusStatsSum = item.bonusStats
      ? (item.bonusStats.str ?? 0) +
        (item.bonusStats.int ?? 0) +
        (item.bonusStats.con ?? 0) +
        (item.bonusStats.dex ?? 0)
      : 0;
    const affixBonus = ((item.bonusDamage ?? 0) + (item.bonusAc ?? 0) + bonusStatsSum) * 35;
    return Math.max(5, Math.round(((tpl?.value ?? 20) * rarityMult + enchBonus + affixBonus) * 1.15));
  }

  getSellPrice(item: ItemInstance): number {
    return Math.max(2, Math.floor(this.getBuyPrice(item) * 0.35));
  }

  sageIdentifyAll(): boolean {
    const cost = 35;
    if (this.state.player.gold < cost) {
      this.addLog(`Sage requires ${cost}g to cast Odin's Sight.`, 'danger');
      return false;
    }
    const count = identifyAllCarried(this.state);
    if (count === 0) {
      this.addLog('All your carried gear is already identified.', 'info');
      return false;
    }
    this.state.player.gold -= cost;
    this.emit({ type: 'sfx', sfx: 'magic' });
    this.addLog(`Runemaster identified ${count} item(s) for ${cost}g.`, 'magic');
    return true;
  }

  templeHeal(): boolean {
    const cost = 25;
    const p = this.state.player;
    if (p.hp >= p.maxHp && p.mp >= p.maxMp && p.statusEffects.length === 0) {
      this.addLog('You are already completely healthy.', 'info');
      return false;
    }
    if (p.gold < cost) {
      this.addLog(`Temple blessing costs ${cost}g.`, 'danger');
      return false;
    }
    p.gold -= cost;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.statusEffects = p.statusEffects.filter((e) => e.kind !== 'poison' && e.kind !== 'burn' && e.kind !== 'chill');
    this.emit({ type: 'sfx', sfx: 'heal' });
    this.addLog('Priests of Tyr restore your body and spirit completely.', 'magic');
    return true;
  }

  templeRemoveCurses(): boolean {
    const cost = 60;
    if (this.state.player.gold < cost) {
      this.addLog(`Breaking curses at the Temple costs ${cost}g.`, 'danger');
      return false;
    }
    const count = removeCurseFromPlayer(this.state);
    if (count === 0) {
      this.addLog('No cursed items found on you.', 'info');
      return false;
    }
    this.state.player.gold -= cost;
    this.emit({ type: 'sfx', sfx: 'heal' });
    this.addLog(`Temple priests shattered ${count} curse(s)!`, 'magic');
    return true;
  }

  bankDepositGold(amount: number): boolean {
    const val = Math.min(this.state.player.gold, Math.max(0, Math.floor(amount)));
    if (val <= 0) return false;
    this.state.player.gold -= val;
    this.state.bankGold += val;
    this.emit({ type: 'sfx', sfx: 'coin' });
    this.addLog(`Deposited ${val}g into the Dwarven Vault.`, 'info');
    return true;
  }

  bankWithdrawGold(amount: number): boolean {
    const val = Math.min(this.state.bankGold, Math.max(0, Math.floor(amount)));
    if (val <= 0) return false;
    this.state.bankGold -= val;
    this.state.player.gold += val;
    this.emit({ type: 'sfx', sfx: 'coin' });
    this.addLog(`Withdrew ${val}g from the Dwarven Vault.`, 'info');
    return true;
  }

  bankDepositItem(itemUid: string): boolean {
    const idx = this.state.player.inventory.findIndex((i) => i.uid === itemUid);
    if (idx === -1) return false;
    const [removed] = this.state.player.inventory.splice(idx, 1);
    this.state.bankItems.push(removed);
    this.emit({ type: 'sfx', sfx: 'pickup' });
    this.addLog(`Stored ${this.itemName(removed)} in the Dwarven Vault.`, 'info');
    return true;
  }

  bankWithdrawItem(itemUid: string): boolean {
    const idx = this.state.bankItems.findIndex((i) => i.uid === itemUid);
    if (idx === -1) return false;
    const item = this.state.bankItems[idx];
    const packRes = addItemToInventory(this.state.player, item);
    if (!packRes.ok) {
      this.addLog(`Cannot withdraw: ${packRes.reason}`, 'danger');
      return false;
    }
    this.state.bankItems.splice(idx, 1);
    this.emit({ type: 'sfx', sfx: 'pickup' });
    this.addLog(`Withdrew ${this.itemName(item)}.`, 'info');
    return true;
  }

  templeReviveCompanion(): boolean {
    const cost = 40;
    const p = this.state.player;
    if (p.companion.koTurns <= 0) {
      this.addLog(`${this.getCompanionName()} is already healthy.`, 'info');
      return false;
    }
    if (p.gold < cost) {
      this.addLog(`Temple spirit restoration costs ${cost}g.`, 'danger');
      return false;
    }
    p.gold -= cost;
    p.companion.koTurns = 0;
    this.repositionCompanionNearPlayer();
    this.emit({ type: 'sfx', sfx: 'heal' });
    this.addLog(`Priests of Tyr restore ${this.getCompanionName()} cleanly to your side!`, 'magic');
    return true;
  }

  tavernClaimBounty(viaCourier = false): boolean {
    const b = this.state.player.bounty;
    if (!b || !b.completed || b.claimed) return false;
    b.claimed = true;
    const rewardGold = b.rewardGold;
    const rewardXp = b.rewardXp;
    const oldTitle = b.title;
    this.state.player.gold += rewardGold;
    this.grantXp(rewardXp);
    this.rollTavernBounty();
    this.emit({ type: 'sfx', sfx: 'coin' });
    if (viaCourier) {
      const nextBounty = this.state.player.bounty;
      this.emit({
        type: 'float_text',
        x: this.state.player.x,
        y: this.state.player.y,
        text: `+${rewardGold}g Bounty!`,
        color: '#facc15',
      });
      this.addLog(
        `${this.getCompanionName()} returned from Skaldheim: claimed +${rewardGold}g & +${rewardXp} XP for ${oldTitle}! New Contract: ${nextBounty?.targetName ?? 'Active'}.`,
        'victory',
      );
      this.repositionCompanionNearPlayer();
    } else {
      this.addLog(`Claimed ${rewardGold}g and ${rewardXp} XP for ${oldTitle}! Fresh bounty posted.`, 'victory');
    }
    return true;
  }

  // === TURN PROGRESSION, TRAPS, TELEGRAPHS & MONSTER AI ===
  private checkTrapAt(x: number, y: number) {
    const level = this.currentLevel;
    const trap = level.traps.find((t) => t.x === x && t.y === y && !t.triggered);
    if (!trap) return;
    trap.revealed = true;

    const d = this.getDerived();
    // High DEX can disarm/dodge traps
    if (this.rng.chance(Math.min(0.45, (d.effectiveStats.dex - 10) * 0.04))) {
      trap.triggered = true;
      this.addLog(`You deftly spot and disarm a ${trap.kind} trap!`, 'info');
      return;
    }

    trap.triggered = true;
    this.emit({ type: 'sfx', sfx: 'trap' });
    this.emit({ type: 'shake' });

    if (trap.kind === 'spike') {
      const dmg = Math.max(2, this.rng.int(5, 11) + Math.floor(level.depth * 0.8));
      this.damagePlayer(dmg, 'physical', 'a hidden spike trap');
    } else if (trap.kind === 'frost') {
      const dmg = Math.max(2, this.rng.int(6, 12) + level.depth);
      this.addStatusEffect(this.state.player.statusEffects, 'chill', 6, 3);
      this.damagePlayer(dmg, 'frost', 'a rime glyph trap');
    } else if (trap.kind === 'flame') {
      const dmg = Math.max(3, this.rng.int(7, 14) + level.depth);
      this.damagePlayer(dmg, 'fire', 'a cinder rune trap');
    } else if (trap.kind === 'teleport') {
      this.addLog('A Loki snare warps you across the chamber!', 'danger');
      this.executeRandomBlink(9);
    } else if (trap.kind === 'alarm') {
      this.addLog('An alarm horn echoes across the floor — monsters stir!', 'danger');
      for (const m of level.monsters) m.alerted = true;
    }
  }

  private endPlayerTurn() {
    if (this.state.dead) return;
    this.state.turn += 1;

    // 1. Player passive regen, cooldowns, companion timers & status ticks
    const p = this.state.player;
    if (p.graceCooldown > 0) p.graceCooldown -= 1;
    if (p.companion.koTurns > 0) {
      p.companion.koTurns -= 1;
      if (p.companion.koTurns === 0) {
        this.repositionCompanionNearPlayer();
        this.addLog(`${this.getCompanionName()} has recovered and rejoined your side!`, 'magic');
      }
    }
    if (p.companion.bountyCourierTurns > 0) {
      p.companion.bountyCourierTurns -= 1;
      if (p.companion.bountyCourierTurns === 0 && p.bounty?.completed && !p.bounty.claimed) {
        this.tavernClaimBounty(true);
      }
    }
    if (p.companion.grindExpedition) {
      p.companion.grindExpedition.turnsRemaining -= 1;
      if (p.companion.grindExpedition.turnsRemaining <= 0) {
        this.resolveGrindExpedition();
      }
    }
    if (this.state.turn % 5 === 0 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + 1);
    }
    const mpInterval = p.villageUpgrades.includes('valhalla_hearth') ? 2 : 3;
    if (this.state.turn % mpInterval === 0 && p.mp < p.maxMp) {
      p.mp = Math.min(p.maxMp, p.mp + 1);
    }
    if (p.vaultCollapseTurns > 0 && this.state.currentDepth > 0) {
      p.vaultCollapseTurns -= 1;
      if (p.vaultCollapseTurns === 0) {
        this.emit({ type: 'shake' });
        this.damagePlayer(14 + this.state.currentDepth * 2, 'physical', 'collapsing vault stones');
        if (!this.state.dead) {
          p.vaultCollapseTurns = 6;
          this.addLog('Vault ceiling collapses overhead! Hurry to the stairs or Waygate!', 'danger');
        }
      } else if (p.vaultCollapseTurns <= 5) {
        this.addLog(`Vault collapse imminent (${p.vaultCollapseTurns}t)!`, 'danger');
      }
    }
    for (const eff of p.statusEffects) {
      if (eff.kind === 'regen') p.hp = Math.min(p.maxHp, p.hp + eff.magnitude);
      if (eff.kind === 'poison') this.damagePlayer(eff.magnitude, 'poison', 'poison');
      if (eff.kind === 'burn') this.damagePlayer(eff.magnitude, 'fire', 'burning flames');
      eff.turns -= 1;
    }
    p.statusEffects = p.statusEffects.filter((e) => e.turns > 0);
    if (this.state.dead) return;

    // 2. Resolve active telegraphs from previous turn BEFORE monsters move
    this.resolveTelegraphs();
    if (this.state.dead) return;

    // 3. Spirit Companion acts
    this.stepCompanion();

    // 4. Monster turns
    this.runMonsterTurns();

    if (!this.state.dead) {
      this.syncPlayerMaxResources(false);
      this.updateFov();
    }
  }

  private resolveTelegraphs() {
    const level = this.currentLevel;
    const remaining: TelegraphInstance[] = [];
    for (const tel of level.telegraphs) {
      tel.turnsRemaining -= 1;
      if (tel.turnsRemaining <= 0) {
        this.emit({ type: 'sfx', sfx: tel.damageType === 'fire' ? 'fireball' : 'crit' });
        this.emit({ type: 'shake' });
        const hitPlayer = tel.tiles.some(
          (t) => t.x === this.state.player.x && t.y === this.state.player.y,
        );
        if (hitPlayer) {
          const raw = this.rng.int(tel.damageMin, tel.damageMax);
          this.damagePlayer(raw, tel.damageType, `${tel.sourceName}'s ${tel.label}`);
        } else {
          this.addLog(`You evaded ${tel.sourceName}'s ${tel.label}!`, 'info');
        }
      } else {
        remaining.push(tel);
      }
    }
    level.telegraphs = remaining;
  }

  private activateCursedChest(x: number, y: number) {
    const level = this.currentLevel;
    const chest = level.cursedChests?.find((c) => c.x === x && c.y === y);
    if (chest) chest.activated = true;
    level.tiles[y * level.width + x] = 'floor';

    const pool = getMonsterPoolForBiome(level.biome);
    const spawnSpots: Array<{ x: number; y: number }> = [];
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (dx === 0 && dy === 0) continue;
        const tx = x + dx;
        const ty = y + dy;
        if (tx <= 0 || ty <= 0 || tx >= level.width - 1 || ty >= level.height - 1) continue;
        if (!isWalkableTile(level.tiles[ty * level.width + tx])) continue;
        if (tx === this.state.player.x && ty === this.state.player.y) continue;
        if (level.monsters.some((m) => m.x === tx && m.y === ty)) continue;
        spawnSpots.push({ x: tx, y: ty });
      }
    }

    const spots = this.rng.shuffle(spawnSpots).slice(0, 3);
    spots.forEach((pos, idx) => {
      const mob = spawnMonsterFromTemplate(this.rng.pick(pool), pos.x, pos.y, level.depth, this.rng);
      mob.alerted = true;
      if (idx === 0) promoteMonsterElite(mob, 'champion', this.rng);
      level.monsters.push(mob);
    });

    const dustGain = this.rng.int(8, 16);
    this.state.player.runeDust += dustGain;
    if (this.rng.chance(0.6)) {
      this.grantRune();
    }
    level.groundItems.push({
      id: makeUid('gnd'),
      x,
      y,
      gold: this.rng.int(40, 85) + level.depth * 8,
    });
    level.groundItems.push({
      id: makeUid('gnd'),
      x,
      y,
      item: createItem(pickRandomLootTemplate(level.depth + 2, this.rng), this.rng, {
        depth: level.depth + 2,
        allowMythic: true,
        forceRarity: this.rng.chance(0.28) ? 'legendary' : 'rare',
      }),
    });

    this.emit({ type: 'sfx', sfx: 'warning' });
    this.emit({ type: 'shake' });
    this.emit({ type: 'float_text', x, y, text: `CURSED CHEST! +${dustGain} Dust`, color: '#f97316' });
    this.addLog(
      `CURSED RUNIC CHEST! Guardians ambush you from the shadows — +${dustGain} Rune Dust & rare relics scatter!`,
      'danger',
    );
  }

  private repositionCompanionNearPlayer() {
    const p = this.state.player;
    const comp = p.companion;
    if (!comp) return;
    const level = this.currentLevel;
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
      [-1, -1],
      [1, 1],
    ]) {
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) continue;
      if (!isWalkableTile(level.tiles[ny * level.width + nx])) continue;
      if (level.monsters.some((m) => m.x === nx && m.y === ny)) continue;
      comp.x = nx;
      comp.y = ny;
      return;
    }
    comp.x = p.x;
    comp.y = p.y;
  }

  private stepCompanion() {
    const p = this.state.player;
    const comp = p.companion;
    if (!this.isCompanionPresentOnMap()) return;
    const level = this.currentLevel;

    // Scout stance or Raven spots hidden traps nearby
    if ((comp.kind === 'raven' || comp.stance === 'scout') && level.depth > 0) {
      let spotted = 0;
      for (const tr of level.traps) {
        if (tr.revealed || tr.triggered) continue;
        const dPlayer = Math.max(Math.abs(tr.x - p.x), Math.abs(tr.y - p.y));
        const dComp = Math.max(Math.abs(tr.x - comp.x), Math.abs(tr.y - comp.y));
        if (dPlayer <= 4 || dComp <= 4) {
          tr.revealed = true;
          spotted++;
        }
      }
      if (spotted > 0) {
        this.addLog(`${this.getCompanionName()} spots ${spotted} hidden trap(s)!`, 'magic');
      }
    }

    // Scout stance automatically fetches nearby gold coins within 2 tiles
    if (comp.stance === 'scout' && level.depth > 0) {
      const goldDrop = level.groundItems.find(
        (g) => g.gold && Math.max(Math.abs(g.x - comp.x), Math.abs(g.y - comp.y)) <= 2,
      );
      if (goldDrop && goldDrop.gold) {
        this.collectGoldAt(goldDrop.x, goldDrop.y, goldDrop.gold);
        level.groundItems = level.groundItems.filter((g) => g.id !== goldDrop.id);
      }
    }

    const d = this.getDerived();
    const bondMult = (hasBoon(p, 'freyja_valkyrie_bond') ? 1.5 : 1.0) * (1 + (comp.level - 1) * 0.18);
    const petCritChance = hasBoon(p, 'freyja_valkyrie_bond') ? d.critChance * 0.5 : 0.08;

    const strikeWithCompanion = (target: MonsterInstance, baseDmg: number, dmgType: DamageType, label: string) => {
      const isPetCrit = this.rng.chance(petCritChance);
      const finalDmg = Math.round(baseDmg * bondMult * (isPetCrit ? 1.6 : 1.0));
      this.damageMonster(target, finalDmg, dmgType, `${label}${isPetCrit ? ' (CRIT)' : ''}`);
      if (target.hp > 0 && hasBoon(p, 'duo_valkyrie_storm') && this.rng.chance(0.4)) {
        this.emit({
          type: 'projectile',
          fromX: comp.x,
          fromY: comp.y,
          toX: target.x,
          toY: target.y,
          damageType: 'lightning',
        });
        this.damageMonster(target, Math.max(5, Math.round(finalDmg * 0.75)), 'lightning', 'Storm-Winged Bolt');
      }
    };

    const nearestMob = level.monsters
      .filter((m) => m.hp > 0 && !m.isLootDwarf && (m.alerted || level.visible[m.y * level.width + m.x]))
      .sort(
        (a, b) =>
          Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) -
          Math.max(Math.abs(b.x - p.x), Math.abs(b.y - p.y)),
      )[0];

    if (level.depth > 0 && nearestMob) {
      const mobDistToComp = Math.max(Math.abs(nearestMob.x - comp.x), Math.abs(nearestMob.y - comp.y));
      const mobDistToPlayer = Math.max(Math.abs(nearestMob.x - p.x), Math.abs(nearestMob.y - p.y));

      if (comp.kind === 'raven' && mobDistToPlayer <= 5 && (comp.stance === 'harrier' || this.state.turn % 2 === 0)) {
        const dmg = 4 + Math.floor(p.level * 1.4);
        this.emit({
          type: 'projectile',
          fromX: comp.x,
          fromY: comp.y,
          toX: nearestMob.x,
          toY: nearestMob.y,
          damageType: 'arcane',
        });
        strikeWithCompanion(nearestMob, dmg, 'arcane', 'Huginn’s Rune Peck');
      } else if (comp.kind === 'wolf' && mobDistToComp <= 1) {
        const dmg = 5 + Math.floor(p.level * 1.8);
        strikeWithCompanion(nearestMob, dmg, 'physical', 'Fenrir-Kin Bite');
      } else if (comp.kind === 'wolf' && comp.stance !== 'vanguard' && mobDistToPlayer <= 5) {
        this.moveTileUnitToward(comp, nearestMob.x, nearestMob.y);
        return;
      }
    }

    const maxLeash = comp.stance === 'vanguard' ? 1 : 2;
    const distToPlayer = Math.max(Math.abs(comp.x - p.x), Math.abs(comp.y - p.y));
    if (distToPlayer > maxLeash) {
      this.moveTileUnitToward(comp, p.x, p.y);
    }
  }

  private moveTileUnitToward(unit: { x: number; y: number }, tx: number, ty: number) {
    const level = this.currentLevel;
    const p = this.state.player;
    const stepX = Math.sign(tx - unit.x);
    const stepY = Math.sign(ty - unit.y);
    const candidates: Array<[number, number]> = [
      [unit.x + stepX, unit.y + stepY],
      [unit.x + stepX, unit.y],
      [unit.x, unit.y + stepY],
    ];
    for (const [nx, ny] of candidates) {
      if (nx === p.x && ny === p.y) continue;
      if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) continue;
      if (!isWalkableTile(level.tiles[ny * level.width + nx])) continue;
      if (level.monsters.some((m) => m.x === nx && m.y === ny)) continue;
      unit.x = nx;
      unit.y = ny;
      return;
    }
  }

  private runMonsterTurns() {
    const level = this.currentLevel;
    const p = this.state.player;

    for (const m of [...level.monsters]) {
      if (this.state.dead) break;
      if (m.hp <= 0) continue;

      if (m.cooldownSpell > 0) m.cooldownSpell -= 1;
      if (m.cooldownTelegraph > 0) m.cooldownTelegraph -= 1;

      const isStunned = m.statusEffects.some((e) => e.kind === 'stun');
      const isChilled = m.statusEffects.some((e) => e.kind === 'chill');
      for (const eff of m.statusEffects) eff.turns -= 1;
      m.statusEffects = m.statusEffects.filter((e) => e.turns > 0);
      if (isStunned) {
        this.emit({ type: 'float_text', x: m.x, y: m.y, text: 'STUNNED', color: '#fbbf24' });
        continue;
      }
      if (isChilled && this.state.turn % 2 === 1) continue;

      const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
      const canSee = dist <= m.aggroRange && hasLineOfSight(level, m.x, m.y, p.x, p.y);
      if (canSee) m.alerted = true;
      if (!m.alerted) continue;

      // Golden Loot-Dwarf fleeing AI
      if (m.isLootDwarf) {
        this.moveMonsterAwayFromPlayer(m);
        m.escapeTurns = (m.escapeTurns ?? 10) - 1;
        if (m.escapeTurns <= 3 && m.escapeTurns > 0) {
          this.emit({ type: 'float_text', x: m.x, y: m.y, text: `Flees (${m.escapeTurns}t)!`, color: '#fbbf24' });
        }
        if (m.escapeTurns <= 0) {
          level.monsters = level.monsters.filter((other) => other.id !== m.id);
          this.addLog(`The ${m.name} leaps into a realm-portal and vanishes!`, 'info');
        }
        continue;
      }

      // 1. Telegraph heavy boss/troll AoE attack if off cooldown & player nearby
      if (
        m.telegraphAttack &&
        m.cooldownTelegraph <= 0 &&
        dist <= m.telegraphAttack.radius + 1 &&
        !level.telegraphs.some((t) => t.sourceId === m.id)
      ) {
        const tiles = this.computeTelegraphTiles(m, p.x, p.y);
        level.telegraphs.push({
          id: makeUid('tel'),
          sourceId: m.id,
          sourceName: m.name,
          tiles,
          damageMin: m.telegraphAttack.damageMin,
          damageMax: m.telegraphAttack.damageMax,
          damageType: m.telegraphAttack.damageType,
          turnsRemaining: 1,
          label: m.telegraphAttack.name,
        });
        m.cooldownTelegraph = m.telegraphAttack.cooldown;
        this.addLog(
          `WARNING: ${m.name} winds up ${m.telegraphAttack.name} — step clear!`,
          'danger',
        );
        this.emit({ type: 'sfx', sfx: 'warning' });
        continue;
      }

      // 2. Adjacent melee attack
      if (dist <= 1) {
        const d = this.getDerived();
        if (this.rng.chance(d.dodgeChance)) {
          this.emit({ type: 'float_text', x: p.x, y: p.y, text: 'DODGE', color: '#93c5fd' });
          this.emit({ type: 'sfx', sfx: 'miss' });
          this.addLog(`You dodge ${m.name}'s blow.`, 'combat');
          if (hasBoon(p, 'loki_shadow_riposte')) {
            this.addStatusEffect(p.statusEffects, 'haste', 2, 4);
            const riposteDmg = Math.max(4, Math.round(d.damageMax * 1.4));
            this.damageMonster(m, riposteDmg, d.damageType, 'Loki’s Riposte');
          }
          if (hasBoon(p, 'duo_phantom_frost')) {
            for (const adj of level.monsters) {
              if (adj.hp > 0 && Math.max(Math.abs(adj.x - p.x), Math.abs(adj.y - p.y)) <= 1) {
                this.addStatusEffect(adj.statusEffects, 'chill', 3, 2);
              }
            }
          }
        } else {
          let raw = this.rng.int(m.damageMin, m.damageMax);
          if (m.affixes?.includes('thunderstruck')) {
            raw = Math.round(raw * 1.3);
          }
          this.damagePlayer(raw, m.damageType, m.name, m);
          if (!this.state.dead && m.hp > 0) {
            if (m.affixes?.includes('frozen')) {
              this.addStatusEffect(p.statusEffects, 'chill', 4, 2);
              this.addLog(`${m.name}’s Frostbitten touch chills you!`, 'danger');
            }
            if (m.affixes?.includes('vampiric') && m.hp < m.maxHp) {
              const leech = Math.max(2, Math.round(raw * 0.35));
              m.hp = Math.min(m.maxHp, m.hp + leech);
              this.emit({ type: 'float_text', x: m.x, y: m.y, text: `+${leech}`, color: '#4ade80' });
            }
          }
        }
        continue;
      }

      // 3. Ranged spell if available
      if (m.rangedSpell && m.cooldownSpell <= 0 && canSee && dist <= m.rangedSpell.range) {
        m.cooldownSpell = m.rangedSpell.cooldown;
        this.emit({
          type: 'projectile',
          fromX: m.x,
          fromY: m.y,
          toX: p.x,
          toY: p.y,
          damageType: m.rangedSpell.damageType,
        });
        const raw = this.rng.int(m.rangedSpell.damageMin, m.rangedSpell.damageMax);
        this.damagePlayer(raw, m.rangedSpell.damageType, `${m.name}'s ${m.rangedSpell.name}`);
        continue;
      }

      // 4. Step towards player
      this.moveMonsterTowardPlayer(m);
    }
  }

  private moveMonsterAwayFromPlayer(m: MonsterInstance) {
    const level = this.currentLevel;
    const p = this.state.player;
    const curDist = Math.abs(m.x - p.x) + Math.abs(m.y - p.y);
    let best: [number, number] | null = null;
    let bestDist = curDist;

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = m.x + dx;
        const ny = m.y + dy;
        if (nx === p.x && ny === p.y) continue;
        if (nx <= 0 || ny <= 0 || nx >= level.width - 1 || ny >= level.height - 1) continue;
        if (!isWalkableTile(level.tiles[ny * level.width + nx])) continue;
        if (level.monsters.some((other) => other.id !== m.id && other.x === nx && other.y === ny)) {
          continue;
        }
        const dist = Math.abs(nx - p.x) + Math.abs(ny - p.y);
        if (dist >= bestDist) {
          bestDist = dist;
          best = [nx, ny];
        }
      }
    }
    if (best) {
      m.x = best[0];
      m.y = best[1];
    }
  }

  private computeTelegraphTiles(
    m: MonsterInstance,
    px: number,
    py: number,
  ): Array<{ x: number; y: number }> {
    const level = this.currentLevel;
    const spec = m.telegraphAttack!;
    const out: Array<{ x: number; y: number }> = [];
    const r = spec.radius;

    if (spec.pattern === 'cross') {
      for (let i = -r; i <= r; i++) {
        out.push({ x: m.x + i, y: m.y });
        if (i !== 0) out.push({ x: m.x, y: m.y + i });
      }
      // Also include player's diagonal if within 1
      if (Math.abs(px - m.x) <= 1 && Math.abs(py - m.y) <= 1) {
        out.push({ x: px, y: py });
      }
    } else {
      // nova / ring around monster
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx === 0 && dy === 0) continue;
          const tx = m.x + dx;
          const ty = m.y + dy;
          if (tx >= 0 && ty >= 0 && tx < level.width && ty < level.height) {
            if (isWalkableTile(level.tiles[ty * level.width + tx])) {
              out.push({ x: tx, y: ty });
            }
          }
        }
      }
    }
    return out;
  }

  private moveMonsterTowardPlayer(m: MonsterInstance) {
    const level = this.currentLevel;
    const p = this.state.player;
    const stepX = Math.sign(p.x - m.x);
    const stepY = Math.sign(p.y - m.y);

    const candidates: Array<[number, number]> = [
      [m.x + stepX, m.y + stepY],
      [m.x + stepX, m.y],
      [m.x, m.y + stepY],
    ];
    for (const [nx, ny] of candidates) {
      if (nx === p.x && ny === p.y) continue;
      if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) continue;
      if (!isWalkableTile(level.tiles[ny * level.width + nx])) continue;
      if (level.monsters.some((other) => other.id !== m.id && other.x === nx && other.y === ny)) {
        continue;
      }
      m.x = nx;
      m.y = ny;
      return;
    }
  }

  private damagePlayer(
    raw: number,
    damageType: DamageType,
    sourceName: string,
    attacker?: MonsterInstance,
  ) {
    const p = this.state.player;
    const d = this.getDerived();
    let dmg = applyDamageMitigation(raw, damageType, d.ac, d.resistances);
    if (
      attacker &&
      this.isCompanionPresentOnMap() &&
      p.companion.stance === 'vanguard' &&
      Math.max(Math.abs(p.companion.x - p.x), Math.abs(p.companion.y - p.y)) <= 1
    ) {
      dmg = Math.max(1, Math.round(dmg * 0.8));
    }

    if (p.wardHp > 0) {
      const absorbed = Math.min(p.wardHp, dmg);
      p.wardHp -= absorbed;
      dmg -= absorbed;
      this.emit({ type: 'float_text', x: p.x, y: p.y, text: `WARD -${absorbed}`, color: '#f472b6' });
    }

    if (dmg > 0) {
      p.hp -= dmg;
      this.emit({
        type: 'float_text',
        x: p.x,
        y: p.y,
        text: `-${dmg}`,
        color: '#ef4444',
      });
      this.emit({ type: 'sfx', sfx: 'player_hit' });
      this.emit({ type: 'flash', color: 'rgba(220, 38, 38, 0.35)' });
      this.addLog(`${sourceName} hits you for ${dmg} ${damageType} damage!`, 'danger');
    } else {
      this.emit({ type: 'sfx', sfx: 'miss' });
      this.addLog(`Your Valkyrie Ward completely absorbed ${sourceName}'s blow!`, 'magic');
    }

    if (attacker && attacker.hp > 0 && hasRuneword(p, 'sunfire_aegis')) {
      const refDmg = Math.max(3, Math.round(raw * 0.25));
      this.damageMonster(attacker, refDmg, 'fire', 'Sunfire Aegis');
    }
    if (
      attacker &&
      attacker.hp > 0 &&
      (hasBoon(p, 'skadi_glacial_aegis') || hasRuneword(p, 'rimeheart_carapace')) &&
      this.rng.chance(0.55)
    ) {
      this.addStatusEffect(attacker.statusEffects, 'chill', 3, 2);
    }

    // Legendary Skadi's Rebuke frost thorns on melee strike
    if (attacker && attacker.hp > 0 && hasLegendaryPower(p, 'skadi_rebuke')) {
      p.hp = Math.min(p.maxHp, p.hp + 3);
      this.damageMonster(attacker, 4 + p.level, 'frost', 'Aegis of Frost Rebuke');
    }

    if (p.hp <= 0) {
      p.hp = 0;
      this.state.dead = true;
      this.state.deathCause = `Slain by ${sourceName} on Floor ${this.state.currentDepth}`;
      this.emit({ type: 'sfx', sfx: 'death' });
      this.addLog(`YOU HAVE FALLEN — ${this.state.deathCause}.`, 'danger');
      return;
    }

    // Legendary Valkyrie's Grace emergency ward below 40% HP
    if (p.hp <= p.maxHp * 0.4 && p.graceCooldown <= 0 && hasLegendaryPower(p, 'valkyrie_grace')) {
      p.graceCooldown = 20;
      const heal = Math.ceil(p.maxHp * 0.15);
      p.hp = Math.min(p.maxHp, p.hp + heal);
      this.addStatusEffect(p.statusEffects, 'shield', 10, 6);
      this.emit({ type: 'float_text', x: p.x, y: p.y, text: 'VALKYRIE WARD!', color: '#fb923c' });
      this.emit({ type: 'sfx', sfx: 'magic' });
      this.addLog(`Valkyrie’s Grace triggers (+${heal} HP & +6 AC Shield)!`, 'victory');
    }
  }

  reviveAtTempleClassic(): boolean {
    if (this.state.mode !== 'classic' || !this.state.dead) return false;
    const p = this.state.player;
    const fee = Math.floor(p.gold * 0.25);
    p.gold = Math.max(0, p.gold - fee);
    this.state.dead = false;
    this.state.deathCause = undefined;
    p.statusEffects = [];
    this.transitionToFloor(0, 'waygate');
    this.syncPlayerMaxResources(true);
    this.addLog(
      `Valkyries bear you back to Skaldheim’s Temple of Tyr (${fee}g recovery fee).`,
      'magic',
    );
    return true;
  }

  private addStatusEffect(
    list: GameState['player']['statusEffects'],
    kind: GameState['player']['statusEffects'][number]['kind'],
    turns: number,
    magnitude: number,
  ) {
    const existing = list.find((e) => e.kind === kind);
    if (existing) {
      existing.turns = Math.max(existing.turns, turns);
      existing.magnitude = Math.max(existing.magnitude, magnitude);
    } else {
      list.push({ kind, turns, magnitude });
    }
  }
}
