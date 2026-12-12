import React, { useMemo, useState } from 'react';
import {
  ALL_BIOMES,
  type GalaxyPlanetSummary,
  type HudTelemetry,
  type PlanetBiome,
} from '../game/types';

interface GalaxyModalProps {
  open: boolean;
  telemetry: HudTelemetry;
  planets: GalaxyPlanetSummary[];
  onClose: () => void;
  onSelectDestination: (planetId: string | null) => void;
  onWarpToPlanet: (planetId: string) => void;
}

function formatSpaceDistance(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  return `${Math.round(meters)} m`;
}

export const GalaxyModal: React.FC<GalaxyModalProps> = ({
  open,
  telemetry,
  planets,
  onClose,
  onSelectDestination,
  onWarpToPlanet,
}) => {
  const [biomeFilter, setBiomeFilter] = useState<'All' | PlanetBiome>('All');

  const countsByBiome = useMemo(() => {
    const map: Record<string, number> = { All: planets.length };
    for (const b of ALL_BIOMES) map[b] = 0;
    for (const p of planets) {
      map[p.biome] = (map[p.biome] ?? 0) + 1;
    }
    return map;
  }, [planets]);

  const filtered = useMemo(() => {
    if (biomeFilter === 'All') return planets;
    return planets.filter((p) => p.biome === biomeFilter);
  }, [planets, biomeFilter]);

  if (!open) return null;

  const isBoarded = telemetry.rocketState === 'boarded';

  return (
    <div
      data-testid="galaxy-modal"
      className="fixed inset-0 z-30 flex items-center justify-center p-3 md:p-6"
      style={{ backgroundColor: 'rgba(4, 9, 24, 0.78)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="galaxy-modal-title"
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-sky-400/45 shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden"
        style={{ backgroundColor: 'rgba(10, 17, 38, 0.97)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2
                id="galaxy-modal-title"
                className="font-display font-bold text-xl md:text-2xl text-white tracking-wide"
              >
                Galaxy Exploration Chart
              </h2>
              <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 font-display font-bold text-[11px] text-sky-200 tabular-nums whitespace-nowrap shrink-0">
                {telemetry.discoveredPlanetsCount} Discovered
              </span>
            </div>
            <p className="mt-1 text-xs md:text-sm text-slate-300 tabular-nums">
              Current Sector ({telemetry.sectorCoords.sx}, {telemetry.sectorCoords.sy},{' '}
              {telemetry.sectorCoords.sz}) · Active Body: {telemetry.currentPlanetName} (
              {telemetry.currentPlanetId})
            </p>
          </div>

          <button
            type="button"
            data-testid="galaxy-close-btn"
            aria-label="Close Galaxy Explorer [G]"
            onClick={onClose}
            className="w-9 h-9 rounded-lg border border-white/20 hover:border-sky-300 text-slate-200 hover:text-white flex items-center justify-center font-display font-bold text-lg cursor-pointer transition-colors"
          >
            ×
          </button>
        </div>

        {/* Biome Filters */}
        <div className="flex flex-wrap items-center gap-1.5 px-5 py-3 border-b border-white/10 bg-slate-950/50">
          {(['All', ...ALL_BIOMES] as const).map((biome) => {
            const active = biomeFilter === biome;
            const count = countsByBiome[biome] ?? 0;
            return (
              <button
                key={biome}
                type="button"
                data-testid={`biome-filter-${biome}`}
                onClick={() => setBiomeFilter(biome)}
                className={`px-2.5 py-1 rounded-lg font-display font-bold text-xs cursor-pointer transition-colors border ${
                  active
                    ? 'bg-sky-400 text-slate-950 border-sky-300'
                    : 'bg-slate-900/90 text-slate-300 border-white/10 hover:border-sky-400/50 hover:text-white'
                }`}
              >
                {biome} ({count})
              </button>
            );
          })}
        </div>

        {/* Destination List */}
        <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-2.5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No charted or scanned {biomeFilter} worlds in active sensor range yet. Launch into
              deeper sectors to scan more systems.
            </div>
          ) : (
            filtered.map((planet) => {
              const isSelectedTarget = telemetry.targetDestinationId === planet.id;
              const isCurrent = telemetry.currentPlanetId === planet.id && planet.distance < 180;
              return (
                <div
                  key={planet.id}
                  data-testid={`galaxy-planet-${planet.id}`}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border transition-colors ${
                    isSelectedTarget
                      ? 'border-amber-400 bg-slate-900/95'
                      : 'border-white/12 bg-slate-900/75 hover:border-sky-400/45'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Inline Planet Biome Orb Preview */}
                    <div className="w-12 h-12 rounded-xl bg-slate-950 border border-white/15 flex items-center justify-center shrink-0">
                      <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
                        <circle
                          cx="20"
                          cy="20"
                          r="13"
                          fill={planet.atmosphereColor}
                          opacity="0.24"
                        />
                        <circle cx="20" cy="20" r="10" fill={planet.primaryColor} />
                        <circle
                          cx="16"
                          cy="16"
                          r="3.5"
                          fill={planet.atmosphereColor}
                          opacity="0.32"
                        />
                        {planet.hasRings && (
                          <ellipse
                            cx="20"
                            cy="20"
                            rx="17"
                            ry="4.5"
                            transform="rotate(-20 20 20)"
                            fill="none"
                            stroke="#e2e8f0"
                            strokeWidth="1.5"
                            opacity="0.8"
                          />
                        )}
                      </svg>
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-bold text-sm md:text-base text-white truncate">
                          {planet.name}
                        </span>
                        <span className="font-mono text-[11px] text-sky-300">{planet.id}</span>
                        {planet.discovered ? (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-display font-bold text-emerald-200 uppercase">
                            Discovered
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-white/15 text-[10px] font-display font-bold text-slate-300 uppercase">
                            Scanned Signal
                          </span>
                        )}
                        {planet.landedOn && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] font-display font-bold text-amber-200 uppercase">
                            Landed
                          </span>
                        )}
                        {planet.destroyed && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/25 border border-rose-400/60 text-[10px] font-display font-bold text-rose-200 uppercase">
                            Shattered
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-300 tabular-nums">
                        <span className="font-semibold text-white">{planet.biome}</span>
                        <span>·</span>
                        <span>
                          Sector ({planet.sector.sx}, {planet.sector.sy}, {planet.sector.sz})
                        </span>
                        <span>·</span>
                        <span>{formatSpaceDistance(planet.distance)}</span>
                        <span>·</span>
                        <span>{planet.temperatureC}°C</span>
                        <span>·</span>
                        <span>
                          {planet.moonsCount} {planet.moonsCount === 1 ? 'Moon' : 'Moons'}
                        </span>
                        {planet.hasRings && (
                          <>
                            <span>·</span>
                            <span>Rings</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Navigation Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-testid={`set-course-${planet.id}`}
                      onClick={() => onSelectDestination(isSelectedTarget ? null : planet.id)}
                      className={`px-3 py-1.5 rounded-lg font-display font-bold text-xs cursor-pointer transition-colors border ${
                        isSelectedTarget
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-800 hover:bg-slate-700 text-white border-white/15'
                      }`}
                    >
                      {isSelectedTarget ? 'Course Active' : 'Set Course'}
                    </button>

                    <button
                      type="button"
                      data-testid={`warp-to-${planet.id}`}
                      disabled={!isBoarded || isCurrent || Boolean(planet.destroyed)}
                      onClick={() => {
                        onWarpToPlanet(planet.id);
                        onClose();
                      }}
                      title={
                        planet.destroyed
                          ? 'World shattered into debris — Set Course to visit crystal field'
                          : !isBoarded
                            ? 'Board your rocket to engage Hyperspace Warp'
                            : isCurrent
                              ? 'Already at this planet'
                              : `Warp to ${planet.name}`
                      }
                      className={`px-3 py-1.5 rounded-lg font-display font-bold text-xs transition-colors border ${
                        isBoarded && !isCurrent && !planet.destroyed
                          ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 border-sky-300 cursor-pointer'
                          : 'bg-slate-900 text-slate-500 border-white/10 cursor-not-allowed'
                      }`}
                    >
                      {planet.destroyed ? 'Debris' : isCurrent ? 'In System' : 'Warp'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Guidance */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-white/10 bg-slate-950/70 text-xs text-slate-300">
          <span>
            {isBoarded
              ? 'Select Set Course to mark a HUD waypoint, or click Warp to jump directly into orbit.'
              : 'Set Course marks a sky waypoint. Board your rocket [E] to engage Hyperspace Warp.'}
          </span>
          <span className="hidden sm:inline font-display font-bold text-sky-300">[G] / [Esc] Close</span>
        </div>
      </div>
    </div>
  );
};
