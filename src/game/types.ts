import type {
  BuildPieceType,
  ChatMessage,
  ClanInfo,
  CropType,
  FarmPlotState,
  FriendRequest,
  HiredGuardState,
  ItemId,
  MarketListing,
  OutpostState,
  PersistedProfile,
  PlayerState,
  SeasonType,
  ServerStats,
  SharedWorldMeta,
  TradeRecord,
  WeatherType,
  WorldStructure,
} from '../../server/types';

export type Language = 'uz' | 'en';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type GamePhase = 'title' | 'playing' | 'paused';
export type CameraMode = 'third' | 'first';

export interface HotbarSlot {
  id: 'axe' | 'pickaxe' | 'spear' | 'rod' | 'build' | 'food';
  labelUz: string;
  labelEn: string;
}

export interface ContextPrompt {
  key: string;
  labelUz: string;
  labelEn: string;
  actionType:
    | 'chop'
    | 'mine'
    | 'farm'
    | 'harvest'
    | 'horse'
    | 'boat'
    | 'pet'
    | 'raid'
    | 'door'
    | 'lamp'
    | 'sleep'
    | 'sit'
    | 'upgrade'
    | 'climb'
    | 'pearl'
    | 'drink'
    | 'fish';
  targetId?: string;
}

export interface PhotoSettings {
  active: boolean;
  fov: number;
  exposure: number;
  contrast: number;
  saturation: number;
  vignette: number;
  recording: boolean;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  stamina: number;
  hunger: number;
  thirst: number;
  oxygen: number;
  inWater: boolean;
  underwater: boolean;
  climbing: boolean;
  ridingHorse: boolean;
  inBoat: boolean;
  fishingState: 'idle' | 'cast' | 'bite';
  x: number;
  y: number;
  z: number;
  yaw: number;
  hotbarIdx: number;
  activeBuild: BuildPieceType;
  buildMode: boolean;
  selectedCrop: CropType;
  prompt: ContextPrompt | null;
  toast: string | null;
  fps: number;
  pingMs: number;
  connected: boolean;
  inCave: boolean;
  nearSurface: string;
  horseStamina: number;
  hasPet: boolean;
  hasLantern: boolean;
  lanternOn: boolean;
  onlineCount: number;
  level: number;
  xpProgress: number;
  capturedBases: number;
}

export interface CallState {
  status: 'idle' | 'calling' | 'incoming' | 'connected';
  peerId: string | null;
  peerName: string | null;
  muted: boolean;
  speakerOn: boolean;
  error: string | null;
  startedAt: number;
}

export interface MultiplayerSnapshot {
  playerId: string;
  profile: PersistedProfile | null;
  meta: SharedWorldMeta;
  serverStats: ServerStats;
  players: PlayerState[];
  structures: WorldStructure[];
  farmPlots: FarmPlotState[];
  outposts: OutpostState[];
  hiredGuards: HiredGuardState[];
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
  unreadChats: number;
}

export interface GameSettings {
  lang: Language;
  quality: GraphicsQuality;
  cameraMode: CameraMode;
  sensitivity: number; // 0.4..2.0
  muted: boolean;
  voiceEnabled: boolean;
  voiceVolume: number; // 0..1
  pushToTalk: boolean;
}

