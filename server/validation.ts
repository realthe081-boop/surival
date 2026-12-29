import type {
  BuildPieceType,
  CropType,
  ItemId,
  MarketListing,
  OutpostState,
  PersistedProfile,
  QuestProgress,
  WeatherType,
  WorldStructure,
} from './types';

export const MAX_SERVER_CAPACITY = 100;
export const WORLD_HALF_SIZE = 340;
export const GUARD_PRICE = 120;
export const SOLDIER_PRICE = 90;

export const ITEM_RARITY: Record<ItemId, 'common' | 'rare' | 'epic'> = {
  wood: 'common',
  plank: 'common',
  stone: 'common',
  iron: 'rare',
  crystal: 'epic',
  fiber: 'common',
  apple: 'common',
  berry: 'common',
  wheat: 'common',
  corn: 'common',
  potato: 'common',
  carrot: 'common',
  tomato: 'common',
  pumpkin: 'rare',
  raw_fish: 'common',
  cooked_fish: 'rare',
  raw_meat: 'common',
  cooked_meat: 'rare',
  water_bottle: 'common',
  fertilizer: 'common',
  seed_wheat: 'common',
  seed_corn: 'common',
  seed_potato: 'common',
  seed_carrot: 'common',
  seed_tomato: 'common',
  seed_pumpkin: 'rare',
  seed_apple: 'rare',
  rope: 'common',
  saddle: 'epic',
  boat_kit: 'epic',
  fishing_rod: 'rare',
  spear: 'rare',
  torch: 'common',
  lantern: 'rare',
  medkit: 'rare',
};

export interface CraftingRecipe {
  id: string;
  output: ItemId;
  qty: number;
  cost: Partial<Record<ItemId, number>>;
  nameUz: string;
  nameEn: string;
}

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  { id: 'plank', output: 'plank', qty: 4, cost: { wood: 2 }, nameUz: 'Taxta', nameEn: 'Plank' },
  { id: 'rope', output: 'rope', qty: 2, cost: { fiber: 4 }, nameUz: 'Arqon', nameEn: 'Rope' },
  { id: 'torch', output: 'torch', qty: 2, cost: { wood: 1, fiber: 2 }, nameUz: 'Mashala', nameEn: 'Torch' },
  { id: 'lantern', output: 'lantern', qty: 1, cost: { wood: 2, iron: 1, fiber: 2 }, nameUz: 'Qo\'l chirog\'i', nameEn: 'Hand Lantern' },
  { id: 'spear', output: 'spear', qty: 1, cost: { wood: 3, stone: 2, fiber: 2 }, nameUz: 'Nayza', nameEn: 'Spear' },
  { id: 'fishing_rod', output: 'fishing_rod', qty: 1, cost: { wood: 3, rope: 2 }, nameUz: 'Qarmoq', nameEn: 'Fishing Rod' },
  { id: 'cooked_fish', output: 'cooked_fish', qty: 1, cost: { raw_fish: 1, wood: 1 }, nameUz: 'Pishgan baliq', nameEn: 'Cooked Fish' },
  { id: 'cooked_meat', output: 'cooked_meat', qty: 1, cost: { raw_meat: 1, wood: 1 }, nameUz: 'Pishgan go\'sht', nameEn: 'Cooked Meat' },
  { id: 'fertilizer', output: 'fertilizer', qty: 2, cost: { fiber: 3, berry: 1 }, nameUz: 'O\'g\'it', nameEn: 'Fertilizer' },
  { id: 'medkit', output: 'medkit', qty: 1, cost: { fiber: 4, berry: 3 }, nameUz: 'Dorixona', nameEn: 'Medkit' },
  { id: 'saddle', output: 'saddle', qty: 1, cost: { wood: 4, rope: 3, iron: 2 }, nameUz: 'Egar', nameEn: 'Saddle' },
  { id: 'boat_kit', output: 'boat_kit', qty: 1, cost: { plank: 10, rope: 4 }, nameUz: 'Yog\'och qayiq', nameEn: 'Wooden Boat' },
];

export interface BuildSpec {
  type: BuildPieceType;
  cost: Partial<Record<ItemId, number>>;
  maxHp: number;
  upgradeCost?: Partial<Record<ItemId, number>>;
  nameUz: string;
  nameEn: string;
}

