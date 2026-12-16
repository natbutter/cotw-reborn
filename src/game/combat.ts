import { getItemTemplate } from './inventory';
import type {
  BoonId,
  DamageType,
  DerivedStats,
  LegendaryPowerId,
  PlayerState,
  ResistanceMap,
  RunewordId,
  StatBlock,
} from './types';

export function hasBoon(player: PlayerState, boonId: BoonId): boolean {
  return Array.isArray(player.boons) && player.boons.includes(boonId);
}

export function hasRuneword(player: PlayerState, runewordId: RunewordId): boolean {
  for (const eq of Object.values(player.equipment)) {
    if (eq?.runewordId === runewordId) return true;
  }
  return false;
}

export function hasLegendaryPower(player: PlayerState, powerId: LegendaryPowerId): boolean {
  for (const eq of Object.values(player.equipment)) {
    if (!eq) continue;
    const tpl = getItemTemplate(eq);
    if (eq.legendaryPowerId === powerId || tpl?.legendaryPowerId === powerId) {
      return true;
    }
  }
  return false;
}

export function getDerivedStats(player: PlayerState): DerivedStats {
  const effectiveStats: StatBlock = { ...player.stats };
  let ac = 0;
  let damageMin = 1;
  let damageMax = 3;
  let damageType: DamageType = 'physical';
  let maxHpBonus = 0;
  let maxMpBonus = 0;
  const resistances: ResistanceMap = {};

  const addResist = (r?: ResistanceMap) => {
    if (!r) return;
    for (const [k, v] of Object.entries(r) as Array<[DamageType, number]>) {
      resistances[k] = Math.min(85, (resistances[k] ?? 0) + v);
    }
  };

  for (const [slot, item] of Object.entries(player.equipment)) {
    if (!item) continue;
    const tpl = getItemTemplate(item);
    if (!tpl) continue;

    if (tpl.statBonuses) {
      effectiveStats.str += tpl.statBonuses.str ?? 0;
      effectiveStats.int += tpl.statBonuses.int ?? 0;
      effectiveStats.con += tpl.statBonuses.con ?? 0;
      effectiveStats.dex += tpl.statBonuses.dex ?? 0;
    }
    if (item.bonusStats) {
      effectiveStats.str += item.bonusStats.str ?? 0;
      effectiveStats.int += item.bonusStats.int ?? 0;
      effectiveStats.con += item.bonusStats.con ?? 0;
      effectiveStats.dex += item.bonusStats.dex ?? 0;
    }

    if (tpl.ac) {
      ac += tpl.ac + item.enchantment;
    } else if (tpl.category === 'ring' || tpl.category === 'amulet') {
      ac += item.enchantment;
    }
    ac += item.bonusAc ?? 0;

    if (slot === 'weapon' && tpl.damageMin !== undefined && tpl.damageMax !== undefined) {
      damageMin = Math.max(1, tpl.damageMin + item.enchantment + (item.bonusDamage ?? 0));
      damageMax = Math.max(damageMin, tpl.damageMax + item.enchantment + (item.bonusDamage ?? 0));
      damageType = tpl.damageType ?? 'physical';
    }

    maxHpBonus += tpl.maxHpBonus ?? 0;
    maxMpBonus += tpl.maxMpBonus ?? 0;
    addResist(tpl.resistances);
    addResist(item.bonusResist);
  }

  // Status effects
  for (const eff of player.statusEffects) {
    if (eff.kind === 'shield') ac += eff.magnitude;
    if (eff.kind === 'strength') effectiveStats.str += eff.magnitude;
    if (eff.kind === 'haste') effectiveStats.dex += eff.magnitude;
    if (eff.kind === 'chill') effectiveStats.dex = Math.max(4, effectiveStats.dex - eff.magnitude);
    if (eff.kind === 'resist_all') {
      addResist({
        fire: eff.magnitude,
        frost: eff.magnitude,
        lightning: eff.magnitude,
        poison: eff.magnitude,
        arcane: Math.floor(eff.magnitude / 2),
      });
    }
  }

  // Aesir Boons & Elder Futhark Runewords
  if (hasBoon(player, 'skadi_glacial_aegis')) {
    ac += 4;
    addResist({ frost: 25 });
  }
  if (hasRuneword(player, 'bulwark_heimdall')) {
    ac += 6;
  }
  if (hasRuneword(player, 'rimeheart_carapace')) {
    effectiveStats.con += 4;
    addResist({ frost: 30 });
  }
  if (hasRuneword(player, 'sunfire_aegis')) {
    addResist({ fire: 25 });
  }

  // Level mastery + Strength melee bonus + Dexterity AC/dodge bonus
  const levelDmg = Math.floor((player.level - 1) * 0.75);
  const levelSp = Math.floor((player.level - 1) * 0.8);
  const levelAc = Math.floor((player.level - 1) * 0.4);
  const strBonus = Math.floor((effectiveStats.str - 10) / 2);
  damageMin = Math.max(1, damageMin + Math.max(0, strBonus) + levelDmg);
  damageMax = Math.max(damageMin, damageMax + strBonus + levelDmg);

  const dexAc = Math.max(0, Math.floor((effectiveStats.dex - 10) / 3));
  ac += dexAc + levelAc;

  const windBonus = hasLegendaryPower(player, 'wind_walker') ? 0.08 : 0;
  const lokiDodge = hasBoon(player, 'loki_trickster_edge') ? 0.1 : 0;
  const lokiCrit = hasBoon(player, 'loki_trickster_edge') ? 0.12 : 0;
  const trophyCrit = player.villageUpgrades?.includes('mead_hall_trophies')
    ? Math.min(0.2, (player.bossesSlain?.length ?? 0) * 0.04)
    : 0;

  const maxHp = Math.max(
    15,
    18 + (player.level - 1) * (5 + Math.floor(effectiveStats.con / 3)) + effectiveStats.con * 2 + maxHpBonus,
  );
  const maxMp = Math.max(
    6,
    8 + (player.level - 1) * (3 + Math.floor(effectiveStats.int / 4)) + effectiveStats.int * 2 + maxMpBonus,
  );

  return {
    effectiveStats,
    ac,
    damageMin,
    damageMax,
    damageType,
    spellPower: Math.max(0, effectiveStats.int - 8) + levelSp,
    dodgeChance: Math.max(0.02, Math.min(0.55, 0.05 + (effectiveStats.dex - 10) * 0.015 + windBonus + lokiDodge)),
    critChance: Math.max(0.05, Math.min(0.55, 0.06 + (effectiveStats.dex - 10) * 0.012 + lokiCrit + trophyCrit)),
    resistances,
    maxHp,
    maxMp,
    speedPenalty: 0,
  };
}

export function applyDamageMitigation(
  rawDamage: number,
  damageType: DamageType,
  ac: number,
  resistances?: ResistanceMap,
): number {
  let dmg = rawDamage;
  if (damageType === 'physical') {
    const reduction = Math.floor(ac * 0.58);
    dmg = Math.max(1, rawDamage - reduction);
  } else {
    const warded = Math.max(1, rawDamage - Math.floor(ac * 0.22));
    const res = Math.min(85, Math.max(-50, resistances?.[damageType] ?? 0));
    dmg = Math.max(1, Math.round(warded * (1 - res / 100)));
  }
  return dmg;
}
