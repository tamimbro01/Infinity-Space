import * as THREE from 'three';
import { proceduralPlanetSurfaceRadius } from './planetTerrain';
import { createBiomePlanetTexture, createNebulaTexture } from './textures';
import {
  HOME_PLANET_ID,
  SECTOR_LOAD_RADIUS,
  SECTOR_SIZE,
  SECTOR_UNLOAD_RADIUS,
  createHomePlanetDescriptor,
  createSeededRng,
  generateSectorDescriptor,
  sectorKey,
  selectActiveSectorCoords,
} from './universe';
import type {
  CosmicFeatureDescriptor,
  DiscoveredPlanetRecord,
  DiscoveryToast,
  GalaxyPlanetSummary,
  PlanetDescriptor,
  SectorDescriptor,
  Vec3,
} from './types';

const STORAGE_KEY = 'infinity_space_discovered_v1';
const DESTROYED_STORAGE_KEY = 'infinity_space_destroyed_v1';

const _dummy = new THREE.Object3D();
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _color = new THREE.Color();

interface MoonRenderHandle {
  mesh: THREE.Mesh;
  orbitRadius: number;
  orbitSpeed: number;
  orbitPhase: number;
  orbitTilt: number;
}

interface PlanetRenderHandle {
  descriptor: PlanetDescriptor;
  group: THREE.Group;
  farMesh: THREE.Mesh;
  nearGroup: THREE.Group;
  atmoMesh: THREE.Mesh;
  ringMesh?: THREE.Mesh;
  destroyedGroup: THREE.Group;
  moons: MoonRenderHandle[];
  nearActive: boolean;
}

interface FeatureRenderHandle {
  descriptor: CosmicFeatureDescriptor;
  group: THREE.Group;
  rotTarget?: THREE.Object3D;
  beaconMat?: THREE.MeshStandardMaterial;
  asteroidInst?: THREE.InstancedMesh;
  asteroidSeeds?: Array<{
    angle: number;
    radius: number;
    yOffset: number;
    scale: number;
    rotSpeed: number;
  }>;
}

interface NebulaRenderHandle {
  gx: number;
  gy: number;
  gz: number;
  mesh: THREE.Mesh;
}

interface LoadedSectorChunk {
  descriptor: SectorDescriptor;
  root: THREE.Group;
  planets: PlanetRenderHandle[];
  features: FeatureRenderHandle[];
  nebulae: NebulaRenderHandle[];
  disposables: Array<{ dispose: () => void }>;
}

function createDisplacedPlanetGeometry(planet: PlanetDescriptor): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 32, 22);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const cPrimary = new THREE.Color(planet.primaryColor);
  const cSecondary = new THREE.Color(planet.secondaryColor);
  const cAccent = new THREE.Color(planet.accentColor);

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);
    const len = Math.hypot(nx, ny, nz) || 1;
    const ux = nx / len;
    const uy = ny / len;
    const uz = nz / len;

    const r = proceduralPlanetSurfaceRadius(planet, ux, uy, uz);
    pos.setXYZ(i, ux * r, uy * r, uz * r);

    const rel = (r - planet.radius) / 3.2;
    _color.copy(cPrimary);
    if (rel > 0.15) {
      _color.lerp(cSecondary, Math.min(1, rel * 0.75));
    } else if (rel < -0.15) {
      _color.lerp(cAccent, Math.min(0.65, -rel * 0.55));
    }
    colors[i * 3] = _color.r;
    colors[i * 3 + 1] = _color.g;
    colors[i * 3 + 2] = _color.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildCompositeSpaceStation(
  feature: CosmicFeatureDescriptor,
  disposables: Array<{ dispose: () => void }>,
): FeatureRenderHandle {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.42,
    metalness: 0.55,
    fog: false,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.5,
    metalness: 0.65,
    fog: false,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: new THREE.Color('#0369a1'),
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.4,
    fog: false,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 1.6,
    roughness: 0.2,
    fog: false,
  });

  // 1. Central Docking Spire & Reactor Core
  const spineGeo = new THREE.CylinderGeometry(2.2, 2.6, 22, 12);
  const spine = new THREE.Mesh(spineGeo, hullMat);
  group.add(spine);

  const domeGeo = new THREE.SphereGeometry(3.4, 16, 12);
  const topDome = new THREE.Mesh(domeGeo, darkMat);
  topDome.position.y = 11.5;
  group.add(topDome);

  const bottomDome = new THREE.Mesh(domeGeo, darkMat);
  bottomDome.position.y = -11.5;
  group.add(bottomDome);

  const coreRingGeo = new THREE.CylinderGeometry(3.2, 3.2, 3.2, 14);
  const coreRing = new THREE.Mesh(coreRingGeo, beaconMat);
  group.add(coreRing);

  // 2. Rotating Habitat Torus + 4 Spokes
  const ringPivot = new THREE.Group();
  const torusGeo = new THREE.TorusGeometry(13.5, 1.95, 12, 32);
  torusGeo.rotateX(Math.PI / 2);
  const torus = new THREE.Mesh(torusGeo, hullMat);
  ringPivot.add(torus);

  const glowStripGeo = new THREE.TorusGeometry(13.5, 0.42, 8, 32);
  glowStripGeo.rotateX(Math.PI / 2);
  const glowStrip = new THREE.Mesh(glowStripGeo, beaconMat);
  ringPivot.add(glowStrip);

  const spokeGeo = new THREE.BoxGeometry(26, 1.1, 1.1);
  const spokeA = new THREE.Mesh(spokeGeo, darkMat);
  const spokeB = new THREE.Mesh(spokeGeo, darkMat);
  spokeB.rotation.y = Math.PI / 2;
  ringPivot.add(spokeA, spokeB);

  group.add(ringPivot);

  // 3. 4 Solar Wing Arrays mounted to central spine
  const wingGeo = new THREE.BoxGeometry(11, 0.18, 4.2);
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const wing = new THREE.Mesh(wingGeo, solarMat);
    wing.position.set(Math.cos(angle) * 8.5, i % 2 === 0 ? 6.5 : -6.5, Math.sin(angle) * 8.5);
    wing.rotation.y = -angle;
    group.add(wing);
  }

  // 4. Tip Docking Beacons
  const beaconGeo = new THREE.SphereGeometry(0.65, 10, 8);
  const bTop = new THREE.Mesh(beaconGeo, beaconMat);
  bTop.position.y = 15.2;
  const bBot = new THREE.Mesh(beaconGeo, beaconMat);
  bBot.position.y = -15.2;
  group.add(bTop, bBot);

  disposables.push(
    hullMat,
    darkMat,
    solarMat,
    beaconMat,
    spineGeo,
    domeGeo,
    coreRingGeo,
    torusGeo,
    glowStripGeo,
    spokeGeo,
    wingGeo,
    beaconGeo,
  );

  return {
    descriptor: feature,
    group,
    rotTarget: ringPivot,
    beaconMat,
  };
}

