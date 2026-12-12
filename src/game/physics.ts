import {
  LAUNCHPAD_POS,
  ROCKET_INTERACT_RADIUS,
  SPAWN_POS,
  WORLD_BOUNDARY_RADIUS,
  effectiveGroundHeightAt,
  launchpadDeckOffsetAt,
} from './terrainMath';
import type { ColliderCylinder, InputSnapshot, PlayerPhysicsState } from './types';

export const PLAYER_RADIUS = 0.45;
export const WALK_SPEED = 6.6;
export const SPRINT_SPEED = 11.4;
export const GRAVITY = 26.0;
export const JUMP_VELOCITY = 10.6;
export const COYOTE_TIME = 0.11;
export const JUMP_BUFFER_TIME = 0.12;
export const SPRINT_ENERGY_DRAIN = 20.0;
export const JUMP_ENERGY_COST = 8.0;
export const ENERGY_REGEN_RATE = 15.0;
export const HEALTH_REGEN_RATE = 3.5;

export function createInitialPlayerState(): PlayerPhysicsState {
  const startY = effectiveGroundHeightAt(SPAWN_POS.x, SPAWN_POS.z);
  return {
    x: SPAWN_POS.x,
    y: startY,
    z: SPAWN_POS.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0, // Facing -Z straight toward the rocket launchpad
    grounded: true,
    coyoteTimer: COYOTE_TIME,
    jumpBufferTimer: 0,
    jumpHeldPrev: false,
    sprinting: false,
    speed: 0,
    distanceTraveled: 0,
    health: 100,
    maxHealth: 100,
    energy: 100,
    maxEnergy: 100,
    peakFallSpeed: 0,
    landSquash: 0,
    jumpStretch: 0,
    onLaunchpad: false,
  };
}

export function normalizeAngle(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = normalizeAngle(target - current);
  const alpha = 1 - Math.exp(-lambda * dt);
  return normalizeAngle(current + diff * alpha);
}

export interface PhysicsStepEvents {
  jumped: boolean;
  landed: boolean;
  landImpactSpeed: number;
  footstepTriggered: boolean;
}

