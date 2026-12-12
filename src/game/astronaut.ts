import * as THREE from 'three';
import { createContactShadowTexture } from './textures';
import type { PlayerPhysicsState } from './types';

export interface AstronautCombatPose {
  aimTimer: number;
  recoil: number;
  evaSpacewalk: boolean;
}

export interface AstronautHandles {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  contactShadow: THREE.Mesh;
  getMuzzleWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  updateAnimation: (
    player: PlayerPhysicsState,
    elapsed: number,
    dt: number,
    groundY: number,
    combatPose?: AstronautCombatPose,
  ) => void;
  dispose: () => void;
}

/**
 * Builds an articulated stylized astronaut facing -Z in local space (yaw = 0 -> -Z),
 * pivoted at bottom-center (y = 0 at boot soles).
 */
export function buildAstronautCharacter(isSoftwareGl: boolean): AstronautHandles {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Materials
  const suitWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.42,
    metalness: 0.12,
  });
  const suitTrimMat = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    roughness: 0.38,
    metalness: 0.25,
  });
  const jointDarkMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.65,
    metalness: 0.2,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.52,
    metalness: 0.35,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 0.9,
  });
  const coreGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color('#0ea5e9'),
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  disposables.push(suitWhiteMat, suitTrimMat, jointDarkMat, bootMat, visorMat, coreGlowMat);

  // Pelvis / Belt (at y = 0.78)
  const pelvisGeo = new THREE.BoxGeometry(0.46, 0.18, 0.3);
  const pelvis = new THREE.Mesh(pelvisGeo, jointDarkMat);
  pelvis.position.y = 0.78;
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  const beltGeo = new THREE.BoxGeometry(0.48, 0.07, 0.32);
  const belt = new THREE.Mesh(beltGeo, suitTrimMat);
  belt.position.y = 0.85;
  bodyPivot.add(belt);

  // Torso (y = 0.88 -> 1.38)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.88;
  bodyPivot.add(torsoGroup);

  const chestGeo = new THREE.BoxGeometry(0.54, 0.5, 0.34);
  const chest = new THREE.Mesh(chestGeo, suitWhiteMat);
  chest.position.y = 0.25;
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Chest life-support panel (facing -Z front)
  const panelGeo = new THREE.BoxGeometry(0.28, 0.22, 0.05);
  const panel = new THREE.Mesh(panelGeo, suitTrimMat);
  panel.position.set(0, 0.28, -0.18);
  torsoGroup.add(panel);

  const panelDotGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.04, 12);
  panelDotGeo.rotateX(Math.PI / 2);
  const panelDot = new THREE.Mesh(panelDotGeo, coreGlowMat);
  panelDot.position.set(0.06, 0.29, -0.2);
  torsoGroup.add(panelDot);

  // Jetpack / Life-support Backpack (on +Z back so player sees glowing core in third-person!)
  const packGeo = new THREE.BoxGeometry(0.46, 0.52, 0.24);
  const pack = new THREE.Mesh(packGeo, suitWhiteMat);
  pack.position.set(0, 0.26, 0.26);
  pack.castShadow = true;
  torsoGroup.add(pack);

  const packCoreRingGeo = new THREE.TorusGeometry(0.11, 0.025, 10, 20);
  const packCoreRing = new THREE.Mesh(packCoreRingGeo, jointDarkMat);
  packCoreRing.position.set(0, 0.28, 0.39);
  torsoGroup.add(packCoreRing);

  const packCoreGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.04, 16);
  packCoreGeo.rotateX(Math.PI / 2);
  const packCore = new THREE.Mesh(packCoreGeo, coreGlowMat);
  packCore.position.set(0, 0.28, 0.39);
  torsoGroup.add(packCore);

  // Dual side thruster canisters on backpack
  const canisterGeo = new THREE.CylinderGeometry(0.06, 0.065, 0.42, 10);
  const leftCanister = new THREE.Mesh(canisterGeo, suitTrimMat);
  leftCanister.position.set(-0.24, 0.24, 0.26);
  torsoGroup.add(leftCanister);
  const rightCanister = new THREE.Mesh(canisterGeo, suitTrimMat);
  rightCanister.position.set(0.24, 0.24, 0.26);
  torsoGroup.add(rightCanister);

  // Antenna on backpack
  const antennaGeo = new THREE.CylinderGeometry(0.014, 0.02, 0.28, 6);
  const antenna = new THREE.Mesh(antennaGeo, jointDarkMat);
  antenna.position.set(0.17, 0.62, 0.25);
  torsoGroup.add(antenna);

  // Head & Helmet Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.54, 0);
  torsoGroup.add(headGroup);

  const neckGeo = new THREE.CylinderGeometry(0.14, 0.17, 0.1, 12);
  const neck = new THREE.Mesh(neckGeo, suitTrimMat);
  neck.position.y = 0.03;
  headGroup.add(neck);

  const helmetGeo = new THREE.SphereGeometry(0.31, 20, 16);
  const helmet = new THREE.Mesh(helmetGeo, suitWhiteMat);
  helmet.position.y = 0.28;
  helmet.castShadow = true;
  headGroup.add(helmet);

  // Glossy curved visor facing -Z
  const visorGeo = new THREE.SphereGeometry(0.27, 20, 14, Math.PI * 0.62, Math.PI * 0.76, Math.PI * 0.25, Math.PI * 0.52);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.28, -0.075);
  visor.scale.set(1.06, 0.92, 1.02);
  headGroup.add(visor);

  const earPodGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.65, 12);
  earPodGeo.rotateZ(Math.PI / 2);
  const earPods = new THREE.Mesh(earPodGeo, suitTrimMat);
  earPods.position.set(0, 0.28, 0.02);
  headGroup.add(earPods);

  // Articulated Arms
  const upperArmGeo = new THREE.CylinderGeometry(0.095, 0.085, 0.3, 10);
  upperArmGeo.translate(0, -0.15, 0);
  const foreArmGeo = new THREE.CylinderGeometry(0.085, 0.075, 0.28, 10);
  foreArmGeo.translate(0, -0.14, 0);
  const gloveGeo = new THREE.SphereGeometry(0.085, 10, 8);
  const shoulderGeo = new THREE.SphereGeometry(0.11, 10, 8);

  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.34, 0.43, 0);

    const pad = new THREE.Mesh(shoulderGeo, suitTrimMat);
    shoulder.add(pad);

    const upper = new THREE.Mesh(upperArmGeo, suitWhiteMat);
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.29, 0);
    shoulder.add(elbow);

    const fore = new THREE.Mesh(foreArmGeo, suitWhiteMat);
    fore.castShadow = true;
    elbow.add(fore);

    const glove = new THREE.Mesh(gloveGeo, bootMat);
    glove.position.set(0, -0.29, 0);
    elbow.add(glove);

    torsoGroup.add(shoulder);
    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Composite 3D Handheld Plasma Blaster Rifle held in astronaut's right hand!
  const gunGroup = new THREE.Group();
  // Position in palm of right hand (glove sits at y = -0.29 on elbow)
  gunGroup.position.set(0.02, -0.31, -0.02);
  // Orient rifle barrel forward along -Y of arm when arm rotates forward (+X = 1.45 rad -> points -Z!)
  gunGroup.rotation.x = -Math.PI * 0.5;

  const gunBodyMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.35,
    metalness: 0.72,
  });
  const gunRailMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.82,
  });
  const gunEnergyMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color('#0ea5e9'),
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });

  const receiverGeo = new THREE.BoxGeometry(0.11, 0.14, 0.42);
  const receiver = new THREE.Mesh(receiverGeo, gunBodyMat);
  receiver.position.set(0, 0.05, -0.14);
  gunGroup.add(receiver);

  const gripGeo = new THREE.BoxGeometry(0.075, 0.14, 0.09);
  const grip = new THREE.Mesh(gripGeo, gunBodyMat);
  grip.position.set(0, -0.04, 0.02);
  grip.rotation.x = 0.22;
  gunGroup.add(grip);

  const barrelGeo = new THREE.CylinderGeometry(0.036, 0.046, 0.44, 10);
  barrelGeo.rotateX(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, gunRailMat);
  barrel.position.set(0, 0.08, -0.36);
  gunGroup.add(barrel);

  const coilGeo = new THREE.BoxGeometry(0.125, 0.055, 0.28);
  const coil = new THREE.Mesh(coilGeo, gunEnergyMat);
  coil.position.set(0, 0.085, -0.26);
  gunGroup.add(coil);

  const muzzleRingGeo = new THREE.TorusGeometry(0.048, 0.015, 8, 14);
  const muzzleTip = new THREE.Mesh(muzzleRingGeo, gunEnergyMat);
  muzzleTip.position.set(0, 0.08, -0.58);
  gunGroup.add(muzzleTip);

  rightArm.elbow.add(gunGroup);
  disposables.push(
    gunBodyMat,
    gunRailMat,
    gunEnergyMat,
    receiverGeo,
    gripGeo,
    barrelGeo,
    coilGeo,
    muzzleRingGeo,
  );

  // Articulated Legs (hip at y = 0.74 -> thigh 0.34 -> knee -> shin 0.32 -> boot sole at y = 0)
  const thighGeo = new THREE.CylinderGeometry(0.125, 0.11, 0.34, 10);
  thighGeo.translate(0, -0.17, 0);
  const shinGeo = new THREE.CylinderGeometry(0.11, 0.1, 0.32, 10);
  shinGeo.translate(0, -0.16, 0);
  const bootGeo = new THREE.BoxGeometry(0.2, 0.14, 0.31);

  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.14, 0.74, 0);

    const thigh = new THREE.Mesh(thighGeo, suitWhiteMat);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.32, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(shinGeo, suitWhiteMat);
    shin.castShadow = true;
    knee.add(shin);

    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(0, -0.35, -0.045);
    boot.castShadow = true;
    knee.add(boot);

    bodyPivot.add(hip);
    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Soft Radial Contact Shadow Disc beneath character
  const shadowTex = createContactShadowTexture();
  const shadowGeo = new THREE.CircleGeometry(0.62, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.42,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  disposables.push(
    pelvisGeo,
    beltGeo,
    chestGeo,
    panelGeo,
    panelDotGeo,
    packGeo,
    packCoreRingGeo,
    packCoreGeo,
    canisterGeo,
    antennaGeo,
    neckGeo,
    helmetGeo,
    visorGeo,
    earPodGeo,
    upperArmGeo,
    foreArmGeo,
    gloveGeo,
    shoulderGeo,
    thighGeo,
    shinGeo,
    bootGeo,
    shadowTex,
    shadowGeo,
    shadowMat,
  );

  let blendMove = 0;

  const getMuzzleWorldPosition = (out: THREE.Vector3): THREE.Vector3 => {
    root.updateMatrixWorld(true);
    return muzzleTip.getWorldPosition(out);
  };

  const updateAnimation = (
    player: PlayerPhysicsState,
    elapsed: number,
    dt: number,
    groundY: number,
    combatPose?: AstronautCombatPose,
  ) => {
    const aiming = (combatPose?.aimTimer ?? 0) > 0;
    const recoil = combatPose?.recoil ?? 0;
    const evaSpacewalk = combatPose?.evaSpacewalk ?? false;

    root.position.set(player.x, player.y, player.z);
    bodyPivot.rotation.y = player.yaw;

    // Contact shadow stays pinned on ground below player (hidden in outer-space EVA!)
    contactShadow.visible = !evaSpacewalk;
    if (!evaSpacewalk) {
      const altitude = Math.max(0, player.y - groundY);
      contactShadow.position.y = -altitude + 0.025;
      const shadowScale = Math.max(0.45, 1 - altitude * 0.14);
      contactShadow.scale.setScalar(shadowScale);
      (contactShadow.material as THREE.MeshBasicMaterial).opacity =
        (isSoftwareGl ? 0.55 : 0.42) * shadowScale;
    }

    // Squash & stretch on jump takeoff / landing
    const stretch = evaSpacewalk ? 0 : player.jumpStretch * 0.14 - player.landSquash * 0.18;
    const scaleY = 1 + stretch;
    const scaleXZ = 1 - stretch * 0.55;
    bodyPivot.scale.set(scaleXZ, scaleY, scaleXZ);

    // Distance-synced gait cycle so feet never skate
    const targetMoveBlend = player.grounded && !evaSpacewalk ? Math.min(1, player.speed / 6.5) : 0;
    blendMove = THREE.MathUtils.damp(blendMove, targetMoveBlend, 12, dt);

    const stridePhase = player.distanceTraveled * 2.15;
    const sprintBoost = player.sprinting ? 1.25 : 1.0;

    if (evaSpacewalk) {
      // Zero-G EVA Spacewalk hovering & thrusting animation
      const floatBob = Math.sin(elapsed * 2.4) * 0.08;
      torsoGroup.position.y = 0.88 + floatBob;
      torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, 0.24, 8, dt);
      torsoGroup.rotation.y = THREE.MathUtils.damp(torsoGroup.rotation.y, 0, 8, dt);

      leftLeg.hip.rotation.x = Math.sin(elapsed * 3.1) * 0.24 - 0.15;
      rightLeg.hip.rotation.x = -Math.sin(elapsed * 3.1) * 0.24 - 0.15;
      leftLeg.knee.rotation.x = -0.35;
      rightLeg.knee.rotation.x = -0.28;

      leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, 0.42, 8, dt);
      leftArm.shoulder.rotation.z = THREE.MathUtils.damp(leftArm.shoulder.rotation.z, -0.38, 8, dt);
      leftArm.elbow.rotation.x = 0.45;
    } else if (!player.grounded) {
      // Mid-air astronaut pose
      const airPitch = THREE.MathUtils.clamp(-player.vy * 0.025, -0.25, 0.25);
      torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, airPitch + 0.12, 10, dt);
      leftLeg.hip.rotation.x = THREE.MathUtils.damp(leftLeg.hip.rotation.x, 0.42, 10, dt);
      leftLeg.knee.rotation.x = THREE.MathUtils.damp(leftLeg.knee.rotation.x, -0.58, 10, dt);
      rightLeg.hip.rotation.x = THREE.MathUtils.damp(rightLeg.hip.rotation.x, -0.22, 10, dt);
      rightLeg.knee.rotation.x = THREE.MathUtils.damp(rightLeg.knee.rotation.x, -0.28, 10, dt);

      leftArm.shoulder.rotation.x = THREE.MathUtils.damp(leftArm.shoulder.rotation.x, 0.75, 10, dt);
      leftArm.shoulder.rotation.z = THREE.MathUtils.damp(leftArm.shoulder.rotation.z, -0.35, 10, dt);
      leftArm.elbow.rotation.x = THREE.MathUtils.damp(leftArm.elbow.rotation.x, 0.45, 10, dt);
    } else {
      // Walk / Run / Idle blend
      const legSwing = Math.sin(stridePhase) * 0.68 * sprintBoost * blendMove;
      const armSwing = Math.sin(stridePhase) * 0.58 * sprintBoost * blendMove;
      const bob = Math.abs(Math.cos(stridePhase)) * 0.07 * blendMove;
      const idleBreath = Math.sin(elapsed * 2.2) * 0.015 * (1 - blendMove);

      torsoGroup.position.y = 0.88 + bob + idleBreath;
      torsoGroup.rotation.x = THREE.MathUtils.damp(
        torsoGroup.rotation.x,
        (player.sprinting ? 0.24 : 0.11) * blendMove,
        12,
        dt,
      );
      torsoGroup.rotation.y = Math.sin(stridePhase) * 0.09 * blendMove;

      leftLeg.hip.rotation.x = legSwing;
      rightLeg.hip.rotation.x = -legSwing;
      leftLeg.knee.rotation.x = Math.min(0, -Math.cos(stridePhase) * 0.65 - 0.18) * blendMove;
      rightLeg.knee.rotation.x = Math.min(0, Math.cos(stridePhase) * 0.65 - 0.18) * blendMove;

      leftArm.shoulder.rotation.x = -armSwing;
      leftArm.shoulder.rotation.z = THREE.MathUtils.damp(leftArm.shoulder.rotation.z, -0.1, 10, dt);
      leftArm.elbow.rotation.x = 0.25 + Math.max(0, armSwing * 0.5);
    }

    // Right Arm holds the Blaster Rifle at ready or raised into aiming pose with crisp recoil
    if (aiming || evaSpacewalk) {
      const targetShoulderX = (aiming ? 1.42 : 0.95) - recoil * 0.32;
      const targetElbowX = aiming ? 0.12 + recoil * 0.25 : 0.45;
      rightArm.shoulder.rotation.x = THREE.MathUtils.damp(
        rightArm.shoulder.rotation.x,
        targetShoulderX,
        18,
        dt,
      );
      rightArm.shoulder.rotation.z = THREE.MathUtils.damp(rightArm.shoulder.rotation.z, 0.04, 12, dt);
      rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, targetElbowX, 18, dt);
      gunEnergyMat.emissiveIntensity = aiming ? 3.8 : 2.2;
    } else if (!player.grounded) {
      rightArm.shoulder.rotation.x = THREE.MathUtils.damp(rightArm.shoulder.rotation.x, 0.65, 10, dt);
      rightArm.shoulder.rotation.z = THREE.MathUtils.damp(rightArm.shoulder.rotation.z, 0.25, 10, dt);
      rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, 0.55, 10, dt);
      gunEnergyMat.emissiveIntensity = 2.0;
    } else {
      const armSwing = Math.sin(stridePhase) * 0.42 * sprintBoost * blendMove;
      rightArm.shoulder.rotation.x = THREE.MathUtils.damp(
        rightArm.shoulder.rotation.x,
        0.48 + armSwing * 0.35,
        12,
        dt,
      );
      rightArm.shoulder.rotation.z = THREE.MathUtils.damp(rightArm.shoulder.rotation.z, 0.08, 10, dt);
      rightArm.elbow.rotation.x = THREE.MathUtils.damp(rightArm.elbow.rotation.x, 0.68, 12, dt);
      gunEnergyMat.emissiveIntensity = 1.8;
    }

    // Subtle helmet gaze & jetpack core pulse
    headGroup.rotation.y = Math.sin(elapsed * 0.9) * 0.06 * (1 - blendMove);
    coreGlowMat.emissiveIntensity = evaSpacewalk
      ? 3.1 + Math.sin(elapsed * 16) * 0.5
      : player.sprinting
        ? 2.4 + Math.sin(elapsed * 14) * 0.4
        : 1.3 + Math.sin(elapsed * 3) * 0.2;
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    root,
    bodyPivot,
    contactShadow,
    getMuzzleWorldPosition,
    updateAnimation,
    dispose,
  };
}
