import { computeSphericalBasis, proceduralPlanetSurfaceRadius } from './planetTerrain';
import {
  LAUNCHPAD_POS,
  SPAWN_POS,
  effectiveGroundHeightAt,
} from './terrainMath';
import { createSeededRng } from './universe';
import type {
  AncientRuinSite,
  HazardKind,
  MissionRecord,
  PlanetBiome,
  PlanetDescriptor,
  PlanetQuestState,
  ResourceId,
  ResourceInventory,
  SurfaceResourceNode,
  SurvivalState,
  Vec3,
} from './types';

export interface ResourceCatalogEntry {
  id: ResourceId;
  name: string;
  rarity: 'common' | 'rare' | 'exotic';
  color: string;
  description: string;
}

export const RESOURCE_CATALOG: Record<ResourceId, ResourceCatalogEntry> = {
  ferrite: {
    id: 'ferrite',
    name: 'Ferrite Alloy',
    rarity: 'common',
    color: '#94a3b8',
    description: 'Sturdy metallic ore used for rocket fuel synthesis and hull plating.',
  },
  silicate: {
    id: 'silicate',
    name: 'Solar Silicate',
    rarity: 'common',
    color: '#f59e0b',
    description: 'Refractory desert and volcanic mineral rich in thermal charge.',
  },
  cryo_shard: {
    id: 'cryo_shard',
    name: 'Cryo Prism',
    rarity: 'rare',
    color: '#38bdf8',
    description: 'Super-cooled crystalline shard ideal for stabilizing suit energy.',
  },
  magma_core: {
    id: 'magma_core',
    name: 'Magma Core',
    rarity: 'rare',
    color: '#f97316',
    description: 'Dense volcanic ember crystal pulsing with high-yield propulsion energy.',
  },
  bio_amber: {
    id: 'bio_amber',
    name: 'Xenobiotic Amber',
    rarity: 'rare',
    color: '#84cc16',
    description: 'Luminescent organic resin prized for suit med-cell restoration.',
  },
  void_crystal: {
    id: 'void_crystal',
    name: 'Astral Void Crystal',
    rarity: 'exotic',
    color: '#e879f9',
    description: 'Ancient resonant relic crystal harvested from ruins and crystal worlds.',
  },
};

export function createEmptyInventory(): ResourceInventory {
  return {
    ferrite: 0,
    silicate: 0,
    cryo_shard: 0,
    magma_core: 0,
    bio_amber: 0,
    void_crystal: 0,
  };
}

export function getTotalResourceCount(inv: ResourceInventory): number {
  return (
    inv.ferrite +
    inv.silicate +
    inv.cryo_shard +
    inv.magma_core +
    inv.bio_amber +
    inv.void_crystal
  );
}

export function createInitialMissions(): MissionRecord[] {
  return [
    {
      id: 'mission_liftoff',
      title: 'Orbital Liftoff',
      description: 'Board your rocket and launch past the lower atmosphere.',
      progress: 0,
      target: 1,
      completed: false,
      xpReward: 100,
      bonusResource: 'ferrite',
      bonusAmount: 2,
    },
    {
      id: 'mission_touchdown',
      title: 'Off-World Touchdown',
      description: 'Fly to another planet and complete a planetary landing.',
      progress: 0,
      target: 1,
      completed: false,
      xpReward: 150,
      bonusResource: 'void_crystal',
      bonusAmount: 2,
    },
    {
      id: 'mission_biomes',
      title: 'Cosmic Cartographer',
      description: 'Discover 3 distinct planetary biomes across sectors.',
      progress: 1, // Aurelia Prime (Desert)
      target: 3,
      completed: false,
      xpReward: 180,
      bonusResource: 'cryo_shard',
      bonusAmount: 3,
    },
    {
      id: 'mission_prospect',
      title: 'Crystal Prospector',
      description: 'Harvest 5 rare crystals or planetary mineral veins [E].',
      progress: 0,
      target: 5,
      completed: false,
      xpReward: 120,
      bonusResource: 'magma_core',
      bonusAmount: 2,
    },
    {
      id: 'mission_ruins',
      title: 'Relic Seeker',
      description: 'Discover and awaken 2 Ancient Alien Ruins [E].',
      progress: 0,
      target: 2,
      completed: false,
      xpReward: 160,
      bonusResource: 'void_crystal',
      bonusAmount: 2,
    },
    {
      id: 'mission_xenobiology',
      title: 'Xenobiology Survey',
      description: 'Scan or pacify 4 alien creatures with Pulse [R] or [E].',
      progress: 0,
      target: 4,
      completed: false,
      xpReward: 140,
      bonusResource: 'bio_amber',
      bonusAmount: 2,
    },
  ];
}

