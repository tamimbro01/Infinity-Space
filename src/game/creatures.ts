import { computeSphericalBasis, proceduralPlanetSurfaceRadius } from './planetTerrain';
import {
  LAUNCHPAD_POS,
  SPAWN_POS,
  WORLD_BOUNDARY_RADIUS,
  effectiveGroundHeightAt,
} from './terrainMath';
import { createSeededRng } from './universe';
import type {
  CreatureArchetype,
  CreatureBehavior,
  CreatureSize,
  CreatureState,
  PlanetBiome,
  PlanetDescriptor,
  ResourceId,
  Vec3,
} from './types';

interface CreatureSpeciesTemplate {
  archetype: CreatureArchetype;
  behavior: CreatureBehavior;
  size: CreatureSize;
  scale: number;
  maxHp: number;
  speed: number;
  name: string;
  primaryColor: string;
  accentColor: string;
  rewardResource: ResourceId;
}

function getBiomeSpecies(biome: PlanetBiome): CreatureSpeciesTemplate[] {
  switch (biome) {
    case 'Desert':
      return [
        {
          archetype: 'strider',
          behavior: 'peaceful',
          size: 'small',
          scale: 0.95,
          maxHp: 45,
          speed: 3.4,
          name: 'Dune Strider',
          primaryColor: '#f59e0b',
          accentColor: '#38bdf8',
          rewardResource: 'silicate',
        },
        {
          archetype: 'golem',
          behavior: 'neutral',
          size: 'large',
          scale: 1.75,
          maxHp: 110,
          speed: 2.3,
          name: 'Sandstone Shellback',
          primaryColor: '#9a3412',
          accentColor: '#facc15',
          rewardResource: 'ferrite',
        },
        {
          archetype: 'stalker',
          behavior: 'hostile',
          size: 'medium',
          scale: 1.15,
          maxHp: 75,
          speed: 5.2,
          name: 'Canyon Stalker',
          primaryColor: '#b91c1c',
          accentColor: '#fb923c',
          rewardResource: 'magma_core',
        },
        {
          archetype: 'leviathan',
          behavior: 'neutral',
          size: 'giant',
          scale: 2.9,
          maxHp: 220,
          speed: 1.9,
          name: 'Solar Colossus',
          primaryColor: '#d97706',
          accentColor: '#e879f9',
          rewardResource: 'void_crystal',
        },
      ];
    case 'Ice':
      return [
        {
          archetype: 'strider',
          behavior: 'peaceful',
          size: 'small',
          scale: 1.0,
          maxHp: 45,
          speed: 3.6,
          name: 'Frost Hopper',
          primaryColor: '#e0f2fe',
          accentColor: '#38bdf8',
          rewardResource: 'cryo_shard',
        },
        {
          archetype: 'golem',
          behavior: 'neutral',
          size: 'large',
          scale: 1.85,
          maxHp: 120,
          speed: 2.2,
          name: 'Glacier Golem',
          primaryColor: '#7dd3fc',
          accentColor: '#ffffff',
          rewardResource: 'cryo_shard',
        },
        {
          archetype: 'stalker',
          behavior: 'hostile',
          size: 'medium',
          scale: 1.15,
          maxHp: 75,
          speed: 5.1,
          name: 'Rime Prowler',
          primaryColor: '#0284c7',
          accentColor: '#67e8f9',
          rewardResource: 'cryo_shard',
        },
        {
          archetype: 'leviathan',
          behavior: 'neutral',
          size: 'giant',
          scale: 3.1,
          maxHp: 240,
          speed: 1.8,
          name: 'Cryo Leviathan',
          primaryColor: '#bae6fd',
          accentColor: '#22d3ee',
          rewardResource: 'void_crystal',
        },
      ];
    case 'Lava':
      return [
        {
          archetype: 'strider',
          behavior: 'peaceful',
          size: 'small',
          scale: 0.95,
          maxHp: 50,
          speed: 3.7,
          name: 'Ember Skitter',
          primaryColor: '#78716c',
          accentColor: '#f97316',
          rewardResource: 'silicate',
        },
        {
          archetype: 'golem',
          behavior: 'neutral',
          size: 'large',
          scale: 1.85,
          maxHp: 135,
          speed: 2.2,
          name: 'Basalt Titan',
          primaryColor: '#292524',
          accentColor: '#fb923c',
          rewardResource: 'magma_core',
        },
        {
          archetype: 'stalker',
          behavior: 'hostile',
          size: 'medium',
          scale: 1.2,
          maxHp: 85,
          speed: 5.4,
          name: 'Pyro Stalker',
          primaryColor: '#450a0a',
          accentColor: '#ef4444',
          rewardResource: 'magma_core',
        },
        {
          archetype: 'leviathan',
          behavior: 'hostile',
          size: 'giant',
          scale: 3.15,
          maxHp: 260,
          speed: 2.4,
          name: 'Magma Behemoth',
          primaryColor: '#1c1917',
          accentColor: '#facc15',
          rewardResource: 'void_crystal',
        },
      ];
    case 'Jungle':
      return [
        {
          archetype: 'strider',
          behavior: 'peaceful',
          size: 'small',
          scale: 1.0,
          maxHp: 45,
          speed: 3.8,
          name: 'Canopy Strider',
          primaryColor: '#22c55e',
          accentColor: '#a3e635',
          rewardResource: 'bio_amber',
        },
        {
          archetype: 'golem',
          behavior: 'neutral',
          size: 'large',
          scale: 1.75,
          maxHp: 115,
          speed: 2.4,
          name: 'Moss Carapace',
          primaryColor: '#166534',
          accentColor: '#2dd4bf',
          rewardResource: 'bio_amber',
        },
        {
          archetype: 'stalker',
          behavior: 'hostile',
          size: 'medium',
          scale: 1.15,
          maxHp: 80,
          speed: 5.2,
          name: 'Venom Stalker',
          primaryColor: '#0f766e',
          accentColor: '#f472b6',
          rewardResource: 'bio_amber',
        },
        {
          archetype: 'leviathan',
          behavior: 'neutral',
          size: 'giant',
          scale: 3.0,
          maxHp: 230,
          speed: 2.0,
          name: 'Verdant Goliath',
          primaryColor: '#15803d',
          accentColor: '#bef264',
          rewardResource: 'void_crystal',
        },
      ];
    case 'Ocean':
      return [
        {
          archetype: 'strider',
          behavior: 'peaceful',
          size: 'small',
          scale: 1.0,
          maxHp: 45,
          speed: 3.6,
          name: 'Tidal Walker',
          primaryColor: '#38bdf8',
          accentColor: '#fde047',
          rewardResource: 'cryo_shard',
        },
        {
          archetype: 'golem',
          behavior: 'neutral',
          size: 'large',
          scale: 1.75,
          maxHp: 115,
          speed: 2.3,
          name: 'Coral Sentinel',
          primaryColor: '#0284c7',
          accentColor: '#f43f5e',
          rewardResource: 'bio_amber',
        },
        {
          archetype: 'stalker',
          behavior: 'hostile',
          size: 'medium',
          scale: 1.15,
          maxHp: 78,
          speed: 5.0,
          name: 'Reef Snapper',
          primaryColor: '#0f172a',
          accentColor: '#38bdf8',
          rewardResource: 'cryo_shard',
        },
        {
          archetype: 'leviathan',
          behavior: 'peaceful',
          size: 'giant',
          scale: 3.1,
          maxHp: 220,
          speed: 1.9,
          name: 'Pelagic Titan',
          primaryColor: '#0ea5e9',
          accentColor: '#22d3ee',
          rewardResource: 'void_crystal',
        },
      ];
    case 'Crystal':
      return [
        {
          archetype: 'strider',
          behavior: 'peaceful',
          size: 'small',
          scale: 1.0,
          maxHp: 50,
          speed: 3.5,
          name: 'Prism Gazelle',
          primaryColor: '#e879f9',
          accentColor: '#22d3ee',
          rewardResource: 'void_crystal',
        },
        {
          archetype: 'golem',
          behavior: 'neutral',
          size: 'large',
          scale: 1.85,
          maxHp: 130,
          speed: 2.2,
          name: 'Amethyst Bastion',
          primaryColor: '#6d28d9',
          accentColor: '#f0abfc',
          rewardResource: 'void_crystal',
        },
        {
          archetype: 'stalker',
          behavior: 'hostile',
          size: 'medium',
          scale: 1.15,
          maxHp: 80,
          speed: 5.1,
          name: 'Shard Lurker',
          primaryColor: '#4c1d95',
          accentColor: '#f472b6',
          rewardResource: 'cryo_shard',
        },
        {
          archetype: 'leviathan',
          behavior: 'neutral',
          size: 'giant',
          scale: 3.15,
          maxHp: 240,
          speed: 1.9,
          name: 'Astral Colossus',
          primaryColor: '#9333ea',
          accentColor: '#22d3ee',
          rewardResource: 'void_crystal',
        },
      ];
    case 'Alien':
      return [
        {
          archetype: 'strider',
          behavior: 'peaceful',
          size: 'small',
          scale: 1.0,
          maxHp: 48,
          speed: 3.7,
          name: 'Spore Walker',
          primaryColor: '#2dd4bf',
          accentColor: '#bef264',
          rewardResource: 'bio_amber',
        },
        {
          archetype: 'golem',
          behavior: 'neutral',
          size: 'large',
          scale: 1.8,
          maxHp: 125,
          speed: 2.4,
          name: 'Xeno Warden',
          primaryColor: '#4338ca',
          accentColor: '#a3e635',
          rewardResource: 'void_crystal',
        },
        {
          archetype: 'stalker',
          behavior: 'hostile',
          size: 'medium',
          scale: 1.18,
          maxHp: 85,
          speed: 5.3,
          name: 'Void Stalker',
          primaryColor: '#701a75',
          accentColor: '#bef264',
          rewardResource: 'bio_amber',
        },
        {
          archetype: 'leviathan',
          behavior: 'hostile',
          size: 'giant',
          scale: 3.2,
          maxHp: 260,
          speed: 2.3,
          name: 'Xeno Leviathan',
          primaryColor: '#312e81',
          accentColor: '#f472b6',
          rewardResource: 'void_crystal',
        },
      ];
  }
}

