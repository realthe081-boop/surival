import type { SeasonType } from '../../server/types';

export const WORLD_RADIUS = 330;
export const WATER_LEVEL = 2.4;
export const UPPER_RIVER_Y = 14.5;

export const LANDMARKS = {
  spawn: { x: 0, z: 18 },
  cabin: { x: -12, z: 4 },
  farm: { x: -9, z: 23.5 },
  bridge: { x: 20, z: 8 },
  waterfall: { x: 24, z: -74 },
  lakeCenter: { x: 30, z: 48 },
  caveEntrance: { x: -48, z: -56 },
  mountainPeak: { x: 8, z: -118 },
  dock: { x: 10, z: 36 },
  outposts: [
    { id: 'outpost_north', name: 'Shimoliy Qal\'a', x: 108, z: -84 },
    { id: 'outpost_east', name: 'Daryo Qo\'rg\'oni', x: 138, z: 54 },
    { id: 'outpost_west', name: 'O\'rmon Lagiri', x: -128, z: -64 },
  ],
};

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function smoothNoise(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);

  const a = hash2(xi, zi);
  const b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1);
  const d = hash2(xi + 1, zi + 1);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, z: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += smoothNoise(x * freq, z * freq) * amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Center X coordinate of the main winding river for a given Z.
 */
export function riverCenterX(z: number): number {
  return 21 + Math.sin(z * 0.032) * 8 + Math.cos(z * 0.015) * 3;
}

/**
 * Half-width of the river channel at a given Z.
 */
export function riverHalfWidth(z: number): number {
  // Wider basin below waterfall and flowing smoothly into the lake
  const nearPool = Math.exp(-((z + 64) * (z + 64)) / (16 * 16)) * 7;
  const nearLake = smoothstep(18, 42, z) * 10;
  return 7.5 + nearPool + nearLake;
}

export function lakeFactor(x: number, z: number): number {
  const dx = x - LANDMARKS.lakeCenter.x;
  const dz = z - LANDMARKS.lakeCenter.z;
  const dist = Math.sqrt(dx * dx * 0.88 + dz * dz * 0.95);
  return 1 - smoothstep(18, 36, dist);
}

/**
 * Pure deterministic terrain height at (x, z).
 * Ensures open gentle village clearing, carved crystal river, deep swimmable lake,
 * dramatic waterfall cliff, alpine mountains, and natural perimeter mountain ring.
 */
export function groundHeightAt(x: number, z: number): number {
  // Base lush rolling hills
  let h = 4.2 + (fbm(x * 0.012 + 12.4, z * 0.012 - 7.1, 4) - 0.5) * 6.5;
  h += (fbm(x * 0.035, z * 0.035, 3) - 0.5) * 1.9;

  // Village clearing around spawn, cabin & farm (flat walkable meadow at ~4.6m)
  const spawnDist = Math.hypot(x + 4, z - 16);
  const villageFlat = 1 - smoothstep(14, 34, spawnDist);
  h = h * (1 - villageFlat) + 4.8 * villageFlat;

  // Flat pads for outposts
  for (const op of LANDMARKS.outposts) {
    const od = Math.hypot(x - op.x, z - op.z);
    const opFlat = 1 - smoothstep(10, 22, od);
    h = h * (1 - opFlat) + 6.2 * opFlat;
  }

  // Northern alpine mountain ridge behind waterfall (z < -74)
  if (z < -58) {
    const ridge = smoothstep(-58, -90, z);
    const peakNoise = fbm(x * 0.018 + 3.2, z * 0.018 + 9.4, 4);
    const mainPeak = Math.exp(-((x - 8) * (x - 8)) / (52 * 52) - ((z + 118) * (z + 118)) / (42 * 42));
    h += ridge * (10 + peakNoise * 18) + mainPeak * 28;
  }

  // Waterfall cliff step at z = -74 around river X
  const rx = riverCenterX(z);
  const rDist = Math.abs(x - rx);
  const rWidth = riverHalfWidth(z);
  if (z < -70) {
    const upperMask = 1 - smoothstep(rWidth - 1, rWidth + 8, rDist);
    h = Math.max(h, UPPER_RIVER_Y - 1.2 + upperMask * -0.4);
  }

  // Carve winding river below waterfall (z >= -74)
  if (z > -76 && z < 165) {
    const alongMask = smoothstep(-76, -68, z) * (1 - smoothstep(130, 165, z));
    const channel = (1 - smoothstep(rWidth - 3.5, rWidth + 5.5, rDist)) * alongMask;
    const bankDepth = channel * 5.2;
    h -= bankDepth;
    // Ensure river bed goes clearly below WATER_LEVEL inside channel
    const deepChannel = (1 - smoothstep(0, rWidth - 1.2, rDist)) * alongMask;
    h = Math.min(h, WATER_LEVEL - 2.1 * deepChannel + (1 - deepChannel) * h);
  }

  // Deep crystal lake basin for swimming, diving, corals, fish & boating
  const lf = lakeFactor(x, z);
  if (lf > 0.001) {
    const lakeBed = WATER_LEVEL - 6.8 + (fbm(x * 0.08, z * 0.08, 2) - 0.5) * 1.1;
    h = h * (1 - lf) + lakeBed * lf;
  }

  // Natural perimeter mountain ring (never drops off into a void!)
  const distFromCenter = Math.hypot(x, z);
  if (distFromCenter > 260) {
    const ring = smoothstep(260, 360, distFromCenter);
    const crags = 0.5 + fbm(x * 0.025, z * 0.025, 3);
    h += ring * (28 + crags * 26);
  }

  // Small rocky outcrop around cave entrance
  const caveDist = Math.hypot(x - LANDMARKS.caveEntrance.x, z - LANDMARKS.caveEntrance.z);
  const caveBump = Math.exp(-(caveDist * caveDist) / (20 * 20));
  if (caveDist > 7.5) {
    h += caveBump * 11;
  } else {
    h = Math.min(h, 5.2);
  }

  // Keep bridge abutments elevated nicely right outside water
  const bx = Math.abs(x - LANDMARKS.bridge.x);
  const bz = Math.abs(z - LANDMARKS.bridge.z);
  if (bx < 16 && bz < 4) {
    // Allow player to walk seamlessly onto wooden bridge deck
  }

  return h;
}

