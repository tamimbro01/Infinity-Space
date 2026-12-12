import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLANET_MISSILE_DAMAGE,
  ROCKET_MISSILE_MAX_LIFE,
  ROCKET_MISSILE_SPEED,
  applyMissilePlanetImpact,
  findAimedPlanet,
  findFallbackPlanetTarget,
  getComboRankLabel,
  spawnAlienShipsForPlanet,
  spawnMissileInPool,
  spawnProjectileInPool,
  stepAlienShipAI,
  stepCombatSimulation,
} from './combat';
import { createEmptyInventory, synthesizeRocketFuel } from './exploration';
import {
  ROCKET_MAX_FUEL,
  createInitialRocketState,
  stepRocketPhysics,
} from './rocketPhysics';
import type {
  CreatureState,
  HomingMissileState,
  ProjectileState,
} from './types';
import { generateSectorDescriptor } from './universe';

function makeProjectilePool(size = 8): ProjectileState[] {
  return Array.from({ length: size }, () => ({
    active: false,
    kind: 'player_rifle',
    gx: 0,
    gy: 0,
    gz: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 1,
    damage: 0,
    radius: 0.5,
    color: '#ffffff',
  }));
}

function makeMissilePool(size = 4): HomingMissileState[] {
  return Array.from({ length: size }, () => ({
    active: false,
    gx: 0,
    gy: 0,
    gz: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    speed: 195,
    life: 0,
    maxLife: 8.5,
    targetKind: 'none',
    targetId: null,
    damage: 140,
  }));
}

test('rocket uses 300-unit expanded fuel, solar recharges in space, and allows EVA exit in flight/space', () => {
  const rocket = createInitialRocketState();
  assert.equal(rocket.maxFuel, ROCKET_MAX_FUEL);
  assert.equal(rocket.fuel, 300);

  // Proportional fuel synthesis from cargo
  const inv = createEmptyInventory();
  inv.ferrite = 2;
  inv.silicate = 1;
  const synth = synthesizeRocketFuel(inv, 120, rocket.maxFuel);
  assert.equal(synth.success, true);
  assert.equal(synth.nextFuel, 225); // +35% of 300 = +105

  // Mid-flight / outer space allows EVA Spacewalk exit
  rocket.flightPhase = 'space';
  rocket.grounded = false;
  rocket.throttle = 0;
  rocket.fuel = 150;
  rocket.gy = 300;
  rocket.atmosphereFactor = 0;

  stepRocketPhysics(
    rocket,
    {
      pitch: 0,
      yaw: 0,
      roll: 0,
      throttleUp: false,
      throttleDown: false,
      boost: false,
      launchJustPressed: false,
    },
    0.5,
  );

  assert.equal(rocket.canExit, true, 'EVA spacewalk exit must be enabled in space');
  assert.ok(rocket.fuel > 150, 'Solar charging in space should replenish fuel when idle');
});

test('findAimedPlanet detects target world in crosshair and Auto-Fly Lock steers rocket toward it', () => {
  const homeSec = generateSectorDescriptor(0, 0, 0);
  const farSec = generateSectorDescriptor(1, 0, 0);
  const targetPlanet = farSec.planets[0]!;

  const origin = { x: 0, y: 240, z: 0 };
  const dx = targetPlanet.gx - origin.x;
  const dy = targetPlanet.gy - origin.y;
  const dz = targetPlanet.gz - origin.z;
  const dist = Math.hypot(dx, dy, dz);
  const dir = { x: dx / dist, y: dy / dist, z: dz / dist };

  const aimed = findAimedPlanet(origin, dir, [...homeSec.planets, ...farSec.planets], new Set());
  assert.ok(aimed, 'Expected aimed planet match when looking straight at target world');
  assert.equal(aimed.planet.id, targetPlanet.id);

  // Engage Auto-Fly steering toward targetPlanet
  const rocket = createInitialRocketState();
  rocket.flightPhase = 'space';
  rocket.grounded = false;
  rocket.gx = origin.x;
  rocket.gy = origin.y;
  rocket.gz = origin.z;
  rocket.autoPilotTargetId = targetPlanet.id;

  const startDist = Math.hypot(targetPlanet.gx - rocket.gx, targetPlanet.gy - rocket.gy, targetPlanet.gz - rocket.gz);
  for (let i = 0; i < 45; i++) {
    const rdx = targetPlanet.gx - rocket.gx;
    const rdy = targetPlanet.gy - rocket.gy;
    const rdz = targetPlanet.gz - rocket.gz;
    const rDist = Math.hypot(rdx, rdy, rdz) || 1;
    stepRocketPhysics(
      rocket,
      {
        pitch: 0,
        yaw: 0,
        roll: 0,
        throttleUp: false,
        throttleDown: false,
        boost: false,
        launchJustPressed: false,
        autoPilotDir: { x: rdx / rDist, y: rdy / rDist, z: rdz / rDist },
        autoPilotDistance: rDist,
      },
      0.05,
    );
  }
  const endDist = Math.hypot(targetPlanet.gx - rocket.gx, targetPlanet.gy - rocket.gy, targetPlanet.gz - rocket.gz);
  assert.ok(endDist < startDist - 50, 'Auto-Fly Lock should steer and accelerate rocket toward target planet');
});