export function spawnPlanetCreatures(
  planet: PlanetDescriptor,
  landingDir: Vec3 = { x: 0, y: 1, z: 0 },
): CreatureState[] {
  const rng = createSeededRng(planet.seed ^ 0x9931);
  const templates = getBiomeSpecies(planet.biome);
  const creatures: CreatureState[] = [];

  if (planet.isHomePlanet) {
    // Curated positions on Aurelia Prime keep spawn & launchpad clear while showcasing all 4 archetypes + Giant
    const spots: Array<[number, number, number]> = [
      [-14, 15, 0], // Peaceful Dune Strider near spawn clearing
      [16, 14, 0], // Peaceful Dune Strider
      [-26, 26, 1], // Large Neutral Sandstone Shellback
      [29, -8, 1], // Large Neutral Sandstone Shellback
      [-38, -22, 2], // Hostile Canyon Stalker (outer canyon)
      [40, 28, 2], // Hostile Canyon Stalker
      [48, -42, 3], // Giant Solar Colossus (~6m)
    ];

    spots.forEach(([x, z, tmplIdx], idx) => {
      const t = templates[tmplIdx % templates.length];
      const y = effectiveGroundHeightAt(x, z);
      creatures.push({
        id: `${planet.id}-CRE-${idx}`,
        name: t.name,
        archetype: t.archetype,
        behavior: t.behavior,
        size: t.size,
        scale: t.scale,
        gx: x,
        gy: y,
        gz: z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: rng() * Math.PI * 2,
        hp: t.maxHp,
        maxHp: t.maxHp,
        speed: t.speed,
        aiMode: 'wander',
        modeTimer: 1 + rng() * 2,
        attackCooldown: 0,
        hitFlashTimer: 0,
        dissolveProgress: 0,
        scanned: false,
        provoked: false,
        homeGx: x,
        homeGy: y,
        homeGz: z,
        patrolPhase: rng() * Math.PI * 2,
        primaryColor: t.primaryColor,
        accentColor: t.accentColor,
        rewardResource: t.rewardResource,
      });
    });

    return creatures;
  }

  // Procedural spherical planet: scatter 7 creatures around landing hemisphere (2 peaceful, 2 large neutral, 2 hostile, 1 giant)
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

  const placements: Array<[number, number, number]> = [
    [-14, 14, 0],
    [16, 12, 0],
    [-26, -12, 1],
    [25, 22, 1],
    [-34, 24, 2],
    [35, -24, 2],
    [6, -42, 3], // Giant creature clearly visible on horizon!
  ];

  placements.forEach(([ed, nd, tmplIdx], idx) => {
    const t = templates[tmplIdx % templates.length];
    const pos = placeOnSphere(ed, nd);
    creatures.push({
      id: `${planet.id}-CRE-${idx}`,
      name: t.name,
      archetype: t.archetype,
      behavior: t.behavior,
      size: t.size,
      scale: t.scale,
      gx: pos.x,
      gy: pos.y,
      gz: pos.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: rng() * Math.PI * 2,
      hp: t.maxHp,
      maxHp: t.maxHp,
      speed: t.speed,
      aiMode: 'wander',
      modeTimer: 1 + rng() * 2,
      attackCooldown: 0,
      hitFlashTimer: 0,
      dissolveProgress: 0,
      scanned: false,
      provoked: false,
      homeGx: pos.x,
      homeGy: pos.y,
      homeGz: pos.z,
      patrolPhase: rng() * Math.PI * 2,
      primaryColor: t.primaryColor,
      accentColor: t.accentColor,
      rewardResource: t.rewardResource,
    });
  });

  return creatures;
}