function buildAbandonedSpacecraft(
  feature: CosmicFeatureDescriptor,
  disposables: Array<{ dispose: () => void }>,
): FeatureRenderHandle {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.72,
    metalness: 0.45,
    fog: false,
  });
  const scorchedMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.85,
    metalness: 0.35,
    fog: false,
  });
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    roughness: 0.4,
    metalness: 0.5,
    fog: false,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 1.5,
    roughness: 0.25,
    fog: false,
  });

  // Fractured Main Fuselage
  const hullGeo = new THREE.CylinderGeometry(2.2, 3.1, 14, 8);
  hullGeo.rotateZ(Math.PI / 2);
  const mainHull = new THREE.Mesh(hullGeo, hullMat);
  group.add(mainHull);

  // Broken Detached Forward Nose Section tilted slightly
  const noseGeo = new THREE.ConeGeometry(2.3, 6.2, 8);
  noseGeo.rotateZ(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, hullMat);
  nose.position.set(10.2, 0.8, 0.4);
  nose.rotation.set(0.24, -0.18, -0.15);
  group.add(nose);

  // Damaged Thruster Pods
  const podGeo = new THREE.CylinderGeometry(1.1, 1.5, 4.5, 8);
  podGeo.rotateZ(Math.PI / 2);
  const podL = new THREE.Mesh(podGeo, scorchedMat);
  podL.position.set(-7.5, 1.8, -2.5);
  const podR = new THREE.Mesh(podGeo, scorchedMat);
  podR.position.set(-7.5, -1.6, 2.5);
  group.add(podL, podR);

  // Bent Surviving Solar Wing & Snapped Stub
  const wingGeo = new THREE.BoxGeometry(3.8, 0.16, 11);
  const wingA = new THREE.Mesh(wingGeo, solarMat);
  wingA.position.set(-1.0, 0.4, 7.2);
  wingA.rotation.x = 0.28;
  const wingB = new THREE.Mesh(wingGeo, scorchedMat);
  wingB.scale.set(0.8, 1, 0.42);
  wingB.position.set(-1.5, -0.8, -5.2);
  wingB.rotation.set(-0.35, 0.2, 0.18);
  group.add(wingA, wingB);

  // Exposed Glowing Reactor Rib & Amber Distress Beacon
  const ribGeo = new THREE.TorusGeometry(2.4, 0.26, 8, 16);
  ribGeo.rotateY(Math.PI / 2);
  const rib = new THREE.Mesh(ribGeo, beaconMat);
  rib.position.x = 6.4;
  group.add(rib);

  const beaconGeo = new THREE.SphereGeometry(0.55, 8, 8);
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(1.5, 3.0, 0);
  group.add(beacon);

  group.rotation.set(0.35, 0.65, -0.25);

  disposables.push(
    hullMat,
    scorchedMat,
    solarMat,
    beaconMat,
    hullGeo,
    noseGeo,
    podGeo,
    wingGeo,
    ribGeo,
    beaconGeo,
  );

  return {
    descriptor: feature,
    group,
    beaconMat,
  };
}

