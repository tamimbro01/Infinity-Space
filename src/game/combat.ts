import { proceduralPlanetSurfaceRadius } from './planetTerrain';
import { createSeededRng } from './universe';
import type {
  AimedPlanetInfo,
  AlienShipState,
  CreatureState,
  HomingMissileState,
  PlanetDescriptor,
  ProjectileKind,
  ProjectileState,
  SurfaceResourceNode,
  Vec3,
} from './types';

export const ROCKET_MAX_MISSILES = 6;
export const ROCKET_MISSILE_RELOAD_SEC = 2.6;
export const ROCKET_MISSILE_COOLDOWN_SEC = 0.55;
export const ROCKET_MISSILE_SPEED = 420;
export const ROCKET_MISSILE_MAX_LIFE = 16.0;
export const PLANET_BASE_INTEGRITY = 100;
export const PLANET_MISSILE_DAMAGE = 50;
export const COMBO_DECAY_SEC = 4.2;

export function getComboRankLabel(comboCount: number): string {
  if (comboCount >= 20) return 'COSMIC KO';
  if (comboCount >= 12) return 'ULTRA';
  if (comboCount >= 7) return 'BLITZ';
  if (comboCount >= 4) return 'HYPER HIT';
  if (comboCount >= 2) return 'COMBO';
  return '';
}

/**
 * Finds whichever loaded/nearby planet lies closest to the player's or camera's aim ray.
 * Works across both planetary skies and deep interstellar space.
 */
export function findAimedPlanet(
  origin: Vec3,
  forwardDir: Vec3,
  planets: PlanetDescriptor[],
  destroyedPlanetIds: Set<string>,
  maxConeAngleRad = 0.45,
): AimedPlanetInfo | null {
  const fLen = Math.hypot(forwardDir.x, forwardDir.y, forwardDir.z) || 1;
  const fx = forwardDir.x / fLen;
  const fy = forwardDir.y / fLen;
  const fz = forwardDir.z / fLen;

  let best: AimedPlanetInfo | null = null;
  let bestScore = Infinity;

  for (const p of planets) {
    const dx = p.gx - origin.x;
    const dy = p.gy - origin.y;
    const dz = p.gz - origin.z;
    const distCenter = Math.hypot(dx, dy, dz);
    if (distCenter < 1) continue;

    // Exclude the planet we are currently standing right inside/on top of unless looking at another world
    const surfDist = Math.max(0, distCenter - p.radius);
    if (surfDist < 12 && p.isHomePlanet) continue;

    const ux = dx / distCenter;
    const uy = dy / distCenter;
    const uz = dz / distCenter;
    const dot = Math.max(-1, Math.min(1, ux * fx + uy * fy + uz * fz));
    const angle = Math.acos(dot);

    // Generous angular cone bias scaled slightly for giant nearby worlds
    const angularWidth = Math.atan2(p.radius * 1.5, distCenter);
    const effectiveMaxAngle = Math.min(0.82, maxConeAngleRad + angularWidth);

    if (angle <= effectiveMaxAngle) {
      // Favor planets closer to reticle center, with slight preference to closer worlds on ties
      const score = angle - angularWidth * 0.25 + surfDist * 0.000012;
      if (score < bestScore) {
        bestScore = score;
        best = {
          planet: p,
          distance: surfDist,
          angleRad: angle,
          destroyed: destroyedPlanetIds.has(p.id),
        };
      }
    }
  }

  return best;
}

/**
 * Fallback lock-on when the pilot presses Missile without centering a planet inside the reticle:
 * selects the best undamaged procedural world in the forward hemisphere (or closest nearby world).
 */
export function findFallbackPlanetTarget(
  origin: Vec3,
  forwardDir: Vec3,
  planets: PlanetDescriptor[],
  destroyedPlanetIds: Set<string>,
  maxRange = 4500,
): PlanetDescriptor | null {
  const fLen = Math.hypot(forwardDir.x, forwardDir.y, forwardDir.z) || 1;
  const fx = forwardDir.x / fLen;
  const fy = forwardDir.y / fLen;
  const fz = forwardDir.z / fLen;

  let best: PlanetDescriptor | null = null;
  let bestScore = Infinity;

  for (const p of planets) {
    if (p.isHomePlanet || destroyedPlanetIds.has(p.id)) continue;
    const dx = p.gx - origin.x;
    const dy = p.gy - origin.y;
    const dz = p.gz - origin.z;
    const distCenter = Math.hypot(dx, dy, dz);
    const surfDist = Math.max(0, distCenter - p.radius);
    if (surfDist > maxRange || surfDist < 8) continue;

    const dot = Math.max(-1, Math.min(1, (dx / distCenter) * fx + (dy / distCenter) * fy + (dz / distCenter) * fz));
    // Prefer planets generally ahead of the rocket, then closest distance
    const forwardPenalty = dot < -0.15 ? 2.5 : 1 - dot;
    const score = forwardPenalty * 900 + surfDist;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }

  return best;
}

