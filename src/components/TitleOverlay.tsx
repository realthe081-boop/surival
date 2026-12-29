import React, { useState } from 'react';
import type { Language, MultiplayerSnapshot } from '../game/types';
import { t } from '../game/i18n';
import { getSavedPlayerName } from '../game/network';

interface TitleOverlayProps {
  lang: Language;
  connected: boolean;
  mp: MultiplayerSnapshot;
  onStart: (playerName: string) => void;
  onToggleLang: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  lang,
  connected,
  mp,
  onStart,
  onToggleLang,
}) => {
  const [name, setName] = useState(getSavedPlayerName());

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    onStart(name.trim());
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none">
      {/* Top gradient scrim for crisp title legibility over bright sky */}
      <div
        className="w-full pt-5 px-6 sm:px-10 flex items-start justify-between"
        style={{ background: 'linear-gradient(180deg, rgba(6,16,14,0.62) 0%, rgba(6,16,14,0) 100%)' }}
      >
        {/* Real live server counter badge */}
        <div className="pointer-events-auto hud-surface rounded-xl px-4 py-2 flex items-center gap-3">
          <svg viewBox="0 0 24 24" className="w-4 h-4 text-emerald-400 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
          </svg>
          <div className="text-xs leading-tight">
            <div className="font-semibold tracking-wider text-white">
              {t(lang, 'globalServer')}
            </div>
            <div className="font-mono-num text-emerald-300">
              {t(lang, 'serverOnline')}: {mp.serverStats.onlineCount}/{mp.serverStats.maxCapacity} ·{' '}
              {connected ? t(lang, 'connected') : t(lang, 'reconnecting')}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleLang}
          className="pointer-events-auto hud-surface rounded-xl px-3.5 py-2 text-xs font-semibold text-stone-100 hover:bg-stone-800/80 transition cursor-pointer"
        >
          {lang === 'uz' ? 'UZ / EN' : 'EN / UZ'}
        </button>
      </div>

      {/* Upper-Left Calm Negative-Space Lockup */}
      <div className="px-6 sm:px-12 pt-4 sm:pt-8 mb-auto max-w-xl">
        <div className="mb-3">
          {/* Bespoke inline SVG Title Lockup */}
          <svg
            viewBox="0 0 460 118"
            className="w-[270px] sm:w-[390px] h-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.72)]"
            aria-label="ULTRA SURVIVAL"
          >
            <g>
              {/* Pine & Peak Crest Icon */}
              <path
                d="M12 88 L36 30 L56 68 L70 46 L94 88 Z"
                fill="#1d382d"
                stroke="#f5c16c"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path d="M36 30 L45 48 L36 45 L28 50 Z" fill="#f0f6fa" />
              <path d="M70 46 L77 60 L70 57 L64 62 Z" fill="#f0f6fa" />
              <path d="M6 94 Q52 84 98 94" stroke="#3fd1e8" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            </g>
            <text
              x="114"
              y="56"
              fill="#f8fafc"
              stroke="#0a1612"
              strokeWidth="6"
              paintOrder="stroke fill"
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="700"
              fontSize="58"
              letterSpacing="3"
            >
              ULTRA
            </text>
            <text
              x="114"
              y="98"
              fill="#f5c16c"
              stroke="#0a1612"
              strokeWidth="5"
              paintOrder="stroke fill"
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="700"
              fontSize="44"
              letterSpacing="6"
            >
              SURVIVAL
            </text>
          </svg>
        </div>

        <form onSubmit={handleSubmit} className="pointer-events-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 max-w-md">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={18}
            placeholder={t(lang, 'namePlaceholder')}
            aria-label={t(lang, 'namePlaceholder')}
            className="flex-1 hud-surface rounded-xl px-4 py-2.5 sm:py-3 text-sm text-white placeholder-stone-300 focus:outline-none focus:border-amber-400/70"
          />
          <button
            type="submit"
            data-start="true"
            className="px-7 sm:px-8 py-2.5 sm:py-3 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-stone-950 font-display text-2xl font-bold tracking-wider shadow-[0_6px_22px_rgba(245,158,11,0.45)] transition cursor-pointer whitespace-nowrap"
          >
            {t(lang, 'play')}
          </button>
        </form>
      </div>

      {/* Bottom flat single-line control hint */}
      <div
        className="w-full pt-8 pb-4 px-6 text-center"
        style={{ background: 'linear-gradient(0deg, rgba(6,16,14,0.82) 0%, rgba(6,16,14,0.38) 55%, rgba(6,16,14,0) 100%)' }}
      >
        <p className="text-xs sm:text-sm text-stone-100 font-medium tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
          {t(lang, 'controlHint')}
        </p>
      </div>
    </div>
  );
};