export function generatePlanetQuest(planet: PlanetDescriptor): PlanetQuestState {
  if (planet.isHomePlanet) {
    return {
      planetId: planet.id,
      planetName: planet.name,
      biome: planet.biome,
      title: 'Aurelia Frontier Survey',
      mineralsCollected: 0,
      mineralsTarget: 3,
      creaturesScanned: 0,
      creaturesTarget: 2,
      ruinsActivated: 0,
      ruinsTarget: 1,
      completed: false,
      xpReward: 180,
    };
  }

  const questTitles: Record<PlanetBiome, string> = {
    Desert: `${planet.name} Dune Survey`,
    Jungle: `${planet.name} Canopy Study`,
    Ice: `${planet.name} Cryo Core Hunt`,
    Lava: `${planet.name} Magma Expedition`,
    Ocean: `${planet.name} Tidal Relay`,
    Crystal: `${planet.name} Resonance Quest`,
    Alien: `${planet.name} Xeno Recon`,
  };

  return {
    planetId: planet.id,
    planetName: planet.name,
    biome: planet.biome,
    title: questTitles[planet.biome],
    mineralsCollected: 0,
    mineralsTarget: 3,
    creaturesScanned: 0,
    creaturesTarget: 2,
    ruinsActivated: 0,
    ruinsTarget: 1,
    completed: false,
    xpReward: 220,
  };
}

export function evaluatePlanetQuestCompletion(quest: PlanetQuestState): boolean {
  if (quest.completed) return false;
  if (
    quest.mineralsCollected >= quest.mineralsTarget &&
    quest.creaturesScanned >= quest.creaturesTarget &&
    quest.ruinsActivated >= quest.ruinsTarget
  ) {
    quest.completed = true;
    return true;
  }
  return false;
}

const RUIN_NAMES: readonly string[] = [
  'Sun-Spire Obelisk',
  'Sunken Star Gate',
  'Astral Monolith',
  'Runic Observatory',
  'Sanctuary Vault',
  'Eon Beacon',
];

function biomeMineralPalette(biome: PlanetBiome): ResourceId[] {
  switch (biome) {
    case 'Desert':
      return ['silicate', 'ferrite', 'magma_core', 'void_crystal'];
    case 'Jungle':
      return ['bio_amber', 'ferrite', 'silicate', 'void_crystal'];
    case 'Ice':
      return ['cryo_shard', 'ferrite', 'void_crystal', 'cryo_shard'];
    case 'Lava':
      return ['magma_core', 'ferrite', 'silicate', 'void_crystal'];
    case 'Ocean':
      return ['cryo_shard', 'bio_amber', 'silicate', 'void_crystal'];
    case 'Crystal':
      return ['void_crystal', 'cryo_shard', 'silicate', 'void_crystal'];
    case 'Alien':
      return ['bio_amber', 'void_crystal', 'magma_core', 'ferrite'];
  }
}

export interface PlanetSurfaceSites {
  resources: SurfaceResourceNode[];
  ruins: AncientRuinSite[];
}

/**
 * Deterministically builds harvestable minerals/rare crystals & ancient ruins on either
 * Home Planet (flat XZ canyon) or any procedural planet anchored around landingDir.
 */
