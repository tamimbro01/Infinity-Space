import * as THREE from 'three';
import { computeSphericalBasis } from './planetTerrain';
import type {
  AncientRuinSite,
  CreatureState,
  PlanetBiome,
  PlanetDescriptor,
  SurfaceResourceNode,
  Vec3,
} from './types';

const _up = new THREE.Vector3(0, 1, 0);
const _radial = new THREE.Vector3();
const _qBasis = new THREE.Quaternion();
const _qSpin = new THREE.Quaternion();
const _matBasis = new THREE.Matrix4();
const _negNorth = new THREE.Vector3();
const _moteDummy = new THREE.Object3D();

interface ResourceVisual {
  id: string;
  group: THREE.Group;
  coreGroup: THREE.Group;
  halo: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

interface RuinVisual {
  id: string;
  group: THREE.Group;
  runeRing: THREE.Mesh;
  coreCrystal: THREE.Mesh;
  shieldDome: THREE.Mesh;
  glowMat: THREE.MeshStandardMaterial;
  domeMat: THREE.MeshBasicMaterial;
}

interface CreatureVisual {
  id: string;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  limbs: THREE.Group[];
  bodyMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  shadowMesh: THREE.Mesh;
  baseEmissive: THREE.Color;
}

/**
 * Renders dynamic planetary surface entities (Alien Creatures, Ancient Ruins,
 * Harvestable Rare Crystals/Minerals, Scanner Pulse Wave, and Biome Atmosphere Particles)
 * aligned accurately to either Home Planet flat terrain or curved procedural spherical planets.
 */
export class PlanetSurfaceRenderer {
  public readonly root = new THREE.Group();

  private disposables: Array<{ dispose: () => void }> = [];
  private resourceVisuals: ResourceVisual[] = [];
  private ruinVisuals: RuinVisual[] = [];
  private creatureVisuals: CreatureVisual[] = [];

  // Scanner Pulse Ring effect
  private pulseRingMesh: THREE.Mesh;
  private pulseRingMat: THREE.MeshBasicMaterial;
  private pulseTimer = 0;
  private pulseOriginGal: Vec3 = { x: 0, y: 0, z: 0 };
  private pulseUp: Vec3 = { x: 0, y: 1, z: 0 };

  // Biome Atmospheric Particles (falling snow, rising embers, floating spores)
  private weatherInst: THREE.InstancedMesh;
  private weatherMat: THREE.MeshBasicMaterial;
  private weatherSeeds = Array.from({ length: 72 }, (_, i) => ({
    angle: (i / 72) * Math.PI * 2 + (i % 5) * 0.4,
    radius: 3 + (i % 19) * 1.45,
    heightPhase: (i * 0.173) % 1,
    speed: 0.28 + (i % 4) * 0.12,
    scale: 0.65 + (i % 3) * 0.35,
  }));
  private activeBiome: PlanetBiome = 'Desert';

  constructor() {
    const pulseGeo = new THREE.RingGeometry(0.85, 1.05, 36);
    pulseGeo.rotateX(-Math.PI / 2);
    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.pulseRingMesh = new THREE.Mesh(pulseGeo, this.pulseRingMat);
    this.pulseRingMesh.visible = false;
    this.root.add(this.pulseRingMesh);

    const weatherGeo = new THREE.OctahedronGeometry(0.085, 0);
    this.weatherMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.weatherInst = new THREE.InstancedMesh(
      weatherGeo,
      this.weatherMat,
      this.weatherSeeds.length,
    );
    this.weatherInst.frustumCulled = false;
    this.weatherInst.visible = false;
    this.root.add(this.weatherInst);
  }

  public triggerPulseWave(originGal: Vec3, upVec: Vec3): void {
    this.pulseTimer = 0.55;
    this.pulseOriginGal = { ...originGal };
    this.pulseUp = { ...upVec };
    this.pulseRingMesh.visible = true;
  }