export const ITEM_LABELS: Record<ItemId, { uz: string; en: string }> = {
  wood: { uz: 'Yog\'och', en: 'Wood' },
  plank: { uz: 'Taxta', en: 'Plank' },
  stone: { uz: 'Tosh', en: 'Stone' },
  iron: { uz: 'Temir', en: 'Iron' },
  crystal: { uz: 'Kristal', en: 'Crystal' },
  fiber: { uz: 'Tola', en: 'Fiber' },
  apple: { uz: 'Olma', en: 'Apple' },
  berry: { uz: 'Meva', en: 'Berry' },
  wheat: { uz: 'Bug\'doy', en: 'Wheat' },
  corn: { uz: 'Makkajo\'xori', en: 'Corn' },
  potato: { uz: 'Kartoshka', en: 'Potato' },
  carrot: { uz: 'Sabzi', en: 'Carrot' },
  tomato: { uz: 'Pomidor', en: 'Tomato' },
  pumpkin: { uz: 'Qovoq', en: 'Pumpkin' },
  raw_fish: { uz: 'Xom baliq', en: 'Raw Fish' },
  cooked_fish: { uz: 'Pishgan baliq', en: 'Cooked Fish' },
  raw_meat: { uz: 'Xom go\'sht', en: 'Raw Meat' },
  cooked_meat: { uz: 'Pishgan go\'sht', en: 'Cooked Meat' },
  water_bottle: { uz: 'Suv shishasi', en: 'Water Bottle' },
  fertilizer: { uz: 'O\'g\'it', en: 'Fertilizer' },
  seed_wheat: { uz: 'Bug\'doy urug\'i', en: 'Wheat Seed' },
  seed_corn: { uz: 'Jo\'xori urug\'i', en: 'Corn Seed' },
  seed_potato: { uz: 'Kartoshka urug\'i', en: 'Potato Seed' },
  seed_carrot: { uz: 'Sabzi urug\'i', en: 'Carrot Seed' },
  seed_tomato: { uz: 'Pomidor urug\'i', en: 'Tomato Seed' },
  seed_pumpkin: { uz: 'Qovoq urug\'i', en: 'Pumpkin Seed' },
  seed_apple: { uz: 'Olma ko\'chati', en: 'Apple Sapling' },
  rope: { uz: 'Arqon', en: 'Rope' },
  saddle: { uz: 'Egar', en: 'Saddle' },
  boat_kit: { uz: 'Yog\'och qayiq', en: 'Boat Kit' },
  fishing_rod: { uz: 'Qarmoq', en: 'Fishing Rod' },
  spear: { uz: 'Nayza', en: 'Spear' },
  torch: { uz: 'Mashala', en: 'Torch' },
  lantern: { uz: 'Qo\'l chirog\'i', en: 'Hand Lantern' },
  medkit: { uz: 'Dorixona', en: 'Medkit' },
};

export const SEASON_LABELS: Record<SeasonType, { uz: string; en: string }> = {
  spring: { uz: 'Bahor', en: 'Spring' },
  summer: { uz: 'Yoz', en: 'Summer' },
  autumn: { uz: 'Kuz', en: 'Autumn' },
  winter: { uz: 'Qish', en: 'Winter' },
};

export const WEATHER_LABELS: Record<WeatherType, { uz: string; en: string }> = {
  clear: { uz: 'Ochiq', en: 'Clear' },
  cloudy: { uz: 'Bulutli', en: 'Cloudy' },
  rain: { uz: 'Yomg\'ir', en: 'Rain' },
  storm: { uz: 'Bo\'ron', en: 'Storm' },
  fog: { uz: 'Tuman', en: 'Fog' },
  snow: { uz: 'Qor', en: 'Snow' },
};

export const HOTBAR_SLOTS: HotbarSlot[] = [
  { id: 'axe', labelUz: 'Bolta', labelEn: 'Axe' },
  { id: 'pickaxe', labelUz: 'Kirka', labelEn: 'Pickaxe' },
  { id: 'spear', labelUz: 'Nayza', labelEn: 'Spear' },
  { id: 'rod', labelUz: 'Qarmoq', labelEn: 'Rod' },
  { id: 'build', labelUz: 'Qurish', labelEn: 'Build' },
  { id: 'food', labelUz: 'Ovqat', labelEn: 'Food' },
];

export const EMOTE_LIST: Array<{ id: string; uz: string; en: string }> = [
  { id: 'wave', uz: 'Salom', en: 'Wave' },
  { id: 'dance', uz: 'Raqs', en: 'Dance' },
  { id: 'sit', uz: 'O\'tirish', en: 'Sit' },
  { id: 'laugh', uz: 'Kulish', en: 'Laugh' },
  { id: 'clap', uz: 'Qarsak', en: 'Clap' },
  { id: 'point', uz: 'Ko\'rsatish', en: 'Point' },
  { id: 'celebrate', uz: 'Bayram', en: 'Celebrate' },
  { id: 'sleep', uz: 'Uxlash', en: 'Sleep' },
  { id: 'thumbs_up', uz: 'Zo\'r!', en: 'Thumbs Up' },
  { id: 'greeting', uz: 'Tazim', en: 'Greeting' },
];
