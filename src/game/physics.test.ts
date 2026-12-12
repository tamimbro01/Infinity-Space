import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LAUNCHPAD_DECK_HEIGHT,
  LAUNCHPAD_POS,
  ROCKET_INTERACT_RADIUS,
  SPAWN_POS,
  WORLD_BOUNDARY_RADIUS,
  effectiveGroundHeightAt,
  generateWorldLayout,
  groundHeightAt,
} from './terrainMath';
import {
  PLAYER_RADIUS,
  checkRocketProximity,
  computeLevelProgress,
  createInitialPlayerState,
  stepPlayerPhysics,
  stepSphericalPlayerPhysics,
  type SphericalWalkState,
} from './physics';
import {
  FLOATING_ORIGIN_THRESHOLD,
  computeSphericalBasis,
  evaluateFloatingOriginShift,
  proceduralPlanetSurfaceRadius,
} from './planetTerrain';
import {
  ROCKET_BASE_CLEARANCE,
  SPACE_ALTITUDE_FULL,
  SPACE_ALTITUDE_START,
  computeAtmosphereFactor,
  createInitialRocketState,
  extractAttitudeAngles,
  stepRocketPhysics,
} from './rocketPhysics';
import { ALL_BIOMES } from './types';
import {
  HOME_PLANET_ID,
  SECTOR_LOAD_RADIUS,
  SECTOR_SIZE,
  generateSectorDescriptor,
  selectActiveSectorCoords,
} from './universe';

const NEUTRAL_ROCKET_INPUT = {
  pitch: 0,
  yaw: 0,
  roll: 0,
  throttleUp: false,
  throttleDown: false,
  boost: false,
  launchJustPressed: false,
};

test('terrain heightfield is flat under launchpad and spawn corridor is clear', () => {
  const padCenter = groundHeightAt(LAUNCHPAD_POS.x, LAUNCHPAD_POS.z);
  const padEdge = groundHeightAt(LAUNCHPAD_POS.x + 6, LAUNCHPAD_POS.z);
  assert.ok(Math.abs(padCenter - padEdge) < 0.05, 'Launchpad base should be level');

  const deckHeight = effectiveGroundHeightAt(LAUNCHPAD_POS.x, LAUNCHPAD_POS.z + 3);
  assert.ok(
    Math.abs(deckHeight - (padCenter + LAUNCHPAD_DECK_HEIGHT)) < 0.05,
    'Launchpad deck should elevate player smoothly',
  );

  const layout = generateWorldLayout();
  for (const c of layout.colliders) {
    const distToSpawn = Math.hypot(c.x - SPAWN_POS.x, c.z - SPAWN_POS.z);
    assert.ok(distToSpawn > PLAYER_RADIUS + c.radius + 1.0, `Collider ${c.id} overlaps spawn`);
  }
});

test('WASD forward movement moves player toward -Z rocket and updates distance', () => {
  const layout = generateWorldLayout();
  const player = createInitialPlayerState();
  const startZ = player.z;

  for (let i = 0; i < 30; i++) {
    stepPlayerPhysics(
      player,
      {
        moveX: 0,
        moveZ: -1, // W forward
        sprint: false,
        jumpHeld: false,
        jumpJustPressed: false,
        interactJustPressed: false,
        cameraYaw: 0,
      },
      0.016,
      layout.colliders,
    );
  }

  assert.ok(player.z < startZ - 1.5, 'Moving forward with cameraYaw=0 should decrease Z');
  assert.ok(player.distanceTraveled > 1.5);
  assert.equal(player.grounded, true);
});

test('sprinting drains energy and walking/standing regenerates energy', () => {
  const layout = generateWorldLayout();
  const player = createInitialPlayerState();

  for (let i = 0; i < 40; i++) {
    stepPlayerPhysics(
      player,
      {
        moveX: 0,
        moveZ: -1,
        sprint: true,
        jumpHeld: false,
        jumpJustPressed: false,
        interactJustPressed: false,
        cameraYaw: 0,
      },
      0.02,
      layout.colliders,
    );
  }

  assert.ok(player.energy < 95, 'Sprinting should drain energy');
  const drainedEnergy = player.energy;

  for (let i = 0; i < 40; i++) {
    stepPlayerPhysics(
      player,
      {
        moveX: 0,
        moveZ: 0,
        sprint: false,
        jumpHeld: false,
        jumpJustPressed: false,
        interactJustPressed: false,
        cameraYaw: 0,
      },
      0.02,
      layout.colliders,
    );
  }

  assert.ok(player.energy > drainedEnergy, 'Standing still should regenerate energy');
});