test('alien spaceships spawn around planets and actively engage with laser bolts', () => {
  const sec = generateSectorDescriptor(1, 0, 0);
  const planet = sec.planets[0]!;
  const ships = spawnAlienShipsForPlanet(planet, new Set());
  assert.equal(ships.length, 4, 'Procedural planets spawn 4 alien patrol/raider ships');

  const leadShip = ships[0]!;
  leadShip.fireCooldown = 0;
  const targetPos = { x: leadShip.gx + 40, y: leadShip.gy, z: leadShip.gz };
  const aiRes = stepAlienShipAI(
    ships,
    targetPos,
    { x: 0, y: 0, z: 0 },
    planet,
    true,
    false,
    0.04,
    2.5,
  );
  assert.ok(aiRes.shotsFired.length >= 1, 'Engaged alien ship should fire laser shots toward rocket');
});

test('homing missiles destroy alien ships, shatter procedural planets into debris, and shield Aurelia Prime', () => {
  const homeSec = generateSectorDescriptor(0, 0, 0);
  const homePlanet = homeSec.planets.find((p) => p.isHomePlanet)!;
  const farSec = generateSectorDescriptor(1, 0, 0);
  const targetPlanet = farSec.planets[0]!;

  const integrity = new Map<string, number>();
  const destroyed = new Set<string>();

  // 1. Aurelia Prime activates orbital shield deflection
  const homeImpact = applyMissilePlanetImpact(homePlanet, integrity, destroyed, 40);
  assert.equal(homeImpact.shieldedHomeworld, true);
  assert.equal(homeImpact.shatteredNow, false);
  assert.equal(destroyed.has(homePlanet.id), false);

  // 2. Homing missile tracks & destroys alien ship
  const ships = spawnAlienShipsForPlanet(targetPlanet, destroyed);
  const targetShip = ships[0]!;
  const missiles = makeMissilePool();
  const projectiles = makeProjectilePool();

  const ox = targetShip.gx - targetPlanet.gx;
  const oy = targetShip.gy - targetPlanet.gy;
  const oz = targetShip.gz - targetPlanet.gz;
  const oLen = Math.hypot(ox, oy, oz) || 1;
  const ux = ox / oLen;
  const uy = oy / oLen;
  const uz = oz / oLen;

  spawnMissileInPool(
    missiles,
    {
      x: targetShip.gx + ux * 90,
      y: targetShip.gy + uy * 90,
      z: targetShip.gz + uz * 90,
    },
    { x: -ux * 185, y: -uy * 185 + 45, z: -uz * 185 }, // slightly off-axis to verify homing turn
    'ship',
    targetShip.id,
    200,
    140,
  );

  let shipKilled = false;
  for (let i = 0; i < 30; i++) {
    const ev = stepCombatSimulation(
      projectiles,
      missiles,
      [],
      ships,
      [targetPlanet],
      integrity,
      destroyed,
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      true,
      0.04,
    );
    if (ev.shipsDestroyed.some((s) => s.id === targetShip.id)) {
      shipKilled = true;
      break;
    }
  }
  assert.equal(shipKilled, true, 'Homing missile should track and destroy alien ship');

  // 3. Three missile strikes shatter procedural planet into harvestable debris resources
  let shatteredResult = null;
  for (let strike = 0; strike < 3; strike++) {
    const res = applyMissilePlanetImpact(targetPlanet, integrity, destroyed, 36);
    if (res.shatteredNow) shatteredResult = res;
  }
  assert.ok(shatteredResult, 'Three missile strikes should shatter a procedural planet');
  assert.equal(destroyed.has(targetPlanet.id), true);
  assert.ok(shatteredResult.debrisResources.length >= 6, 'Shattered planet should spawn debris crystal nodes');
});

