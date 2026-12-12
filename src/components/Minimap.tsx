import React from 'react';
import type { MinimapMarker } from '../game/types';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  cameraYaw: number;
  markers: MinimapMarker[];
  distanceToRocket: number;
}

const RADAR_RADIUS = 48;
const WORLD_RANGE = 78;

export const Minimap: React.FC<MinimapProps> = ({
  playerX,
  playerZ,
  playerYaw,
  cameraYaw,
  markers,
  distanceToRocket,
}) => {
  // Rotate radar relative to camera yaw so "up" on minimap aligns with camera forward
  const cos = Math.cos(-cameraYaw);
  const sin = Math.sin(-cameraYaw);

  const project = (wx: number, wz: number): { x: number; y: number; clamped: boolean } => {
    const dx = wx - playerX;
    const dz = wz - playerZ;
    // Rotate into camera-up space
    const rx = dx * cos - dz * sin;
    const rz = dx * sin + dz * cos;

    const scale = RADAR_RADIUS / WORLD_RANGE;
    let mx = rx * scale;
    let my = rz * scale;
    const dist = Math.hypot(mx, my);
    let clamped = false;
    if (dist > RADAR_RADIUS - 5) {
      clamped = true;
      const factor = (RADAR_RADIUS - 5) / dist;
      mx *= factor;
      my *= factor;
    }
    return { x: 56 + mx, y: 56 + my, clamped };
  };

  // Player heading relative to camera
  const relYaw = playerYaw - cameraYaw;
  const headingDeg = (-relYaw * 180) / Math.PI;

  return (
    <div
      className="flex flex-col items-center gap-1.5"
      aria-label={`Minimap, rocket ${distanceToRocket} meters away`}
    >
      <div
        className="relative w-28 h-28 rounded-full border-2 border-sky-400/55 shadow-[0_8px_24px_rgba(9,14,32,0.65)] overflow-hidden"
        style={{ backgroundColor: 'rgba(10, 17, 38, 0.84)' }}
      >
        <svg viewBox="0 0 112 112" className="w-full h-full">
          {/* Radar Grid Rings */}
          <circle cx="56" cy="56" r="46" fill="none" stroke="rgba(56, 189, 248, 0.16)" strokeWidth="1" />
          <circle cx="56" cy="56" r="28" fill="none" stroke="rgba(56, 189, 248, 0.16)" strokeWidth="1" />
          <line x1="56" y1="8" x2="56" y2="104" stroke="rgba(56, 189, 248, 0.12)" strokeWidth="1" />
          <line x1="8" y1="56" x2="104" y2="56" stroke="rgba(56, 189, 248, 0.12)" strokeWidth="1" />

          {/* Camera View Cone */}
          <path
            d="M56 56 L36 18 A44 44 0 0 1 76 18 Z"
            fill="rgba(56, 189, 248, 0.12)"
          />

          {/* Landmarks */}
          {markers.map((m) => {
            const p = project(m.x, m.z);
            if (m.kind === 'rocket') {
              return (
                <g key={m.id} transform={`translate(${p.x}, ${p.y})`}>
                  <circle r="5.5" fill="#0ea5e9" stroke="#ffffff" strokeWidth="1.2" />
                  <path d="M0 -3.5 L2.5 2.5 L0 1.4 L-2.5 2.5 Z" fill="#ffffff" />
                </g>
              );
            }
            if (m.kind === 'crystal') {
              return (
                <polygon
                  key={m.id}
                  points={`${p.x},${p.y - 3.2} ${p.x + 2.8},${p.y} ${p.x},${p.y + 3.2} ${p.x - 2.8},${p.y}`}
                  fill={m.discovered ? '#64748b' : '#e879f9'}
                  opacity={p.clamped ? 0.55 : 0.95}
                />
              );
            }
            if (m.kind === 'ruin') {
              return (
                <polygon
                  key={m.id}
                  points={`${p.x},${p.y - 4.2} ${p.x + 3.8},${p.y + 3.2} ${p.x - 3.8},${p.y + 3.2}`}
                  fill={m.discovered ? '#64748b' : '#f59e0b'}
                  stroke="#ffffff"
                  strokeWidth="0.7"
                  opacity={p.clamped ? 0.65 : 0.95}
                />
              );
            }
            if (m.kind === 'resource') {
              return (
                <rect
                  key={m.id}
                  x={p.x - 2}
                  y={p.y - 2}
                  width="4"
                  height="4"
                  fill={m.discovered ? '#475569' : '#34d399'}
                  opacity={p.clamped ? 0.45 : 0.9}
                />
              );
            }
            if (m.kind === 'tree' && !p.clamped) {
              return <circle key={m.id} cx={p.x} cy={p.y} r="2.1" fill="#4ade80" opacity="0.7" />;
            }
            if (m.kind === 'rock' && !p.clamped) {
              return <circle key={m.id} cx={p.x} cy={p.y} r="1.8" fill="#fb923c" opacity="0.55" />;
            }
            return null;
          })}

          {/* Player Directional Arrow */}
          <g transform={`translate(56, 56) rotate(${headingDeg})`}>
            <path
              d="M0 -6.5 L4.8 4.8 L0 2.5 L-4.8 4.8 Z"
              fill="#f8fafc"
              stroke="#0f172a"
              strokeWidth="1.2"
            />
          </g>
        </svg>
      </div>
      <span
        className="text-[11px] font-display font-semibold tracking-wider text-sky-200 tabular-nums px-2 py-0.5 rounded"
        style={{ backgroundColor: 'rgba(10, 17, 38, 0.78)' }}
      >
        ROCKET · {distanceToRocket}M
      </span>
    </div>
  );
};
