import * as THREE from 'three';
import { proceduralPlanetSurfaceRadius } from './planetTerrain';
import {
  LAUNCHPAD_DECK_HEIGHT,
  LAUNCHPAD_POS,
  effectiveGroundHeightAt,
} from './terrainMath';
import { HOME_PLANET_ID } from './universe';
import type {
  PlanetDescriptor,
  RocketInputSnapshot,
  RocketPhysicsState,
  Vec3,
} from './types';

export const ROCKET_BASE_CLEARANCE = 0.92;
export const ROCKET_MAX_THRUST_ACCEL = 52.0;
export const ROCKET_BOOST_MULT = 1.75;
export const ROCKET_GRAVITY = 15.5;
export const ROCKET_COUNTDOWN_SECONDS = 3.0;
export const SPACE_ALTITUDE_START = 35.0;
export const SPACE_ALTITUDE_FULL = 210.0;
export const ROCKET_MAX_FUEL = 300;

const _q = new THREE.Quaternion();
const _dq = new THREE.Quaternion();
const _targetQ = new THREE.Quaternion();
const _alignQ = new THREE.Quaternion();
const _aimVec = new THREE.Vector3();
const _euler = new THREE.Euler();
const _upLocal = new THREE.Vector3(0, 1, 0);
const _radialUp = new THREE.Vector3(0, 1, 0);
const _axisPitch = new THREE.Vector3(1, 0, 0);
const _axisYaw = new THREE.Vector3(0, 1, 0);
const _axisRoll = new THREE.Vector3(0, 0, 1);

export function createInitialRocketState(): RocketPhysicsState {
  const padGround = effectiveGroundHeightAt(LAUNCHPAD_POS.x, LAUNCHPAD_POS.z);
  const basePadY = padGround > LAUNCHPAD_DECK_HEIGHT ? padGround : padGround + LAUNCHPAD_DECK_HEIGHT;
  void basePadY;
  const startY = effectiveGroundHeightAt(LAUNCHPAD_POS.x, LAUNCHPAD_POS.z) + ROCKET_BASE_CLEARANCE;

  return {
    x: LAUNCHPAD_POS.x,
    y: startY,
    z: LAUNCHPAD_POS.z,
    gx: LAUNCHPAD_POS.x,
    gy: startY,
    gz: LAUNCHPAD_POS.z,
    vx: 0,
    vy: 0,
    vz: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    pitchRate: 0,
    yawRate: 0,
    rollRate: 0,
    throttle: 0,
    fuel: ROCKET_MAX_FUEL,
    maxFuel: ROCKET_MAX_FUEL,
    flightPhase: 'standby',
    countdownTimer: ROCKET_COUNTDOWN_SECONDS,
    altitude: 0,
    speed: 0,
    engineActive: false,
    atmosphereFactor: 1,
    entryHeat: 0,
    canExit: true,
    grounded: true,
    landedPlanetId: HOME_PLANET_ID,
    lastInputPitch: 0,
    lastInputYaw: 0,
    lastInputRoll: 0,
    autoPilotTargetId: null,
  };
}

export function canInitiatePlanetLanding(
  state: RocketPhysicsState,
  nearestPlanet: PlanetDescriptor | null | undefined,
): boolean {
  if (!nearestPlanet) return false;
  if (state.flightPhase !== 'launched' && state.flightPhase !== 'space') return false;
  if (nearestPlanet.isHomePlanet) {
    return state.altitude <= 260;
  }
  const maxCaptureAlt = Math.max(240, nearestPlanet.radius * 3.1);
  return state.altitude <= maxCaptureAlt;
}

export interface RocketStepEvents {
  countdownTickSecond: number | null;
  liftoffTriggered: boolean;
  landedTriggered: boolean;
  enteredSpace: boolean;
  landedPlanetId: string | null;
}

export function computeAtmosphereFactor(
  altitude: number,
  startAlt: number = SPACE_ALTITUDE_START,
  fullAlt: number = SPACE_ALTITUDE_FULL,
): number {
  const t = Math.max(0, Math.min(1, (altitude - startAlt) / Math.max(1, fullAlt - startAlt)));
  return 1 - t * t * (3 - 2 * t);
}

