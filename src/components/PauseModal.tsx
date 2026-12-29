import React from 'react';
import { t } from '../game/i18n';
import type { HudSnapshot, Language } from '../game/types';

interface PauseModalProps {
  lang: Language;
  hud: HudSnapshot;
  onResume: () => void;
  onRespawn: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  lang,
  hud,
  onResume,
  onRespawn,
  onTitle,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 pointer-events-auto" style={{ background: 'rgba(5,12,10,0.55)' }}>
      <div className="hud-surface-warm rounded-3xl p-6 w-[320px] max-w-[92vw] flex flex-col gap-4 text-center animate-modal-in">
        <h2 className="font-display text-3xl font-bold tracking-wider text-amber-300">
          {t(lang, 'pause')}
        </h2>
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-xl bg-black/35 p-2">
            <div className="text-[10px] text-stone-400">FPS</div>
            <div className="font-mono-num text-base font-bold text-white">{hud.fps}</div>
          </div>
          <div className="rounded-xl bg-black/35 p-2">
            <div className="text-[10px] text-stone-400">PING</div>
            <div className="font-mono-num text-base font-bold text-emerald-300">{hud.pingMs}ms</div>
          </div>
          <div className="rounded-xl bg-black/35 p-2">
            <div className="text-[10px] text-stone-400">{t(lang, 'bases')}</div>
            <div className="font-mono-num text-base font-bold text-amber-300">{hud.capturedBases}/3</div>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-sm cursor-pointer"
          >
            {t(lang, 'resume')}
          </button>
          <button
            type="button"
            onClick={onRespawn}
            className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm cursor-pointer"
          >
            {t(lang, 'respawn')}
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-rose-500/30 text-stone-200 font-semibold text-sm cursor-pointer"
          >
            {t(lang, 'titleScreen')}
          </button>
          <a
            href="/api/download-game"
            download="ultra-survival.zip"
            className="w-full py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 font-semibold text-xs cursor-pointer block"
          >
            {lang === 'uz' ? "O'yin faylini yuklab olish (.zip)" : 'Download Game (.zip)'}
          </a>
        </div>
      </div>
    </div>
  );
};
