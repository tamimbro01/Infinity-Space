import * as THREE from 'three';
import {
  createGasGiantTexture,
  createNebulaTexture,
  createSandBumpTexture,
  createSpiralGalaxyTexture,
  createTerraPlanetTexture,
} from './textures';
import { groundHeightAt, groundNormalAt } from './terrainMath';
import type { WorldLandmark } from './types';

export interface CrystalNode {
  id: string;
  x: number;
  z: number;
  y: number;
  discovered: boolean;
  group: THREE.Group;
  crystalMat: THREE.MeshStandardMaterial;
  haloMesh: THREE.Mesh;
}

export interface EnvironmentHandles {
  root: THREE.Group;
  skyDome: THREE.Mesh;
  cloudGroups: THREE.Group[];
  planetTerra: THREE.Mesh;
  planetGas: THREE.Group;
  crystalNodes: CrystalNode[];
  setAtmosphereColors: (horizonHex: string, midHex: string) => void;
  update: (elapsed: number, dt: number, spaceMix?: number) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);
const _normal = new THREE.Vector3();
const _quat = new THREE.Quaternion();

export function buildAlienDesertEnvironment(
  landmarks: WorldLandmark[],
  maxAnisotropy: number,
): EnvironmentHandles {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Gradient Sky Dome (Smoothly transitions from vibrant alien desert sky to deep outer space)
  const skyGeo = new THREE.SphereGeometry(1150, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#091b4a') },
      uMidColor: { value: new THREE.Color('#1d6be8') },
      uHorizonColor: { value: new THREE.Color('#8ec5fc') },
      uWarmGlow: { value: new THREE.Color('#fb923c') },
      uSpaceTop: { value: new THREE.Color('#01030a') },
      uSpaceMid: { value: new THREE.Color('#04091a') },
      uSpaceHorizon: { value: new THREE.Color('#0b1530') },
      uSpaceMix: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uWarmGlow;
      uniform vec3 uSpaceTop;
      uniform vec3 uSpaceMid;
      uniform vec3 uSpaceHorizon;
      uniform float uSpaceMix;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, -0.35, 1.0);

        vec3 atmoCol = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.34, h));
        atmoCol = mix(atmoCol, uTopColor, smoothstep(0.32, 0.92, h));
        float horizonBand = exp(-abs(h - 0.02) * 9.0) * 0.28;
        atmoCol = mix(atmoCol, uWarmGlow, horizonBand);

        vec3 spaceCol = mix(uSpaceHorizon, uSpaceMid, smoothstep(-0.2, 0.35, h));
        spaceCol = mix(spaceCol, uSpaceTop, smoothstep(0.35, 0.9, h));

        vec3 col = mix(atmoCol, spaceCol, clamp(uSpaceMix, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyDome);
  disposables.push(skyGeo, skyMat);

  // 2. Full-Sphere Deep Space Starfield (InstancedMesh)
  const starGeo = new THREE.OctahedronGeometry(1.15, 0);
  const starMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    fog: false,
  });
  const starCount = 520;
  const starMesh = new THREE.InstancedMesh(starGeo, starMat, starCount);
  starMesh.frustumCulled = false;
  for (let i = 0; i < starCount; i++) {
    const theta = ((i * 137.508) % 360) * (Math.PI / 180);
    // Cover upper sky + orbital deep space below horizon for spaceflight
    const u = ((i * 31) % 100) / 100;
    const phi = -0.55 + u * 2.05;
    const r = 720 + (i % 7) * 28;
    _dummy.position.set(
      Math.cos(theta) * Math.cos(phi) * r,
      Math.sin(phi) * r,
      Math.sin(theta) * Math.cos(phi) * r,
    );
    const s = 0.55 + (i % 6) * 0.35;
    _dummy.scale.setScalar(s);
    _dummy.updateMatrix();
    starMesh.setMatrixAt(i, _dummy.matrix);
    const tintPalette = [0xffffff, 0xe0f2fe, 0xfef08a, 0xe9d5ff];
    _color.setHex(tintPalette[i % tintPalette.length]);
    starMesh.setColorAt(i, _color);
  }
  starMesh.instanceMatrix.needsUpdate = true;
  if (starMesh.instanceColor) starMesh.instanceColor.needsUpdate = true;
  starMesh.computeBoundingSphere();
  root.add(starMesh);
  disposables.push(starGeo, starMat);

  // 2b. Spiral Galaxies & Cosmic Nebulae (prominent in upper atmosphere & outer space)
  const galaxyTex = createSpiralGalaxyTexture();
  const galaxyGeo = new THREE.PlaneGeometry(240, 240);
  const galaxyMat = new THREE.MeshBasicMaterial({
    map: galaxyTex,
    transparent: true,
    opacity: 0.25,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const galaxyConfigs: Array<[number, number, number, number, number, number]> = [
    [290, 320, -480, 0.45, -0.5, 1.1],
    [-340, 270, 360, -0.35, 0.7, 0.85],
  ];
  galaxyConfigs.forEach(([gx, gy, gz, rx, ry, gs]) => {
    const gMesh = new THREE.Mesh(galaxyGeo, galaxyMat);
    gMesh.position.set(gx, gy, gz);
    gMesh.rotation.set(rx, ry, 0.4);
    gMesh.scale.setScalar(gs);
    gMesh.lookAt(0, 120, 0);
    gMesh.rotateZ(0.45);
    root.add(gMesh);
  });
  disposables.push(galaxyTex, galaxyGeo, galaxyMat);

  const nebulaTexA = createNebulaTexture('#7c3aed', '#06b6d4');
  const nebulaTexB = createNebulaTexture('#db2777', '#38bdf8');
  const nebulaGeo = new THREE.PlaneGeometry(340, 280);
  const nebulaMatA = new THREE.MeshBasicMaterial({
    map: nebulaTexA,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const nebulaMatB = new THREE.MeshBasicMaterial({
    map: nebulaTexB,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const nebulaPlacements: Array<[number, number, number, boolean]> = [
    [-260, 360, -490, true],
    [350, 250, 180, false],
    [40, 440, 480, true],
    [-420, 290, 60, false],
  ];
  nebulaPlacements.forEach(([nx, ny, nz, useA]) => {
    const nm = new THREE.Mesh(nebulaGeo, useA ? nebulaMatA : nebulaMatB);
    nm.position.set(nx, ny, nz);
    nm.lookAt(0, 100, 0);
    root.add(nm);
  });
  disposables.push(nebulaTexA, nebulaTexB, nebulaGeo, nebulaMatA, nebulaMatB);

  // 2c. Orbital Asteroid Field (72 sculpted tumbling space rocks in upper orbit)
  const asteroidCount = 72;
  const asteroidGeo = new THREE.DodecahedronGeometry(2.8, 1);
  const astPos = asteroidGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < astPos.count; i++) {
    const vx = astPos.getX(i);
    const vy = astPos.getY(i);
    const vz = astPos.getZ(i);
    const deform = 1 + 0.28 * Math.sin(vx * 1.9 + vy * 2.3) * Math.cos(vz * 1.7);
    astPos.setXYZ(i, vx * deform, vy * deform * 0.78, vz * deform);
  }
  asteroidGeo.computeVertexNormals();
  const asteroidMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.88,
    metalness: 0.14,
    flatShading: true,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const asteroidInst = new THREE.InstancedMesh(asteroidGeo, asteroidMat, asteroidCount);
  asteroidInst.frustumCulled = false;
  asteroidInst.visible = false;
  const asteroidSeeds = Array.from({ length: asteroidCount }, (_, i) => {
    const angle = (i / asteroidCount) * Math.PI * 2 + (i % 5) * 0.21;
    const radius = 145 + ((i * 41) % 235);
    const alt = 225 + ((i * 29) % 260);
    return {
      x: Math.cos(angle) * radius,
      y: alt,
      z: Math.sin(angle) * radius,
      scale: 0.75 + (i % 6) * 0.55,
      rotSpeedX: 0.15 + (i % 4) * 0.09,
      rotSpeedY: 0.18 + (i % 5) * 0.08,
      phase: i * 0.73,
    };
  });
  for (let i = 0; i < asteroidCount; i++) {
    const a = asteroidSeeds[i];
    _dummy.position.set(a.x, a.y, a.z);
    _dummy.rotation.set(a.phase, a.phase * 1.4, 0);
    _dummy.scale.setScalar(a.scale);
    _dummy.updateMatrix();
    asteroidInst.setMatrixAt(i, _dummy.matrix);
    _color.setHex(i % 3 === 0 ? 0x94a3b8 : i % 3 === 1 ? 0x78716c : 0x64748b);
    asteroidInst.setColorAt(i, _color);
  }
  asteroidInst.instanceMatrix.needsUpdate = true;
  if (asteroidInst.instanceColor) asteroidInst.instanceColor.needsUpdate = true;
  asteroidInst.computeBoundingSphere();
  root.add(asteroidInst);
  disposables.push(asteroidGeo, asteroidMat);

  // 2d. Large Home Desert Planet Curvature + Atmospheric Rim Visible From Space
  const homePlanetGeo = new THREE.SphereGeometry(280, 36, 24);
  const homePlanetMat = new THREE.MeshStandardMaterial({
    color: 0xe06d2c,
    emissive: new THREE.Color('#9a3412'),
    emissiveIntensity: 0.36,
    roughness: 0.82,
    metalness: 0.04,
    fog: false,
  });
  const homePlanet = new THREE.Mesh(homePlanetGeo, homePlanetMat);
  homePlanet.position.set(0, -284.5, 0);
  root.add(homePlanet);

  const homeAtmoGeo = new THREE.SphereGeometry(296, 36, 24);
  const homeAtmoMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.08,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const homeAtmo = new THREE.Mesh(homeAtmoGeo, homeAtmoMat);
  homePlanet.add(homeAtmo);
  disposables.push(homePlanetGeo, homePlanetMat, homeAtmoGeo, homeAtmoMat);

  // 3. Distant Planets & Moons (positioned outside flight envelope while preserving desert vista framing)
  const terraTex = createTerraPlanetTexture(maxAnisotropy);
  const terraGeo = new THREE.SphereGeometry(96, 26, 20);
  const terraMat = new THREE.MeshStandardMaterial({
    map: terraTex,
    roughness: 0.75,
    metalness: 0.05,
    emissive: new THREE.Color('#0c4a6e'),
    emissiveIntensity: 0.35,
    fog: false,
  });
  const planetTerra = new THREE.Mesh(terraGeo, terraMat);
  planetTerra.position.set(-152, 126, -445);
  root.add(planetTerra);

  // Atmospheric rim halo for Terra planet
  const terraRimGeo = new THREE.SphereGeometry(101, 32, 24);
  const terraRimMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.22,
    side: THREE.BackSide,
    fog: false,
  });
  const terraRim = new THREE.Mesh(terraRimGeo, terraRimMat);
  planetTerra.add(terraRim);
  disposables.push(terraTex, terraGeo, terraMat, terraRimGeo, terraRimMat);

  // Ringed Purple Gas Giant
  const planetGas = new THREE.Group();
  planetGas.position.set(164, 152, -455);
  const gasTex = createGasGiantTexture(maxAnisotropy);
  const gasGeo = new THREE.SphereGeometry(60, 24, 18);
  const gasMat = new THREE.MeshStandardMaterial({
    map: gasTex,
    roughness: 0.65,
    metalness: 0.05,
    emissive: new THREE.Color('#581c87'),
    emissiveIntensity: 0.42,
    fog: false,
  });
  const gasBody = new THREE.Mesh(gasGeo, gasMat);
  planetGas.add(gasBody);

  const ringGeo = new THREE.RingGeometry(74, 114, 48);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xd8b4fe,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.48,
    fog: false,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = Math.PI * 0.42;
  ringMesh.rotation.y = 0.32;
  planetGas.add(ringMesh);
  root.add(planetGas);
  disposables.push(gasTex, gasGeo, gasMat, ringGeo, ringMat);

  // Two smaller cratered moons
  const moonGeo = new THREE.SphereGeometry(20, 20, 16);
  const moonMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.88,
    metalness: 0.04,
    emissive: new THREE.Color('#334155'),
    emissiveIntensity: 0.25,
    fog: false,
  });
  const moon1 = new THREE.Mesh(moonGeo, moonMat);
  moon1.position.set(46, 178, -485);
  root.add(moon1);

  const moon2 = new THREE.Mesh(moonGeo, moonMat);
  moon2.scale.setScalar(0.6);
  moon2.position.set(-315, 195, -260);
  root.add(moon2);
  disposables.push(moonGeo, moonMat);

  // 4. Stylized Puffy Alien Clouds (composite 3-5 sphere clusters drifting gently)
  const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
    emissive: new THREE.Color('#dbeafe'),
    emissiveIntensity: 0.25,
    fog: true,
  });
  disposables.push(cloudGeo, cloudMat);

  const cloudGroups: THREE.Group[] = [];
  const cloudSeeds: Array<[number, number, number, number]> = [
    [-65, 34, -85, 1.4],
    [-18, 38, -110, 1.8],
    [48, 33, -95, 1.5],
    [95, 40, -65, 1.6],
    [-92, 36, 15, 1.3],
    [76, 35, 38, 1.4],
    [-35, 42, 85, 1.5],
    [22, 39, 98, 1.3],
  ];

  cloudSeeds.forEach(([cx, cy, cz, scale], idx) => {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    cg.userData = { baseX: cx, speed: 0.7 + (idx % 3) * 0.35, phase: idx * 1.1 };

    const puffs: Array<[number, number, number, number, number, number]> = [
      [0, 0, 0, 5.2, 2.5, 3.6],
      [-3.8, -0.4, 0.4, 3.6, 2.0, 2.8],
      [4.1, -0.3, -0.3, 3.9, 2.1, 3.0],
      [1.2, 1.1, 0.2, 3.1, 2.0, 2.6],
    ];
    for (const [px, py, pz, sx, sy, sz] of puffs) {
      const puff = new THREE.Mesh(cloudGeo, cloudMat);
      puff.position.set(px, py, pz);
      puff.scale.set(sx, sy, sz);
      cg.add(puff);
    }
    cg.scale.setScalar(scale);
    root.add(cg);
    cloudGroups.push(cg);
  });

  // 5. Sculpted Orange Desert Terrain (260x260m, 84x84 vertices, rich vertex color gradient)
  const terrainSize = 260;
  const terrainSegs = 84;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);

  const sandLow = new THREE.Color('#ef7c30');
  const sandMid = new THREE.Color('#dd5b1e');
  const rockRidge = new THREE.Color('#9e361c');
  const pathTint = new THREE.Color('#f49a4e');

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    const n = groundNormalAt(x, z);
    const slope = 1 - n.y;
    const distPad = Math.hypot(x, z + 24);

    _color.copy(sandMid);
    if (y > 2.5) {
      const t = Math.min(1, (y - 2.5) / 14.0);
      _color.lerp(rockRidge, t * 0.85);
    } else if (y < 0.6) {
      _color.lerp(sandLow, 0.55);
    }

    if (slope > 0.14) {
      _color.lerp(rockRidge, Math.min(1, (slope - 0.14) * 3.0));
    }

    // Subtle warm sunlit path between spawn and launchpad
    if (distPad < 28 && Math.abs(x) < 4.5 && z > -24 && z < 8) {
      _color.lerp(pathTint, 0.35);
    }

    colors[i * 3] = _color.r;
    colors[i * 3 + 1] = _color.g;
    colors[i * 3 + 2] = _color.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const sandBump = createSandBumpTexture(maxAnisotropy);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: sandBump,
    bumpScale: 0.18,
    roughness: 0.88,
    metalness: 0.04,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);
  disposables.push(terrainGeo, sandBump, terrainMat);

  // 6. Distant Mountain Spires & Canyon Mesas around perimeter (composite multi-tier spires)
  const mesaGeo = new THREE.CylinderGeometry(3.2, 6.4, 16, 7);
  const mesaMat = new THREE.MeshStandardMaterial({
    color: 0xb94726,
    roughness: 0.86,
    metalness: 0.05,
    flatShading: true,
  });
  const spireCount = 34;
  const spireInst = new THREE.InstancedMesh(mesaGeo, mesaMat, spireCount);
  spireInst.castShadow = true;
  spireInst.receiveShadow = true;
  for (let i = 0; i < spireCount; i++) {
    const angle = (i / spireCount) * Math.PI * 2 + (i % 3) * 0.06;
    const dist = 96 + (i % 4) * 7.5;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const y = groundHeightAt(x, z);
    // Keep northern -Z vista open so distant planets stay framed
    const isNorthVista = z < -55 && Math.abs(x) < 52;
    const heightMul = isNorthVista ? 0.42 : 1.0;
    _dummy.position.set(x, y + 3.2 * heightMul, z);
    _dummy.rotation.set((i % 3 - 1) * 0.08, angle, 0);
    const sx = 1.1 + (i % 5) * 0.32;
    const sy = (0.85 + (i % 4) * 0.48) * heightMul;
    _dummy.scale.set(sx, sy, sx * 0.9);
    _dummy.updateMatrix();
    spireInst.setMatrixAt(i, _dummy.matrix);
    _color.setHSL(0.04 + (i % 3) * 0.012, 0.68, 0.36 + (i % 4) * 0.04);
    spireInst.setColorAt(i, _color);
  }
  spireInst.instanceMatrix.needsUpdate = true;
  if (spireInst.instanceColor) spireInst.instanceColor.needsUpdate = true;
  spireInst.computeBoundingSphere();
  root.add(spireInst);
  disposables.push(mesaGeo, mesaMat);

  // 7. Instanced Sandstone Boulders (multi-faceted rocks seated flush on terrain)
  const rockLandmarks = landmarks.filter((l) => l.kind === 'rock');
  const rockGeo = new THREE.DodecahedronGeometry(1.15, 1);
  const rockPos = rockGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rockPos.count; i++) {
    const vx = rockPos.getX(i);
    const vy = rockPos.getY(i);
    const vz = rockPos.getZ(i);
    const n = 1 + 0.18 * Math.sin(vx * 3.1 + vz * 2.4) * Math.cos(vy * 2.8);
    rockPos.setXYZ(i, vx * n, vy * 0.76 * n, vz * n);
  }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.06,
    flatShading: true,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockLandmarks.length);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;

  rockLandmarks.forEach((r, idx) => {
    const y = groundHeightAt(r.x, r.z);
    const gn = groundNormalAt(r.x, r.z);
    _normal.set(gn.x, gn.y, gn.z);
    _quat.setFromUnitVectors(_up, _normal);
    _dummy.position.set(r.x, y + 0.32 * r.scale, r.z);
    _dummy.quaternion.copy(_quat);
    _dummy.rotateY(r.rotation);
    _dummy.scale.set(r.scale * 1.15, r.scale * 0.85, r.scale);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(idx, _dummy.matrix);

    const palette = [0x9f4936, 0x86423a, 0xb8583c];
    _color.setHex(palette[r.colorVariant % palette.length]);
    rockInst.setColorAt(idx, _color);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  root.add(rockInst);
  disposables.push(rockGeo, rockMat);

  // 8. Stylized Alien Desert Trees (composite 5-part trunks + layered vibrant canopies)
  const treeLandmarks = landmarks.filter((l) => l.kind === 'tree');
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 3.0, 8);
  trunkGeo.translate(0, 1.5, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x7c4a2d,
    roughness: 0.88,
    metalness: 0.02,
  });

  const branchGeo = new THREE.CylinderGeometry(0.11, 0.2, 1.55, 7);
  branchGeo.translate(0, 0.75, 0);

  const canopyGeo = new THREE.SphereGeometry(1.65, 14, 10);
  canopyGeo.scale(1.35, 0.52, 1.35);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.02,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeLandmarks.length);
  const branchInst = new THREE.InstancedMesh(branchGeo, trunkMat, treeLandmarks.length * 2);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeLandmarks.length * 3);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;

  treeLandmarks.forEach((t, idx) => {
    const y = groundHeightAt(t.x, t.z);
    // Main trunk
    _dummy.position.set(t.x, y - 0.15, t.z);
    _dummy.rotation.set(0.04 * Math.sin(idx), t.rotation, 0.04 * Math.cos(idx));
    _dummy.scale.setScalar(t.scale);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, _dummy.matrix);

    // Two angled side branches
    for (let b = 0; b < 2; b++) {
      const bAngle = t.rotation + b * Math.PI + 0.5;
      _dummy.position.set(t.x, y + 2.0 * t.scale, t.z);
      _dummy.rotation.set(0, bAngle, 0.58);
      _dummy.scale.setScalar(t.scale);
      _dummy.updateMatrix();
      branchInst.setMatrixAt(idx * 2 + b, _dummy.matrix);
    }

    // Three overlapping stylized foliage pads
    const leafColors = [0x22c55e, 0x16a34a, 0x65a30d];
    const offsets: Array<[number, number, number, number]> = [
      [0, 3.25, 0, 1.15],
      [Math.cos(t.rotation) * 1.15, 2.85, Math.sin(t.rotation) * 1.15, 0.85],
      [-Math.cos(t.rotation) * 1.05, 2.75, -Math.sin(t.rotation) * 1.05, 0.78],
    ];
    offsets.forEach(([ox, oy, oz, cs], cIdx) => {
      _dummy.position.set(t.x + ox * t.scale, y + oy * t.scale, t.z + oz * t.scale);
      _dummy.rotation.set(0, t.rotation + cIdx * 0.9, 0);
      _dummy.scale.setScalar(t.scale * cs);
      _dummy.updateMatrix();
      canopyInst.setMatrixAt(idx * 3 + cIdx, _dummy.matrix);

      _color.setHex(leafColors[(t.colorVariant + cIdx) % leafColors.length]);
      canopyInst.setColorAt(idx * 3 + cIdx, _color);
    });
  });

  trunkInst.instanceMatrix.needsUpdate = true;
  branchInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  branchInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  root.add(trunkInst, branchInst, canopyInst);
  disposables.push(trunkGeo, trunkMat, branchGeo, canopyGeo, canopyMat);

  // 9. Stylized Desert Shrubs (InstancedMesh)
  const shrubLandmarks = landmarks.filter((l) => l.kind === 'shrub');
  const shrubGeo = new THREE.DodecahedronGeometry(0.65, 0);
  const shrubMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.75,
    metalness: 0.04,
    flatShading: true,
  });
  const shrubInst = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubLandmarks.length);
  shrubLandmarks.forEach((s, idx) => {
    const y = groundHeightAt(s.x, s.z);
    _dummy.position.set(s.x, y + 0.28 * s.scale, s.z);
    _dummy.rotation.set(0, s.rotation, 0);
    _dummy.scale.set(s.scale * 1.3, s.scale * 0.72, s.scale * 1.2);
    _dummy.updateMatrix();
    shrubInst.setMatrixAt(idx, _dummy.matrix);

    const shrubColors = [0x16a34a, 0x65a30d, 0x0d9488];
    _color.setHex(shrubColors[s.colorVariant % shrubColors.length]);
    shrubInst.setColorAt(idx, _color);
  });
  shrubInst.instanceMatrix.needsUpdate = true;
  if (shrubInst.instanceColor) shrubInst.instanceColor.needsUpdate = true;
  shrubInst.computeBoundingSphere();
  root.add(shrubInst);
  disposables.push(shrubGeo, shrubMat);

  // 10. Glowing Alien Crystal Clusters (composite 6-part glowing violet/magenta crystals)
  const crystalLandmarks = landmarks.filter((l) => l.kind === 'crystal');
  const shardGeo = new THREE.ConeGeometry(0.28, 1.8, 5);
  shardGeo.translate(0, 0.9, 0);
  const crystalBaseGeo = new THREE.CylinderGeometry(0.95, 1.25, 0.35, 7);
  const crystalBaseMat = new THREE.MeshStandardMaterial({
    color: 0x4c1d95,
    roughness: 0.78,
    metalness: 0.15,
  });
  const haloGeo = new THREE.RingGeometry(1.15, 1.45, 24);
  haloGeo.rotateX(-Math.PI / 2);

  const crystalNodes: CrystalNode[] = [];
  disposables.push(shardGeo, crystalBaseGeo, crystalBaseMat, haloGeo);

  crystalLandmarks.forEach((c) => {
    const y = groundHeightAt(c.x, c.z);
    const group = new THREE.Group();
    group.position.set(c.x, y - 0.05, c.z);
    group.rotation.y = c.rotation;
    group.scale.setScalar(c.scale);

    const baseMesh = new THREE.Mesh(crystalBaseGeo, crystalBaseMat);
    baseMesh.position.y = 0.15;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    const hueColors = [0xd946ef, 0xa855f7, 0xec4899];
    const emissiveHex = hueColors[c.colorVariant % hueColors.length];
    const crystalMat = new THREE.MeshStandardMaterial({
      color: emissiveHex,
      emissive: new THREE.Color(emissiveHex),
      emissiveIntensity: 0.85,
      roughness: 0.18,
      metalness: 0.25,
    });
    disposables.push(crystalMat);

    const shardConfigs: Array<[number, number, number, number, number, number]> = [
      [0, 0.15, 0, 1.1, 1.25, 0],
      [0.36, 0.1, 0.2, 0.85, 0.95, 0.35],
      [-0.35, 0.1, 0.28, 0.8, 0.88, -0.4],
      [0.12, 0.1, -0.38, 0.78, 0.82, -0.28],
      [-0.25, 0.1, -0.3, 0.7, 0.74, 0.32],
    ];
    shardConfigs.forEach(([sx, sy, sz, radScale, hScale, tilt], sIdx) => {
      const shard = new THREE.Mesh(shardGeo, crystalMat);
      shard.position.set(sx, sy, sz);
      shard.scale.set(radScale, hScale, radScale);
      shard.rotation.set(tilt * 0.7, sIdx * 1.1, tilt);
      shard.castShadow = true;
      group.add(shard);
    });

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.y = 0.08;
    group.add(haloMesh);
    disposables.push(haloMat);

    root.add(group);
    crystalNodes.push({
      id: c.id,
      x: c.x,
      z: c.z,
      y,
      discovered: false,
      group,
      crystalMat,
      haloMesh,
    });
  });

  // 11. Ambient Floating Spores / Desert Dust Motes (InstancedMesh ring buffer)
  const moteCount = 90;
  const moteGeo = new THREE.OctahedronGeometry(0.06, 0);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.65,
  });
  const moteInst = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  moteInst.frustumCulled = false;
  const moteData = Array.from({ length: moteCount }, (_, i) => ({
    x: ((i * 37) % 100) - 50,
    z: ((i * 53) % 100) - 50,
    baseY: 0.8 + ((i * 19) % 40) * 0.12,
    speed: 0.5 + (i % 5) * 0.22,
    phase: i * 0.7,
  }));
  root.add(moteInst);
  disposables.push(moteGeo, moteMat);

  const update = (elapsed: number, dt: number, spaceMix = 0) => {
    const mixClamped = Math.max(0, Math.min(1, spaceMix));
    skyMat.uniforms.uSpaceMix.value = mixClamped;
    starMat.opacity = 0.72 + mixClamped * 0.28;
    galaxyMat.opacity = 0.22 + mixClamped * 0.68;
    nebulaMatA.opacity = 0.14 + mixClamped * 0.62;
    nebulaMatB.opacity = 0.14 + mixClamped * 0.62;
    homeAtmoMat.opacity = 0.06 + mixClamped * 0.34;
    asteroidInst.visible = mixClamped > 0.08;
    asteroidMat.opacity = Math.max(0, Math.min(1, (mixClamped - 0.08) * 1.8));

    planetTerra.rotation.y += dt * 0.015;
    planetGas.rotation.y += dt * 0.01;

    // Gentle orbital drift & tumble for space asteroid field
    if (asteroidInst.visible) {
      for (let i = 0; i < asteroidCount; i++) {
        const a = asteroidSeeds[i];
        const driftAngle = elapsed * 0.015;
        const cosD = Math.cos(driftAngle);
        const sinD = Math.sin(driftAngle);
        const rx = a.x * cosD - a.z * sinD;
        const rz = a.x * sinD + a.z * cosD;
        _dummy.position.set(rx, a.y + Math.sin(elapsed * 0.3 + a.phase) * 1.4, rz);
        _dummy.rotation.set(
          a.phase + elapsed * a.rotSpeedX,
          a.phase * 1.4 + elapsed * a.rotSpeedY,
          a.phase * 0.5,
        );
        _dummy.scale.setScalar(a.scale);
        _dummy.updateMatrix();
        asteroidInst.setMatrixAt(i, _dummy.matrix);
      }
      asteroidInst.instanceMatrix.needsUpdate = true;
    }

    for (const cg of cloudGroups) {
      const { speed, phase } = cg.userData as { speed: number; phase: number };
      cg.position.x += speed * dt * 0.65;
      cg.position.y += Math.sin(elapsed * 0.35 + phase) * dt * 0.08;
      if (cg.position.x > 130) cg.position.x = -130;
    }

    for (const node of crystalNodes) {
      const pulse = node.discovered ? 0.45 : 0.78 + Math.sin(elapsed * 2.6 + node.x) * 0.22;
      node.crystalMat.emissiveIntensity = pulse;
      node.haloMesh.rotation.z = elapsed * 0.55;
      const haloScale = node.discovered ? 0.8 : 1.0 + Math.sin(elapsed * 3.0 + node.z) * 0.08;
      node.haloMesh.scale.setScalar(haloScale);
    }

    for (let i = 0; i < moteCount; i++) {
      const m = moteData[i];
      const gy = groundHeightAt(m.x, m.z);
      _dummy.position.set(
        m.x + Math.sin(elapsed * 0.4 * m.speed + m.phase) * 0.9,
        gy + m.baseY + Math.sin(elapsed * m.speed + m.phase) * 0.35,
        m.z + Math.cos(elapsed * 0.35 * m.speed + m.phase) * 0.9,
      );
      _dummy.rotation.set(elapsed + m.phase, elapsed * 0.7, 0);
      _dummy.scale.setScalar(0.8 + 0.4 * Math.sin(elapsed * 2 + m.phase));
      _dummy.updateMatrix();
      moteInst.setMatrixAt(i, _dummy.matrix);
    }
    moteInst.instanceMatrix.needsUpdate = true;
  };

  const setAtmosphereColors = (horizonHex: string, midHex: string) => {
    skyMat.uniforms.uHorizonColor.value.set(horizonHex);
    skyMat.uniforms.uMidColor.value.set(midHex);
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return {
    root,
    skyDome,
    cloudGroups,
    planetTerra,
    planetGas,
    crystalNodes,
    setAtmosphereColors,
    update,
    dispose,
  };
}