export function generatePlanetSurfaceSites(
  planet: PlanetDescriptor,
  landingDir: Vec3 = { x: 0, y: 1, z: 0 },
): PlanetSurfaceSites {
  const rng = createSeededRng(planet.seed ^ 0x51a7);
  const resources: SurfaceResourceNode[] = [];
  const ruins: AncientRuinSite[] = [];
  const mineralPool = biomeMineralPalette(planet.biome);

  if (planet.isHomePlanet) {
    // Home Planet curated desert ore veins + 3 hidden ruins cleanly clear of spawn & launchpad
    const homeResourceSpots: Array<[number, number, ResourceId]> = [
      [-11, 11, 'silicate'],
      [13, 12, 'ferrite'],
      [-23, -12, 'silicate'],
      [22, -16, 'magma_core'],
      [-35, 19, 'ferrite'],
      [34, -36, 'void_crystal'],
      [-42, -39, 'silicate'],
      [15, 37, 'magma_core'],
      [-18, -48, 'void_crystal'],
      [48, 8, 'ferrite'],
    ];

    homeResourceSpots.forEach(([x, z, resId], idx) => {
      const entry = RESOURCE_CATALOG[resId];
      const y = effectiveGroundHeightAt(x, z);
      resources.push({
        id: `${planet.id}-RES-${idx}`,
        resourceId: resId,
        name: entry.name,
        rarity: entry.rarity,
        amount: entry.rarity === 'common' ? 2 : 1,
        gx: x,
        gy: y,
        gz: z,
        scale: entry.rarity === 'exotic' ? 1.25 : 1.0,
        color: entry.color,
        collected: false,
      });
    });

    const homeRuinSpots: Array<[number, number, number, string, ResourceId]> = [
      [-30, -14, 0.65, 'Sun-Spire Obelisk', 'void_crystal'],
      [31, 16, -0.8, 'Sunken Star Gate', 'magma_core'],
      [24, -46, 2.2, 'Whispering Monolith', 'void_crystal'],
    ];

    homeRuinSpots.forEach(([x, z, yaw, name, resId], idx) => {
      const y = effectiveGroundHeightAt(x, z);
      ruins.push({
        id: `${planet.id}-RUIN-${idx}`,
        name,
        gx: x,
        gy: y,
        gz: z,
        yaw,
        discovered: false,
        activated: false,
        rewardResource: resId,
        accentColor: planet.accentColor,
      });
    });

    return { resources, ruins };
  }

  // Procedural spherical planet: anchor around landingDir so surface landmarks surround the landing site
  const basis = computeSphericalBasis(landingDir);
  const placeOnSphere = (eastDist: number, northDist: number): Vec3 => {
    const invR = 1 / Math.max(18, planet.radius);
    const nx =
      landingDir.x +
      basis.east.x * (eastDist * invR) +
      basis.north.x * (northDist * invR);
    const ny =
      landingDir.y +
      basis.east.y * (eastDist * invR) +
      basis.north.y * (northDist * invR);
    const nz =
      landingDir.z +
      basis.east.z * (eastDist * invR) +
      basis.north.z * (northDist * invR);
    const len = Math.hypot(nx, ny, nz) || 1;
    const ux = nx / len;
    const uy = ny / len;
    const uz = nz / len;
    const surfR = proceduralPlanetSurfaceRadius(planet, ux, uy, uz);
    return {
      x: planet.gx + ux * surfR,
      y: planet.gy + uy * surfR,
      z: planet.gz + uz * surfR,
    };
  };

  // Place 11 mineral/crystal nodes at 10m..52m arc distance around landing site
  for (let i = 0; i < 11; i++) {
    const angle = (i / 11) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const dist = 11 + (i % 3) * 12 + rng() * 8;
    const pos = placeOnSphere(Math.cos(angle) * dist, Math.sin(angle) * dist);
    const resId = mineralPool[i % mineralPool.length];
    const entry = RESOURCE_CATALOG[resId];
    resources.push({
      id: `${planet.id}-RES-${i}`,
      resourceId: resId,
      name: entry.name,
      rarity: entry.rarity,
      amount: entry.rarity === 'common' ? 2 : 1,
      gx: pos.x,
      gy: pos.y,
      gz: pos.z,
      scale: entry.rarity === 'exotic' ? 1.28 : 1.0,
      color: entry.color,
      collected: false,
    });
  }

  // Place 3 Hidden Ancient Ruins around landing hemisphere (20m..48m arc distance)
  const ruinOffsets: Array<[number, number]> = [
    [-22, -16],
    [28, -14],
    [-8, 36],
  ];
  ruinOffsets.forEach(([ed, nd], idx) => {
    const pos = placeOnSphere(ed + (rng() - 0.5) * 6, nd + (rng() - 0.5) * 6);
    const nameIdx = (Math.floor(rng() * RUIN_NAMES.length) + idx) % RUIN_NAMES.length;
    ruins.push({
      id: `${planet.id}-RUIN-${idx}`,
      name: RUIN_NAMES[nameIdx],
      gx: pos.x,
      gy: pos.y,
      gz: pos.z,
      yaw: rng() * Math.PI * 2,
      discovered: false,
      activated: false,
      rewardResource: idx === 1 ? mineralPool[0] : 'void_crystal',
      accentColor: planet.accentColor,
    });
  });

  // Avoid unused import warning for SPAWN_POS / LAUNCHPAD_POS
  void SPAWN_POS;
  void LAUNCHPAD_POS;

  return { resources, ruins };
}

