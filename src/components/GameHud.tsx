import React, { useEffect, useState } from 'react';
import type {
  CameraViewMode,
  HudTelemetry,
  MinimapMarker,
  TouchControlsInput,
} from '../game/types';
import { HOME_PLANET_ID } from '../game/universe';
import { DiscoveryBanner } from './DiscoveryBanner';
import { Minimap } from './Minimap';
import { RocketHud } from './RocketHud';
import { TouchControls } from './TouchControls';

interface GameHudProps {
  telemetry: HudTelemetry;
  markers: MinimapMarker[];
  muted: boolean;
  showTouchControls: boolean;
  onToggleTouchControls: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onInteract: () => void;
  onPulse: () => void;
  onFirePrimary: () => void;
  onFireMissile: () => void;
  onToggleAutoPilot: () => void;
  onLaunchRocket: () => void;
  onInitiateLanding: () => void;
  onCycleCamera: () => void;
  onSetCameraMode: (mode: CameraViewMode) => void;
  onAdjustThrottle: (delta: number) => void;
  onExitRocket: () => void;
  onOpenGalaxy: () => void;
  onOpenMissions: () => void;
  onTouchChange: (input: Partial<TouchControlsInput>) => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  telemetry,
  markers,
  muted,
  showTouchControls,
  onToggleTouchControls,
  onToggleMute,
  onPause,
  onInteract,
  onPulse,
  onFirePrimary,
  onFireMissile,
  onToggleAutoPilot,
  onLaunchRocket,
  onInitiateLanding,
  onCycleCamera,
  onSetCameraMode,
  onAdjustThrottle,
  onExitRocket,
  onOpenGalaxy,
  onOpenMissions,
  onTouchChange,
}) => {
  const [ghostHealth, setGhostHealth] = useState(telemetry.health);
  const [ghostEnergy, setGhostEnergy] = useState(telemetry.energy);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setGhostHealth(telemetry.health);
      setGhostEnergy(telemetry.energy);
    }, 240);
    return () => window.clearTimeout(id);
  }, [telemetry.health, telemetry.energy]);

  const hpPct = Math.max(0, Math.min(100, (telemetry.health / telemetry.maxHealth) * 100));
  const ghostHpPct = Math.max(hpPct, Math.min(100, (ghostHealth / telemetry.maxHealth) * 100));
  const enPct = Math.max(0, Math.min(100, (telemetry.energy / telemetry.maxEnergy) * 100));
  const ghostEnPct = Math.max(enPct, Math.min(100, (ghostEnergy / telemetry.maxEnergy) * 100));
  const xpPct = Math.max(0, Math.min(100, (telemetry.xp / telemetry.xpToNext) * 100));

  const isBoarded = telemetry.rocketState === 'boarded';
  const activeHint = telemetry.interactableHint;
  const hasSurfaceInteract = Boolean(activeHint && activeHint.kind !== 'rocket');

  const hazardTone = telemetry.survival.sheltered
    ? 'text-emerald-300 border-emerald-400/40'
    : telemetry.survival.hazard === 'none'
      ? 'text-sky-300 border-sky-400/30'
      : telemetry.survival.hazard === 'cryo'
        ? 'text-cyan-300 border-cyan-400/50'
        : telemetry.survival.hazard === 'thermal'
          ? 'text-orange-300 border-orange-400/50'
          : 'text-lime-300 border-lime-400/50';

  const creatureBadgeTone =
    telemetry.nearbyCreatureBehavior === 'hostile'
      ? 'bg-rose-500/25 text-rose-200 border-rose-400/60'
      : telemetry.nearbyCreatureBehavior === 'neutral'
        ? 'bg-amber-500/25 text-amber-200 border-amber-400/60'
        : 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Top Row Perimeter Clusters */}
      <div className="flex items-start justify-between gap-2 md:gap-3 p-3 md:p-5">
        {/* Top-Left: Level, XP, Vitality, and On-Foot Planet/Survival Card */}
        <div className="flex flex-col gap-2 w-44 sm:w-52 md:w-64 pointer-events-auto">
          {/* Player Level Card */}
          <div
            className="flex items-center gap-2 md:gap-2.5 p-2 md:p-2.5 rounded-xl border border-sky-400/35 shadow-[0_8px_24px_rgba(9,14,32,0.55)]"
            style={{ backgroundColor: 'rgba(10, 17, 38, 0.84)' }}
          >
            <div className="hidden sm:flex w-8 h-8 md:w-10 md:h-10 rounded-lg bg-sky-950 border border-sky-400/50 items-center justify-center shrink-0">
              <svg viewBox="0 0 36 36" className="w-6 h-6 md:w-8 md:h-8" aria-hidden="true">
                <circle cx="18" cy="18" r="14" fill="#f8fafc" stroke="#1e293b" strokeWidth="2" />
                <rect x="9" y="11" width="18" height="12" rx="6" fill="#0f172a" />
                <path d="M12 14 C14 12.5, 19 12.5, 22 14" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" fill="none" />
                <rect x="4" y="14" width="3" height="8" rx="1.5" fill="#2563eb" />
                <rect x="29" y="14" width="3" height="8" rx="1.5" fill="#2563eb" />
              </svg>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display font-bold text-xs md:text-sm text-white truncate">
                  {isBoarded ? 'Pilot' : 'Explorer'}
                </span>
                <span className="font-display font-bold text-xs text-sky-300 tabular-nums shrink-0">
                  Lv. {telemetry.level}
                </span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-slate-800 overflow-hidden border border-white/10">
                <div
                  className="h-full bg-emerald-400 transition-[width] duration-200"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between gap-1 text-[10px] md:text-[11px] text-slate-300 tabular-nums whitespace-nowrap">
                <span>
                  {telemetry.xp}/{telemetry.xpToNext} XP
                </span>
                {!isBoarded && (
                  <span>
                    Cargo {telemetry.totalResourcesCount}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Health, Energy, & Surface Environment Survival (shown when exploring on foot) */}
          {!isBoarded && (
            <>
              <div
                className="flex flex-col gap-1.5 p-2 md:p-2.5 rounded-xl border border-white/15 shadow-[0_8px_24px_rgba(9,14,32,0.5)]"
                style={{ backgroundColor: 'rgba(10, 17, 38, 0.84)' }}
              >
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400 shrink-0" aria-hidden="true">
                    <path
                      fill="currentColor"
                      d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                    />
                  </svg>
                  <div className="relative flex-1 h-3.5 rounded-md bg-slate-900 overflow-hidden border border-white/15">
                    <div
                      className="absolute inset-y-0 left-0 bg-rose-300/60 transition-[width] duration-300"
                      style={{ width: `${ghostHpPct}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-rose-500 transition-[width] duration-100"
                      style={{ width: `${hpPct}%` }}
                    />
                    <span className="relative z-10 flex items-center justify-between px-1.5 h-full text-[10px] font-display font-bold text-white tabular-nums drop-shadow">
                      <span>HP</span>
                      <span>
                        {telemetry.health}/{telemetry.maxHealth}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400 shrink-0" aria-hidden="true">
                    <path fill="currentColor" d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" />
                  </svg>
                  <div className="relative flex-1 h-3.5 rounded-md bg-slate-900 overflow-hidden border border-white/15">
                    <div
                      className="absolute inset-y-0 left-0 bg-sky-200/60 transition-[width] duration-300"
                      style={{ width: `${ghostEnPct}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-sky-500 transition-[width] duration-75"
                      style={{ width: `${enPct}%` }}
                    />
                    <span className="relative z-10 flex items-center justify-between px-1.5 h-full text-[10px] font-display font-bold text-white tabular-nums drop-shadow">
                      <span className="hidden sm:inline">ENERGY</span>
                      <span className="sm:hidden">EN</span>
                      <span>
                        {telemetry.energy}/{telemetry.maxEnergy}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Compact Surface Survival / EVA Spacewalk & Active Quest Card */}
              {telemetry.evaSpacewalk ? (
                <div
                  data-testid="hud-eva-badge"
                  className="p-2 rounded-xl border border-cyan-400/60 shadow-[0_8px_20px_rgba(9,14,32,0.5)] text-[10px] md:text-[11px] tabular-nums text-cyan-200"
                  style={{ backgroundColor: 'rgba(10, 17, 38, 0.86)' }}
                >
                  <div className="flex items-center justify-between gap-1.5 font-display font-bold text-white">
                    <span className="truncate text-cyan-300">EVA Zero-G Spacewalk</span>
                    <span className="text-amber-300 shrink-0">{Math.round(telemetry.distanceToRocket)}m</span>
                  </div>
                  <div className="mt-1 text-[10px] text-slate-300">
                    WASD Fly · Space/Ctrl Alt · Q/Click Fire · E Board
                  </div>
                </div>
              ) : (
                <div
                  data-testid="hud-survival-card"
                  className={`p-2 rounded-xl border shadow-[0_8px_20px_rgba(9,14,32,0.5)] text-[10px] md:text-[11px] tabular-nums ${hazardTone}`}
                  style={{ backgroundColor: 'rgba(10, 17, 38, 0.84)' }}
                >
                  <div className="flex items-center justify-between gap-1.5 font-display font-bold text-white">
                    <span className="truncate">{telemetry.currentPlanetName}</span>
                    <span className="text-sky-300 shrink-0">
                      {telemetry.planetGravity.toFixed(1)} m/s²
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-1.5">
                    <span className="font-semibold truncate">{telemetry.survival.hazardLabel}</span>
                    <span className="text-slate-300 shrink-0">{telemetry.survival.temperatureC}°C</span>
                  </div>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenMissions();
                    }}
                    className="mt-1.5 w-full pt-1.5 border-t border-white/10 flex items-center justify-between gap-1.5 text-left text-[10px] text-slate-200 hover:text-sky-200 cursor-pointer"
                  >
                    <span className="truncate">{telemetry.activeMissionTitle}</span>
                    <span className="font-display font-bold text-amber-300 shrink-0">
                      {telemetry.activeMissionProgress}
                    </span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Top-Center: Objective Banner & Aimed Planet / Auto-Fly Target Lock */}
        <div className="hidden md:flex flex-col items-center gap-1.5 max-w-md pointer-events-auto">
          <div
            className="px-4 py-2 rounded-xl border border-sky-400/40 shadow-[0_8px_24px_rgba(9,14,32,0.55)] text-center"
            style={{ backgroundColor: 'rgba(10, 17, 38, 0.84)' }}
          >
            <p className="font-display font-bold text-xs md:text-sm tracking-wide text-white">
              {telemetry.objectiveText}
            </p>
          </div>

          {isBoarded && (telemetry.aimedPlanetName || telemetry.autoPilotActive) && (
            <div
              data-testid="aimed-planet-hud"
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl border shadow-[0_8px_20px_rgba(9,14,32,0.6)] text-xs tabular-nums ${
                telemetry.autoPilotActive
                  ? 'border-emerald-400/75 text-emerald-100'
                  : telemetry.aimedPlanetDestroyed
                    ? 'border-rose-400/65 text-rose-100'
                    : 'border-amber-400/60 text-amber-100'
              }`}
              style={{ backgroundColor: 'rgba(10, 17, 38, 0.88)' }}
            >
              <span className="font-display font-bold truncate max-w-52">
                {telemetry.autoPilotActive
                  ? `Auto-Fly: ${telemetry.autoPilotTargetName ?? telemetry.aimedPlanetName}`
                  : `Aim: ${telemetry.aimedPlanetName}`}
              </span>
              {telemetry.aimedPlanetName && (
                <span className="text-[11px] text-slate-300 shrink-0">
                  {telemetry.aimedPlanetDistance >= 1000
                    ? `${(telemetry.aimedPlanetDistance / 1000).toFixed(1)} km`
                    : `${telemetry.aimedPlanetDistance} m`}
                  {telemetry.aimedPlanetDestroyed
                    ? ' · Shattered'
                    : telemetry.aimedPlanetIntegrityPct !== null
                      ? ` · Hull ${telemetry.aimedPlanetIntegrityPct}%`
                      : ''}
                </span>
              )}
              {(telemetry.flightPhase === 'launched' || telemetry.flightPhase === 'space') && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-autofly-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleAutoPilot();
                  }}
                  className={`px-2 py-0.5 rounded-md font-display font-bold text-[10px] uppercase cursor-pointer border shrink-0 ${
                    telemetry.autoPilotActive
                      ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                      : 'bg-amber-400/20 hover:bg-amber-400/35 text-amber-200 border-amber-300/60'
                  }`}
                >
                  {telemetry.autoPilotActive ? 'Unlock [T]' : 'Auto-Fly [T]'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Top-Right: Utility Controls & On-Foot Minimap */}
        <div className="flex flex-col items-end gap-2 pointer-events-auto">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              data-testid="open-missions-btn"
              aria-label="Missions and Cargo [J]"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMissions();
              }}
              className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg border border-amber-400/50 hover:border-amber-300 text-amber-100 flex items-center gap-1.5 cursor-pointer transition-colors font-display font-bold text-[11px] sm:text-xs tabular-nums"
              style={{ backgroundColor: 'rgba(10, 17, 38, 0.86)' }}
              title="Missions & Cargo [J]"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-amber-300 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
                <rect x="9" y="3" width="6" height="4" rx="1" />
                <path d="M9 12h6M9 16h4" strokeLinecap="round" />
              </svg>
              <span className="hidden sm:inline">
                Missions [J] ({telemetry.missionsCompletedCount}/{telemetry.totalMissionsCount})
              </span>
              <span className="sm:hidden">{telemetry.missionsCompletedCount}/{telemetry.totalMissionsCount}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="open-galaxy-btn"
              aria-label="Open Galaxy Map [G]"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenGalaxy();
              }}
              className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg border border-sky-400/50 hover:border-sky-300 text-sky-100 flex items-center gap-1.5 cursor-pointer transition-colors font-display font-bold text-xs"
              style={{ backgroundColor: 'rgba(10, 17, 38, 0.86)' }}
              title="Galaxy Exploration Chart [G]"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-sky-300 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="9" />
                <ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(-24 12 12)" />
                <circle cx="12" cy="12" r="2" fill="currentColor" />
              </svg>
              <span className="hidden sm:inline">Galaxy [G]</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={showTouchControls ? 'Hide Touch Controls' : 'Show Touch Controls'}
              aria-pressed={showTouchControls}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleTouchControls();
              }}
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                showTouchControls
                  ? 'border-sky-300 bg-sky-500 text-slate-950'
                  : 'border-white/25 text-white hover:border-sky-300'
              }`}
              style={!showTouchControls ? { backgroundColor: 'rgba(10, 17, 38, 0.82)' } : undefined}
              title="Toggle Touch Controls"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="6" width="20" height="12" rx="4" />
                <path d="M6 12h4M8 10v4M15 11h.01M18 13h.01" strokeLinecap="round" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-white/25 hover:border-sky-300 text-white flex items-center justify-center cursor-pointer transition-colors"
              style={{ backgroundColor: 'rgba(10, 17, 38, 0.82)' }}
              title="Mute / Unmute [M]"
            >
              {muted ? (
                <svg viewBox="0 0 24 24" className="w-4 h-4 text-rose-300" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Game [P]"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-white/25 hover:border-sky-300 text-white flex items-center justify-center cursor-pointer transition-colors"
              style={{ backgroundColor: 'rgba(10, 17, 38, 0.82)' }}
              title="Pause [P / Esc]"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            </button>
          </div>

          {!isBoarded && (
            <Minimap
              playerX={telemetry.playerX}
              playerZ={telemetry.playerZ}
              playerYaw={telemetry.playerYaw}
              cameraYaw={telemetry.cameraYaw}
              markers={telemetry.currentPlanetId === HOME_PLANET_ID ? markers : []}
              distanceToRocket={telemetry.distanceToRocket}
            />
          )}
        </div>
      </div>

      {/* Phase 03/04 Discovery Toast Banner */}
      <DiscoveryBanner toast={telemetry.discoveryToast} />

      {/* Phase 03 Selected Destination Waypoint Indicator */}
      {telemetry.waypointVisible && telemetry.targetDestinationName && (
        <div
          data-testid="hud-waypoint"
          className="fixed z-15 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center"
          style={{
            left: `${telemetry.waypointScreenX}px`,
            top: `${telemetry.waypointScreenY}px`,
          }}
        >
          <div className="w-4 h-4 rotate-45 border-2 border-amber-300 bg-amber-400/25 shadow-[0_0_12px_rgba(251,191,36,0.6)]" />
          <div
            className="mt-1.5 px-2 py-0.5 rounded border border-amber-400/60 text-[10px] font-display font-bold text-amber-200 whitespace-nowrap tabular-nums"
            style={{ backgroundColor: 'rgba(10, 17, 38, 0.88)' }}
          >
            {telemetry.targetDestinationName} ·{' '}
            {telemetry.targetDistance >= 1000
              ? `${(telemetry.targetDistance / 1000).toFixed(1)} km`
              : `${telemetry.targetDistance} m`}
          </div>
        </div>
      )}

      {/* Phase 03 Hyperspace Warp Active Callout */}
      {telemetry.warpActive && (
        <div
          data-testid="warp-callout"
          className="fixed top-28 inset-x-0 z-20 flex justify-center pointer-events-none"
        >
          <div
            className="px-5 py-2.5 rounded-xl border-2 border-sky-300 shadow-[0_12px_32px_rgba(14,165,233,0.45)] text-center"
            style={{ backgroundColor: 'rgba(10, 17, 38, 0.94)' }}
          >
            <div className="font-display font-bold text-[11px] uppercase tracking-widest text-sky-300">
              Hyperspace Jump Engaged
            </div>
            <div className="font-display font-bold text-base text-white mt-0.5">
              Destination: {telemetry.targetDestinationName ?? 'Deep Sector'}
            </div>
          </div>
        </div>
      )}

      {/* Fighting-Game Combo Streak Meter (Top-Right Perimeter) */}
      {telemetry.comboCount >= 2 && (
        <div
          data-testid="combo-counter-hud"
          className={`fixed right-3.5 md:right-5 ${
            isBoarded ? 'top-20 md:top-82' : 'top-56 md:top-60'
          } z-20 pointer-events-none flex flex-col items-end`}
        >
          <div
            className="px-3.5 py-2 rounded-xl border border-amber-400/75 shadow-[0_10px_28px_rgba(9,14,32,0.75)] min-w-36"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.9)' }}
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-display font-black text-2xl md:text-3xl text-amber-300 tabular-nums leading-none">
                {telemetry.comboCount}x
              </span>
              <span className="font-display font-bold text-[11px] uppercase tracking-wider text-rose-300">
                {telemetry.comboRankLabel || 'COMBO'}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-900 overflow-hidden border border-white/15">
              <div
                className="h-full bg-amber-400 transition-[width] duration-75"
                style={{ width: `${Math.round(telemetry.comboTimerRatio * 100)}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] text-slate-300 tabular-nums">
              <span>STREAK</span>
              <span>BEST {telemetry.comboBest}x</span>
            </div>
          </div>
        </div>
      )}

      {/* World-Projected Floating Damage Popups */}
      {telemetry.damagePopups.length > 0 && (
        <div
          data-testid="damage-popups-layer"
          className="fixed inset-0 z-25 pointer-events-none overflow-hidden"
        >
          {telemetry.damagePopups.map((pop) => {
            const opacity = pop.ageRatio > 0.72 ? Math.max(0, 1 - (pop.ageRatio - 0.72) / 0.28) : 1;
            const scale = pop.ageRatio < 0.14 ? 0.85 + (pop.ageRatio / 0.14) * 0.3 : 1;
            const toneColor =
              pop.tone === 'shatter'
                ? '#f97316'
                : pop.tone === 'crit'
                  ? '#fb7185'
                  : pop.tone === 'missile'
                    ? '#fbbf24'
                    : pop.tone === 'shield'
                      ? '#7dd3fc'
                      : '#67e8f9';
            const sizeClass =
              pop.tone === 'shatter' || pop.tone === 'crit'
                ? 'text-2xl md:text-3xl'
                : pop.tone === 'missile'
                  ? 'text-xl md:text-2xl'
                  : 'text-base md:text-lg';
            return (
              <div
                key={pop.id}
                className="fixed -translate-x-1/2 -translate-y-1/2 flex flex-col items-center whitespace-nowrap"
                style={{
                  left: `${pop.screenX}px`,
                  top: `${pop.screenY}px`,
                  opacity,
                  transform: `translate(-50%, -50%) scale(${scale})`,
                }}
              >
                <span
                  className={`font-display font-black tabular-nums leading-none ${sizeClass}`}
                  style={{
                    color: toneColor,
                    textShadow: '0 2px 6px rgba(2,6,23,0.96), 0 0 10px rgba(2,6,23,0.8)',
                  }}
                >
                  {pop.text}
                </span>
                {pop.sublabel && (
                  <span
                    className="mt-0.5 font-display font-bold text-[10px] uppercase tracking-wider text-white"
                    style={{ textShadow: '0 2px 4px rgba(2,6,23,0.95)' }}
                  >
                    {pop.sublabel}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Crisp Tactical Aiming Reticle */}
      <div
        data-testid="hud-crosshair"
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10"
        aria-hidden="true"
      >
        <svg viewBox="0 0 40 40" className="w-8 h-8">
          <circle
            cx="20"
            cy="20"
            r="2"
            fill={
              telemetry.nearbyShipName
                ? '#fb7185'
                : telemetry.aimedPlanetName
                  ? '#fbbf24'
                  : '#7dd3fc'
            }
          />
          <path
            d="M20 5V11M20 29V35M5 20H11M29 20H35"
            stroke={
              telemetry.nearbyShipName
                ? '#fb7185'
                : telemetry.aimedPlanetName
                  ? '#fbbf24'
                  : 'rgba(226, 232, 240, 0.85)'
            }
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Phase 02, 04 & 05 Flight HUD when Rocket Boarded */}
      {isBoarded && (
        <RocketHud
          telemetry={telemetry}
          onLaunch={onLaunchRocket}
          onInitiateLanding={onInitiateLanding}
          onCycleCamera={onCycleCamera}
          onSetCameraMode={onSetCameraMode}
          onAdjustThrottle={onAdjustThrottle}
          onExitRocket={onExitRocket}
          onFirePrimary={onFirePrimary}
          onFireMissile={onFireMissile}
          onToggleAutoPilot={onToggleAutoPilot}
        />
      )}

      {/* Phase 05 Nearby Alien Spaceship Threat Strip */}
      {telemetry.nearbyShipName && (
        <div
          data-testid="nearby-ship-hud"
          className={`fixed ${
            !isBoarded && telemetry.nearbyCreatureName
              ? 'bottom-48 md:bottom-28'
              : isBoarded
                ? 'bottom-40 md:bottom-14'
                : 'bottom-32 md:bottom-14'
          } inset-x-0 z-15 flex justify-center px-3 pointer-events-none`}
        >
          <div
            className="flex items-center gap-3 px-3.5 py-2 rounded-xl border border-rose-400/60 shadow-[0_8px_24px_rgba(9,14,32,0.8)] pointer-events-auto"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.9)' }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-xs text-white truncate max-w-44">
                  {telemetry.nearbyShipName}
                </span>
                <span className="px-1.5 py-0.5 rounded border border-rose-400/60 bg-rose-500/25 text-[9px] font-display font-bold uppercase text-rose-200">
                  {telemetry.nearbyShipDistance ?? 0} m
                </span>
              </div>
              <div className="mt-1 h-1.5 w-36 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-rose-500 transition-[width] duration-100"
                  style={{ width: `${telemetry.nearbyShipHpPct ?? 100}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-ship-fire-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onFirePrimary();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-rose-500/30 hover:bg-rose-500/45 border border-rose-300/60 text-rose-100 font-display font-bold text-[11px] cursor-pointer shrink-0"
            >
              {isBoarded ? 'Laser' : 'Blaster [Q]'}
            </button>
            {isBoarded && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-ship-missile-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onFireMissile();
                }}
                className="px-2.5 py-1.5 rounded-lg bg-amber-400/25 hover:bg-amber-400/40 border border-amber-300/60 text-amber-100 font-display font-bold text-[11px] cursor-pointer shrink-0"
              >
                Missile [B] ({telemetry.missileAmmo})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Phase 04 Nearby Alien Creature HUD Strip */}
      {!isBoarded && telemetry.nearbyCreatureName && (
        <div
          data-testid="nearby-creature-hud"
          className="fixed bottom-32 md:bottom-14 inset-x-0 z-15 flex justify-center px-3 pointer-events-none"
        >
          <div
            className="flex items-center gap-3 px-3.5 py-2 rounded-xl border border-cyan-400/45 shadow-[0_8px_24px_rgba(9,14,32,0.75)] pointer-events-auto"
            style={{ backgroundColor: 'rgba(10, 17, 38, 0.88)' }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-xs text-white truncate max-w-44">
                  {telemetry.nearbyCreatureName}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded border text-[9px] font-display font-bold uppercase ${creatureBadgeTone}`}
                >
                  {telemetry.nearbyCreatureBehavior}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-36 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-[width] duration-100"
                  style={{ width: `${telemetry.nearbyCreatureHpPct ?? 100}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-blaster-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onFirePrimary();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-300/60 text-amber-100 font-display font-bold text-[11px] cursor-pointer shrink-0"
            >
              Blaster [Q]
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-pulse-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onPulse();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-cyan-500/25 hover:bg-cyan-500/40 border border-cyan-300/60 text-cyan-100 font-display font-bold text-[11px] cursor-pointer shrink-0"
            >
              Pulse [R]
            </button>
          </div>
        </div>
      )}

      {/* Compact Fallback Proximity Banner when offscreen & touch controls hidden */}
      {!isBoarded && activeHint && !activeHint.visible && !showTouchControls && (
        <div className="md:hidden fixed bottom-20 inset-x-4 flex justify-center pointer-events-auto">
          <div
            className="flex items-center gap-3 px-3.5 py-2 rounded-xl border border-amber-400/60 shadow-lg"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.9)' }}
          >
            <span className="text-xs font-display font-bold text-amber-200 truncate max-w-48">
              {activeHint.label}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onInteract();
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-display font-bold text-xs uppercase cursor-pointer shrink-0"
            >
              [E] Use
            </button>
          </div>
        </div>
      )}

      {/* World-Projected Context Interaction Indicator (Rocket / Mineral / Ruin / Creature) */}
      {!isBoarded && activeHint && activeHint.visible && (
        <div
          className="fixed z-20 -translate-x-1/2 -translate-y-full pointer-events-auto"
          style={{
            left: `${activeHint.screenX}px`,
            top: `${activeHint.screenY}px`,
          }}
        >
          <button
            type="button"
            data-testid={
              activeHint.kind === 'rocket' ? 'rocket-interact-prompt' : 'surface-interact-prompt'
            }
            onClick={(e) => {
              e.currentTarget.blur();
              onInteract();
            }}
            className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl border-2 border-amber-300 text-white shadow-[0_10px_28px_rgba(9,14,32,0.75)] cursor-pointer hover:border-white transition-colors"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.92)' }}
          >
            <span className="w-6 h-6 rounded-md bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center shrink-0">
              E
            </span>
            <div className="text-left">
              <div className="font-display font-bold text-xs md:text-sm tracking-wide whitespace-nowrap">
                {activeHint.label}
              </div>
              {activeHint.sublabel && (
                <div className="text-[10px] font-medium text-amber-200/90 whitespace-nowrap">
                  {activeHint.sublabel}
                </div>
              )}
            </div>
          </button>
          <div className="w-0.5 h-4 bg-amber-300/80 mx-auto" aria-hidden="true" />
        </div>
      )}

      {/* Subtle Bottom-Center Controls Hint */}
      {!showTouchControls && (
        <div className="fixed bottom-3.5 inset-x-0 flex justify-center pointer-events-none">
          <p
            className="px-3.5 py-1 rounded-lg text-[11px] font-medium text-slate-200/90 border border-white/10"
            style={{ backgroundColor: 'rgba(10, 17, 38, 0.72)' }}
          >
            {isBoarded
              ? 'Mouse Aim · WASD Steer · Shift Boost · Hold Click/Q Laser · R-Click/B Missile · T Auto-Fly · F EVA'
              : telemetry.evaSpacewalk
                ? 'EVA Spacewalk: WASD Fly · Space Up · Ctrl Down · Left-Click/Q Fire · E Re-board Rocket · G Galaxy'
                : 'WASD Move · Shift Run · Space Jump · Left-Click/Q Blaster · E Harvest/Board · R Pulse · G Galaxy'}
          </p>
        </div>
      )}

      {/* Touch & Mobile Virtual Controls */}
      {showTouchControls && (
        <TouchControls
          rocketState={telemetry.rocketState}
          flightPhase={telemetry.flightPhase}
          evaSpacewalk={telemetry.evaSpacewalk}
          canExitRocket={telemetry.canExitRocket}
          canInitiateLanding={telemetry.canInitiateLanding}
          hasSurfaceInteract={hasSurfaceInteract}
          missileAmmo={telemetry.missileAmmo}
          autoPilotActive={telemetry.autoPilotActive}
          hasAimedTarget={Boolean(telemetry.aimedPlanetId || telemetry.targetDestinationId)}
          onTouchChange={onTouchChange}
          onInteract={onInteract}
          onPulse={onPulse}
          onFirePrimary={onFirePrimary}
          onFireMissile={onFireMissile}
          onToggleAutoPilot={onToggleAutoPilot}
          onLaunch={onLaunchRocket}
          onInitiateLanding={onInitiateLanding}
          onCycleCamera={onCycleCamera}
          onExitRocket={onExitRocket}
        />
      )}
    </div>
  );
};
