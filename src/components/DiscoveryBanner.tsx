import React from 'react';
import type { DiscoveryToast } from '../game/types';

interface DiscoveryBannerProps {
  toast: DiscoveryToast | null;
}

export const DiscoveryBanner: React.FC<DiscoveryBannerProps> = ({ toast }) => {
  if (!toast) return null;

  const kindLabel =
    toast.kind === 'station'
      ? 'Orbital Station Detected'
      : toast.kind === 'ship'
        ? 'Derelict Vessel Located'
        : toast.kind === 'ruin'
          ? 'Ancient Alien Ruin'
          : toast.kind === 'quest'
            ? 'Mission Accomplished'
            : toast.kind === 'combat'
              ? 'Combat Update'
              : toast.kind === 'destruction'
                ? 'Planet Shattered'
                : 'New World Charted';

  const rightBadge =
    toast.kind === 'quest'
      ? `+${toast.temperatureC} XP`
      : toast.kind === 'ruin'
        ? `${toast.biome} Relic`
        : toast.kind === 'combat' || toast.kind === 'destruction'
          ? toast.biome
          : toast.id;

  const subCopy =
    toast.kind === 'quest'
      ? 'Bonus XP and cargo rewards credited to your expedition log.'
      : toast.kind === 'ruin'
        ? 'Ancient Sanctuary & rare relic unlocked (+XP).'
        : toast.kind === 'combat'
          ? 'Hostile engagement resolved. Tactical telemetry updated.'
          : toast.kind === 'destruction'
            ? 'Orbital core fractured into harvestable crystal asteroids (+350 XP).'
            : 'Telemetry logged to orbital navigation archive (+65 XP)';

  return (
    <div
      data-testid="discovery-banner"
      className="fixed top-28 sm:top-32 inset-x-3 sm:inset-x-4 z-20 flex justify-center pointer-events-none"
    >
      <div
        className="flex items-center gap-3 px-3.5 sm:px-4 py-2.5 rounded-2xl border shadow-[0_14px_36px_rgba(4,9,26,0.82)] max-w-md w-full"
        style={{
          backgroundColor: 'rgba(10, 17, 38, 0.92)',
          borderColor: toast.accentColor,
        }}
      >
        <div
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-white/20 flex items-center justify-center shrink-0"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.9)' }}
        >
          {toast.kind === 'planet' ? (
            <svg viewBox="0 0 36 36" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
              <circle cx="18" cy="18" r="10" fill={toast.accentColor} />
              {toast.hasRings && (
                <ellipse
                  cx="18"
                  cy="18"
                  rx="16"
                  ry="4.5"
                  transform="rotate(-18 18 18)"
                  fill="none"
                  stroke="#f8fafc"
                  strokeWidth="1.6"
                  opacity="0.85"
                />
              )}
            </svg>
          ) : (
            <svg viewBox="0 0 36 36" className="w-6 h-6 sm:w-7 sm:h-7" aria-hidden="true">
              <circle cx="18" cy="18" r="11" fill="none" stroke={toast.accentColor} strokeWidth="2.2" />
              <circle cx="18" cy="18" r="4" fill={toast.accentColor} />
              <line x1="18" y1="3" x2="18" y2="33" stroke="#e2e8f0" strokeWidth="1.5" />
            </svg>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-display font-bold text-[10px] uppercase tracking-widest"
              style={{ color: toast.accentColor }}
            >
              {kindLabel}
            </span>
            <span className="font-mono text-[10px] text-slate-300 tabular-nums shrink-0">
              {rightBadge}
            </span>
          </div>

          <div className="font-display font-bold text-sm sm:text-base text-white truncate">
            {toast.name}
          </div>

          {toast.kind === 'planet' ? (
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300 tabular-nums">
              <span>Biome: {toast.biome}</span>
              <span>·</span>
              <span>{toast.temperatureC}°C</span>
              <span>·</span>
              <span>
                {toast.moonsCount} {toast.moonsCount === 1 ? 'Moon' : 'Moons'}
              </span>
              {toast.hasRings && (
                <>
                  <span>·</span>
                  <span>Ring System</span>
                </>
              )}
            </div>
          ) : (
            <div className="mt-0.5 text-[11px] text-slate-300 truncate">{subCopy}</div>
          )}
        </div>
      </div>
    </div>
  );
};