test('jumping lifts player into air and gravity returns player to ground', () => {
  const layout = generateWorldLayout();
  const player = createInitialPlayerState();
  const groundY = player.y;

  const events = stepPlayerPhysics(
    player,
    {
      moveX: 0,
      moveZ: 0,
      sprint: false,
      jumpHeld: true,
      jumpJustPressed: true,
      interactJustPressed: false,
      cameraYaw: 0,
    },
    0.016,
    layout.colliders,
  );

  assert.equal(events.jumped, true);
  assert.equal(player.grounded, false);
  assert.ok(player.y > groundY);

  let landed = false;
  for (let i = 0; i < 120; i++) {
    const ev = stepPlayerPhysics(
      player,
      {
        moveX: 0,
        moveZ: 0,
        sprint: false,
        jumpHeld: false,
        jumpJustPressed: false,
        interactJustPressed: false,
        cameraYaw: 0,
      },
      0.02,
      layout.colliders,
    );
    if (ev.landed) {
      landed = true;
      break;
    }
  }

  assert.equal(landed, true);
  assert.equal(player.grounded, true);
  assert.ok(Math.abs(player.y - groundY) < 0.01);
});

test('collision solver pushes player outside solid rocket hull and world boundary', () => {
  const layout = generateWorldLayout();
  const player = createInitialPlayerState();
  player.x = LAUNCHPAD_POS.x + 0.5;
  player.z = LAUNCHPAD_POS.z + 0.5;
  player.y = effectiveGroundHeightAt(player.x, player.z);

  stepPlayerPhysics(
    player,
    {
      moveX: 0,
      moveZ: 0,
      sprint: false,
      jumpHeld: false,
      jumpJustPressed: false,
      interactJustPressed: false,
      cameraYaw: 0,
    },
    0.016,
    layout.colliders,
  );

  const rocketCollider = layout.colliders.find((c) => c.id === 'rocket-hull')!;
  const distToRocket = Math.hypot(player.x - rocketCollider.x, player.z - rocketCollider.z);
  assert.ok(
    distToRocket >= rocketCollider.radius + PLAYER_RADIUS - 0.01,
    'Player must be pushed outside rocket collider radius',
  );

  player.x = WORLD_BOUNDARY_RADIUS + 20;
  player.z = 0;
  stepPlayerPhysics(
    player,
    {
      moveX: 0,
      moveZ: 0,
      sprint: false,
      jumpHeld: false,
      jumpJustPressed: false,
      interactJustPressed: false,
      cameraYaw: 0,
    },
    0.016,
    layout.colliders,
  );
  assert.ok(Math.hypot(player.x, player.z) <= WORLD_BOUNDARY_RADIUS + 0.01);
});

test('rocket proximity indicator triggers within interact radius and XP levels progress', () => {
  const far = checkRocketProximity(SPAWN_POS.x, SPAWN_POS.z);
  assert.equal(far.inRange, false);

  const near = checkRocketProximity(LAUNCHPAD_POS.x, LAUNCHPAD_POS.z + ROCKET_INTERACT_RADIUS - 1);
  assert.equal(near.inRange, true);

  const lv1 = computeLevelProgress(40);
  assert.equal(lv1.level, 1);
  assert.equal(lv1.xp, 40);

  const lv2 = computeLevelProgress(120);
  assert.equal(lv2.level, 2);
  assert.equal(lv2.xp, 20);
  assert.equal(lv2.xpToNext, 150);
});

test('rocket launch initiates countdown then triggers liftoff with upward thrust', () => {
  const rocket = createInitialRocketState();
  assert.equal(rocket.flightPhase, 'standby');
  assert.equal(rocket.canExit, true);

  const startEv = stepRocketPhysics(
    rocket,
    { ...NEUTRAL_ROCKET_INPUT, launchJustPressed: true },
    0.04,
  );
  assert.equal(rocket.flightPhase, 'countdown');
  assert.equal(startEv.countdownTickSecond, 3);
  assert.equal(rocket.engineActive, true);
  assert.equal(rocket.canExit, false);

  let liftedOff = false;
  for (let i = 0; i < 85; i++) {
    const ev = stepRocketPhysics(rocket, NEUTRAL_ROCKET_INPUT, 0.04);
    if (ev.liftoffTriggered) {
      liftedOff = true;
      break;
    }
  }
  assert.equal(liftedOff, true);
  assert.equal(rocket.flightPhase, 'launched');
  assert.equal(rocket.grounded, false);
  assert.ok(rocket.vy > 4);
});