export const BUILD_SPECS: Record<BuildPieceType, BuildSpec> = {
  floor: { type: 'floor', cost: { wood: 3 }, maxHp: 140, upgradeCost: { stone: 4 }, nameUz: 'Pol', nameEn: 'Floor' },
  wood_wall: { type: 'wood_wall', cost: { wood: 4 }, maxHp: 160, upgradeCost: { stone: 5 }, nameUz: 'Yog\'och devor', nameEn: 'Wood Wall' },
  stone_wall: { type: 'stone_wall', cost: { stone: 6 }, maxHp: 320, upgradeCost: { iron: 4 }, nameUz: 'Tosh devor', nameEn: 'Stone Wall' },
  door: { type: 'door', cost: { wood: 4, fiber: 2 }, maxHp: 150, upgradeCost: { iron: 3 }, nameUz: 'Eshik', nameEn: 'Door' },
  roof: { type: 'roof', cost: { wood: 4, fiber: 2 }, maxHp: 150, upgradeCost: { stone: 4 }, nameUz: 'Tom', nameEn: 'Roof' },
  campfire: { type: 'campfire', cost: { wood: 4, stone: 3 }, maxHp: 120, nameUz: 'Gulxan', nameEn: 'Campfire' },
  storage: { type: 'storage', cost: { wood: 6, iron: 1 }, maxHp: 200, nameUz: 'Sandiq', nameEn: 'Storage Box' },
  guard_post: { type: 'guard_post', cost: { wood: 8, stone: 6, iron: 2 }, maxHp: 360, upgradeCost: { iron: 5, crystal: 1 }, nameUz: 'Kuzatuv minorasi', nameEn: 'Watchtower' },
  farm_plot: { type: 'farm_plot', cost: { wood: 2, fiber: 2 }, maxHp: 100, nameUz: 'Ekin yeri', nameEn: 'Farm Plot' },
  fence: { type: 'fence', cost: { wood: 2 }, maxHp: 90, nameUz: 'To\'siq', nameEn: 'Fence' },
  bed: { type: 'bed', cost: { wood: 5, fiber: 4 }, maxHp: 120, nameUz: 'Karavot', nameEn: 'Bed' },
  chair: { type: 'chair', cost: { wood: 3 }, maxHp: 80, nameUz: 'Stul', nameEn: 'Chair' },
  table: { type: 'table', cost: { wood: 4 }, maxHp: 100, nameUz: 'Stol', nameEn: 'Table' },
  lamp: { type: 'lamp', cost: { wood: 2, iron: 1, crystal: 1 }, maxHp: 80, nameUz: 'Chiroq', nameEn: 'Lamp' },
  spikes: { type: 'spikes', cost: { wood: 3, stone: 1 }, maxHp: 140, upgradeCost: { iron: 2 }, nameUz: 'Tikanli to\'siq', nameEn: 'Spike Trap' },
};

export const CROP_SPECS: Record<
  CropType,
  { seed: ItemId; growSeconds: number; yieldQty: number; nameUz: string; nameEn: string }
> = {
  wheat: { seed: 'seed_wheat', growSeconds: 32, yieldQty: 3, nameUz: 'Bug\'doy', nameEn: 'Wheat' },
  corn: { seed: 'seed_corn', growSeconds: 42, yieldQty: 2, nameUz: 'Makkajo\'xori', nameEn: 'Corn' },
  potato: { seed: 'seed_potato', growSeconds: 36, yieldQty: 3, nameUz: 'Kartoshka', nameEn: 'Potato' },
  carrot: { seed: 'seed_carrot', growSeconds: 28, yieldQty: 3, nameUz: 'Sabzi', nameEn: 'Carrot' },
  tomato: { seed: 'seed_tomato', growSeconds: 38, yieldQty: 3, nameUz: 'Pomidor', nameEn: 'Tomato' },
  pumpkin: { seed: 'seed_pumpkin', growSeconds: 50, yieldQty: 2, nameUz: 'Qovoq', nameEn: 'Pumpkin' },
  apple: { seed: 'seed_apple', growSeconds: 60, yieldQty: 4, nameUz: 'Olma daraxti', nameEn: 'Apple Tree' },
};

