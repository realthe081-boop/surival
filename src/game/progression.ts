import type { PersistedProfile } from '../../server/types';

export type UpgradeStat = 'strength' | 'armor' | 'speed';

export const MAX_UPGRADE_LEVEL = 10;
export const SOLDIER_PRICE = 90;

export interface ComputedPlayerStats {
  level: number;
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpProgress: number; // 0..1
  strengthLvl: number;
  armorLvl: number;
  speedLvl: number;
  attackDamage: number;
  maxHp: number;
  damageReduction: number; // 0..0.6
  moveSpeedMult: number;
}

/**
 * Total XP required to reach a given level (level 1 starts at 0 XP).
 */
export function totalXpForLevel(level: number): number {
  const lvl = Math.max(1, Math.floor(level));
  if (lvl <= 1) return 0;
  return Math.round(60 * (lvl - 1) * (lvl / 2));
}

export function computeLevelFromXp(xp: number): number {
  const safeXp = Math.max(0, Math.floor(xp));
  let lvl = 1;
  while (lvl < 50 && safeXp >= totalXpForLevel(lvl + 1)) {
    lvl += 1;
  }
  return lvl;
}

export function getUpgradeCost(currentLevel: number): number {
  const lvl = Math.max(0, Math.floor(currentLevel));
  return 50 + lvl * 45;
}

export function computePlayerStats(
  profile: Pick<PersistedProfile, 'xp' | 'upgrades'> | null | undefined,
): ComputedPlayerStats {
  const xp = Math.max(0, Math.floor(profile?.xp ?? 0));
  const level = computeLevelFromXp(xp);
  const currentLevelXp = totalXpForLevel(level);
  const nextLevelXp = totalXpForLevel(level + 1);
  const span = Math.max(1, nextLevelXp - currentLevelXp);
  const xpProgress = Math.max(0, Math.min(1, (xp - currentLevelXp) / span));

  const strengthLvl = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, profile?.upgrades?.strength ?? 0));
  const armorLvl = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, profile?.upgrades?.armor ?? 0));
  const speedLvl = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, profile?.upgrades?.speed ?? 0));

  return {
    level,
    xp,
    currentLevelXp,
    nextLevelXp,
    xpProgress,
    strengthLvl,
    armorLvl,
    speedLvl,
    attackDamage: 24 + (level - 1) * 4 + strengthLvl * 10,
    maxHp: 100 + (level - 1) * 10 + armorLvl * 25,
    damageReduction: Math.min(0.6, armorLvl * 0.055),
    moveSpeedMult: 1 + speedLvl * 0.08,
  };
}

/**
 * Computes combined siege damage during an outpost raid, rewarding recruited
 * soldiers and nearby online friends/clanmates fighting together.
 */
export function computeOutpostRaidDamage(
  baseWeaponDmg: number,
  strengthLvl: number,
  attackingSoldiers: number,
  nearbyAllies: number,
): number {
  const base = Math.max(10, baseWeaponDmg) + Math.max(0, strengthLvl) * 8;
  const soldierBonus = Math.max(0, Math.min(8, attackingSoldiers)) * 10;
  const allyBonus = Math.max(0, Math.min(6, nearbyAllies)) * 14;
  return Math.min(180, Math.round(base + soldierBonus + allyBonus));
}

export function applyArmorReduction(rawDamage: number, damageReduction: number): number {
  const safeDmg = Math.max(0, rawDamage);
  const safeRed = Math.max(0, Math.min(0.65, damageReduction));
  return Math.max(1, Math.round(safeDmg * (1 - safeRed)));
}

/**
 * Returns true if a defensive spike obstacle owned by `ownerId` / `ownerClanId`
 * should hurt `playerId` / `playerClanId` (never hurts owner or clanmates).
 */
export function isObstacleHostileTo(
  ownerId: string | null,
  ownerClanId: string | null | undefined,
  playerId: string,
  playerClanId: string | null | undefined,
): boolean {
  if (!ownerId || ownerId === 'ENEMY') return true;
  if (ownerId === playerId) return false;
  if (playerClanId && ownerClanId && playerClanId === ownerClanId) return false;
  return true;
}
