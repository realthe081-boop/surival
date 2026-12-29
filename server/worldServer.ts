import type { Server as HttpServer } from 'http';
import crypto from 'crypto';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  BuildPieceType,
  ChatMessage,
  ClanInfo,
  CropType,
  ItemId,
  MarketListing,
  PersistedProfile,
  PersistedWorldData,
  PlayerActionAnim,
  PlayerState,
  SeasonType,
  ServerStats,
  ServerToClientMsg,
  WeatherType,
} from './types';
import { loadWorldData, saveWorldData } from './persistence';
import {
  addItem,
  applyOutpostRaidHit,
  BUILD_SPECS,
  computeCropStage,
  CRAFTING_RECIPES,
  createStarterProfile,
  CROP_SPECS,
  deductCost,
  GUARD_PRICE,
  ITEM_RARITY,
  MAX_SERVER_CAPACITY,
  QUEST_TEMPLATES,
  sanitizeText,
  SOLDIER_PRICE,
  validateMarketPurchase,
  validateStructurePlacement,
  WORLD_HALF_SIZE,
} from './validation';
import {
  computeLevelFromXp,
  computePlayerStats,
  getUpgradeCost,
  MAX_UPGRADE_LEVEL,
  type UpgradeStat,
} from '../src/game/progression';

interface ConnectedClient {
  ws: WebSocket;
  playerId: string;
  lastMoveTs: number;
  lastMsgTs: number;
  alive: boolean;
}

export class GlobalWorldServer {
  private wss: WebSocketServer;
  private data: PersistedWorldData;
  private clients = new Map<string, ConnectedClient>();
  private players = new Map<string, PlayerState>();
  private saveTimer: NodeJS.Timeout;
  private tickTimer: NodeJS.Timeout;
  private pingTimer: NodeJS.Timeout;
  private dirty = false;
  private weatherTick = 0;

