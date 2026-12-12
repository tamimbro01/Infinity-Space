import test from 'node:test';
import assert from 'node:assert/strict';
import { applyScannerPulse, spawnPlanetCreatures, stepCreatureAI } from './creatures';
import {
  advanceMissionProgress,
  createEmptyInventory,
  createInitialMissions,
  evaluatePlanetQuestCompletion,
  generatePlanetQuest,
  generatePlanetSurfaceSites,
  rechargeSuitFromResources,
  stepSurvivalChallenge,
  synthesizeRocketFuel,
} from './exploration';
import { stepSphericalPlayerPhysics, type SphericalWalkState } from './physics';
import { computeSphericalBasis, proceduralPlanetSurfaceRadius } from './planetTerrain';
import {
  ROCKET_BASE_CLEARANCE,
  canInitiatePlanetLanding,
  createInitialRocketState,
  stepRocketPhysics,
} from './rocketPhysics';
import type { PlanetDescriptor } from './types';
import { generateSectorDescriptor } from './universe';

const NEUTRAL_ROCKET_INPUT = {
  pitch: 0,
  yaw: 0,
  roll: 0,
  throttleUp: false,
  throttleDown: false,
  boost: false,
  launchJustPressed: false,
  landingJustPressed: false,
};

function findPlanetByBiome(biome: PlanetDescriptor['biome']): PlanetDescriptor {
  for (let sx = -3; sx <= 3; sx++) {
    for (let sy = -1; sy <= 1; sy++) {
      for (let sz = -3; sz <= 3; sz++) {
        const sec = generateSectorDescriptor(sx, sy, sz);
        const hit = sec.planets.find((p) => !p.isHomePlanet && p.biome === biome);
        if (hit) return hit;
      }
    }
  }
  throw new Error(`Could not find planet for biome ${biome}`);
}

test('planet gravity varies by biome and produces distinct on-foot jump heights', () => {
  const icePlanet = findPlanetByBiome('Ice');
  const lavaPlanet = findPlanetByBiome('Lava');
  assert.ok(
    lavaPlanet.gravity > icePlanet.gravity + 5,
    `Expected Lava gravity (${lavaPlanet.gravity}) to exceed Ice gravity (${icePlanet.gravity})`,
  );

  const measurePeakJump = (planet: PlanetDescriptor): number => {
    const surfR = proceduralPlanetSurfaceRadius(planet, 0, 1, 0);
    const walk: SphericalWalkState = {
      gx: planet.gx,
      gy: planet.gy + surfR,
      gz: planet.gz,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      grounded: true,
      speed: 0,
      distanceTraveled: 0,
      jumpHeldPrev: false,
      landSquash: 0,
      jumpStretch: 0,
      radialUp: { x: 0, y: 1, z: 0 },
    };
    const stats = { energy: 100, maxEnergy: 100, sprinting: false };
    const basis = computeSphericalBasis(walk.radialUp);
    let maxAlt = 0;

    for (let i = 0; i < 60; i++) {
      stepSphericalPlayerPhysics(
        walk,
        stats,
        { gx: planet.gx, gy: planet.gy, gz: planet.gz },
        planet.gravity,
        (nx, ny, nz) => proceduralPlanetSurfaceRadius(planet, nx, ny, nz),
        { gx: planet.gx + 30, gy: planet.gy + surfR, gz: planet.gz },
        {
          moveX: 0,
          moveZ: 0,
          sprint: false,
          jumpHeld: i < 2,
          jumpJustPressed: i === 0,
          cameraRight: basis.east,
          cameraForward: basis.north,
        },
        0.025,
      );
      const r = Math.hypot(walk.gx - planet.gx, walk.gy - planet.gy, walk.gz - planet.gz);
      maxAlt = Math.max(maxAlt, r - surfR);
    }
    return maxAlt;
  };

  const icePeak = measurePeakJump(icePlanet);
  const lavaPeak = measurePeakJump(lavaPlanet);
  assert.ok(
    icePeak > lavaPeak * 1.4,
    `Expected lower-gravity Ice jump (${icePeak.toFixed(2)}m) > high-gravity Lava jump (${lavaPeak.toFixed(2)}m)`,
  );
});

