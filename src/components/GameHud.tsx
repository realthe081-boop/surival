import React from 'react';
import {
  Backpack,
  Camera,
  Eye,
  Flame,
  Hammer,
  Pause,
  Smartphone as PhoneIcon,
  Smile,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { WeatherType } from '../../server/types';
import { t } from '../game/i18n';
import {
  HOTBAR_SLOTS,
  SEASON_LABELS,
  WEATHER_LABELS,
  type CameraMode,
  type HudSnapshot,
  type Language,
  type MultiplayerSnapshot,
} from '../game/types';

interface GameHudProps {
  lang: Language;
  hud: HudSnapshot;
  mp: MultiplayerSnapshot;
  weatherPreview?: WeatherType | null;
  muted: boolean;
  cameraMode: CameraMode;
  onSelectHotbar: (idx: number) => void;
  onOpenPhone: () => void;
  onOpenBag: () => void;
  onToggleBuild: () => void;
  onOpenEmote: () => void;
  onOpenPhoto: () => void;
  onOpenPause: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleLantern: () => void;
  onFarmAction: (act: 'water' | 'fertilize') => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  lang,
  hud,
  mp,
  weatherPreview = null,
  muted,
  cameraMode,
  onSelectHotbar,
  onOpenPhone,
  onOpenBag,
  onToggleBuild,
  onOpenEmote,
  onOpenPhoto,
  onOpenPause,
  onToggleMute,
  onToggleCamera,
  onToggleLantern,
  onFarmAction,
}) => {
  const hr = Math.floor(mp.meta.worldTimeHours);
  const mn = Math.floor((mp.meta.worldTimeHours - hr) * 60);
  const timeStr = `${String(hr).padStart(2, '0')}:${String(mn).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-3.5">
      {/* Top Perimeter Row */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Compact Survival Status + World Info */}
        <div className="flex flex-col gap-1 shrink-0">
          <div className="hud-surface rounded-xl px-2.5 py-1.5 sm:px-3 sm:py-2 flex flex-col gap-1 sm:gap-1.5 w-[156px] sm:w-[202px]">
            <div className="flex items-center gap-1.5 pb-0.5 border-b border-white/10">
              <span className="px-1.5 py-0.5 rounded bg-amber-400/90 text-stone-950 text-[9px] font-bold font-mono-num shrink-0">
                LV {hud.level}
              </span>
              <div className="flex-1 h-1.5 rounded-full bg-black/50 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-300 transition-transform duration-200 origin-left"
                  style={{ width: '100%', transform: `scaleX(${Math.max(0, Math.min(1, hud.xpProgress))})` }}
                />
              </div>
            </div>
            <StatBar label={t(lang, 'hp')} value={hud.hp} max={hud.maxHp} color="#e8584c" />
            <StatBar label={t(lang, 'stamina')} value={hud.stamina} max={100} color="#45c97a" />
            <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
              <StatBar label={t(lang, 'hunger')} value={hud.hunger} max={100} color="#eda03e" compact />
              <StatBar label={t(lang, 'thirst')} value={hud.thirst} max={100} color="#3fbcf0" compact />
            </div>
            {hud.inWater && (
              <StatBar label={t(lang, 'oxygen')} value={hud.oxygen} max={100} color="#6ae8ff" />
            )}
          </div>

          <div className="hud-surface rounded-lg px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-mono-num text-stone-200 flex items-center gap-1.5 whitespace-nowrap w-fit">
            <span>{timeStr}</span>
            <span className="text-stone-500">·</span>
            <span>{SEASON_LABELS[mp.meta.season][lang]}</span>
            <span className="text-stone-500">·</span>
            <span className={weatherPreview ? 'text-sky-300 font-semibold' : undefined}>
              {WEATHER_LABELS[weatherPreview ?? mp.meta.weather][lang]}
            </span>
            {weatherPreview && (
              <span className="text-[9px] uppercase px-1 py-0.5 rounded bg-sky-500/30 text-sky-200 font-sans font-semibold">
                {t(lang, 'previewActive')}
              </span>
            )}
          </div>
        </div>

        {/* Top-Center: Toast & Live Server Counter */}
        <div className="flex flex-col items-center gap-1.5 min-w-0">
          <div className="hud-surface rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-[10px] sm:text-xs font-mono-num text-stone-100 flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0">
            <span className="text-emerald-300 font-semibold">
              {t(lang, 'serverOnline')}: {mp.serverStats.onlineCount}
            </span>
            <span className="hidden md:inline text-stone-500">·</span>
            <span className="hidden md:inline text-stone-300">{mp.playerId}</span>
            <span className="text-stone-500">·</span>
            <span className="text-amber-300">{mp.profile?.coins ?? 0} 💰</span>
            {hud.pingMs > 0 && (
              <>
                <span className="hidden lg:inline text-stone-500">·</span>
                <span className="hidden lg:inline text-stone-400">{hud.pingMs}ms</span>
              </>
            )}
          </div>

          {hud.toast && (
            <div className="hud-surface-warm rounded-lg px-3.5 py-1.5 text-xs font-semibold text-amber-200 animate-modal-in">
              {hud.toast}
            </div>
          )}

          {hud.inCave && (
            <div className="hud-surface rounded-lg px-2.5 py-1 text-[11px] text-cyan-300 font-medium">
              {lang === 'uz' ? 'Kristal g\'ori' : 'Crystal Cave'}
            </div>
          )}
        </div>

        {/* Top-Right: Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPhone();
            }}
            aria-label={t(lang, 'phone')}
            className="relative hud-surface rounded-xl w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center text-emerald-300 hover:bg-emerald-900/50 active:scale-95 transition cursor-pointer"
          >
            <PhoneIcon className="w-5 h-5" />
            {mp.unreadChats > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center font-mono-num">
                {mp.unreadChats}
              </span>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenBag();
            }}
            aria-label={t(lang, 'bag')}
            className="hud-surface rounded-xl w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center text-amber-300 hover:bg-stone-800/80 active:scale-95 transition cursor-pointer"
          >
            <Backpack className="w-5 h-5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleLantern();
            }}
            aria-label={t(lang, 'lantern')}
            title={`${t(lang, 'lantern')} (L)`}
            className={`rounded-xl w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center active:scale-95 transition cursor-pointer ${
              hud.lanternOn
                ? 'bg-amber-400/90 text-stone-950 shadow-lg shadow-amber-500/35 border border-amber-200'
                : hud.hasLantern
                  ? 'hud-surface text-amber-300 hover:bg-amber-500/20'
                  : 'hud-surface text-stone-400 hover:bg-stone-800/80'
            }`}
          >
            <Flame className="w-5 h-5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenEmote();
            }}
            aria-label={t(lang, 'emote')}
            className="hud-surface rounded-xl w-10 h-10 sm:w-11 sm:h-11 hidden sm:flex items-center justify-center text-sky-300 hover:bg-stone-800/80 active:scale-95 transition cursor-pointer"
          >
            <Smile className="w-5 h-5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCamera();
            }}
            aria-label={t(lang, 'cameraMode')}
            title={cameraMode === 'third' ? t(lang, 'thirdPerson') : t(lang, 'firstPerson')}
            className="hud-surface rounded-xl w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center text-stone-200 hover:bg-stone-800/80 active:scale-95 transition cursor-pointer"
          >
            <Eye className="w-5 h-5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPhoto();
            }}
            aria-label={t(lang, 'photo')}
            className="hud-surface rounded-xl w-10 h-10 sm:w-11 sm:h-11 hidden sm:flex items-center justify-center text-stone-200 hover:bg-stone-800/80 active:scale-95 transition cursor-pointer"
          >
            <Camera className="w-5 h-5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? t(lang, 'unmute') : t(lang, 'mute')}
            className="hud-surface rounded-xl w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center text-stone-200 hover:bg-stone-800/80 active:scale-95 transition cursor-pointer"
          >
            {muted ? <VolumeX className="w-5 h-5 text-rose-300" /> : <Volume2 className="w-5 h-5" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPause();
            }}
            aria-label={t(lang, 'pause')}
            className="hud-surface rounded-xl w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center text-stone-200 hover:bg-stone-800/80 active:scale-95 transition cursor-pointer"
          >
            <Pause className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Bottom Center Hotbar + Contextual Prompt */}
      <div className="flex flex-col items-center gap-2 pb-1">
        {hud.prompt && (
          <div className="hud-surface-warm rounded-xl px-4 py-1.5 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-amber-100">
            <span className="font-mono-num px-1.5 py-0.5 rounded bg-amber-400 text-stone-950 text-[11px] font-bold">
              {hud.prompt.key}
            </span>
            <span>{lang === 'uz' ? hud.prompt.labelUz : hud.prompt.labelEn}</span>
            {(hud.prompt.actionType === 'farm' || hud.prompt.actionType === 'harvest') && (
              <div className="pointer-events-auto flex items-center gap-1 ml-1">
                <button
                  type="button"
                  onClick={() => onFarmAction('water')}
                  className="px-2 py-0.5 rounded bg-sky-500/80 text-white text-[11px] cursor-pointer"
                >
                  {t(lang, 'water')}
                </button>
                <button
                  type="button"
                  onClick={() => onFarmAction('fertilize')}
                  className="px-2 py-0.5 rounded bg-emerald-500/80 text-white text-[11px] cursor-pointer"
                >
                  {t(lang, 'fertilize')}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Hotbar Strip — kept compact on mobile landscape to clear joystick & action cluster */}
        <div className="pointer-events-auto hud-surface rounded-2xl p-1 sm:p-1.5 flex items-center gap-0.5 sm:gap-1 max-w-[calc(100vw-300px)] sm:max-w-[calc(100vw-350px)] lg:max-w-none overflow-x-auto safe-scroll">
          {HOTBAR_SLOTS.map((slot, idx) => {
            const active = hud.hotbarIdx === idx;
            return (
              <button
                key={slot.id}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (idx === 4) onToggleBuild();
                  else onSelectHotbar(idx);
                }}
                className={`px-2 sm:px-2.5 lg:px-3.5 py-1 sm:py-1.5 rounded-xl flex flex-col items-center justify-center min-w-[40px] sm:min-w-[48px] lg:min-w-[58px] shrink-0 transition cursor-pointer ${
                  active
                    ? 'bg-amber-400/90 text-stone-950 font-bold'
                    : 'text-stone-200 hover:bg-white/10'
                }`}
              >
                <span className="text-[8px] sm:text-[9px] font-mono-num opacity-75">{idx + 1}</span>
                <span className="text-[9px] sm:text-[11px] lg:text-xs whitespace-nowrap">
                  {lang === 'uz' ? slot.labelUz : slot.labelEn}
                </span>
              </button>
            );
          })}
          <div className="hidden lg:flex items-center gap-2 pl-2 pr-1.5 border-l border-white/10 text-[11px] text-stone-300 font-mono-num shrink-0">
            <Users className="w-3.5 h-3.5 text-emerald-300" />
            <span>{hud.onlineCount}</span>
            <Hammer className="w-3.5 h-3.5 text-amber-300 ml-1" />
            <span>{hud.capturedBases}/3</span>
          </div>
        </div>
      </div>
    </div>
  );
};

const StatBar: React.FC<{
  label: string;
  value: number;
  max: number;
  color: string;
  compact?: boolean;
}> = ({ label, value, max, color, compact }) => {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between text-[10px] leading-none">
        <span className="text-stone-300 font-semibold tracking-wider">{label}</span>
        <span className="font-mono-num text-stone-100">{Math.round(value)}</span>
      </div>
      <div className={`w-full rounded-full bg-black/50 overflow-hidden ${compact ? 'h-1.5' : 'h-2'}`}>
        <div
          className="h-full rounded-full transition-transform duration-150 origin-left"
          style={{ width: '100%', transform: `scaleX(${pct / 100})`, backgroundColor: color }}
        />
      </div>
    </div>
  );
};
