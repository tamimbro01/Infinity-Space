import * as THREE from 'three';
import type {
  AlienShipState,
  HomingMissileState,
  ProjectileState,
  Vec3,
} from './types';

interface ShipMeshEntry {
  id: string;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  hullMat: THREE.MeshStandardMaterial;
  disposables: Array<{ dispose: () => void }>;
}

interface ExplosionEffect {
  active: boolean;
  gx: number;
  gy: number;
  gz: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

const _dummy = new THREE.Object3D();
const _velDir = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _color = new THREE.Color();

function buildAlienShipGroup(ship: AlienShipState): ShipMeshEntry {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const isRaider = ship.kind === 'raider';

  const hullMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(ship.primaryColor),
    roughness: 0.35,
    metalness: 0.72,
    fog: false,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.5,
    metalness: 0.65,
    fog: false,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(ship.accentColor),
    emissive: new THREE.Color(ship.accentColor),
    emissiveIntensity: 1.9,
    roughness: 0.18,
    fog: false,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color('#0ea5e9'),
    emissiveIntensity: 0.65,
    roughness: 0.12,
    metalness: 0.35,
    fog: false,
  });

  // 1. Primary Saucer / Interceptor Fuselage
  const saucerGeo = new THREE.CylinderGeometry(isRaider ? 2.4 : 1.7, isRaider ? 3.8 : 2.9, 1.3, 14);
  const saucer = new THREE.Mesh(saucerGeo, hullMat);
  saucer.castShadow = true;
  group.add(saucer);

  // 2. Armored Canopy Dome
  const domeGeo = new THREE.SphereGeometry(isRaider ? 1.8 : 1.35, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const dome = new THREE.Mesh(domeGeo, glassMat);
  dome.position.y = 0.52;
  group.add(dome);

  // 3. Rotating Glowing Plasma Rim
  const ringGeo = new THREE.TorusGeometry(isRaider ? 3.6 : 2.75, 0.24, 8, 22);
  ringGeo.rotateX(Math.PI / 2);
  const ringMesh = new THREE.Mesh(ringGeo, coreMat);
  ringMesh.position.y = -0.1;
  group.add(ringMesh);

  // 4. Forward Swept Wing Cannons & Ventral Thruster
  const wingGeo = new THREE.BoxGeometry(isRaider ? 6.8 : 5.2, 0.26, 1.45);
  const wings = new THREE.Mesh(wingGeo, darkTrimMat);
  wings.position.set(0, 0, -0.3);
  group.add(wings);

  const cannonGeo = new THREE.CylinderGeometry(0.18, 0.22, 2.2, 8);
  cannonGeo.rotateX(Math.PI / 2);
  const cannonL = new THREE.Mesh(cannonGeo, darkTrimMat);
  cannonL.position.set(isRaider ? -2.9 : -2.2, -0.1, 1.2);
  const cannonR = new THREE.Mesh(cannonGeo, darkTrimMat);
  cannonR.position.set(isRaider ? 2.9 : 2.2, -0.1, 1.2);
  group.add(cannonL, cannonR);

  const tipGeo = new THREE.SphereGeometry(0.24, 8, 8);
  const tipL = new THREE.Mesh(tipGeo, coreMat);
  tipL.position.set(isRaider ? -2.9 : -2.2, -0.1, 2.35);
  const tipR = new THREE.Mesh(tipGeo, coreMat);
  tipR.position.set(isRaider ? 2.9 : 2.2, -0.1, 2.35);
  const underCore = new THREE.Mesh(new THREE.SphereGeometry(isRaider ? 1.1 : 0.85, 10, 8), coreMat);
  underCore.position.y = -0.7;
  group.add(tipL, tipR, underCore);

  disposables.push(
    hullMat,
    darkTrimMat,
    coreMat,
    glassMat,
    saucerGeo,
    domeGeo,
    ringGeo,
    wingGeo,
    cannonGeo,
    tipGeo,
    underCore.geometry,
  );

  return {
    id: ship.id,
    group,
    ringMesh,
    coreMat,
    hullMat,
    disposables,
  };
}

export class CombatRenderer {
  public readonly root = new THREE.Group();
  private shipGroup = new THREE.Group();
  private shipMeshes = new Map<string, ShipMeshEntry>();

  // Pooled Projectiles InstancedMesh (64 crisp elongated laser beams)
  private projGeo: THREE.CylinderGeometry;
  private projMat: THREE.MeshBasicMaterial;
  private projInst: THREE.InstancedMesh;
  private maxProj = 64;

  // Pooled Missiles Group (12 elongated homing torpedoes)
  private missileGeo: THREE.ConeGeometry;
  private missileMat: THREE.MeshStandardMaterial;
  private missileInst: THREE.InstancedMesh;
  private missileFlameGeo: THREE.SphereGeometry;
  private missileFlameMat: THREE.MeshBasicMaterial;
  private missileFlameInst: THREE.InstancedMesh;
  private maxMissiles = 12;