/**
 * Finds the best alien spaceship target near the aim reticle for homing missile locks.
 */
export function findAimedAlienShip(
  origin: Vec3,
  forwardDir: Vec3,
  ships: AlienShipState[],
  maxRange = 520,
  maxConeAngleRad = 0.36,
): AlienShipState | null {
  const fLen = Math.hypot(forwardDir.x, forwardDir.y, forwardDir.z) || 1;
  const fx = forwardDir.x / fLen;
  const fy = forwardDir.y / fLen;
  const fz = forwardDir.z / fLen;

  let best: AlienShipState | null = null;
  let bestScore = Infinity;

  for (const s of ships) {
    if (s.destroyed) continue;
    const dx = s.gx - origin.x;
    const dy = s.gy - origin.y;
    const dz = s.gz - origin.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 1 || dist > maxRange) continue;

    const dot = Math.max(-1, Math.min(1, (dx / dist) * fx + (dy / dist) * fy + (dz / dist) * fz));
    const angle = Math.acos(dot);
    if (angle <= maxConeAngleRad) {
      const score = angle + dist * 0.0003;
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
  }

  return best;
}

/**
 * Deterministically spawns composite alien spaceships patrolling a planet's atmosphere
 * (hovering above terrain/sky) and surrounding orbit in deep space.
 */
export function spawnAlienShipsForPlanet(
  planet: PlanetDescriptor,
  destroyedPlanetIds: Set<string>,
): AlienShipState[] {
  if (destroyedPlanetIds.has(planet.id)) {
    return [];
  }

  const rng = createSeededRng(planet.seed ^ 0x77b3);
  const ships: AlienShipState[] = [];

  if (planet.isHomePlanet) {
    // 2 atmospheric alien scout saucers patrolling outer Aurelia canyons & high orbit
    const homeConfigs: Array<{
      angle: number;
      radius: number;
      alt: number;
      kind: AlienShipState['kind'];
      name: string;
    }> = [
      { angle: 0.75, radius: 74, alt: 52, kind: 'interceptor', name: 'Vanguard Saucer' },
      { angle: 3.35, radius: 92, alt: 68, kind: 'raider', name: 'Xeno Gunship' },
      { angle: 5.1, radius: 115, alt: 165, kind: 'interceptor', name: 'Orbital Sentinel' },
    ];
    homeConfigs.forEach((cfg, idx) => {
      const gx = planet.gx + Math.cos(cfg.angle) * cfg.radius;
      const gz = planet.gz + Math.sin(cfg.angle) * cfg.radius;
      const gy = cfg.alt;
      const isRaider = cfg.kind === 'raider';
      ships.push({
        id: `${planet.id}-SHIP-${idx}`,
        name: cfg.name,
        kind: cfg.kind,
        planetId: planet.id,
        inAtmosphere: cfg.alt < 100,
        gx,
        gy,
        gz,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: cfg.angle + Math.PI * 0.5,
        hp: isRaider ? 120 : 75,
        maxHp: isRaider ? 120 : 75,
        speed: isRaider ? 20 : 28,
        orbitAngle: cfg.angle,
        orbitRadius: cfg.radius,
        orbitAltitude: cfg.alt,
        fireCooldown: 1.5 + rng() * 1.8,
        hitFlashTimer: 0,
        dissolveProgress: 0,
        destroyed: false,
        primaryColor: isRaider ? '#991b1b' : '#4338ca',
        accentColor: isRaider ? '#f97316' : '#22d3ee',
      });
    });
    return ships;
  }

  // Procedural planets: 2 planetary atmosphere patrol saucers + 2 orbital raiders in space!
  const totalShips = 4;
  for (let i = 0; i < totalShips; i++) {
    const inAtmo = i < 2;
    const isRaider = i % 2 === 1;
    const angle = (i / totalShips) * Math.PI * 2 + rng() * 0.6;
    const orbitR = inAtmo
      ? planet.radius + 26 + rng() * 14
      : planet.radius * (1.85 + rng() * 0.85) + 28;
    const tilt = (rng() - 0.5) * 0.65;
    const gx = planet.gx + Math.cos(angle) * orbitR;
    const gy = planet.gy + Math.sin(tilt) * orbitR * 0.55;
    const gz = planet.gz + Math.sin(angle) * orbitR;

    ships.push({
      id: `${planet.id}-SHIP-${i}`,
      name: isRaider ? `${planet.name} Raider` : `${planet.name} Interceptor`,
      kind: isRaider ? 'raider' : 'interceptor',
      planetId: planet.id,
      inAtmosphere: inAtmo,
      gx,
      gy,
      gz,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: angle + Math.PI * 0.5,
      hp: isRaider ? 130 : 80,
      maxHp: isRaider ? 130 : 80,
      speed: isRaider ? 22 : 31,
      orbitAngle: angle,
      orbitRadius: orbitR,
      orbitAltitude: tilt,
      fireCooldown: 1.4 + rng() * 1.8,
      hitFlashTimer: 0,
      dissolveProgress: 0,
      destroyed: false,
      primaryColor: isRaider ? '#7f1d1d' : '#312e81',
      accentColor: isRaider ? '#fb7185' : '#38bdf8',
    });
  }

  return ships;
}

