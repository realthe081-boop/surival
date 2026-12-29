import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Camera,
  Check,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Droplets,
  Eye,
  Home,
  MapPin,
  MessageCircle,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RotateCcw,
  Settings,
  Shield,
  ShoppingBag,
  Sun,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  Wind,
  X,
} from 'lucide-react';
import type { ItemId, SeasonType, WeatherType } from '../../server/types';
import { computeQuestProgressList } from '../../server/validation';
import { t } from '../game/i18n';
import type { GlobalNetworkClient } from '../game/network';
import {
  ITEM_LABELS,
  SEASON_LABELS,
  WEATHER_LABELS,
  type CallState,
  type GameSettings,
  type GraphicsQuality,
  type HudSnapshot,
  type MultiplayerSnapshot,
} from '../game/types';
import {
  ALL_WEATHER_TYPES,
  generateWeatherForecast,
  getIncomingAlertSlot,
  WEATHER_DETAILS,
} from '../game/weatherForecast';
import { LANDMARKS, waterDepthAt } from '../game/worldMath';

type PhoneApp = 'home' | 'contacts' | 'messages' | 'call' | 'map' | 'weather' | 'market' | 'clan' | 'quests' | 'settings';

function WeatherGlyph({ weather, className = 'w-5 h-5' }: { weather: WeatherType; className?: string }) {
  switch (weather) {
    case 'storm':
      return <CloudLightning className={`${className} text-amber-300`} />;
    case 'snow':
      return <CloudSnow className={`${className} text-sky-200`} />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-300`} />;
    case 'rain':
      return <CloudRain className={`${className} text-sky-300`} />;
    case 'cloudy':
      return <Cloud className={`${className} text-stone-300`} />;
    default:
      return <Sun className={`${className} text-amber-300`} />;
  }
}

interface SmartphoneProps {
  mp: MultiplayerSnapshot;
  hud: HudSnapshot;
  callState: CallState;
  settings: GameSettings;
  network: GlobalNetworkClient;
  weatherPreview: WeatherType | null;
  onSetWeatherPreview: (weather: WeatherType | null) => void;
  onUpdateSettings: (next: GameSettings) => void;
  onRallyRaid: (outpostId: string) => void;
  onOpenPhoto: () => void;
  onClose: () => void;
}

export const Smartphone: React.FC<SmartphoneProps> = ({
  mp,
  hud,
  callState,
  settings,
  network,
  weatherPreview,
  onSetWeatherPreview,
  onUpdateSettings,
  onRallyRaid,
  onOpenPhoto,
  onClose,
}) => {
  const [app, setApp] = useState<PhoneApp>(callState.status !== 'idle' ? 'call' : 'home');
  const [weatherMode, setWeatherMode] = useState<'preview' | 'global'>('preview');
  const [searchId, setSearchId] = useState('');
  const [chatText, setChatText] = useState('');
  const [chatChannel, setChatChannel] = useState<'global' | 'clan' | 'private'>('global');
  const [privatePeerId, setPrivatePeerId] = useState<string>('');
  const [dialId, setDialId] = useState('');
  const [sellItem, setSellItem] = useState<ItemId>('wood');
  const [sellQty, setSellQty] = useState(5);
  const [sellPrice, setSellPrice] = useState(40);
  const [clanName, setClanName] = useState('');
  const [clanTag, setClanTag] = useState('');
  const mapCanvasRef = useRef<HTMLCanvasElement>(null);

  const lang = settings.lang;
  const profile = mp.profile;
  const myClan = mp.clans.find((c) => c.id === profile?.clanId) ?? null;

  useEffect(() => {
    if (callState.status === 'incoming' || callState.status === 'connected') {
      setApp('call');
    }
  }, [callState.status]);

  // Draw live interactive GPS world map
  useEffect(() => {
    if (app !== 'map' || !mapCanvasRef.current) return;
    const canvas = mapCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const worldRange = 320;
    const toX = (wx: number) => ((wx + worldRange) / (worldRange * 2)) * w;
    const toY = (wz: number) => ((wz + worldRange) / (worldRange * 2)) * h;

    // Terrain & water sample
    const step = 6;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const wx = (x / w) * worldRange * 2 - worldRange;
        const wz = (y / h) * worldRange * 2 - worldRange;
        const wd = waterDepthAt(wx, wz);
        if (wd > 0.2) ctx.fillStyle = wd > 2.5 ? '#16639e' : '#35b4d1';
        else if (wz < -75) ctx.fillStyle = '#9aaeb8';
        else ctx.fillStyle = '#3b6e35';
        ctx.fillRect(x, y, step, step);
      }
    }

    // Outposts
    for (const op of mp.outposts) {
      const ox = toX(op.x);
      const oy = toY(op.z);
      ctx.fillStyle = op.ownerId === mp.playerId ? '#34d399' : '#f87171';
      ctx.beginPath();
      ctx.arc(ox, oy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px sans-serif';
      ctx.fillText(op.name, ox + 8, oy + 3);
    }

    // Landmarks
    ctx.fillStyle = '#7de8ff';
    ctx.fillRect(toX(LANDMARKS.waterfall.x) - 4, toY(LANDMARKS.waterfall.z) - 4, 8, 8);
    ctx.fillStyle = '#d4a36a';
    ctx.fillRect(toX(LANDMARKS.cabin.x) - 4, toY(LANDMARKS.cabin.z) - 4, 8, 8);

    // Other online players sharing location
    for (const pl of mp.players) {
      if (pl.id === mp.playerId || !pl.shareLocation) continue;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(toX(pl.x), toY(pl.z), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Local player arrow
    const px = toX(hud.x);
    const py = toY(hud.z);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [app, hud.x, hud.z, mp.outposts, mp.playerId, mp.players]);

  const now = new Date();
  const clockStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const forecast = generateWeatherForecast(
    mp.meta.dayCount,
    mp.meta.worldTimeHours,
    mp.meta.season,
    mp.meta.weather,
    6,
  );
  const incomingAlert = getIncomingAlertSlot(forecast);
  const activeWeather: WeatherType = weatherPreview ?? mp.meta.weather;
  const activeDetails = WEATHER_DETAILS[activeWeather];

  const apps: Array<{ id: PhoneApp; label: string; icon: React.ReactNode; bg: string; badge?: number }> = [
    { id: 'contacts', label: t(lang, 'contacts'), icon: <Users className="w-5 h-5" />, bg: 'bg-sky-600', badge: mp.friendRequests.filter((r) => r.toId === mp.playerId && r.status === 'pending').length },
    { id: 'messages', label: t(lang, 'messages'), icon: <MessageCircle className="w-5 h-5" />, bg: 'bg-emerald-600' },
    { id: 'call', label: t(lang, 'calling'), icon: <Phone className="w-5 h-5" />, bg: 'bg-teal-600' },
    { id: 'map', label: t(lang, 'gpsMap'), icon: <MapPin className="w-5 h-5" />, bg: 'bg-amber-600' },
    { id: 'weather', label: t(lang, 'weather'), icon: <WeatherGlyph weather={activeWeather} className="w-5 h-5 text-white" />, bg: 'bg-cyan-600', badge: incomingAlert ? 1 : 0 },
    { id: 'market', label: t(lang, 'market'), icon: <ShoppingBag className="w-5 h-5" />, bg: 'bg-orange-600' },
    { id: 'clan', label: t(lang, 'clan'), icon: <Shield className="w-5 h-5" />, bg: 'bg-indigo-600' },
    { id: 'quests', label: t(lang, 'quests'), icon: <Trophy className="w-5 h-5" />, bg: 'bg-yellow-600' },
    { id: 'settings', label: t(lang, 'settings'), icon: <Settings className="w-5 h-5" />, bg: 'bg-stone-600' },
  ];

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = chatText.trim();
    if (!txt) return;
    if (chatChannel === 'private' && !privatePeerId) return;
    network.sendChat(chatChannel, txt, chatChannel === 'private' ? privatePeerId : undefined);
    setChatText('');
  };

  const quests = profile ? computeQuestProgressList(profile) : [];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center sm:justify-end sm:pr-6 pointer-events-auto" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[340px] max-w-[94vw] h-[540px] max-h-[90vh] rounded-[30px] overflow-hidden flex flex-col animate-phone-in border-[3px] border-stone-600/80 shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
        style={{ background: '#0e171a' }}
      >
        {/* Status Bar */}
        <div className="px-4 py-2 flex items-center justify-between text-[11px] font-mono-num text-stone-200 bg-black/40 border-b border-white/10">
          <span>{clockStr}</span>
          <span className="font-sans font-semibold text-emerald-300 truncate max-w-[130px]">{mp.playerId}</span>
          <div className="flex items-center gap-1.5">
            <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            <BatteryCharging className="w-4 h-4 text-emerald-400" />
            <button type="button" onClick={onClose} aria-label="Close phone" className="ml-1 text-stone-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* App Content */}
        <div className="flex-1 overflow-y-auto safe-scroll p-3 flex flex-col gap-2.5">
          {app === 'home' && (
            <div className="flex flex-col gap-3 h-full justify-between">
              <div className="rounded-2xl p-3.5 bg-gradient-to-br from-emerald-900/90 via-teal-900/80 to-sky-900/90 border border-white/10 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] text-emerald-200/90 uppercase tracking-wider">{t(lang, 'globalServer')}</div>
                  <div className="font-display text-3xl font-bold text-white mt-0.5 tabular-nums">{clockStr}</div>
                  <div className="text-[11px] text-stone-200 mt-1 font-mono-num">
                    {t(lang, 'serverOnline')}: {mp.serverStats.onlineCount}/{mp.serverStats.maxCapacity} · {hud.pingMs}ms
                  </div>
                  <div className="text-[11px] text-amber-300 mt-0.5 font-mono-num">
                    {profile?.name} · {profile?.coins ?? 0} {t(lang, 'coins')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setApp('weather')}
                  className="shrink-0 rounded-xl bg-black/30 hover:bg-black/45 border border-white/10 px-2.5 py-2 flex flex-col items-center gap-0.5 cursor-pointer transition"
                >
                  <WeatherGlyph weather={activeWeather} className="w-5 h-5" />
                  <span className="text-xs font-mono-num font-bold text-white">{mp.meta.temperatureC + activeDetails.tempDeltaC}°</span>
                  <span className="text-[9px] text-stone-300">{WEATHER_LABELS[activeWeather][lang]}</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {apps.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setApp(item.id)}
                    className="relative flex flex-col items-center gap-1 cursor-pointer group py-0.5"
                  >
                    <div className={`w-11 h-11 rounded-2xl ${item.bg} flex items-center justify-center text-white shadow-md group-active:scale-95 transition`}>
                      {item.icon}
                    </div>
                    {item.badge ? (
                      <span className="absolute -top-0.5 right-4 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                        {item.badge}
                      </span>
                    ) : null}
                    <span className="text-[10px] text-stone-200 truncate w-full text-center">{item.label}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onOpenPhoto}
                className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/18 text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4 text-amber-300" />
                {t(lang, 'photo')}
              </button>
            </div>
          )}

          {app === 'contacts' && (
            <div className="flex flex-col gap-2.5">
              <div className="text-sm font-bold text-white">{t(lang, 'contacts')}</div>
              <div className="flex gap-1.5">
                <input
                  value={searchId}
                  onChange={(e) => setSearchId(e.target.value)}
                  placeholder={t(lang, 'searchById')}
                  className="flex-1 bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (searchId.trim()) {
                      network.sendFriendRequest(searchId.trim());
                      setSearchId('');
                    }
                  }}
                  className="px-3 py-2 rounded-xl bg-emerald-500 text-stone-950 text-xs font-bold cursor-pointer"
                >
                  {t(lang, 'addFriend')}
                </button>
              </div>

              {/* Pending incoming requests */}
              {mp.friendRequests
                .filter((r) => r.toId === mp.playerId && r.status === 'pending')
                .map((req) => (
                  <div key={req.id} className="rounded-xl bg-amber-500/15 border border-amber-400/30 p-2 flex items-center justify-between">
                    <div className="text-xs text-amber-100">
                      <div className="font-semibold">{req.fromName}</div>
                      <div className="font-mono-num text-[10px] opacity-80">{req.fromId}</div>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => network.sendFriendRespond(req.id, true)}
                        className="px-2 py-1 rounded bg-emerald-500 text-stone-950 text-[10px] font-bold cursor-pointer"
                      >
                        {t(lang, 'accept')}
                      </button>
                      <button
                        type="button"
                        onClick={() => network.sendFriendRespond(req.id, false)}
                        className="px-2 py-1 rounded bg-rose-500/70 text-white text-[10px] cursor-pointer"
                      >
                        {t(lang, 'reject')}
                      </button>
                    </div>
                  </div>
                ))}

              {/* Active players & profiles */}
              <div className="text-[10px] uppercase tracking-wider text-stone-400 mt-1">
                {t(lang, 'serverOnline')}: {mp.players.length}
              </div>
              {mp.allProfiles
                .filter((p) => p.id !== mp.playerId)
                .map((p) => {
                  const isFriend = profile?.friendIds.includes(p.id);
                  return (
                    <div key={p.id} className="rounded-xl bg-white/6 border border-white/10 p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {p.name} {isFriend ? '★' : ''}
                        </div>
                        <div className="text-[10px] font-mono-num text-stone-400">
                          {p.id} · {p.online ? 'ONLAYN' : 'OFLAYN'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setChatChannel('private');
                            setPrivatePeerId(p.id);
                            setApp('messages');
                          }}
                          aria-label="Message"
                          className="p-1.5 rounded-lg bg-emerald-600/80 text-white cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void network.startCall(p.id, p.name);
                            setApp('call');
                          }}
                          aria-label="Call"
                          className="p-1.5 rounded-lg bg-sky-600/80 text-white cursor-pointer"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </button>
                        {!isFriend && (
                          <button
                            type="button"
                            onClick={() => network.sendFriendRequest(p.id)}
                            className="px-2 py-1 rounded-lg bg-white/12 text-[10px] text-white cursor-pointer"
                          >
                            +
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {app === 'messages' && (
            <div className="flex flex-col h-full gap-2">
              <div className="flex gap-1 bg-black/40 p-1 rounded-xl">
                {(['global', 'clan', 'private'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setChatChannel(ch)}
                    className={`flex-1 py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                      chatChannel === ch ? 'bg-emerald-500 text-stone-950' : 'text-stone-300'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
              {chatChannel === 'private' && (
                <input
                  value={privatePeerId}
                  onChange={(e) => setPrivatePeerId(e.target.value.toUpperCase())}
                  placeholder="US-1234"
                  className="bg-black/40 border border-white/15 rounded-lg px-2.5 py-1.5 text-[11px] font-mono-num text-white"
                />
              )}
              <div className="flex-1 overflow-y-auto safe-scroll flex flex-col gap-1.5 pr-1">
                {mp.chats
                  .filter((c) => {
                    if (chatChannel === 'global') return c.channel === 'global';
                    if (chatChannel === 'clan') return c.channel === 'clan';
                    return (
                      c.channel === 'private' &&
                      (c.fromId === privatePeerId || c.toId === privatePeerId)
                    );
                  })
                  .map((c) => {
                    const mine = c.fromId === mp.playerId;
                    return (
                      <div
                        key={c.id}
                        className={`rounded-xl px-2.5 py-1.5 text-xs max-w-[88%] ${
                          mine ? 'self-end bg-emerald-600/80 text-white' : 'self-start bg-white/10 text-stone-100'
                        }`}
                      >
                        {!mine && (
                          <div className="text-[10px] font-semibold text-amber-300">{c.fromName}</div>
                        )}
                        <div className="break-words">{c.text}</div>
                      </div>
                    );
                  })}
              </div>
              <form onSubmit={handleSendChat} className="flex gap-1.5">
                <input
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder={t(lang, 'writeMessage')}
                  className="flex-1 bg-black/45 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl bg-emerald-500 text-stone-950 text-xs font-bold cursor-pointer"
                >
                  {t(lang, 'send')}
                </button>
              </form>
            </div>
          )}

          {app === 'call' && (
            <div className="flex flex-col items-center justify-center gap-4 h-full text-center">
              {callState.status === 'idle' ? (
                <>
                  <div className="w-16 h-16 rounded-full bg-teal-600/30 border border-teal-400/50 flex items-center justify-center text-teal-300">
                    <Phone className="w-8 h-8" />
                  </div>
                  <div className="text-sm font-bold text-white">{t(lang, 'voiceChat')} (WebRTC)</div>
                  <input
                    value={dialId}
                    onChange={(e) => setDialId(e.target.value.toUpperCase())}
                    placeholder="US-1234"
                    className="w-full max-w-[210px] text-center bg-black/45 border border-white/15 rounded-xl px-3 py-2.5 text-sm font-mono-num text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void network.startCall(dialId, dialId)}
                    className="px-6 py-2.5 rounded-full bg-emerald-500 text-stone-950 font-bold text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <Phone className="w-4 h-4" />
                    {t(lang, 'calling')}
                  </button>
                  <p className="text-[11px] text-stone-400 px-3">
                    {lang === 'uz'
                      ? 'Mikrofon ruxsati faqat qo\'ng\'iroq tugmasini bosganingizda so\'raladi.'
                      : 'Microphone permission is requested only when you start or answer a call.'}
                  </p>
                </>
              ) : (
                <>
                  <div className="text-xs uppercase tracking-widest text-emerald-300">
                    {callState.status === 'incoming'
                      ? (lang === 'uz' ? 'Kiruvchi qo\'ng\'iroq' : 'Incoming Call')
                      : callState.status === 'calling'
                        ? (lang === 'uz' ? 'Qo\'ng\'iroq qilinmoqda...' : 'Calling...')
                        : (lang === 'uz' ? 'Ulangan' : 'Connected')}
                  </div>
                  <div className="text-xl font-bold text-white">{callState.peerName || callState.peerId}</div>
                  {callState.error && <div className="text-xs text-rose-400">{callState.error}</div>}
                  <div className="flex items-center gap-3 mt-2">
                    {callState.status === 'incoming' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void network.acceptCall()}
                          className="w-12 h-12 rounded-full bg-emerald-500 text-stone-950 flex items-center justify-center cursor-pointer"
                        >
                          <Phone className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => network.rejectCall()}
                          className="w-12 h-12 rounded-full bg-rose-500 text-white flex items-center justify-center cursor-pointer"
                        >
                          <PhoneOff className="w-5 h-5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => network.toggleCallMute()}
                          className="w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
                        >
                          {callState.muted ? <MicOff className="w-5 h-5 text-rose-300" /> : <Mic className="w-5 h-5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => network.toggleSpeaker()}
                          className="w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
                        >
                          {callState.speakerOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5 text-amber-300" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => network.endCall()}
                          className="w-12 h-12 rounded-full bg-rose-500 text-white flex items-center justify-center cursor-pointer"
                        >
                          <PhoneOff className="w-5 h-5" />
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {app === 'map' && (
            <div className="flex flex-col gap-2">
              <div className="text-sm font-bold text-white flex items-center justify-between">
                <span>{t(lang, 'gpsMap')}</span>
                <span className="text-[10px] font-mono-num text-amber-300">
                  {hud.x}, {hud.z}
                </span>
              </div>
              <canvas
                ref={mapCanvasRef}
                width={290}
                height={290}
                className="w-full rounded-2xl border border-white/15"
              />
              <div className="grid grid-cols-2 gap-1.5 text-[10px] text-stone-300">
                <div>🟠 Siz / You</div>
                <div>🟡 Do'st / Friend</div>
                <div>🔴 Raqib baza / Outpost</div>
                <div>🩵 Sharshara / Waterfall</div>
              </div>
            </div>
          )}

          {app === 'weather' && (
            <div className="flex flex-col gap-1.5 text-xs">
              {/* Current Conditions Hero */}
              <div
                className={`rounded-2xl p-2.5 border ${
                  activeWeather === 'storm'
                    ? 'bg-gradient-to-br from-slate-900 via-slate-800 to-amber-950/70 border-amber-400/40'
                    : activeWeather === 'snow'
                      ? 'bg-gradient-to-br from-sky-950 via-slate-800 to-sky-900/70 border-sky-300/40'
                      : activeWeather === 'fog'
                        ? 'bg-gradient-to-br from-slate-800 via-stone-800 to-slate-900 border-slate-400/40'
                        : 'bg-gradient-to-br from-sky-950 via-teal-950 to-slate-900 border-sky-400/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[9px] uppercase tracking-wider text-stone-300">
                        {SEASON_LABELS[mp.meta.season][lang]} · {t(lang, 'weather')}
                      </span>
                      {weatherPreview && (
                        <span className="text-[8px] uppercase px-1.5 py-0.5 rounded bg-sky-500/35 text-sky-100 font-semibold">
                          {t(lang, 'previewActive')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="font-display text-2xl font-bold text-white leading-none font-mono-num">
                        {mp.meta.temperatureC + activeDetails.tempDeltaC}°C
                      </span>
                      <span className="text-xs font-semibold text-sky-200">
                        {WEATHER_LABELS[activeWeather][lang]}
                      </span>
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-black/30 border border-white/10">
                    <WeatherGlyph weather={activeWeather} className="w-6 h-6" />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1 mt-2 pt-1.5 border-t border-white/10 text-[10px] font-mono-num">
                  <div className="flex items-center justify-center gap-1 rounded-lg bg-black/25 py-1 px-1">
                    <Wind className="w-3 h-3 text-sky-300 shrink-0" />
                    <span className="text-white font-semibold">{activeDetails.windKmh}km/h</span>
                  </div>
                  <div className="flex items-center justify-center gap-1 rounded-lg bg-black/25 py-1 px-1">
                    <Eye className="w-3 h-3 text-emerald-300 shrink-0" />
                    <span className="text-white font-semibold">{activeDetails.visibilityM}m</span>
                  </div>
                  <div className="flex items-center justify-center gap-1 rounded-lg bg-black/25 py-1 px-1">
                    <Droplets className="w-3 h-3 text-cyan-300 shrink-0" />
                    <span className="text-white font-semibold">{activeDetails.precipChance}%</span>
                  </div>
                </div>
                <div className="mt-1.5 text-[10px] text-stone-200/90 leading-tight truncate">
                  {lang === 'uz' ? activeDetails.tipUz : activeDetails.tipEn}
                </div>
              </div>

              {/* Incoming Storm / Snow / Fog Alert */}
              {incomingAlert ? (
                <div
                  className={`rounded-xl px-2 py-1.5 border flex items-center gap-2 ${
                    incomingAlert.weather === 'storm'
                      ? 'bg-amber-500/15 border-amber-400/40 text-amber-100'
                      : 'bg-sky-500/15 border-sky-400/40 text-sky-100'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[9px] font-bold uppercase tracking-wide leading-tight">
                      {t(lang, 'incomingAlert')} · {incomingAlert.timeLabel}
                    </div>
                    <div className="text-[10px] truncate leading-tight">
                      {WEATHER_LABELS[incomingAlert.weather][lang]} ({incomingAlert.precipChance}% · {incomingAlert.windKmh} km/h)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setWeatherMode('preview');
                      onSetWeatherPreview(incomingAlert.weather);
                    }}
                    className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[9px] font-semibold text-white shrink-0 cursor-pointer"
                  >
                    {t(lang, 'previewActive')}
                  </button>
                </div>
              ) : (
                <div className="rounded-xl px-2.5 py-1 bg-white/5 border border-white/10 text-[10px] text-stone-300 text-center">
                  {t(lang, 'noAlerts')}
                </div>
              )}

              {/* 6-Hour Forecast Viewer */}
              <div>
                <div className="text-[9px] uppercase tracking-wider text-stone-400 mb-1 font-semibold">
                  {t(lang, 'forecast')} (6h)
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {forecast.map((slot) => {
                    const isHazard = slot.weather === 'storm' || slot.weather === 'snow' || slot.weather === 'fog';
                    return (
                      <button
                        key={slot.offsetHours}
                        type="button"
                        onClick={() => {
                          if (weatherMode === 'preview') onSetWeatherPreview(slot.weather);
                          else {
                            onSetWeatherPreview(null);
                            network.sendMetaSet({ weather: slot.weather });
                          }
                        }}
                        className={`rounded-lg py-1 px-1 border flex flex-col items-center gap-0.5 cursor-pointer transition hover:bg-white/12 ${
                          isHazard
                            ? 'bg-amber-500/10 border-amber-400/35'
                            : 'bg-white/6 border-white/10'
                        }`}
                      >
                        <span className="text-[8px] font-mono-num text-stone-300 leading-none">{slot.timeLabel}</span>
                        <WeatherGlyph weather={slot.weather} className="w-3.5 h-3.5" />
                        <span className="text-[9px] font-semibold text-white leading-none truncate w-full text-center">
                          {WEATHER_LABELS[slot.weather][lang]}
                        </span>
                        <span className="text-[8px] font-mono-num text-sky-200 leading-none">
                          {slot.tempC}° · {slot.precipChance}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Weather Toggle & Preview Mode Switch */}
              <div className="rounded-xl bg-black/35 border border-white/10 p-1.5 flex flex-col gap-1.5">
                <div className="grid grid-cols-2 gap-1 bg-black/40 p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setWeatherMode('preview')}
                    className={`py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                      weatherMode === 'preview' ? 'bg-sky-500 text-stone-950' : 'text-stone-300'
                    }`}
                  >
                    {t(lang, 'previewLocal')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWeatherMode('global')}
                    className={`py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                      weatherMode === 'global' ? 'bg-emerald-500 text-stone-950' : 'text-stone-300'
                    }`}
                  >
                    {t(lang, 'globalSync')}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {ALL_WEATHER_TYPES.map((w) => {
                    const selected = activeWeather === w;
                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() => {
                          if (weatherMode === 'preview') {
                            onSetWeatherPreview(w);
                          } else {
                            onSetWeatherPreview(null);
                            network.sendMetaSet({ weather: w });
                          }
                        }}
                        className={`py-1 px-1 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition ${
                          selected
                            ? weatherMode === 'preview'
                              ? 'bg-sky-400 text-stone-950'
                              : 'bg-emerald-400 text-stone-950'
                            : 'bg-white/10 text-stone-200 hover:bg-white/18'
                        }`}
                      >
                        <WeatherGlyph weather={w} className={`w-3 h-3 ${selected ? 'text-stone-950' : ''}`} />
                        <span className="truncate">{WEATHER_LABELS[w][lang]}</span>
                      </button>
                    );
                  })}
                </div>

                {weatherPreview && (
                  <button
                    type="button"
                    onClick={() => onSetWeatherPreview(null)}
                    className="w-full py-1 rounded-lg bg-white/12 hover:bg-white/20 text-[10px] font-semibold text-amber-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {t(lang, 'resetLive')} ({WEATHER_LABELS[mp.meta.weather][lang]})
                  </button>
                )}
              </div>
            </div>
          )}

          {app === 'market' && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{t(lang, 'market')}</span>
                <span className="text-xs font-mono-num text-amber-300">{profile?.coins ?? 0} 💰</span>
              </div>
              <div className="rounded-xl bg-white/6 p-2 flex flex-col gap-1.5 border border-white/10">
                <div className="text-[10px] text-stone-300 font-semibold">{t(lang, 'sell')}</div>
                <div className="flex gap-1">
                  <select
                    value={sellItem}
                    onChange={(e) => setSellItem(e.target.value as ItemId)}
                    className="flex-1 bg-black/50 border border-white/15 rounded-lg px-2 py-1 text-[11px] text-white"
                  >
                    {Object.entries(profile?.inventory ?? {})
                      .filter(([, q]) => (q ?? 0) > 0)
                      .map(([k, q]) => (
                        <option key={k} value={k}>
                          {ITEM_LABELS[k as ItemId]?.[lang] ?? k} ({q})
                        </option>
                      ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={sellQty}
                    onChange={(e) => setSellQty(Math.max(1, Number(e.target.value)))}
                    className="w-12 bg-black/50 border border-white/15 rounded-lg px-1.5 py-1 text-[11px] text-white font-mono-num"
                  />
                  <input
                    type="number"
                    min={1}
                    value={sellPrice}
                    onChange={(e) => setSellPrice(Math.max(1, Number(e.target.value)))}
                    className="w-14 bg-black/50 border border-white/15 rounded-lg px-1.5 py-1 text-[11px] text-amber-300 font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() => network.sendMarketList(sellItem, sellQty, sellPrice)}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 text-stone-950 text-[11px] font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
              {mp.market.map((m) => (
                <div key={m.id} className="rounded-xl bg-white/6 border border-white/10 p-2 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-white">
                      {ITEM_LABELS[m.itemId]?.[lang] ?? m.itemId} × {m.qty}
                    </div>
                    <div className="text-[10px] text-stone-400">{m.sellerName}</div>
                  </div>
                  <button
                    type="button"
                    disabled={m.sellerId === mp.playerId}
                    onClick={() => network.sendMarketBuy(m.id)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 disabled:bg-stone-600 text-stone-950 text-[11px] font-bold font-mono-num cursor-pointer"
                  >
                    {m.price} 💰
                  </button>
                </div>
              ))}
            </div>
          )}

          {app === 'clan' && (
            <div className="flex flex-col gap-2.5">
              <div className="text-sm font-bold text-white">{t(lang, 'clan')}</div>
              {myClan ? (
                <div className="rounded-xl bg-indigo-900/40 border border-indigo-400/30 p-3 text-xs text-stone-100">
                  <div className="font-bold text-base text-white">[{myClan.tag}] {myClan.name}</div>
                  <div className="text-stone-300 mt-1">{myClan.description}</div>
                  <div className="mt-2 font-mono-num text-indigo-200">
                    A'zolar: {myClan.memberIds.length} · Bazalar: {myClan.capturedBases}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-white/6 border border-white/10 p-2.5 flex flex-col gap-2">
                  <input
                    value={clanName}
                    onChange={(e) => setClanName(e.target.value)}
                    placeholder={lang === 'uz' ? 'Klan nomi' : 'Clan name'}
                    className="bg-black/40 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    value={clanTag}
                    onChange={(e) => setClanTag(e.target.value.toUpperCase().slice(0, 5))}
                    placeholder="TAG (UZB)"
                    className="bg-black/40 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white font-mono-num"
                  />
                  <button
                    type="button"
                    onClick={() => network.sendCreateClan(clanName, clanTag, 'Survival clan')}
                    className="py-1.5 rounded-lg bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                  >
                    {lang === 'uz' ? 'Klan yaratish' : 'Create Clan'}
                  </button>
                </div>
              )}
              {mp.clans.map((c) => (
                <div key={c.id} className="rounded-xl bg-white/6 border border-white/10 p-2 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-white">[{c.tag}] {c.name}</div>
                    <div className="text-[10px] text-stone-400 font-mono-num">{c.memberIds.length} · {c.capturedBases} bases</div>
                  </div>
                  {!profile?.clanId && (
                    <button
                      type="button"
                      onClick={() => network.sendJoinClan(c.id)}
                      className="px-2.5 py-1 rounded bg-indigo-500 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Join
                    </button>
                  )}
                </div>
              ))}

              {/* Co-op Base Raiding list */}
              <div className="pt-2 mt-1 border-t border-white/10 flex flex-col gap-1.5">
                <div className="text-xs font-bold text-rose-300">{t(lang, 'coopRaid')}</div>
                {mp.outposts.map((op) => {
                  const allied =
                    op.ownerId === mp.playerId ||
                    (Boolean(profile?.clanId) && op.clanId === profile?.clanId);
                  const hpPct = Math.round((op.hp / Math.max(1, op.maxHp)) * 100);
                  return (
                    <div
                      key={op.id}
                      className="rounded-xl bg-white/6 border border-white/10 p-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{op.name}</div>
                        <div className="text-[10px] font-mono-num text-stone-300">
                          {op.ownerName ? op.ownerName : lang === 'uz' ? 'Raqib' : 'Enemy'} · {hpPct}% HP
                        </div>
                      </div>
                      {allied ? (
                        <span className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold shrink-0">
                          {lang === 'uz' ? 'Sizniki' : 'Allied'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onRallyRaid(op.id);
                            onClose();
                          }}
                          className="px-2.5 py-1 rounded bg-rose-500 hover:bg-rose-400 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                        >
                          {t(lang, 'rallyBtn')}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {app === 'quests' && (
            <div className="flex flex-col gap-2">
              <div className="text-sm font-bold text-white">{t(lang, 'quests')}</div>
              {quests.map((q) => {
                const done = q.progress >= q.target;
                return (
                  <div key={q.id} className="rounded-xl bg-white/6 border border-white/10 p-2.5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">{lang === 'uz' ? q.titleUz : q.titleEn}</span>
                      <span className="font-mono-num text-amber-300">+{q.rewardCoins}💰</span>
                    </div>
                    <div className="text-[10px] text-stone-400">{lang === 'uz' ? q.descUz : q.descEn}</div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-black/50 overflow-hidden">
                        <div className="h-full bg-amber-400" style={{ width: `${Math.min(100, (q.progress / q.target) * 100)}%` }} />
                      </div>
                      <span className="text-[10px] font-mono-num text-stone-200">{q.progress}/{q.target}</span>
                      {done && !q.claimed && (
                        <button
                          type="button"
                          onClick={() => network.sendClaimQuest(q.id)}
                          className="px-2 py-0.5 rounded bg-emerald-500 text-stone-950 text-[10px] font-bold cursor-pointer"
                        >
                          {t(lang, 'claim')}
                        </button>
                      )}
                      {q.claimed && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {app === 'settings' && (
            <div className="flex flex-col gap-3 text-xs">
              <div className="text-sm font-bold text-white">{t(lang, 'settings')}</div>

              <div>
                <div className="text-stone-400 mb-1">{t(lang, 'language')}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['uz', 'en'] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, lang: l })}
                      className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                        settings.lang === l ? 'bg-amber-400 text-stone-950' : 'bg-white/10 text-stone-200'
                      }`}
                    >
                      {l === 'uz' ? 'O\'zbekcha' : 'English'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-stone-400 mb-1">{t(lang, 'graphics')}</div>
                <div className="grid grid-cols-4 gap-1">
                  {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, quality: q })}
                      className={`py-1.5 rounded-lg uppercase text-[10px] font-bold cursor-pointer ${
                        settings.quality === q ? 'bg-emerald-400 text-stone-950' : 'bg-white/10 text-stone-300'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-stone-400 mb-1">{t(lang, 'cameraMode')}</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['third', 'first'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, cameraMode: m })}
                      className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                        settings.cameraMode === m ? 'bg-sky-400 text-stone-950' : 'bg-white/10 text-stone-200'
                      }`}
                    >
                      {m === 'third' ? t(lang, 'thirdPerson') : t(lang, 'firstPerson')}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-stone-400 mb-1">
                  <span>{t(lang, 'sensitivity')}</span>
                  <span className="font-mono-num text-white">{settings.sensitivity.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.1}
                  value={settings.sensitivity}
                  onChange={(e) => onUpdateSettings({ ...settings, sensitivity: Number(e.target.value) })}
                  className="w-full accent-amber-400"
                />
              </div>

              <div>
                <div className="text-stone-400 mb-1">{t(lang, 'season')} (Server sync)</div>
                <div className="grid grid-cols-4 gap-1">
                  {(['spring', 'summer', 'autumn', 'winter'] as SeasonType[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => network.sendMetaSet({ season: s })}
                      className={`py-1 rounded-lg text-[10px] font-semibold cursor-pointer ${
                        mp.meta.season === s ? 'bg-amber-400 text-stone-950' : 'bg-white/10 text-stone-200'
                      }`}
                    >
                      {SEASON_LABELS[s][lang]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-stone-400 mb-1">{t(lang, 'weather')} (Server sync)</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['clear', 'rain', 'storm', 'fog', 'snow', 'cloudy'] as WeatherType[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => network.sendMetaSet({ weather: w })}
                      className={`py-1 rounded-lg text-[10px] font-semibold cursor-pointer ${
                        mp.meta.weather === w ? 'bg-sky-400 text-stone-950' : 'bg-white/10 text-stone-200'
                      }`}
                    >
                      {WEATHER_LABELS[w][lang]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Home Bar */}
        <div className="py-2 bg-black/50 border-t border-white/10 flex items-center justify-center">
          <button
            type="button"
            onClick={() => setApp('home')}
            aria-label={t(lang, 'home')}
            className="px-6 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            {t(lang, 'home')}
          </button>
        </div>
      </div>
    </div>
  );
};