function buildAsteroidBeltFeature(
  feature: CosmicFeatureDescriptor,
  disposables: Array<{ dispose: () => void }>,
): FeatureRenderHandle {
  const group = new THREE.Group();
  const rng = createSeededRng(feature.seed);

  const geo = new THREE.DodecahedronGeometry(2.4, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const deform = 1 + 0.3 * Math.sin(vx * 2.1 + vz * 1.9) * Math.cos(vy * 2.4);
    pos.setXYZ(i, vx * deform, vy * deform * 0.78, vz * deform);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.12,
    flatShading: true,
    fog: false,
  });

  const count = 30;
  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.frustumCulled = false;

  const seeds = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + rng() * 0.25;
    const radius = feature.radius * (0.65 + rng() * 0.55);
    const yOffset = (rng() - 0.5) * 26;
    const scale = 0.65 + rng() * 1.45;
    const rotSpeed = 0.2 + rng() * 0.4;

    _dummy.position.set(Math.cos(angle) * radius, yOffset, Math.sin(angle) * radius);
    _dummy.rotation.set(rng() * 3, rng() * 3, 0);
    _dummy.scale.setScalar(scale);
    _dummy.updateMatrix();
    inst.setMatrixAt(i, _dummy.matrix);

    const palette = [0x94a3b8, 0x78716c, 0x64748b, 0xa8a29e];
    _color.setHex(palette[i % palette.length]);
    inst.setColorAt(i, _color);

    return { angle, radius, yOffset, scale, rotSpeed };
  });

  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  group.add(inst);
  disposables.push(geo, mat);

  return {
    descriptor: feature,
    group,
    asteroidInst: inst,
    asteroidSeeds: seeds,
  };
}

export class UniverseManager {
  public readonly root = new THREE.Group();
  private loadedSectors = new Map<string, LoadedSectorChunk>();
  private discoveredPlanets = new Map<string, DiscoveredPlanetRecord>();
  private discoveredFeatures = new Set<string>();
  private destroyedPlanetIds = new Set<string>();
  private maxAnisotropy: number;

  // Seamless wrapping infinite starfield anchored around floatingOrigin
  private starInst: THREE.InstancedMesh;
  private starGeo: THREE.OctahedronGeometry;
  private starMat: THREE.MeshBasicMaterial;
  private starSeeds: Array<{ x: number; y: number; z: number; scale: number }> = [];