test('rocket climbs into outer space, burns fuel, and transitions atmosphereFactor to 0', () => {
  assert.equal(computeAtmosphereFactor(0), 1);
  assert.equal(computeAtmosphereFactor(SPACE_ALTITUDE_START), 1);
  assert.equal(computeAtmosphereFactor(SPACE_ALTITUDE_FULL), 0);

  const rocket = createInitialRocketState();
  rocket.flightPhase = 'launched';
  rocket.throttle = 1.0;
  rocket.grounded = false;
  rocket.vy = 10;

  let enteredSpace = false;
  for (let i = 0; i < 240; i++) {
    const ev = stepRocketPhysics(rocket, { ...NEUTRAL_ROCKET_INPUT, boost: true }, 0.04);
    if (ev.enteredSpace) enteredSpace = true;
  }

  assert.equal(enteredSpace, true);
  assert.equal(rocket.flightPhase, 'space');
  assert.ok(rocket.altitude >= 170, 'Rocket should reach high orbital altitude');
  assert.ok(rocket.atmosphereFactor < 0.2, 'Atmosphere factor should approach deep space');
  assert.ok(rocket.fuel < rocket.maxFuel - 1, 'Full thrust should consume fuel');
});

test('rocket keyboard pitch, yaw, and roll mutate 3D attitude quaternion and forward thrust vector', () => {
  const rocket = createInitialRocketState();
  rocket.flightPhase = 'launched';
  rocket.throttle = 0.8;
  rocket.grounded = false;
  rocket.y += 40;

  for (let i = 0; i < 20; i++) {
    stepRocketPhysics(
      rocket,
      { ...NEUTRAL_ROCKET_INPUT, pitch: 1, yaw: 0.5, roll: -0.5 },
      0.04,
    );
  }

  const angles = extractAttitudeAngles(rocket);
  assert.ok(Math.abs(angles.pitchDeg) > 10, 'Pitch input should tilt rocket nose');
  assert.ok(Math.hypot(rocket.vx, rocket.vz) > 2, 'Tilted thrust should accelerate horizontally');
});

test('descending rocket lands safely on ground and enables exit', () => {
  const rocket = createInitialRocketState();
  rocket.flightPhase = 'launched';
  rocket.throttle = 0;
  rocket.grounded = false;
  rocket.canExit = false;
  rocket.y += 6;
  rocket.vy = -8;

  let landed = false;
  for (let i = 0; i < 60; i++) {
    const ev = stepRocketPhysics(rocket, NEUTRAL_ROCKET_INPUT, 0.04);
    if (ev.landedTriggered) {
      landed = true;
      break;
    }
  }

  assert.equal(landed, true);
  assert.equal(rocket.flightPhase, 'landed');
  assert.equal(rocket.grounded, true);
  assert.equal(rocket.canExit, true);
  assert.equal(rocket.altitude, 0);
});

test('procedural sector generator is deterministic, assigns unique IDs, and produces all 7 biomes + features', () => {
  const s1a = generateSectorDescriptor(1, 0, -1);
  const s1b = generateSectorDescriptor(1, 0, -1);
  assert.deepEqual(s1a, s1b, 'Same sector coordinates must produce identical planets and features');

  const homeSector = generateSectorDescriptor(0, 0, 0);
  assert.ok(homeSector.planets.some((p) => p.id === HOME_PLANET_ID), 'Sector 0,0,0 preserves Home Planet');

  const seenBiomes = new Set<string>();
  const seenFeatureKinds = new Set<string>();
  const seenIds = new Set<string>();
  let foundMoons = false;
  let foundRings = false;

  for (let sx = -2; sx <= 2; sx++) {
    for (let sy = -1; sy <= 1; sy++) {
      for (let sz = -2; sz <= 2; sz++) {
        const sec = generateSectorDescriptor(sx, sy, sz);
        for (const p of sec.planets) {
          assert.equal(seenIds.has(p.id), false, `Duplicate planet ID detected: ${p.id}`);
          seenIds.add(p.id);
          seenBiomes.add(p.biome);
          if (p.moons.length > 0) foundMoons = true;
          if (p.hasRings) foundRings = true;
        }
        for (const f of sec.features) {
          seenFeatureKinds.add(f.kind);
        }
      }
    }
  }

  for (const b of ALL_BIOMES) {
    assert.ok(seenBiomes.has(b), `Expected biome ${b} to be generated across nearby sectors`);
  }
  assert.equal(foundMoons, true, 'Expected orbiting moons in procedural systems');
  assert.equal(foundRings, true, 'Expected planetary rings in procedural systems');
  assert.ok(seenFeatureKinds.has('asteroid_belt'), 'Expected asteroid belts');
  assert.ok(seenFeatureKinds.has('space_station'), 'Expected space stations');
  assert.ok(seenFeatureKinds.has('abandoned_ship'), 'Expected abandoned spacecraft');
});

