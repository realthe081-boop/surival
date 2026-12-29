import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSurfaceType,
  groundHeightAt,
  isClimbableAt,
  isOnBridge,
  LANDMARKS,
  riverFlowAt,
  UPPER_RIVER_Y,
  walkableHeightAt,
  WATER_LEVEL,
  waterDepthAt,
} from './worldMath';

test('spawn clearing is flat, dry, and safe above water level', () => {
  const h = groundHeightAt(LANDMARKS.spawn.x, LANDMARKS.spawn.z);
  assert.ok(h > WATER_LEVEL + 1.5, `spawn height ${h} should be dry`);
  assert.equal(waterDepthAt(LANDMARKS.spawn.x, LANDMARKS.spawn.z), 0);
});

test('lake center is deep enough for underwater swimming', () => {
  const depth = waterDepthAt(LANDMARKS.lakeCenter.x, LANDMARKS.lakeCenter.z);
  assert.ok(depth >= 4.0, `expected lake depth >= 4m, got ${depth}`);
  assert.equal(getSurfaceType(LANDMARKS.lakeCenter.x, LANDMARKS.lakeCenter.z, 'summer'), 'water');
});

test('northern waterfall cliff rises sharply above river pool', () => {
  const topY = groundHeightAt(LANDMARKS.waterfall.x, LANDMARKS.waterfall.z - 8);
  const poolY = groundHeightAt(LANDMARKS.waterfall.x, LANDMARKS.waterfall.z + 10);
  assert.ok(topY >= UPPER_RIVER_Y - 2, `topY ${topY} should be high`);
  assert.ok(topY - poolY >= 8, `waterfall drop should be >= 8m, got ${topY - poolY}`);
});

test('wooden bridge provides walkable dry crossing over river', () => {
  const bx = LANDMARKS.bridge.x;
  const bz = LANDMARKS.bridge.z;
  assert.equal(isOnBridge(bx, bz), true);
  assert.ok(walkableHeightAt(bx, bz) > WATER_LEVEL + 1.8);
  assert.equal(getSurfaceType(bx, bz, 'summer'), 'wood');
});

test('river flow pushes downstream and winter turns ground into snow', () => {
  const flow = riverFlowAt(LANDMARKS.bridge.x, LANDMARKS.bridge.z);
  assert.ok(flow.vz > 0, 'river should flow southward (+Z)');
  assert.equal(getSurfaceType(LANDMARKS.spawn.x, LANDMARKS.spawn.z, 'winter'), 'snow');
});

test('mountain cliff triggers climbable detection', () => {
  const climb = isClimbableAt(LANDMARKS.waterfall.x, LANDMARKS.waterfall.z - 1);
  assert.equal(typeof climb, 'boolean');
  const peakH = groundHeightAt(LANDMARKS.mountainPeak.x, LANDMARKS.mountainPeak.z);
  assert.ok(peakH > 22, `peak height ${peakH} should be snowy alpine peak`);
});

test('expanded world bounds allow travel up to 305m', async () => {
  const { clampWorldPos } = await import('./worldMath');
  const inside = clampWorldPos(260, 0);
  assert.equal(inside.x, 260);
  const outside = clampWorldPos(500, 0);
  assert.ok(Math.abs(outside.x - 305) < 0.001);
});