export function stepPlayerPhysics(
  state: PlayerPhysicsState,
  input: InputSnapshot,
  rawDt: number,
  colliders: ColliderCylinder[],
  heightFn: (x: number, z: number) => number = effectiveGroundHeightAt,
): PhysicsStepEvents {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const events: PhysicsStepEvents = {
    jumped: false,
    landed: false,
    landImpactSpeed: 0,
    footstepTriggered: false,
  };

  if (dt <= 0) return events;

  // Decay visual squash & stretch timers
  state.landSquash = Math.max(0, state.landSquash - dt * 4.5);
  state.jumpStretch = Math.max(0, state.jumpStretch - dt * 4.0);

  // Jump buffer & coyote time
  if (input.jumpJustPressed) {
    state.jumpBufferTimer = JUMP_BUFFER_TIME;
  } else {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  if (state.grounded) {
    state.coyoteTimer = COYOTE_TIME;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  // Camera-relative movement direction
  // cameraYaw = 0 looks toward -Z; forward = (-sin(yaw), -cos(yaw)), right = (cos(yaw), -sin(yaw))
  const mag = Math.hypot(input.moveX, input.moveZ);
  const normX = mag > 1 ? input.moveX / mag : input.moveX;
  const normZ = mag > 1 ? input.moveZ / mag : input.moveZ;

  const sinCam = Math.sin(input.cameraYaw);
  const cosCam = Math.cos(input.cameraYaw);

  // input.moveZ: -1 means forward (W), +1 means backward (S)
  // input.moveX: +1 means right (D), -1 means left (A)
  const forwardFactor = -normZ;
  const worldMoveX = forwardFactor * -sinCam + normX * cosCam;
  const worldMoveZ = forwardFactor * -cosCam + normX * -sinCam;
  const moveLen = Math.hypot(worldMoveX, worldMoveZ);
  const hasMoveIntent = moveLen > 0.05;

  // Sprint & Energy management
  const wantsSprint = input.sprint && hasMoveIntent && state.energy > 1.5;
  state.sprinting = wantsSprint;

  if (wantsSprint) {
    state.energy = Math.max(0, state.energy - SPRINT_ENERGY_DRAIN * dt);
  } else {
    const regenRate = hasMoveIntent ? ENERGY_REGEN_RATE * 0.55 : ENERGY_REGEN_RATE;
    state.energy = Math.min(state.maxEnergy, state.energy + regenRate * dt);
  }

  const targetSpeed = hasMoveIntent ? (wantsSprint ? SPRINT_SPEED : WALK_SPEED) * Math.min(1, moveLen) : 0;
  const targetVx = hasMoveIntent ? (worldMoveX / moveLen) * targetSpeed : 0;
  const targetVz = hasMoveIntent ? (worldMoveZ / moveLen) * targetSpeed : 0;

  const accelLambda = state.grounded ? (hasMoveIntent ? 14.0 : 12.0) : 5.5;
  const accelAlpha = 1 - Math.exp(-accelLambda * dt);

  state.vx += (targetVx - state.vx) * accelAlpha;
  state.vz += (targetVz - state.vz) * accelAlpha;

  if (!hasMoveIntent && Math.hypot(state.vx, state.vz) < 0.05) {
    state.vx = 0;
    state.vz = 0;
  }

  // Rotate character toward movement direction
  if (hasMoveIntent) {
    const targetYaw = Math.atan2(-worldMoveX, -worldMoveZ);
    state.yaw = dampAngle(state.yaw, targetYaw, 12.0, dt);
  }

  // Trigger jump if buffered and within coyote window
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    state.vy = JUMP_VELOCITY;
    state.grounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.jumpStretch = 1.0;
    state.energy = Math.max(0, state.energy - JUMP_ENERGY_COST);
    events.jumped = true;
  }

  // Variable jump height cut if jump released early while rising
  if (!input.jumpHeld && state.jumpHeldPrev && state.vy > 3.5) {
    state.vy *= 0.52;
  }
  state.jumpHeldPrev = input.jumpHeld;

  // Apply gravity
  state.vy -= GRAVITY * dt;
  if (!state.grounded && state.vy < state.peakFallSpeed) {
    state.peakFallSpeed = state.vy;
  }

  // Integrate position
  const prevX = state.x;
  const prevZ = state.z;
  state.x += state.vx * dt;
  state.z += state.vz * dt;
  state.y += state.vy * dt;

  // Horizontal cylinder collision resolution (rocks, trees, crystals, rocket, gantry)
  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      // Allow jumping over very low obstacles if feet are clearly above top
      if (state.y >= heightFn(c.x, c.z) + c.height - 0.15) continue;

      const dx = state.x - c.x;
      const dz = state.z - c.z;
      const minDist = PLAYER_RADIUS + c.radius;
      const distSq = dx * dx + dz * dz;

      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        let nx = 0;
        let nz = 1;
        if (dist > 0.0001) {
          nx = dx / dist;
          nz = dz / dist;
        }
        const penetration = minDist - dist;
        state.x += nx * penetration;
        state.z += nz * penetration;

        // Remove inward velocity component
        const vn = state.vx * nx + state.vz * nz;
        if (vn < 0) {
          state.vx -= vn * nx;
          state.vz -= vn * nz;
        }
      }
    }

    // Soft natural canyon perimeter containment
    const rFromCenter = Math.hypot(state.x, state.z);
    if (rFromCenter > WORLD_BOUNDARY_RADIUS) {
      const nx = state.x / rFromCenter;
      const nz = state.z / rFromCenter;
      state.x = nx * WORLD_BOUNDARY_RADIUS;
      state.z = nz * WORLD_BOUNDARY_RADIUS;
      const vn = state.vx * nx + state.vz * nz;
      if (vn > 0) {
        state.vx -= vn * nx;
        state.vz -= vn * nz;
      }
    }
  }

  // Ground detection & snapping
  const groundY = heightFn(state.x, state.z);
  const wasGrounded = state.grounded;

  if (state.y <= groundY) {
    state.y = groundY;
    if (!wasGrounded && state.vy < -2.0) {
      const impact = Math.abs(state.peakFallSpeed);
      events.landed = true;
      events.landImpactSpeed = impact;
      state.landSquash = Math.min(1, impact / 16.0);
      // Heavy fall damage if jumping from very high ridge
      if (impact > 21.0) {
        const dmg = Math.round((impact - 21.0) * 2.5);
        state.health = Math.max(15, state.health - dmg);
      }
    }
    state.vy = 0;
    state.grounded = true;
    state.peakFallSpeed = 0;
  } else if (wasGrounded && state.y - groundY <= 0.35 && state.vy <= 0) {
    // Stick smoothly when walking down slopes or launchpad ramp
    state.y = groundY;
    state.vy = 0;
    state.grounded = true;
  } else {
    state.grounded = false;
  }

  // Passive slow health recovery while safely exploring
  if (state.grounded && state.health < state.maxHealth) {
    state.health = Math.min(state.maxHealth, state.health + HEALTH_REGEN_RATE * dt);
  }

  // Distance traveled & footstep cadence
  const movedDist = Math.hypot(state.x - prevX, state.z - prevZ);
  state.speed = movedDist / dt;
  const prevStepBucket = Math.floor(state.distanceTraveled / 1.9);
  state.distanceTraveled += movedDist;
  const nextStepBucket = Math.floor(state.distanceTraveled / 1.9);

  if (state.grounded && movedDist > 0.01 && nextStepBucket > prevStepBucket) {
    events.footstepTriggered = true;
  }

  state.onLaunchpad = launchpadDeckOffsetAt(state.x, state.z) > 0.25;

  return events;
}