export interface AlienShipStepResult {
  shotsFired: Array<{
    origin: Vec3;
    velocity: Vec3;
    damage: number;
    color: string;
  }>;
}

/**
 * Updates alien spaceship patrol orbits, pursuit maneuvers, and active laser firing.
 */
export function stepAlienShipAI(
  ships: AlienShipState[],
  targetPos: Vec3,
  targetVel: Vec3,
  planet: PlanetDescriptor,
  playerBoarded: boolean,
  playerInSafeLaunchpad: boolean,
  dt: number,
  elapsed: number,
): AlienShipStepResult {
  const shotsFired: AlienShipStepResult['shotsFired'] = [];
  if (dt <= 0) return { shotsFired };

  for (const s of ships) {
    s.hitFlashTimer = Math.max(0, s.hitFlashTimer - dt);
    s.fireCooldown = Math.max(0, s.fireCooldown - dt);

    if (s.destroyed) {
      s.dissolveProgress = Math.min(1, s.dissolveProgress + dt * 1.8);
      continue;
    }

    const dxT = targetPos.x - s.gx;
    const dyT = targetPos.y - s.gy;
    const dzT = targetPos.z - s.gz;
    const distToTarget = Math.hypot(dxT, dyT, dzT);

    const engageRange = playerBoarded ? 240 : 105;
    const isEngaging = !playerInSafeLaunchpad && distToTarget <= engageRange;

    if (isEngaging && distToTarget > 24) {
      // Strafe and orbit smoothly toward player while maintaining safe dogfight spacing
      const idealDist = playerBoarded ? 55 : 32;
      const approachWeight = distToTarget > idealDist ? 0.65 : -0.35;
      const ux = dxT / distToTarget;
      const uy = dyT / distToTarget;
      const uz = dzT / distToTarget;

      // Tangent strafe vector perpendicular to target ray
      const strafeDir = s.kind === 'raider' ? -1 : 1;
      const tx = -uz * strafeDir;
      const tz = ux * strafeDir;
      const moveX = ux * approachWeight + tx * 0.78;
      const moveY = uy * approachWeight + Math.sin(elapsed * 1.4 + s.orbitAngle) * 0.22;
      const moveZ = uz * approachWeight + tz * 0.78;
      const mLen = Math.hypot(moveX, moveY, moveZ) || 1;

      s.vx += ((moveX / mLen) * s.speed - s.vx) * (1 - Math.exp(-3.2 * dt));
      s.vy += ((moveY / mLen) * s.speed - s.vy) * (1 - Math.exp(-3.2 * dt));
      s.vz += ((moveZ / mLen) * s.speed - s.vz) * (1 - Math.exp(-3.2 * dt));

      s.gx += s.vx * dt;
      s.gy += s.vy * dt;
      s.gz += s.vz * dt;
      s.yaw = Math.atan2(dxT, dzT);
    } else {
      // Smooth planetary patrol orbit
      const angVel = (s.speed * 0.45) / Math.max(20, s.orbitRadius);
      s.orbitAngle += angVel * dt;

      let goalX: number;
      let goalY: number;
      let goalZ: number;
      if (planet.isHomePlanet) {
        goalX = planet.gx + Math.cos(s.orbitAngle) * s.orbitRadius;
        goalZ = planet.gz + Math.sin(s.orbitAngle) * s.orbitRadius;
        goalY = s.orbitAltitude + Math.sin(elapsed * 1.1 + s.orbitAngle) * 4.5;
      } else {
        goalX = planet.gx + Math.cos(s.orbitAngle) * s.orbitRadius;
        goalZ = planet.gz + Math.sin(s.orbitAngle) * s.orbitRadius;
        goalY =
          planet.gy +
          Math.sin(s.orbitAltitude) * s.orbitRadius * 0.55 +
          Math.sin(elapsed * 0.9 + s.orbitAngle) * 6;
      }

      const pdx = goalX - s.gx;
      const pdy = goalY - s.gy;
      const pdz = goalZ - s.gz;
      const pLen = Math.hypot(pdx, pdy, pdz) || 1;
      const pull = Math.min(s.speed, pLen * 2.5);
      s.vx = (pdx / pLen) * pull;
      s.vy = (pdy / pLen) * pull;
      s.vz = (pdz / pLen) * pull;
      s.gx += s.vx * dt;
      s.gy += s.vy * dt;
      s.gz += s.vz * dt;
      s.yaw = Math.atan2(s.vx, s.vz);
    }

    // Prevent ship from clipping inside procedural planet crust
    if (!planet.isHomePlanet) {
      const rx = s.gx - planet.gx;
      const ry = s.gy - planet.gy;
      const rz = s.gz - planet.gz;
      const rDist = Math.hypot(rx, ry, rz) || 1;
      const minClearR = proceduralPlanetSurfaceRadius(planet, rx / rDist, ry / rDist, rz / rDist) + 12;
      if (rDist < minClearR) {
        const sc = minClearR / rDist;
        s.gx = planet.gx + rx * sc;
        s.gy = planet.gy + ry * sc;
        s.gz = planet.gz + rz * sc;
      }
    } else if (s.gy < 34) {
      s.gy = 34;
    }

    // Active Laser Fire toward player rocket or astronaut!
    if (isEngaging && s.fireCooldown <= 0 && distToTarget < (playerBoarded ? 210 : 88)) {
      const shotSpeed = playerBoarded ? 125 : 58;
      const leadSec = Math.min(0.6, distToTarget / shotSpeed);
      const aimX = targetPos.x + targetVel.x * leadSec * 0.45 - s.gx;
      const aimY = targetPos.y + targetVel.y * leadSec * 0.45 - s.gy;
      const aimZ = targetPos.z + targetVel.z * leadSec * 0.45 - s.gz;
      const aimLen = Math.hypot(aimX, aimY, aimZ) || 1;

      shotsFired.push({
        origin: { x: s.gx, y: s.gy, z: s.gz },
        velocity: {
          x: (aimX / aimLen) * shotSpeed,
          y: (aimY / aimLen) * shotSpeed,
          z: (aimZ / aimLen) * shotSpeed,
        },
        damage: playerBoarded ? (s.kind === 'raider' ? 9 : 6) : s.kind === 'raider' ? 8 : 5,
        color: s.accentColor,
      });
      s.fireCooldown = s.kind === 'raider' ? 1.55 : 2.15;
    }
  }

  return { shotsFired };
}