  constructor(server: HttpServer) {
    this.data = loadWorldData();
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws) => this.handleConnection(ws));

    // Periodic authoritative world tick (time, crop growth, resource respawn, weather)
    this.tickTimer = setInterval(() => this.worldTick(), 1000);

    // Save state atomically every 12 seconds when changed
    this.saveTimer = setInterval(() => {
      if (this.dirty) {
        this.dirty = false;
        saveWorldData(this.data);
      }
    }, 12_000);

    // Heartbeat to prune dead sockets accurately (zero ghost players!)
    this.pingTimer = setInterval(() => {
      for (const [playerId, client] of this.clients.entries()) {
        if (!client.alive) {
          client.ws.terminate();
          this.handleDisconnect(playerId, client.ws);
          continue;
        }
        client.alive = false;
        try {
          client.ws.ping();
        } catch {
          this.handleDisconnect(playerId, client.ws);
        }
      }
    }, 15_000);
  }

  public getPublicHealth() {
    return {
      ok: true,
      serverName: 'GLOBAL SURVIVAL',
      onlineCount: this.clients.size,
      maxCapacity: MAX_SERVER_CAPACITY,
      structures: this.data.structures.length,
      farmPlots: this.data.farmPlots.length,
      season: this.data.meta.season,
      weather: this.data.meta.weather,
      worldTimeHours: Number(this.data.meta.worldTimeHours.toFixed(2)),
    };
  }

  public dispose() {
    clearInterval(this.tickTimer);
    clearInterval(this.saveTimer);
    clearInterval(this.pingTimer);
    saveWorldData(this.data);
    this.wss.close();
  }

  private markDirty() {
    this.dirty = true;
  }

  private send(ws: WebSocket, msg: ServerToClientMsg) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private broadcast(msg: ServerToClientMsg, excludeId?: string) {
    const raw = JSON.stringify(msg);
    for (const [id, client] of this.clients.entries()) {
      if (id === excludeId) continue;
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(raw);
      }
    }
  }

  private computeStatsFor(playerId: string): ServerStats {
    const me = this.players.get(playerId);
    const profile = this.data.profiles[playerId];
    let nearbyCount = 0;
    let friendsOnline = 0;
    if (me) {
      for (const [id, p] of this.players.entries()) {
        if (id === playerId) continue;
        const dx = p.x - me.x;
        const dz = p.z - me.z;
        if (dx * dx + dz * dz <= 90 * 90) nearbyCount++;
      }
    }
    if (profile) {
      for (const fid of profile.friendIds) {
        if (this.clients.has(fid)) friendsOnline++;
      }
    }
    return {
      onlineCount: this.clients.size,
      maxCapacity: MAX_SERVER_CAPACITY,
      nearbyCount,
      friendsOnline,
      serverName: 'GLOBAL SURVIVAL',
    };
  }

  private broadcastStats() {
    for (const [playerId, client] of this.clients.entries()) {
      this.send(client.ws, {
        type: 'stats',
        serverStats: this.computeStatsFor(playerId),
      });
    }
  }

  private buildAllProfilesList() {
    return Object.values(this.data.profiles).map((pr) => {
      const live = this.players.get(pr.id);
      return {
        id: pr.id,
        name: pr.name,
        color: pr.color,
        online: this.clients.has(pr.id),
        clanId: pr.clanId,
        stats: pr.stats,
        x: live ? live.x : pr.lastX,
        z: live ? live.z : pr.lastZ,
        shareLocation: pr.shareLocation,
      };
    });
  }

  private worldTick() {
    const now = Date.now();
    // Advance world clock gently: 1 full 24h cycle every ~24 minutes
    this.data.meta.worldTimeHours += 24 / (24 * 60);
    if (this.data.meta.worldTimeHours >= 24) {
      this.data.meta.worldTimeHours -= 24;
      this.data.meta.dayCount += 1;
      // Rotate seasons every 3 in-game days
      const seasons: SeasonType[] = ['spring', 'summer', 'autumn', 'winter'];
      this.data.meta.season = seasons[Math.floor((this.data.meta.dayCount - 1) / 3) % 4];
    }

    // Weather shifts occasionally
    this.weatherTick++;
    if (this.weatherTick >= 150) {
      this.weatherTick = 0;
      const season = this.data.meta.season;
      const pool: WeatherType[] =
        season === 'winter'
          ? ['clear', 'cloudy', 'snow', 'snow', 'fog']
          : season === 'autumn'
            ? ['clear', 'cloudy', 'rain', 'fog', 'rain']
            : season === 'spring'
              ? ['clear', 'clear', 'rain', 'cloudy']
              : ['clear', 'clear', 'clear', 'cloudy', 'storm'];
      this.data.meta.weather = pool[Math.floor(Math.random() * pool.length)];
      this.data.meta.windIntensity =
        this.data.meta.weather === 'storm' ? 0.95 : this.data.meta.weather === 'rain' ? 0.6 : 0.28;
      this.data.meta.temperatureC =
        season === 'winter' ? -4 : season === 'autumn' ? 12 : season === 'spring' ? 19 : 26;
      this.markDirty();
    }

    // Broadcast meta every 5 seconds
    if (this.weatherTick % 5 === 0 && this.clients.size > 0) {
      this.broadcast({ type: 'meta', meta: this.data.meta });
    }

    // Update crop growth stages authoritatively
    for (const plot of this.data.farmPlots) {
      if (!plot.crop) continue;
      if (this.data.meta.weather === 'rain' || this.data.meta.weather === 'storm') {
        plot.waterLevel = Math.min(100, plot.waterLevel + 1.5);
      } else {
        plot.waterLevel = Math.max(0, plot.waterLevel - 0.12);
      }
      const nextStage = computeCropStage(
        plot.crop,
        plot.plantedAt,
        now,
        plot.waterLevel,
        plot.fertilized,
        this.data.meta.weather,
      );
      if (nextStage !== plot.stage) {
        plot.stage = nextStage;
        this.markDirty();
        this.broadcast({ type: 'farm:update', plot });
      }
    }

    // Respawn depleted trees/rocks
    if (this.data.depletions.length > 0) {
      const remaining = [];
      for (const dep of this.data.depletions) {
        if (now >= dep.respawnAt) {
          this.broadcast({ type: 'resource:respawn', id: dep.id });
          this.markDirty();
        } else {
          remaining.push(dep);
        }
      }
      this.data.depletions = remaining;
    }
  }

  private handleConnection(ws: WebSocket) {
    let boundPlayerId: string | null = null;

    ws.on('pong', () => {
      if (boundPlayerId) {
        const client = this.clients.get(boundPlayerId);
        if (client && client.ws === ws) client.alive = true;
      }
    });

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawBuf));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'hello') {
        if (boundPlayerId) return; // Already joined
        if (this.clients.size >= MAX_SERVER_CAPACITY) {
          this.send(ws, { type: 'notice', level: 'error', text: 'Server to\'lgan (100/100)' });
          ws.close();
          return;
        }
        const rawId = typeof msg.playerId === 'string' ? msg.playerId.trim().toUpperCase() : '';
        const playerId = /^US-[A-Z0-9]{4,8}$/.test(rawId)
          ? rawId
          : `US-${crypto.randomInt(1000, 9999)}`;
        const rawName = sanitizeText(msg.name, 18);

        // Kick previous stale socket if same persistent playerId reconnects
        const existingClient = this.clients.get(playerId);
        if (existingClient && existingClient.ws !== ws) {
          existingClient.ws.close();
          this.clients.delete(playerId);
          this.players.delete(playerId);
        }

        let profile = this.data.profiles[playerId];
        if (!profile) {
          profile = createStarterProfile(playerId, rawName || `O'yinchi ${playerId.slice(-4)}`);
          this.data.profiles[playerId] = profile;
        } else if (rawName) {
          profile.name = rawName;
        }
        profile.lastSeen = Date.now();
        this.markDirty();

        const clan = profile.clanId ? this.data.clans[profile.clanId] : null;
        const playerState: PlayerState = {
          id: playerId,
          name: profile.name,
          x: profile.lastX || 0,
          y: profile.lastY || 6,
          z: profile.lastZ || 18,
          yaw: 0,
          anim: 'idle',
          hp: 100,
          maxHp: 100,
          coins: profile.coins,
          clanId: profile.clanId,
          clanTag: clan ? clan.tag : null,
          color: profile.color,
          online: true,
          speaking: false,
          voiceEnabled: false,
          mountedHorseId: null,
          inBoatId: null,
          petType: profile.petType,
          petName: profile.petName,
          lastSeen: Date.now(),
          shareLocation: profile.shareLocation,
        };

        boundPlayerId = playerId;
        this.clients.set(playerId, { ws, playerId, lastMoveTs: 0, lastMsgTs: 0, alive: true });
        this.players.set(playerId, playerState);

        // Send welcome snapshot
        this.send(ws, {
          type: 'welcome',
          playerId,
          profile,
          meta: this.data.meta,
          players: Array.from(this.players.values()),
          structures: this.data.structures,
          farmPlots: this.data.farmPlots,
          outposts: this.data.outposts,
          hiredGuards: [],
          depletions: this.data.depletions,
          chats: this.filterChatsFor(playerId, profile.clanId),
          friendRequests: this.data.friendRequests.filter(
            (r) => r.toId === playerId || r.fromId === playerId,
          ),
          clans: Object.values(this.data.clans),
          market: this.data.market,
          tradeHistory: this.data.tradeHistory.slice(-40),
          allProfiles: this.buildAllProfilesList(),
          serverStats: this.computeStatsFor(playerId),
        });

        this.broadcast({ type: 'player:join', player: playerState }, playerId);
        this.broadcastStats();
        return;
      }

      if (!boundPlayerId) return;
      const client = this.clients.get(boundPlayerId);
      const player = this.players.get(boundPlayerId);
      const profile = this.data.profiles[boundPlayerId];
      if (!client || !player || !profile) return;

      this.handleMessage(client, player, profile, msg);
    });

    ws.on('close', () => {
      if (boundPlayerId) this.handleDisconnect(boundPlayerId, ws);
    });

    ws.on('error', () => {
      if (boundPlayerId) this.handleDisconnect(boundPlayerId, ws);
    });
  }

  private handleDisconnect(playerId: string, ws: WebSocket) {
    const existing = this.clients.get(playerId);
    if (!existing || existing.ws !== ws) return;
    const player = this.players.get(playerId);
    const profile = this.data.profiles[playerId];
    if (player && profile) {
      profile.lastX = Math.round(player.x * 10) / 10;
      profile.lastY = Math.round(player.y * 10) / 10;
      profile.lastZ = Math.round(player.z * 10) / 10;
      profile.lastSeen = Date.now();
      this.markDirty();
    }
    this.clients.delete(playerId);
    this.players.delete(playerId);
    this.broadcast({ type: 'player:leave', playerId });
    this.broadcastStats();
  }

  private filterChatsFor(playerId: string, clanId: string | null): ChatMessage[] {
    return this.data.chats
      .filter((c) => {
        if (c.channel === 'global') return true;
        if (c.channel === 'clan') return Boolean(clanId && c.toId === clanId);
        return c.fromId === playerId || c.toId === playerId;
      })
      .slice(-80);
  }

  private handleMessage(
    client: ConnectedClient,
    player: PlayerState,
    profile: PersistedProfile,
    msg: Record<string, unknown>,
  ) {
    const now = Date.now();
    switch (msg.type) {
      case 'ping': {
        this.send(client.ws, {
          type: 'pong',
          clientTs: Number(msg.clientTs) || now,
          serverTs: now,
        });
        break;
      }

      case 'move': {
        if (now - client.lastMoveTs < 45) return; // Rate limit ~22Hz
        client.lastMoveTs = now;
        const x = Number(msg.x);
        const y = Number(msg.y);
        const z = Number(msg.z);
        const yaw = Number(msg.yaw);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
        player.x = Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, x));
        player.y = Math.max(-18, Math.min(95, y));
        player.z = Math.max(-WORLD_HALF_SIZE, Math.min(WORLD_HALF_SIZE, z));
        player.yaw = Number.isFinite(yaw) ? yaw : player.yaw;
        if (typeof msg.anim === 'string') {
          player.anim = msg.anim as PlayerActionAnim;
        }
        if (typeof msg.hp === 'number' && Number.isFinite(msg.hp)) {
          player.hp = Math.max(0, Math.min(player.maxHp, msg.hp));
        }
        if (typeof msg.speaking === 'boolean') player.speaking = msg.speaking;
        if (typeof msg.voiceEnabled === 'boolean') player.voiceEnabled = msg.voiceEnabled;
        if (msg.mountedHorseId === null || typeof msg.mountedHorseId === 'string') {
          player.mountedHorseId = msg.mountedHorseId;
        }
        if (msg.inBoatId === null || typeof msg.inBoatId === 'string') {
          player.inBoatId = msg.inBoatId;
        }
        player.lastSeen = now;
        profile.lastX = player.x;
        profile.lastY = player.y;
        profile.lastZ = player.z;
        this.broadcast({ type: 'player:update', player }, player.id);
        break;
      }

      case 'gather': {
        const resId = sanitizeText(msg.resourceId, 64);
        const kind = sanitizeText(msg.kind, 24);
        if (resId && this.data.depletions.some((d) => d.id === resId && d.respawnAt > now)) {
          return;
        }
        if (kind === 'tree') {
          addItem(profile.inventory, 'wood', 3);
          addItem(profile.inventory, 'fiber', 1);
          if (Math.random() < 0.35) addItem(profile.inventory, 'apple', 1);
          profile.coins += 5;
          profile.xp = (profile.xp ?? 0) + 12;
          profile.level = computeLevelFromXp(profile.xp);
          player.coins = profile.coins;
          profile.stats.treesChopped += 1;
          if (resId) {
            const dep = { id: resId, respawnAt: now + 90_000 };
            this.data.depletions.push(dep);
            this.broadcast({ type: 'resource:deplete', depletion: dep });
          }
        } else if (kind === 'rock') {
          addItem(profile.inventory, 'stone', 3);
          if (Math.random() < 0.45) addItem(profile.inventory, 'iron', 1);
          profile.coins += 4;
          profile.xp = (profile.xp ?? 0) + 14;
          profile.level = computeLevelFromXp(profile.xp);
          player.coins = profile.coins;
          profile.stats.rocksMined += 1;
          if (resId) {
            const dep = { id: resId, respawnAt: now + 95_000 };
            this.data.depletions.push(dep);
            this.broadcast({ type: 'resource:deplete', depletion: dep });
          }
        } else if (kind === 'crystal') {
          addItem(profile.inventory, 'crystal', 2);
          addItem(profile.inventory, 'iron', 1);
          profile.coins += 10;
          profile.xp = (profile.xp ?? 0) + 25;
          profile.level = computeLevelFromXp(profile.xp);
          player.coins = profile.coins;
          profile.stats.rocksMined += 1;
          if (resId) {
            const dep = { id: resId, respawnAt: now + 110_000 };
            this.data.depletions.push(dep);
            this.broadcast({ type: 'resource:deplete', depletion: dep });
          }
        } else if (kind === 'berry' || kind === 'pearl') {
          addItem(profile.inventory, kind === 'pearl' ? 'crystal' : 'berry', kind === 'pearl' ? 1 : 2);
          addItem(profile.inventory, 'fiber', 1);
          profile.xp = (profile.xp ?? 0) + 8;
          profile.level = computeLevelFromXp(profile.xp);
        } else if (kind === 'meat') {
          addItem(profile.inventory, 'raw_meat', 2);
          profile.coins += 16;
          profile.xp = (profile.xp ?? 0) + 24;
          profile.level = computeLevelFromXp(profile.xp);
          player.coins = profile.coins;
        } else if (kind === 'fish') {
          addItem(profile.inventory, 'raw_fish', 1);
          profile.coins += 15;
          profile.xp = (profile.xp ?? 0) + 20;
          profile.level = computeLevelFromXp(profile.xp);
          player.coins = profile.coins;
          profile.stats.fishCaught += 1;
        } else if (kind === 'water') {
          addItem(profile.inventory, 'water_bottle', 1);
        }
        this.markDirty();
        this.send(client.ws, {
          type: 'profile:sync',
          profile,
        });
        break;
      }

      case 'player:upgrade': {
        const stat = sanitizeText(msg.stat, 16) as UpgradeStat;
        if (stat !== 'strength' && stat !== 'armor' && stat !== 'speed') return;
        if (!profile.upgrades) profile.upgrades = { strength: 0, armor: 0, speed: 0 };
        const curLvl = profile.upgrades[stat] ?? 0;
        if (curLvl >= MAX_UPGRADE_LEVEL) {
          this.send(client.ws, { type: 'notice', level: 'info', text: 'Maksimal darajaga yetildi!' });
          return;
        }
        const cost = getUpgradeCost(curLvl);
        if (profile.coins < cost) {
          this.send(client.ws, { type: 'notice', level: 'error', text: `Kuchaytirish uchun ${cost} tanga kerak` });
          return;
        }
        profile.coins -= cost;
        player.coins = profile.coins;
        profile.upgrades[stat] = curLvl + 1;
        const computed = computePlayerStats(profile);
        player.maxHp = computed.maxHp;
        player.hp = Math.min(player.maxHp, player.hp + 25);
        this.markDirty();
        this.send(client.ws, { type: 'profile:sync', profile });
        this.broadcast({ type: 'player:update', player });
        const label = stat === 'strength' ? 'Kuch' : stat === 'armor' ? 'Himoya' : 'Tezlik';
        this.send(client.ws, { type: 'notice', level: 'success', text: `${label} Lv.${curLvl + 1} ga kuchaytirildi! (-${cost}💰)` });
        break;
      }

      case 'guard:buy':
      case 'army:command': {
        this.send(client.ws, {
          type: 'notice',
          level: 'info',
          text: 'AI askarlar olib tashlangan — faqat haqiqiy onlayn o\'yinchilar bilan o\'ynang!',
        });
        break;
      }

      case 'craft': {
        const recipeId = sanitizeText(msg.recipeId, 32);
        const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
        if (!recipe) return;
        if (!deductCost(profile.inventory, recipe.cost)) {
          this.send(client.ws, { type: 'notice', level: 'error', text: 'Resurs yetarli emas' });
          return;
        }
        addItem(profile.inventory, recipe.output, recipe.qty);
        this.markDirty();
        this.send(client.ws, {
          type: 'inventory:sync',
          inventory: profile.inventory,
          coins: profile.coins,
        });
        break;
      }

      case 'consume': {
        const itemId = sanitizeText(msg.itemId, 32) as ItemId;
        if ((profile.inventory[itemId] ?? 0) <= 0) return;
        profile.inventory[itemId] = Math.max(0, (profile.inventory[itemId] ?? 0) - 1);
        this.markDirty();
        this.send(client.ws, {
          type: 'inventory:sync',
          inventory: profile.inventory,
          coins: profile.coins,
        });
        break;
      }

      case 'build': {
        const buildType = sanitizeText(msg.buildType, 24) as BuildPieceType;
        const spec = BUILD_SPECS[buildType];
        if (!spec) return;
        const x = Number(msg.x);
        const y = Number(msg.y);
        const z = Number(msg.z);
        const rotY = Number(msg.rotY) || 0;
        const check = validateStructurePlacement(x, y, z, buildType, this.data.structures);
        if (!check.ok) {
          this.send(client.ws, { type: 'notice', level: 'error', text: check.reason || 'Joy noto\'g\'ri' });
          return;
        }
        if (!deductCost(profile.inventory, spec.cost)) {
          this.send(client.ws, { type: 'notice', level: 'error', text: 'Material yetarli emas' });
          return;
        }

        if (buildType === 'farm_plot') {
          const plot = {
            id: `plot_${crypto.randomBytes(4).toString('hex')}`,
            x: Math.round(x * 2) / 2,
            y: Math.round(y * 10) / 10,
            z: Math.round(z * 2) / 2,
            ownerId: player.id,
            crop: null,
            plantedAt: 0,
            waterLevel: 65,
            fertilized: false,
            stage: 0 as const,
          };
          this.data.farmPlots.push(plot);
          this.broadcast({ type: 'farm:update', plot });
        } else {
          const structure = {
            id: `str_${crypto.randomBytes(4).toString('hex')}`,
            type: buildType,
            x: Math.round(x * 2) / 2,
            y: Math.round(y * 10) / 10,
            z: Math.round(z * 2) / 2,
            rotY,
            tier: 1 as const,
            hp: spec.maxHp,
            maxHp: spec.maxHp,
            ownerId: player.id,
            ownerName: player.name,
            clanId: player.clanId,
            lightOn: buildType === 'lamp' || buildType === 'campfire',
            doorOpen: false,
            createdAt: now,
          };
          this.data.structures.push(structure);
          this.broadcast({ type: 'structure:add', structure });
        }

        profile.stats.structuresBuilt += 1;
        this.markDirty();
        this.send(client.ws, { type: 'profile:sync', profile });
        break;
      }

      case 'structure:action': {
        const id = sanitizeText(msg.id, 64);
        const action = sanitizeText(msg.action, 24);
        const target = this.data.structures.find((s) => s.id === id);
        if (!target) return;
        const isOwner =
          target.ownerId === player.id ||
          target.ownerId === 'WORLD' ||
          Boolean(player.clanId && target.clanId === player.clanId);

        if (action === 'toggle_door' && target.type === 'door') {
          target.doorOpen = !target.doorOpen;
          this.broadcast({ type: 'structure:update', structure: target });
          this.markDirty();
        } else if (action === 'toggle_lamp' && (target.type === 'lamp' || target.type === 'campfire')) {
          target.lightOn = !target.lightOn;
          this.broadcast({ type: 'structure:update', structure: target });
          this.markDirty();
        } else if (action === 'upgrade' && isOwner && target.tier < 3) {
          const spec = BUILD_SPECS[target.type];
          const cost = spec.upgradeCost ?? { stone: 4, iron: 2 };
          if (!deductCost(profile.inventory, cost)) {
            this.send(client.ws, { type: 'notice', level: 'error', text: 'Yangilash uchun resurs yetarli emas' });
            return;
          }
          target.tier = (target.tier + 1) as 1 | 2 | 3;
          target.maxHp = Math.round(target.maxHp * 1.65);
          target.hp = target.maxHp;
          this.broadcast({ type: 'structure:update', structure: target });
          this.send(client.ws, { type: 'inventory:sync', inventory: profile.inventory, coins: profile.coins });
          this.markDirty();
        } else if (action === 'repair' && isOwner && target.hp < target.maxHp) {
          if (!deductCost(profile.inventory, { wood: 2 })) {
            this.send(client.ws, { type: 'notice', level: 'error', text: 'Ta\'mirlash uchun 2 yog\'och kerak' });
            return;
          }
          target.hp = target.maxHp;
          this.broadcast({ type: 'structure:update', structure: target });
          this.send(client.ws, { type: 'inventory:sync', inventory: profile.inventory, coins: profile.coins });
          this.markDirty();
        } else if (action === 'damage' && target.ownerId !== player.id && target.ownerId !== 'WORLD') {
          target.hp = Math.max(0, target.hp - 35);
          if (target.hp <= 0) {
            this.data.structures = this.data.structures.filter((s) => s.id !== id);
            this.broadcast({ type: 'structure:remove', id });
          } else {
            this.broadcast({ type: 'structure:update', structure: target });
          }
          this.markDirty();
        }
        break;
      }

      case 'farm:action': {
        const plotId = sanitizeText(msg.plotId, 64);
        const action = sanitizeText(msg.action, 24);
        const plot = this.data.farmPlots.find((p) => p.id === plotId);
        if (!plot) return;

        if (action === 'plant') {
          if (plot.crop) return;
          const crop = sanitizeText(msg.crop, 24) as CropType;
          const spec = CROP_SPECS[crop];
          if (!spec) return;
          if (!deductCost(profile.inventory, { [spec.seed]: 1 })) {
            this.send(client.ws, { type: 'notice', level: 'error', text: 'Urug\' yetarli emas' });
            return;
          }
          plot.crop = crop;
          plot.plantedAt = now;
          plot.stage = 1;
          plot.waterLevel = Math.max(plot.waterLevel, 60);
          plot.fertilized = false;
          this.broadcast({ type: 'farm:update', plot });
          this.send(client.ws, { type: 'inventory:sync', inventory: profile.inventory, coins: profile.coins });
          this.markDirty();
        } else if (action === 'water') {
          plot.waterLevel = 100;
          this.broadcast({ type: 'farm:update', plot });
          this.markDirty();
        } else if (action === 'fertilize') {
          if (!deductCost(profile.inventory, { fertilizer: 1 })) {
            this.send(client.ws, { type: 'notice', level: 'error', text: 'O\'g\'it yo\'q' });
            return;
          }
          plot.fertilized = true;
          this.broadcast({ type: 'farm:update', plot });
          this.send(client.ws, { type: 'inventory:sync', inventory: profile.inventory, coins: profile.coins });
          this.markDirty();
        } else if (action === 'harvest') {
          // Server-authoritative lock prevents double harvesting by two players!
          if (!plot.crop || plot.stage < 5) return;
          const crop = plot.crop;
          const spec = CROP_SPECS[crop];
          plot.crop = crop === 'apple' ? 'apple' : null; // Fruit trees keep producing!
          plot.plantedAt = crop === 'apple' ? now - 25_000 : 0;
          plot.stage = crop === 'apple' ? 3 : 0;
          plot.fertilized = false;
          addItem(profile.inventory, crop, spec.yieldQty);
          addItem(profile.inventory, spec.seed, 1);
          profile.coins += 18;
          player.coins = profile.coins;
          profile.stats.cropsHarvested += 1;
          this.broadcast({ type: 'farm:update', plot });
          this.send(client.ws, { type: 'profile:sync', profile });
          this.markDirty();
        }
        break;
      }

      case 'outpost:raid': {
        const outpostId = sanitizeText(msg.outpostId, 64);
        const outpost = this.data.outposts.find((o) => o.id === outpostId);
        if (!outpost) return;
        const dmg = Math.min(180, Math.max(10, Number(msg.damage) || 35));
        const res = applyOutpostRaidHit(outpost, player.id, player.name, player.clanId, dmg);
        if (res.changed) {
          profile.xp = (profile.xp ?? 0) + 10;
          profile.level = computeLevelFromXp(profile.xp);
          if (res.captured) {
            profile.coins += 240;
            profile.xp = (profile.xp ?? 0) + 120;
            profile.level = computeLevelFromXp(profile.xp);
            player.coins = profile.coins;
            profile.stats.basesCaptured += 1;
            addItem(profile.inventory, 'crystal', 2);
            if (player.clanId && this.data.clans[player.clanId]) {
              this.data.clans[player.clanId].capturedBases += 1;
              this.broadcast({ type: 'clan:update', clan: this.data.clans[player.clanId] });
              // Reward online clanmates fighting together!
              for (const ally of this.clients.values()) {
                if (ally.playerId === player.id) continue;
                const allyProf = this.data.profiles[ally.playerId];
                if (allyProf && allyProf.clanId === player.clanId) {
                  allyProf.coins += 90;
                  allyProf.xp = (allyProf.xp ?? 0) + 75;
                  allyProf.level = computeLevelFromXp(allyProf.xp);
                  const allyState = this.players.get(ally.playerId);
                  if (allyState) allyState.coins = allyProf.coins;
                  this.send(ally.ws, { type: 'profile:sync', profile: allyProf });
                  this.send(ally.ws, {
                    type: 'notice',
                    level: 'success',
                    text: `Klanshingga hamkorlik bonusi! "${outpost.name}" (+90💰, +75 XP)`,
                  });
                }
              }
            }
            this.broadcast({
              type: 'chat:new',
              message: {
                id: `sys_${now}`,
                channel: 'global',
                fromId: 'SERVER',
                fromName: 'GLOBAL SURVIVAL',
                text: `${player.name}${player.clanTag ? ` [${player.clanTag}]` : ''} "${outpost.name}" bazasini egallab oldi!`,
                ts: now,
              },
            });
          }
          this.send(client.ws, { type: 'profile:sync', profile });
          this.broadcast({ type: 'outpost:update', outpost });
          this.markDirty();
        }
        break;
      }

      case 'chat:send': {
        if (now - client.lastMsgTs < 250) return;
        client.lastMsgTs = now;
        const channel = msg.channel === 'clan' || msg.channel === 'private' ? msg.channel : 'global';
        const text = sanitizeText(msg.text, 240);
        if (!text) return;
        const chat: ChatMessage = {
          id: `msg_${crypto.randomBytes(4).toString('hex')}`,
          channel,
          fromId: player.id,
          fromName: player.name,
          toId: channel === 'private' ? sanitizeText(msg.toId, 24) : channel === 'clan' ? (player.clanId ?? undefined) : undefined,
          text,
          ts: now,
        };
        this.data.chats.push(chat);
        if (this.data.chats.length > 150) this.data.chats = this.data.chats.slice(-150);
        this.markDirty();

        if (channel === 'global') {
          this.broadcast({ type: 'chat:new', message: chat });
        } else if (channel === 'clan' && player.clanId) {
          for (const [id, c] of this.clients.entries()) {
            const p = this.players.get(id);
            if (p && p.clanId === player.clanId) this.send(c.ws, { type: 'chat:new', message: chat });
          }
        } else if (channel === 'private' && chat.toId) {
          this.send(client.ws, { type: 'chat:new', message: chat });
          const recipient = this.clients.get(chat.toId);
          if (recipient && chat.toId !== player.id) {
            this.send(recipient.ws, { type: 'chat:new', message: chat });
          }
        }
        break;
      }

      case 'friend:request': {
        const toId = sanitizeText(msg.toId, 24).toUpperCase();
        if (!toId || toId === player.id) return;
        const targetProfile = this.data.profiles[toId];
        if (!targetProfile) {
          this.send(client.ws, { type: 'notice', level: 'error', text: `${toId} ID topilmadi` });
          return;
        }
        if (profile.friendIds.includes(toId)) {
          this.send(client.ws, { type: 'notice', level: 'info', text: 'Allaqachon do\'stingiz' });
          return;
        }
        const duplicate = this.data.friendRequests.find(
          (r) => r.fromId === player.id && r.toId === toId && r.status === 'pending',
        );
        if (duplicate) return;
        const req = {
          id: `fr_${crypto.randomBytes(4).toString('hex')}`,
          fromId: player.id,
          fromName: player.name,
          toId,
          status: 'pending' as const,
          ts: now,
        };
        this.data.friendRequests.push(req);
        this.markDirty();
        this.send(client.ws, { type: 'friend:request', request: req });
        const targetSocket = this.clients.get(toId);
        if (targetSocket) this.send(targetSocket.ws, { type: 'friend:request', request: req });
        this.send(client.ws, { type: 'notice', level: 'success', text: `So'rov yuborildi: ${targetProfile.name}` });
        break;
      }

      case 'friend:respond': {
        const reqId = sanitizeText(msg.requestId, 32);
        const accept = Boolean(msg.accept);
        const req = this.data.friendRequests.find((r) => r.id === reqId && r.toId === player.id);
        if (!req || req.status !== 'pending') return;
        req.status = accept ? 'accepted' : 'rejected';
        if (accept) {
          if (!profile.friendIds.includes(req.fromId)) profile.friendIds.push(req.fromId);
          const other = this.data.profiles[req.fromId];
          if (other && !other.friendIds.includes(player.id)) other.friendIds.push(player.id);
          const otherSocket = this.clients.get(req.fromId);
          if (otherSocket && other) {
            this.send(otherSocket.ws, {
              type: 'friend:updated',
              friendIds: other.friendIds,
              requests: this.data.friendRequests.filter((r) => r.toId === req.fromId || r.fromId === req.fromId),
            });
          }
        }
        this.markDirty();
        this.send(client.ws, {
          type: 'friend:updated',
          friendIds: profile.friendIds,
          requests: this.data.friendRequests.filter((r) => r.toId === player.id || r.fromId === player.id),
        });
        this.broadcastStats();
        break;
      }

      case 'clan:create': {
        const name = sanitizeText(msg.name, 22);
        const tag = sanitizeText(msg.tag, 5).toUpperCase();
        const desc = sanitizeText(msg.description, 100);
        if (name.length < 2 || tag.length < 2) {
          this.send(client.ws, { type: 'notice', level: 'error', text: 'Klan nomi va tegini kiriting' });
          return;
        }
        const clan: ClanInfo = {
          id: `clan_${crypto.randomBytes(4).toString('hex')}`,
          name,
          tag,
          description: desc || 'Survival klan',
          leaderId: player.id,
          memberIds: [player.id],
          adminIds: [player.id],
          capturedBases: 0,
          createdAt: now,
        };
        this.data.clans[clan.id] = clan;
        profile.clanId = clan.id;
        player.clanId = clan.id;
        player.clanTag = clan.tag;
        this.markDirty();
        this.broadcast({ type: 'clan:update', clan });
        this.broadcast({ type: 'player:update', player });
        this.send(client.ws, { type: 'profile:sync', profile });
        break;
      }

      case 'clan:join': {
        const clanId = sanitizeText(msg.clanId, 32);
        const clan = this.data.clans[clanId];
        if (!clan) return;
        if (!clan.memberIds.includes(player.id)) clan.memberIds.push(player.id);
        profile.clanId = clan.id;
        player.clanId = clan.id;
        player.clanTag = clan.tag;
        this.markDirty();
        this.broadcast({ type: 'clan:update', clan });
        this.broadcast({ type: 'player:update', player });
        this.send(client.ws, { type: 'profile:sync', profile });
        break;
      }

      case 'market:list': {
        const itemId = sanitizeText(msg.itemId, 32) as ItemId;
        const qty = Math.floor(Number(msg.qty));
        const price = Math.floor(Number(msg.price));
        if (!ITEM_RARITY[itemId] || qty <= 0 || price <= 0 || price > 50_000) return;
        if (!deductCost(profile.inventory, { [itemId]: qty })) {
          this.send(client.ws, { type: 'notice', level: 'error', text: 'Sotish uchun buyum yetarli emas' });
          return;
        }
        const listing: MarketListing = {
          id: `mkt_${crypto.randomBytes(4).toString('hex')}`,
          sellerId: player.id,
          sellerName: player.name,
          itemId,
          qty,
          price,
          rarity: ITEM_RARITY[itemId],
          createdAt: now,
        };
        this.data.market.unshift(listing);
        this.markDirty();
        this.send(client.ws, { type: 'inventory:sync', inventory: profile.inventory, coins: profile.coins });
        this.broadcast({
          type: 'market:sync',
          market: this.data.market,
          tradeHistory: this.data.tradeHistory.slice(-40),
        });
        break;
      }

      case 'market:buy': {
        const listingId = sanitizeText(msg.listingId, 32);
        const listingIdx = this.data.market.findIndex((m) => m.id === listingId);
        const listing = listingIdx >= 0 ? this.data.market[listingIdx] : undefined;
        const sellerProfile = listing ? this.data.profiles[listing.sellerId] : undefined;
        const check = validateMarketPurchase(profile, sellerProfile, listing);
        if (!check.ok || !listing) {
          this.send(client.ws, { type: 'notice', level: 'error', text: check.reason || 'Xarid amalga oshmadi' });
          return;
        }
        // Atomic swap
        this.data.market.splice(listingIdx, 1);
        profile.coins -= listing.price;
        player.coins = profile.coins;
        addItem(profile.inventory, listing.itemId, listing.qty);
        if (sellerProfile) {
          sellerProfile.coins += listing.price;
          const sellerSocket = this.clients.get(sellerProfile.id);
          const sellerPlayer = this.players.get(sellerProfile.id);
          if (sellerPlayer) sellerPlayer.coins = sellerProfile.coins;
          if (sellerSocket) {
            this.send(sellerSocket.ws, {
              type: 'inventory:sync',
              inventory: sellerProfile.inventory,
              coins: sellerProfile.coins,
            });
          }
        }
        this.data.tradeHistory.push({
          id: `tr_${crypto.randomBytes(4).toString('hex')}`,
          itemId: listing.itemId,
          qty: listing.qty,
          price: listing.price,
          buyerId: player.id,
          buyerName: player.name,
          sellerId: listing.sellerId,
          sellerName: listing.sellerName,
          ts: now,
        });
        this.markDirty();
        this.send(client.ws, { type: 'inventory:sync', inventory: profile.inventory, coins: profile.coins });
        this.broadcast({
          type: 'market:sync',
          market: this.data.market,
          tradeHistory: this.data.tradeHistory.slice(-40),
        });
        break;
      }

      case 'quest:claim': {
        const questId = sanitizeText(msg.questId, 32);
        const tpl = QUEST_TEMPLATES.find((q) => q.id === questId);
        if (!tpl || profile.claimedQuests.includes(questId)) return;
        const statVal =
          tpl.type === 'chop'
            ? profile.stats.treesChopped
            : tpl.type === 'mine'
              ? profile.stats.rocksMined
              : tpl.type === 'build'
                ? profile.stats.structuresBuilt
                : tpl.type === 'harvest'
                  ? profile.stats.cropsHarvested
                  : tpl.type === 'fish'
                    ? profile.stats.fishCaught
                    : profile.stats.basesCaptured;
        if (statVal < tpl.target) return;
        profile.claimedQuests.push(questId);
        profile.coins += tpl.rewardCoins;
        player.coins = profile.coins;
        if (tpl.rewardItem && tpl.rewardQty) {
          addItem(profile.inventory, tpl.rewardItem, tpl.rewardQty);
        }
        this.markDirty();
        this.send(client.ws, { type: 'profile:sync', profile });
        this.send(client.ws, { type: 'notice', level: 'success', text: `Mukofot olindi: +${tpl.rewardCoins} tanga` });
        break;
      }

      case 'pet:adopt': {
        const petType = msg.petType === 'cat' || msg.petType === 'rabbit' ? msg.petType : 'dog';
        const petName = sanitizeText(msg.petName, 16) || (petType === 'dog' ? 'Rek' : petType === 'cat' ? 'Mosh' : 'Quyon');
        profile.petType = petType;
        profile.petName = petName;
        player.petType = petType;
        player.petName = petName;
        this.markDirty();
        this.send(client.ws, { type: 'profile:sync', profile });
        this.broadcast({ type: 'player:update', player });
        break;
      }

      case 'profile:update': {
        const name = sanitizeText(msg.name, 18);
        if (name) {
          profile.name = name;
          player.name = name;
        }
        if (typeof msg.shareLocation === 'boolean') {
          profile.shareLocation = msg.shareLocation;
          player.shareLocation = msg.shareLocation;
        }
        this.markDirty();
        this.send(client.ws, { type: 'profile:sync', profile });
        this.broadcast({ type: 'player:update', player });
        break;
      }

      case 'meta:set': {
        if (msg.season === 'spring' || msg.season === 'summer' || msg.season === 'autumn' || msg.season === 'winter') {
          this.data.meta.season = msg.season;
          this.data.meta.temperatureC =
            msg.season === 'winter' ? -4 : msg.season === 'autumn' ? 12 : msg.season === 'spring' ? 19 : 26;
        }
        if (
          msg.weather === 'clear' ||
          msg.weather === 'rain' ||
          msg.weather === 'storm' ||
          msg.weather === 'fog' ||
          msg.weather === 'snow' ||
          msg.weather === 'cloudy'
        ) {
          this.data.meta.weather = msg.weather;
          this.data.meta.windIntensity =
            msg.weather === 'storm' ? 0.95 : msg.weather === 'rain' ? 0.65 : 0.32;
        }
        if (typeof msg.worldTimeHours === 'number' && Number.isFinite(msg.worldTimeHours)) {
          this.data.meta.worldTimeHours = ((msg.worldTimeHours % 24) + 24) % 24;
        }
        this.markDirty();
        this.broadcast({ type: 'meta', meta: this.data.meta });
        break;
      }

      case 'webrtc:signal': {
        const toId = sanitizeText(msg.toId, 24).toUpperCase();
        const signalType = sanitizeText(msg.signalType, 24);
        const allowed = new Set([
          'call-offer',
          'call-answer',
          'call-reject',
          'call-end',
          'ice',
          'voice-offer',
          'voice-answer',
          'voice-ice',
        ]);
        if (!toId || !allowed.has(signalType)) return;
        const target = this.clients.get(toId);
        if (!target) {
          if (signalType === 'call-offer') {
            this.send(client.ws, {
              type: 'webrtc:signal',
              fromId: toId,
              fromName: toId,
              signalType: 'call-reject',
              payload: { reason: 'offline' },
            });
          }
          return;
        }
        this.send(target.ws, {
          type: 'webrtc:signal',
          fromId: player.id,
          fromName: player.name,
          signalType: signalType as
            | 'call-offer'
            | 'call-answer'
            | 'call-reject'
            | 'call-end'
            | 'ice'
            | 'voice-offer'
            | 'voice-answer'
            | 'voice-ice',
          payload: msg.payload,
        });
        break;
      }
    }
  }
}
