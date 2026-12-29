import React, { useEffect, useState } from 'react';
import { RotateCw, X } from 'lucide-react';
import { t } from '../game/i18n';
import type { Language } from '../game/types';

export const RotateHint: React.FC<{ lang: Language }> = ({ lang }) => {
  const [portrait, setPortrait] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const check = () => {
      setPortrait(window.innerWidth < 600 && window.innerHeight > window.innerWidth);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  if (!portrait || dismissed) return null;

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-sm pointer-events-auto">
      <div className="hud-surface-warm rounded-xl px-3.5 py-2 flex items-center gap-2.5 text-xs text-amber-100">
        <RotateCw className="w-4 h-4 text-amber-400 shrink-0" />
        <span className="flex-1 leading-snug">{t(lang, 'rotateHint')}</span>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss"
          className="text-stone-300 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
