export type SeasonType = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherType = 'clear' | 'rain' | 'storm' | 'fog' | 'snow' | 'cloudy';

export type CropType =
  | 'wheat'
  | 'corn'
  | 'potato'
  | 'carrot'
  | 'tomato'
  | 'pumpkin'
  | 'apple';

export type BuildPieceType =
  | 'floor'
  | 'wood_wall'
  | 'stone_wall'
  | 'door'
  | 'roof'
  | 'campfire'
  | 'storage'
  | 'guard_post'
  | 'farm_plot'
  | 'fence'
  | 'bed'
  | 'chair'
  | 'table'
  | 'lamp'
  | 'spikes';

export type EmoteType =
  | 'wave'
  | 'dance'
  | 'sit'
  | 'laugh'
  | 'clap'
  | 'point'
  | 'celebrate'
  | 'sleep'
  | 'thumbs_up'
  | 'greeting';

export type ItemId =
  | 'wood'
  | 'plank'
  | 'stone'
  | 'iron'
  | 'crystal'
  | 'fiber'
  | 'apple'
  | 'berry'
  | 'wheat'
  | 'corn'
  | 'potato'
  | 'carrot'
  | 'tomato'
  | 'pumpkin'
  | 'raw_fish'
  | 'cooked_fish'
  | 'raw_meat'
  | 'cooked_meat'
  | 'water_bottle'
  | 'fertilizer'
  | 'seed_wheat'
  | 'seed_corn'
  | 'seed_potato'
  | 'seed_carrot'
  | 'seed_tomato'
  | 'seed_pumpkin'
  | 'seed_apple'
  | 'rope'
  | 'saddle'
  | 'boat_kit'
  | 'fishing_rod'
  | 'spear'
  | 'torch'
  | 'lantern'
  | 'medkit';

export type PlayerActionAnim =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'crouch'
  | 'swim'
  | 'climb'
  | 'chop'
  | 'mine'
  | 'harvest'
  | 'eat'
  | 'ride'
  | 'boat'
  | 'fish'
  | 'attack'
  | EmoteType;

export interface PlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: PlayerActionAnim;
  hp: number;
  maxHp: number;
  coins: number;
  clanId: string | null;
  clanTag: string | null;
  color: string;
  online: boolean;
  speaking: boolean;
  voiceEnabled: boolean;
  mountedHorseId: string | null;
  inBoatId: string | null;
  petType: 'dog' | 'cat' | 'rabbit' | null;
  petName: string | null;
  lastSeen: number;
  shareLocation: boolean;
}

export interface WorldStructure {
  id: string;
  type: BuildPieceType;
  x: number;
  y: number;
  z: number;
  rotY: number;
  tier: 1 | 2 | 3; // 1=wood, 2=stone, 3=reinforced
  hp: number;
  maxHp: number;
  ownerId: string;
  ownerName: string;
  clanId: string | null;
  lightOn?: boolean;
  doorOpen?: boolean;
  createdAt: number;
}

export type SoldierStance = 'guard' | 'follow' | 'attack';

export interface HiredGuardState {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerClanId?: string | null;
  role?: 'guard' | 'soldier';
  stance?: SoldierStance;
  x: number;
  z: number;
  createdAt: number;
}

export interface FarmPlotState {
  id: string;
  x: number;
  y: number;
  z: number;
  ownerId: string;
  crop: CropType | null;
  plantedAt: number;
  waterLevel: number; // 0..100
  fertilized: boolean;
  stage: 0 | 1 | 2 | 3 | 4 | 5; // 0=empty, 5=ready
}

export interface OutpostState {
  id: string;
  name: string;
  x: number;
  z: number;
  ownerId: string | null;
  ownerName: string | null;
  clanId: string | null;
  hp: number;
  maxHp: number;
  captureProgress: number; // 0..100
  capturingBy: string | null;
  guardsAlive: number;
}

export interface ResourceDepletion {
  id: string;
  respawnAt: number;
}

export interface ChatMessage {
  id: string;
  channel: 'global' | 'clan' | 'private';
  fromId: string;
  fromName: string;
  toId?: string; // playerId for private, clanId for clan
  text: string;
  ts: number;
}

export interface FriendRequest {
  id: string;
  fromId: string;
  fromName: string;
  toId: string;
  status: 'pending' | 'accepted' | 'rejected';
  ts: number;
}

export interface ClanInfo {
  id: string;
  name: string;
  tag: string;
  description: string;
  leaderId: string;
  memberIds: string[];
  adminIds: string[];
  capturedBases: number;
  createdAt: number;
}

export interface MarketListing {
  id: string;
  sellerId: string;
  sellerName: string;
  itemId: ItemId;
  qty: number;
  price: number;
  rarity: 'common' | 'rare' | 'epic';
  createdAt: number;
}

export interface TradeRecord {
  id: string;
  itemId: ItemId;
  qty: number;
  price: number;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  ts: number;
}

