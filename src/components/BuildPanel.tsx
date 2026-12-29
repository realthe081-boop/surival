import React from 'react';
import { RotateCw, Check, X } from 'lucide-react';
import type { BuildPieceType } from '../../server/types';
import { BUILD_SPECS } from '../../server/validation';
import { t } from '../game/i18n';
import type { Language } from '../game/types';

interface BuildPanelProps {
  lang: Language;
  activeBuild: BuildPieceType;
  onSelect: (piece: BuildPieceType) => void;
  onRotate: () => void;
  onPlace: () => void;
  onClose: () => void;
}

const ORDER: BuildPieceType[] = [
  'floor',
  'wood_wall',
  'stone_wall',
  'door',
  'roof',
  'guard_post',
  'campfire',
  'storage',
  'farm_plot',
  'spikes',
  'fence',
  'bed',
  'chair',
  'table',
  'lamp',
];

export const BuildPanel: React.FC<BuildPanelProps> = ({
  lang,
  activeBuild,
  onSelect,
  onRotate,
  onPlace,
  onClose,
}) => {
  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-[74px] z-20 pointer-events-auto max-w-[95vw]">
      <div className="hud-surface-warm rounded-2xl p-2.5 flex flex-col gap-2 animate-modal-in">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 safe-scroll max-w-[90vw]">
          {ORDER.map((id) => {
            const spec = BUILD_SPECS[id];
            const selected = activeBuild === id;
            const costStr = Object.entries(spec.cost)
              .map(([k, v]) => `${v}${k.slice(0, 1).toUpperCase()}`)
              .join(' ');
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelect(id)}
                className={`px-3 py-1.5 rounded-xl shrink-0 flex flex-col items-center border transition cursor-pointer ${
                  selected
                    ? 'bg-amber-400 text-stone-950 border-amber-300 font-bold'
                    : 'bg-white/6 text-stone-200 border-white/10 hover:bg-white/15'
                }`}
              >
                <span className="text-xs whitespace-nowrap">{lang === 'uz' ? spec.nameUz : spec.nameEn}</span>
                <span className={`text-[9px] font-mono-num ${selected ? 'text-stone-800' : 'text-amber-300'}`}>
                  {costStr}
                </span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onRotate}
            className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            {t(lang, 'rotate')}
          </button>
          <button
            type="button"
            onClick={onPlace}
            className="px-5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-stone-950 flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            {t(lang, 'place')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-rose-500/40 text-xs font-semibold text-stone-200 flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            {t(lang, 'close')}
          </button>
        </div>
      </div>
    </div>
  );
};