export function evaluatePlanetHazard(planet: PlanetDescriptor): {
  hazard: HazardKind;
  hazardLabel: string;
  drainPerSec: number;
} {
  switch (planet.biome) {
    case 'Ice':
      return {
        hazard: 'cryo',
        hazardLabel: 'Cryo Freeze',
        drainPerSec: 2.6,
      };
    case 'Lava':
      return {
        hazard: 'thermal',
        hazardLabel: 'Thermal Heat',
        drainPerSec: 3.8,
      };
    case 'Alien':
      return {
        hazard: 'toxic',
        hazardLabel: 'Xenospore Mist',
        drainPerSec: 2.1,
      };
    case 'Jungle':
      return {
        hazard: 'toxic',
        hazardLabel: 'Spore Humidity',
        drainPerSec: 1.1,
      };
    default:
      return {
        hazard: 'none',
        hazardLabel: 'Nominal',
        drainPerSec: 0,
      };
  }
}

export function stepSurvivalChallenge(
  player: { health: number; maxHealth: number; energy: number; maxEnergy: number },
  planet: PlanetDescriptor,
  playerPos: Vec3,
  rocketPos: Vec3,
  ruins: AncientRuinSite[],
  onFoot: boolean,
  dt: number,
): SurvivalState {
  const base = evaluatePlanetHazard(planet);
  if (!onFoot) {
    return {
      hazard: 'none',
      temperatureC: 21,
      hazardLabel: 'Cabin Pressurized',
      drainPerSec: 0,
      sheltered: true,
    };
  }

  const distRocket = Math.hypot(
    playerPos.x - rocketPos.x,
    playerPos.y - rocketPos.y,
    playerPos.z - rocketPos.z,
  );
  let nearSanctuary = distRocket <= 10.5;

  if (!nearSanctuary) {
    for (const r of ruins) {
      if (!r.activated) continue;
      const d = Math.hypot(playerPos.x - r.gx, playerPos.y - r.gy, playerPos.z - r.gz);
      if (d <= 10.5) {
        nearSanctuary = true;
        break;
      }
    }
  }

  if (nearSanctuary) {
    player.energy = Math.min(player.maxEnergy, player.energy + 12.0 * dt);
    player.health = Math.min(player.maxHealth, player.health + 5.5 * dt);
  } else if (base.drainPerSec > 0) {
    player.energy = Math.max(0, player.energy - base.drainPerSec * dt);
    if (player.energy <= 0.1) {
      player.health = Math.max(0, player.health - (2.2 + base.drainPerSec * 0.85) * dt);
    }
  }

  return {
    hazard: base.hazard,
    temperatureC: planet.temperatureC,
    hazardLabel: nearSanctuary && base.hazard !== 'none' ? 'Sanctuary Shield' : base.hazardLabel,
    drainPerSec: nearSanctuary ? 0 : base.drainPerSec,
    sheltered: nearSanctuary,
  };
}