export interface RocketProximityResult {
  distance: number;
  inRange: boolean;
}

export function checkRocketProximity(
  playerX: number,
  playerZ: number,
  rocketX: number = LAUNCHPAD_POS.x,
  rocketZ: number = LAUNCHPAD_POS.z,
): RocketProximityResult {
  const distance = Math.hypot(playerX - rocketX, playerZ - rocketZ);
  return {
    distance,
    inRange: distance <= ROCKET_INTERACT_RADIUS,
  };
}

export interface LevelProgress {
  level: number;
  xp: number;
  xpToNext: number;
}

export function computeLevelProgress(totalXp: number): LevelProgress {
  let remaining = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let threshold = 100;
  while (remaining >= threshold) {
    remaining -= threshold;
    level++;
    threshold = 100 + (level - 1) * 50;
  }
  return {
    level,
    xp: remaining,
    xpToNext: threshold,
  };
}

export interface SphericalWalkState {
  gx: number;
  gy: number;
  gz: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  speed: number;
  distanceTraveled: number;
  jumpHeldPrev: boolean;
  landSquash: number;
  jumpStretch: number;
  radialUp: { x: number; y: number; z: number };
}

/**
 * Pure 3D spherical planet surface walking & jumping physics for disembarking on
 * any procedural planet in the infinite universe.
 */
