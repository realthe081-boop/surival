import test from 'node:test';
import assert from 'node:assert/strict';
import type { WorldStructure } from '../../server/types';
import {
  getStructureColliders,
  resolveCircleOBB,
  resolveWorldCollisions,
} from './collision';

function makeStructure(overrides: Partial<WorldStructure>): WorldStructure {
  return {
    id: 's1',
    type: 'wood_wall',
    x: 0,
    y: 0,
    z: 0,
    rotY: 0,
    tier: 1,
    hp: 100,
    maxHp: 100,
    ownerId: 'US-1000',
    ownerName: 'Test',
    clanId: null,
    createdAt: 0,
    ...overrides,
  };
}

test('solid wood wall blocks straight-through movement and slides cleanly', () => {
  const wall = makeStructure({ type: 'wood_wall', x: 0, z: 0, rotY: 0 });
  const boxes = getStructureColliders(wall);
  // Approaching from +Z toward center should be stopped outside halfD + radius
  const res = resolveWorldCollisions(0.4, 0.2, 0.45, boxes, []);
  assert.equal(res.hit, true);
  assert.ok(res.z >= 0.24 + 0.45 - 0.001, `expected z >= 0.69, got ${res.z}`);
  assert.ok(Math.abs(res.x - 0.4) < 0.001, 'sliding should preserve X position');
});

test('rotated wall blocks perpendicular entry along local normal', () => {
  const wall = makeStructure({ type: 'stone_wall', x: 10, z: 10, rotY: Math.PI / 2 });
  const boxes = getStructureColliders(wall);
  const res = resolveWorldCollisions(10.15, 10.5, 0.45, boxes, []);
  assert.equal(res.hit, true);
  assert.ok(res.x >= 10 + 0.24 + 0.45 - 0.01, `expected x pushed east, got ${res.x}`);
});

test('closed door blocks passage while open door allows passing through doorway', () => {
  const closedDoor = makeStructure({ type: 'door', x: 0, z: 0, doorOpen: false });
  const openDoor = makeStructure({ type: 'door', x: 0, z: 0, doorOpen: true });

  const closedHit = resolveWorldCollisions(0, 0.1, 0.45, getStructureColliders(closedDoor), []);
  assert.equal(closedHit.hit, true);

  const openPass = resolveWorldCollisions(0, 0.1, 0.45, getStructureColliders(openDoor), []);
  assert.equal(openPass.hit, false);

  // Side jambs remain solid even when door is open
  const jambHit = resolveWorldCollisions(-1.45, 0.1, 0.45, getStructureColliders(openDoor), []);
  assert.equal(jambHit.hit, true);
});

test('circle deep inside box is ejected cleanly instead of tunneling', () => {
  const box = { cx: 0, cz: 0, halfW: 2, halfD: 0.24, rotY: 0 };
  const res = resolveCircleOBB(0, -0.05, 0.45, box);
  assert.equal(res.hit, true);
  assert.ok(res.z <= -(0.24 + 0.45) + 0.001, `expected negative ejection, got ${res.z}`);
});

test('corner between two perpendicular walls resolves both axes in multi-pass', () => {
  const wallA = makeStructure({ id: 'a', type: 'wood_wall', x: 0, z: 0, rotY: 0 });
  const wallB = makeStructure({ id: 'b', type: 'wood_wall', x: 2, z: 2, rotY: Math.PI / 2 });
  const boxes = [...getStructureColliders(wallA), ...getStructureColliders(wallB)];
  const res = resolveWorldCollisions(1.7, 0.3, 0.45, boxes, []);
  assert.equal(res.hit, true);
  assert.ok(res.z >= 0.68);
  assert.ok(res.x <= 1.32);
});