/**
 * Walkable elevation including wooden bridge deck over the river.
 */
export function walkableHeightAt(x: number, z: number): number {
  const ground = groundHeightAt(x, z);
  // Wooden arched bridge spanning across river around z = 8
  const brX = riverCenterX(LANDMARKS.bridge.z);
  if (Math.abs(z - LANDMARKS.bridge.z) < 2.6 && Math.abs(x - brX) < 11.5) {
    const t = (x - brX) / 11.5;
    const arch = Math.cos(t * Math.PI * 0.5) * 1.5;
    const deckY = 4.6 + arch;
    return Math.max(ground, deckY);
  }
  // Wooden boat dock extending into the lake edge
  if (Math.abs(z - LANDMARKS.dock.z) < 2.2 && x >= LANDMARKS.dock.x - 4 && x <= LANDMARKS.dock.x + 12) {
    return Math.max(ground, WATER_LEVEL + 0.65);
  }
  return ground;
}

export function waterDepthAt(x: number, z: number): number {
  const h = groundHeightAt(x, z);
  const inRiver = z > -75 && z < 110 && Math.abs(x - riverCenterX(z)) < riverHalfWidth(z) + 5;
  const inLake = lakeFactor(x, z) > 0.05;
  if (!inRiver && !inLake) return 0;
  return Math.max(0, WATER_LEVEL - h);
}

export function isOnBridge(x: number, z: number): boolean {
  const brX = riverCenterX(LANDMARKS.bridge.z);
  return Math.abs(z - LANDMARKS.bridge.z) < 2.6 && Math.abs(x - brX) < 11.5;
}

export function isOnDock(x: number, z: number): boolean {
  return Math.abs(z - LANDMARKS.dock.z) < 2.2 && x >= LANDMARKS.dock.x - 4 && x <= LANDMARKS.dock.x + 12;
}

export function terrainSlopeAt(x: number, z: number): number {
  const eps = 0.8;
  const hx = groundHeightAt(x + eps, z) - groundHeightAt(x - eps, z);
  const hz = groundHeightAt(x, z + eps) - groundHeightAt(x, z - eps);
  return Math.hypot(hx, hz) / (2 * eps);
}

export function isClimbableAt(x: number, z: number): boolean {
  const slope = terrainSlopeAt(x, z);
  const h = groundHeightAt(x, z);
  return slope > 0.65 && h > 5.5;
}

export function riverFlowAt(x: number, z: number): { vx: number; vz: number } {
  if (waterDepthAt(x, z) <= 0.15) return { vx: 0, vz: 0 };
  if (lakeFactor(x, z) > 0.35) {
    return { vx: 0.12, vz: 0.18 };
  }
  const rx = riverCenterX(z);
  const rxNext = riverCenterX(z + 2);
  const strength = z < -55 ? 2.4 : 1.1;
  const dx = (rxNext - rx) * 0.5;
  const dz = 1;
  const len = Math.hypot(dx, dz) || 1;
  return { vx: (dx / len) * strength, vz: (dz / len) * strength };
}

export type SurfaceType = 'grass' | 'sand' | 'mud' | 'rock' | 'snow' | 'water' | 'wood';

export function getSurfaceType(x: number, z: number, season: SeasonType): SurfaceType {
  if (isOnBridge(x, z) || isOnDock(x, z)) return 'wood';
  const depth = waterDepthAt(x, z);
  if (depth > 0.25) return 'water';
  const h = groundHeightAt(x, z);
  if (h < WATER_LEVEL + 0.9 && (lakeFactor(x, z) > 0.01 || Math.abs(x - riverCenterX(z)) < riverHalfWidth(z) + 5)) {
    return 'sand';
  }
  if (season === 'winter' && h > 2.5) return 'snow';
  if (h > 22) return 'snow';
  if (terrainSlopeAt(x, z) > 0.62 || h > 15) return 'rock';
  if (Math.hypot(x + 4, z - 16) < 12) return 'mud';
  return 'grass';
}

export function isNearCave(x: number, z: number): boolean {
  return Math.hypot(x - LANDMARKS.caveEntrance.x, z - LANDMARKS.caveEntrance.z) < 11;
}

export function clampWorldPos(x: number, z: number): { x: number; z: number } {
  const maxR = 305;
  const d = Math.hypot(x, z);
  if (d <= maxR) return { x, z };
  return { x: (x / d) * maxR, z: (z / d) * maxR };
}