export interface CreatureStepEvents {
  playerDamaged: number;
  knockbackDir: Vec3;
  attackWarningTriggered: boolean;
  shotsFired: Array<{
    origin: Vec3;
    velocity: Vec3;
    damage: number;
    color: string;
  }>;
}

export function stepCreatureAI(
  creatures: CreatureState[],
  planet: PlanetDescriptor,
  playerGalacticPos: Vec3,
  playerSprinting: boolean,
  playerOnFoot: boolean,
  rocketGalacticPos: Vec3,
  dt: number,
  elapsed: number,
): CreatureStepEvents {
  const events: CreatureStepEvents = {
    playerDamaged: 0,
    knockbackDir: { x: 0, y: 0, z: 0 },
    attackWarningTriggered: false,
    shotsFired: [],
  };

  if (dt <= 0) return events;

  for (const c of creatures) {
    c.hitFlashTimer = Math.max(0, c.hitFlashTimer - dt);
    c.attackCooldown = Math.max(0, c.attackCooldown - dt);

    if (c.aiMode === 'defeated') {
      c.dissolveProgress = Math.min(1, c.dissolveProgress + dt * 2.4);
      continue;
    }

    const dxP = playerGalacticPos.x - c.gx;
    const dyP = playerGalacticPos.y - c.gy;
    const dzP = playerGalacticPos.z - c.gz;
    const distToPlayer = Math.hypot(dxP, dyP, dzP);

    const distToHome = Math.hypot(c.gx - c.homeGx, c.gy - c.homeGy, c.gz - c.homeGz);
    const aggroRange = c.size === 'giant' ? 24 : 18;
    const strikeRange = c.size === 'giant' ? 4.4 : 2.55;
    const isAggressive =
      playerOnFoot &&
      ((c.behavior === 'hostile') || (c.behavior === 'neutral' && c.provoked));

    // Compute local radial up normal
    let ux = 0;
    let uy = 1;
    let uz = 0;
    if (!planet.isHomePlanet) {
      const rx = c.gx - planet.gx;
      const ry = c.gy - planet.gy;
      const rz = c.gz - planet.gz;
      const rLen = Math.hypot(rx, ry, rz) || 1;
      ux = rx / rLen;
      uy = ry / rLen;
      uz = rz / rLen;
    }

    const projectTangent = (vx: number, vy: number, vz: number): Vec3 => {
      const dot = vx * ux + vy * uy + vz * uz;
      const tx = vx - dot * ux;
      const ty = vy - dot * uy;
      const tz = vz - dot * uz;
      const len = Math.hypot(tx, ty, tz);
      if (len < 0.0001) return { x: 0, y: 0, z: 0 };
      return { x: tx / len, y: ty / len, z: tz / len };
    };

    // State machine transitions
    if (c.aiMode === 'stunned') {
      c.modeTimer -= dt;
      if (c.modeTimer <= 0) {
        c.aiMode = isAggressive ? 'chase' : 'wander';
      }
    } else if (c.aiMode === 'windup') {
      c.modeTimer -= dt;
      const dir = projectTangent(dxP, dyP, dzP);
      if (planet.isHomePlanet) {
        c.yaw = Math.atan2(dir.x, dir.z);
      }
      if (c.modeTimer <= 0) {
        c.aiMode = 'lunge';
        c.modeTimer = 0.28;
        const lungeSpeed = c.speed * 2.15;
        c.vx = dir.x * lungeSpeed;
        c.vy = dir.y * lungeSpeed;
        c.vz = dir.z * lungeSpeed;
      }
    } else if (c.aiMode === 'lunge') {
      c.modeTimer -= dt;
      c.gx += c.vx * dt;
      c.gy += c.vy * dt;
      c.gz += c.vz * dt;
      if (playerOnFoot && c.attackCooldown <= 0 && distToPlayer <= strikeRange) {
        const dmg = c.size === 'giant' ? 22 : c.size === 'large' ? 16 : 12;
        events.playerDamaged += dmg;
        const pushDir = projectTangent(dxP, dyP, dzP);
        events.knockbackDir = pushDir;
        c.attackCooldown = 1.45;
      }
      if (c.modeTimer <= 0) {
        c.aiMode = isAggressive ? 'chase' : 'wander';
        c.vx = 0;
        c.vy = 0;
        c.vz = 0;
      }
    } else if (isAggressive && distToPlayer <= aggroRange && distToHome <= 36) {
      if (distToPlayer <= strikeRange * 1.25 && c.attackCooldown <= 0) {
        c.aiMode = 'windup';
        c.modeTimer = c.size === 'giant' ? 0.72 : 0.54;
        events.attackWarningTriggered = true;
      } else {
        c.aiMode = 'chase';
        const dir = projectTangent(dxP, dyP, dzP);
        const chaseSpd = c.speed * (c.size === 'giant' ? 1.15 : 1.0);
        c.gx += dir.x * chaseSpd * dt;
        c.gy += dir.y * chaseSpd * dt;
        c.gz += dir.z * chaseSpd * dt;
        if (planet.isHomePlanet) {
          c.yaw = Math.atan2(dir.x, dir.z);
        } else {
          c.yaw = elapsed * 0.1;
        }

        // Medium-range bio-plasma spit volley for planetary firefight action
        if (distToPlayer > 5.0 && distToPlayer <= aggroRange && c.attackCooldown <= 0) {
          const sx = c.gx + ux * (1.25 * c.scale);
          const sy = c.gy + uy * (1.25 * c.scale);
          const sz = c.gz + uz * (1.25 * c.scale);
          const aimX = playerGalacticPos.x - sx;
          const aimY = playerGalacticPos.y + 1.0 - sy;
          const aimZ = playerGalacticPos.z - sz;
          const aimLen = Math.hypot(aimX, aimY, aimZ) || 1;
          const boltSpd = 24;
          events.shotsFired.push({
            origin: { x: sx, y: sy, z: sz },
            velocity: {
              x: (aimX / aimLen) * boltSpd,
              y: (aimY / aimLen) * boltSpd,
              z: (aimZ / aimLen) * boltSpd,
            },
            damage: c.size === 'giant' ? 14 : 9,
            color: c.accentColor,
          });
          c.attackCooldown = 2.4;
        }
      }
    } else if (
      c.behavior === 'peaceful' &&
      playerOnFoot &&
      ((playerSprinting && distToPlayer < 7.5) || distToPlayer < 3.6)
    ) {
      c.aiMode = 'flee';
      const away = projectTangent(-dxP, -dyP, -dzP);
      const fleeSpd = c.speed * 1.45;
      c.gx += away.x * fleeSpd * dt;
      c.gy += away.y * fleeSpd * dt;
      c.gz += away.z * fleeSpd * dt;
      if (planet.isHomePlanet) {
        c.yaw = Math.atan2(away.x, away.z);
      }
    } else {
      c.aiMode = 'wander';
      const orbitAngle = c.patrolPhase + elapsed * (c.size === 'giant' ? 0.22 : 0.45);
      const wanderR = c.size === 'giant' ? 7.5 : 5.5;
      if (planet.isHomePlanet) {
        const tx = c.homeGx + Math.cos(orbitAngle) * wanderR;
        const tz = c.homeGz + Math.sin(orbitAngle) * wanderR;
        const wdx = tx - c.gx;
        const wdz = tz - c.gz;
        const wLen = Math.hypot(wdx, wdz) || 1;
        const moveSpd = Math.min(c.speed * 0.55, wLen * 2);
        c.gx += (wdx / wLen) * moveSpd * dt;
        c.gz += (wdz / wLen) * moveSpd * dt;
        c.yaw = Math.atan2(wdx, wdz);
      } else {
        const basis = computeSphericalBasis({ x: ux, y: uy, z: uz });
        const tangentX =
          basis.east.x * Math.cos(orbitAngle) + basis.north.x * Math.sin(orbitAngle);
        const tangentY =
          basis.east.y * Math.cos(orbitAngle) + basis.north.y * Math.sin(orbitAngle);
        const tangentZ =
          basis.east.z * Math.cos(orbitAngle) + basis.north.z * Math.sin(orbitAngle);
        const wanderSpd = c.speed * 0.48;
        c.gx += tangentX * wanderSpd * dt;
        c.gy += tangentY * wanderSpd * dt;
        c.gz += tangentZ * wanderSpd * dt;
        // Pull gently toward home anchor if drifted far
        if (distToHome > 16) {
          const back = projectTangent(c.homeGx - c.gx, c.homeGy - c.gy, c.homeGz - c.gz);
          c.gx += back.x * c.speed * 0.6 * dt;
          c.gy += back.y * c.speed * 0.6 * dt;
          c.gz += back.z * c.speed * 0.6 * dt;
        }
      }
    }

    // Clamp onto planetary ground surface & avoid spawn/rocket exclusion zone on Home Planet
    if (planet.isHomePlanet) {
      const rCenter = Math.hypot(c.gx, c.gz);
      if (rCenter > WORLD_BOUNDARY_RADIUS - 3) {
        const s = (WORLD_BOUNDARY_RADIUS - 3) / rCenter;
        c.gx *= s;
        c.gz *= s;
      }
      const dRocket = Math.hypot(c.gx - rocketGalacticPos.x, c.gz - rocketGalacticPos.z);
      if (dRocket < 6.2 && dRocket > 0.01) {
        const push = 6.2 - dRocket;
        c.gx += ((c.gx - rocketGalacticPos.x) / dRocket) * push;
        c.gz += ((c.gz - rocketGalacticPos.z) / dRocket) * push;
      }
      c.gy = effectiveGroundHeightAt(c.gx, c.gz);
    } else {
      const rx = c.gx - planet.gx;
      const ry = c.gy - planet.gy;
      const rz = c.gz - planet.gz;
      const len = Math.hypot(rx, ry, rz) || 1;
      const nux = rx / len;
      const nuy = ry / len;
      const nuz = rz / len;
      const surfR = proceduralPlanetSurfaceRadius(planet, nux, nuy, nuz);
      c.gx = planet.gx + nux * surfR;
      c.gy = planet.gy + nuy * surfR;
      c.gz = planet.gz + nuz * surfR;
    }
  }

  void SPAWN_POS;
  void LAUNCHPAD_POS;
  return events;
}

