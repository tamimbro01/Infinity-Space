import * as THREE from 'three';
import {
  LAUNCHPAD_DECK_HEIGHT,
  LAUNCHPAD_DECK_RADIUS,
  LAUNCHPAD_POS,
  groundHeightAt,
} from './terrainMath';
import { createMetalDeckTexture } from './textures';
import type { CameraViewMode, RocketInteractionState, RocketPhysicsState } from './types';

export interface RocketComplexHandles {
  root: THREE.Group;
  rocketGroup: THREE.Group;
  hatchTargetWorld: THREE.Vector3;
  cockpitCameraLocalPos: THREE.Vector3;
  cockpitCameraLocalLook: THREE.Vector3;
  proximityRing: THREE.Mesh;
  padRimMat: THREE.MeshStandardMaterial;
  thrusterGlowMat: THREE.MeshStandardMaterial;
  hatchMat: THREE.MeshStandardMaterial;
  setCockpitViewActive: (active: boolean) => void;
  setPadFloatingOrigin: (ox: number, oy: number, oz: number) => void;
  shiftExhaustPools: (dx: number, dy: number, dz: number) => void;
  update: (
    elapsed: number,
    dt: number,
    interactionState: RocketInteractionState,
    playerDist: number,
    rocketState: RocketPhysicsState,
  ) => void;
  dispose: () => void;
}

interface ExhaustParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
}

const _steamDummy = new THREE.Object3D();
const _smokeDummy = new THREE.Object3D();
const _fireDummy = new THREE.Object3D();
const _nozzleWorld = new THREE.Vector3();
const _nozzleDir = new THREE.Vector3();
const _rocketQuat = new THREE.Quaternion();

