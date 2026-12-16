import React, { useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Flashlight,
  FlashlightOff,
  Footprints,
  Hand,
} from 'lucide-react';
import type { InteractPrompt } from '../game/types';

interface TouchControlsProps {
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onToggleFlashlight: () => void;
  onToggleCrouch: () => void;
  onToggleSprint: () => void;
  onInteract: () => void;
  flashlightOn: boolean;
  crouching: boolean;
  sprinting: boolean;
  hiding: boolean;
  hideLightWarning: boolean;
  prompt: InteractPrompt | null;
}

const JOY_RADIUS = 46;

export const TouchControls: React.FC<TouchControlsProps> = ({
  onMove,
  onLook,
  onToggleFlashlight,
  onToggleCrouch,
  onToggleSprint,
  onInteract,
  flashlightOn,
  crouching,
  sprinting,
  hiding,
  hideLightWarning,
  prompt,
}) => {
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerId.current !== null) return;
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const updateJoy = (cx: number, cy: number) => {
    const dx = cx - joyOrigin.current.x;
    const dy = cy - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(JOY_RADIUS, dist);
    const ang = Math.atan2(dy, dx);
    const kx = dist > 0 ? Math.cos(ang) * clamped : 0;
    const ky = dist > 0 ? Math.sin(ang) * clamped : 0;
    setKnob({ x: kx, y: ky });
    const nx = kx / JOY_RADIUS;
    const ny = ky / JOY_RADIUS;
    // Small deadzone for crisp stop
    if (Math.hypot(nx, ny) < 0.1) {
      onMove(0, 0);
    } else {
      onMove(nx, ny);
    }
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookLast.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    onLook(dx * 0.0056, dy * 0.0048);
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    lookPointerId.current = null;
  };

  const btnBase =
    'flex flex-col items-center justify-center rounded-full border transition-transform active:scale-92 select-none game-touch-lock';

  return (
    <div className="fixed inset-0 z-20 pointer-events-none game-touch-lock">
      {/* Open touch-drag look zone (covers screen behind HUD buttons & joystick) */}
      <div
        className="absolute inset-0 pointer-events-auto game-touch-lock"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookEnd}
        onPointerCancel={handleLookEnd}
      />

      {/* Left-thumb Virtual Joystick */}
      {!hiding && (
        <div className="absolute bottom-0 left-0 safe-bottom safe-left pointer-events-none">
          <div
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyEnd}
            onPointerCancel={handleJoyEnd}
            className="pointer-events-auto mb-2.5 ml-1.5 sm:mb-5 sm:ml-5 w-[114px] h-[114px] sm:w-[126px] sm:h-[126px] rounded-full border border-[#d6be92]/35 bg-black/48 flex items-center justify-center relative game-touch-lock"
            style={{ boxShadow: 'inset 0 0 22px rgba(0,0,0,0.65)' }}
            aria-label="Joystick gerak"
          >
            <div className="w-[82px] h-[82px] rounded-full border border-[#d6be92]/15 pointer-events-none" />
            <div
              className="absolute w-[48px] h-[48px] rounded-full border border-[#ead4a8]/65 bg-[#e5cfa4]/22 pointer-events-none"
              style={{
                transform: `translate(${knob.x}px, ${knob.y}px)`,
                boxShadow: '0 2px 10px rgba(0,0,0,0.6)',
              }}
            />
          </div>
        </div>
      )}

      {/* Contextual Interact Button (clear of joystick, action buttons, and minimap in both portrait & landscape) */}
      {prompt && (
        <div className="absolute bottom-[154px] sm:bottom-6 left-1/2 -translate-x-1/2 safe-bottom pointer-events-none">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onInteract();
            }}
            className="pointer-events-auto pulse-interact px-4 py-2.5 sm:px-5 sm:py-3 rounded-full border border-[#f2c464]/85 bg-[#2a1a0c]/85 text-[#fff0cf] flex items-center gap-2 shadow-[0_0_24px_rgba(242,180,70,0.4)] active:scale-95 game-touch-lock"
          >
            <Hand className="w-5 h-5 text-[#f6c864] shrink-0" />
            <span className="font-display text-xs tracking-[0.14em] font-bold whitespace-nowrap">
              {prompt.label}
            </span>
          </button>
        </div>
      )}

      {/* Right-thumb Action Cluster */}
      <div className="absolute bottom-0 right-0 safe-bottom safe-right pointer-events-none">
        <div className="mb-2.5 mr-1.5 sm:mb-4 sm:mr-4 flex flex-col items-end gap-2">

          {/* Ergonomic curved right-thumb cluster (fits narrow 360px phones & landscape cleanly) */}
          <div className="flex flex-col items-end gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleFlashlight();
              }}
              aria-label="Matikan atau nyalakan lampu"
              className={`${btnBase} pointer-events-auto w-[54px] h-[54px] sm:w-[58px] sm:h-[58px] ${
                hideLightWarning
                  ? 'border-[#ff4d3d] bg-[#6e1410]/85 text-white animate-pulse'
                  : flashlightOn
                  ? 'border-[#f5cf7b]/80 bg-[#3f2f16]/72 text-[#ffefc8]'
                  : 'border-[#d6be92]/30 bg-black/48 text-[#a69b88]'
              }`}
            >
              {flashlightOn ? (
                <Flashlight className="w-5 h-5" />
              ) : (
                <FlashlightOff className="w-5 h-5" />
              )}
              <span className="text-[8px] font-display tracking-widest mt-0.5">
                {flashlightOn ? 'NYALA' : 'MATI'}
              </span>
            </button>

            {!hiding && (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onToggleCrouch();
                  }}
                  aria-label="Renduk"
                  className={`${btnBase} pointer-events-auto w-[52px] h-[52px] sm:w-[56px] sm:h-[56px] ${
                    crouching
                      ? 'border-[#9ad0e6]/80 bg-[#1f3946]/70 text-[#e4f6ff]'
                      : 'border-[#d6be92]/30 bg-black/42 text-[#d9ccb4]/85'
                  }`}
                >
                  <ArrowDownToLine className="w-5 h-5" />
                  <span className="text-[8px] font-display tracking-widest mt-0.5">
                    RENDAH
                  </span>
                </button>

                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onToggleSprint();
                  }}
                  aria-label="Lari"
                  className={`${btnBase} pointer-events-auto w-[56px] h-[56px] sm:w-[60px] sm:h-[60px] ${
                    sprinting
                      ? 'border-[#f0bd5e]/85 bg-[#4a3214]/75 text-[#fff0cc]'
                      : 'border-[#d6be92]/30 bg-black/42 text-[#d9ccb4]/85'
                  }`}
                >
                  <Footprints className="w-5 h-5" />
                  <span className="text-[8px] font-display tracking-widest mt-0.5">
                    LARI
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