export function synthesizeRocketFuel(
  inv: ResourceInventory,
  fuel: number,
  maxFuel: number,
): { success: boolean; nextFuel: number; message: string } {
  if (fuel >= maxFuel - 0.5) {
    return { success: false, nextFuel: fuel, message: 'Fuel tank is already full.' };
  }
  const highYield = Math.round(maxFuel * 0.4);
  const stdYield = Math.round(maxFuel * 0.35);
  if (inv.magma_core >= 1) {
    inv.magma_core -= 1;
    const nextFuel = Math.min(maxFuel, fuel + highYield);
    return {
      success: true,
      nextFuel,
      message: `Synthesized +${highYield} Fuel from 1 Magma Core.`,
    };
  }
  if (inv.ferrite >= 2 && inv.silicate >= 1) {
    inv.ferrite -= 2;
    inv.silicate -= 1;
    const nextFuel = Math.min(maxFuel, fuel + stdYield);
    return {
      success: true,
      nextFuel,
      message: `Synthesized +${stdYield} Fuel from 2 Ferrite + 1 Silicate.`,
    };
  }
  return {
    success: false,
    nextFuel: fuel,
    message: 'Need 1 Magma Core or 2 Ferrite + 1 Silicate.',
  };
}

export function rechargeSuitFromResources(
  inv: ResourceInventory,
  energy: number,
  maxEnergy: number,
  health: number,
  maxHealth: number,
): { success: boolean; nextEnergy: number; nextHealth: number; message: string } {
  if (energy >= maxEnergy - 0.5 && health >= maxHealth - 0.5) {
    return {
      success: false,
      nextEnergy: energy,
      nextHealth: health,
      message: 'Suit vitality is already at 100%.',
    };
  }
  if (inv.bio_amber >= 1) {
    inv.bio_amber -= 1;
    return {
      success: true,
      nextEnergy: Math.min(maxEnergy, energy + 55),
      nextHealth: Math.min(maxHealth, health + 40),
      message: 'Restored Suit Health & Energy from 1 Xenobiotic Amber.',
    };
  }
  if (inv.cryo_shard >= 1) {
    inv.cryo_shard -= 1;
    return {
      success: true,
      nextEnergy: Math.min(maxEnergy, energy + 55),
      nextHealth: Math.min(maxHealth, health + 25),
      message: 'Restored Suit Energy from 1 Cryo Prism.',
    };
  }
  if (inv.silicate >= 2) {
    inv.silicate -= 2;
    return {
      success: true,
      nextEnergy: Math.min(maxEnergy, energy + 40),
      nextHealth: Math.min(maxHealth, health + 20),
      message: 'Restored Suit Systems from 2 Solar Silicate.',
    };
  }
  return {
    success: false,
    nextEnergy: energy,
    nextHealth: health,
    message: 'Need 1 Bio Amber, 1 Cryo Prism, or 2 Silicate.',
  };
}

export function advanceMissionProgress(
  missions: MissionRecord[],
  missionId: string,
  amount: number,
  absolute = false,
): { xpEarned: number; newlyCompleted: MissionRecord[] } {
  let xpEarned = 0;
  const newlyCompleted: MissionRecord[] = [];
  for (const m of missions) {
    if (m.id !== missionId || m.completed) continue;
    m.progress = absolute
      ? Math.min(m.target, Math.max(m.progress, amount))
      : Math.min(m.target, m.progress + amount);
    if (m.progress >= m.target) {
      m.completed = true;
      xpEarned += m.xpReward;
      newlyCompleted.push(m);
    }
  }
  return { xpEarned, newlyCompleted };
}