export function buildRocketLaunchpadComplex(
  isSoftwareGl: boolean,
  maxAnisotropy: number,
): RocketComplexHandles {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  const padY = groundHeightAt(LAUNCHPAD_POS.x, LAUNCHPAD_POS.z);
  const padGroup = new THREE.Group();
  padGroup.position.set(LAUNCHPAD_POS.x, padY, LAUNCHPAD_POS.z);
  root.add(padGroup);

  const deckTex = createMetalDeckTexture(maxAnisotropy);
  disposables.push(deckTex);

  // Materials with calibrated PBR contrast
  const padBaseMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.72,
    metalness: 0.35,
  });
  const padDeckMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    color: 0xffffff,
    roughness: 0.52,
    metalness: 0.48,
  });
  const padRimMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: new THREE.Color('#0ea5e9'),
    emissiveIntensity: 1.25,
    roughness: 0.2,
    metalness: 0.1,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.78,
  });
  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.48,
    metalness: 0.25,
  });
  disposables.push(padBaseMat, padDeckMat, padRimMat, darkMetalMat, hazardYellowMat);

  // 1. Launchpad Base Tier & Walkable Deck
  const padBaseGeo = new THREE.CylinderGeometry(
    LAUNCHPAD_DECK_RADIUS + 0.3,
    LAUNCHPAD_DECK_RADIUS + 2.4,
    LAUNCHPAD_DECK_HEIGHT,
    12,
  );
  const padBase = new THREE.Mesh(padBaseGeo, padBaseMat);
  padBase.position.y = LAUNCHPAD_DECK_HEIGHT * 0.5;
  padBase.receiveShadow = true;
  padBase.castShadow = true;
  padGroup.add(padBase);

  const padTopGeo = new THREE.CylinderGeometry(
    LAUNCHPAD_DECK_RADIUS - 0.15,
    LAUNCHPAD_DECK_RADIUS,
    0.16,
    24,
  );
  const padTop = new THREE.Mesh(padTopGeo, padDeckMat);
  padTop.position.y = LAUNCHPAD_DECK_HEIGHT - 0.04;
  padTop.receiveShadow = true;
  padGroup.add(padTop);

  // Glowing Cyan Rim Ring around launchpad
  const padRimGeo = new THREE.TorusGeometry(LAUNCHPAD_DECK_RADIUS - 0.05, 0.14, 10, 48);
  padRimGeo.rotateX(Math.PI / 2);
  const padRim = new THREE.Mesh(padRimGeo, padRimMat);
  padRim.position.y = LAUNCHPAD_DECK_HEIGHT + 0.04;
  padGroup.add(padRim);

  // Walkable Entry Ramp facing +Z toward player spawn
  const rampGeo = new THREE.BoxGeometry(4.8, 0.28, 3.6);
  const rampMesh = new THREE.Mesh(rampGeo, padDeckMat);
  rampMesh.position.set(0, LAUNCHPAD_DECK_HEIGHT * 0.45, LAUNCHPAD_DECK_RADIUS + 1.05);
  rampMesh.rotation.x = 0.25;
  rampMesh.receiveShadow = true;
  rampMesh.castShadow = true;
  padGroup.add(rampMesh);

  // Ramp side neon guide rails
  const railGeo = new THREE.BoxGeometry(0.18, 0.22, 3.5);
  const leftRail = new THREE.Mesh(railGeo, padRimMat);
  leftRail.position.set(-2.35, LAUNCHPAD_DECK_HEIGHT * 0.56, LAUNCHPAD_DECK_RADIUS + 1.05);
  leftRail.rotation.x = 0.25;
  padGroup.add(leftRail);
  const rightRail = new THREE.Mesh(railGeo, padRimMat);
  rightRail.position.set(2.35, LAUNCHPAD_DECK_HEIGHT * 0.56, LAUNCHPAD_DECK_RADIUS + 1.05);
  rightRail.rotation.x = 0.25;
  padGroup.add(rightRail);

  // Central Blast Deflector Ring
  const deflectorGeo = new THREE.CylinderGeometry(2.6, 3.1, 0.22, 16);
  const deflector = new THREE.Mesh(deflectorGeo, darkMetalMat);
  deflector.position.y = LAUNCHPAD_DECK_HEIGHT + 0.09;
  deflector.receiveShadow = true;
  padGroup.add(deflector);

  // Diegetic Proximity Interaction Ring on front deck
  const proxGeo = new THREE.RingGeometry(1.55, 1.85, 32);
  proxGeo.rotateX(-Math.PI / 2);
  const proxMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const proximityRing = new THREE.Mesh(proxGeo, proxMat);
  proximityRing.position.set(0, LAUNCHPAD_DECK_HEIGHT + 0.08, 4.1);
  padGroup.add(proximityRing);

  disposables.push(padBaseGeo, padTopGeo, padRimGeo, rampGeo, railGeo, deflectorGeo, proxGeo, proxMat);

  // 2. Gantry Launch Tower & Ground Fuel Unit
  const gantryGroup = new THREE.Group();
  gantryGroup.position.set(-5.1, LAUNCHPAD_DECK_HEIGHT, -2.6);

  const towerBaseGeo = new THREE.BoxGeometry(2.4, 1.2, 2.4);
  const towerBase = new THREE.Mesh(towerBaseGeo, hazardYellowMat);
  towerBase.position.y = 0.6;
  towerBase.castShadow = true;
  towerBase.receiveShadow = true;
  gantryGroup.add(towerBase);

  const colGeo = new THREE.BoxGeometry(0.24, 10.6, 0.24);
  const colOffsets: Array<[number, number]> = [
    [-0.85, -0.85],
    [0.85, -0.85],
    [-0.85, 0.85],
    [0.85, 0.85],
  ];
  for (const [cx, cz] of colOffsets) {
    const col = new THREE.Mesh(colGeo, darkMetalMat);
    col.position.set(cx, 6.5, cz);
    col.castShadow = true;
    gantryGroup.add(col);
  }

  const braceGeo = new THREE.BoxGeometry(1.9, 0.18, 1.9);
  for (let tier = 0; tier < 5; tier++) {
    const brace = new THREE.Mesh(braceGeo, darkMetalMat);
    brace.position.y = 2.4 + tier * 2.1;
    gantryGroup.add(brace);
  }

  // Retractable Umbilical Fuel Arm pivoted at the tower
  const umbilicalPivot = new THREE.Group();
  umbilicalPivot.position.set(0.85, 6.8, 0.45);
  const armGeo = new THREE.BoxGeometry(3.8, 0.36, 0.45);
  armGeo.translate(1.85, 0, 0);
  const arm = new THREE.Mesh(armGeo, hazardYellowMat);
  arm.castShadow = true;
  umbilicalPivot.add(arm);
  umbilicalPivot.rotation.y = -0.35;
  gantryGroup.add(umbilicalPivot);

  const beaconGeo = new THREE.SphereGeometry(0.32, 12, 10);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: new THREE.Color('#f43f5e'),
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0, 12.1, 0);
  gantryGroup.add(beacon);

  padGroup.add(gantryGroup);

  // Ground Fuel Power Station on right side of pad
  const powerGroup = new THREE.Group();
  powerGroup.position.set(5.6, LAUNCHPAD_DECK_HEIGHT, -2.8);
  const pBoxGeo = new THREE.BoxGeometry(1.8, 2.2, 1.6);
  const pBox = new THREE.Mesh(pBoxGeo, darkMetalMat);
  pBox.position.y = 1.1;
  pBox.castShadow = true;
  powerGroup.add(pBox);

  const pTrimGeo = new THREE.BoxGeometry(1.86, 0.35, 1.66);
  const pTrim = new THREE.Mesh(pTrimGeo, hazardYellowMat);
  pTrim.position.y = 1.85;
  powerGroup.add(pTrim);

  const pCoreGeo = new THREE.CylinderGeometry(0.32, 0.32, 1.2, 12);
  const pCore = new THREE.Mesh(pCoreGeo, padRimMat);
  pCore.position.set(0, 1.0, 0.72);
  powerGroup.add(pCore);
  padGroup.add(powerGroup);

  disposables.push(
    towerBaseGeo,
    colGeo,
    braceGeo,
    armGeo,
    beaconGeo,
    beaconMat,
    pBoxGeo,
    pTrimGeo,
    pCoreGeo,
  );

  // 3. Hero Futuristic Rocket (lives at world coordinates so it can fly freely!)
  const rocketGroup = new THREE.Group();
  rocketGroup.position.set(LAUNCHPAD_POS.x, padY + LAUNCHPAD_DECK_HEIGHT + 0.92, LAUNCHPAD_POS.z);

  // White Ceramic-Composite Fuselage Profile (LatheGeometry)
  const hullProfile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(1.42, 0.15),
    new THREE.Vector2(1.75, 1.4),
    new THREE.Vector2(1.82, 3.2),
    new THREE.Vector2(1.64, 5.2),
    new THREE.Vector2(1.18, 6.8),
    new THREE.Vector2(0.56, 8.1),
    new THREE.Vector2(0.01, 8.85),
  ];
  const hullGeo = new THREE.LatheGeometry(hullProfile, 28);
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.24,
    metalness: 0.12,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
  });
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  rocketGroup.add(hullMesh);

  // Crimson Nose Cone Cap
  const noseProfile = [
    new THREE.Vector2(1.16, 6.85),
    new THREE.Vector2(0.56, 8.1),
    new THREE.Vector2(0.01, 8.88),
  ];
  const noseGeo = new THREE.LatheGeometry(noseProfile, 28);
  const noseMat = new THREE.MeshPhysicalMaterial({
    color: 0xef4444,
    roughness: 0.28,
    metalness: 0.15,
    clearcoat: 0.6,
  });
  const noseMesh = new THREE.Mesh(noseGeo, noseMat);
  noseMesh.scale.set(1.015, 1.0, 1.015);
  noseMesh.castShadow = true;
  rocketGroup.add(noseMesh);

  // Amber Collar Ring below nose cone
  const collarGeo = new THREE.TorusGeometry(1.18, 0.11, 10, 32);
  collarGeo.rotateX(Math.PI / 2);
  const collarMesh = new THREE.Mesh(collarGeo, hazardYellowMat);
  collarMesh.position.y = 6.82;
  rocketGroup.add(collarMesh);

  // 4 Swept Aerodynamic Tail Fins
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(1.7, -0.35);
  finShape.lineTo(1.45, 1.15);
  finShape.lineTo(0.0, 3.15);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  finGeo.translate(0, 0, -0.09);

  const finMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.32,
    metalness: 0.22,
  });

  for (let i = 0; i < 4; i++) {
    const finWrap = new THREE.Group();
    finWrap.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;

    const finMesh = new THREE.Mesh(finGeo, finMat);
    finMesh.position.set(1.42, 0.72, 0);
    finMesh.castShadow = true;
    finMesh.receiveShadow = true;
    finWrap.add(finMesh);

    const podGeo = new THREE.CylinderGeometry(0.16, 0.22, 0.85, 10);
    const podMesh = new THREE.Mesh(podGeo, darkMetalMat);
    podMesh.position.set(2.92, 0.25, 0);
    finWrap.add(podMesh);

    const podTipGeo = new THREE.SphereGeometry(0.16, 10, 8);
    const podTip = new THREE.Mesh(podTipGeo, padRimMat);
    podTip.position.set(2.92, -0.18, 0);
    finWrap.add(podTip);

    disposables.push(podGeo, podTipGeo);
    rocketGroup.add(finWrap);
  }

  // Main Thruster Bell & Glowing Ion Nozzle Core
  const bellGeo = new THREE.CylinderGeometry(0.92, 1.35, 1.1, 24, 1, true);
  const bellMesh = new THREE.Mesh(bellGeo, darkMetalMat);
  bellMesh.position.y = -0.35;
  bellMesh.castShadow = true;
  rocketGroup.add(bellMesh);

  const thrusterGlowGeo = new THREE.CylinderGeometry(0.84, 1.1, 0.4, 20);
  const thrusterGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color('#0ea5e9'),
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const thrusterGlow = new THREE.Mesh(thrusterGlowGeo, thrusterGlowMat);
  thrusterGlow.position.y = -0.52;
  rocketGroup.add(thrusterGlow);

  // Atmospheric Entry Plasma Heat-Shield Envelope
  const entryShieldGeo = new THREE.ConeGeometry(2.95, 7.2, 24, 1, true);
  entryShieldGeo.rotateX(Math.PI);
  const entryShieldMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const entryShieldMesh = new THREE.Mesh(entryShieldGeo, entryShieldMat);
  entryShieldMesh.position.y = 2.6;
  entryShieldMesh.visible = false;
  rocketGroup.add(entryShieldMesh);

  // Roaring Rocket Exhaust Flame Plume (outer orange + inner cyan-white core)
  const outerFlameGeo = new THREE.ConeGeometry(1.18, 5.2, 18, 1, true);
  outerFlameGeo.rotateX(Math.PI); // tip pointing downward (-Y)
  outerFlameGeo.translate(0, -2.6, 0);
  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outerFlameMesh = new THREE.Mesh(outerFlameGeo, outerFlameMat);
  outerFlameMesh.position.y = -0.78;
  outerFlameMesh.visible = false;
  rocketGroup.add(outerFlameMesh);

  const innerFlameGeo = new THREE.ConeGeometry(0.66, 3.6, 16);
  innerFlameGeo.rotateX(Math.PI);
  innerFlameGeo.translate(0, -1.8, 0);
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const innerFlameMesh = new THREE.Mesh(innerFlameGeo, innerFlameMat);
  innerFlameMesh.position.y = -0.78;
  innerFlameMesh.visible = false;
  rocketGroup.add(innerFlameMesh);

  // Dynamic Engine Ignition PointLight beneath thruster
  const engineLight = new THREE.PointLight('#fb923c', 0, 32, 1.6);
  engineLight.position.set(0, -1.5, 0);
  rocketGroup.add(engineLight);

  // Cockpit Circular Porthole Window (front +Z side)
  const frameGeo = new THREE.TorusGeometry(0.68, 0.11, 12, 28);
  const frameMesh = new THREE.Mesh(frameGeo, darkMetalMat);
  frameMesh.position.set(0, 4.9, 1.66);
  frameMesh.rotation.x = -0.14;
  rocketGroup.add(frameMesh);

  const glassGeo = new THREE.SphereGeometry(0.64, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
  glassGeo.rotateX(Math.PI / 2);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color('#0284c7'),
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 0.92,
  });
  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.position.set(0, 4.9, 1.56);
  glassMesh.rotation.x = -0.14;
  rocketGroup.add(glassMesh);

  // Boarding Airlock Hatch Door on front (+Z) lower hull
  const hatchFrameGeo = new THREE.BoxGeometry(1.16, 1.85, 0.26);
  const hatchFrame = new THREE.Mesh(hatchFrameGeo, darkMetalMat);
  hatchFrame.position.set(0, 1.85, 1.72);
  rocketGroup.add(hatchFrame);

  const hatchDoorGeo = new THREE.BoxGeometry(0.92, 1.58, 0.22);
  const hatchMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: new THREE.Color('#0284c7'),
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.65,
  });
  const hatchDoor = new THREE.Mesh(hatchDoorGeo, hatchMat);
  hatchDoor.position.set(0, 1.85, 1.77);
  rocketGroup.add(hatchDoor);

  // 4. Detailed 3D Rocket Cockpit Interior (visible in Cockpit view!)
  const cockpitGroup = new THREE.Group();
  cockpitGroup.position.set(0, 4.92, 1.25);
  cockpitGroup.visible = false;
  rocketGroup.add(cockpitGroup);

  const cockpitShellMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.55,
    metalness: 0.6,
  });
  const consoleGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color('#0ea5e9'),
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const amberIndicatorMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });
  const emeraldIndicatorMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: new THREE.Color('#10b981'),
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });

  // Main Sloped Cockpit Dashboard Cowling
  const dashGeo = new THREE.BoxGeometry(1.42, 0.36, 0.6);
  const dashMesh = new THREE.Mesh(dashGeo, cockpitShellMat);
  dashMesh.position.set(0, -0.14, 0.34);
  dashMesh.rotation.x = -0.28;
  cockpitGroup.add(dashMesh);

  // Left & Right Side Canopy Struts framing forward viewport
  const strutGeo = new THREE.BoxGeometry(0.08, 1.15, 0.08);
  const leftStrut = new THREE.Mesh(strutGeo, darkMetalMat);
  leftStrut.position.set(-0.62, 0.38, 0.36);
  leftStrut.rotation.set(-0.42, 0, -0.18);
  cockpitGroup.add(leftStrut);

  const rightStrut = new THREE.Mesh(strutGeo, darkMetalMat);
  rightStrut.position.set(0.62, 0.38, 0.36);
  rightStrut.rotation.set(-0.42, 0, 0.18);
  cockpitGroup.add(rightStrut);

  const topArchGeo = new THREE.TorusGeometry(0.64, 0.055, 8, 20, Math.PI);
  const topArch = new THREE.Mesh(topArchGeo, darkMetalMat);
  topArch.position.set(0, 0.56, 0.25);
  topArch.rotation.x = -0.4;
  cockpitGroup.add(topArch);

  // Center Glowing Nav Screen & Holographic Attitude Orb
  const screenGeo = new THREE.BoxGeometry(0.44, 0.22, 0.04);
  const centerScreen = new THREE.Mesh(screenGeo, consoleGlowMat);
  centerScreen.position.set(0, 0.04, 0.24);
  centerScreen.rotation.x = -0.45;
  cockpitGroup.add(centerScreen);

  const holoOrbGeo = new THREE.OctahedronGeometry(0.075, 1);
  const holoOrb = new THREE.Mesh(holoOrbGeo, consoleGlowMat);
  holoOrb.position.set(0, 0.18, 0.28);
  cockpitGroup.add(holoOrb);

  // Fuel & Engine LED Indicator Strips on Dashboard
  const ledBarGeo = new THREE.BoxGeometry(0.24, 0.05, 0.04);
  const fuelLedMesh = new THREE.Mesh(ledBarGeo, emeraldIndicatorMat);
  fuelLedMesh.position.set(-0.38, 0.05, 0.22);
  fuelLedMesh.rotation.x = -0.45;
  cockpitGroup.add(fuelLedMesh);

  const engineLedMesh = new THREE.Mesh(ledBarGeo, amberIndicatorMat);
  engineLedMesh.position.set(0.38, 0.05, 0.22);
  engineLedMesh.rotation.x = -0.45;
  cockpitGroup.add(engineLedMesh);

  // Functional Animated Pilot Control Yoke (tilts with pitch/roll/yaw input)
  const yokePivot = new THREE.Group();
  yokePivot.position.set(0, -0.04, 0.08);
  const yokeStemGeo = new THREE.CylinderGeometry(0.032, 0.04, 0.24, 10);
  const yokeStem = new THREE.Mesh(yokeStemGeo, darkMetalMat);
  yokeStem.position.y = 0.09;
  yokePivot.add(yokeStem);

  const yokeBarGeo = new THREE.BoxGeometry(0.36, 0.045, 0.05);
  const yokeBar = new THREE.Mesh(yokeBarGeo, darkMetalMat);
  yokeBar.position.y = 0.2;
  yokePivot.add(yokeBar);

  const gripGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8);
  const leftGrip = new THREE.Mesh(gripGeo, hazardYellowMat);
  leftGrip.position.set(-0.17, 0.24, 0);
  yokePivot.add(leftGrip);
  const rightGrip = new THREE.Mesh(gripGeo, hazardYellowMat);
  rightGrip.position.set(0.17, 0.24, 0);
  yokePivot.add(rightGrip);
  cockpitGroup.add(yokePivot);

  // Functional Animated Throttle Lever (slides forward with active throttle)
  const throttleBaseGeo = new THREE.BoxGeometry(0.11, 0.08, 0.22);
  const throttleBase = new THREE.Mesh(throttleBaseGeo, darkMetalMat);
  throttleBase.position.set(-0.38, -0.02, 0.04);
  cockpitGroup.add(throttleBase);

  const throttleLeverPivot = new THREE.Group();
  throttleLeverPivot.position.set(-0.38, 0.0, 0.04);
  const leverArmGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.15, 8);
  leverArmGeo.translate(0, 0.075, 0);
  const leverArm = new THREE.Mesh(leverArmGeo, darkMetalMat);
  throttleLeverPivot.add(leverArm);
  const leverHandleGeo = new THREE.BoxGeometry(0.085, 0.038, 0.05);
  const leverHandle = new THREE.Mesh(leverHandleGeo, finMat);
  leverHandle.position.y = 0.15;
  throttleLeverPivot.add(leverHandle);
  cockpitGroup.add(throttleLeverPivot);

  disposables.push(
    cockpitShellMat,
    consoleGlowMat,
    amberIndicatorMat,
    emeraldIndicatorMat,
    dashGeo,
    strutGeo,
    topArchGeo,
    screenGeo,
    holoOrbGeo,
    ledBarGeo,
    yokeStemGeo,
    yokeBarGeo,
    gripGeo,
    throttleBaseGeo,
    leverArmGeo,
    leverHandleGeo,
  );

  root.add(rocketGroup);

  // 5. Pooled Pre-Flight Cryo Steam Particles on Launchpad (InstancedMesh)
  const steamCount = 24;
  const steamGeo = new THREE.SphereGeometry(0.28, 7, 6);
  const steamMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.9,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  const steamInst = new THREE.InstancedMesh(steamGeo, steamMat, steamCount);
  steamInst.frustumCulled = false;
  padGroup.add(steamInst);

  // 6. Pooled World-Space Rocket Launch Smoke & Fire Exhaust Particles
  const smokeCount = 56;
  const smokeGeo = new THREE.SphereGeometry(0.55, 8, 6);
  const smokeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const smokeInst = new THREE.InstancedMesh(smokeGeo, smokeMat, smokeCount);
  smokeInst.frustumCulled = false;
  root.add(smokeInst);

  const fireCount = 36;
  const fireGeo = new THREE.OctahedronGeometry(0.42, 0);
  const fireMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const fireInst = new THREE.InstancedMesh(fireGeo, fireMat, fireCount);
  fireInst.frustumCulled = false;
  root.add(fireInst);

  const smokePool: ExhaustParticle[] = Array.from({ length: smokeCount }, () => ({
    active: false,
    x: 0,
    y: -100,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 1.4,
    size: 1,
  }));
  const firePool: ExhaustParticle[] = Array.from({ length: fireCount }, () => ({
    active: false,
    x: 0,
    y: -100,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0.45,
    size: 1,
  }));
  let smokeCursor = 0;
  let fireCursor = 0;
  let emitAccum = 0;

  disposables.push(
    hullGeo,
    hullMat,
    noseGeo,
    noseMat,
    collarGeo,
    finGeo,
    finMat,
    bellGeo,
    thrusterGlowGeo,
    thrusterGlowMat,
    outerFlameGeo,
    outerFlameMat,
    innerFlameGeo,
    innerFlameMat,
    frameGeo,
    glassGeo,
    glassMat,
    hatchFrameGeo,
    hatchDoorGeo,
    hatchMat,
    steamGeo,
    steamMat,
    smokeGeo,
    smokeMat,
    fireGeo,
    fireMat,
    entryShieldGeo,
    entryShieldMat,
  );

  const hatchTargetWorld = new THREE.Vector3(
    LAUNCHPAD_POS.x,
    padY + LAUNCHPAD_DECK_HEIGHT + 3.4,
    LAUNCHPAD_POS.z + 1.8,
  );

  const cockpitCameraLocalPos = new THREE.Vector3(0, 5.26, 0.72);
  const cockpitCameraLocalLook = new THREE.Vector3(0, 5.14, 2.75);

  const setCockpitViewActive = (active: boolean) => {
    hullMesh.visible = !active;
    noseMesh.visible = !active;
    glassMesh.visible = !active;
    frameMesh.visible = !active;
    cockpitGroup.visible = active;
  };

  const setPadFloatingOrigin = (ox: number, oy: number, oz: number) => {
    padGroup.position.set(LAUNCHPAD_POS.x - ox, padY - oy, LAUNCHPAD_POS.z - oz);
  };

  const shiftExhaustPools = (dx: number, dy: number, dz: number) => {
    for (const p of smokePool) {
      if (p.active) {
        p.x -= dx;
        p.y -= dy;
        p.z -= dz;
      }
    }
    for (const p of firePool) {
      if (p.active) {
        p.x -= dx;
        p.y -= dy;
        p.z -= dz;
      }
    }
  };

  const spawnExhaust = (
    pool: ExhaustParticle[],
    cursorRef: { idx: number },
    wx: number,
    wy: number,
    wz: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    speed: number,
    spread: number,
    maxLife: number,
    size: number,
  ) => {
    const p = pool[cursorRef.idx];
    cursorRef.idx = (cursorRef.idx + 1) % pool.length;
    p.active = true;
    p.x = wx + (Math.random() - 0.5) * 0.4;
    p.y = wy;
    p.z = wz + (Math.random() - 0.5) * 0.4;
    p.vx = dirX * speed + (Math.random() - 0.5) * spread;
    p.vy = dirY * speed + (Math.random() - 0.5) * spread * 0.6;
    p.vz = dirZ * speed + (Math.random() - 0.5) * spread;
    p.life = 0;
    p.maxLife = maxLife;
    p.size = size;
  };

  const update = (
    elapsed: number,
    dt: number,
    interactionState: RocketInteractionState,
    playerDist: number,
    rocketState: RocketPhysicsState,
  ) => {
    // Sync Rocket Group World Transform from Physics State
    _rocketQuat.set(rocketState.qx, rocketState.qy, rocketState.qz, rocketState.qw);
    rocketGroup.quaternion.copy(_rocketQuat);

    const isCountdownShake = rocketState.flightPhase === 'countdown';
    const shakeAmp = isCountdownShake ? 0.035 * rocketState.throttle : 0;
    rocketGroup.position.set(
      rocketState.x + (shakeAmp > 0 ? Math.sin(elapsed * 52) * shakeAmp : 0),
      rocketState.y,
      rocketState.z + (shakeAmp > 0 ? Math.cos(elapsed * 47) * shakeAmp : 0),
    );

    // Update world hatch prompt anchor when rocket is landed
    hatchTargetWorld.set(rocketState.x, rocketState.y + 2.5, rocketState.z + 1.8);

    // Retract gantry umbilical arm during countdown & flight
    const armTargetRot =
      rocketState.flightPhase === 'standby' ? -0.35 : -1.25;
    umbilicalPivot.rotation.y = THREE.MathUtils.damp(
      umbilicalPivot.rotation.y,
      armTargetRot,
      4.5,
      dt,
    );

    const isNear = playerDist <= 9.0 && rocketState.grounded;
    const isBoarded = interactionState === 'boarded' || interactionState === 'boarding';

    // Beacon blink
    beaconMat.emissiveIntensity = 1.0 + Math.sin(elapsed * 4.5) * 0.8;

    // Proximity ring & pad rim pulse
    proximityRing.rotation.z = elapsed * (isNear ? 1.4 : 0.45);
    const ringScale = isNear ? 1.0 + Math.sin(elapsed * 4.0) * 0.08 : 0.92;
    proximityRing.scale.setScalar(ringScale);
    (proximityRing.material as THREE.MeshBasicMaterial).opacity = isBoarded
      ? 0.85
      : isNear
        ? 0.82
        : 0.35;

    padRimMat.emissiveIntensity =
      rocketState.flightPhase === 'countdown' || rocketState.engineActive
        ? 2.6 + Math.sin(elapsed * 10.0) * 0.6
        : isBoarded
          ? 2.0 + Math.sin(elapsed * 5.0) * 0.35
          : isNear
            ? 1.7 + Math.sin(elapsed * 3.5) * 0.3
            : 1.05;

    hatchMat.emissiveIntensity = isBoarded
      ? 1.8
      : isNear
        ? 1.2 + Math.sin(elapsed * 4.0) * 0.35
        : 0.45;

    // Engine Exhaust Flames, Light & Cockpit Controls Animation
    const activeThrust = rocketState.engineActive ? rocketState.throttle : 0;
    thrusterGlowMat.emissiveIntensity =
      activeThrust > 0.02
        ? 2.2 + activeThrust * 3.2 + Math.sin(elapsed * 24) * 0.6
        : isBoarded
          ? 1.8 + Math.sin(elapsed * 6.0) * 0.3
          : 0.85;

    if (activeThrust > 0.03) {
      outerFlameMesh.visible = true;
      innerFlameMesh.visible = true;
      const flicker = 0.88 + Math.sin(elapsed * 38) * 0.14;
      outerFlameMesh.scale.set(
        0.55 + activeThrust * 0.65,
        (0.35 + activeThrust * 1.15) * flicker,
        0.55 + activeThrust * 0.65,
      );
      innerFlameMesh.scale.set(
        0.5 + activeThrust * 0.6,
        (0.3 + activeThrust * 1.1) * flicker,
        0.5 + activeThrust * 0.6,
      );
      engineLight.intensity = 6.0 + activeThrust * 14.0 * flicker;
    } else {
      outerFlameMesh.visible = false;
      innerFlameMesh.visible = false;
      engineLight.intensity = 0;
    }

    // Atmospheric Entry Plasma Heat-Shield Glow
    const heat = rocketState.entryHeat ?? 0;
    if (heat > 0.04) {
      entryShieldMesh.visible = true;
      const pulse = 0.85 + Math.sin(elapsed * 28) * 0.15;
      entryShieldMat.opacity = Math.min(0.68, heat * 0.65 * pulse);
      entryShieldMat.color.setHex(heat > 0.65 ? 0xfacc15 : 0xf97316);
      entryShieldMesh.scale.set(
        0.92 + heat * 0.28 * pulse,
        0.9 + heat * 0.25,
        0.92 + heat * 0.28 * pulse,
      );
      entryShieldMesh.rotation.y = elapsed * 2.4;
      engineLight.color.setHex(0xf97316);
      engineLight.intensity = Math.max(engineLight.intensity, 4.0 + heat * 10.0);
    } else {
      entryShieldMesh.visible = false;
      engineLight.color.setHex(0xff9933);
    }

    // Animate Cockpit Yoke, Throttle, Hologram & LEDs
    if (cockpitGroup.visible) {
      yokePivot.rotation.x = THREE.MathUtils.damp(
        yokePivot.rotation.x,
        rocketState.lastInputPitch * 0.32,
        14,
        dt,
      );
      yokePivot.rotation.z = THREE.MathUtils.damp(
        yokePivot.rotation.z,
        rocketState.lastInputRoll * 0.45 - rocketState.lastInputYaw * 0.2,
        14,
        dt,
      );
      throttleLeverPivot.rotation.x = THREE.MathUtils.damp(
        throttleLeverPivot.rotation.x,
        -0.4 + rocketState.throttle * 0.95,
        12,
        dt,
      );
      holoOrb.rotation.y = elapsed * 1.2;
      holoOrb.rotation.x = rocketState.qx * 1.5;
      fuelLedMesh.scale.x = Math.max(0.05, rocketState.fuel / rocketState.maxFuel);
      engineLedMesh.material = activeThrust > 0.05 ? amberIndicatorMat : consoleGlowMat;
    }

    // Emit World-Space Smoke & Fire Particles when Engine Fires
    if (activeThrust > 0.04) {
      emitAccum += dt * (24 + activeThrust * 42);
      _nozzleWorld.set(0, -0.95, 0).applyQuaternion(_rocketQuat).add(rocketGroup.position);
      _nozzleDir.set(0, -1, 0).applyQuaternion(_rocketQuat).normalize();

      const smokeCursorObj = { idx: smokeCursor };
      const fireCursorObj = { idx: fireCursor };
      while (emitAccum >= 1) {
        emitAccum -= 1;
        const onGroundPad = rocketState.altitude < 6;
        spawnExhaust(
          smokePool,
          smokeCursorObj,
          _nozzleWorld.x,
          _nozzleWorld.y,
          _nozzleWorld.z,
          onGroundPad ? (Math.random() - 0.5) * 1.4 : _nozzleDir.x,
          onGroundPad ? 0.35 : _nozzleDir.y,
          onGroundPad ? (Math.random() - 0.5) * 1.4 : _nozzleDir.z,
          onGroundPad ? 7.5 : 14.0 * activeThrust,
          onGroundPad ? 5.5 : 2.6,
          onGroundPad ? 1.5 : 1.05,
          onGroundPad ? 1.55 : 0.9 + activeThrust * 0.5,
        );
        spawnExhaust(
          firePool,
          fireCursorObj,
          _nozzleWorld.x,
          _nozzleWorld.y,
          _nozzleWorld.z,
          _nozzleDir.x,
          _nozzleDir.y,
          _nozzleDir.z,
          16.0 * activeThrust,
          2.2,
          0.32,
          0.7 + activeThrust * 0.65,
        );
      }
      smokeCursor = smokeCursorObj.idx;
      fireCursor = fireCursorObj.idx;
    }

    // Update Smoke Pool
    for (let i = 0; i < smokePool.length; i++) {
      const p = smokePool[i];
      if (!p.active) {
        _smokeDummy.position.set(0, -200, 0);
        _smokeDummy.scale.setScalar(0.001);
        _smokeDummy.updateMatrix();
        smokeInst.setMatrixAt(i, _smokeDummy.matrix);
        continue;
      }
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= Math.exp(-1.8 * dt);
      p.vz *= Math.exp(-1.8 * dt);
      const s = p.size * (0.5 + t * 1.7) * Math.sin((1 - t * 0.5) * Math.PI * 0.6);
      _smokeDummy.position.set(p.x, p.y, p.z);
      _smokeDummy.scale.setScalar(Math.max(0.01, s));
      _smokeDummy.updateMatrix();
      smokeInst.setMatrixAt(i, _smokeDummy.matrix);
    }
    smokeInst.instanceMatrix.needsUpdate = true;

    // Update Fire Pool
    for (let i = 0; i < firePool.length; i++) {
      const p = firePool[i];
      if (!p.active) {
        _fireDummy.position.set(0, -200, 0);
        _fireDummy.scale.setScalar(0.001);
        _fireDummy.updateMatrix();
        fireInst.setMatrixAt(i, _fireDummy.matrix);
        continue;
      }
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.size * (1 - t);
      _fireDummy.position.set(p.x, p.y, p.z);
      _fireDummy.rotation.set(elapsed * 8 + i, elapsed * 6, 0);
      _fireDummy.scale.setScalar(Math.max(0.01, s));
      _fireDummy.updateMatrix();
      fireInst.setMatrixAt(i, _fireDummy.matrix);
    }
    fireInst.instanceMatrix.needsUpdate = true;

    // Update Launchpad Cryo Steam (only while rocket is near home pad)
    const rocketOnPad =
      Math.hypot(rocketState.gx - LAUNCHPAD_POS.x, rocketState.gz - LAUNCHPAD_POS.z) < 8 &&
      rocketState.gy < 40 &&
      rocketState.altitude < 12;
    steamInst.visible = rocketOnPad;
    if (rocketOnPad) {
      for (let i = 0; i < steamCount; i++) {
        const life = (elapsed * (isBoarded ? 1.35 : 0.65) + i / steamCount) % 1;
        const angle = (i / steamCount) * Math.PI * 2 + elapsed * 0.15;
        const spread = 1.3 + life * (isBoarded ? 4.4 : 2.6);
        const py = LAUNCHPAD_DECK_HEIGHT + 0.35 + life * (isBoarded ? 2.4 : 1.25);
        _steamDummy.position.set(Math.cos(angle) * spread, py, Math.sin(angle) * spread);
        const scale = Math.sin(life * Math.PI) * (isBoarded ? 1.5 : 0.9);
        _steamDummy.scale.setScalar(Math.max(0.01, scale));
        _steamDummy.updateMatrix();
        steamInst.setMatrixAt(i, _steamDummy.matrix);
      }
      steamInst.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    root,
    rocketGroup,
    hatchTargetWorld,
    cockpitCameraLocalPos,
    cockpitCameraLocalLook,
    proximityRing,
    padRimMat,
    thrusterGlowMat,
    hatchMat,
    setCockpitViewActive,
    setPadFloatingOrigin,
    shiftExhaustPools,
    update,
    dispose,
  };
}