export interface QuestProgress {
  id: string;
  titleUz: string;
  titleEn: string;
  descUz: string;
  descEn: string;
  type: 'chop' | 'mine' | 'build' | 'harvest' | 'fish' | 'raid' | 'explore';
  progress: number;
  target: number;
  rewardCoins: number;
  rewardItem?: ItemId;
  rewardQty?: number;
  claimed: boolean;
}

export interface SharedWorldMeta {
  worldTimeHours: number; // 0..24
  dayCount: number;
  season: SeasonType;
  weather: WeatherType;
  windIntensity: number; // 0..1
  temperatureC: number;
}

export interface ServerStats {
  onlineCount: number;
  maxCapacity: number;
  nearbyCount: number;
  friendsOnline: number;
  serverName: string;
}

export interface PersistedProfile {
  id: string;
  name: string;
  color: string;
  coins: number;
  inventory: Partial<Record<ItemId, number>>;
  friendIds: string[];
  clanId: string | null;
  petType: 'dog' | 'cat' | 'rabbit' | null;
  petName: string | null;
  questStats: Record<string, number>;
  claimedQuests: string[];
  stats: {
    treesChopped: number;
    rocksMined: number;
    structuresBuilt: number;
    cropsHarvested: number;
    fishCaught: number;
    basesCaptured: number;
  };
  hiredGuards?: number;
  xp?: number;
  level?: number;
  upgrades?: {
    strength: number;
    armor: number;
    speed: number;
  };
  armyStance?: SoldierStance;
  lastX: number;
  lastY: number;
  lastZ: number;
  lastSeen: number;
  shareLocation: boolean;
}

export interface PersistedWorldData {
  version: number;
  meta: SharedWorldMeta;
  profiles: Record<string, PersistedProfile>;
  structures: WorldStructure[];
  farmPlots: FarmPlotState[];
  outposts: OutpostState[];
  hiredGuards?: HiredGuardState[];
  depletions: ResourceDepletion[];
  chats: ChatMessage[];
  friendRequests: FriendRequest[];
  clans: Record<string, ClanInfo>;
  market: MarketListing[];
  tradeHistory: TradeRecord[];
}

export type ServerToClientMsg =
  | {
      type: 'welcome';
      playerId: string;
      profile: PersistedProfile;
      meta: SharedWorldMeta;
      players: PlayerState[];
      structures: WorldStructure[];
      farmPlots: FarmPlotState[];
      outposts: OutpostState[];
      hiredGuards: HiredGuardState[];
      depletions: ResourceDepletion[];
      chats: ChatMessage[];
      friendRequests: FriendRequest[];
      clans: ClanInfo[];
      market: MarketListing[];
      tradeHistory: TradeRecord[];
      allProfiles: Array<{
        id: string;
        name: string;
        color: string;
        online: boolean;
        clanId: string | null;
        stats: PersistedProfile['stats'];
        x: number;
        z: number;
        shareLocation: boolean;
      }>;
      serverStats: ServerStats;
    }
  | { type: 'pong'; clientTs: number; serverTs: number }
  | { type: 'stats'; serverStats: ServerStats }
  | { type: 'meta'; meta: SharedWorldMeta }
  | { type: 'player:join'; player: PlayerState }
  | { type: 'player:update'; player: PlayerState }
  | { type: 'player:leave'; playerId: string }
  | { type: 'inventory:sync'; inventory: Partial<Record<ItemId, number>>; coins: number }
  | { type: 'profile:sync'; profile: PersistedProfile }
  | { type: 'structure:add'; structure: WorldStructure }
  | { type: 'structure:update'; structure: WorldStructure }
  | { type: 'structure:remove'; id: string }
  | { type: 'farm:update'; plot: FarmPlotState }
  | { type: 'farm:remove'; id: string }
  | { type: 'outpost:update'; outpost: OutpostState }
  | { type: 'guard:add'; guard: HiredGuardState }
  | { type: 'army:sync'; ownerId: string; stance: SoldierStance }
  | { type: 'resource:deplete'; depletion: ResourceDepletion }
  | { type: 'resource:respawn'; id: string }
  | { type: 'chat:new'; message: ChatMessage }
  | { type: 'friend:request'; request: FriendRequest }
  | { type: 'friend:updated'; friendIds: string[]; requests: FriendRequest[] }
  | { type: 'clan:update'; clan: ClanInfo }
  | { type: 'market:sync'; market: MarketListing[]; tradeHistory: TradeRecord[] }
  | { type: 'notice'; level: 'info' | 'success' | 'error'; text: string }
  | {
      type: 'webrtc:signal';
      fromId: string;
      fromName: string;
      signalType: 'call-offer' | 'call-answer' | 'call-reject' | 'call-end' | 'ice' | 'voice-offer' | 'voice-answer' | 'voice-ice';
      payload?: unknown;
    };
