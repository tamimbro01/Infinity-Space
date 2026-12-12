import type { ColliderCylinder, MinimapMarker, WorldLandmark } from './types';

export const WORLD_BOUNDARY_RADIUS = 86;
export const LAUNCHPAD_POS = { x: 0, z: -24 } as const;
export const LAUNCHPAD_BASE_RADIUS = 9.8;
export const LAUNCHPAD_DECK_RADIUS = 7.4;
export const LAUNCHPAD_DECK_HEIGHT = 0.88;
export const ROCKET_INTERACT_RADIUS = 8.4;
export const SPAWN_POS = { x: 0, z: 3 } as const;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic alien desert heightfield.
 * - Flat terraced clearing around the launchpad (0, -24) and spawn path (0, 3)
 * - Gentle rolling dunes across the playable basin
 * - Steep natural canyon ridge mountains around radius > 82m
 */
export function groundHeightAt(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);
  const distFromPad = Math.hypot(x - LAUNCHPAD_POS.x, z - LAUNCHPAD_POS.z);
  const distFromSpawn = Math.hypot(x - SPAWN_POS.x, z - SPAWN_POS.z);

  // Organic multi-octave desert dune waves
  const dune1 = Math.sin(x * 0.045 + z * 0.032) * 1.45;
  const dune2 = Math.cos(x * 0.09 - z * 0.075) * 0.72;
  const dune3 = Math.sin(x * 0.19 + z * 0.14) * 0.24;
  const mesaSwirl = Math.sin(x * 0.024 - 0.6) * Math.cos(z * 0.026 + 0.4) * 2.1;

  let h = dune1 + dune2 + dune3 + mesaSwirl;

  // Flatten around the launchpad so the sci-fi platform sits flush without floating
  const padFlatten = smoothstep(10.5, 22.0, distFromPad);
  // Flatten spawn clearing gently toward 0.35m
  const spawnFlatten = smoothstep(5.5, 15.5, distFromSpawn);
  const basePlateauHeight = 0.2;

  h = basePlateauHeight + (h - basePlateauHeight) * padFlatten * (0.35 + 0.65 * spawnFlatten);

  // Subtle footpath valley connecting spawn (0, 3) to launchpad ramp (0, -14)
  if (z > -20 && z < 8 && Math.abs(x) < 6) {
    const pathBlend = smoothstep(1.5, 6.0, Math.abs(x));
    h = basePlateauHeight + (h - basePlateauHeight) * pathBlend;
  }

  // Outer canyon rim mountains beyond playable radius (natural outdoor boundary)
  if (distFromCenter > 78) {
    const rimT = smoothstep(78, 126, distFromCenter);
    const angle = Math.atan2(z, x);
    // Keep northern vista (-Z, angle around -PI/2) lower so distant planets shine over the horizon
    const northWindow = 1.0 - 0.52 * Math.exp(-Math.pow(angle + Math.PI / 2, 2) * 2.2);
    const ridgeNoise =
      1.0 +
      0.38 * Math.sin(angle * 7.0 + distFromCenter * 0.05) +
      0.22 * Math.cos(angle * 13.0 - 0.8);
    h += rimT * rimT * 22.0 * ridgeNoise * northWindow;
  }

  return h;
}

/**
 * Returns the walkable height of the launchpad platform/ramp relative to terrain,
 * or 0 if outside the launchpad footprint.
 */