  constructor(maxAnisotropy: number) {
    this.maxAnisotropy = maxAnisotropy;
    this.loadPersistedDiscoveries();
    this.loadPersistedDestroyed();

    // Ensure Home Planet Aurelia Prime is always registered in discovered log
    if (!this.discoveredPlanets.has(HOME_PLANET_ID)) {
      const home = createHomePlanetDescriptor();
      this.discoveredPlanets.set(home.id, {
        id: home.id,
        name: home.name,
        biome: home.biome,
        sector: home.sector,
        gx: home.gx,
        gy: home.gy,
        gz: home.gz,
        radius: home.radius,
        moonsCount: 0,
        hasRings: false,
        temperatureC: home.temperatureC,
        primaryColor: home.primaryColor,
        atmosphereColor: home.atmosphereColor,
        landedOn: true,
        discoveredAt: Date.now(),
        isHomePlanet: true,
      });
      this.savePersistedDiscoveries();
    }

    // Infinite wrapping 3D starfield (280 stars inside a 920m wrapping cubic cell)
    const starCount = 280;
    this.starGeo = new THREE.OctahedronGeometry(0.85, 0);
    this.starMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      fog: false,
    });
    this.starInst = new THREE.InstancedMesh(this.starGeo, this.starMat, starCount);
    this.starInst.frustumCulled = false;

    const rng = createSeededRng(99173);
    const palette = [0xffffff, 0xe0f2fe, 0xfef08a, 0xe9d5ff];
    for (let i = 0; i < starCount; i++) {
      this.starSeeds.push({
        x: (rng() - 0.5) * 920,
        y: (rng() - 0.5) * 920,
        z: (rng() - 0.5) * 920,
        scale: 0.45 + rng() * 0.9,
      });
      _color.setHex(palette[i % palette.length]);
      this.starInst.setColorAt(i, _color);
    }
    if (this.starInst.instanceColor) this.starInst.instanceColor.needsUpdate = true;
    this.root.add(this.starInst);
  }

  private loadPersistedDiscoveries(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as DiscoveredPlanetRecord[];
      if (Array.isArray(parsed)) {
        for (const rec of parsed) {
          if (rec && typeof rec.id === 'string') {
            this.discoveredPlanets.set(rec.id, rec);
          }
        }
      }
    } catch {
      // Ignore storage errors cleanly
    }
  }

  private savePersistedDiscoveries(): void {
    try {
      const list = Array.from(this.discoveredPlanets.values());
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage errors cleanly
    }
  }

  public getDiscoveredCount(): number {
    return this.discoveredPlanets.size;
  }

  public getActiveSectorCount(): number {
    return this.loadedSectors.size;
  }

  public getLoadedPlanets(): PlanetDescriptor[] {
    const out: PlanetDescriptor[] = [];
    for (const chunk of this.loadedSectors.values()) {
      for (const p of chunk.planets) {
        out.push(p.descriptor);
      }
    }
    return out;
  }

  public getPlanetById(id: string): PlanetDescriptor | null {
    for (const chunk of this.loadedSectors.values()) {
      for (const p of chunk.planets) {
        if (p.descriptor.id === id) return p.descriptor;
      }
    }
    const rec = this.discoveredPlanets.get(id);
    if (!rec) return null;
    const sectorDesc = generateSectorDescriptor(rec.sector.sx, rec.sector.sy, rec.sector.sz);
    return sectorDesc.planets.find((p) => p.id === id) ?? null;
  }

  private loadPersistedDestroyed(): void {
    try {
      const raw = localStorage.getItem(DESTROYED_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as string[];
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (typeof id === 'string' && id !== HOME_PLANET_ID) {
            this.destroyedPlanetIds.add(id);
          }
        }
      }
    } catch {
      // Ignore storage errors cleanly
    }
  }

  private savePersistedDestroyed(): void {
    try {
      localStorage.setItem(
        DESTROYED_STORAGE_KEY,
        JSON.stringify(Array.from(this.destroyedPlanetIds)),
      );
    } catch {
      // Ignore storage errors cleanly
    }
  }

  public getDestroyedPlanetIds(): Set<string> {
    return this.destroyedPlanetIds;
  }

  public isPlanetDestroyed(planetId: string): boolean {
    return this.destroyedPlanetIds.has(planetId);
  }

  public markPlanetDestroyed(planetId: string): boolean {
    if (planetId === HOME_PLANET_ID || this.destroyedPlanetIds.has(planetId)) {
      return false;
    }
    this.destroyedPlanetIds.add(planetId);
    this.savePersistedDestroyed();
    return true;
  }

  public resetDestroyedPlanets(): void {
    this.destroyedPlanetIds.clear();
    this.savePersistedDestroyed();
  }

  public markPlanetLanded(planetId: string): void {
    const rec = this.discoveredPlanets.get(planetId);
    if (rec && !rec.landedOn) {
      rec.landedOn = true;
      this.savePersistedDiscoveries();
    }
  }

  public getGalaxySummaries(galacticPos: Vec3): GalaxyPlanetSummary[] {
    const map = new Map<string, GalaxyPlanetSummary>();

    // Include all discovered worlds
    for (const rec of this.discoveredPlanets.values()) {
      const dist = Math.hypot(
        rec.gx - galacticPos.x,
        rec.gy - galacticPos.y,
        rec.gz - galacticPos.z,
      );
      map.set(rec.id, {
        id: rec.id,
        name: rec.name,
        biome: rec.biome,
        sector: rec.sector,
        gx: rec.gx,
        gy: rec.gy,
        gz: rec.gz,
        radius: rec.radius,
        moonsCount: rec.moonsCount,
        hasRings: rec.hasRings,
        temperatureC: rec.temperatureC,
        primaryColor: rec.primaryColor,
        atmosphereColor: rec.atmosphereColor,
        distance: Math.max(0, Math.round(dist - rec.radius)),
        discovered: true,
        landedOn: rec.landedOn,
        isHomePlanet: rec.isHomePlanet,
        destroyed: this.destroyedPlanetIds.has(rec.id),
      });
    }

    // Also include unscanned signals currently loaded in active neighbor sectors
    for (const chunk of this.loadedSectors.values()) {
      for (const pHandle of chunk.planets) {
        const p = pHandle.descriptor;
        if (map.has(p.id)) continue;
        const dist = Math.hypot(
          p.gx - galacticPos.x,
          p.gy - galacticPos.y,
          p.gz - galacticPos.z,
        );
        map.set(p.id, {
          id: p.id,
          name: p.name,
          biome: p.biome,
          sector: p.sector,
          gx: p.gx,
          gy: p.gy,
          gz: p.gz,
          radius: p.radius,
          moonsCount: p.moons.length,
          hasRings: p.hasRings,
          temperatureC: p.temperatureC,
          primaryColor: p.primaryColor,
          atmosphereColor: p.atmosphereColor,
          distance: Math.max(0, Math.round(dist - p.radius)),
          discovered: false,
          landedOn: false,
          isHomePlanet: p.isHomePlanet,
          destroyed: this.destroyedPlanetIds.has(p.id),
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.discovered !== b.discovered) return a.discovered ? -1 : 1;
      return a.distance - b.distance;
    });
  }

  private buildPlanetRenderHandle(
    planet: PlanetDescriptor,
    disposables: Array<{ dispose: () => void }>,
  ): PlanetRenderHandle {
    const group = new THREE.Group();

    const tex = createBiomePlanetTexture(
      planet.biome,
      planet.primaryColor,
      planet.secondaryColor,
      planet.accentColor,
      planet.seed,
      this.maxAnisotropy,
    );
    disposables.push(tex);

    // 1. Far LOD Sphere (lightweight 16x12)
    const farGeo = new THREE.SphereGeometry(planet.radius, 16, 12);
    const farMat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness: planet.biome === 'Ice' || planet.biome === 'Crystal' ? 0.35 : 0.72,
      metalness: 0.06,
      emissive: new THREE.Color(planet.primaryColor),
      emissiveIntensity: planet.biome === 'Lava' ? 0.55 : 0.32,
      fog: false,
    });
    const farMesh = new THREE.Mesh(farGeo, farMat);
    group.add(farMesh);
    disposables.push(farGeo, farMat);

    // 2. Near LOD Displaced Sculpted Terrain + Surface Landmarks (activated on approach)
    const nearGroup = new THREE.Group();
    nearGroup.visible = false;
    const nearGeo = createDisplacedPlanetGeometry(planet);
    const nearMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: tex,
      roughness: planet.biome === 'Ice' || planet.biome === 'Crystal' ? 0.38 : 0.78,
      metalness: 0.06,
      emissive: new THREE.Color(planet.primaryColor),
      emissiveIntensity: planet.biome === 'Lava' ? 0.38 : 0.22,
      fog: true,
    });
    const nearMesh = new THREE.Mesh(nearGeo, nearMat);
    nearMesh.receiveShadow = true;
    nearGroup.add(nearMesh);
    disposables.push(nearGeo, nearMat);

    if (planet.hasOceanShell) {
      const shellGeo = new THREE.SphereGeometry(planet.radius, 22, 16);
      const shellMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(planet.oceanColor),
        emissive: new THREE.Color(planet.oceanColor),
        emissiveIntensity: planet.biome === 'Lava' ? 0.95 : 0.28,
        roughness: planet.biome === 'Lava' ? 0.25 : 0.18,
        metalness: 0.15,
        transparent: planet.biome === 'Ocean',
        opacity: planet.biome === 'Ocean' ? 0.86 : 1.0,
      });
      const shell = new THREE.Mesh(shellGeo, shellMat);
      nearGroup.add(shell);
      disposables.push(shellGeo, shellMat);
    }

    // Instanced Biome Surface Features (crystals, flora spires, trees, basalt pillars)
    const featCount = planet.surfaceFeatureCount;
    if (featCount > 0) {
      const featGeo =
        planet.biome === 'Crystal' || planet.biome === 'Ice'
          ? new THREE.ConeGeometry(0.95, 4.2, 5)
          : planet.biome === 'Jungle' || planet.biome === 'Alien'
            ? new THREE.CylinderGeometry(1.4, 0.35, 3.6, 7)
            : new THREE.DodecahedronGeometry(1.3, 0);
      featGeo.translate(0, 1.5, 0);

      const featMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(planet.accentColor),
        emissive: new THREE.Color(planet.accentColor),
        emissiveIntensity:
          planet.biome === 'Crystal' || planet.biome === 'Lava' || planet.biome === 'Alien'
            ? 0.65
            : 0.18,
        roughness: planet.biome === 'Crystal' ? 0.22 : 0.68,
        metalness: 0.12,
      });
      const featInst = new THREE.InstancedMesh(featGeo, featMat, featCount);
      const rng = createSeededRng(planet.seed ^ 0x55a1);

      for (let i = 0; i < featCount; i++) {
        // Golden-spiral uniform sphere distribution
        const t = (i + 0.5) / featCount;
        const inc = Math.acos(1 - 2 * t);
        const az = Math.PI * (1 + Math.sqrt(5)) * i;
        const nx = Math.sin(inc) * Math.cos(az);
        const ny = Math.cos(inc);
        const nz = Math.sin(inc) * Math.sin(az);
        const r = proceduralPlanetSurfaceRadius(planet, nx, ny, nz);

        _dir.set(nx, ny, nz).normalize();
        _quat.setFromUnitVectors(_up, _dir);
        _dummy.position.set(nx * (r - 0.2), ny * (r - 0.2), nz * (r - 0.2));
        _dummy.quaternion.copy(_quat);
        _dummy.rotateY(rng() * Math.PI * 2);
        _dummy.scale.setScalar(0.75 + rng() * 0.9);
        _dummy.updateMatrix();
        featInst.setMatrixAt(i, _dummy.matrix);
      }
      featInst.instanceMatrix.needsUpdate = true;
      nearGroup.add(featInst);
      disposables.push(featGeo, featMat);
    }

    group.add(nearGroup);

    // 3. Atmosphere Rim Glow Shell
    const atmoGeo = new THREE.SphereGeometry(planet.radius * 1.14, 20, 14);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(planet.atmosphereColor),
      transparent: true,
      opacity: 0.2,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    group.add(atmoMesh);
    disposables.push(atmoGeo, atmoMat);

    // 4. Optional Planetary Rings
    let ringMesh: THREE.Mesh | undefined;
    if (planet.hasRings) {
      const ringGeo = new THREE.RingGeometry(
        planet.radius * planet.ringInnerRatio,
        planet.radius * planet.ringOuterRatio,
        42,
      );
      const ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(planet.ringColor),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
        fog: false,
      });
      ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.set(Math.PI * 0.5 - planet.ringTiltX, 0, planet.ringTiltZ);
      group.add(ringMesh);
      disposables.push(ringGeo, ringMat);
    }

    // 5. Shattered Asteroid Debris Field (shown if planet is destroyed by missiles!)
    const destroyedGroup = new THREE.Group();
    const isAlreadyDestroyed = this.destroyedPlanetIds.has(planet.id);
    destroyedGroup.visible = isAlreadyDestroyed;
    const chunkGeo = new THREE.DodecahedronGeometry(Math.max(2.6, planet.radius * 0.14), 0);
    const chunkMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(planet.primaryColor),
      emissive: new THREE.Color('#f97316'),
      emissiveIntensity: 0.72,
      roughness: 0.85,
      flatShading: true,
      fog: false,
    });
    const chunkCount = 14;
    const chunkInst = new THREE.InstancedMesh(chunkGeo, chunkMat, chunkCount);
    const debrisRng = createSeededRng(planet.seed ^ 0x99ef);
    for (let i = 0; i < chunkCount; i++) {
      const a = (i / chunkCount) * Math.PI * 2 + debrisRng() * 0.45;
      const dist = planet.radius * (0.28 + debrisRng() * 0.85);
      const yOff = (debrisRng() - 0.5) * planet.radius * 0.75;
      _dummy.position.set(Math.cos(a) * dist, yOff, Math.sin(a) * dist);
      _dummy.rotation.set(debrisRng() * 3, debrisRng() * 3, debrisRng() * 3);
      _dummy.scale.setScalar(0.65 + debrisRng() * 0.95);
      _dummy.updateMatrix();
      chunkInst.setMatrixAt(i, _dummy.matrix);
    }
    chunkInst.instanceMatrix.needsUpdate = true;
    destroyedGroup.add(chunkInst);
    group.add(destroyedGroup);
    disposables.push(chunkGeo, chunkMat);

    if (isAlreadyDestroyed) {
      farMesh.visible = false;
      nearGroup.visible = false;
      atmoMesh.visible = false;
      if (ringMesh) ringMesh.visible = false;
    }

    // 6. Orbiting Moons
    const moons: MoonRenderHandle[] = [];
    for (const m of planet.moons) {
      const mGeo = new THREE.SphereGeometry(m.radius, 12, 10);
      const mMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(m.color),
        emissive: new THREE.Color('#1e293b'),
        emissiveIntensity: 0.35,
        roughness: 0.85,
        metalness: 0.05,
        fog: false,
      });
      const mMesh = new THREE.Mesh(mGeo, mMat);
      group.add(mMesh);
      disposables.push(mGeo, mMat);
      moons.push({
        mesh: mMesh,
        orbitRadius: m.orbitRadius,
        orbitSpeed: m.orbitSpeed,
        orbitPhase: m.orbitPhase,
        orbitTilt: m.orbitTilt,
      });
    }

    return {
      descriptor: planet,
      group,
      farMesh,
      nearGroup,
      atmoMesh,
      ringMesh,
      destroyedGroup,
      moons,
      nearActive: false,
    };
  }

  private loadSector(sx: number, sy: number, sz: number): void {
    const key = sectorKey(sx, sy, sz);
    if (this.loadedSectors.has(key)) return;

    const descriptor = generateSectorDescriptor(sx, sy, sz);
    const root = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];
    const planets: PlanetRenderHandle[] = [];
    const features: FeatureRenderHandle[] = [];
    const nebulae: NebulaRenderHandle[] = [];

    // Build procedural planets (skip Home Planet mesh because environment.ts already renders Aurelia Prime)
    for (const p of descriptor.planets) {
      if (p.isHomePlanet) continue;
      const handle = this.buildPlanetRenderHandle(p, disposables);
      root.add(handle.group);
      planets.push(handle);
    }

    // Build Cosmic Features (Space Stations, Abandoned Ships, Asteroid Belts)
    for (const feat of descriptor.features) {
      let handle: FeatureRenderHandle;
      if (feat.kind === 'space_station') {
        handle = buildCompositeSpaceStation(feat, disposables);
      } else if (feat.kind === 'abandoned_ship') {
        handle = buildAbandonedSpacecraft(feat, disposables);
      } else {
        handle = buildAsteroidBeltFeature(feat, disposables);
      }
      root.add(handle.group);
      features.push(handle);
    }

    // Build Sector Nebulae
    if (descriptor.nebulae.length > 0) {
      const nebGeo = new THREE.PlaneGeometry(1, 1);
      disposables.push(nebGeo);
      for (const neb of descriptor.nebulae) {
        const tex = createNebulaTexture(neb.primaryColor, neb.secondaryColor);
        const mat = new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
        });
        const mesh = new THREE.Mesh(nebGeo, mat);
        mesh.scale.setScalar(neb.scale);
        root.add(mesh);
        disposables.push(tex, mat);
        nebulae.push({ gx: neb.gx, gy: neb.gy, gz: neb.gz, mesh });
      }
    }

    this.root.add(root);
    this.loadedSectors.set(key, {
      descriptor,
      root,
      planets,
      features,
      nebulae,
      disposables,
    });
  }

  private unloadSector(key: string): void {
    const chunk = this.loadedSectors.get(key);
    if (!chunk) return;
    this.root.remove(chunk.root);
    for (const d of chunk.disposables) {
      d.dispose();
    }
    this.loadedSectors.delete(key);
  }

  /**
   * Streams sectors progressively, updates LOD & floating-origin positions, animates
   * stations/asteroids/moons, and checks for newly discovered planets or stations.
   */
  public update(
    galacticPos: Vec3,
    floatingOrigin: Vec3,
    spaceMix: number,
    dt: number,
    elapsed: number,
    cameraPos: THREE.Vector3,
  ): DiscoveryToast | null {
    // 1. Progressive Sector Load & Distance Unload
    const desired = selectActiveSectorCoords(
      galacticPos.x,
      galacticPos.y,
      galacticPos.z,
      SECTOR_LOAD_RADIUS,
    );
    for (const sc of desired) {
      this.loadSector(sc.sx, sc.sy, sc.sz);
    }

    for (const [key, chunk] of this.loadedSectors.entries()) {
      const dist = Math.hypot(
        chunk.descriptor.sector.sx * SECTOR_SIZE - galacticPos.x,
        chunk.descriptor.sector.sy * SECTOR_SIZE - galacticPos.y,
        chunk.descriptor.sector.sz * SECTOR_SIZE - galacticPos.z,
      );
      if (dist > SECTOR_UNLOAD_RADIUS) {
        this.unloadSector(key);
      }
    }

    // 2. Seamless Wrapping Starfield relative to floatingOrigin (visible in deep space)
    const starShow = spaceMix > 0.1;
    this.starInst.visible = starShow;
    if (starShow) {
      this.starMat.opacity = Math.min(0.95, (spaceMix - 0.1) * 1.15);
      const cell = 920;
      const half = cell * 0.5;
      const wrapCoord = (val: number, origin: number): number => {
        const diff = val - origin;
        const wrapped = ((((diff + half) % cell) + cell) % cell) - half;
        return wrapped;
      };
      for (let i = 0; i < this.starSeeds.length; i++) {
        const s = this.starSeeds[i];
        _dummy.position.set(
          wrapCoord(s.x, floatingOrigin.x),
          wrapCoord(s.y, floatingOrigin.y),
          wrapCoord(s.z, floatingOrigin.z),
        );
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(s.scale);
        _dummy.updateMatrix();
        this.starInst.setMatrixAt(i, _dummy.matrix);
      }
      this.starInst.instanceMatrix.needsUpdate = true;
    }

    // 3. Position Sector Entities in Local Floating-Origin Space + Check Discoveries
    let newlyDiscovered: DiscoveryToast | null = null;

    for (const chunk of this.loadedSectors.values()) {
      for (const pHandle of chunk.planets) {
        const p = pHandle.descriptor;
        pHandle.group.position.set(
          p.gx - floatingOrigin.x,
          p.gy - floatingOrigin.y,
          p.gz - floatingOrigin.z,
        );

        const distToPlanet = Math.hypot(
          galacticPos.x - p.gx,
          galacticPos.y - p.gy,
          galacticPos.z - p.gz,
        );

        const isDestroyed = this.destroyedPlanetIds.has(p.id);
        if (isDestroyed) {
          pHandle.farMesh.visible = false;
          pHandle.nearGroup.visible = false;
          pHandle.atmoMesh.visible = false;
          if (pHandle.ringMesh) pHandle.ringMesh.visible = false;
          pHandle.destroyedGroup.visible = true;
          pHandle.destroyedGroup.rotation.y += dt * 0.08;
        } else {
          pHandle.destroyedGroup.visible = false;
          pHandle.atmoMesh.visible = true;
          if (pHandle.ringMesh) pHandle.ringMesh.visible = true;

          // 2-level LOD swap (High-detail displaced terrain when approaching, low-poly far sphere in distance)
          const nearRange = p.radius * 3.8 + 160;
          const farRange = nearRange + 45;
          if (!pHandle.nearActive && distToPlanet <= nearRange) {
            pHandle.nearActive = true;
            pHandle.farMesh.visible = false;
            pHandle.nearGroup.visible = true;
          } else if (pHandle.nearActive && distToPlanet > farRange) {
            pHandle.nearActive = false;
            pHandle.farMesh.visible = true;
            pHandle.nearGroup.visible = false;
          }

          // Only rotate far sphere in deep distance so surface landmarks stay aligned with terrain math when landing!
          if (!pHandle.nearActive) {
            pHandle.farMesh.rotation.y += dt * 0.025;
          }
        }

        // Orbit moons
        for (const m of pHandle.moons) {
          const ang = m.orbitPhase + elapsed * m.orbitSpeed;
          m.mesh.position.set(
            Math.cos(ang) * m.orbitRadius,
            Math.sin(ang) * m.orbitRadius * Math.sin(m.orbitTilt),
            Math.sin(ang) * m.orbitRadius * Math.cos(m.orbitTilt),
          );
          m.mesh.rotation.y = ang;
        }

        // Auto-Discovery check when scanning within range
        const discoveryRange = p.radius * 4.6 + 170;
        if (distToPlanet <= discoveryRange && !this.discoveredPlanets.has(p.id)) {
          this.discoveredPlanets.set(p.id, {
            id: p.id,
            name: p.name,
            biome: p.biome,
            sector: p.sector,
            gx: p.gx,
            gy: p.gy,
            gz: p.gz,
            radius: p.radius,
            moonsCount: p.moons.length,
            hasRings: p.hasRings,
            temperatureC: p.temperatureC,
            primaryColor: p.primaryColor,
            atmosphereColor: p.atmosphereColor,
            landedOn: false,
            discoveredAt: Date.now(),
            isHomePlanet: false,
          });
          this.savePersistedDiscoveries();
          if (!newlyDiscovered) {
            newlyDiscovered = {
              id: p.id,
              name: p.name,
              biome: p.biome,
              moonsCount: p.moons.length,
              hasRings: p.hasRings,
              temperatureC: p.temperatureC,
              accentColor: p.atmosphereColor,
              kind: 'planet',
            };
          }
        }
      }

      // Cosmic features (Stations, Derelict Ships, Asteroid Belts)
      for (const feat of chunk.features) {
        const f = feat.descriptor;
        feat.group.position.set(
          f.gx - floatingOrigin.x,
          f.gy - floatingOrigin.y,
          f.gz - floatingOrigin.z,
        );

        if (feat.rotTarget) {
          feat.rotTarget.rotation.y += f.rotationSpeed * dt;
        } else if (f.kind === 'abandoned_ship') {
          feat.group.rotation.y += f.rotationSpeed * dt;
        }

        if (feat.beaconMat) {
          feat.beaconMat.emissiveIntensity = 1.1 + Math.sin(elapsed * 3.8 + f.seed) * 0.7;
        }

        if (feat.asteroidInst && feat.asteroidSeeds) {
          for (let i = 0; i < feat.asteroidSeeds.length; i++) {
            const a = feat.asteroidSeeds[i];
            const ang = a.angle + elapsed * 0.04;
            _dummy.position.set(Math.cos(ang) * a.radius, a.yOffset, Math.sin(ang) * a.radius);
            _dummy.rotation.set(elapsed * a.rotSpeed, elapsed * a.rotSpeed * 0.8, 0);
            _dummy.scale.setScalar(a.scale);
            _dummy.updateMatrix();
            feat.asteroidInst.setMatrixAt(i, _dummy.matrix);
          }
          feat.asteroidInst.instanceMatrix.needsUpdate = true;
        }

        // Discovery notification when flying near Space Station or Abandoned Ship
        if (f.kind !== 'asteroid_belt' && !this.discoveredFeatures.has(f.id)) {
          const distFeat = Math.hypot(
            galacticPos.x - f.gx,
            galacticPos.y - f.gy,
            galacticPos.z - f.gz,
          );
          if (distFeat <= 135) {
            this.discoveredFeatures.add(f.id);
            if (!newlyDiscovered) {
              newlyDiscovered = {
                id: f.id,
                name: f.name,
                biome: 'Alien',
                moonsCount: 0,
                hasRings: false,
                temperatureC: -270,
                accentColor: f.kind === 'space_station' ? '#38bdf8' : '#f59e0b',
                kind: f.kind === 'space_station' ? 'station' : 'ship',
              };
            }
          }
        }
      }

      // Billboards orient toward camera smoothly
      for (const neb of chunk.nebulae) {
        neb.mesh.position.set(
          neb.gx - floatingOrigin.x,
          neb.gy - floatingOrigin.y,
          neb.gz - floatingOrigin.z,
        );
        neb.mesh.lookAt(cameraPos);
        (neb.mesh.material as THREE.MeshBasicMaterial).opacity = 0.08 + spaceMix * 0.32;
      }
    }

    return newlyDiscovered;
  }

  public dispose(): void {
    for (const key of Array.from(this.loadedSectors.keys())) {
      this.unloadSector(key);
    }
    this.starGeo.dispose();
    this.starMat.dispose();
  }
}
