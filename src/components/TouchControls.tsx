import React, { useRef, useState } from 'react';
import type {
  RocketFlightPhase,
  RocketInteractionState,
  TouchControlsInput,
} from '../game/types';

interface TouchControlsProps {
  rocketState: RocketInteractionState;
  flightPhase: RocketFlightPhase;
  evaSpacewalk: boolean;
  canExitRocket: boolean;
  canInitiateLanding: boolean;
  hasSurfaceInteract: boolean;
  missileAmmo: number;
  autoPilotActive: boolean;
  hasAimedTarget: boolean;
  onTouchChange: (input: Partial<TouchControlsInput>) => void;
  onInteract: () => void;
  onPulse: () => void;
  onFirePrimary: () => void;
  onFireMissile: () => void;
  onToggleAutoPilot: () => void;
  onLaunch: () => void;
  onInitiateLanding: () => void;
  onCycleCamera: () => void;
  onExitRocket: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  rocketState,
  flightPhase,
  evaSpacewalk,
  canExitRocket,
  canInitiateLanding,
  hasSurfaceInteract,
  missileAmmo,
  autoPilotActive,
  hasAimedTarget,
  onTouchChange,
  onInteract,
  onPulse,
  onFirePrimary,
  onFireMissile,
  onToggleAutoPilot,
  onLaunch,
  onInitiateLanding,
  onCycleCamera,
  onExitRocket,
}) => {
  const padRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [sprintActive, setSprintActive] = useState(false);

  const maxRadius = 40;

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    onTouchChange({
      moveX: dx / maxRadius,
      moveY: dy / maxRadius,
    });
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onTouchChange({ moveX: 0, moveY: 0 });
  };

  const isBoarded = rocketState === 'boarded';
  const canBoard = rocketState === 'ready' || hasSurfaceInteract;
  const isGroundReady = flightPhase === 'standby' || flightPhase === 'landed';

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 flex items-end justify-between p-2.5 sm:p-4 md:p-7 pointer-events-none">
      {/* Left Virtual Analog Joystick */}
      <div
        ref={padRef}
        role="group"
        aria-label={isBoarded ? 'Pitch and yaw flight stick' : 'Movement joystick'}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          activePointerId.current = e.pointerId;
          updateStickFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          updateStickFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (activePointerId.current === e.pointerId) {
            resetStick();
          }
        }}
        onPointerCancel={() => resetStick()}
        className="relative w-22 h-22 sm:w-28 sm:h-28 rounded-full border-2 border-white/35 flex items-center justify-center pointer-events-auto touch-none shrink-0"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
      >
        <span className="absolute top-1.5 sm:top-2 text-[9px] sm:text-[10px] text-white/50 font-bold" aria-hidden="true">▲</span>
        <span className="absolute bottom-1.5 sm:bottom-2 text-[9px] sm:text-[10px] text-white/50 font-bold" aria-hidden="true">▼</span>
        <span className="absolute left-2 sm:left-2.5 text-[9px] sm:text-[10px] text-white/50 font-bold" aria-hidden="true">◀</span>
        <span className="absolute right-2 sm:right-2.5 text-[9px] sm:text-[10px] text-white/50 font-bold" aria-hidden="true">▶</span>

        <div
          className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/85 border-2 border-sky-300 shadow-lg"
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
      </div>

      {/* Right Action Buttons */}
      {isBoarded ? (
        <div className="flex flex-col items-end gap-1.5 sm:gap-2 pointer-events-auto min-w-0">
          <div className="flex flex-wrap justify-end items-center gap-1 sm:gap-1.5 max-w-[268px] sm:max-w-none">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                onCycleCamera();
              }}
              className="px-2.5 py-1.5 rounded-lg border border-sky-300/60 text-sky-100 font-display font-bold text-[11px] uppercase cursor-pointer"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.85)' }}
            >
              Cam
            </button>
            <button
              type="button"
              aria-label="Roll Left"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchChange({ rollDelta: 1 });
              }}
              onPointerUp={() => onTouchChange({ rollDelta: 0 })}
              onPointerCancel={() => onTouchChange({ rollDelta: 0 })}
              onPointerLeave={() => onTouchChange({ rollDelta: 0 })}
              className="w-9 h-8 rounded-lg border border-white/30 text-white font-display font-bold text-xs cursor-pointer"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.8)' }}
            >
              Z
            </button>
            <button
              type="button"
              aria-label="Roll Right"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchChange({ rollDelta: -1 });
              }}
              onPointerUp={() => onTouchChange({ rollDelta: 0 })}
              onPointerCancel={() => onTouchChange({ rollDelta: 0 })}
              onPointerLeave={() => onTouchChange({ rollDelta: 0 })}
              className="w-9 h-8 rounded-lg border border-white/30 text-white font-display font-bold text-xs cursor-pointer"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.8)' }}
            >
              E
            </button>
            {(flightPhase === 'launched' || flightPhase === 'space') &&
              (hasAimedTarget || autoPilotActive) && (
                <button
                  type="button"
                  data-testid="touch-auto-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.currentTarget.blur();
                    onToggleAutoPilot();
                  }}
                  className={`px-2.5 py-1.5 rounded-lg border font-display font-bold text-[11px] uppercase cursor-pointer ${
                    autoPilotActive
                      ? 'border-emerald-200 bg-emerald-400 text-slate-950'
                      : 'border-amber-300/70 bg-amber-500/25 text-amber-100'
                  }`}
                >
                  Auto
                </button>
              )}
            {canInitiateLanding && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  e.currentTarget.blur();
                  onInitiateLanding();
                }}
                className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-400 text-slate-950 font-display font-bold text-[11px] uppercase cursor-pointer"
              >
                Land
              </button>
            )}
            {canExitRocket && (
              <button
                type="button"
                data-testid="touch-exit-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  e.currentTarget.blur();
                  onExitRocket();
                }}
                className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-500 text-slate-950 font-display font-bold text-[11px] uppercase cursor-pointer"
              >
                {flightPhase === 'launched' || flightPhase === 'space' ? 'EVA' : 'Exit'}
              </button>
            )}
          </div>

          <div className="flex items-end gap-1 sm:gap-1.5">
            <button
              type="button"
              data-testid="touch-rocket-fire-btn"
              aria-label="Fire Laser"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchChange({ firePressed: true });
              }}
              onPointerUp={() => onTouchChange({ firePressed: false })}
              onPointerCancel={() => onTouchChange({ firePressed: false })}
              onPointerLeave={() => onTouchChange({ firePressed: false })}
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                onFirePrimary();
              }}
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 border-rose-300/80 text-rose-100 font-display font-bold text-[9px] sm:text-[10px] uppercase cursor-pointer flex items-center justify-center"
              style={{ backgroundColor: 'rgba(159, 18, 57, 0.72)' }}
            >
              Fire
            </button>
            <button
              type="button"
              data-testid="touch-missile-btn"
              aria-label="Launch Homing Missile"
              disabled={missileAmmo <= 0}
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                onFireMissile();
              }}
              className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full border-2 font-display font-bold text-[9px] sm:text-[10px] uppercase flex flex-col items-center justify-center ${
                missileAmmo > 0
                  ? 'border-amber-300 text-amber-100 cursor-pointer'
                  : 'border-white/15 text-slate-500 cursor-not-allowed'
              }`}
              style={{
                backgroundColor:
                  missileAmmo > 0 ? 'rgba(180, 83, 9, 0.78)' : 'rgba(15, 23, 42, 0.7)',
              }}
            >
              <span>MSL</span>
              <span className="text-[8px] sm:text-[9px] leading-none">{missileAmmo}</span>
            </button>
            <button
              type="button"
              aria-label="Decrease Thrust"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchChange({ throttleDelta: -1 });
              }}
              onPointerUp={() => onTouchChange({ throttleDelta: 0 })}
              onPointerCancel={() => onTouchChange({ throttleDelta: 0 })}
              onPointerLeave={() => onTouchChange({ throttleDelta: 0 })}
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border-2 border-white/35 text-white font-display font-bold text-[11px] sm:text-xs cursor-pointer flex items-center justify-center"
              style={{ backgroundColor: 'rgba(15, 23, 42, 0.82)' }}
            >
              T-
            </button>
            <button
              type="button"
              aria-label="Increase Thrust"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchChange({ throttleDelta: 1 });
              }}
              onPointerUp={() => onTouchChange({ throttleDelta: 0 })}
              onPointerCancel={() => onTouchChange({ throttleDelta: 0 })}
              onPointerLeave={() => onTouchChange({ throttleDelta: 0 })}
              className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border-2 border-sky-300/70 text-white font-display font-bold text-[11px] sm:text-xs cursor-pointer flex items-center justify-center"
              style={{ backgroundColor: 'rgba(14, 165, 233, 0.45)' }}
            >
              T+
            </button>
            {isGroundReady ? (
              <button
                type="button"
                aria-label="Launch Rocket"
                onClick={(e) => {
                  e.stopPropagation();
                  e.currentTarget.blur();
                  onLaunch();
                }}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-amber-200 bg-amber-400 text-slate-950 font-display font-bold text-[10px] sm:text-[11px] uppercase tracking-wide shadow-[0_6px_20px_rgba(245,158,11,0.5)] active:scale-95 transition-transform cursor-pointer flex items-center justify-center"
              >
                Launch
              </button>
            ) : (
              <button
                type="button"
                aria-label="Boost Thrust"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onTouchChange({ jumpPressed: true });
                }}
                onPointerUp={() => onTouchChange({ jumpPressed: false })}
                onPointerCancel={() => onTouchChange({ jumpPressed: false })}
                onPointerLeave={() => onTouchChange({ jumpPressed: false })}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 border-white/50 text-white font-display font-bold text-[10px] sm:text-[11px] uppercase tracking-wide active:scale-95 transition-transform cursor-pointer flex items-center justify-center shadow-[0_6px_20px_rgba(15,23,42,0.55)]"
                style={{ backgroundColor: 'rgba(249, 115, 22, 0.85)' }}
              >
                Boost
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-end gap-2.5 pointer-events-auto">
          {canBoard && (
            <button
              type="button"
              aria-label="Interact"
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                onInteract();
              }}
              className="w-14 h-14 rounded-full border-2 border-amber-300 bg-amber-500 text-slate-950 font-display font-bold text-xs uppercase tracking-wide shadow-[0_6px_20px_rgba(245,158,11,0.5)] active:scale-95 transition-transform cursor-pointer flex flex-col items-center justify-center"
            >
              <span className="text-sm leading-none">E</span>
              <span className="text-[9px] leading-tight">Use</span>
            </button>
          )}

          <button
            type="button"
            data-testid="touch-fire-btn"
            aria-label="Fire Blaster"
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onFirePrimary();
            }}
            className="w-13 h-13 rounded-full border-2 border-rose-300 text-rose-100 font-display font-bold text-[10px] uppercase tracking-wide active:scale-95 transition-transform cursor-pointer flex flex-col items-center justify-center"
            style={{ backgroundColor: 'rgba(159, 18, 57, 0.78)' }}
          >
            <span className="text-xs leading-none">Q</span>
            <span className="text-[9px]">Fire</span>
          </button>

          <button
            type="button"
            aria-label="Scanner Pulse"
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onPulse();
            }}
            className="w-13 h-13 rounded-full border-2 border-cyan-300 text-cyan-100 font-display font-bold text-[10px] uppercase tracking-wide active:scale-95 transition-transform cursor-pointer flex flex-col items-center justify-center"
            style={{ backgroundColor: 'rgba(8, 51, 68, 0.85)' }}
          >
            <span className="text-xs leading-none">R</span>
            <span className="text-[9px]">Pulse</span>
          </button>

          <button
            type="button"
            aria-pressed={sprintActive}
            aria-label="Toggle Sprint"
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              const next = !sprintActive;
              setSprintActive(next);
              onTouchChange({ sprint: next });
            }}
            className={`w-14 h-14 rounded-full border-2 font-display font-bold text-xs uppercase tracking-wide transition-colors cursor-pointer flex items-center justify-center ${
              sprintActive
                ? 'bg-sky-400 border-white text-slate-950'
                : 'border-white/35 text-white'
            }`}
            style={!sprintActive ? { backgroundColor: 'rgba(15, 23, 42, 0.72)' } : undefined}
          >
            {evaSpacewalk ? 'Boost' : 'Run'}
          </button>

          <button
            type="button"
            aria-label={evaSpacewalk ? 'Ascend' : 'Jump'}
            onPointerDown={(e) => {
              e.stopPropagation();
              onTouchChange({ jumpPressed: true });
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onTouchChange({ jumpPressed: false });
            }}
            onPointerCancel={() => onTouchChange({ jumpPressed: false })}
            onPointerLeave={() => onTouchChange({ jumpPressed: false })}
            className="w-18 h-18 rounded-full border-2 border-white/50 text-white font-display font-bold text-xs uppercase tracking-wide active:scale-95 transition-transform cursor-pointer flex flex-col items-center justify-center shadow-[0_6px_20px_rgba(15,23,42,0.55)]"
            style={{ backgroundColor: 'rgba(14, 165, 233, 0.85)' }}
          >
            <svg viewBox="0 0 24 24" className="w-6 h-6 mb-0.5" fill="none" stroke="currentColor" strokeWidth="2.6">
              <path d="M12 19V5M5 12l7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{evaSpacewalk ? 'Up' : 'Jump'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