export function launchpadDeckOffsetAt(x: number, z: number): number {
  const dx = x - LAUNCHPAD_POS.x;
  const dz = z - LAUNCHPAD_POS.z;
  const dist = Math.hypot(dx, dz);

  // Walkable front boarding ramp facing +Z toward player spawn
  if (Math.abs(dx) <= 2.7 && dz >= LAUNCHPAD_DECK_RADIUS - 0.6 && dz <= LAUNCHPAD_BASE_RADIUS + 2.4) {
    const rampEnd = LAUNCHPAD_BASE_RADIUS + 2.4;
    const rampStart = LAUNCHPAD_DECK_RADIUS - 0.2;
    const t = 1 - Math.max(0, Math.min(1, (dz - rampStart) / (rampEnd - rampStart)));
    return t * LAUNCHPAD_DECK_HEIGHT;
  }

  if (dist <= LAUNCHPAD_DECK_RADIUS) {
    return LAUNCHPAD_DECK_HEIGHT;
  }

  if (dist <= LAUNCHPAD_BASE_RADIUS) {
    const t = 1 - (dist - LAUNCHPAD_DECK_RADIUS) / (LAUNCHPAD_BASE_RADIUS - LAUNCHPAD_DECK_RADIUS);
    return Math.max(0, t * LAUNCHPAD_DECK_HEIGHT);
  }

  return 0;
}

/**
 * Effective walkable surface height combining alien terrain + launchpad platform/ramp.
 */
export function effectiveGroundHeightAt(x: number, z: number): number {
  const terrainH = groundHeightAt(x, z);
  const padBaseTerrain = groundHeightAt(LAUNCHPAD_POS.x, LAUNCHPAD_POS.z);
  const padOffset = launchpadDeckOffsetAt(x, z);
  if (padOffset > 0) {
    return Math.max(terrainH, padBaseTerrain + padOffset);
  }
  return terrainH;
}