export interface RocketStepContext {
  heightFn?: (x: number, z: number) => number;
  nearestPlanet?: PlanetDescriptor | null;
  floatingOrigin?: Vec3;
}

function getPlanetAtmoRange(planet: PlanetDescriptor | null | undefined): {
  start: number;
  full: number;
} {
  if (!planet || planet.isHomePlanet) {
    return { start: SPACE_ALTITUDE_START, full: SPACE_ALTITUDE_FULL };
  }
  const atmoSpan = Math.max(55, planet.radius * 1.45);
  return { start: atmoSpan * 0.2, full: atmoSpan };
}

function computeUpVectorForState(
  state: RocketPhysicsState,
  nearestPlanet: PlanetDescriptor | null | undefined,
  out: THREE.Vector3,
): {
  isHomeFlatZone: boolean;
  distToCenter: number;
  surfaceRadius: number;
} {
  const nearHomeFlat =
    (!nearestPlanet || nearestPlanet.isHomePlanet) &&
    Math.hypot(state.gx, state.gz) <= 132 &&
    state.gy < 220;

  if (nearHomeFlat) {
    out.set(0, 1, 0);
    return { isHomeFlatZone: true, distToCenter: 0, surfaceRadius: 0 };
  }

  if (nearestPlanet) {
    const dx = state.gx - nearestPlanet.gx;
    const dy = state.gy - nearestPlanet.gy;
    const dz = state.gz - nearestPlanet.gz;
    const dist = Math.hypot(dx, dy, dz) || 1;
    out.set(dx / dist, dy / dist, dz / dist);
    const surfR = proceduralPlanetSurfaceRadius(nearestPlanet, out.x, out.y, out.z);
    return { isHomeFlatZone: false, distToCenter: dist, surfaceRadius: surfR };
  }

  out.set(0, 1, 0);
  return { isHomeFlatZone: false, distToCenter: Infinity, surfaceRadius: 0 };
}

