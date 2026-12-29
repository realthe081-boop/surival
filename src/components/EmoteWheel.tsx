import React from 'react';
import type { EmoteType } from '../../server/types';
import { EMOTE_LIST, type Language } from '../game/types';
import { X } from 'lucide-react';

interface EmoteWheelProps {
  lang: Language;
  onSelect: (emote: EmoteType) => void;
  onClose: () => void;
}

export const EmoteWheel: React.FC<EmoteWheelProps> = ({ lang, onSelect, onClose }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center pointer-events-auto" onClick={onClose}>
      <div
        className="hud-surface-warm rounded-3xl p-5 w-[330px] max-w-[92vw] animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display text-xl tracking-wide text-amber-300">
            {lang === 'uz' ? 'Hissiyotlar g\'ildiragi' : 'Emote Wheel'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-stone-300 hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {EMOTE_LIST.map((em) => (
            <button
              key={em.id}
              type="button"
              onClick={() => {
                onSelect(em.id as EmoteType);
                onClose();
              }}
              className="px-3 py-2.5 rounded-xl bg-white/8 hover:bg-amber-400/25 border border-white/10 text-sm font-medium text-stone-100 active:scale-95 transition cursor-pointer"
            >
              {lang === 'uz' ? em.uz : em.en}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
