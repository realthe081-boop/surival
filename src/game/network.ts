import type {
  BuildPieceType,
  CropType,
  ItemId,
  SeasonType,
  ServerToClientMsg,
  SoldierStance,
  WeatherType,
} from '../../server/types';
import type { CallState, MultiplayerSnapshot } from './types';

type Listener = () => void;

const STORAGE_ID_KEY = 'ultra_survival_player_id';
const STORAGE_NAME_KEY = 'ultra_survival_player_name';

export function getSavedPlayerId(): string {
  try {
    let id = localStorage.getItem(STORAGE_ID_KEY);
    if (!id || !/^US-[A-Z0-9]{4,8}$/.test(id)) {
      const num = 1000 + Math.floor(Math.random() * 9000);
      id = `US-${num}`;
      localStorage.setItem(STORAGE_ID_KEY, id);
    }
    return id;
  } catch {
    return `US-${1000 + Math.floor(Math.random() * 9000)}`;
  }
}

export function getSavedPlayerName(): string {
  try {
    return localStorage.getItem(STORAGE_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string) {
  try {
    localStorage.setItem(STORAGE_NAME_KEY, name.slice(0, 18));
  } catch {
    // ignore storage errors
  }
}

export class GlobalNetworkClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private disposed = false;
  private listeners = new Set<Listener>();
  private worldListeners = new Set<(msg: ServerToClientMsg) => void>();

  public connected = false;
  public pingMs = 0;
  public lastNotice: { level: 'info' | 'success' | 'error'; text: string; ts: number } | null = null;

  public state: MultiplayerSnapshot = {
    playerId: getSavedPlayerId(),
    profile: null,
    meta: {
      worldTimeHours: 10.5,
      dayCount: 1,
      season: 'summer',
      weather: 'clear',
      windIntensity: 0.35,
      temperatureC: 24,
    },
    serverStats: {
      onlineCount: 0,
      maxCapacity: 100,
      nearbyCount: 0,
      friendsOnline: 0,
      serverName: 'GLOBAL SURVIVAL',
    },
    players: [],
    structures: [],
    farmPlots: [],
    outposts: [],
    hiredGuards: [],
    chats: [],
    friendRequests: [],
    clans: [],
    market: [],
    tradeHistory: [],
    allProfiles: [],
    unreadChats: 0,
  };

  // Real WebRTC Voice Call state
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteAudio: HTMLAudioElement | null = null;
  public callState: CallState = {
    status: 'idle',
    peerId: null,
    peerName: null,
    muted: false,
    speakerOn: true,
    error: null,
    startedAt: 0,
  };
  private pendingOfferSdp: RTCSessionDescriptionInit | null = null;
  private phoneOpen = false;
  private onCallSignal?: (type: 'incoming' | 'connected' | 'ended') => void;

  constructor(onCallSignal?: (type: 'incoming' | 'connected' | 'ended') => void) {
    this.onCallSignal = onCallSignal;
    this.remoteAudio = new Audio();
    this.remoteAudio.autoplay = true;
    this.connect();
  }

  public setPhoneOpen(open: boolean) {
    this.phoneOpen = open;
    if (open && this.state.unreadChats > 0) {
      this.state.unreadChats = 0;
      this.emit();
    }
  }

  public subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public subscribeWorld(fn: (msg: ServerToClientMsg) => void): () => void {
    this.worldListeners.add(fn);
    return () => this.worldListeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  private emitWorld(msg: ServerToClientMsg) {
    for (const fn of this.worldListeners) fn(msg);
  }

  public connect(nameOverride?: string) {
    if (this.disposed) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        ws.send(
          JSON.stringify({
            type: 'hello',
            playerId: this.state.playerId,
            name: nameOverride ?? getSavedPlayerName(),
          }),
        );
        if (this.pingTimer) clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          this.sendRaw({ type: 'ping', clientTs: Date.now() });
        }, 5000);
        this.emit();
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as ServerToClientMsg;
          this.handleMessage(msg);
        } catch {
          // ignore malformed packet
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.ws = null;
        if (this.pingTimer) {
          clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        this.emit();
        if (!this.disposed) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), 2500);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      this.connected = false;
      this.reconnectTimer = window.setTimeout(() => this.connect(), 3000);
    }
  }

  public sendRaw(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private handleMessage(msg: ServerToClientMsg) {
    switch (msg.type) {
      case 'welcome':
        this.state.playerId = msg.playerId;
        this.state.profile = msg.profile;
        this.state.meta = msg.meta;
        this.state.players = msg.players;
        this.state.structures = msg.structures;
        this.state.farmPlots = msg.farmPlots;
        this.state.outposts = msg.outposts;
        this.state.hiredGuards = msg.hiredGuards ?? [];
        this.state.chats = msg.chats;
        this.state.friendRequests = msg.friendRequests;
        this.state.clans = msg.clans;
        this.state.market = msg.market;
        this.state.tradeHistory = msg.tradeHistory;
        this.state.allProfiles = msg.allProfiles;
        this.state.serverStats = msg.serverStats;
        break;

      case 'pong':
        this.pingMs = Math.max(1, Date.now() - msg.clientTs);
        break;

      case 'stats':
        this.state.serverStats = msg.serverStats;
        break;

      case 'meta':
        this.state.meta = msg.meta;
        break;

      case 'player:join': {
        if (!this.state.players.some((p) => p.id === msg.player.id)) {
          this.state.players = [...this.state.players, msg.player];
        }
        const existingIdx = this.state.allProfiles.findIndex((p) => p.id === msg.player.id);
        if (existingIdx >= 0) {
          this.state.allProfiles[existingIdx] = {
            ...this.state.allProfiles[existingIdx],
            name: msg.player.name,
            online: true,
            x: msg.player.x,
            z: msg.player.z,
          };
        } else {
          this.state.allProfiles.push({
            id: msg.player.id,
            name: msg.player.name,
            color: msg.player.color,
            online: true,
            clanId: msg.player.clanId,
            stats: { treesChopped: 0, rocksMined: 0, structuresBuilt: 0, cropsHarvested: 0, fishCaught: 0, basesCaptured: 0 },
            x: msg.player.x,
            z: msg.player.z,
            shareLocation: msg.player.shareLocation,
          });
        }
        break;
      }

      case 'player:update': {
        const idx = this.state.players.findIndex((p) => p.id === msg.player.id);
        if (idx >= 0) {
          this.state.players[idx] = msg.player;
        } else {
          this.state.players.push(msg.player);
        }
        const ap = this.state.allProfiles.find((p) => p.id === msg.player.id);
        if (ap) {
          ap.x = msg.player.x;
          ap.z = msg.player.z;
          ap.online = true;
          ap.name = msg.player.name;
          ap.clanId = msg.player.clanId;
        }
        break;
      }

      case 'player:leave':
        this.state.players = this.state.players.filter((p) => p.id !== msg.playerId);
        this.state.allProfiles = this.state.allProfiles.map((p) =>
          p.id === msg.playerId ? { ...p, online: false } : p,
        );
        break;

      case 'inventory:sync':
        if (this.state.profile) {
          this.state.profile = { ...this.state.profile, inventory: msg.inventory, coins: msg.coins };
        }
        break;

      case 'profile:sync':
        this.state.profile = msg.profile;
        break;

      case 'structure:add':
        if (!this.state.structures.some((s) => s.id === msg.structure.id)) {
          this.state.structures = [...this.state.structures, msg.structure];
        }
        break;

      case 'structure:update':
        this.state.structures = this.state.structures.map((s) =>
          s.id === msg.structure.id ? msg.structure : s,
        );
        break;

      case 'structure:remove':
        this.state.structures = this.state.structures.filter((s) => s.id !== msg.id);
        break;

      case 'farm:update': {
        const exists = this.state.farmPlots.some((p) => p.id === msg.plot.id);
        this.state.farmPlots = exists
          ? this.state.farmPlots.map((p) => (p.id === msg.plot.id ? msg.plot : p))
          : [...this.state.farmPlots, msg.plot];
        break;
      }

      case 'farm:remove':
        this.state.farmPlots = this.state.farmPlots.filter((p) => p.id !== msg.id);
        break;

      case 'outpost:update':
        this.state.outposts = this.state.outposts.map((o) => (o.id === msg.outpost.id ? msg.outpost : o));
        break;

      case 'guard:add':
        if (!this.state.hiredGuards.some((g) => g.id === msg.guard.id)) {
          this.state.hiredGuards = [...this.state.hiredGuards, msg.guard];
        }
        break;

      case 'army:sync':
        this.state.hiredGuards = this.state.hiredGuards.map((g) =>
          g.ownerId === msg.ownerId ? { ...g, stance: msg.stance } : g,
        );
        if (msg.ownerId === this.state.playerId && this.state.profile) {
          this.state.profile = { ...this.state.profile, armyStance: msg.stance };
        }
        break;

      case 'chat:new':
        if (!this.state.chats.some((c) => c.id === msg.message.id)) {
          this.state.chats = [...this.state.chats, msg.message].slice(-120);
          if (!this.phoneOpen && msg.message.fromId !== this.state.playerId) {
            this.state.unreadChats += 1;
          }
        }
        break;

      case 'friend:request':
        if (!this.state.friendRequests.some((r) => r.id === msg.request.id)) {
          this.state.friendRequests = [...this.state.friendRequests, msg.request];
        }
        break;

      case 'friend:updated':
        if (this.state.profile) {
          this.state.profile = { ...this.state.profile, friendIds: msg.friendIds };
        }
        this.state.friendRequests = msg.requests;
        break;

      case 'clan:update': {
        const exists = this.state.clans.some((c) => c.id === msg.clan.id);
        this.state.clans = exists
          ? this.state.clans.map((c) => (c.id === msg.clan.id ? msg.clan : c))
          : [...this.state.clans, msg.clan];
        break;
      }

      case 'market:sync':
        this.state.market = msg.market;
        this.state.tradeHistory = msg.tradeHistory;
        break;

      case 'notice':
        this.lastNotice = { level: msg.level, text: msg.text, ts: Date.now() };
        break;

      case 'webrtc:signal':
        void this.handleWebRTCSignal(msg.fromId, msg.fromName, msg.signalType, msg.payload);
        break;
    }

    this.emitWorld(msg);
    this.emit();
  }

  // Gameplay action helpers
  public sendMove(
    x: number,
    y: number,
    z: number,
    yaw: number,
    anim: string,
    hp: number,
    mountedHorseId: string | null = null,
    inBoatId: string | null = null,
  ) {
    this.sendRaw({
      type: 'move',
      x,
      y,
      z,
      yaw,
      anim,
      hp,
      mountedHorseId,
      inBoatId,
      speaking: this.callState.status === 'connected' && !this.callState.muted,
    });
  }

  public sendGather(kind: string, resourceId?: string) {
    this.sendRaw({ type: 'gather', kind, resourceId: resourceId ?? '' });
  }

  public sendCraft(recipeId: string) {
    this.sendRaw({ type: 'craft', recipeId });
  }

  public sendBuyGuard(x: number, z: number, role: 'guard' | 'soldier' = 'guard') {
    this.sendRaw({ type: 'guard:buy', x, z, role });
  }

  public sendUpgradeStat(stat: 'strength' | 'armor' | 'speed') {
    this.sendRaw({ type: 'player:upgrade', stat });
  }

  public sendArmyCommand(stance: SoldierStance) {
    this.sendRaw({ type: 'army:command', stance });
  }

  public sendConsume(itemId: ItemId) {
    this.sendRaw({ type: 'consume', itemId });
  }

  public sendBuild(buildType: BuildPieceType, x: number, y: number, z: number, rotY: number) {
    this.sendRaw({ type: 'build', buildType, x, y, z, rotY });
  }

  public sendStructureAction(id: string, action: 'toggle_door' | 'toggle_lamp' | 'upgrade' | 'repair' | 'damage') {
    this.sendRaw({ type: 'structure:action', id, action });
  }

  public sendFarmAction(plotId: string, action: 'plant' | 'water' | 'fertilize' | 'harvest', crop?: CropType) {
    this.sendRaw({ type: 'farm:action', plotId, action, crop });
  }

  public sendOutpostRaid(outpostId: string, damage = 35) {
    this.sendRaw({ type: 'outpost:raid', outpostId, damage });
  }

  public sendChat(channel: 'global' | 'clan' | 'private', text: string, toId?: string) {
    this.sendRaw({ type: 'chat:send', channel, text, toId });
  }

  public sendFriendRequest(toId: string) {
    this.sendRaw({ type: 'friend:request', toId });
  }

  public sendFriendRespond(requestId: string, accept: boolean) {
    this.sendRaw({ type: 'friend:respond', requestId, accept });
  }

  public sendCreateClan(name: string, tag: string, description: string) {
    this.sendRaw({ type: 'clan:create', name, tag, description });
  }

  public sendJoinClan(clanId: string) {
    this.sendRaw({ type: 'clan:join', clanId });
  }

  public sendMarketList(itemId: ItemId, qty: number, price: number) {
    this.sendRaw({ type: 'market:list', itemId, qty, price });
  }

  public sendMarketBuy(listingId: string) {
    this.sendRaw({ type: 'market:buy', listingId });
  }

  public sendClaimQuest(questId: string) {
    this.sendRaw({ type: 'quest:claim', questId });
  }

  public sendAdoptPet(petType: 'dog' | 'cat' | 'rabbit', petName: string) {
    this.sendRaw({ type: 'pet:adopt', petType, petName });
  }

  public sendUpdateProfile(name: string, shareLocation?: boolean) {
    if (name) savePlayerName(name);
    this.sendRaw({ type: 'profile:update', name, shareLocation });
  }

  public sendMetaSet(partial: { season?: SeasonType; weather?: WeatherType; worldTimeHours?: number }) {
    this.sendRaw({ type: 'meta:set', ...partial });
  }

  // Real WebRTC Voice Call implementation (explicit mic permission only!)
  private createPeerConnection(peerId: string): RTCPeerConnection {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendRaw({ type: 'webrtc:signal', toId: peerId, signalType: 'ice', payload: ev.candidate });
      }
    };
    pc.ontrack = (ev) => {
      if (this.remoteAudio && ev.streams[0]) {
        this.remoteAudio.srcObject = ev.streams[0];
        this.remoteAudio.muted = !this.callState.speakerOn;
        void this.remoteAudio.play().catch(() => {});
      }
    };
    return pc;
  }

  public async startCall(peerId: string, peerName: string) {
    const target = peerId.trim().toUpperCase();
    if (!target || target === this.state.playerId) return;
    this.cleanupCall();
    this.callState = {
      status: 'calling',
      peerId: target,
      peerName,
      muted: false,
      speakerOn: true,
      error: null,
      startedAt: Date.now(),
    };
    this.emit();
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.pc = this.createPeerConnection(target);
      for (const track of this.localStream.getTracks()) {
        this.pc.addTrack(track, this.localStream);
      }
      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);
      this.sendRaw({ type: 'webrtc:signal', toId: target, signalType: 'call-offer', payload: offer });
    } catch {
      this.callState.error = 'Mikrofon ruxsati berilmadi yoki mavjud emas';
      this.emit();
      window.setTimeout(() => this.endCall(), 2400);
    }
  }

  public async acceptCall() {
    if (this.callState.status !== 'incoming' || !this.callState.peerId || !this.pendingOfferSdp) return;
    const peerId = this.callState.peerId;
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.pc = this.createPeerConnection(peerId);
      for (const track of this.localStream.getTracks()) {
        this.pc.addTrack(track, this.localStream);
      }
      await this.pc.setRemoteDescription(new RTCSessionDescription(this.pendingOfferSdp));
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      this.sendRaw({ type: 'webrtc:signal', toId: peerId, signalType: 'call-answer', payload: answer });
      this.callState = { ...this.callState, status: 'connected', startedAt: Date.now(), error: null };
      this.onCallSignal?.('connected');
      this.emit();
    } catch {
      this.callState.error = 'Mikrofon ruxsati berilmadi';
      this.sendRaw({ type: 'webrtc:signal', toId: peerId, signalType: 'call-reject' });
      this.endCall();
    }
  }

  public rejectCall() {
    if (this.callState.peerId) {
      this.sendRaw({ type: 'webrtc:signal', toId: this.callState.peerId, signalType: 'call-reject' });
    }
    this.cleanupCall();
    this.onCallSignal?.('ended');
    this.emit();
  }

  public endCall() {
    if (this.callState.peerId) {
      this.sendRaw({ type: 'webrtc:signal', toId: this.callState.peerId, signalType: 'call-end' });
    }
    this.cleanupCall();
    this.onCallSignal?.('ended');
    this.emit();
  }

  public toggleCallMute() {
    this.callState.muted = !this.callState.muted;
    if (this.localStream) {
      for (const t of this.localStream.getAudioTracks()) t.enabled = !this.callState.muted;
    }
    this.emit();
  }

  public toggleSpeaker() {
    this.callState.speakerOn = !this.callState.speakerOn;
    if (this.remoteAudio) {
      this.remoteAudio.muted = !this.callState.speakerOn;
    }
    this.emit();
  }

  public setVoiceVolume(vol: number) {
    if (this.remoteAudio) {
      this.remoteAudio.volume = Math.max(0, Math.min(1, vol));
    }
  }

  private async handleWebRTCSignal(
    fromId: string,
    fromName: string,
    signalType: string,
    payload: unknown,
  ) {
    if (signalType === 'call-offer') {
      this.pendingOfferSdp = payload as RTCSessionDescriptionInit;
      this.callState = {
        status: 'incoming',
        peerId: fromId,
        peerName: fromName,
        muted: false,
        speakerOn: true,
        error: null,
        startedAt: Date.now(),
      };
      this.onCallSignal?.('incoming');
      this.emit();
    } else if (signalType === 'call-answer' && this.pc) {
      await this.pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
      this.callState = { ...this.callState, status: 'connected', startedAt: Date.now() };
      this.onCallSignal?.('connected');
      this.emit();
    } else if (signalType === 'ice' && this.pc && payload) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(payload as RTCIceCandidateInit));
      } catch {
        // ignore late candidate
      }
    } else if (signalType === 'call-reject' || signalType === 'call-end') {
      this.cleanupCall();
      if (signalType === 'call-reject' && (payload as { reason?: string })?.reason === 'offline') {
        this.lastNotice = { level: 'error', text: `${fromId} hozir oflayn`, ts: Date.now() };
      }
      this.onCallSignal?.('ended');
      this.emit();
    }
  }

  private cleanupCall() {
    this.pendingOfferSdp = null;
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    if (this.localStream) {
      for (const t of this.localStream.getTracks()) t.stop();
      this.localStream = null;
    }
    if (this.remoteAudio) {
      this.remoteAudio.srcObject = null;
    }
    this.callState = {
      status: 'idle',
      peerId: null,
      peerName: null,
      muted: false,
      speakerOn: true,
      error: null,
      startedAt: 0,
    };
  }

  public dispose() {
    this.disposed = true;
    this.cleanupCall();
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