export interface PlanetImpactResult {
  shieldedHomeworld: boolean;
  alreadyDestroyed: boolean;
  shatteredNow: boolean;
  integrityPct: number;
  debrisResources: SurfaceResourceNode[];
}

/**
 * Applies a Rocket Homing Missile strike against a planet.
 * Aurelia Prime activates an orbital shield deflection. Procedural worlds crack and shatter at 0%.
 */
export function applyMissilePlanetImpact(
  planet: PlanetDescriptor,
  planetIntegrity: Map<string, number>,
  destroyedPlanetIds: Set<string>,
  damage = PLANET_MISSILE_DAMAGE,
): PlanetImpactResult {
  if (planet.isHomePlanet) {
    return {
      shieldedHomeworld: true,
      alreadyDestroyed: false,
      shatteredNow: false,
      integrityPct: 100,
      debrisResources: [],
    };
  }

  if (destroyedPlanetIds.has(planet.id)) {
    return {
      shieldedHomeworld: false,
      alreadyDestroyed: true,
      shatteredNow: false,
      integrityPct: 0,
      debrisResources: [],
    };
  }

  const prev = planetIntegrity.get(planet.id) ?? PLANET_BASE_INTEGRITY;
  const next = Math.max(0, prev - damage);
  planetIntegrity.set(planet.id, next);

  if (next > 0) {
    return {
      shieldedHomeworld: false,
      alreadyDestroyed: false,
      shatteredNow: false,
      integrityPct: next,
      debrisResources: [],
    };
  }

  // Planet Shattered! Mark destroyed and spawn harvestable crystal asteroid field around core
  destroyedPlanetIds.add(planet.id);
  const rng = createSeededRng(planet.seed ^ 0xdead);
  const debrisResources: SurfaceResourceNode[] = [];
  const count = 8;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rng() * 0.35;
    const dist = planet.radius * (0.45 + rng() * 0.85);
    const yOff = (rng() - 0.5) * planet.radius * 0.8;
    const isVoid = i % 2 === 0;
    debrisResources.push({
      id: `${planet.id}-DEBRIS-${i}`,
      resourceId: isVoid ? 'void_crystal' : 'magma_core',
      name: isVoid ? 'Shattered Astral Shard' : 'Molten Core Fragment',
      rarity: isVoid ? 'exotic' : 'rare',
      amount: 2,
      gx: planet.gx + Math.cos(angle) * dist,
      gy: planet.gy + yOff,
      gz: planet.gz + Math.sin(angle) * dist,
      scale: 1.35,
      color: isVoid ? '#e879f9' : '#f97316',
      collected: false,
    });
  }

  return {
    shieldedHomeworld: false,
    alreadyDestroyed: false,
    shatteredNow: true,
    integrityPct: 0,
    debrisResources,
  };
}