export const QUEST_TEMPLATES: Omit<QuestProgress, 'progress' | 'claimed'>[] = [
  {
    id: 'q_chop_5',
    titleUz: 'O\'rmonchi',
    titleEn: 'Lumberjack',
    descUz: '5 ta daraxt choping va yog\'och yig\'ing',
    descEn: 'Chop 5 trees and gather timber',
    type: 'chop',
    target: 5,
    rewardCoins: 80,
    rewardItem: 'seed_wheat',
    rewardQty: 4,
  },
  {
    id: 'q_mine_4',
    titleUz: 'Tog\' konchisi',
    titleEn: 'Mountain Miner',
    descUz: '4 ta tosh yoki kristal qazib oling',
    descEn: 'Mine 4 rocks or cave crystals',
    type: 'mine',
    target: 4,
    rewardCoins: 110,
    rewardItem: 'iron',
    rewardQty: 4,
  },
  {
    id: 'q_build_3',
    titleUz: 'Usta quruvchi',
    titleEn: 'Master Builder',
    descUz: 'Baza uchun 3 ta inshoot quring',
    descEn: 'Build 3 base structures',
    type: 'build',
    target: 3,
    rewardCoins: 140,
    rewardItem: 'stone',
    rewardQty: 12,
  },
  {
    id: 'q_harvest_2',
    titleUz: 'Dehqon',
    titleEn: 'Green Thumb',
    descUz: '2 ta ekin hosilini yig\'ib oling',
    descEn: 'Harvest 2 farm crops',
    type: 'harvest',
    target: 2,
    rewardCoins: 95,
    rewardItem: 'fertilizer',
    rewardQty: 3,
  },
  {
    id: 'q_fish_2',
    titleUz: 'Baliqchi',
    titleEn: 'River Angler',
    descUz: 'Daryodan 2 ta baliq tuting',
    descEn: 'Catch 2 fish from the river',
    type: 'fish',
    target: 2,
    rewardCoins: 100,
    rewardItem: 'cooked_fish',
    rewardQty: 2,
  },
  {
    id: 'q_raid_1',
    titleUz: 'Qal\'a zabtkori',
    titleEn: 'Base Raider',
    descUz: '1 ta raqib bazasini egallab oling',
    descEn: 'Capture 1 rival outpost',
    type: 'raid',
    target: 1,
    rewardCoins: 250,
    rewardItem: 'crystal',
    rewardQty: 3,
  },
];

export function canAfford(
  inventory: Partial<Record<ItemId, number>>,
  cost: Partial<Record<ItemId, number>>,
): boolean {
  for (const [k, v] of Object.entries(cost)) {
    const need = v ?? 0;
    if ((inventory[k as ItemId] ?? 0) < need) return false;
  }
  return true;
}

export function deductCost(
  inventory: Partial<Record<ItemId, number>>,
  cost: Partial<Record<ItemId, number>>,
): boolean {
  if (!canAfford(inventory, cost)) return false;
  for (const [k, v] of Object.entries(cost)) {
    const item = k as ItemId;
    inventory[item] = Math.max(0, (inventory[item] ?? 0) - (v ?? 0));
  }
  return true;
}

export function addItem(
  inventory: Partial<Record<ItemId, number>>,
  itemId: ItemId,
  qty: number,
): void {
  if (!Number.isFinite(qty) || qty <= 0) return;
  inventory[itemId] = (inventory[itemId] ?? 0) + Math.floor(qty);
}

export function computeCropStage(
  crop: CropType | null,
  plantedAt: number,
  now: number,
  waterLevel: number,
  fertilized: boolean,
  weather: WeatherType,
): 0 | 1 | 2 | 3 | 4 | 5 {
  if (!crop) return 0;
  const spec = CROP_SPECS[crop];
  if (!spec) return 0;
  const elapsedSec = Math.max(0, (now - plantedAt) / 1000);
  const rainBoost = weather === 'rain' || weather === 'storm' ? 1.35 : 1.0;
  const waterFactor = waterLevel >= 20 ? 1.0 : 0.45;
  const fertBoost = fertilized ? 1.5 : 1.0;
  const ratio = (elapsedSec * rainBoost * waterFactor * fertBoost) / spec.growSeconds;
  if (ratio >= 1) return 5;
  if (ratio >= 0.72) return 4;
  if (ratio >= 0.45) return 3;
  if (ratio >= 0.2) return 2;
  return 1;
}

