import React from 'react';
import type { HudTelemetry } from '../game/types';

interface PauseModalProps {
  telemetry: HudTelemetry;
  onResume: () => void;
  onReset: () => void;
  onExitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  telemetry,
  onResume,
  onReset,
  onExitToTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(5, 10, 24, 0.72)' }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
        className="w-full max-w-sm rounded-2xl border border-sky-400/40 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
        style={{ backgroundColor: 'rgba(12, 20, 44, 0.96)' }}
      >
        <h2 id="pause-title" className="font-display font-bold text-2xl text-white tracking-wide">
          Mission Paused
        </h2>
        <p className="mt-1 text-sm text-slate-300">
          Phase 03 — Infinite Procedural Universe · Sector ({telemetry.sectorCoords.sx},{' '}
          {telemetry.sectorCoords.sy}, {telemetry.sectorCoords.sz})
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-white/10">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Level</div>
            <div className="mt-0.5 font-display font-bold text-lg text-sky-300 tabular-nums">
              {telemetry.level}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-white/10">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Worlds</div>
            <div className="mt-0.5 font-display font-bold text-lg text-emerald-300 tabular-nums">
              {telemetry.discoveredPlanetsCount}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-white/10">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Rocket</div>
            <div className="mt-0.5 font-display font-bold text-lg text-amber-300 tabular-nums">
              {telemetry.distanceToRocket}m
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-sm uppercase tracking-wider cursor-pointer transition-colors"
          >
            Resume Exploration
          </button>
          <button
            type="button"
            onClick={onReset}
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-display font-semibold text-sm tracking-wide border border-white/15 cursor-pointer transition-colors"
          >
            Reset to Landing Zone
          </button>
          <button
            type="button"
            onClick={onExitToTitle}
            className="w-full py-2.5 rounded-xl bg-transparent hover:bg-slate-800/70 text-slate-300 font-display font-semibold text-sm tracking-wide border border-white/10 cursor-pointer transition-colors"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
};
