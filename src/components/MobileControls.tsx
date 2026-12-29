import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Axe,
  Hammer,
  Hand,
  Smile,
} from 'lucide-react';
import type { HudSnapshot, Language } from '../game/types';

interface MobileControlsProps {
  lang: Language;
  hud: HudSnapshot;
  onJoystick: (x: number, y: number) => void;
  onAction: () => void;
  onInteract: () => void;
  onJump: () => void;
  onSprint: (active: boolean) => void;
  onCrouch: () => void;
  onToggleBuild: () => void;
  onOpenEmote: () => void;
  onSwimVert: (dir: number) => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  lang,
  hud,
  onJoystick,
  onAction,
  onInteract,
  onJump,
  onSprint,
  onCrouch,
  onToggleBuild,
  onOpenEmote,
  onSwimVert,
}) => {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const maxR = 38;

  const updateStick = (clientX: number, clientY: number) => {
    const rect = baseRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onJoystick(dx / maxR, dy / maxR);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onJoystick(0, 0);
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-10 pointer-events-none flex items-end justify-between p-3 pb-3 sm:p-4 sm:pb-4 lg:p-6">
      {/* Left Virtual Movement Joystick */}
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          pointerIdRef.current = e.pointerId;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        onPointerCancel={resetStick}
        className="pointer-events-auto touch-btn relative w-[90px] h-[90px] lg:w-[108px] lg:h-[108px] rounded-full flex items-center justify-center"
        style={{
          background: 'rgba(10, 22, 18, 0.45)',
          border: '2px solid rgba(255, 255, 255, 0.22)',
        }}
      >
        <div
          className="w-12 h-12 rounded-full"
          style={{
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
            background: 'rgba(245, 193, 108, 0.85)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
          }}
        />
      </div>

      {/* Right Touch Action Cluster */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        {/* Underwater Swim Up / Down buttons */}
        {hud.inWater && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onPointerDown={() => onSwimVert(1)}
              onPointerUp={() => onSwimVert(0)}
              onPointerLeave={() => onSwimVert(0)}
              aria-label="Swim Up"
              className="touch-btn hud-surface w-12 h-12 rounded-full flex items-center justify-center text-cyan-300"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
            <button
              type="button"
              onPointerDown={() => onSwimVert(-1)}
              onPointerUp={() => onSwimVert(0)}
              onPointerLeave={() => onSwimVert(0)}
              aria-label="Swim Down"
              className="touch-btn hud-surface w-12 h-12 rounded-full flex items-center justify-center text-cyan-300"
            >
              <ArrowDown className="w-5 h-5" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5 lg:gap-2">
          <button
            type="button"
            onClick={onOpenEmote}
            aria-label="Emote"
            className="touch-btn hud-surface w-9 h-9 lg:w-11 lg:h-11 rounded-full flex items-center justify-center text-sky-300 active:scale-95 transition sm:hidden"
          >
            <Smile className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleBuild}
            aria-label="Build"
            className={`touch-btn w-9 h-9 lg:w-11 lg:h-11 rounded-full flex items-center justify-center active:scale-95 transition ${
              hud.buildMode ? 'bg-amber-400 text-stone-950' : 'hud-surface text-amber-300'
            }`}
          >
            <Hammer className="w-4 h-4 lg:w-5 lg:h-5" />
          </button>
          <button
            type="button"
            onClick={onCrouch}
            aria-label="Crouch"
            className="touch-btn hud-surface w-9 h-9 lg:w-11 lg:h-11 rounded-full flex items-center justify-center text-[10px] lg:text-[11px] font-bold text-stone-200 active:scale-95 transition"
          >
            {lang === 'uz' ? 'EG' : 'CR'}
          </button>
          <button
            type="button"
            onPointerDown={() => onSprint(true)}
            onPointerUp={() => onSprint(false)}
            onPointerLeave={() => onSprint(false)}
            aria-label="Sprint"
            className="touch-btn hud-surface w-9 h-9 lg:w-11 lg:h-11 rounded-full flex items-center justify-center text-[10px] lg:text-[11px] font-bold text-emerald-300 active:scale-95 transition"
          >
            {lang === 'uz' ? 'YUG' : 'RUN'}
          </button>
        </div>

        <div className="flex items-center gap-1.5 lg:gap-2.5">
          <button
            type="button"
            onClick={onInteract}
            aria-label="Interact"
            className="touch-btn hud-surface w-11 h-11 lg:w-14 lg:h-14 rounded-full flex items-center justify-center text-emerald-300 active:scale-95 transition"
          >
            <Hand className="w-5 h-5 lg:w-6 lg:h-6" />
          </button>
          <button
            type="button"
            onClick={onJump}
            aria-label="Jump"
            className="touch-btn hud-surface w-11 h-11 lg:w-14 lg:h-14 rounded-full flex items-center justify-center text-[10px] lg:text-xs font-bold text-stone-100 active:scale-95 transition"
          >
            {lang === 'uz' ? 'SAKR' : 'JMP'}
          </button>
          <button
            type="button"
            onClick={onAction}
            aria-label="Action"
            className="touch-btn w-13 h-13 lg:w-16 lg:h-16 rounded-full flex items-center justify-center bg-amber-500 text-stone-950 shadow-[0_6px_18px_rgba(245,158,11,0.45)] active:scale-90 transition"
          >
            <Axe className="w-6 h-6 lg:w-7 lg:h-7" />
          </button>
        </div>
      </div>
    </div>
  );
};