test('automated atmospheric entry generates entry heat and lands rocket cleanly on procedural planet', () => {
  const planet = findPlanetByBiome('Crystal');
  const rocket = createInitialRocketState();
  const surfR = proceduralPlanetSurfaceRadius(planet, 0, 1, 0);

  rocket.flightPhase = 'space';
  rocket.grounded = false;
  rocket.canExit = false;
  rocket.gx = planet.gx;
  rocket.gy = planet.gy + surfR + ROCKET_BASE_CLEARANCE + 145;
  rocket.gz = planet.gz;
  rocket.altitude = 145;
  rocket.vy = -12;

  assert.equal(canInitiatePlanetLanding(rocket, planet), true);

  // Far away in deep space should disallow landing
  const deepRocket = { ...rocket, altitude: 900 };
  assert.equal(canInitiatePlanetLanding(deepRocket, planet), false);

  // Initiate autopilot landing
  stepRocketPhysics(
    rocket,
    { ...NEUTRAL_ROCKET_INPUT, landingJustPressed: true },
    0.04,
    { nearestPlanet: planet, floatingOrigin: { x: planet.gx, y: planet.gy, z: planet.gz } },
  );
  assert.equal(rocket.flightPhase, 'landing');

  let peakHeat = 0;
  let landed = false;
  let landedId: string | null = null;

  for (let i = 0; i < 220; i++) {
    const ev = stepRocketPhysics(rocket, NEUTRAL_ROCKET_INPUT, 0.04, {
      nearestPlanet: planet,
      floatingOrigin: { x: planet.gx, y: planet.gy, z: planet.gz },
    });
    peakHeat = Math.max(peakHeat, rocket.entryHeat);
    if (ev.landedTriggered) {
      landed = true;
      landedId = ev.landedPlanetId;
      break;
    }
  }

  assert.ok(peakHeat > 0.12, `Expected visible entry plasma heating (${peakHeat.toFixed(2)})`);
  assert.equal(landed, true);
  assert.equal(landedId, planet.id);
  assert.equal(rocket.flightPhase, 'landed');
  assert.equal(rocket.canExit, true);
});

test('deterministic surface sites & creatures cover ruins, rare resources, peaceful/neutral/hostile and giant beasts', () => {
  const home = generateSectorDescriptor(0, 0, 0).planets.find((p) => p.isHomePlanet)!;
  const homeSites = generatePlanetSurfaceSites(home);
  const homeCreatures = spawnPlanetCreatures(home);

  assert.equal(homeSites.ruins.length, 3);
  assert.ok(homeSites.resources.some((r) => r.rarity === 'exotic'));
  assert.ok(homeCreatures.some((c) => c.behavior === 'peaceful'));
  assert.ok(homeCreatures.some((c) => c.behavior === 'neutral' && c.size === 'large'));
  assert.ok(homeCreatures.some((c) => c.behavior === 'hostile'));
  assert.ok(homeCreatures.some((c) => c.size === 'giant' && c.scale >= 2.8));

  const alien = findPlanetByBiome('Alien');
  const s1 = generatePlanetSurfaceSites(alien, { x: 0, y: 1, z: 0 });
  const s2 = generatePlanetSurfaceSites(alien, { x: 0, y: 1, z: 0 });
  assert.deepEqual(s1, s2);
  assert.equal(s1.ruins.length, 3);

  const alienCreatures = spawnPlanetCreatures(alien, { x: 0, y: 1, z: 0 });
  assert.ok(alienCreatures.some((c) => c.size === 'giant'));
  assert.ok(alienCreatures.some((c) => c.behavior === 'hostile'));
});