test('progressive sector selector bounds loaded chunk count and floating-origin shifts past threshold', () => {
  const activeAtOrigin = selectActiveSectorCoords(0, 0, 0, SECTOR_LOAD_RADIUS);
  assert.ok(activeAtOrigin.length > 1 && activeAtOrigin.length <= 27);
  assert.ok(activeAtOrigin.some((s) => s.sx === 0 && s.sy === 0 && s.sz === 0));

  const farCoords = selectActiveSectorCoords(SECTOR_SIZE * 50, 0, SECTOR_SIZE * 50, SECTOR_LOAD_RADIUS);
  assert.ok(
    farCoords.every((s) => s.sx >= 48 && s.sz >= 48),
    'Distant sectors around (0,0,0) should not be scheduled when player travels far away',
  );

  const noShiftHome = evaluateFloatingOriginShift(350, 10, 0, 350, 10, 0, true);
  assert.equal(noShiftHome.shifted, false);

  const noShiftWithin = evaluateFloatingOriginShift(
    FLOATING_ORIGIN_THRESHOLD - 10,
    0,
    0,
    12000,
    0,
    0,
    false,
  );
  assert.equal(noShiftWithin.shifted, false);

  const shiftPast = evaluateFloatingOriginShift(
    FLOATING_ORIGIN_THRESHOLD + 25,
    10,
    -5,
    12285,
    10,
    -5,
    false,
  );
  assert.equal(shiftPast.shifted, true);
  assert.equal(shiftPast.shiftX, 12285);
});

test('rocket lands radially on procedural planet surface and astronaut walks around spherical terrain', () => {
  const sector = generateSectorDescriptor(1, 0, 0);
  const planet = sector.planets[0];
  assert.ok(planet && !planet.isHomePlanet, 'Expected a procedural non-home planet');

  const rocket = createInitialRocketState();
  const surfaceR = proceduralPlanetSurfaceRadius(planet, 0, 1, 0);
  rocket.flightPhase = 'space';
  rocket.grounded = false;
  rocket.canExit = false;
  rocket.throttle = 0;
  rocket.gx = planet.gx;
  rocket.gy = planet.gy + surfaceR + ROCKET_BASE_CLEARANCE + 5.5;
  rocket.gz = planet.gz;
  rocket.vx = 0;
  rocket.vy = -8;
  rocket.vz = 0;

  let landed = false;
  let landedId: string | null = null;
  for (let i = 0; i < 90; i++) {
    const ev = stepRocketPhysics(rocket, NEUTRAL_ROCKET_INPUT, 0.04, {
      nearestPlanet: planet,
      floatingOrigin: { x: planet.gx, y: planet.gy, z: planet.gz },
    });
    if (ev.landedTriggered) {
      landed = true;
      landedId = ev.landedPlanetId;
      break;
    }
  }

  assert.equal(landed, true, 'Rocket should touch down radially on procedural planet');
  assert.equal(landedId, planet.id);
  assert.equal(rocket.canExit, true);
  assert.equal(rocket.flightPhase, 'landed');

  // Now simulate disembarked astronaut walking and jumping on the curved sphere
  const walk: SphericalWalkState = {
    gx: planet.gx,
    gy: planet.gy + surfaceR,
    gz: planet.gz + 6,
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

  for (let i = 0; i < 25; i++) {
    stepSphericalPlayerPhysics(
      walk,
      stats,
      { gx: planet.gx, gy: planet.gy, gz: planet.gz },
      planet.gravity,
      (nx, ny, nz) => proceduralPlanetSurfaceRadius(planet, nx, ny, nz),
      { gx: rocket.gx, gy: rocket.gy, gz: rocket.gz },
      {
        moveX: 0,
        moveZ: -1,
        sprint: false,
        jumpHeld: i === 0,
        jumpJustPressed: i === 0,
        cameraRight: basis.east,
        cameraForward: basis.north,
      },
      0.03,
    );
  }

  assert.ok(walk.distanceTraveled > 1.0, 'Spherical walking should advance astronaut across planet curve');
  const distFromCenter = Math.hypot(walk.gx - planet.gx, walk.gy - planet.gy, walk.gz - planet.gz);
  assert.ok(distFromCenter >= planet.radius - 3, 'Astronaut must remain supported on procedural sphere');
});


