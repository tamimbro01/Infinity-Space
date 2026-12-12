import * as THREE from 'three';
import { BIOME_SPECS } from './universe';
import type { PlanetBiome, PlanetDescriptor, Vec3 } from './types';

export const FLOATING_ORIGIN_THRESHOLD = 280;

/**
 * Deterministic 3D scalar noise on unit sphere direction (nx, ny, nz),
 * used identically by procedural planet vertex displacement, rocket landing,
 * and on-foot spherical planet walking.
 */
export function proceduralPlanetSurfaceOffset(
  seed: number,
  biome: PlanetBiome,
  nx: number,
  ny: number,
  nz: number,
): number {
  const s1 = ((seed & 0xff) / 255) * Math.PI * 2;
  const s2 = (((seed >> 8) & 0xff) / 255) * Math.PI * 2;
  const s3 = (((seed >> 16) & 0xff) / 255) * Math.PI * 2;

  const w1 =
    Math.sin(nx * 3.1 + s1) * Math.cos(ny * 2.9 + s2) * Math.sin(nz * 3.3 + s3);
  const w2 =
    Math.sin(nx * 7.2 - s2 + nz * 5.8) * Math.cos(ny * 6.4 + s1) * 0.45;
  const w3 = Math.cos((nx + ny - nz) * 12.5 + s3) * 0.2;

  const amp = BIOME_SPECS[biome].roughnessAmp;

  if (biome === 'Crystal') {
    // Faceted terraced plateaus + crystalline ridges
    const raw = w1 + w2 * 0.9 + Math.abs(w3) * 1.4;
    return Math.round(raw * 3.5) / 3.5 * (amp * 0.55);
  }
  if (biome === 'Lava') {
    // Sharp basalt ridges + sunken magma calderas
    const ridge = Math.abs(w1) * 1.15 - 0.35;
    return (ridge + w2 * 0.7 + w3) * (amp * 0.55);
  }
  if (biome === 'Ocean') {
    // Gently submerged ocean shelf + smooth island archipelagos
    const continent = w1 + w2 * 0.5;
    return Math.max(-0.25, continent * (amp * 0.75));
  }
  if (biome === 'Ice') {
    // Jagged glacial ridges
    return (Math.abs(w1) * 0.95 + w2 * 0.8 + w3 * 0.7) * (amp * 0.55);
  }

  return (w1 + w2 + w3) * (amp * 0.55);
}

export function proceduralPlanetSurfaceRadius(
  planet: PlanetDescriptor,
  nx: number,
  ny: number,
  nz: number,
): number {
  if (planet.isHomePlanet) {
    return planet.radius;
  }
  const offset = proceduralPlanetSurfaceOffset(planet.seed, planet.biome, nx, ny, nz);
  const minFloor = planet.hasOceanShell ? planet.radius - 0.1 : planet.radius - 2.4;
  return Math.max(minFloor, planet.radius + offset);
}

export interface FloatingOriginResult {
  shifted: boolean;
  shiftX: number;
  shiftY: number;
  shiftZ: number;
}

/**
 * Computes floating-origin shift when local coordinates stray past FLOATING_ORIGIN_THRESHOLD
 * while outside Home Planet low atmosphere.
 */
export function evaluateFloatingOriginShift(
  localX: number,
  localY: number,
  localZ: number,
  galacticX: number,
  galacticY: number,
  galacticZ: number,
  nearHomeSurface: boolean,
  threshold: number = FLOATING_ORIGIN_THRESHOLD,
): FloatingOriginResult {
  if (nearHomeSurface) {
    return { shifted: false, shiftX: 0, shiftY: 0, shiftZ: 0 };
  }
  const distSq = localX * localX + localY * localY + localZ * localZ;
  if (distSq <= threshold * threshold) {
    return { shifted: false, shiftX: 0, shiftY: 0, shiftZ: 0 };
  }
  return {
    shifted: true,
    shiftX: galacticX,
    shiftY: galacticY,
    shiftZ: galacticZ,
  };
}

/**
 * Finds the nearest planet to a galactic position within a list of candidate planets.
 */
export function findNearestPlanet(
  gx: number,
  gy: number,
  gz: number,
  planets: readonly PlanetDescriptor[],
): { planet: PlanetDescriptor | null; centerDist: number; surfaceAltitude: number } {
  let best: PlanetDescriptor | null = null;
  let bestAlt = Infinity;
  let bestCenterDist = Infinity;

  for (const p of planets) {
    const dx = gx - p.gx;
    const dy = gy - p.gy;
    const dz = gz - p.gz;
    const dist = Math.hypot(dx, dy, dz);
    const alt = dist - p.radius;
    if (alt < bestAlt) {
      bestAlt = alt;
      bestCenterDist = dist;
      best = p;
    }
  }

  return {
    planet: best,
    centerDist: bestCenterDist,
    surfaceAltitude: bestAlt,
  };
}

/**
 * Tangent-frame basis vectors (east, north, up) on a sphere at radial outward normal `up`.
 */
export function computeSphericalBasis(
  up: Vec3,
): { east: THREE.Vector3; north: THREE.Vector3; upVec: THREE.Vector3 } {
  const upVec = new THREE.Vector3(up.x, up.y, up.z).normalize();
  const ref = Math.abs(upVec.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  const east = new THREE.Vector3().crossVectors(ref, upVec).normalize();
  const north = new THREE.Vector3().crossVectors(upVec, east).normalize();
  return { east, north, upVec };
}
