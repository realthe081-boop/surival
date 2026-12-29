import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyArmorReduction,
  computeLevelFromXp,
  computeOutpostRaidDamage,
  computePlayerStats,
  getUpgradeCost,
  isObstacleHostileTo,
  totalXpForLevel,
} from './progression';

test('zero-start player begins at level 1 with base stats and 0% progress', () => {
  const s = computePlayerStats({ xp: 0, upgrades: { strength: 0, armor: 0, speed: 0 } });
  assert.equal(s.level, 1);
  assert.equal(s.xpProgress, 0);
  assert.equal(s.maxHp, 100);
  assert.equal(s.attackDamage, 24);
  assert.equal(s.moveSpeedMult, 1);
});

test('XP curve levels player up deterministically as XP rises', () => {
  assert.equal(computeLevelFromXp(0), 1);
  assert.equal(computeLevelFromXp(totalXpForLevel(2)), 2);
  assert.equal(computeLevelFromXp(totalXpForLevel(4) + 5), 4);
  assert.ok(totalXpForLevel(5) > totalXpForLevel(4));
});

test('upgrade costs scale upward and armor reduces incoming hazard damage', () => {
  assert.equal(getUpgradeCost(0), 50);
  assert.ok(getUpgradeCost(3) > getUpgradeCost(1));
  const boosted = computePlayerStats({ xp: 200, upgrades: { strength: 3, armor: 4, speed: 2 } });
  assert.ok(boosted.maxHp >= 200);
  assert.ok(boosted.attackDamage > 50);
  assert.ok(boosted.moveSpeedMult > 1.15);
  assert.ok(applyArmorReduction(20, boosted.damageReduction) < 20);
});

test('co-op outpost raid damage rewards recruited soldiers and online clanmates', () => {
  const solo = computeOutpostRaidDamage(30, 0, 0, 0);
  const withArmy = computeOutpostRaidDamage(30, 2, 3, 0);
  const withFriends = computeOutpostRaidDamage(30, 2, 3, 2);
  assert.ok(withArmy > solo);
  assert.ok(withFriends > withArmy);
  assert.ok(computeOutpostRaidDamage(100, 10, 10, 10) <= 180);
});

test('spike obstacles never harm owner or same-clan teammates', () => {
  assert.equal(isObstacleHostileTo('ENEMY', null, 'US-1', 'clan_a'), true);
  assert.equal(isObstacleHostileTo('US-1', 'clan_a', 'US-1', 'clan_a'), false);
  assert.equal(isObstacleHostileTo('US-2', 'clan_a', 'US-1', 'clan_a'), false);
  assert.equal(isObstacleHostileTo('US-2', 'clan_b', 'US-1', 'clan_a'), true);
});
