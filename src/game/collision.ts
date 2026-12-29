import type { OutpostState, WorldStructure } from '../../server/types';

export interface BoxCollider {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  rotY: number;
}

export interface CircleCollider {
  cx: number;
  cz: number;
  radius: number;
}

/**
 * Resolves a horizontal circle against an oriented bounding box (OBB) in the XZ plane.
 * Slides cleanly along the nearest face so players never clip through walls or corners.
 */
export function resolveCircleOBB(
  x: number,
  z: number,
  radius: number,
  box: BoxCollider,
): { x: number; z: number; hit: boolean } {
  const cos = Math.cos(box.rotY);
  const sin = Math.sin(box.rotY);
  const dx = x - box.cx;
  const dz = z - box.cz;

  // Rotate circle center into box's local space (transpose of Three.js rotation.y matrix)
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  const clampedX = Math.max(-box.halfW, Math.min(box.halfW, lx));
  const clampedZ = Math.max(-box.halfD, Math.min(box.halfD, lz));

  const diffX = lx - clampedX;
  const diffZ = lz - clampedZ;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= radius * radius) {
    return { x, z, hit: false };
  }

  let pushLX = 0;
  let pushLZ = 0;

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    pushLX = (diffX / dist) * overlap;
    pushLZ = (diffZ / dist) * overlap;
  } else {
    // Circle center is inside the box; eject along the shallowest axis
    const penX = box.halfW - Math.abs(lx);
    const penZ = box.halfD - Math.abs(lz);
    if (penX < penZ) {
      pushLX = (lx >= 0 ? 1 : -1) * (penX + radius);
    } else {
      pushLZ = (lz >= 0 ? 1 : -1) * (penZ + radius);
    }
  }

  // Rotate push vector back to world space (matches Three.js rotation.y)
  const invCos = Math.cos(box.rotY);
  const invSin = Math.sin(box.rotY);
  const pushWX = pushLX * invCos + pushLZ * invSin;
  const pushWZ = -pushLX * invSin + pushLZ * invCos;

  return { x: x + pushWX, z: z + pushWZ, hit: true };
}

export function resolveCircleCircle(
  x: number,
  z: number,
  radius: number,
  col: CircleCollider,
): { x: number; z: number; hit: boolean } {
  const dx = x - col.cx;
  const dz = z - col.cz;
  const minDist = radius + col.radius;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) {
    return { x, z, hit: false };
  }
  const dist = Math.sqrt(distSq);
  if (dist < 1e-5) {
    return { x: col.cx + minDist, z, hit: true };
  }
  const overlap = minDist - dist;
  return { x: x + (dx / dist) * overlap, z: z + (dz / dist) * overlap, hit: true };
}

function localOffsetToWorld(
  baseX: number,
  baseZ: number,
  rotY: number,
  localX: number,
  localZ: number,
): { x: number; z: number } {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return {
    x: baseX + localX * c + localZ * s,
    z: baseZ - localX * s + localZ * c,
  };
}

/**
 * Generates accurate horizontal colliders for any built WorldStructure.
 * Walkable pieces (floor, roof, farm_plot) produce none.
 * Doors have solid side jambs and a center leaf collider only when closed.
 */
export function getStructureColliders(s: WorldStructure): BoxCollider[] {
  const rotY = s.rotY || 0;
  switch (s.type) {
    case 'wood_wall':
    case 'stone_wall':
      return [{ cx: s.x, cz: s.z, halfW: 2.02, halfD: 0.24, rotY }];
    case 'door': {
      const jambL = localOffsetToWorld(s.x, s.z, rotY, -1.45, 0);
      const jambR = localOffsetToWorld(s.x, s.z, rotY, 1.45, 0);
      const boxes: BoxCollider[] = [
        { cx: jambL.x, cz: jambL.z, halfW: 0.56, halfD: 0.24, rotY },
        { cx: jambR.x, cz: jambR.z, halfW: 0.56, halfD: 0.24, rotY },
      ];
      if (!s.doorOpen) {
        boxes.push({ cx: s.x, cz: s.z, halfW: 0.92, halfD: 0.16, rotY });
      }
      return boxes;
    }
    case 'fence':
      return [{ cx: s.x, cz: s.z, halfW: 1.45, halfD: 0.18, rotY }];
    case 'storage':
      return [{ cx: s.x, cz: s.z, halfW: 0.72, halfD: 0.45, rotY }];
    case 'bed':
      return [{ cx: s.x, cz: s.z, halfW: 0.76, halfD: 1.12, rotY }];
    case 'table':
      return [{ cx: s.x, cz: s.z, halfW: 0.92, halfD: 0.6, rotY }];
    case 'chair':
      return [{ cx: s.x, cz: s.z, halfW: 0.38, halfD: 0.38, rotY }];
    case 'campfire':
      return [{ cx: s.x, cz: s.z, halfW: 0.52, halfD: 0.52, rotY: 0 }];
    case 'lamp':
      return [{ cx: s.x, cz: s.z, halfW: 0.24, halfD: 0.24, rotY: 0 }];
    case 'guard_post': {
      // 4 corner pillars match createStructureMesh('guard_post')
      const out: BoxCollider[] = [];
      for (const [lx, lz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]] as const) {
        const p = localOffsetToWorld(s.x, s.z, rotY, lx, lz);
        out.push({ cx: p.x, cz: p.z, halfW: 0.24, halfD: 0.24, rotY });
      }
      return out;
    }
    case 'spikes':
      return [{ cx: s.x, cz: s.z, halfW: 1.38, halfD: 0.42, rotY }];
    default:
      return [];
  }
}

export function getOutpostColliders(outpost: Pick<OutpostState, 'x' | 'z'>): CircleCollider[] {
  return [{ cx: outpost.x, cz: outpost.z, radius: 2.35 }];
}

/**
 * Multi-pass collision solver against all active box and circle colliders.
 * Two passes smoothly resolve concave corners where two walls meet.
 */
export function resolveWorldCollisions(
  x: number,
  z: number,
  radius: number,
  boxes: readonly BoxCollider[],
  circles: readonly CircleCollider[],
): { x: number; z: number; hit: boolean } {
  let rx = x;
  let rz = z;
  let anyHit = false;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      // Fast AABB-style broadphase reject
      const maxSpan = b.halfW + b.halfD + radius + 0.5;
      if (Math.abs(rx - b.cx) > maxSpan || Math.abs(rz - b.cz) > maxSpan) continue;
      const res = resolveCircleOBB(rx, rz, radius, b);
      if (res.hit) {
        rx = res.x;
        rz = res.z;
        anyHit = true;
      }
    }
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      const maxSpan = c.radius + radius + 0.2;
      if (Math.abs(rx - c.cx) > maxSpan || Math.abs(rz - c.cz) > maxSpan) continue;
      const res = resolveCircleCircle(rx, rz, radius, c);
      if (res.hit) {
        rx = res.x;
        rz = res.z;
        anyHit = true;
      }
    }
  }
  return { x: rx, z: rz, hit: anyHit };
}