export function groundNormalAt(x: number, z: number): { x: number; y: number; z: number } {
  const eps = 0.35;
  const hL = groundHeightAt(x - eps, z);
  const hR = groundHeightAt(x + eps, z);
  const hD = groundHeightAt(x, z - eps);
  const hU = groundHeightAt(x, z + eps);

  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface WorldLayout {
  landmarks: WorldLandmark[];
  colliders: ColliderCylinder[];
  minimapMarkers: MinimapMarker[];
}

export function generateWorldLayout(): WorldLayout {
  const rand = seededRandom(202601);
  const landmarks: WorldLandmark[] = [];
  const colliders: ColliderCylinder[] = [];
  const minimapMarkers: MinimapMarker[] = [];

  // Core Rocket & Gantry Tower colliders on the launchpad
  colliders.push({
    id: 'rocket-hull',
    x: LAUNCHPAD_POS.x,
    z: LAUNCHPAD_POS.z,
    radius: 2.35,
    height: 11.5,
    kind: 'rocket',
  });

  colliders.push({
    id: 'gantry-tower',
    x: LAUNCHPAD_POS.x - 5.1,
    z: LAUNCHPAD_POS.z - 2.6,
    radius: 1.55,
    height: 13.0,
    kind: 'gantry',
  });

  colliders.push({
    id: 'power-unit',
    x: LAUNCHPAD_POS.x + 5.6,
    z: LAUNCHPAD_POS.z - 2.8,
    radius: 1.2,
    height: 3.0,
    kind: 'gantry',
  });

  minimapMarkers.push({
    id: 'rocket-pad',
    x: LAUNCHPAD_POS.x,
    z: LAUNCHPAD_POS.z,
    kind: 'rocket',
    discovered: true,
  });

  const isTooClose = (x: number, z: number, minGap: number): boolean => {
    // Keep launchpad & spawn corridor completely clear
    if (Math.hypot(x - LAUNCHPAD_POS.x, z - LAUNCHPAD_POS.z) < 13.8) return true;
    if (Math.hypot(x - SPAWN_POS.x, z - SPAWN_POS.z) < 6.5) return true;
    if (Math.abs(x) < 4.5 && z > -22 && z < 6) return true;

    for (const c of colliders) {
      if (Math.hypot(x - c.x, z - c.z) < c.radius + minGap) return true;
    }
    return false;
  };

  // Curated hero crystal groves (discoverable energy landmarks)
  const curatedCrystals: Array<[number, number, number]> = [
    [-16, -6, 1.25],
    [17, -11, 1.3],
    [19, 14, 1.2],
    [-22, 18, 1.35],
    [-38, -28, 1.4],
    [39, -32, 1.35],
    [4, -52, 1.45],
    [-46, 8, 1.25],
    [44, 22, 1.3],
    [-12, 42, 1.3],
  ];

  curatedCrystals.forEach(([x, z, scale], idx) => {
    const id = `crystal-${idx}`;
    landmarks.push({
      id,
      x,
      z,
      scale,
      rotation: rand() * Math.PI * 2,
      kind: 'crystal',
      colorVariant: idx % 3,
    });
    colliders.push({
      id,
      x,
      z,
      radius: 1.25 * scale,
      height: 2.6 * scale,
      kind: 'crystal',
    });
    minimapMarkers.push({
      id,
      x,
      z,
      kind: 'crystal',
      discovered: false,
    });
  });

  // Curated scenic alien trees framing the spawn vista and desert ridges
  const curatedTrees: Array<[number, number, number]> = [
    [-15, -18, 1.15],
    [16, -22, 1.2],
    [-14, 10, 1.05],
    [15, 7, 1.1],
    [-29, -8, 1.25],
    [30, -4, 1.18],
    [-26, -38, 1.3],
    [28, -40, 1.22],
    [-8, -46, 1.1],
    [18, -49, 1.28],
  ];

  curatedTrees.forEach(([x, z, scale], idx) => {
    if (!isTooClose(x, z, 2.0)) {
      const id = `tree-hero-${idx}`;
      landmarks.push({
        id,
        x,
        z,
        scale,
        rotation: rand() * Math.PI * 2,
        kind: 'tree',
        colorVariant: idx % 3,
      });
      colliders.push({
        id,
        x,
        z,
        radius: 0.78 * scale,
        height: 5.5 * scale,
        kind: 'tree',
      });
      minimapMarkers.push({
        id,
        x,
        z,
        kind: 'tree',
      });
    }
  });

  // Additional scattered alien trees
  let attempts = 0;
  let treeCount = 0;
  while (treeCount < 22 && attempts < 220) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const radius = 22 + rand() * 58;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (isTooClose(x, z, 3.2)) continue;
    const scale = 0.85 + rand() * 0.5;
    const id = `tree-${treeCount}`;
    landmarks.push({
      id,
      x,
      z,
      scale,
      rotation: rand() * Math.PI * 2,
      kind: 'tree',
      colorVariant: treeCount % 3,
    });
    colliders.push({
      id,
      x,
      z,
      radius: 0.72 * scale,
      height: 5.2 * scale,
      kind: 'tree',
    });
    minimapMarkers.push({ id, x, z, kind: 'tree' });
    treeCount++;
  }

  // Sandstone boulders & rock outcrops
  let rockCount = 0;
  attempts = 0;
  while (rockCount < 48 && attempts < 360) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const radius = 14 + rand() * 68;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (isTooClose(x, z, 2.2)) continue;
    const scale = 0.75 + rand() * 1.45;
    const id = `rock-${rockCount}`;
    landmarks.push({
      id,
      x,
      z,
      scale,
      rotation: rand() * Math.PI * 2,
      kind: 'rock',
      colorVariant: rockCount % 3,
    });
    colliders.push({
      id,
      x,
      z,
      radius: 1.05 * scale,
      height: 1.8 * scale,
      kind: 'rock',
    });
    if (scale > 1.35) {
      minimapMarkers.push({ id, x, z, kind: 'rock' });
    }
    rockCount++;
  }

  // Decorative alien desert shrubs & small flora (non-colliding visual richness)
  for (let i = 0; i < 64; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 12 + rand() * 68;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (Math.hypot(x - LAUNCHPAD_POS.x, z - LAUNCHPAD_POS.z) < 14.8) continue;
    if (isTooClose(x, z, 1.2)) continue;
    landmarks.push({
      id: `shrub-${i}`,
      x,
      z,
      scale: 0.7 + rand() * 0.7,
      rotation: rand() * Math.PI * 2,
      kind: 'shrub',
      colorVariant: i % 3,
    });
  }

  return { landmarks, colliders, minimapMarkers };
}