export interface PulseWaveResult {
  scannedCreatures: CreatureState[];
  defeatedCreatures: CreatureState[];
  hitAny: boolean;
}

/**
 * Player Scanner / Repulsor Pulse ([R] or Action button):
 * - Scans unscanned wildlife within 14m
 * - Stuns & damages hostile/provoked creatures (or provokes Neutral beasts if hit at close range <= 10m)
 */
export function applyScannerPulse(
  creatures: CreatureState[],
  playerGalacticPos: Vec3,
  pulseDamage = 38,
  pulseRadius = 14,
): PulseWaveResult {
  const scannedCreatures: CreatureState[] = [];
  const defeatedCreatures: CreatureState[] = [];
  let hitAny = false;

  for (const c of creatures) {
    if (c.aiMode === 'defeated') continue;
    const dx = c.gx - playerGalacticPos.x;
    const dy = c.gy - playerGalacticPos.y;
    const dz = c.gz - playerGalacticPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > pulseRadius) continue;

    hitAny = true;
    if (!c.scanned) {
      c.scanned = true;
      scannedCreatures.push(c);
    }

    if (c.behavior === 'hostile' || (c.behavior === 'neutral' && (c.provoked || dist <= 9.5))) {
      if (c.behavior === 'neutral') c.provoked = true;
      c.hp = Math.max(0, c.hp - pulseDamage);
      c.hitFlashTimer = 0.2;
      if (c.hp <= 0) {
        c.aiMode = 'defeated';
        c.dissolveProgress = 0;
        defeatedCreatures.push(c);
      } else {
        c.aiMode = 'stunned';
        c.modeTimer = 0.45;
      }
    }
  }

  return { scannedCreatures, defeatedCreatures, hitAny };
}