  public rebuildForPlanet(
    planet: PlanetDescriptor,
    resources: SurfaceResourceNode[],
    ruins: AncientRuinSite[],
    creatures: CreatureState[],
  ): void {
    this.clearEntities();
    this.activeBiome = planet.biome;

    // Update biome weather particle color
    const weatherColorMap: Record<PlanetBiome, number> = {
      Desert: 0xfde68a,
      Jungle: 0xa3e635,
      Ice: 0xe0f2fe,
      Lava: 0xfb923c,
      Ocean: 0x7dd3fc,
      Crystal: 0xf0abfc,
      Alien: 0x5eead4,
    };
    this.weatherMat.color.setHex(weatherColorMap[planet.biome]);

    // 1. Build Harvestable Rare Crystals & Mineral Veins (composite 4-6 part clusters)
    const shardGeo = new THREE.ConeGeometry(0.24, 1.35, 5);
    shardGeo.translate(0, 0.67, 0);
    const oreGeo = new THREE.DodecahedronGeometry(0.46, 0);
    const baseRockGeo = new THREE.CylinderGeometry(0.68, 0.86, 0.24, 7);
    const baseRockMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.88,
      metalness: 0.15,
    });
    const haloGeo = new THREE.RingGeometry(0.86, 1.05, 22);
    haloGeo.rotateX(-Math.PI / 2);
    this.disposables.push(shardGeo, oreGeo, baseRockGeo, baseRockMat, haloGeo);