test('handheld blaster rifle bolts strike and defeat hostile alien creatures', () => {
  const creature: CreatureState = {
    id: 'test-stalker',
    name: 'Test Stalker',
    archetype: 'stalker',
    behavior: 'hostile',
    size: 'medium',
    scale: 1,
    gx: 0,
    gy: 0,
    gz: -12,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    hp: 30,
    maxHp: 30,
    speed: 6,
    aiMode: 'chase',
    modeTimer: 1,
    attackCooldown: 1,
    hitFlashTimer: 0,
    dissolveProgress: 0,
    scanned: false,
    provoked: true,
    homeGx: 0,
    homeGy: 0,
    homeGz: -12,
    patrolPhase: 0,
    primaryColor: '#dc2626',
    accentColor: '#fb7185',
    rewardResource: 'ferrite',
  };

  const projectiles = makeProjectilePool();
  const missiles = makeMissilePool();
  spawnProjectileInPool(
    projectiles,
    'player_rifle',
    { x: 0, y: 1.15, z: -2 },
    { x: 0, y: 0, z: -60 },
    35,
    '#38bdf8',
  );

  let defeated = false;
  for (let i = 0; i < 20; i++) {
    const ev = stepCombatSimulation(
      projectiles,
      missiles,
      [creature],
      [],
      [],
      new Map(),
      new Set(),
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      false,
      0.03,
    );
    if (ev.creaturesDefeated.length > 0) {
      defeated = true;
      break;
    }
  }

  assert.equal(defeated, true, 'Handheld plasma rifle bolt should defeat hostile creature');
  assert.equal(creature.aiMode, 'defeated');
});

test('long-range planet-buster missiles cross 2,000m+ space and shatter procedural planets in 2 hits', () => {
  const sec = generateSectorDescriptor(2, 0, 1);
  const targetPlanet = sec.planets[0]!;
  const integrity = new Map<string, number>();
  const destroyed = new Set<string>();
  const projectiles = makeProjectilePool();
  const missiles = makeMissilePool();

  // Launch missile from 2,100m away (would expire in mid-air under old 195m/s & 8.5s limits)
  const origin = {
    x: targetPlanet.gx - 2100,
    y: targetPlanet.gy + 80,
    z: targetPlanet.gz,
  };
  const fallback = findFallbackPlanetTarget(origin, { x: 1, y: 0, z: 0 }, [targetPlanet], destroyed);
  assert.equal(fallback?.id, targetPlanet.id);

  // Strike 1: cracks planet to 50%
  spawnMissileInPool(
    missiles,
    origin,
    { x: ROCKET_MISSILE_SPEED, y: 0, z: 0 },
    'planet',
    targetPlanet.id,
    ROCKET_MISSILE_SPEED,
    160,
    ROCKET_MISSILE_MAX_LIFE,
  );
  let crackSeen = false;
  for (let i = 0; i < 200; i++) {
    const ev = stepCombatSimulation(
      projectiles,
      missiles,
      [],
      [],
      [targetPlanet],
      integrity,
      destroyed,
      origin,
      origin,
      true,
      0.04,
    );
    if (ev.planetImpacts.length > 0) {
      assert.equal(ev.planetImpacts[0]!.impact.integrityPct, 100 - PLANET_MISSILE_DAMAGE);
      assert.equal(ev.hitEvents[0]?.tone, 'missile');
      crackSeen = true;
      break;
    }
  }
  assert.equal(crackSeen, true, 'Long-range missile should travel >2km and crack target planet');
  assert.equal(destroyed.has(targetPlanet.id), false);

  // Strike 2: shatters planet completely
  spawnMissileInPool(
    missiles,
    { x: targetPlanet.gx - 600, y: targetPlanet.gy, z: targetPlanet.gz },
    { x: ROCKET_MISSILE_SPEED, y: 0, z: 0 },
    'planet',
    targetPlanet.id,
  );
  let shattered = false;
  for (let i = 0; i < 80; i++) {
    const ev = stepCombatSimulation(
      projectiles,
      missiles,
      [],
      [],
      [targetPlanet],
      integrity,
      destroyed,
      origin,
      origin,
      true,
      0.04,
    );
    if (ev.planetImpacts.some((pi) => pi.impact.shatteredNow)) {
      assert.equal(ev.hitEvents.some((h) => h.tone === 'shatter'), true);
      shattered = true;
      break;
    }
  }
  assert.equal(shattered, true, '2nd missile warhead should shatter procedural planet');
  assert.equal(destroyed.has(targetPlanet.id), true);
});

test('fighting-game combo rank labels scale across streak thresholds', () => {
  assert.equal(getComboRankLabel(1), '');
  assert.equal(getComboRankLabel(2), 'COMBO');
  assert.equal(getComboRankLabel(5), 'HYPER HIT');
  assert.equal(getComboRankLabel(9), 'BLITZ');
  assert.equal(getComboRankLabel(14), 'ULTRA');
  assert.equal(getComboRankLabel(24), 'COSMIC KO');
});