export function validateStructurePlacement(
  x: number,
  y: number,
  z: number,
  type: BuildPieceType,
  existing: WorldStructure[],
): { ok: boolean; reason?: string } {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    return { ok: false, reason: 'Invalid coordinates' };
  }
  if (Math.abs(x) > WORLD_HALF_SIZE - 10 || Math.abs(z) > WORLD_HALF_SIZE - 10) {
    return { ok: false, reason: 'Out of world bounds' };
  }
  if (!BUILD_SPECS[type]) {
    return { ok: false, reason: 'Unknown build piece' };
  }
  const minDist = type === 'floor' || type === 'farm_plot' ? 1.5 : 1.1;
  for (const s of existing) {
    if (s.type !== type) continue;
    const dx = s.x - x;
    const dy = s.y - y;
    const dz = s.z - z;
    if (dx * dx + dz * dz < minDist * minDist && Math.abs(dy) < 1.2) {
      return { ok: false, reason: 'Overlaps existing structure' };
    }
  }
  return { ok: true };
}

export function validateMarketPurchase(
  buyer: PersistedProfile,
  seller: PersistedProfile | undefined,
  listing: MarketListing | undefined,
): { ok: boolean; reason?: string } {
  if (!listing) return { ok: false, reason: 'Listing not found' };
  if (listing.sellerId === buyer.id) return { ok: false, reason: 'Cannot buy own listing' };
  if (!Number.isInteger(listing.price) || listing.price <= 0) {
    return { ok: false, reason: 'Invalid price' };
  }
  if (!Number.isInteger(listing.qty) || listing.qty <= 0) {
    return { ok: false, reason: 'Invalid quantity' };
  }
  if (buyer.coins < listing.price) {
    return { ok: false, reason: 'Insufficient coins' };
  }
  if (!seller) {
    // Allow purchases even if seller offline profile was cleaned, as item is already escrowed.
    return { ok: true };
  }
  return { ok: true };
}

export function applyOutpostRaidHit(
  outpost: OutpostState,
  attackerId: string,
  attackerName: string,
  attackerClanId: string | null,
  damage: number,
): { captured: boolean; changed: boolean } {
  if (damage <= 0) return { captured: false, changed: false };
  if (outpost.ownerId === attackerId) return { captured: false, changed: false };
  if (attackerClanId && outpost.clanId === attackerClanId) {
    return { captured: false, changed: false };
  }
  outpost.hp = Math.max(0, outpost.hp - damage);
  outpost.capturingBy = attackerName;
  outpost.captureProgress = Math.min(100, Math.round(((outpost.maxHp - outpost.hp) / outpost.maxHp) * 100));
  if (outpost.hp <= 0) {
    outpost.ownerId = attackerId;
    outpost.ownerName = attackerName;
    outpost.clanId = attackerClanId;
    outpost.hp = outpost.maxHp;
    outpost.captureProgress = 100;
    outpost.guardsAlive = 2;
    return { captured: true, changed: true };
  }
  return { captured: false, changed: true };
}

export function computeQuestProgressList(profile: PersistedProfile): QuestProgress[] {
  return QUEST_TEMPLATES.map((t) => {
    let val = 0;
    switch (t.type) {
      case 'chop':
        val = profile.stats.treesChopped;
        break;
      case 'mine':
        val = profile.stats.rocksMined;
        break;
      case 'build':
        val = profile.stats.structuresBuilt;
        break;
      case 'harvest':
        val = profile.stats.cropsHarvested;
        break;
      case 'fish':
        val = profile.stats.fishCaught;
        break;
      case 'raid':
        val = profile.stats.basesCaptured;
        break;
      default:
        val = 0;
    }
    return {
      ...t,
      progress: Math.min(t.target, val),
      claimed: profile.claimedQuests.includes(t.id),
    };
  });
}

export function createStarterProfile(id: string, name: string): PersistedProfile {
  const palette = ['#e8834a', '#3aa1d8', '#68b86a', '#d9a441', '#c7688c', '#4db8a7'];
  const hash = Array.from(id).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return {
    id,
    name: name.slice(0, 18) || `O'yinchi ${id.slice(-4)}`,
    color: palette[hash % palette.length],
    coins: 0,
    inventory: {},
    friendIds: [],
    clanId: null,
    petType: null,
    petName: null,
    questStats: {},
    claimedQuests: [],
    hiredGuards: 0,
    xp: 0,
    level: 1,
    upgrades: { strength: 0, armor: 0, speed: 0 },
    armyStance: 'follow',
    stats: {
      treesChopped: 0,
      rocksMined: 0,
      structuresBuilt: 0,
      cropsHarvested: 0,
      fishCaught: 0,
      basesCaptured: 0,
    },
    lastX: 0,
    lastY: 6,
    lastZ: 18,
    lastSeen: Date.now(),
    shareLocation: true,
  };
}

export function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}
