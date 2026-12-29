import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOutpostRaidHit,
  canAfford,
  computeCropStage,
  createStarterProfile,
  deductCost,
  validateMarketPurchase,
  validateStructurePlacement,
} from './validation';

test('computeCropStage advances through all 5 stages and boosts in rain/fertilizer', () => {
  const base = 1_000_000;
  assert.equal(computeCropStage(null, base, base + 50000, 100, false, 'clear'), 0);
  assert.equal(computeCropStage('wheat', base, base + 1000, 80, false, 'clear'), 1);
  assert.equal(computeCropStage('wheat', base, base + 8000, 80, false, 'clear'), 2);
  assert.equal(computeCropStage('wheat', base, base + 35000, 80, false, 'clear'), 5);
  // Rain + fertilizer reaches maturity much faster than dry unfertilized soil
  const boosted = computeCropStage('wheat', base, base + 17000, 80, true, 'rain');
  const dry = computeCropStage('wheat', base, base + 17000, 5, false, 'clear');
  assert.ok(boosted > dry);
});

test('validateStructurePlacement blocks overlaps and out-of-bounds', () => {
  const existing = [
    {
      id: 'a',
      type: 'floor' as const,
      x: 10,
      y: 0,
      z: 10,
      rotY: 0,
      tier: 1 as const,
      hp: 100,
      maxHp: 100,
      ownerId: 'US-1000',
      ownerName: 'Test',
      clanId: null,
      createdAt: 0,
    },
  ];
  assert.equal(validateStructurePlacement(10.5, 0, 10.5, 'floor', existing).ok, false);
  assert.equal(validateStructurePlacement(14, 0, 10, 'floor', existing).ok, true);
  assert.equal(validateStructurePlacement(999, 0, 0, 'floor', existing).ok, false);
});

test('validateMarketPurchase prevents negative balance and self-purchase', () => {
  const buyer = createStarterProfile('US-1111', 'Buyer');
  const seller = createStarterProfile('US-2222', 'Seller');
  buyer.coins = 50;
  const listing = {
    id: 'm1',
    sellerId: 'US-2222',
    sellerName: 'Seller',
    itemId: 'iron' as const,
    qty: 2,
    price: 80,
    rarity: 'rare' as const,
    createdAt: 0,
  };
  assert.equal(validateMarketPurchase(buyer, seller, listing).ok, false);
  buyer.coins = 100;
  assert.equal(validateMarketPurchase(buyer, seller, listing).ok, true);
  assert.equal(validateMarketPurchase(seller, seller, listing).ok, false);
});

test('canAfford and deductCost never produce negative inventory counts', () => {
  const inv = { wood: 3, stone: 2 };
  assert.equal(canAfford(inv, { wood: 4 }), false);
  assert.equal(deductCost(inv, { wood: 4 }), false);
  assert.equal(inv.wood, 3);
  assert.equal(deductCost(inv, { wood: 2, stone: 2 }), true);
  assert.equal(inv.wood, 1);
  assert.equal(inv.stone, 0);
});

test('applyOutpostRaidHit captures outpost at 0 HP and prevents same-clan friendly fire', () => {
  const outpost = {
    id: 'o1',
    name: 'Test Fort',
    x: 0,
    z: 0,
    ownerId: null,
    ownerName: null,
    clanId: null,
    hp: 100,
    maxHp: 100,
    captureProgress: 0,
    capturingBy: null,
    guardsAlive: 2,
  };
  const hit1 = applyOutpostRaidHit(outpost, 'US-1000', 'Ali', 'clan_a', 60);
  assert.equal(hit1.captured, false);
  assert.equal(outpost.captureProgress, 60);
  const hit2 = applyOutpostRaidHit(outpost, 'US-1000', 'Ali', 'clan_a', 60);
  assert.equal(hit2.captured, true);
  assert.equal(outpost.ownerId, 'US-1000');
  const allyHit = applyOutpostRaidHit(outpost, 'US-9999', 'Vali', 'clan_a', 50);
  assert.equal(allyHit.changed, false);
});

test('createStarterProfile starts completely empty with zero coins and zero items', () => {
  const starter = createStarterProfile('US-5555', 'Newbie');
  assert.equal(starter.coins, 0);
  assert.equal(Object.keys(starter.inventory).length, 0);
  assert.equal(starter.hiredGuards, 0);
});