  // Pooled Explosions & Muzzle Flashes (28 shockwave rings + compact flash cores)
  private explosions: ExplosionEffect[] = [];
  private expCursor = 0;
  private expGeo: THREE.SphereGeometry;
  private expMat: THREE.MeshBasicMaterial;
  private expInst: THREE.InstancedMesh;
  private ringGeo: THREE.TorusGeometry;
  private ringMat: THREE.MeshBasicMaterial;
  private ringInst: THREE.InstancedMesh;

  constructor() {
    this.root.add(this.shipGroup);

    this.projGeo = new THREE.CylinderGeometry(0.32, 0.38, 1.1, 8);
    this.projMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      fog: false,
    });
    this.projInst = new THREE.InstancedMesh(this.projGeo, this.projMat, this.maxProj);
    this.projInst.frustumCulled = false;
    this.root.add(this.projInst);

    this.missileGeo = new THREE.ConeGeometry(0.42, 2.3, 8);
    this.missileMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: new THREE.Color('#f97316'),
      emissiveIntensity: 0.75,
      roughness: 0.3,
      metalness: 0.5,
      fog: false,
    });
    this.missileInst = new THREE.InstancedMesh(this.missileGeo, this.missileMat, this.maxMissiles);
    this.missileInst.frustumCulled = false;

    this.missileFlameGeo = new THREE.SphereGeometry(0.48, 8, 6);
    this.missileFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.9,
      fog: false,
    });
    this.missileFlameInst = new THREE.InstancedMesh(
      this.missileFlameGeo,
      this.missileFlameMat,
      this.maxMissiles,
    );
    this.missileFlameInst.frustumCulled = false;
    this.root.add(this.missileInst, this.missileFlameInst);

    this.expGeo = new THREE.SphereGeometry(1, 12, 10);
    this.expMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      fog: false,
    });
    const expCount = 28;
    this.expInst = new THREE.InstancedMesh(this.expGeo, this.expMat, expCount);
    this.expInst.frustumCulled = false;

    this.ringGeo = new THREE.TorusGeometry(1, 0.08, 8, 28);
    this.ringGeo.rotateX(Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      fog: false,
    });
    this.ringInst = new THREE.InstancedMesh(this.ringGeo, this.ringMat, expCount);
    this.ringInst.frustumCulled = false;

    for (let i = 0; i < expCount; i++) {
      this.explosions.push({
        active: false,
        gx: 0,
        gy: 0,
        gz: 0,
        maxRadius: 1,
        life: 0,
        maxLife: 0.5,
        color: new THREE.Color('#fb923c'),
      });
    }
    this.root.add(this.expInst, this.ringInst);
  }

  public spawnExplosion(gx: number, gy: number, gz: number, radius: number, colorHex: string): void {
    const slot = this.explosions[this.expCursor];
    this.expCursor = (this.expCursor + 1) % this.explosions.length;
    slot.active = true;
    slot.gx = gx;
    slot.gy = gy;
    slot.gz = gz;
    slot.maxRadius = radius;
    slot.life = 0;
    slot.maxLife = radius > 25 ? 1.45 : radius > 8 ? 0.65 : radius <= 2.4 ? 0.16 : 0.34;
    slot.color.set(colorHex);
  }

  public syncShips(ships: AlienShipState[]): void {
    const keepIds = new Set(ships.map((s) => s.id));
    for (const [id, entry] of this.shipMeshes.entries()) {
      if (!keepIds.has(id)) {
        this.shipGroup.remove(entry.group);
        for (const d of entry.disposables) d.dispose();
        this.shipMeshes.delete(id);
      }
    }
    for (const ship of ships) {
      if (!this.shipMeshes.has(ship.id)) {
        const built = buildAlienShipGroup(ship);
        this.shipGroup.add(built.group);
        this.shipMeshes.set(ship.id, built);
      }
    }
  }

  public update(
    ships: AlienShipState[],
    projectiles: ProjectileState[],
    missiles: HomingMissileState[],
    floatingOrigin: Vec3,
    elapsed: number,
    dt: number,
  ): void {
    this.syncShips(ships);

    // 1. Update Alien Spaceship Transforms & Hit Flashes
    for (const s of ships) {
      const entry = this.shipMeshes.get(s.id);
      if (!entry) continue;
      if (s.destroyed && s.dissolveProgress >= 1) {
        entry.group.visible = false;
        continue;
      }
      entry.group.visible = true;
      entry.group.position.set(
        s.gx - floatingOrigin.x,
        s.gy - floatingOrigin.y,
        s.gz - floatingOrigin.z,
      );
      entry.group.rotation.set(
        Math.sin(elapsed * 1.9 + s.orbitAngle) * 0.12,
        s.yaw,
        Math.cos(elapsed * 2.1 + s.orbitAngle) * 0.12,
      );
      const scale = s.destroyed ? Math.max(0.01, 1 - s.dissolveProgress) : 1;
      entry.group.scale.setScalar(scale);
      entry.ringMesh.rotation.y += dt * 3.8;

      if (s.hitFlashTimer > 0) {
        entry.hullMat.emissive.set('#ffffff');
        entry.hullMat.emissiveIntensity = 1.4;
      } else {
        entry.hullMat.emissive.set('#000000');
        entry.hullMat.emissiveIntensity = 0;
      }
      entry.coreMat.emissiveIntensity = 1.5 + Math.sin(elapsed * 7 + s.orbitAngle) * 0.45;
    }

    // 2. Update Pooled Plasma Bolts
    for (let i = 0; i < this.maxProj; i++) {
      const p = projectiles[i];
      if (!p || !p.active) {
        _dummy.position.set(0, -9000, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.projInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      _dummy.position.set(
        p.gx - floatingOrigin.x,
        p.gy - floatingOrigin.y,
        p.gz - floatingOrigin.z,
      );
      _velDir.set(p.vx, p.vy, p.vz);
      if (_velDir.lengthSq() > 0.01) {
        _velDir.normalize();
        _quat.setFromUnitVectors(_upAxis, _velDir);
        _dummy.quaternion.copy(_quat);
      }
      const stretch = p.kind === 'rocket_laser' ? 13.5 : p.kind === 'player_rifle' ? 4.8 : 2.8;
      _dummy.scale.set(p.radius, p.radius * stretch, p.radius);
      _dummy.updateMatrix();
      this.projInst.setMatrixAt(i, _dummy.matrix);
      _color.set(p.color);
      this.projInst.setColorAt(i, _color);
    }
    this.projInst.instanceMatrix.needsUpdate = true;
    if (this.projInst.instanceColor) this.projInst.instanceColor.needsUpdate = true;

    // 3. Update Homing Missiles & Flame Exhaust
    for (let i = 0; i < this.maxMissiles; i++) {
      const m = missiles[i];
      if (!m || !m.active) {
        _dummy.position.set(0, -9000, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.missileInst.setMatrixAt(i, _dummy.matrix);
        this.missileFlameInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const lx = m.gx - floatingOrigin.x;
      const ly = m.gy - floatingOrigin.y;
      const lz = m.gz - floatingOrigin.z;
      _velDir.set(m.vx, m.vy, m.vz).normalize();
      _quat.setFromUnitVectors(_upAxis, _velDir);

      _dummy.position.set(lx, ly, lz);
      _dummy.quaternion.copy(_quat);
      _dummy.scale.setScalar(1.65);
      _dummy.updateMatrix();
      this.missileInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(
        lx - _velDir.x * 2.1,
        ly - _velDir.y * 2.1,
        lz - _velDir.z * 2.1,
      );
      _dummy.scale.setScalar(1.35 + Math.sin(elapsed * 32 + i) * 0.38);
      _dummy.updateMatrix();
      this.missileFlameInst.setMatrixAt(i, _dummy.matrix);
    }
    this.missileInst.instanceMatrix.needsUpdate = true;
    this.missileFlameInst.instanceMatrix.needsUpdate = true;

    // 4. Update Expanding Explosion Flash Cores & Shockwave Rings
    for (let i = 0; i < this.explosions.length; i++) {
      const e = this.explosions[i];
      if (!e.active) {
        _dummy.position.set(0, -9000, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.expInst.setMatrixAt(i, _dummy.matrix);
        this.ringInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      e.life += dt;
      if (e.life >= e.maxLife) {
        e.active = false;
        _dummy.position.set(0, -9000, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.expInst.setMatrixAt(i, _dummy.matrix);
        this.ringInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const t = e.life / e.maxLife;
      const easeOut = 1 - Math.pow(1 - t, 2.5);
      const fade = t > 0.65 ? Math.max(0.04, 1 - (t - 0.65) * 2.85) : 1;
      const coreScale = Math.min(e.maxRadius * 0.45, 16) * Math.max(0.12, easeOut) * fade;
      _dummy.position.set(
        e.gx - floatingOrigin.x,
        e.gy - floatingOrigin.y,
        e.gz - floatingOrigin.z,
      );
      _dummy.quaternion.identity();
      _dummy.scale.setScalar(coreScale);
      _dummy.updateMatrix();
      this.expInst.setMatrixAt(i, _dummy.matrix);
      this.expInst.setColorAt(i, e.color);

      const ringScale = e.maxRadius * Math.max(0.15, easeOut) * fade;
      _dummy.rotation.set(0.35 + t * 0.8, t * 1.4, 0.25);
      _dummy.scale.setScalar(ringScale);
      _dummy.updateMatrix();
      this.ringInst.setMatrixAt(i, _dummy.matrix);
      this.ringInst.setColorAt(i, e.color);
    }
    this.expInst.instanceMatrix.needsUpdate = true;
    if (this.expInst.instanceColor) this.expInst.instanceColor.needsUpdate = true;
    this.ringInst.instanceMatrix.needsUpdate = true;
    if (this.ringInst.instanceColor) this.ringInst.instanceColor.needsUpdate = true;
  }

  public dispose(): void {
    for (const entry of this.shipMeshes.values()) {
      for (const d of entry.disposables) d.dispose();
    }
    this.shipMeshes.clear();
    this.projGeo.dispose();
    this.projMat.dispose();
    this.missileGeo.dispose();
    this.missileMat.dispose();
    this.missileFlameGeo.dispose();
    this.missileFlameMat.dispose();
    this.expGeo.dispose();
    this.expMat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
  }
}
