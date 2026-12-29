import fs from 'fs';
import path from 'path';
import type { PersistedWorldData } from './types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'world-state.json');

export function createDefaultWorldData(): PersistedWorldData {
  return {
    version: 2,
    meta: {
      worldTimeHours: 10.5, // Bright golden-blue morning
      dayCount: 1,
      season: 'summer',
      weather: 'clear',
      windIntensity: 0.35,
      temperatureC: 24,
    },
    profiles: {},
    structures: [],
    farmPlots: [],
    hiredGuards: [],
    outposts: [
      {
        id: 'outpost_north',
        name: 'Shimoliy Qal\'a',
        x: 108,
        z: -84,
        ownerId: null,
        ownerName: null,
        clanId: null,
        hp: 400,
        maxHp: 400,
        captureProgress: 0,
        capturingBy: null,
        guardsAlive: 2,
      },
      {
        id: 'outpost_east',
        name: 'Daryo Qo\'rg\'oni',
        x: 138,
        z: 54,
        ownerId: null,
        ownerName: null,
        clanId: null,
        hp: 360,
        maxHp: 360,
        captureProgress: 0,
        capturingBy: null,
        guardsAlive: 2,
      },
      {
        id: 'outpost_west',
        name: 'O\'rmon Lagiri',
        x: -128,
        z: -64,
        ownerId: null,
        ownerName: null,
        clanId: null,
        hp: 450,
        maxHp: 450,
        captureProgress: 0,
        capturingBy: null,
        guardsAlive: 2,
      },
    ],
    depletions: [],
    chats: [
      {
        id: 'sys_welcome',
        channel: 'global',
        fromId: 'SERVER',
        fromName: 'GLOBAL SURVIVAL',
        text: 'Yagona global dunyoga xush kelibsiz! Do\'stlaringizni ID orqali qo\'shing, qo\'ng\'iroq qiling va birga baza quring.',
        ts: Date.now(),
      },
    ],
    friendRequests: [],
    clans: {},
    market: [
      {
        id: 'mkt_seed_1',
        sellerId: 'SERVER',
        sellerName: 'Qishloq Bozori',
        itemId: 'saddle',
        qty: 1,
        price: 160,
        rarity: 'epic',
        createdAt: Date.now(),
      },
      {
        id: 'mkt_seed_2',
        sellerId: 'SERVER',
        sellerName: 'Qishloq Bozori',
        itemId: 'seed_pumpkin',
        qty: 4,
        price: 35,
        rarity: 'rare',
        createdAt: Date.now(),
      },
      {
        id: 'mkt_seed_3',
        sellerId: 'SERVER',
        sellerName: 'Qishloq Bozori',
        itemId: 'boat_kit',
        qty: 1,
        price: 190,
        rarity: 'epic',
        createdAt: Date.now(),
      },
    ],
    tradeHistory: [],
  };
}

export function loadWorldData(): PersistedWorldData {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return createDefaultWorldData();
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedWorldData>;
    const defaults = createDefaultWorldData();
    if ((parsed.version ?? 1) < 2) {
      return defaults;
    }
    return {
      ...defaults,
      ...parsed,
      meta: { ...defaults.meta, ...(parsed.meta ?? {}) },
      profiles: parsed.profiles ?? {},
      structures: Array.isArray(parsed.structures) ? parsed.structures : defaults.structures,
      farmPlots: Array.isArray(parsed.farmPlots) ? parsed.farmPlots : defaults.farmPlots,
      outposts: Array.isArray(parsed.outposts) && parsed.outposts.length > 0 ? parsed.outposts : defaults.outposts,
      hiredGuards: Array.isArray(parsed.hiredGuards) ? parsed.hiredGuards : [],
      depletions: Array.isArray(parsed.depletions) ? parsed.depletions : [],
      chats: Array.isArray(parsed.chats) ? parsed.chats.slice(-120) : defaults.chats,
      friendRequests: Array.isArray(parsed.friendRequests) ? parsed.friendRequests : [],
      clans: parsed.clans ?? {},
      market: Array.isArray(parsed.market) ? parsed.market : defaults.market,
      tradeHistory: Array.isArray(parsed.tradeHistory) ? parsed.tradeHistory.slice(-60) : [],
    };
  } catch {
    return createDefaultWorldData();
  }
}

export function saveWorldData(data: PersistedWorldData): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf-8');
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.error('[persistence] Failed to save world data:', err);
  }
}
