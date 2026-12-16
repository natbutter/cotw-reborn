import { describe, expect, it } from 'vitest';
import { getDerivedStats } from '../src/game/combat';
import { MONSTER_TEMPLATES } from '../src/game/data/monsters';
import { getSagaMultiplier, RUNEWORDS, VILLAGE_UPGRADES } from '../src/game/data/saga';
import { spawnMonsterFromTemplate } from '../src/game/dungeon';
import { GameEngine } from '../src/game/engine';
import { RNG } from '../src/game/rng';
import { migrateGameState } from '../src/game/storage';
import type { GameState } from '../src/game/types';

function clearFloorArea(engine: GameEngine, cx: number, cy: number, radius = 3) {
  const level = engine.currentLevel;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (x > 1 && y > 1 && x < level.width - 2 && y < level.height - 2) {
        level.tiles[y * level.width + x] = 'floor';
      }
    }
  }
}

describe('Saga of the Nine Realms Systems', () => {
  it('drafts Aesir Boons, unlocks Duo Boons, and absorbs hits with Valkyrie Ward', () => {
    const engine = GameEngine.createNew({
      name: 'Astrid',
      archetype: 'valkyrie',
      mode: 'classic',
      seed: 101,
    });
    engine.offerBoonChoices();
    const initialChoices = engine.state.player.pendingBoonChoices ?? [];
    expect(initialChoices.length).toBe(3);

    const firstChoice = initialChoices[0];
    expect(engine.pickBoon(firstChoice)).toBe(true);
    expect(engine.state.player.boons).toContain(firstChoice);
    expect(engine.state.player.pendingBoonChoices?.length ?? 0).toBe(0);

    // Grant Thor + Skadi prerequisites and confirm Duo Boon eligibility surfaces
    engine.state.player.boons = ['thor_storm_crit', 'skadi_shatter', 'freyja_ward_overheal'];
    engine.offerBoonChoices();
    expect((engine.state.player.pendingBoonChoices ?? []).length).toBeGreaterThan(0);
    engine.deferBoonChoices();

    // Overheal via Eir's Touch converts into Valkyrie Ward and absorbs spike-trap damage
    engine.transitionToFloor(1, 'from_above');
    const level = engine.currentLevel;
    level.monsters = [];
    const px = engine.state.player.x;
    const py = engine.state.player.y;
    clearFloorArea(engine, px, py, 2);

    engine.state.player.hp = engine.state.player.maxHp;
    engine.state.player.mp = 50;
    if (!engine.state.player.knownSpells.includes('minor_heal')) {
      engine.state.player.knownSpells.push('minor_heal');
    }
    expect(engine.castSpell('minor_heal', px, py)).toBe(true);
    expect(engine.state.player.wardHp).toBeGreaterThan(0);

    const wardBefore = engine.state.player.wardHp;
    const hpBefore = engine.state.player.hp;
    level.traps.push({
      id: 'trp_ward_test',
      x: px + 1,
      y: py,
      kind: 'spike',
      revealed: false,
      triggered: false,
    });
    engine.stepPlayerMove(1, 0);
    expect(engine.state.player.wardHp).toBeLessThan(wardBefore);
    expect(engine.state.player.hp).toBe(hpBefore);
  });

  it('triggers elemental tile chemistry, knockback wall-slams, and keg blasts', () => {
    const engine = GameEngine.createNew({
      name: 'Sigurd',
      archetype: 'seidr_mage',
      mode: 'classic',
      seed: 202,
    });
    engine.transitionToFloor(1, 'from_above');
    const level = engine.currentLevel;
    level.monsters = [];
    const px = engine.state.player.x;
    const py = engine.state.player.y;
    clearFloorArea(engine, px, py, 4);

    engine.state.player.mp = 100;
    engine.state.player.stats.int = 22;
    for (const s of ['chain_lightning', 'frost_bolt']) {
      if (!engine.state.player.knownSpells.includes(s)) {
        engine.state.player.knownSpells.push(s);
      }
    }

    // 1. Lightning bolt onto connected water shocks nearby foes
    level.tiles[py * level.width + (px + 1)] = 'water';
    level.tiles[py * level.width + (px + 2)] = 'water';
    const mobInWater = spawnMonsterFromTemplate(MONSTER_TEMPLATES.draugr_raider, px + 2, py, 1, new RNG(11));
    mobInWater.hp = 50;
    level.monsters.push(mobInWater);
    expect(engine.castSpell('chain_lightning', px + 2, py)).toBe(true);
    expect(mobInWater.hp).toBeLessThan(50);

    // 2. Frost bolt cools lava into a walkable bridge
    level.tiles[(py + 1) * level.width + px] = 'lava';
    expect(engine.castSpell('frost_bolt', px, py + 1)).toBe(true);
    expect(level.tiles[(py + 1) * level.width + px]).toBe('bridge');

    // 3. Knockback into wall stuns the slammed monster
    level.tiles[py * level.width + (px - 2)] = 'wall';
    const slamMob = spawnMonsterFromTemplate(MONSTER_TEMPLATES.cave_rat, px - 1, py, 1, new RNG(12));
    slamMob.hp = 30;
    level.monsters.push(slamMob);
    engine.applyKnockback(slamMob, -1, 0, 1);
    expect(slamMob.statusEffects.some((s) => s.kind === 'stun')).toBe(true);

    // 4. Explosive keg blasts nearby foes
    const kegVictim = spawnMonsterFromTemplate(MONSTER_TEMPLATES.draugr_raider, px + 2, py - 2, 1, new RNG(13));
    kegVictim.hp = 80;
    level.monsters.push(kegVictim);
    level.tiles[(py - 2) * level.width + (px + 1)] = 'explosive_keg';
    engine.detonateKeg(px + 1, py - 2);
    expect(level.tiles[(py - 2) * level.width + (px + 1)]).toBe('floor');
    expect(kegVictim.hp).toBeLessThan(80);
  });

  it('supports Smithy Runewords, Fury of Fenrir cleave, Village Upgrades, and Companion stances', () => {
    const engine = GameEngine.createNew({
      name: 'Ragnar',
      archetype: 'huskarl',
      mode: 'classic',
      seed: 303,
    });
    engine.state.player.gold = 2000;
    engine.state.player.runeDust = 100;
    engine.state.player.runes = { thurisaz: 2, sowilo: 2, algiz: 2 };

    // Unlock Smithy Runeforge + Mead Hall Trophies
    engine.state.player.bossesSlain = ['kaldor_warlord'];
    expect(engine.purchaseVillageUpgrade('smithy_runeforge')).toBe(true);
    const derivedBefore = getDerivedStats(engine.state.player);
    expect(engine.purchaseVillageUpgrade('mead_hall_trophies')).toBe(true);
    const derivedAfter = getDerivedStats(engine.state.player);
    expect(derivedAfter.critChance).toBeGreaterThan(derivedBefore.critChance);
    expect(VILLAGE_UPGRADES.mead_hall_trophies.name).toBeTruthy();

    // Inscribe Fury of Fenrir on starting weapon
    const weapon = engine.state.player.equipment.weapon;
    expect(weapon).toBeDefined();
    const rw = RUNEWORDS.fury_of_fenrir;
    expect(engine.inscribeRuneword('weapon', rw.id)).toBe(true);
    expect(engine.state.player.equipment.weapon?.runewordId).toBe('fury_of_fenrir');

    // Companion stance switching & XP leveling via Bargain boost + floor kills
    engine.setCompanionStance('vanguard');
    expect(engine.state.player.companion.stance).toBe('vanguard');
    engine.state.player.pendingBargainId = 'dwarven_vault';
    expect(engine.resolveBargainChoice(1)).toBe(true);

    // 3rd melee hit triggers Fury of Fenrir cleave onto adjacent monster
    engine.transitionToFloor(1, 'from_above');
    const level = engine.currentLevel;
    level.monsters = [];
    const px = engine.state.player.x;
    const py = engine.state.player.y;
    clearFloorArea(engine, px, py, 2);
    const target = spawnMonsterFromTemplate(MONSTER_TEMPLATES.draugr_raider, px + 1, py, 1, new RNG(21));
    target.hp = 1;
    target.isBoss = true;
    const bystander = spawnMonsterFromTemplate(MONSTER_TEMPLATES.draugr_raider, px, py + 1, 1, new RNG(22));
    bystander.hp = 100;
    level.monsters.push(target, bystander);
    engine.state.player.meleeHitCounter = 2;
    engine.state.player.stats.dex = 40;
    engine.stepPlayerMove(1, 0);
    expect(bystander.hp).toBeLessThan(100);
    expect(engine.state.player.companion.level).toBeGreaterThanOrEqual(2);
  });

  it('tracks Saga Momentum multipliers, Loki Bargain choices, and legacy save migration', () => {
    expect(getSagaMultiplier(0)).toBe(1);
    expect(getSagaMultiplier(5)).toBe(1.25);
    expect(getSagaMultiplier(12)).toBe(1.5);
    expect(getSagaMultiplier(22)).toBe(2.0);

    const engine = GameEngine.createNew({
      name: 'Freydis',
      archetype: 'skald',
      mode: 'classic',
      seed: 404,
    });
    engine.state.player.sagaStreak = 12;
    engine.transitionToFloor(1, 'from_above');
    // Leaving dungeon to village resets active streak
    engine.transitionToFloor(0, 'waygate');
    expect(engine.state.player.sagaStreak).toBe(0);

    // Resolve Loki Bargain (norns_dice option 1: Accept Safe Tithe -> +65g & +10 Ward)
    const goldBefore = engine.state.player.gold;
    engine.state.player.pendingBargainId = 'norns_dice';
    expect(engine.resolveBargainChoice(1)).toBe(true);
    expect(engine.state.player.gold).toBe(goldBefore + 65);
    expect(engine.state.player.wardHp).toBeGreaterThanOrEqual(10);
    expect(engine.state.player.pendingBargainId).toBeUndefined();

    // Legacy save migration defaults all Saga fields safely
    const legacyRaw = JSON.parse(JSON.stringify(engine.state)) as Record<string, unknown>;
    const playerCopy = { ...(legacyRaw.player as Record<string, unknown>) };
    delete playerCopy.wardHp;
    delete playerCopy.boons;
    delete playerCopy.runes;
    delete playerCopy.villageUpgrades;
    delete playerCopy.bestiaryKills;
    delete playerCopy.discoveredItems;
    const compCopy = { ...(playerCopy.companion as Record<string, unknown>) };
    delete compCopy.xp;
    delete compCopy.level;
    delete compCopy.stance;
    playerCopy.companion = compCopy;
    legacyRaw.player = playerCopy;

    const migrated = migrateGameState(legacyRaw as unknown as GameState);
    expect(migrated.player.wardHp).toBe(0);
    expect(migrated.player.boons).toEqual([]);
    expect(migrated.player.villageUpgrades).toEqual([]);
    expect(migrated.player.companion.level).toBe(1);
    expect(migrated.player.companion.stance).toBe('harrier');
  });
});