export interface CombatHitEvent {
  gx: number;
  gy: number;
  gz: number;
  amount: number;
  label?: string;
  tone: 'laser' | 'missile' | 'crit' | 'shatter' | 'shield';
  comboHits: number;
}

export interface CombatTickEvents {
  creaturesDefeated: CreatureState[];
  creaturesHit: CreatureState[];
  shipsDestroyed: AlienShipState[];
  shipsHit: AlienShipState[];
  playerHitDamage: number;
  rocketHitDamage: number;
  planetImpacts: Array<{ planet: PlanetDescriptor; impact: PlanetImpactResult }>;
  explosions: Array<{ gx: number; gy: number; gz: number; radius: number; color: string }>;
  hitEvents: CombatHitEvent[];
}

/**
 * Steps pooled plasma projectiles & homing missiles in galactic 3D space.
 */
export function stepCombatSimulation(
  projectiles: ProjectileState[],
  missiles: HomingMissileState[],
  creatures: CreatureState[],
  ships: AlienShipState[],
  planets: PlanetDescriptor[],
  planetIntegrity: Map<string, number>,
  destroyedPlanetIds: Set<string>,
  playerGalPos: Vec3,
  rocketGalPos: Vec3,
  playerBoarded: boolean,
  dt: number,
): CombatTickEvents {
  const events: CombatTickEvents = {
    creaturesDefeated: [],
    creaturesHit: [],
    shipsDestroyed: [],
    shipsHit: [],
    playerHitDamage: 0,
    rocketHitDamage: 0,
    planetImpacts: [],
    explosions: [],
    hitEvents: [],
  };

  if (dt <= 0) return events;

  // 1. Step Ballistic Plasma Bolts (Player Rifle, Rocket Cannon, Alien Ship Lasers, Creature Spit)
  for (const p of projectiles) {
    if (!p.active) continue;
    p.life += dt;
    if (p.life >= p.maxLife) {
      p.active = false;
      continue;
    }

    p.gx += p.vx * dt;
    p.gy += p.vy * dt;
    p.gz += p.vz * dt;

    if (p.kind === 'player_rifle' || p.kind === 'rocket_laser') {
      let consumed = false;

      // Check Alien Spaceships first
      for (const s of ships) {
        if (s.destroyed) continue;
        const d = Math.hypot(s.gx - p.gx, s.gy - p.gy, s.gz - p.gz);
        if (d <= (s.kind === 'raider' ? 6.4 : 5.2) + p.radius) {
          s.hp = Math.max(0, s.hp - p.damage);
          s.hitFlashTimer = 0.18;
          events.shipsHit.push(s);
          if (s.hp <= 0) {
            s.destroyed = true;
            s.dissolveProgress = 0;
            events.shipsDestroyed.push(s);
            events.explosions.push({
              gx: s.gx,
              gy: s.gy,
              gz: s.gz,
              radius: 10.5,
              color: s.accentColor,
            });
            events.hitEvents.push({
              gx: s.gx,
              gy: s.gy + 2.5,
              gz: s.gz,
              amount: p.damage,
              label: 'KO!',
              tone: 'crit',
              comboHits: 2,
            });
          } else {
            events.explosions.push({
              gx: p.gx,
              gy: p.gy,
              gz: p.gz,
              radius: 2.6,
              color: p.color,
            });
            events.hitEvents.push({
              gx: p.gx,
              gy: p.gy + 1.5,
              gz: p.gz,
              amount: p.damage,
              tone: 'laser',
              comboHits: 1,
            });
          }
          p.active = false;
          consumed = true;
          break;
        }
      }
      if (consumed) continue;

      // Check Planetary Alien Wildlife
      for (const c of creatures) {
        if (c.aiMode === 'defeated') continue;
        const hitHeight = 1.15 * c.scale;
        const d = Math.hypot(c.gx - p.gx, c.gy + hitHeight - p.gy, c.gz - p.gz);
        const hitR = 1.65 * c.scale + p.radius;
        if (d <= hitR) {
          c.hp = Math.max(0, c.hp - p.damage);
          c.hitFlashTimer = 0.22;
          if (c.behavior === 'neutral') c.provoked = true;
          events.creaturesHit.push(c);
          if (c.hp <= 0) {
            c.aiMode = 'defeated';
            c.dissolveProgress = 0;
            events.creaturesDefeated.push(c);
            events.explosions.push({
              gx: c.gx,
              gy: c.gy + hitHeight,
              gz: c.gz,
              radius: 3.8 * c.scale,
              color: c.accentColor,
            });
            events.hitEvents.push({
              gx: c.gx,
              gy: c.gy + hitHeight + 1.2,
              gz: c.gz,
              amount: p.damage,
              label: 'KO!',
              tone: 'crit',
              comboHits: 2,
            });
          } else {
            events.explosions.push({
              gx: p.gx,
              gy: p.gy,
              gz: p.gz,
              radius: 1.6,
              color: p.color,
            });
            events.hitEvents.push({
              gx: p.gx,
              gy: p.gy + 0.9,
              gz: p.gz,
              amount: p.damage,
              tone: 'laser',
              comboHits: 1,
            });
          }
          p.active = false;
          consumed = true;
          break;
        }
      }
      if (consumed) continue;

      // Rocket lasers also scorch & chip distant target planets on direct hull strikes
      if (p.kind === 'rocket_laser' && p.life >= 0.14) {
        for (const pl of planets) {
          if (destroyedPlanetIds.has(pl.id)) continue;
          const shipDist = Math.hypot(
            rocketGalPos.x - pl.gx,
            rocketGalPos.y - pl.gy,
            rocketGalPos.z - pl.gz,
          );
          if (shipDist <= pl.radius + 22) continue;
          const d = Math.hypot(pl.gx - p.gx, pl.gy - p.gy, pl.gz - p.gz);
          if (d <= pl.radius + 3.0) {
            const chip = applyMissilePlanetImpact(pl, planetIntegrity, destroyedPlanetIds, 4);
            events.planetImpacts.push({ planet: pl, impact: chip });
            events.explosions.push({
              gx: p.gx,
              gy: p.gy,
              gz: p.gz,
              radius: chip.shieldedHomeworld ? 4.5 : chip.shatteredNow ? pl.radius * 2.1 : 5.5,
              color: chip.shieldedHomeworld ? '#38bdf8' : '#22d3ee',
            });
            events.hitEvents.push({
              gx: p.gx,
              gy: p.gy,
              gz: p.gz,
              amount: chip.shieldedHomeworld ? 0 : 4,
              label: chip.shieldedHomeworld ? 'SHIELD' : chip.shatteredNow ? 'SHATTERED!' : undefined,
              tone: chip.shieldedHomeworld ? 'shield' : chip.shatteredNow ? 'shatter' : 'laser',
              comboHits: 1,
            });
            p.active = false;
            break;
          }
        }
      }
    } else {
      // Enemy projectiles (alien_laser or creature_spit)
      if (playerBoarded) {
        const dRocket = Math.hypot(
          rocketGalPos.x - p.gx,
          rocketGalPos.y + 3.0 - p.gy,
          rocketGalPos.z - p.gz,
        );
        if (dRocket <= 5.2 + p.radius) {
          events.rocketHitDamage += p.damage;
          events.explosions.push({
            gx: p.gx,
            gy: p.gy,
            gz: p.gz,
            radius: 2.4,
            color: p.color,
          });
          p.active = false;
        }
      } else {
        const dPlayer = Math.hypot(
          playerGalPos.x - p.gx,
          playerGalPos.y + 1.1 - p.gy,
          playerGalPos.z - p.gz,
        );
        if (dPlayer <= 1.25 + p.radius) {
          events.playerHitDamage += p.damage;
          events.explosions.push({
            gx: p.gx,
            gy: p.gy,
            gz: p.gz,
            radius: 1.4,
            color: p.color,
          });
          p.active = false;
        }
      }
    }
  }

  // 2. Step Homing Rocket Missiles (Fast, Long-Range 2-Hit Planet-Busters!)
  for (const m of missiles) {
    if (!m.active) continue;
    m.life += dt;
    if (m.life >= m.maxLife) {
      m.active = false;
      continue;
    }

    let targetPos: Vec3 | null = null;
    if (m.targetKind === 'ship' && m.targetId) {
      const targetShip = ships.find((s) => s.id === m.targetId && !s.destroyed);
      if (targetShip) {
        targetPos = { x: targetShip.gx, y: targetShip.gy, z: targetShip.gz };
      }
    } else if (m.targetKind === 'planet' && m.targetId) {
      const targetPlanet = planets.find((pl) => pl.id === m.targetId);
      if (targetPlanet && !destroyedPlanetIds.has(targetPlanet.id)) {
        targetPos = { x: targetPlanet.gx, y: targetPlanet.gy, z: targetPlanet.gz };
      }
    }

    if (targetPos) {
      const dx = targetPos.x - m.gx;
      const dy = targetPos.y - m.gy;
      const dz = targetPos.z - m.gz;
      const dist = Math.hypot(dx, dy, dz) || 1;
      const desiredVx = (dx / dist) * m.speed;
      const desiredVy = (dy / dist) * m.speed;
      const desiredVz = (dz / dist) * m.speed;
      const steerRate = m.targetKind === 'ship' ? 11.5 : 8.2;
      const steerAlpha = 1 - Math.exp(-steerRate * dt);
      m.vx += (desiredVx - m.vx) * steerAlpha;
      m.vy += (desiredVy - m.vy) * steerAlpha;
      m.vz += (desiredVz - m.vz) * steerAlpha;
      const curSpd = Math.hypot(m.vx, m.vy, m.vz) || 1;
      m.vx = (m.vx / curSpd) * m.speed;
      m.vy = (m.vy / curSpd) * m.speed;
      m.vz = (m.vz / curSpd) * m.speed;
    }

    m.gx += m.vx * dt;
    m.gy += m.vy * dt;
    m.gz += m.vz * dt;

    // Check Alien Ship direct hit
    let detonated = false;
    for (const s of ships) {
      if (s.destroyed) continue;
      const d = Math.hypot(s.gx - m.gx, s.gy - m.gy, s.gz - m.gz);
      if (d <= 10.5) {
        s.hp = Math.max(0, s.hp - m.damage);
        s.hitFlashTimer = 0.28;
        events.shipsHit.push(s);
        if (s.hp <= 0) {
          s.destroyed = true;
          s.dissolveProgress = 0;
          events.shipsDestroyed.push(s);
        }
        events.explosions.push({
          gx: m.gx,
          gy: m.gy,
          gz: m.gz,
          radius: 14.5,
          color: '#fb923c',
        });
        events.hitEvents.push({
          gx: s.gx,
          gy: s.gy + 3.0,
          gz: s.gz,
          amount: m.damage,
          label: s.hp <= 0 ? 'MISSILE KO!' : 'WARHEAD HIT',
          tone: s.hp <= 0 ? 'crit' : 'missile',
          comboHits: s.hp <= 0 ? 3 : 2,
        });
        m.active = false;
        detonated = true;
        break;
      }
    }
    if (detonated) continue;

    // Check Planetary Impact (2-Hit Planet-Buster Warhead!)
    const hasLivePlanetTarget =
      m.targetKind === 'planet' &&
      m.targetId !== null &&
      !destroyedPlanetIds.has(m.targetId) &&
      planets.some((cand) => cand.id === m.targetId);

    for (const pl of planets) {
      if (destroyedPlanetIds.has(pl.id)) continue;
      const isTargetedPlanet = m.targetKind === 'planet' && m.targetId === pl.id;
      if (hasLivePlanetTarget && !isTargetedPlanet) continue;
      if (!isTargetedPlanet && m.life < 0.45) continue;
      const d = Math.hypot(pl.gx - m.gx, pl.gy - m.gy, pl.gz - m.gz);
      const impactRadius = pl.radius + 10;
      if (d <= impactRadius) {
        const impact = applyMissilePlanetImpact(
          pl,
          planetIntegrity,
          destroyedPlanetIds,
          PLANET_MISSILE_DAMAGE,
        );
        events.planetImpacts.push({ planet: pl, impact });
        events.explosions.push({
          gx: impact.shatteredNow ? pl.gx : m.gx,
          gy: impact.shatteredNow ? pl.gy : m.gy,
          gz: impact.shatteredNow ? pl.gz : m.gz,
          radius: impact.shatteredNow ? pl.radius * 2.25 : impact.shieldedHomeworld ? 18 : 22,
          color: impact.shieldedHomeworld ? '#38bdf8' : impact.shatteredNow ? '#f97316' : '#fbbf24',
        });
        events.hitEvents.push({
          gx: impact.shatteredNow ? pl.gx : m.gx,
          gy: (impact.shatteredNow ? pl.gy : m.gy) + (impact.shatteredNow ? pl.radius * 0.3 : 6),
          gz: impact.shatteredNow ? pl.gz : m.gz,
          amount: impact.shieldedHomeworld ? 0 : PLANET_MISSILE_DAMAGE,
          label: impact.shieldedHomeworld
            ? 'SHIELDED'
            : impact.shatteredNow
              ? 'PLANET SHATTERED!'
              : `CRACKED ${impact.integrityPct}%`,
          tone: impact.shieldedHomeworld
            ? 'shield'
            : impact.shatteredNow
              ? 'shatter'
              : 'missile',
          comboHits: impact.shatteredNow ? 4 : 2,
        });
        m.active = false;
        break;
      }
    }
  }

  return events;
}

