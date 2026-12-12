import {
  ALL_BIOMES,
  type CosmicFeatureDescriptor,
  type CosmicFeatureKind,
  type MoonDescriptor,
  type NebulaDescriptor,
  type PlanetBiome,
  type PlanetDescriptor,
  type SectorCoord,
  type SectorDescriptor,
} from './types';

export const UNIVERSE_BASE_SEED = 0x494e4633; // "INF3"
export const SECTOR_SIZE = 680;
export const SECTOR_LOAD_RADIUS = 1040;
export const SECTOR_UNLOAD_RADIUS = 1220;

export const HOME_PLANET_ID = 'INF-0000-HOME';
export const HOME_PLANET_CENTER = { gx: 0, gy: -284.5, gz: 0 } as const;
export const HOME_PLANET_RADIUS = 280;

export interface BiomeStyleSpec {
  biome: PlanetBiome;
  primaryColors: readonly string[];
  secondaryColors: readonly string[];
  accentColors: readonly string[];
  atmosphereColor: string;
  fogColor: string;
  hasOceanShell: boolean;
  oceanColor: string;
  tempRangeC: readonly [number, number];
  gravityRange: readonly [number, number];
  roughnessAmp: number;
}

export const BIOME_SPECS: Record<PlanetBiome, BiomeStyleSpec> = {
  Desert: {
    biome: 'Desert',
    primaryColors: ['#e06d2c', '#d97706', '#c2410c'],
    secondaryColors: ['#f59e0b', '#9a3412', '#b45309'],
    accentColors: ['#d946ef', '#38bdf8', '#facc15'],
    atmosphereColor: '#38bdf8',
    fogColor: '#6fb7f7',
    hasOceanShell: false,
    oceanColor: '#0284c7',
    tempRangeC: [34, 62],
    gravityRange: [14.6, 16.8],
    roughnessAmp: 3.2,
  },
  Jungle: {
    biome: 'Jungle',
    primaryColors: ['#15803d', '#047857', '#166534'],
    secondaryColors: ['#22c55e', '#65a30d', '#0d9488'],
    accentColors: ['#a3e635', '#2dd4bf', '#f472b6'],
    atmosphereColor: '#34d399',
    fogColor: '#38b2ac',
    hasOceanShell: false,
    oceanColor: '#0f766e',
    tempRangeC: [24, 38],
    gravityRange: [11.6, 13.8],
    roughnessAmp: 3.8,
  },
  Ice: {
    biome: 'Ice',
    primaryColors: ['#bae6fd', '#e0f2fe', '#7dd3fc'],
    secondaryColors: ['#38bdf8', '#93c5fd', '#cbd5e1'],
    accentColors: ['#67e8f9', '#f0f9ff', '#a5f3fc'],
    atmosphereColor: '#7dd3fc',
    fogColor: '#a5d8ff',
    hasOceanShell: false,
    oceanColor: '#0369a1',
    tempRangeC: [-145, -35],
    gravityRange: [6.8, 8.8],
    roughnessAmp: 4.1,
  },
  Lava: {
    biome: 'Lava',
    primaryColors: ['#292524', '#44403c', '#1c1917'],
    secondaryColors: ['#ea580c', '#dc2626', '#f97316'],
    accentColors: ['#fb923c', '#facc15', '#ef4444'],
    atmosphereColor: '#f97316',
    fogColor: '#9a3412',
    hasOceanShell: true,
    oceanColor: '#f97316',
    tempRangeC: [420, 980],
    gravityRange: [17.4, 20.6],
    roughnessAmp: 4.6,
  },
  Ocean: {
    biome: 'Ocean',
    primaryColors: ['#0284c7', '#0369a1', '#0ea5e9'],
    secondaryColors: ['#22c55e', '#eab308', '#34d399'],
    accentColors: ['#38bdf8', '#fde047', '#f43f5e'],
    atmosphereColor: '#0ea5e9',
    fogColor: '#38bdf8',
    hasOceanShell: true,
    oceanColor: '#0284c7',
    tempRangeC: [12, 29],
    gravityRange: [9.6, 11.8],
    roughnessAmp: 2.9,
  },
  Crystal: {
    biome: 'Crystal',
    primaryColors: ['#6d28d9', '#7e22ce', '#9333ea'],
    secondaryColors: ['#c084fc', '#e879f9', '#4c1d95'],
    accentColors: ['#f0abfc', '#22d3ee', '#f472b6'],
    atmosphereColor: '#e879f9',
    fogColor: '#7c3aed',
    hasOceanShell: false,
    oceanColor: '#581c87',
    tempRangeC: [-18, 18],
    gravityRange: [7.8, 9.8],
    roughnessAmp: 4.8,
  },
  Alien: {
    biome: 'Alien',
    primaryColors: ['#0f766e', '#4338ca', '#701a75'],
    secondaryColors: ['#a3e635', '#22d3ee', '#f472b6'],
    accentColors: ['#bef264', '#c084fc', '#2dd4bf'],
    atmosphereColor: '#a855f7',
    fogColor: '#4c1d95',
    hasOceanShell: false,
    oceanColor: '#134e4a',
    tempRangeC: [-60, 85],
    gravityRange: [12.4, 15.2],
    roughnessAmp: 4.4,
  },
};

