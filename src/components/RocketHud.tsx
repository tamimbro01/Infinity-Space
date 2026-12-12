import React from 'react';
import type { CameraViewMode, HudTelemetry } from '../game/types';

interface RocketHudProps {
  telemetry: HudTelemetry;
  onLaunch: () => void;
  onInitiateLanding: () => void;
  onCycleCamera: () => void;
  onSetCameraMode: (mode: CameraViewMode) => void;
  onAdjustThrottle: (delta: number) => void;
  onExitRocket: () => void;
  onFirePrimary: () => void;
  onFireMissile: () => void;
  onToggleAutoPilot: () => void;
}

const CAMERA_OPTIONS: Array<{ id: CameraViewMode; label: string }> = [
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'third-person', label: 'Chase' },
  { id: 'cinematic', label: 'Cinema' },
];

export const RocketHud: React.FC<RocketHudProps> = ({
  telemetry,
  onLaunch,
  onInitiateLanding,
  onCycleCamera,
  onSetCameraMode,
  onAdjustThrottle,
  onExitRocket,
  onFirePrimary,
  onFireMissile,
  onToggleAutoPilot,
}) => {
  const fuelPct = Math.max(0, Math.min(100, (telemetry.fuel / telemetry.maxFuel) * 100));
  const hullPct = Math.max(0, Math.min(100, (telemetry.rocketHp / telemetry.rocketMaxHp) * 100));
  const throttlePct = Math.round(Math.max(0, Math.min(1, telemetry.throttle)) * 100);
  const spacePct = Math.round(telemetry.atmosphereMix * 100);
  const heatPct = Math.round(Math.max(0, Math.min(1, telemetry.entryHeat)) * 100);

  const zoneLabel =
    telemetry.flightPhase === 'landing'
      ? 'Atmo Entry'
      : telemetry.altitude < 35
        ? 'Surface'
        : telemetry.atmosphereMix < 0.78
          ? 'Stratosphere'
          : 'Outer Space';

  const isGroundReady =
    telemetry.flightPhase === 'standby' || telemetry.flightPhase === 'landed';
  const isCountdown = telemetry.flightPhase === 'countdown';
  const isLanding = telemetry.flightPhase === 'landing';

  // Pitch ladder Y offset inside SVG attitude indicator (-18..+18 px)
  const pitchOffset = Math.max(-18, Math.min(18, telemetry.pitchDeg * 0.4));

  return (
    <>
      {/* Countdown Center Callout */}
      {isCountdown && (
        <div
          data-testid="rocket-countdown"
          className="fixed top-24 inset-x-0 z-20 flex flex-col items-center pointer-events-none"
        >
          <div
            className="px-6 py-3 rounded-2xl border-2 border-amber-400 shadow-[0_12px_32px_rgba(9,14,32,0.8)] text-center"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
          >
            <div className="font-display font-bold text-xs tracking-widest uppercase text-amber-300">
              Main Engine Ignition
            </div>
            <div className="font-display font-bold text-4xl text-white tabular-nums mt-0.5">
              T-{Math.max(1, Math.ceil(telemetry.countdownTimer))}
            </div>
          </div>
        </div>
      )}

      {/* Left Flight Instrumentation Stack */}
      <div className="fixed left-3.5 md:left-5 top-24 z-20 flex flex-col gap-2 w-48 md:w-64 pointer-events-auto">
        {/* Altitude, Speed, Zone */}
        <div
          className="p-2.5 md:p-3 rounded-xl border border-sky-400/40 shadow-[0_8px_24px_rgba(9,14,32,0.65)]"
          style={{ backgroundColor: 'rgba(10, 17, 38, 0.86)' }}
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
            <span className="font-display font-bold text-[11px] uppercase tracking-wider text-sky-300">
              Flight Telemetry
            </span>
            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/30 font-display font-bold text-[10px] text-sky-200 uppercase">
              {zoneLabel}
            </span>
          </div>

          <div
            data-testid="hud-sector-readout"
            className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-300 tabular-nums"
          >
            <span className="truncate font-semibold text-white">
              {telemetry.currentPlanetName} · {telemetry.planetGravity.toFixed(1)} m/s²
            </span>
            <span className="font-mono text-sky-300 shrink-0">
              S({telemetry.sectorCoords.sx},{telemetry.sectorCoords.sy},{telemetry.sectorCoords.sz})
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-2">
            <div>
              <div className="text-[10px] uppercase tracking-wide text-slate-400">Altitude</div>
              <div
                data-testid="hud-altitude"
                className="font-display font-bold text-base md:text-lg text-white tabular-nums"
              >
                {Math.round(telemetry.altitude)} <span className="text-xs text-slate-400">m</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wide text-slate-400">Speed</div>
              <div
                data-testid="hud-rocket-speed"
                className="font-display font-bold text-base md:text-lg text-white tabular-nums"
              >
                {telemetry.rocketSpeed.toFixed(1)} <span className="text-xs text-slate-400">m/s</span>
              </div>
            </div>
          </div>

          {/* Fuel & Hull Gauges */}
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <div>
              <div className="flex items-center justify-between text-[10px] font-display font-bold tabular-nums">
                <span className={fuelPct < 20 ? 'text-rose-400' : 'text-amber-300'}>FUEL</span>
                <span className="text-white">{Math.round(telemetry.fuel)}/{telemetry.maxFuel}</span>
              </div>
              <div className="mt-1 h-2 rounded-md bg-slate-900 overflow-hidden border border-white/15">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    fuelPct < 20 ? 'bg-rose-500' : 'bg-amber-400'
                  }`}
                  style={{ width: `${fuelPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[10px] font-display font-bold tabular-nums">
                <span className={hullPct < 30 ? 'text-rose-400' : 'text-emerald-300'}>HULL</span>
                <span className="text-white">{Math.round(hullPct)}%</span>
              </div>
              <div className="mt-1 h-2 rounded-md bg-slate-900 overflow-hidden border border-white/15">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    hullPct < 30 ? 'bg-rose-500' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${hullPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Weapons & Missile Rack */}
          <div className="mt-2 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between text-[10px] font-display font-bold tabular-nums">
              <span className="text-rose-300">MISSILES [R-CLICK/B]</span>
              <span className="text-white">
                {telemetry.missileAmmo}/{telemetry.maxMissileAmmo}
              </span>
            </div>
            <div className="mt-1 grid grid-cols-6 gap-1">
              {Array.from({ length: telemetry.maxMissileAmmo }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-sm ${
                    idx < telemetry.missileAmmo ? 'bg-amber-400' : 'bg-slate-800'
                  }`}
                />
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="rocket-fire-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onFirePrimary();
                }}
                className="py-1 rounded bg-rose-500/25 hover:bg-rose-500/40 border border-rose-300/50 text-[11px] font-display font-bold text-rose-100 cursor-pointer whitespace-nowrap"
              >
                Laser [Q]
              </button>
              <button
                type="button"
                data-testid="rocket-missile-btn"
                disabled={telemetry.missileAmmo <= 0}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onFireMissile();
                }}
                className={`py-1 rounded border text-[11px] font-display font-bold whitespace-nowrap ${
                  telemetry.missileAmmo > 0
                    ? 'bg-amber-500/25 hover:bg-amber-500/40 border-amber-300/60 text-amber-100 cursor-pointer'
                    : 'bg-slate-900 border-white/10 text-slate-500 cursor-not-allowed'
                }`}
              >
                Missile [B]
              </button>
            </div>
          </div>

          {/* Engine Status & Throttle */}
          <div className="mt-2.5">
            <div className="flex items-center justify-between text-[11px] font-display font-bold tabular-nums">
              <span className="text-sky-300">ENGINE</span>
              <span
                data-testid="hud-engine-status"
                className={
                  isCountdown || throttlePct > 5 ? 'text-amber-300' : 'text-slate-300'
                }
              >
                {telemetry.engineStatus}
              </span>
            </div>
            <div className="mt-1 h-2 rounded-md bg-slate-900 overflow-hidden border border-white/15">
              <div
                className="h-full bg-sky-400 transition-[width] duration-75"
                style={{ width: `${throttlePct}%` }}
              />
            </div>
            {!isGroundReady && !isCountdown && !isLanding && (
              <div className="mt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onAdjustThrottle(-0.2);
                  }}
                  className="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-display font-bold text-white cursor-pointer"
                >
                  Thrust -
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onAdjustThrottle(0.2);
                  }}
                  className="flex-1 py-1 rounded bg-sky-600 hover:bg-sky-500 border border-sky-300/40 text-xs font-display font-bold text-white cursor-pointer"
                >
                  Thrust +
                </button>
              </div>
            )}
          </div>

          {/* Atmospheric Entry Plasma Heat Indicator */}
          {heatPct > 4 && (
            <div data-testid="hud-entry-heat" className="mt-2.5">
              <div className="flex items-center justify-between text-[11px] font-display font-bold tabular-nums">
                <span className="text-orange-300">ENTRY PLASMA</span>
                <span className="text-white">{heatPct}%</span>
              </div>
              <div className="mt-1 h-2 rounded-md bg-slate-900 overflow-hidden border border-orange-400/40">
                <div
                  className="h-full bg-orange-500 transition-[width] duration-75"
                  style={{ width: `${heatPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Launch / Initiate Landing / Exit Action Buttons */}
          <div className="mt-3 flex flex-col gap-1.5">
            {isGroundReady && (
              <button
                type="button"
                data-testid="rocket-launch-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onLaunch();
                }}
                className="w-full py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs md:text-sm uppercase tracking-wide shadow-[0_4px_14px_rgba(245,158,11,0.45)] cursor-pointer"
              >
                Launch Rocket [Space]
              </button>
            )}

            {telemetry.canInitiateLanding && (
              <button
                type="button"
                data-testid="rocket-land-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onInitiateLanding();
                }}
                className="w-full py-2 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-xs md:text-sm uppercase tracking-wide shadow-[0_4px_14px_rgba(16,185,129,0.45)] cursor-pointer"
              >
                Initiate Landing [L]
              </button>
            )}

            {(telemetry.flightPhase === 'launched' || telemetry.flightPhase === 'space') &&
              (telemetry.aimedPlanetId || telemetry.targetDestinationId || telemetry.autoPilotActive) && (
                <button
                  type="button"
                  data-testid="rocket-autopilot-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleAutoPilot();
                  }}
                  className={`w-full py-1.5 rounded-lg border font-display font-bold text-xs uppercase tracking-wide transition-colors cursor-pointer ${
                    telemetry.autoPilotActive
                      ? 'border-emerald-300 bg-emerald-400 text-slate-950'
                      : 'border-amber-300/60 bg-amber-500/20 hover:bg-amber-500/35 text-amber-100'
                  }`}
                >
                  {telemetry.autoPilotActive
                    ? `Auto-Fly: ${telemetry.autoPilotTargetName ?? 'Target'} [T]`
                    : `Auto-Fly Lock [T]`}
                </button>
              )}

            <button
              type="button"
              data-testid="rocket-exit-btn"
              disabled={!telemetry.canExitRocket}
              onClick={(e) => {
                e.currentTarget.blur();
                onExitRocket();
              }}
              className={`w-full py-1.5 rounded-lg border font-display font-bold text-xs uppercase tracking-wide transition-colors ${
                telemetry.canExitRocket
                  ? telemetry.flightPhase === 'launched' || telemetry.flightPhase === 'space'
                    ? 'border-cyan-400/70 bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-100 cursor-pointer'
                    : 'border-emerald-400/70 bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-100 cursor-pointer'
                  : 'border-white/10 bg-slate-900/60 text-slate-400 cursor-not-allowed'
              }`}
            >
              {telemetry.canExitRocket
                ? telemetry.flightPhase === 'launched' || telemetry.flightPhase === 'space'
                  ? 'EVA Spacewalk [F]'
                  : 'Exit Rocket [F]'
                : isLanding
                  ? 'Landing in Progress...'
                  : 'Exit Disabled [F]'}
            </button>
          </div>
        </div>

        {/* Camera Mode Switcher */}
        <div
          className="p-2 rounded-xl border border-white/15 shadow-[0_8px_20px_rgba(9,14,32,0.55)]"
          style={{ backgroundColor: 'rgba(10, 17, 38, 0.86)' }}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-display font-bold text-[10px] uppercase tracking-wider text-slate-300">
              Camera View
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCamera();
              }}
              className="text-[10px] font-display font-bold text-sky-300 hover:text-white cursor-pointer"
            >
              Cycle [C]
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {CAMERA_OPTIONS.map((opt) => {
              const active = telemetry.cameraMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`cam-mode-${opt.id}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSetCameraMode(opt.id);
                  }}
                  className={`py-1 rounded-md font-display font-bold text-[10px] md:text-[11px] cursor-pointer transition-colors ${
                    active
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-slate-800/90 text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Flight Direction & Attitude Indicator (Artificial Horizon + Compass) */}
      <div className="hidden md:flex fixed right-5 top-20 z-20 flex-col items-end gap-2 pointer-events-none">
        <div
          className="p-3 rounded-xl border border-sky-400/35 shadow-[0_8px_24px_rgba(9,14,32,0.6)] flex flex-col items-center w-44"
          style={{ backgroundColor: 'rgba(10, 17, 38, 0.86)' }}
        >
          <div className="w-full flex items-center justify-between text-[10px] font-display font-bold text-sky-300 uppercase mb-1.5">
            <span>Attitude</span>
            <span className="tabular-nums text-white">HDG {String(telemetry.headingDeg).padStart(3, '0')}°</span>
          </div>

          <svg viewBox="0 0 100 100" className="w-28 h-28 rounded-full border-2 border-sky-400/50 bg-slate-950 overflow-hidden">
            <defs>
              <clipPath id="pfd-clip">
                <circle cx="50" cy="50" r="48" />
              </clipPath>
            </defs>
            <g clipPath="url(#pfd-clip)">
              <g transform={`rotate(${-telemetry.rollDeg} 50 50) translate(0 ${pitchOffset})`}>
                {/* Sky / Deep Space Half */}
                <rect x="-40" y="-80" width="180" height="130" fill="#0369a1" />
                {/* Planet Ground Half */}
                <rect x="-40" y="50" width="180" height="130" fill="#9a3412" />
                {/* Horizon Line */}
                <line x1="-40" y1="50" x2="140" y2="50" stroke="#f8fafc" strokeWidth="1.8" />
                {/* Pitch Ladder Rungs */}
                <line x1="36" y1="36" x2="64" y2="36" stroke="#bae6fd" strokeWidth="1.2" />
                <line x1="36" y1="64" x2="64" y2="64" stroke="#fed7aa" strokeWidth="1.2" />
              </g>
            </g>
            {/* Fixed Nose Crosshair */}
            <path
              d="M32 50 H44 L50 55 L56 50 H68"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="50" cy="50" r="2" fill="#fbbf24" />
          </svg>

          <div className="w-full grid grid-cols-2 gap-1 mt-2 text-[10px] font-display font-bold tabular-nums text-center">
            <div className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-200">
              PITCH {telemetry.pitchDeg}°
            </div>
            <div className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-200">
              ROLL {telemetry.rollDeg}°
            </div>
          </div>

          <div className="w-full mt-2">
            <div className="flex items-center justify-between text-[10px] font-display font-bold text-slate-300 tabular-nums">
              <span>SPACE TRANSITION</span>
              <span className="text-indigo-300">{spacePct}%</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-slate-900 overflow-hidden border border-white/10">
              <div
                className="h-full bg-indigo-400 transition-[width] duration-100"
                style={{ width: `${spacePct}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