export function spawnProjectileInPool(
  pool: ProjectileState[],
  kind: ProjectileKind,
  origin: Vec3,
  velocity: Vec3,
  damage: number,
  color: string,
  maxLife = 1.6,
  radius = 0.65,
): void {
  const slot = pool.find((p) => !p.active) ?? pool[0];
  if (!slot) return;
  slot.active = true;
  slot.kind = kind;
  slot.gx = origin.x;
  slot.gy = origin.y;
  slot.gz = origin.z;
  slot.vx = velocity.x;
  slot.vy = velocity.y;
  slot.vz = velocity.z;
  slot.life = 0;
  slot.maxLife = maxLife;
  slot.damage = damage;
  slot.radius = radius;
  slot.color = color;
}

export function spawnMissileInPool(
  pool: HomingMissileState[],
  origin: Vec3,
  velocity: Vec3,
  targetKind: HomingMissileState['targetKind'],
  targetId: string | null,
  speed = ROCKET_MISSILE_SPEED,
  damage = 160,
  maxLife = ROCKET_MISSILE_MAX_LIFE,
): void {
  const slot = pool.find((m) => !m.active) ?? pool[0];
  if (!slot) return;
  slot.active = true;
  slot.gx = origin.x;
  slot.gy = origin.y;
  slot.gz = origin.z;
  slot.vx = velocity.x;
  slot.vy = velocity.y;
  slot.vz = velocity.z;
  slot.speed = speed;
  slot.life = 0;
  slot.maxLife = maxLife;
  slot.targetKind = targetKind;
  slot.targetId = targetId;
  slot.damage = damage;
}