const NAME_SYLLABLES_A = [
  'Vesp',
  'Kael',
  'Pyr',
  'Sylv',
  'Pela',
  'Amet',
  'Xyl',
  'Or',
  'Zeph',
  'Thal',
  'Cael',
  'Nyx',
  'Aether',
  'Sol',
  'Kryo',
  'Vora',
];

const NAME_SYLLABLES_B = [
  'era',
  'ion',
  'os',
  'ia',
  'aris',
  'on',
  'en',
  'ora',
  'alis',
  'ara',
  'yx',
  'um',
  'is',
  'ea',
  'or',
  'une',
];

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export function sectorKey(sx: number, sy: number, sz: number): string {
  return `${sx},${sy},${sz}`;
}

export function galacticToSector(gx: number, gy: number, gz: number): SectorCoord {
  return {
    sx: Math.round(gx / SECTOR_SIZE),
    sy: Math.round(gy / SECTOR_SIZE),
    sz: Math.round(gz / SECTOR_SIZE),
  };
}

export function hashSectorCoords(
  baseSeed: number,
  sx: number,
  sy: number,
  sz: number,
): number {
  let h = baseSeed >>> 0;
  h ^= Math.imul((sx | 0) + 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= Math.imul((sy | 0) + 0x7f4a7c15, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x165667b1);
  h ^= Math.imul((sz | 0) + 0x517cc1b7, 0x9e3779b1);
  h ^= h >>> 16;
  return h >>> 0;
}

export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatPlanetId(seed: number, sx: number, sy: number, sz: number, idx: number): string {
  const hashHex = (seed >>> 0).toString(16).toUpperCase().padStart(4, '0').slice(0, 4);
  const tag = `${sx >= 0 ? 'P' : 'N'}${Math.abs(sx)}${sy >= 0 ? 'P' : 'N'}${Math.abs(sy)}${sz >= 0 ? 'P' : 'N'}${Math.abs(sz)}`;
  return `INF-${tag}-${hashHex}${idx}`;
}

export function createHomePlanetDescriptor(): PlanetDescriptor {
  const spec = BIOME_SPECS.Desert;
  return {
    id: HOME_PLANET_ID,
    name: 'Aurelia Prime',
    biome: 'Desert',
    seed: 202601,
    sector: { sx: 0, sy: 0, sz: 0 },
    gx: HOME_PLANET_CENTER.gx,
    gy: HOME_PLANET_CENTER.gy,
    gz: HOME_PLANET_CENTER.gz,
    radius: HOME_PLANET_RADIUS,
    atmosphereRadius: HOME_PLANET_RADIUS + 210,
    gravity: 15.5,
    temperatureC: 38,
    hasRings: false,
    ringInnerRatio: 1.35,
    ringOuterRatio: 1.85,
    ringTiltX: 0.4,
    ringTiltZ: 0.2,
    ringColor: '#fcd34d',
    atmosphereColor: spec.atmosphereColor,
    fogColor: spec.fogColor,
    primaryColor: spec.primaryColors[0],
    secondaryColor: spec.secondaryColors[0],
    accentColor: spec.accentColors[0],
    hasOceanShell: false,
    oceanColor: spec.oceanColor,
    surfaceFeatureCount: 0,
    moons: [],
    isHomePlanet: true,
  };
}

function generatePlanetName(rng: () => number): string {
  const a = NAME_SYLLABLES_A[Math.floor(rng() * NAME_SYLLABLES_A.length)];
  const b = NAME_SYLLABLES_B[Math.floor(rng() * NAME_SYLLABLES_B.length)];
  const num = ROMAN_NUMERALS[Math.floor(rng() * ROMAN_NUMERALS.length)];
  return `${a}${b} ${num}`;
}

/**
 * Deterministically assigns biomes so immediate neighbor sectors around (0,0,0)
 * showcase all 7 distinct planetary biomes early while deeper space stays richly varied.
 */
function pickSectorBiome(sx: number, sy: number, sz: number, idx: number, rng: () => number): PlanetBiome {
  const manhattan = Math.abs(sx) + Math.abs(sy) + Math.abs(sz);
  if (manhattan >= 1 && manhattan <= 2) {
    const ringIndex = ((sx * 3 + sy * 5 + sz * 7 + idx * 2) % ALL_BIOMES.length + ALL_BIOMES.length) % ALL_BIOMES.length;
    return ALL_BIOMES[ringIndex];
  }
  return ALL_BIOMES[Math.floor(rng() * ALL_BIOMES.length)];
}

export function generateSectorDescriptor(
  sx: number,
  sy: number,
  sz: number,
  baseSeed: number = UNIVERSE_BASE_SEED,
): SectorDescriptor {
  const seed = hashSectorCoords(baseSeed, sx, sy, sz);
  const rng = createSeededRng(seed);
  const centerX = sx * SECTOR_SIZE;
  const centerY = sy * SECTOR_SIZE;
  const centerZ = sz * SECTOR_SIZE;
  const key = sectorKey(sx, sy, sz);

  const planets: PlanetDescriptor[] = [];
  const features: CosmicFeatureDescriptor[] = [];
  const nebulae: NebulaDescriptor[] = [];

  if (sx === 0 && sy === 0 && sz === 0) {
    // Sector (0,0,0): Canonical Home Planet + upper orbital space station & derelict ship
    planets.push(createHomePlanetDescriptor());

    features.push({
      id: 'INF-0000-STATION-0',
      name: 'Vanguard Orbital Relay',
      kind: 'space_station',
      seed: seed ^ 0x1122,
      sector: { sx, sy, sz },
      gx: -145,
      gy: 315,
      gz: -210,
      radius: 26,
      rotationSpeed: 0.16,
    });

    features.push({
      id: 'INF-0000-WRECK-1',
      name: 'SS Odyssey Wreckage',
      kind: 'abandoned_ship',
      seed: seed ^ 0x3344,
      sector: { sx, sy, sz },
      gx: 175,
      gy: 275,
      gz: -185,
      radius: 18,
      rotationSpeed: 0.08,
    });

    return { key, sector: { sx, sy, sz }, seed, planets, features, nebulae };
  }

  // Non-origin procedural sectors: 1 to 2 planetary systems per sector
  const planetCount = rng() < 0.58 ? 1 : 2;
  for (let i = 0; i < planetCount; i++) {
    const pSeed = (seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;
    const pRng = createSeededRng(pSeed);
    const biome = pickSectorBiome(sx, sy, sz, i, pRng);
    const spec = BIOME_SPECS[biome];

    const spread = SECTOR_SIZE * 0.34;
    let gx = centerX + (pRng() * 2 - 1) * spread;
    let gy = centerY + (pRng() * 2 - 1) * spread;
    let gz = centerZ + (pRng() * 2 - 1) * spread;

    // Ensure first planet in (0, 1, 0) stays clearly clear of home planet atmosphere & visible during climb
    if (sx === 0 && sy === 1 && sz === 0 && i === 0) {
      gx = -110;
      gy = 560;
      gz = -180;
    }

    // Separate second planet from first planet in the same sector
    if (i === 1 && planets.length > 0) {
      const p0 = planets[0];
      const dx = gx - p0.gx;
      const dy = gy - p0.gy;
      const dz = gz - p0.gz;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 240) {
        gx = centerX + (p0.gx > centerX ? -190 : 190);
        gy = centerY + (p0.gy > centerY ? -130 : 130);
        gz = centerZ + (p0.gz > centerZ ? -190 : 190);
      }
    }

    const radius = Math.round(44 + pRng() * 40);
    const hasRings = pRng() < 0.36;
    const moonCount = Math.floor(pRng() * 3.2); // 0..3 moons
    const moons: MoonDescriptor[] = [];
    for (let m = 0; m < moonCount; m++) {
      const mRadius = Math.round(6 + pRng() * 7);
      const orbitRadius = radius * (hasRings ? 2.15 : 1.58) + m * 24 + pRng() * 14;
      moons.push({
        id: `${formatPlanetId(pSeed, sx, sy, sz, i)}-M${m}`,
        name: `${NAME_SYLLABLES_A[Math.floor(pRng() * NAME_SYLLABLES_A.length)]}-${m + 1}`,
        radius: mRadius,
        orbitRadius,
        orbitSpeed: (0.14 + pRng() * 0.22) * (m % 2 === 0 ? 1 : -1),
        orbitPhase: pRng() * Math.PI * 2,
        orbitTilt: (pRng() - 0.5) * 0.45,
        color: ['#cbd5e1', '#94a3b8', '#d6d3d1', '#a5b4fc'][m % 4],
      });
    }

    const primaryColor = spec.primaryColors[Math.floor(pRng() * spec.primaryColors.length)];
    const secondaryColor = spec.secondaryColors[Math.floor(pRng() * spec.secondaryColors.length)];
    const accentColor = spec.accentColors[Math.floor(pRng() * spec.accentColors.length)];
    const temperatureC = Math.round(
      spec.tempRangeC[0] + pRng() * (spec.tempRangeC[1] - spec.tempRangeC[0]),
    );

    const gravity =
      Math.round(
        (spec.gravityRange[0] +
          (spec.gravityRange[1] - spec.gravityRange[0]) * ((radius - 44) / 40)) *
          10,
      ) / 10;

    planets.push({
      id: formatPlanetId(pSeed, sx, sy, sz, i),
      name: generatePlanetName(pRng),
      biome,
      seed: pSeed,
      sector: { sx, sy, sz },
      gx,
      gy,
      gz,
      radius,
      atmosphereRadius: radius * 1.32,
      gravity,
      temperatureC,
      hasRings,
      ringInnerRatio: 1.36 + pRng() * 0.14,
      ringOuterRatio: 1.85 + pRng() * 0.35,
      ringTiltX: 0.25 + pRng() * 0.65,
      ringTiltZ: (pRng() - 0.5) * 0.5,
      ringColor: accentColor,
      atmosphereColor: spec.atmosphereColor,
      fogColor: spec.fogColor,
      primaryColor,
      secondaryColor,
      accentColor,
      hasOceanShell: spec.hasOceanShell,
      oceanColor: spec.oceanColor,
      surfaceFeatureCount: 22 + Math.floor(pRng() * 14),
      moons,
      isHomePlanet: false,
    });
  }

  // Cosmic Features per sector: asteroid belts, space stations, and abandoned spacecraft
  const featureKinds: CosmicFeatureKind[] = ['asteroid_belt', 'space_station', 'abandoned_ship'];
  const featureCount = rng() < 0.45 ? 1 : 2;
  for (let f = 0; f < featureCount; f++) {
    const fSeed = (seed ^ Math.imul(f + 7, 0x85ebca6b)) >>> 0;
    const fRng = createSeededRng(fSeed);
    const kind =
      featureKinds[
        ((Math.abs(sx * 2 + sy * 3 + sz * 5) + f) % featureKinds.length + featureKinds.length) %
          featureKinds.length
      ];
    const spread = SECTOR_SIZE * 0.4;
    let gx = centerX + (fRng() * 2 - 1) * spread;
    let gy = centerY + (fRng() * 2 - 1) * spread;
    let gz = centerZ + (fRng() * 2 - 1) * spread;

    // Push clear of any planet sphere inside the sector
    for (const p of planets) {
      const dx = gx - p.gx;
      const dy = gy - p.gy;
      const dz = gz - p.gz;
      const dist = Math.hypot(dx, dy, dz) || 1;
      const minGap = p.radius * 2.3 + 45;
      if (dist < minGap) {
        const push = minGap / dist;
        gx = p.gx + dx * push;
        gy = p.gy + dy * push;
        gz = p.gz + dz * push;
      }
    }

    const labelPrefix =
      kind === 'space_station'
        ? `Station ${NAME_SYLLABLES_A[Math.floor(fRng() * NAME_SYLLABLES_A.length)]}-${10 + Math.floor(fRng() * 89)}`
        : kind === 'abandoned_ship'
          ? `Derelict ${NAME_SYLLABLES_A[Math.floor(fRng() * NAME_SYLLABLES_A.length)]}${NAME_SYLLABLES_B[Math.floor(fRng() * NAME_SYLLABLES_B.length)]}`
          : `Belt ${NAME_SYLLABLES_A[Math.floor(fRng() * NAME_SYLLABLES_A.length)]}-${Math.floor(fRng() * 99)}`;

    features.push({
      id: `FEAT-${sx}_${sy}_${sz}-${f}`,
      name: labelPrefix,
      kind,
      seed: fSeed,
      sector: { sx, sy, sz },
      gx,
      gy,
      gz,
      radius: kind === 'asteroid_belt' ? 88 + fRng() * 44 : 24,
      rotationSpeed: 0.08 + fRng() * 0.14,
    });
  }

  // 1-2 Procedural Nebulae per sector
  const nebulaCount = 1 + (rng() > 0.5 ? 1 : 0);
  const nebulaPalettes: ReadonlyArray<readonly [string, string]> = [
    ['#7c3aed', '#06b6d4'],
    ['#db2777', '#38bdf8'],
    ['#059669', '#a855f7'],
    ['#ea580c', '#ec4899'],
  ];
  for (let n = 0; n < nebulaCount; n++) {
    const pal = nebulaPalettes[(Math.abs(sx + sy * 2 + sz * 3) + n) % nebulaPalettes.length];
    nebulae.push({
      id: `NEB-${sx}_${sy}_${sz}-${n}`,
      gx: centerX + (rng() * 2 - 1) * SECTOR_SIZE * 0.45,
      gy: centerY + (rng() * 2 - 1) * SECTOR_SIZE * 0.45,
      gz: centerZ + (rng() * 2 - 1) * SECTOR_SIZE * 0.45,
      scale: 240 + rng() * 140,
      primaryColor: pal[0],
      secondaryColor: pal[1],
    });
  }

  return { key, sector: { sx, sy, sz }, seed, planets, features, nebulae };
}

/**
 * Pure helper computing which sector keys should be active vs unloaded around a galactic position.
 */
export function selectActiveSectorCoords(
  gx: number,
  gy: number,
  gz: number,
  loadRadius: number = SECTOR_LOAD_RADIUS,
): SectorCoord[] {
  const center = galacticToSector(gx, gy, gz);
  const coords: SectorCoord[] = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        const sx = center.sx + dx;
        const sy = center.sy + dy;
        const sz = center.sz + dz;
        const dist = Math.hypot(
          sx * SECTOR_SIZE - gx,
          sy * SECTOR_SIZE - gy,
          sz * SECTOR_SIZE - gz,
        );
        if (dist <= loadRadius) {
          coords.push({ sx, sy, sz });
        }
      }
    }
  }
  return coords;
}