test('hostile creature AI winds up, lunges to damage player, and Scanner Pulse scans/stuns/defeats wildlife', () => {
  const home = generateSectorDescriptor(0, 0, 0).planets.find((p) => p.isHomePlanet)!;
  const creatures = spawnPlanetCreatures(home);
  const stalker = creatures.find((c) => c.behavior === 'hostile')!;

  // Place player 2m away from hostile stalker
  const playerPos = { x: stalker.gx + 2.0, y: stalker.gy, z: stalker.gz };
  const rocketPos = { x: 0, y: 0, z: -24 };

  let sawWarning = false;
  let totalDamage = 0;
  for (let i = 0; i < 40; i++) {
    const ev = stepCreatureAI(creatures, home, playerPos, false, true, rocketPos, 0.04, i * 0.04);
    if (ev.attackWarningTriggered) sawWarning = true;
    totalDamage += ev.playerDamaged;
  }

  assert.equal(sawWarning, true, 'Hostile creature should telegraph windup before lunging');
  assert.ok(totalDamage > 0, 'Hostile creature lunge should deal damage to nearby player');

  // Fire Scanner Pulse twice to scan, stun, and defeat stalker
  const pulse1 = applyScannerPulse(creatures, playerPos, 45, 14);
  assert.equal(pulse1.hitAny, true);
  assert.ok(pulse1.scannedCreatures.includes(stalker));
  assert.equal(stalker.aiMode, 'stunned');

  const pulse2 = applyScannerPulse(creatures, playerPos, 45, 14);
  assert.ok(pulse2.defeatedCreatures.includes(stalker));
  assert.equal(stalker.aiMode, 'defeated');
});

test('survival hazards drain energy outside sanctuary, shield inside ruins, and fuel synthesis + quests progress', () => {
  const lavaPlanet = findPlanetByBiome('Lava');
  const sites = generatePlanetSurfaceSites(lavaPlanet, { x: 0, y: 1, z: 0 });
  const player = { health: 100, maxHealth: 100, energy: 20, maxEnergy: 100 };
  const farPos = { x: lavaPlanet.gx + 200, y: lavaPlanet.gy + lavaPlanet.radius, z: lavaPlanet.gz };
  const rocketPos = { x: lavaPlanet.gx, y: lavaPlanet.gy + lavaPlanet.radius, z: lavaPlanet.gz };

  // Step outside shelter: energy drains to 0, then health drains
  for (let i = 0; i < 12; i++) {
    const surv = stepSurvivalChallenge(player, lavaPlanet, farPos, rocketPos, sites.ruins, true, 0.5);
    assert.equal(surv.hazard, 'thermal');
    assert.equal(surv.sheltered, false);
  }
  assert.equal(player.energy, 0);
  assert.ok(player.health < 100, 'Thermal heat after energy depletion should drain health');

  // Activate a ruin and stand inside its Sanctuary Shield
  const ruin = sites.ruins[0];
  ruin.activated = true;
  const beforeHp = player.health;
  const nearRuinSurv = stepSurvivalChallenge(
    player,
    lavaPlanet,
    { x: ruin.gx + 1, y: ruin.gy, z: ruin.gz },
    rocketPos,
    sites.ruins,
    true,
    0.5,
  );
  assert.equal(nearRuinSurv.sheltered, true);
  assert.equal(nearRuinSurv.hazardLabel, 'Sanctuary Shield');
  assert.ok(player.energy > 0 && player.health > beforeHp);

  // Field synthesis consumes inventory to refill fuel & suit vitals
  const inv = createEmptyInventory();
  inv.magma_core = 1;
  inv.bio_amber = 1;
  const fuelCraft = synthesizeRocketFuel(inv, 40, 100);
  assert.equal(fuelCraft.success, true);
  assert.equal(fuelCraft.nextFuel, 80);
  assert.equal(inv.magma_core, 0);

  const suitCraft = rechargeSuitFromResources(inv, 30, 100, 60, 100);
  assert.equal(suitCraft.success, true);
  assert.equal(suitCraft.nextEnergy, 85);
  assert.equal(suitCraft.nextHealth, 100);
  assert.equal(inv.bio_amber, 0);

  // Missions & Planet Quests complete properly
  const missions = createInitialMissions();
  const liftoffRes = advanceMissionProgress(missions, 'mission_liftoff', 1);
  assert.equal(liftoffRes.xpEarned, 100);
  assert.equal(liftoffRes.newlyCompleted.length, 1);

  const quest = generatePlanetQuest(lavaPlanet);
  quest.mineralsCollected = quest.mineralsTarget;
  quest.creaturesScanned = quest.creaturesTarget;
  quest.ruinsActivated = quest.ruinsTarget;
  assert.equal(evaluatePlanetQuestCompletion(quest), true);
  assert.equal(quest.completed, true);
});