    for (const r of resources) {
      const group = new THREE.Group();
      group.scale.setScalar(r.scale);

      const base = new THREE.Mesh(baseRockGeo, baseRockMat);
      base.position.y = 0.1;
      base.receiveShadow = true;
      group.add(base);

      const coreGroup = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(r.color),
        emissive: new THREE.Color(r.color),
        emissiveIntensity: r.rarity === 'exotic' ? 1.1 : r.rarity === 'rare' ? 0.78 : 0.35,
        roughness: r.rarity === 'common' ? 0.55 : 0.2,
        metalness: r.rarity === 'common' ? 0.52 : 0.25,
        flatShading: true,
      });
      this.disposables.push(mat);

      if (r.rarity === 'common') {
        const oreOffsets: Array<[number, number, number, number]> = [
          [0, 0.36, 0, 1.0],
          [0.34, 0.26, 0.18, 0.72],
          [-0.3, 0.28, -0.2, 0.68],
        ];
        oreOffsets.forEach(([ox, oy, oz, os], idx) => {
          const chunk = new THREE.Mesh(oreGeo, mat);
          chunk.position.set(ox, oy, oz);
          chunk.scale.setScalar(os);
          chunk.rotation.set(idx * 0.7, idx * 1.1, 0.3);
          chunk.castShadow = true;
          coreGroup.add(chunk);
        });
      } else {
        const shardOffsets: Array<[number, number, number, number, number]> = [
          [0, 0.12, 0, 1.05, 0],
          [0.28, 0.08, 0.16, 0.78, 0.35],
          [-0.28, 0.08, 0.2, 0.74, -0.38],
          [0.08, 0.08, -0.28, 0.7, -0.25],
        ];
        shardOffsets.forEach(([sx, sy, sz, sc, tilt], idx) => {
          const shard = new THREE.Mesh(shardGeo, mat);
          shard.position.set(sx, sy, sz);
          shard.scale.setScalar(sc);
          shard.rotation.set(tilt * 0.7, idx * 1.2, tilt);
          shard.castShadow = true;
          coreGroup.add(shard);
        });
      }
      group.add(coreGroup);

      const haloMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(r.color),
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.y = 0.06;
      group.add(halo);
      this.disposables.push(haloMat);

      this.root.add(group);
      this.resourceVisuals.push({
        id: r.id,
        group,
        coreGroup,
        halo,
        mat,
      });
    }

    // 2. Build Composite Ancient Alien Ruins (6-part stepped altar, monolith pillars, rotating rune halo, sanctuary dome)
    const plinthGeo = new THREE.CylinderGeometry(2.4, 2.9, 0.45, 8);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.82,
      metalness: 0.22,
      flatShading: true,
    });
    const pillarGeo = new THREE.BoxGeometry(0.62, 3.8, 0.62);
    const archGeo = new THREE.BoxGeometry(3.4, 0.48, 0.7);
    const runeGeo = new THREE.TorusGeometry(1.05, 0.08, 8, 28);
    const relicGeo = new THREE.OctahedronGeometry(0.45, 0);
    const domeGeo = new THREE.SphereGeometry(9.8, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
    this.disposables.push(plinthGeo, stoneMat, pillarGeo, archGeo, runeGeo, relicGeo, domeGeo);

    for (const ruin of ruins) {
      const group = new THREE.Group();

      const plinth = new THREE.Mesh(plinthGeo, stoneMat);
      plinth.position.y = 0.22;
      plinth.receiveShadow = true;
      group.add(plinth);

      const leftPillar = new THREE.Mesh(pillarGeo, stoneMat);
      leftPillar.position.set(-1.35, 2.05, 0);
      leftPillar.rotation.z = -0.06;
      leftPillar.castShadow = true;
      group.add(leftPillar);

      const rightPillar = new THREE.Mesh(pillarGeo, stoneMat);
      rightPillar.position.set(1.35, 2.05, 0);
      rightPillar.rotation.z = 0.06;
      rightPillar.castShadow = true;
      group.add(rightPillar);

      const arch = new THREE.Mesh(archGeo, stoneMat);
      arch.position.set(0, 4.05, 0);
      arch.castShadow = true;
      group.add(arch);

      const glowMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(ruin.accentColor),
        emissive: new THREE.Color(ruin.accentColor),
        emissiveIntensity: 0.85,
        roughness: 0.22,
        metalness: 0.35,
      });
      this.disposables.push(glowMat);

      const runeRing = new THREE.Mesh(runeGeo, glowMat);
      runeRing.position.set(0, 2.25, 0);
      group.add(runeRing);

      const coreCrystal = new THREE.Mesh(relicGeo, glowMat);
      coreCrystal.position.set(0, 2.25, 0);
      group.add(coreCrystal);

      const domeMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const shieldDome = new THREE.Mesh(domeGeo, domeMat);
      shieldDome.visible = ruin.activated;
      group.add(shieldDome);
      this.disposables.push(domeMat);

      this.root.add(group);
      this.ruinVisuals.push({
        id: ruin.id,
        group,
        runeRing,
        coreCrystal,
        shieldDome,
        glowMat,
        domeMat,
      });
    }

    // 3. Build Composite Alien Creatures (distinct multi-part assemblies per archetype)
    const shadowGeo = new THREE.CircleGeometry(0.95, 16);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x090d1a,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    this.disposables.push(shadowGeo, shadowMat);

    for (const c of creatures) {
      const visual = this.buildCompositeCreature(c, shadowGeo, shadowMat);
      this.root.add(visual.group);
      this.creatureVisuals.push(visual);
    }
  }

  private buildCompositeCreature(
    c: CreatureState,
    shadowGeo: THREE.BufferGeometry,
    shadowMat: THREE.Material,
  ): CreatureVisual {
    const group = new THREE.Group();
    const bodyPivot = new THREE.Group();
    const headPivot = new THREE.Group();
    const limbs: THREE.Group[] = [];

    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.y = 0.04;
    shadowMesh.scale.setScalar(c.scale * (c.size === 'giant' ? 1.45 : 0.9));
    group.add(shadowMesh);

    const scaleWrap = new THREE.Group();
    scaleWrap.scale.setScalar(c.scale);
    group.add(scaleWrap);
    scaleWrap.add(bodyPivot);

    const baseEmissive = new THREE.Color(c.accentColor);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(c.primaryColor),
      roughness: 0.52,
      metalness: 0.14,
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0,
      flatShading: c.archetype === 'golem',
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: baseEmissive,
      emissive: baseEmissive.clone(),
      emissiveIntensity: 1.45,
      roughness: 0.18,
    });
    this.disposables.push(bodyMat, eyeMat);

    if (c.archetype === 'strider') {
      // Graceful 2-legged alien strider with sleek torso, crest, tail & twin antennae
      const torsoGeo = new THREE.CapsuleGeometry(0.32, 0.55, 6, 10);
      torsoGeo.rotateX(Math.PI * 0.42);
      const torso = new THREE.Mesh(torsoGeo, bodyMat);
      torso.position.set(0, 1.05, 0);
      torso.castShadow = true;
      bodyPivot.add(torso);

      const neckGeo = new THREE.CylinderGeometry(0.11, 0.18, 0.55, 8);
      const neck = new THREE.Mesh(neckGeo, bodyMat);
      neck.position.set(0, 0.35, 0.32);
      neck.rotation.x = 0.4;
      headPivot.position.set(0, 1.18, 0.34);
      headPivot.add(neck);

      const headGeo = new THREE.SphereGeometry(0.24, 10, 8);
      headGeo.scale(0.9, 0.85, 1.3);
      const head = new THREE.Mesh(headGeo, bodyMat);
      head.position.set(0, 0.58, 0.45);
      headPivot.add(head);

      const antGeo = new THREE.ConeGeometry(0.05, 0.42, 6);
      [-0.1, 0.1].forEach((ax) => {
        const ant = new THREE.Mesh(antGeo, eyeMat);
        ant.position.set(ax, 0.8, 0.42);
        ant.rotation.x = -0.3;
        headPivot.add(ant);
      });
      bodyPivot.add(headPivot);

      const legGeo = new THREE.CylinderGeometry(0.08, 0.05, 0.95, 7);
      legGeo.translate(0, -0.45, 0);
      [-0.24, 0.24].forEach((lx) => {
        const legPivot = new THREE.Group();
        legPivot.position.set(lx, 0.95, 0);
        const leg = new THREE.Mesh(legGeo, bodyMat);
        leg.castShadow = true;
        legPivot.add(leg);
        bodyPivot.add(legPivot);
        limbs.push(legPivot);
      });

      this.disposables.push(torsoGeo, neckGeo, headGeo, antGeo, legGeo);
    } else if (c.archetype === 'golem') {
      // Heavy Large Crystal/Rock Quadruped with glowing dorsal crystal cluster
      const shellGeo = new THREE.DodecahedronGeometry(0.75, 0);
      shellGeo.scale(1.15, 0.82, 1.3);
      const shell = new THREE.Mesh(shellGeo, bodyMat);
      shell.position.set(0, 0.98, 0);
      shell.castShadow = true;
      bodyPivot.add(shell);

      const spineGeo = new THREE.ConeGeometry(0.18, 0.68, 5);
      [-0.25, 0, 0.25].forEach((sz, i) => {
        const spike = new THREE.Mesh(spineGeo, eyeMat);
        spike.position.set(0, 1.52 - Math.abs(i - 1) * 0.12, sz);
        spike.rotation.x = -0.15 * (i - 1);
        bodyPivot.add(spike);
      });

      const headGeo = new THREE.BoxGeometry(0.55, 0.42, 0.52);
      headPivot.position.set(0, 0.96, 0.92);
      const head = new THREE.Mesh(headGeo, bodyMat);
      headPivot.add(head);
      const visorGeo = new THREE.BoxGeometry(0.42, 0.12, 0.12);
      const visor = new THREE.Mesh(visorGeo, eyeMat);
      visor.position.set(0, 0.06, 0.24);
      headPivot.add(visor);
      bodyPivot.add(headPivot);

      const legGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.78, 7);
      legGeo.translate(0, -0.38, 0);
      const legOffsets: Array<[number, number]> = [
        [-0.58, 0.56],
        [0.58, 0.56],
        [-0.58, -0.56],
        [0.58, -0.56],
      ];
      for (const [lx, lz] of legOffsets) {
        const lp = new THREE.Group();
        lp.position.set(lx, 0.78, lz);
        const lm = new THREE.Mesh(legGeo, bodyMat);
        lm.castShadow = true;
        lp.add(lm);
        bodyPivot.add(lp);
        limbs.push(lp);
      }

      this.disposables.push(shellGeo, spineGeo, headGeo, visorGeo, legGeo);
    } else if (c.archetype === 'stalker') {
      // Agile Hostile Predator: low crouched torso, fang mandible head, blade dorsal fins & 4 claws
      const bodyGeo = new THREE.CapsuleGeometry(0.32, 0.9, 6, 10);
      bodyGeo.rotateX(Math.PI * 0.5);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.set(0, 0.92, 0);
      body.castShadow = true;
      bodyPivot.add(body);

      const finGeo = new THREE.ConeGeometry(0.1, 0.55, 4);
      [-0.35, 0, 0.35].forEach((fz) => {
        const fin = new THREE.Mesh(finGeo, eyeMat);
        fin.position.set(0, 1.28, fz);
        fin.rotation.x = -0.45;
        bodyPivot.add(fin);
      });

      const tailGeo = new THREE.ConeGeometry(0.14, 1.0, 6);
      tailGeo.rotateX(-Math.PI * 0.45);
      const tail = new THREE.Mesh(tailGeo, bodyMat);
      tail.position.set(0, 0.98, -0.92);
      bodyPivot.add(tail);

      const headGeo = new THREE.ConeGeometry(0.32, 0.72, 6);
      headGeo.rotateX(Math.PI * 0.5);
      headPivot.position.set(0, 1.02, 0.78);
      const head = new THREE.Mesh(headGeo, bodyMat);
      headPivot.add(head);

      const eyeGeo = new THREE.SphereGeometry(0.075, 8, 6);
      [-0.14, 0.14].forEach((ex) => {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(ex, 0.08, 0.14);
        headPivot.add(eye);
      });
      bodyPivot.add(headPivot);

      const legGeo = new THREE.CylinderGeometry(0.09, 0.05, 0.85, 6);
      legGeo.translate(0, -0.42, 0);
      const legOffsets: Array<[number, number]> = [
        [-0.36, 0.44],
        [0.36, 0.44],
        [-0.36, -0.44],
        [0.36, -0.44],
      ];
      for (const [lx, lz] of legOffsets) {
        const lp = new THREE.Group();
        lp.position.set(lx, 0.84, lz);
        const lm = new THREE.Mesh(legGeo, bodyMat);
        lm.castShadow = true;
        lp.add(lm);
        bodyPivot.add(lp);
        limbs.push(lp);
      }

      this.disposables.push(bodyGeo, finGeo, tailGeo, headGeo, eyeGeo, legGeo);
    } else {
      // GIANT Leviathan: towering 6-legged alien colossus with horned crown & glowing energy core!
      const torsoGeo = new THREE.CapsuleGeometry(0.68, 1.4, 8, 12);
      torsoGeo.rotateX(Math.PI * 0.45);
      const torso = new THREE.Mesh(torsoGeo, bodyMat);
      torso.position.set(0, 1.48, 0);
      torso.castShadow = true;
      bodyPivot.add(torso);

      const coreGeo = new THREE.OctahedronGeometry(0.45, 0);
      const core = new THREE.Mesh(coreGeo, eyeMat);
      core.position.set(0, 1.75, 0.15);
      bodyPivot.add(core);

      const headGeo = new THREE.BoxGeometry(0.75, 0.65, 0.85);
      headPivot.position.set(0, 1.72, 1.28);
      const head = new THREE.Mesh(headGeo, bodyMat);
      headPivot.add(head);

      const hornGeo = new THREE.ConeGeometry(0.14, 0.85, 6);
      [-0.32, 0.32].forEach((hx) => {
        const horn = new THREE.Mesh(hornGeo, eyeMat);
        horn.position.set(hx, 0.45, 0.12);
        horn.rotation.set(0.35, 0, -hx * 0.6);
        headPivot.add(horn);
      });
      bodyPivot.add(headPivot);

      const legGeo = new THREE.CylinderGeometry(0.16, 0.22, 1.25, 7);
      legGeo.translate(0, -0.62, 0);
      const legOffsets: Array<[number, number]> = [
        [-0.75, 0.72],
        [0.75, 0.72],
        [-0.84, 0],
        [0.84, 0],
        [-0.75, -0.72],
        [0.75, -0.72],
      ];
      for (const [lx, lz] of legOffsets) {
        const lp = new THREE.Group();
        lp.position.set(lx, 1.25, lz);
        const lm = new THREE.Mesh(legGeo, bodyMat);
        lm.castShadow = true;
        lp.add(lm);
        bodyPivot.add(lp);
        limbs.push(lp);
      }

      this.disposables.push(torsoGeo, coreGeo, headGeo, hornGeo, legGeo);
    }

    return {
      id: c.id,
      group,
      bodyPivot,
      headPivot,
      limbs,
      bodyMat,
      eyeMat,
      shadowMesh,
      baseEmissive,
    };
  }

  private orientGroupOnPlanet(
    group: THREE.Object3D,
    gx: number,
    gy: number,
    gz: number,
    yaw: number,
    planet: PlanetDescriptor,
    floatingOrigin: Vec3,
  ): void {
    group.position.set(gx - floatingOrigin.x, gy - floatingOrigin.y, gz - floatingOrigin.z);
    if (planet.isHomePlanet) {
      group.rotation.set(0, yaw, 0);
      return;
    }
    _radial.set(gx - planet.gx, gy - planet.gy, gz - planet.gz).normalize();
    const basis = computeSphericalBasis({ x: _radial.x, y: _radial.y, z: _radial.z });
    _negNorth.copy(basis.north).negate();
    _matBasis.makeBasis(basis.east, basis.upVec, _negNorth);
    _qBasis.setFromRotationMatrix(_matBasis);
    _qSpin.setFromAxisAngle(_up, yaw);
    group.quaternion.copy(_qBasis).multiply(_qSpin);
  }

  public update(
    planet: PlanetDescriptor,
    resources: SurfaceResourceNode[],
    ruins: AncientRuinSite[],
    creatures: CreatureState[],
    floatingOrigin: Vec3,
    playerGalPos: Vec3,
    onFoot: boolean,
    elapsed: number,
    dt: number,
  ): void {
    // 1. Resources animation & visibility
    for (let i = 0; i < resources.length; i++) {
      const r = resources[i];
      const v = this.resourceVisuals[i];
      if (!v) continue;
      if (r.collected) {
        v.group.visible = false;
        continue;
      }
      v.group.visible = true;
      this.orientGroupOnPlanet(v.group, r.gx, r.gy, r.gz, i * 0.9, planet, floatingOrigin);
      v.coreGroup.position.y = Math.sin(elapsed * 2.2 + i) * 0.06;
      v.halo.rotation.z = elapsed * 0.7;
      v.mat.emissiveIntensity =
        (r.rarity === 'exotic' ? 1.0 : r.rarity === 'rare' ? 0.7 : 0.32) +
        Math.sin(elapsed * 3.0 + i) * 0.18;
    }

    // 2. Ancient Ruins animation & sanctuary dome
    for (let i = 0; i < ruins.length; i++) {
      const ruin = ruins[i];
      const v = this.ruinVisuals[i];
      if (!v) continue;
      this.orientGroupOnPlanet(v.group, ruin.gx, ruin.gy, ruin.gz, ruin.yaw, planet, floatingOrigin);
      const speed = ruin.activated ? 2.2 : 0.6;
      v.runeRing.rotation.y += dt * speed;
      v.runeRing.rotation.x = Math.sin(elapsed * 0.9 + i) * 0.18;
      v.coreCrystal.rotation.y -= dt * speed * 1.3;
      v.coreCrystal.position.y = 2.25 + Math.sin(elapsed * 2.5 + i) * 0.16;
      v.glowMat.emissiveIntensity = ruin.activated
        ? 1.9 + Math.sin(elapsed * 4.5) * 0.35
        : 0.75 + Math.sin(elapsed * 2.0 + i) * 0.2;
      v.shieldDome.visible = ruin.activated;
      if (ruin.activated) {
        v.domeMat.opacity = 0.1 + Math.sin(elapsed * 2.6) * 0.04;
      }
    }

    // 3. Alien Creatures animation (limb gait, idle bob, telegraph windup flash, KO shrink)
    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];
      const v = this.creatureVisuals[i];
      if (!v) continue;

      if (c.aiMode === 'defeated' && c.dissolveProgress >= 1) {
        v.group.visible = false;
        continue;
      }
      v.group.visible = true;

      this.orientGroupOnPlanet(v.group, c.gx, c.gy, c.gz, c.yaw, planet, floatingOrigin);

      if (c.aiMode === 'defeated') {
        const s = Math.max(0.01, 1 - c.dissolveProgress);
        v.bodyPivot.scale.set(s, s, s);
        v.shadowMesh.scale.setScalar(c.scale * s);
      } else {
        v.bodyPivot.scale.set(1, 1, 1);
      }

      const moving =
        c.aiMode === 'wander' || c.aiMode === 'chase' || c.aiMode === 'flee' || c.aiMode === 'lunge';
      const walkFreq = c.aiMode === 'chase' || c.aiMode === 'flee' ? 11.5 : 6.0;
      const walkAmp = moving ? (c.size === 'giant' ? 0.32 : 0.48) : 0.04;

      v.limbs.forEach((limb, lIdx) => {
        const phase = (lIdx % 2 === 0 ? 0 : Math.PI) + (lIdx >= 2 ? Math.PI * 0.5 : 0);
        limb.rotation.x = Math.sin(elapsed * walkFreq + c.patrolPhase + phase) * walkAmp;
      });

      if (c.aiMode === 'windup') {
        // Clear attack telegraph: crouch down, flash crimson-amber eyes & body tint
        v.bodyPivot.position.y = -0.18;
        v.headPivot.rotation.x = -0.35;
        v.bodyMat.emissive.setHex(0xdc2626);
        v.bodyMat.emissiveIntensity = 0.55 + Math.sin(elapsed * 24) * 0.35;
        v.eyeMat.emissive.setHex(0xfef08a);
        v.eyeMat.emissiveIntensity = 2.6;
      } else if (c.hitFlashTimer > 0) {
        v.bodyPivot.position.y = 0;
        v.bodyMat.emissive.setHex(0xffffff);
        v.bodyMat.emissiveIntensity = 0.85;
      } else {
        v.bodyPivot.position.y = Math.abs(Math.sin(elapsed * walkFreq + c.patrolPhase)) * (moving ? 0.08 : 0.02);
        v.headPivot.rotation.x = Math.sin(elapsed * 2.2 + c.patrolPhase) * 0.08;
        v.bodyMat.emissive.setHex(0x000000);
        v.bodyMat.emissiveIntensity = 0;
        v.eyeMat.emissive.copy(v.baseEmissive);
        v.eyeMat.emissiveIntensity = c.scanned ? 1.8 : 1.25;
      }
    }

    // 4. Scanner Pulse Ring expanding wave
    if (this.pulseTimer > 0) {
      this.pulseTimer = Math.max(0, this.pulseTimer - dt);
      const t = 1 - this.pulseTimer / 0.55;
      this.pulseRingMesh.visible = true;
      this.pulseRingMesh.position.set(
        this.pulseOriginGal.x - floatingOrigin.x,
        this.pulseOriginGal.y - floatingOrigin.y + 0.15,
        this.pulseOriginGal.z - floatingOrigin.z,
      );
      _qBasis.setFromUnitVectors(_up, _radial.set(this.pulseUp.x, this.pulseUp.y, this.pulseUp.z).normalize());
      this.pulseRingMesh.quaternion.copy(_qBasis);
      const rScale = 1 + t * 13.5;
      this.pulseRingMesh.scale.setScalar(rScale);
      this.pulseRingMat.opacity = (1 - t) * 0.85;
      if (this.pulseTimer === 0) {
        this.pulseRingMesh.visible = false;
      }
    }

    // 5. Biome Atmospheric Weather / Ambient Particles around explorer when on foot
    this.weatherInst.visible = onFoot;
    if (onFoot) {
      const basis = planet.isHomePlanet
        ? {
            east: new THREE.Vector3(1, 0, 0),
            north: new THREE.Vector3(0, 0, -1),
            upVec: new THREE.Vector3(0, 1, 0),
          }
        : computeSphericalBasis(
            new THREE.Vector3(
              playerGalPos.x - planet.gx,
              playerGalPos.y - planet.gy,
              playerGalPos.z - planet.gz,
            ).normalize(),
          );
      const px = playerGalPos.x - floatingOrigin.x;
      const py = playerGalPos.y - floatingOrigin.y;
      const pz = playerGalPos.z - floatingOrigin.z;

      const isFalling = this.activeBiome === 'Ice';
      const isRising = this.activeBiome === 'Lava';

      for (let i = 0; i < this.weatherSeeds.length; i++) {
        const s = this.weatherSeeds[i];
        const cycle = isFalling
          ? 1 - ((elapsed * s.speed + s.heightPhase) % 1)
          : isRising
            ? (elapsed * s.speed + s.heightPhase) % 1
            : 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * s.speed * 2 + s.heightPhase * 6.28));

        const h = cycle * 7.5;
        const driftAngle = s.angle + elapsed * 0.12;
        const ex = Math.cos(driftAngle) * s.radius;
        const nz = Math.sin(driftAngle) * s.radius;

        _moteDummy.position.set(
          px + basis.east.x * ex + basis.north.x * nz + basis.upVec.x * h,
          py + basis.east.y * ex + basis.north.y * nz + basis.upVec.y * h,
          pz + basis.east.z * ex + basis.north.z * nz + basis.upVec.z * h,
        );
        _moteDummy.rotation.set(elapsed + i, elapsed * 0.8, 0);
        _moteDummy.scale.setScalar(s.scale);
        _moteDummy.updateMatrix();
        this.weatherInst.setMatrixAt(i, _moteDummy.matrix);
      }
      this.weatherInst.instanceMatrix.needsUpdate = true;
    }
  }

  private clearEntities(): void {
    for (const r of this.resourceVisuals) this.root.remove(r.group);
    for (const r of this.ruinVisuals) this.root.remove(r.group);
    for (const c of this.creatureVisuals) this.root.remove(c.group);
    this.resourceVisuals = [];
    this.ruinVisuals = [];
    this.creatureVisuals = [];
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
  }

  public dispose(): void {
    this.clearEntities();
    this.pulseRingMesh.geometry.dispose();
    this.pulseRingMat.dispose();
    this.weatherInst.geometry.dispose();
    this.weatherMat.dispose();
  }
}
