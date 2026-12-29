import React from 'react';
import { Camera, Circle, Square, X } from 'lucide-react';
import { t } from '../game/i18n';
import type { Language, PhotoSettings } from '../game/types';

interface PhotoModeBarProps {
  lang: Language;
  settings: PhotoSettings;
  onChange: (next: PhotoSettings) => void;
  onCapture: () => void;
  onToggleRecord: () => void;
  onClose: () => void;
}

export const PhotoModeBar: React.FC<PhotoModeBarProps> = ({
  lang,
  settings,
  onChange,
  onCapture,
  onToggleRecord,
  onClose,
}) => {
  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-4 z-30 pointer-events-auto max-w-[94vw]">
      <div className="hud-surface-warm rounded-2xl p-3 flex flex-col sm:flex-row items-center gap-3 animate-modal-in">
        <div className="flex items-center gap-3 text-[11px] text-stone-200">
          <label className="flex flex-col gap-0.5">
            <span>FOV {settings.fov}</span>
            <input
              type="range"
              min={36}
              max={88}
              value={settings.fov}
              onChange={(e) => onChange({ ...settings, fov: Number(e.target.value) })}
              className="w-20 accent-amber-400"
            />
          </label>
          <label className="flex flex-col gap-0.5">
            <span>EXP {settings.exposure.toFixed(1)}</span>
            <input
              type="range"
              min={0.6}
              max={1.8}
              step={0.05}
              value={settings.exposure}
              onChange={(e) => onChange({ ...settings, exposure: Number(e.target.value) })}
              className="w-20 accent-amber-400"
            />
          </label>
          <label className="flex flex-col gap-0.5">
            <span>SAT {settings.saturation.toFixed(1)}</span>
            <input
              type="range"
              min={0.5}
              max={1.6}
              step={0.05}
              value={settings.saturation}
              onChange={(e) => onChange({ ...settings, saturation: Number(e.target.value) })}
              className="w-20 accent-amber-400"
            />
          </label>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCapture}
            className="px-3.5 py-2 rounded-xl bg-amber-500 text-stone-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            {t(lang, 'capturePhoto')}
          </button>
          <button
            type="button"
            onClick={onToggleRecord}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              settings.recording ? 'bg-rose-600 text-white' : 'bg-white/12 text-stone-100'
            }`}
          >
            {settings.recording ? <Square className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />}
            {settings.recording ? t(lang, 'stopRec') : t(lang, 'startRec')}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit photo mode"
            className="p-2 rounded-xl bg-white/10 text-stone-200 hover:bg-white/20 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