export function stepRocketPhysics(
  state: RocketPhysicsState,
  input: RocketInputSnapshot,
  rawDt: number,
  heightFnOrCtx: ((x: number, z: number) => number) | RocketStepContext = effectiveGroundHeightAt,
): RocketStepEvents {
  const ctx: RocketStepContext =
    typeof heightFnOrCtx === 'function' ? { heightFn: heightFnOrCtx } : heightFnOrCtx;
  const heightFn = ctx.heightFn ?? effectiveGroundHeightAt;
  const nearestPlanet = ctx.nearestPlanet ?? null;
  const originX = ctx.floatingOrigin?.x ?? 0;
  const originY = ctx.floatingOrigin?.y ?? 0;
  const originZ = ctx.floatingOrigin?.z ?? 0;

  // Ensure galactic coords remain synchronized if callers initialized x/y/z directly (e.g. unit tests)
  if (
    originX === 0 &&
    originY === 0 &&
    originZ === 0 &&
    (state.gx !== state.x || state.gy !== state.y || state.gz !== state.z) &&
    state.flightPhase === 'standby'
  ) {
    state.gx = state.x;
    state.gy = state.y;
    state.gz = state.z;
  }

  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const events: RocketStepEvents = {
    countdownTickSecond: null,
    liftoffTriggered: false,
    landedTriggered: false,
    enteredSpace: false,
    landedPlanetId: null,
  };
  if (dt <= 0) return events;

  state.lastInputPitch = input.pitch;
  state.lastInputYaw = input.yaw;
  state.lastInputRoll = input.roll;

  const surfaceInfo = computeUpVectorForState(state, nearestPlanet, _radialUp);
  const homeGroundY = heightFn(state.gx, state.gz);
  const homeRestY = homeGroundY + ROCKET_BASE_CLEARANCE;

  const syncLocalFromGalactic = () => {
    state.x = state.gx - originX;
    state.y = state.gy - originY;
    state.z = state.gz - originZ;
  };

  // 1. Standby / Landed on Home Planet or Procedural Planet Surface
  if (state.flightPhase === 'standby' || state.flightPhase === 'landed') {
    if (surfaceInfo.isHomeFlatZone) {
      state.gy = homeRestY;
      _radialUp.set(0, 1, 0);
    } else if (nearestPlanet && !nearestPlanet.isHomePlanet) {
      const targetR = surfaceInfo.surfaceRadius + ROCKET_BASE_CLEARANCE;
      state.gx = nearestPlanet.gx + _radialUp.x * targetR;
      state.gy = nearestPlanet.gy + _radialUp.y * targetR;
      state.gz = nearestPlanet.gz + _radialUp.z * targetR;
    }
    syncLocalFromGalactic();

    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.altitude = 0;
    state.speed = 0;
    state.atmosphereFactor = 1;
    state.entryHeat = Math.max(0, state.entryHeat - dt * 2.5);
    state.grounded = true;
    state.canExit = true;

    // Fast refuel on launchpad or solar recharge while landed
    const nearPad =
      surfaceInfo.isHomeFlatZone &&
      Math.hypot(state.gx - LAUNCHPAD_POS.x, state.gz - LAUNCHPAD_POS.z) < 12;
    const refuelRate = nearPad ? 32.0 : 16.0;
    state.fuel = Math.min(state.maxFuel, state.fuel + refuelRate * dt);

    // Smoothly align rocket nose (+Y) with local radial up normal
    _q.set(state.qx, state.qy, state.qz, state.qw).normalize();
    _targetQ.setFromUnitVectors(_axisYaw, _radialUp);
    _q.slerp(_targetQ, 1 - Math.exp(-8 * dt)).normalize();
    state.qx = _q.x;
    state.qy = _q.y;
    state.qz = _q.z;
    state.qw = _q.w;

    if (input.launchJustPressed && state.fuel > 4) {
      state.flightPhase = 'countdown';
      state.countdownTimer = ROCKET_COUNTDOWN_SECONDS;
      state.throttle = 0.35;
      state.engineActive = true;
      state.canExit = false;
      events.countdownTickSecond = Math.ceil(state.countdownTimer);
    } else {
      state.throttle = 0;
      state.engineActive = false;
    }
    return events;
  }

  // 1b. Automated Atmospheric Entry & Cinematic Touchdown Sequence
  if (state.flightPhase === 'landing' && nearestPlanet) {
    state.canExit = false;
    state.grounded = false;

    const atmoRange = getPlanetAtmoRange(nearestPlanet);
    if (surfaceInfo.isHomeFlatZone) {
      state.altitude = Math.max(0, state.gy - homeRestY);
      _radialUp.set(0, 1, 0);
    } else if (nearestPlanet.isHomePlanet) {
      // Gently steer back over Home Launchpad clearing if descending from orbit
      const dxPad = LAUNCHPAD_POS.x - state.gx;
      const dzPad = LAUNCHPAD_POS.z - state.gz;
      const padH = Math.hypot(dxPad, dzPad);
      if (padH > 1) {
        state.gx += (dxPad / padH) * Math.min(padH, 22 * dt);
        state.gz += (dzPad / padH) * Math.min(padH, 22 * dt);
      }
      const nextRest = heightFn(state.gx, state.gz) + ROCKET_BASE_CLEARANCE;
      state.altitude = Math.max(0, state.gy - nextRest);
      _radialUp.set(0, 1, 0);
    } else {
      state.altitude = Math.max(
        0,
        surfaceInfo.distToCenter - (surfaceInfo.surfaceRadius + ROCKET_BASE_CLEARANCE),
      );
    }

    state.atmosphereFactor = computeAtmosphereFactor(
      state.altitude,
      atmoRange.start,
      atmoRange.full,
    );

    // Orient rocket upright along radial up vector for controlled retro-burn landing
    _q.set(state.qx, state.qy, state.qz, state.qw).normalize();
    _targetQ.setFromUnitVectors(_axisYaw, _radialUp);
    _q.slerp(_targetQ, 1 - Math.exp(-5.5 * dt)).normalize();
    state.qx = _q.x;
    state.qy = _q.y;
    state.qz = _q.z;
    state.qw = _q.w;
    state.pitchRate = 0;
    state.yawRate = 0;
    state.rollRate = 0;

    // Descent rate: fast atmospheric entry high up, smooth final retro-hover touchdown near ground
    const targetDescentSpeed =
      state.altitude > 60
        ? Math.min(68, 22 + state.altitude * 0.42)
        : state.altitude > 14
          ? 12 + (state.altitude - 14) * 0.25
          : Math.max(4.8, state.altitude * 0.72);

    state.vx = -_radialUp.x * targetDescentSpeed;
    state.vy = -_radialUp.y * targetDescentSpeed;
    state.vz = -_radialUp.z * targetDescentSpeed;
    state.gx += state.vx * dt;
    state.gy += state.vy * dt;
    state.gz += state.vz * dt;
    state.speed = targetDescentSpeed;

    // Atmospheric entry plasma heat peaks during mid/upper atmospheric descent, then retro-burn cools down
    const entryWindow =
      state.altitude > 16
        ? Math.sin(
            Math.max(
              0,
              Math.min(1, (state.altitude - 16) / Math.max(25, atmoRange.full)),
            ) * Math.PI,
          )
        : 0;
    const targetHeat = Math.max(0, Math.min(1, entryWindow * 1.15));
    state.entryHeat += (targetHeat - state.entryHeat) * (1 - Math.exp(-6.0 * dt));

    // Retro-thrusters fire cleanly below 42m altitude
    if (state.altitude < 42) {
      state.engineActive = true;
      state.throttle = state.altitude < 12 ? 0.72 : 0.46;
    } else {
      state.engineActive = false;
      state.throttle = 0.15;
    }

    const landedInfo = computeUpVectorForState(state, nearestPlanet, _radialUp);
    if (nearestPlanet.isHomePlanet) {
      const restY = heightFn(state.gx, state.gz) + ROCKET_BASE_CLEARANCE;
      state.altitude = Math.max(0, state.gy - restY);
      if (state.gy <= restY + 0.08) {
        state.gy = restY;
        state.altitude = 0;
        state.vx = 0;
        state.vy = 0;
        state.vz = 0;
        state.speed = 0;
        state.throttle = 0;
        state.engineActive = false;
        state.entryHeat = 0;
        state.atmosphereFactor = 1;
        state.grounded = true;
        state.canExit = true;
        state.flightPhase = 'landed';
        state.landedPlanetId = HOME_PLANET_ID;
        events.landedTriggered = true;
        events.landedPlanetId = HOME_PLANET_ID;
      }
    } else {
      const minDist = landedInfo.surfaceRadius + ROCKET_BASE_CLEARANCE;
      state.altitude = Math.max(0, landedInfo.distToCenter - minDist);
      if (landedInfo.distToCenter <= minDist + 0.08) {
        state.gx = nearestPlanet.gx + _radialUp.x * minDist;
        state.gy = nearestPlanet.gy + _radialUp.y * minDist;
        state.gz = nearestPlanet.gz + _radialUp.z * minDist;
        state.altitude = 0;
        state.vx = 0;
        state.vy = 0;
        state.vz = 0;
        state.speed = 0;
        state.throttle = 0;
        state.engineActive = false;
        state.entryHeat = 0;
        state.atmosphereFactor = 1;
        state.grounded = true;
        state.canExit = true;
        state.flightPhase = 'landed';
        state.landedPlanetId = nearestPlanet.id;
        events.landedTriggered = true;
        events.landedPlanetId = nearestPlanet.id;
      }
    }

    syncLocalFromGalactic();
    return events;
  }

  // 2. Launch Countdown Sequence
  if (state.flightPhase === 'countdown') {
    const prevSec = Math.ceil(state.countdownTimer);
    state.countdownTimer = Math.max(0, state.countdownTimer - dt);
    const nextSec = Math.ceil(state.countdownTimer);

    if (nextSec > 0 && nextSec < prevSec) {
      events.countdownTickSecond = nextSec;
    }

    const spool = 1 - state.countdownTimer / ROCKET_COUNTDOWN_SECONDS;
    state.throttle = 0.35 + spool * 0.55;
    state.engineActive = true;
    state.canExit = false;

    if (surfaceInfo.isHomeFlatZone) {
      state.gy = homeRestY;
    } else if (nearestPlanet && !nearestPlanet.isHomePlanet) {
      const targetR = surfaceInfo.surfaceRadius + ROCKET_BASE_CLEARANCE;
      state.gx = nearestPlanet.gx + _radialUp.x * targetR;
      state.gy = nearestPlanet.gy + _radialUp.y * targetR;
      state.gz = nearestPlanet.gz + _radialUp.z * targetR;
    }
    syncLocalFromGalactic();

    if (state.countdownTimer <= 0) {
      state.flightPhase = 'launched';
      state.throttle = 0.94;
      state.vx = _radialUp.x * 7.2;
      state.vy = _radialUp.y * 7.2;
      state.vz = _radialUp.z * 7.2;
      state.grounded = false;
      events.liftoffTriggered = true;
    }
    return events;
  }

  // 3. Active Flight (Atmosphere Ascent / Interplanetary Deep Space / Planetary Approach)
  if (input.landingJustPressed && canInitiatePlanetLanding(state, nearestPlanet)) {
    state.flightPhase = 'landing';
    state.entryHeat = Math.max(state.entryHeat, 0.25);
    syncLocalFromGalactic();
    return events;
  }

  // Allow EVA Spacewalk exit anytime during free flight or outer space!
  state.canExit = true;
  state.grounded = false;

  if (input.autoPilotDir) {
    // Auto-Fly Lock: automatic cruise/boost throttle toward target planet, braking cleanly near orbit
    const targetDist = input.autoPilotDistance ?? 500;
    const desiredThrottle = targetDist > 180 ? 0.96 : targetDist > 85 ? 0.65 : 0.25;
    state.throttle += (desiredThrottle - state.throttle) * (1 - Math.exp(-5.0 * dt));
  } else if (input.boost) {
    state.throttle = Math.min(1, state.throttle + 1.8 * dt);
  } else if (input.throttleUp) {
    state.throttle = Math.min(1, state.throttle + 0.9 * dt);
  } else if (input.throttleDown) {
    state.throttle = Math.max(0, state.throttle - 0.95 * dt);
  }

  const effectiveThrottle = state.fuel > 0 ? state.throttle : 0;
  state.engineActive = effectiveThrottle > 0.02;

  // High-efficiency long-range fuel burn + strong solar recharge in deep space
  if (state.engineActive) {
    const spaceBurnFactor = 0.28 + 0.72 * state.atmosphereFactor;
    state.fuel = Math.max(0, state.fuel - effectiveThrottle * 0.52 * spaceBurnFactor * dt);
  } else if (state.flightPhase === 'space') {
    state.fuel = Math.min(state.maxFuel, state.fuel + 5.5 * dt);
  }

  // Attitude rotational control (local Pitch X, Yaw Y, Roll Z)
  const rotAccel = 3.2;
  const rotDamp = 5.2;
  const maxRate = 2.05;

  state.pitchRate = THREE.MathUtils.clamp(
    state.pitchRate + input.pitch * rotAccel * dt,
    -maxRate,
    maxRate,
  );
  state.yawRate = THREE.MathUtils.clamp(
    state.yawRate + input.yaw * rotAccel * dt,
    -maxRate,
    maxRate,
  );
  state.rollRate = THREE.MathUtils.clamp(
    state.rollRate + input.roll * rotAccel * 1.15 * dt,
    -maxRate * 1.2,
    maxRate * 1.2,
  );

  const dampFactor = Math.exp(-rotDamp * dt);
  if (Math.abs(input.pitch) < 0.05) state.pitchRate *= dampFactor;
  if (Math.abs(input.yaw) < 0.05) state.yawRate *= dampFactor;
  if (Math.abs(input.roll) < 0.05) state.rollRate *= dampFactor;

  _q.set(state.qx, state.qy, state.qz, state.qw).normalize();

  if (Math.abs(state.pitchRate) > 0.0001) {
    _dq.setFromAxisAngle(_axisPitch, state.pitchRate * dt);
    _q.multiply(_dq);
  }
  if (Math.abs(state.yawRate) > 0.0001) {
    _dq.setFromAxisAngle(_axisYaw, state.yawRate * dt);
    _q.multiply(_dq);
  }
  if (Math.abs(state.rollRate) > 0.0001) {
    _dq.setFromAxisAngle(_axisRoll, state.rollRate * dt);
    _q.multiply(_dq);
  }
  _q.normalize();

  // Assisted Steering: Auto-Fly Lock OR smooth Mouse Aim guidance toward crosshair direction
  const steerGoal = input.autoPilotDir ?? (
    Math.abs(input.pitch) < 0.05 && Math.abs(input.yaw) < 0.05 ? input.aimTargetDir : null
  );
  if (steerGoal) {
    _aimVec.set(steerGoal.x, steerGoal.y, steerGoal.z);
    if (_aimVec.lengthSq() > 0.0001) {
      _aimVec.normalize();
      _upLocal.set(0, 1, 0).applyQuaternion(_q).normalize();
      _alignQ.setFromUnitVectors(_upLocal, _aimVec);
      _targetQ.copy(_alignQ).multiply(_q).normalize();
      const alignRate = input.autoPilotDir ? 5.6 : 4.2;
      _q.slerp(_targetQ, 1 - Math.exp(-alignRate * dt)).normalize();
    }
  }

  state.qx = _q.x;
  state.qy = _q.y;
  state.qz = _q.z;
  state.qw = _q.w;

  // Rocket nose direction (+Y in local space) rotated into galactic space
  _upLocal.set(0, 1, 0).applyQuaternion(_q).normalize();

  // Compute altitude relative to nearest planet surface
  const atmoRange = getPlanetAtmoRange(nearestPlanet);
  if (surfaceInfo.isHomeFlatZone) {
    state.altitude = Math.max(0, state.gy - homeRestY);
  } else if (nearestPlanet) {
    state.altitude = Math.max(
      0,
      surfaceInfo.distToCenter - (surfaceInfo.surfaceRadius + ROCKET_BASE_CLEARANCE),
    );
  } else {
    state.altitude = Math.max(SPACE_ALTITUDE_FULL + 100, Math.hypot(state.gx, state.gy, state.gz));
  }

  state.atmosphereFactor = computeAtmosphereFactor(
    state.altitude,
    atmoRange.start,
    atmoRange.full,
  );

  const prevInSpace = state.flightPhase === 'space';
  if (state.atmosphereFactor < 0.2) {
    state.flightPhase = 'space';
    if (!prevInSpace) {
      events.enteredSpace = true;
    }
  } else {
    state.flightPhase = 'launched';
  }

  // Thrust force along rocket nose axis (super-cruise boost during autopilot or deep space!)
  const spaceSpeedScale = input.autoPilotDir
    ? 2.25
    : state.flightPhase === 'space'
      ? input.boost
        ? 2.2
        : 1.5
      : input.boost
        ? ROCKET_BOOST_MULT
        : 1.0;
  const thrustAccel = ROCKET_MAX_THRUST_ACCEL * effectiveThrottle * spaceSpeedScale;
  state.vx += _upLocal.x * thrustAccel * dt;
  state.vy += _upLocal.y * thrustAccel * dt;
  state.vz += _upLocal.z * thrustAccel * dt;

  // Radial planetary gravity when inside a planet's gravitational sphere of influence
  if (nearestPlanet && state.atmosphereFactor > 0.01 && !input.autoPilotDir) {
    const gravStrength = nearestPlanet.gravity * (0.04 + 0.96 * state.atmosphereFactor);
    if (surfaceInfo.isHomeFlatZone) {
      state.vy -= gravStrength * dt;
    } else {
      state.vx -= _radialUp.x * gravStrength * dt;
      state.vy -= _radialUp.y * gravStrength * dt;
      state.vz -= _radialUp.z * gravStrength * dt;
    }
  }

  // Arcade lateral stability assist: smoothly damp sideways velocity perpendicular to nose so steering feels crisp
  const vFwd = state.vx * _upLocal.x + state.vy * _upLocal.y + state.vz * _upLocal.z;
  const latVx = state.vx - _upLocal.x * vFwd;
  const latVy = state.vy - _upLocal.y * vFwd;
  const latVz = state.vz - _upLocal.z * vFwd;
  const latDamp = Math.exp(-(state.engineActive || input.autoPilotDir ? 1.85 : 0.6) * dt);
  state.vx = _upLocal.x * vFwd + latVx * latDamp;
  state.vy = _upLocal.y * vFwd + latVy * latDamp;
  state.vz = _upLocal.z * vFwd + latVz * latDamp;

  // Atmospheric / cruise drag (lighter in space so cruising feels effortless, capped terminal speed)
  const dragCoeff = 0.22 * state.atmosphereFactor + 0.04;
  const dragFactor = Math.exp(-dragCoeff * dt);
  state.vx *= dragFactor;
  state.vy *= dragFactor;
  state.vz *= dragFactor;

  // Integrate double-precision galactic position (unbounded across infinite universe!)
  state.gx += state.vx * dt;
  state.gy += state.vy * dt;
  state.gz += state.vz * dt;

  // Manual high-speed atmospheric entry heating
  const currentRadialSpeed =
    state.vx * _radialUp.x + state.vy * _radialUp.y + state.vz * _radialUp.z;
  const manualEntryHeat =
    state.atmosphereFactor > 0.15 && currentRadialSpeed < -14
      ? Math.min(
          1,
          ((-currentRadialSpeed - 14) / 28) * Math.sin(state.atmosphereFactor * Math.PI),
        )
      : 0;
  state.entryHeat += (manualEntryHeat - state.entryHeat) * (1 - Math.exp(-5.0 * dt));

  // Re-evaluate surface collision & landing on either Home Planet or any procedural planet
  const newSurface = computeUpVectorForState(state, nearestPlanet, _radialUp);
  if (newSurface.isHomeFlatZone) {
    const newRestY = heightFn(state.gx, state.gz) + ROCKET_BASE_CLEARANCE;
    state.altitude = Math.max(0, state.gy - newRestY);
    state.speed = Math.hypot(state.vx, state.vy, state.vz);

    if (state.gy <= newRestY && state.vy <= 0.5) {
      state.gy = newRestY;
      state.altitude = 0;
      state.vx = 0;
      state.vy = 0;
      state.vz = 0;
      state.speed = 0;
      state.throttle = 0;
      state.engineActive = false;
      state.entryHeat = 0;
      state.grounded = true;
      state.canExit = true;
      state.flightPhase = 'landed';
      state.landedPlanetId = HOME_PLANET_ID;
      events.landedTriggered = true;
      events.landedPlanetId = HOME_PLANET_ID;
    }
  } else if (nearestPlanet && !nearestPlanet.isHomePlanet) {
    const minDist = newSurface.surfaceRadius + ROCKET_BASE_CLEARANCE;
    state.altitude = Math.max(0, newSurface.distToCenter - minDist);
    state.speed = Math.hypot(state.vx, state.vy, state.vz);
    const vRadial = state.vx * _radialUp.x + state.vy * _radialUp.y + state.vz * _radialUp.z;

    if (newSurface.distToCenter <= minDist && vRadial <= 1.2) {
      state.gx = nearestPlanet.gx + _radialUp.x * minDist;
      state.gy = nearestPlanet.gy + _radialUp.y * minDist;
      state.gz = nearestPlanet.gz + _radialUp.z * minDist;
      state.altitude = 0;
      state.vx = 0;
      state.vy = 0;
      state.vz = 0;
      state.speed = 0;
      state.throttle = 0;
      state.engineActive = false;
      state.entryHeat = 0;
      state.grounded = true;
      state.canExit = true;
      state.atmosphereFactor = 1;
      state.flightPhase = 'landed';
      state.landedPlanetId = nearestPlanet.id;
      events.landedTriggered = true;
      events.landedPlanetId = nearestPlanet.id;
    }
  } else {
    state.speed = Math.hypot(state.vx, state.vy, state.vz);
  }

  syncLocalFromGalactic();
  return events;
}

export function extractAttitudeAngles(state: RocketPhysicsState): {
  pitchDeg: number;
  rollDeg: number;
  headingDeg: number;
} {
  _q.set(state.qx, state.qy, state.qz, state.qw);
  _euler.setFromQuaternion(_q, 'YXZ');
  const pitchDeg = Math.round(THREE.MathUtils.radToDeg(_euler.x));
  const rollDeg = Math.round(THREE.MathUtils.radToDeg(_euler.z));
  let headingDeg = Math.round(THREE.MathUtils.radToDeg(-_euler.y)) % 360;
  if (headingDeg < 0) headingDeg += 360;
  return { pitchDeg, rollDeg, headingDeg };
}