export function stepSphericalPlayerPhysics(
  walk: SphericalWalkState,
  playerStats: Pick<PlayerPhysicsState, 'energy' | 'maxEnergy' | 'sprinting'>,
  planetCenter: { gx: number; gy: number; gz: number },
  planetGravity: number,
  surfaceRadiusAt: (nx: number, ny: number, nz: number) => number,
  rocketGalacticPos: { gx: number; gy: number; gz: number },
  input: {
    moveX: number;
    moveZ: number;
    sprint: boolean;
    jumpHeld: boolean;
    jumpJustPressed: boolean;
    cameraRight: { x: number; y: number; z: number };
    cameraForward: { x: number; y: number; z: number };
  },
  rawDt: number,
): { jumped: boolean; landed: boolean; footstepTriggered: boolean } {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const events = { jumped: false, landed: false, footstepTriggered: false };
  if (dt <= 0) return events;

  walk.landSquash = Math.max(0, walk.landSquash - dt * 4.5);
  walk.jumpStretch = Math.max(0, walk.jumpStretch - dt * 4.0);

  const rx = walk.gx - planetCenter.gx;
  const ry = walk.gy - planetCenter.gy;
  const rz = walk.gz - planetCenter.gz;
  const dist = Math.hypot(rx, ry, rz) || 1;
  const ux = rx / dist;
  const uy = ry / dist;
  const uz = rz / dist;
  walk.radialUp = { x: ux, y: uy, z: uz };

  // Project camera forward & right vectors onto the local tangent plane (orthogonal to radialUp)
  const projDotR =
    input.cameraRight.x * ux + input.cameraRight.y * uy + input.cameraRight.z * uz;
  let rightX = input.cameraRight.x - projDotR * ux;
  let rightY = input.cameraRight.y - projDotR * uy;
  let rightZ = input.cameraRight.z - projDotR * uz;
  const rLen = Math.hypot(rightX, rightY, rightZ) || 1;
  rightX /= rLen;
  rightY /= rLen;
  rightZ /= rLen;

  const projDotF =
    input.cameraForward.x * ux + input.cameraForward.y * uy + input.cameraForward.z * uz;
  let fwdX = input.cameraForward.x - projDotF * ux;
  let fwdY = input.cameraForward.y - projDotF * uy;
  let fwdZ = input.cameraForward.z - projDotF * uz;
  const fLen = Math.hypot(fwdX, fwdY, fwdZ) || 1;
  fwdX /= fLen;
  fwdY /= fLen;
  fwdZ /= fLen;

  const fwdInput = -input.moveZ;
  const rightInput = input.moveX;
  const moveX = fwdX * fwdInput + rightX * rightInput;
  const moveY = fwdY * fwdInput + rightY * rightInput;
  const moveZ = fwdZ * fwdInput + rightZ * rightInput;
  const moveMag = Math.hypot(moveX, moveY, moveZ);
  const hasMove = moveMag > 0.05;

  const wantsSprint = input.sprint && hasMove && playerStats.energy > 1.5;
  playerStats.sprinting = wantsSprint;
  if (wantsSprint) {
    playerStats.energy = Math.max(0, playerStats.energy - SPRINT_ENERGY_DRAIN * dt);
  } else {
    playerStats.energy = Math.min(
      playerStats.maxEnergy,
      playerStats.energy + ENERGY_REGEN_RATE * (hasMove ? 0.6 : 1.0) * dt,
    );
  }

  const targetSpeed = hasMove ? (wantsSprint ? SPRINT_SPEED : WALK_SPEED) : 0;
  const dirX = hasMove ? moveX / moveMag : 0;
  const dirY = hasMove ? moveY / moveMag : 0;
  const dirZ = hasMove ? moveZ / moveMag : 0;

  // Preserve radial velocity component while blending tangential velocity
  const vRad = walk.vx * ux + walk.vy * uy + walk.vz * uz;
  let vtX = walk.vx - vRad * ux;
  let vtY = walk.vy - vRad * uy;
  let vtZ = walk.vz - vRad * uz;

  const alpha = 1 - Math.exp(-12 * dt);
  vtX += (dirX * targetSpeed - vtX) * alpha;
  vtY += (dirY * targetSpeed - vtY) * alpha;
  vtZ += (dirZ * targetSpeed - vtZ) * alpha;

  let nextVRad = vRad;
  if (input.jumpJustPressed && walk.grounded) {
    nextVRad = JUMP_VELOCITY * 0.96;
    walk.grounded = false;
    walk.jumpStretch = 1.0;
    playerStats.energy = Math.max(0, playerStats.energy - JUMP_ENERGY_COST);
    events.jumped = true;
  }
  if (!input.jumpHeld && walk.jumpHeldPrev && nextVRad > 3.0) {
    nextVRad *= 0.55;
  }
  walk.jumpHeldPrev = input.jumpHeld;

  nextVRad -= Math.max(4.0, planetGravity) * dt;

  walk.vx = vtX + nextVRad * ux;
  walk.vy = vtY + nextVRad * uy;
  walk.vz = vtZ + nextVRad * uz;

  const prevX = walk.gx;
  const prevY = walk.gy;
  const prevZ = walk.gz;

  walk.gx += walk.vx * dt;
  walk.gy += walk.vy * dt;
  walk.gz += walk.vz * dt;

  // Keep player outside solid rocket hull cylinder radius
  const rdx = walk.gx - rocketGalacticPos.gx;
  const rdy = walk.gy - rocketGalacticPos.gy;
  const rdz = walk.gz - rocketGalacticPos.gz;
  const rDotUp = rdx * ux + rdy * uy + rdz * uz;
  const tx = rdx - rDotUp * ux;
  const ty = rdy - rDotUp * uy;
  const tz = rdz - rDotUp * uz;
  const tDist = Math.hypot(tx, ty, tz);
  const minRocketGap = 2.85;
  if (Math.abs(rDotUp) < 7.0 && tDist < minRocketGap && tDist > 0.001) {
    const push = minRocketGap - tDist;
    walk.gx += (tx / tDist) * push;
    walk.gy += (ty / tDist) * push;
    walk.gz += (tz / tDist) * push;
  }

  // Re-project onto new radial ground radius
  const nrx = walk.gx - planetCenter.gx;
  const nry = walk.gy - planetCenter.gy;
  const nrz = walk.gz - planetCenter.gz;
  const newDist = Math.hypot(nrx, nry, nrz) || 1;
  const nux = nrx / newDist;
  const nuy = nry / newDist;
  const nuz = nrz / newDist;
  walk.radialUp = { x: nux, y: nuy, z: nuz };

  const surfR = surfaceRadiusAt(nux, nuy, nuz);
  const wasGrounded = walk.grounded;

  if (newDist <= surfR) {
    walk.gx = planetCenter.gx + nux * surfR;
    walk.gy = planetCenter.gy + nuy * surfR;
    walk.gz = planetCenter.gz + nuz * surfR;
    const radSpd = walk.vx * nux + walk.vy * nuy + walk.vz * nuz;
    if (!wasGrounded && radSpd < -2.0) {
      events.landed = true;
      walk.landSquash = Math.min(1, Math.abs(radSpd) / 14);
    }
    if (radSpd < 0) {
      walk.vx -= radSpd * nux;
      walk.vy -= radSpd * nuy;
      walk.vz -= radSpd * nuz;
    }
    walk.grounded = true;
  } else if (wasGrounded && newDist - surfR < 0.35 && nextVRad <= 0) {
    walk.gx = planetCenter.gx + nux * surfR;
    walk.gy = planetCenter.gy + nuy * surfR;
    walk.gz = planetCenter.gz + nuz * surfR;
    walk.grounded = true;
  } else {
    walk.grounded = false;
  }

  const moved = Math.hypot(walk.gx - prevX, walk.gy - prevY, walk.gz - prevZ);
  walk.speed = moved / dt;
  const prevStep = Math.floor(walk.distanceTraveled / 1.9);
  walk.distanceTraveled += moved;
  const nextStep = Math.floor(walk.distanceTraveled / 1.9);
  if (walk.grounded && moved > 0.01 && nextStep > prevStep) {
    events.footstepTriggered = true;
  }

  if (hasMove) {
    // Track local yaw relative to tangent basis
    const localFwdDot = dirX * fwdX + dirY * fwdY + dirZ * fwdZ;
    const localRightDot = dirX * rightX + dirY * rightY + dirZ * rightZ;
    walk.yaw = Math.atan2(-localRightDot, localFwdDot);
  }

  return events;
}

