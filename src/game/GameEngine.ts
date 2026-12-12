import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEffects } from './audio';
import { buildAstronautCharacter } from './astronaut';
import {
  COMBO_DECAY_SEC,
  PLANET_BASE_INTEGRITY,
  ROCKET_MAX_MISSILES,
  ROCKET_MISSILE_COOLDOWN_SEC,
  ROCKET_MISSILE_MAX_LIFE,
  ROCKET_MISSILE_RELOAD_SEC,
  ROCKET_MISSILE_SPEED,
  findAimedAlienShip,
  findAimedPlanet,
  findFallbackPlanetTarget,
  getComboRankLabel,
  spawnAlienShipsForPlanet,
  spawnMissileInPool,
  spawnProjectileInPool,
  stepAlienShipAI,
  stepCombatSimulation,
} from './combat';
import { CombatRenderer } from './combatRenderer';
import { applyScannerPulse, spawnPlanetCreatures, stepCreatureAI } from './creatures';
import { buildAlienDesertEnvironment } from './environment';
import {
  advanceMissionProgress,
  createEmptyInventory,
  createInitialMissions,
  evaluatePlanetQuestCompletion,
  generatePlanetQuest,
  generatePlanetSurfaceSites,
  getTotalResourceCount,
  rechargeSuitFromResources,
  stepSurvivalChallenge,
  synthesizeRocketFuel,
} from './exploration';
import {
  checkRocketProximity,
  computeLevelProgress,
  createInitialPlayerState,
  stepPlayerPhysics,
  stepSphericalPlayerPhysics,
  type SphericalWalkState,
} from './physics';
import { PlanetSurfaceRenderer } from './planetSurfaceRenderer';
import {
  computeSphericalBasis,
  evaluateFloatingOriginShift,
  findNearestPlanet,
  proceduralPlanetSurfaceRadius,
} from './planetTerrain';
import { buildRocketLaunchpadComplex } from './rocket';
import {
  ROCKET_BASE_CLEARANCE,
  canInitiatePlanetLanding,
  createInitialRocketState,
  extractAttitudeAngles,
  stepRocketPhysics,
} from './rocketPhysics';
import {
  LAUNCHPAD_POS,
  WORLD_BOUNDARY_RADIUS,
  effectiveGroundHeightAt,
  generateWorldLayout,
} from './terrainMath';
import {
  HOME_PLANET_ID,
  createHomePlanetDescriptor,
  galacticToSector,
} from './universe';
import { UniverseManager } from './universeManager';
import type {
  AimedPlanetInfo,
  AlienShipState,
  AncientRuinSite,
  CameraViewMode,
  CreatureState,
  DamagePopupTelemetry,
  DiscoveryToast,
  GalaxyPlanetSummary,
  GamePhaseState,
  HomingMissileState,
  HudTelemetry,
  InteractableHint,
  MinimapMarker,
  MissionRecord,
  PlanetBiome,
  PlanetDescriptor,
  PlanetQuestState,
  PlayerPhysicsState,
  ProjectileState,
  ResourceInventory,
  RocketInteractionState,
  RocketPhysicsState,
  SurfaceResourceNode,
  SurvivalState,
  TouchControlsInput,
  Vec3,
} from './types';

export interface GameEngineCallbacks {
  onPhaseChange: (phase: GamePhaseState) => void;
  onTelemetry: (telemetry: HudTelemetry) => void;
  onContextLostChange?: (lost: boolean) => void;
}

interface DustParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

const _projVec = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _camUpDesired = new THREE.Vector3(0, 1, 0);
const _cockpitWorldPos = new THREE.Vector3();
const _cockpitWorldLook = new THREE.Vector3();
const _rocketQuat = new THREE.Quaternion();
const _planetUp = new THREE.Vector3(0, 1, 0);
const _astroRootQuat = new THREE.Quaternion();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _dustDummy = new THREE.Object3D();
const _fogAtmoColor = new THREE.Color('#6fb7f7');
const _fogSpaceColor = new THREE.Color('#04091a');
const _rocketFwd = new THREE.Vector3();
const _rocketRight = new THREE.Vector3();
const _aimOrigin = new THREE.Vector3();
const _aimDir = new THREE.Vector3();
const _muzzleWorld = new THREE.Vector3();
const _evaCamFwd = new THREE.Vector3();
const _evaCamRight = new THREE.Vector3();
const _cannonUp = new THREE.Vector3();
const _cannonRight = new THREE.Vector3();
const _cannonFwd = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: GameEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private fogExp: THREE.FogExp2;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private envTexture: THREE.Texture;
  private clock: THREE.Clock;

  private worldLayout = generateWorldLayout();
  private environment: ReturnType<typeof buildAlienDesertEnvironment>;
  private universeManager: UniverseManager;
  private rocketComplex: ReturnType<typeof buildRocketLaunchpadComplex>;
  private astronaut: ReturnType<typeof buildAstronautCharacter>;
  private sound = new SoundEffects();

  private player: PlayerPhysicsState = createInitialPlayerState();
  private rocketPhysics: RocketPhysicsState = createInitialRocketState();
  private floatingOrigin: Vec3 = { x: 0, y: 0, z: 0 };
  private homePlanet: PlanetDescriptor = createHomePlanetDescriptor();
  private activePlanet: PlanetDescriptor = this.homePlanet;
  private sphericalWalk: SphericalWalkState | null = null;

  private phase: GamePhaseState = 'title';
  private rocketState: RocketInteractionState = 'idle';
  private cameraMode: CameraViewMode = 'cockpit';
  private boardingTimer = 0;
  private totalXp = 0;
  private launchpadDiscovered = false;
  private rocketBoardedOnce = false;
  private rocketLaunchedOnce = false;
  private spaceReachedOnce = false;

  // Phase 03 Navigation, Warp & Discovery state
  private targetDestinationId: string | null = null;
  private activeDiscoveryToast: DiscoveryToast | null = null;
  private discoveryToastTimer = 0;
  private warpTimer = 0;
  private warpTargetPlanetId: string | null = null;
  private sphericalBasisYaw = 0;
  private modalOpen = false;

  // Phase 04 Planet Surface, Creatures, Missions, Survival & Cargo State
  private surfaceRenderer: PlanetSurfaceRenderer;
  private planetSessions = new Map<
    string,
    {
      resources: SurfaceResourceNode[];
      ruins: AncientRuinSite[];
      creatures: CreatureState[];
      quest: PlanetQuestState;
    }
  >();
  private renderedSurfacePlanetId = '';
  private inventory: ResourceInventory = createEmptyInventory();
  private missions: MissionRecord[] = createInitialMissions();
  private discoveredBiomes = new Set<PlanetBiome>(['Desert']);
  private survivalState: SurvivalState = {
    hazard: 'none',
    temperatureC: 38,
    hazardLabel: 'Nominal',
    drainPerSec: 0,
    sheltered: false,
  };
  private pulseCooldown = 0;
  private pulseQueued = false;
  private landingQueued = false;
  private suitCritical = false;

  // Phase 05 Combat, EVA Spacewalk, Assisted Steering & Planet Destruction State
  private combatRenderer: CombatRenderer;
  private alienShipsByPlanet = new Map<string, AlienShipState[]>();
  private projectiles: ProjectileState[] = Array.from({ length: 64 }, () => ({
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
    color: '#38bdf8',
  }));
  private missiles: HomingMissileState[] = Array.from({ length: 12 }, () => ({
    active: false,
    gx: 0,
    gy: 0,
    gz: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    speed: ROCKET_MISSILE_SPEED,
    life: 0,
    maxLife: ROCKET_MISSILE_MAX_LIFE,
    targetKind: 'none',
    targetId: null,
    damage: 160,
  }));
  private planetIntegrity = new Map<string, number>();
  private missileAmmo = ROCKET_MAX_MISSILES;
  private missileReloadTimer = 0;
  private missileCooldown = 0;
  private primaryFireCooldown = 0;
  private rocketHp = 200;
  private rocketMaxHp = 200;
  private alienShipsDestroyed = 0;
  private planetsDestroyed = 0;
  private evaSpacewalk = false;
  private evaPos: Vec3 = { x: 0, y: 0, z: 0 };
  private evaVel: Vec3 = { x: 0, y: 0, z: 0 };
  private gunAimTimer = 0;
  private gunRecoil = 0;
  private aimedPlanetInfo: AimedPlanetInfo | null = null;
  private aimedShip: AlienShipState | null = null;
  private lastLoadedCandidates: PlanetDescriptor[] = [];
  private cockpitSteerPitch = 0;
  private cockpitSteerYaw = 0;
  private pointerDownPos = { x: 0, y: 0, active: false, button: 0 };
  private mouseLeftHeld = false;
  private fireQueued = false;
  private missileQueued = false;
  private touchFirePrev = false;
  private touchMissilePrev = false;

  // Fighting-Game Combo, Hitstop & Floating Damage Popups
  private hitstopTimer = 0;
  private comboCount = 0;
  private comboBest = 0;
  private comboTimer = 0;
  private popupSeq = 1;
  private floatingPopups: Array<{
    id: number;
    text: string;
    sublabel?: string;
    tone: DamagePopupTelemetry['tone'];
    gx: number;
    gy: number;
    gz: number;
    life: number;
    maxLife: number;
    jitterX: number;
  }> = [];

  // Camera state
  private cameraYaw = 0;
  private cameraPitch = 0.14;
  private cameraDistance = 7.9;
  private cameraPos = new THREE.Vector3(0, 4, 10);
  private cameraLook = new THREE.Vector3(0, 1.5, 0);
  private cameraShakeTrauma = 0;

  // Input state
  private keysPressed = new Set<string>();
  private jumpQueued = false;
  private interactQueued = false;
  private launchQueued = false;
  private exitRocketQueued = false;
  private isMouseDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchLookPointerId: number | null = null;
  private touchLookLastX = 0;
  private touchLookLastY = 0;
  private touchInput: TouchControlsInput = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpPressed: false,
    interactPressed: false,
    pulsePressed: false,
    firePressed: false,
    missilePressed: false,
    throttleDelta: 0,
    rollDelta: 0,
  };
  private touchJumpPrev = false;
  private touchInteractPrev = false;
  private touchPulsePrev = false;

  // Pooled dust ring buffer
  private dustParticles: DustParticle[] = [];
  private dustCursor = 0;
  private dustGeo: THREE.SphereGeometry;
  private dustMat: THREE.MeshStandardMaterial;
  private dustInst: THREE.InstancedMesh;

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private lastHudEmit = 0;
  private elapsed = 0;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: GameEngineCallbacks, autostart = false) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'infinity-space-canvas');

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.fogExp = new THREE.FogExp2('#6fb7f7', 0.0028);
    this.scene.fog = this.fogExp;

    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.25, 2400);

    // Mandatory Studio PBR Reflection Environment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    // Balanced Warm/Cool 3-Point Outdoor Lighting Rig (1 Shadow Caster)
    const hemiLight = new THREE.HemisphereLight('#87cefa', '#c25b28', 0.95);
    hemiLight.position.set(0, 60, 0);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2d4', 2.35);
    this.sunLight.position.set(28, 44, 24);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight('#fb923c', 0.55);
    rimLight.position.set(-28, 18, -32);
    this.scene.add(rimLight);

    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    // Build 3D World, Infinite Universe Manager, Rocket Launchpad, and Astronaut
    this.environment = buildAlienDesertEnvironment(this.worldLayout.landmarks, maxAnisotropy);
    this.scene.add(this.environment.root);

    this.universeManager = new UniverseManager(maxAnisotropy);
    this.scene.add(this.universeManager.root);

    this.surfaceRenderer = new PlanetSurfaceRenderer();
    this.scene.add(this.surfaceRenderer.root);

    this.combatRenderer = new CombatRenderer();
    this.scene.add(this.combatRenderer.root);

    this.rocketComplex = buildRocketLaunchpadComplex(this.isSoftwareGl, maxAnisotropy);
    this.scene.add(this.rocketComplex.root);

    this.astronaut = buildAstronautCharacter(this.isSoftwareGl);
    this.scene.add(this.astronaut.root);

    this.loadPersistedProgress();
    this.ensureSurfaceSession(this.homePlanet, { x: 0, y: 1, z: 0 });
    this.ensureAlienShips(this.homePlanet);

    // Pooled Dust Particle Ring Buffer (36 particles, zero GC)
    const dustCount = 36;
    this.dustGeo = new THREE.SphereGeometry(0.18, 7, 6);
    this.dustMat = new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      roughness: 0.92,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.dustInst = new THREE.InstancedMesh(this.dustGeo, this.dustMat, dustCount);
    this.dustInst.frustumCulled = false;
    for (let i = 0; i < dustCount; i++) {
      this.dustParticles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 0.001,
      });
      _dustDummy.position.set(0, -50, 0);
      _dustDummy.scale.setScalar(0.001);
      _dustDummy.updateMatrix();
      this.dustInst.setMatrixAt(i, _dustDummy.matrix);
    }
    this.scene.add(this.dustInst);

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.clock = new THREE.Clock();
    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Initial placement
    this.astronaut.updateAnimation(
      this.player,
      0,
      0.016,
      effectiveGroundHeightAt(this.player.x, this.player.z),
    );
    this.setPhase(autostart ? 'playing' : 'title');
    this.snapCameraToCurrentMode();
    this.emitTelemetry(true);

    this.startLoop();
  }

  public getMinimapMarkers(): MinimapMarker[] {
    return this.worldLayout.minimapMarkers;
  }

  public startGame(): void {
    this.sound.unlock();
    if (this.phase === 'title') {
      this.cameraYaw = 0;
      this.cameraPitch = 0.14;
      this.cameraDistance = 7.9;
      this.snapCameraToCurrentMode();
    }
    this.setPhase('playing');
    this.emitTelemetry(true);
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.exitPointerLock();
      this.clearInputs();
      this.sound.stopEngineAudio();
      this.setPhase('paused');
    }
  }

  public resumeGame(): void {
    this.sound.unlock();
    if (this.phase === 'paused') {
      this.clearInputs();
      this.setPhase('playing');
    }
  }

  public returnToTitle(): void {
    this.exitPointerLock();
    this.clearInputs();
    this.sound.stopEngineAudio();
    this.applyFloatingOrigin(0, 0, 0);
    this.rocketState = 'idle';
    this.rocketPhysics = createInitialRocketState();
    this.rocketHp = this.rocketMaxHp;
    this.missileAmmo = ROCKET_MAX_MISSILES;
    this.evaSpacewalk = false;
    this.activePlanet = this.homePlanet;
    this.sphericalWalk = null;
    this.warpTimer = 0;
    this.warpTargetPlanetId = null;
    this.cameraMode = 'cockpit';
    this.rocketComplex.setCockpitViewActive(false);
    this.syncRocketCollider();
    this.astronaut.root.visible = true;
    this.astronaut.root.quaternion.set(0, 0, 0, 1);
    this.player = createInitialPlayerState();
    this.camera.up.set(0, 1, 0);
    this.setPhase('title');
    this.emitTelemetry(true);
  }

  public resetToSpawn(): void {
    this.clearInputs();
    this.sound.stopEngineAudio();
    this.applyFloatingOrigin(0, 0, 0);
    this.rocketState = 'idle';
    this.rocketPhysics = createInitialRocketState();
    this.rocketHp = this.rocketMaxHp;
    this.missileAmmo = ROCKET_MAX_MISSILES;
    this.evaSpacewalk = false;
    this.activePlanet = this.homePlanet;
    this.sphericalWalk = null;
    this.warpTimer = 0;
    this.warpTargetPlanetId = null;
    this.cameraMode = 'cockpit';
    this.rocketComplex.setCockpitViewActive(false);
    this.syncRocketCollider();
    this.astronaut.root.visible = true;
    this.astronaut.root.quaternion.set(0, 0, 0, 1);
    this.player = createInitialPlayerState();
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;
    this.camera.up.set(0, 1, 0);
    this.snapCameraToCurrentMode();
    this.setPhase('playing');
    this.emitTelemetry(true);
  }

  public getGalaxyPlanets(): GalaxyPlanetSummary[] {
    const pos = this.getActiveGalacticPosition();
    return this.universeManager.getGalaxySummaries(pos);
  }

  public setTargetDestination(planetId: string | null): void {
    this.targetDestinationId = planetId;
    this.emitTelemetry(true);
  }

  public warpToPlanet(planetId: string): void {
    this.sound.unlock();
    if (this.rocketState !== 'boarded') return;
    const planet = this.universeManager.getPlanetById(planetId);
    if (!planet) return;

    this.targetDestinationId = planetId;
    this.warpTargetPlanetId = planetId;
    this.warpTimer = 0.85;
    this.sound.playIgnitionBlast();
    this.cameraShakeTrauma = 0.45;
    this.emitTelemetry(true);
  }

  public clearHeldControls(): void {
    this.clearInputs();
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.exitPointerLock();
      this.clearInputs();
    }
  }

  public triggerInteract(): void {
    this.sound.unlock();
    this.interactQueued = true;
  }

  public launchRocket(): void {
    this.sound.unlock();
    if (
      this.rocketState === 'boarded' &&
      (this.rocketPhysics.flightPhase === 'standby' ||
        this.rocketPhysics.flightPhase === 'landed')
    ) {
      this.launchQueued = true;
    }
  }

  public cycleCameraMode(): void {
    if (this.rocketState !== 'boarded') return;
    const order: CameraViewMode[] = ['cockpit', 'third-person', 'cinematic'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.setCameraMode(next);
  }

  public setCameraMode(mode: CameraViewMode): void {
    this.cameraMode = mode;
    this.rocketComplex.setCockpitViewActive(
      this.rocketState === 'boarded' && this.cameraMode === 'cockpit',
    );
    if (this.cameraMode !== 'cockpit') {
      this.camera.up.set(0, 1, 0);
    }
    this.emitTelemetry(true);
  }

  public adjustThrottle(delta: number): void {
    this.sound.unlock();
    if (
      this.rocketState === 'boarded' &&
      (this.rocketPhysics.flightPhase === 'launched' ||
        this.rocketPhysics.flightPhase === 'space')
    ) {
      this.rocketPhysics.throttle = THREE.MathUtils.clamp(
        this.rocketPhysics.throttle + delta,
        0,
        1,
      );
      this.emitTelemetry(true);
    }
  }

  public exitRocket(): void {
    this.sound.unlock();
    if (this.rocketState === 'boarded' && this.rocketPhysics.canExit) {
      this.exitRocketQueued = true;
    }
  }

  public initiateLanding(): void {
    this.sound.unlock();
    if (
      this.rocketState === 'boarded' &&
      canInitiatePlanetLanding(this.rocketPhysics, this.activePlanet)
    ) {
      this.landingQueued = true;
    }
  }

  public fireScannerPulse(): void {
    this.sound.unlock();
    if (this.rocketState === 'boarded' || this.rocketState === 'boarding' || this.suitCritical) {
      return;
    }
    this.pulseQueued = true;
  }

  public firePrimaryWeapon(): void {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.modalOpen || this.suitCritical) return;
    this.fireQueued = true;
  }

  public fireMissile(): void {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.modalOpen || this.rocketState !== 'boarded') return;
    this.missileQueued = true;
  }

  public toggleAutoFlyLock(): void {
    this.sound.unlock();
    if (this.rocketState !== 'boarded') return;
    if (
      this.rocketPhysics.flightPhase !== 'launched' &&
      this.rocketPhysics.flightPhase !== 'space'
    ) {
      return;
    }
    if (this.rocketPhysics.autoPilotTargetId) {
      this.rocketPhysics.autoPilotTargetId = null;
      this.emitTelemetry(true);
      return;
    }
    const candidateId = this.aimedPlanetInfo?.planet.id ?? this.targetDestinationId;
    if (candidateId) {
      this.rocketPhysics.autoPilotTargetId = candidateId;
      this.targetDestinationId = candidateId;
      this.sound.playDiscovery();
      this.emitTelemetry(true);
    }
  }

  public getProgressionSnapshot(): {
    missions: MissionRecord[];
    planetQuest: PlanetQuestState | null;
    inventory: ResourceInventory;
    fuel: number;
    maxFuel: number;
    health: number;
    maxHealth: number;
    energy: number;
    maxEnergy: number;
  } {
    const session = this.planetSessions.get(this.activePlanet.id);
    return {
      missions: this.missions.map((m) => ({ ...m })),
      planetQuest: session ? { ...session.quest } : null,
      inventory: { ...this.inventory },
      fuel: this.rocketPhysics.fuel,
      maxFuel: this.rocketPhysics.maxFuel,
      health: Math.round(this.player.health),
      maxHealth: this.player.maxHealth,
      energy: Math.round(this.player.energy),
      maxEnergy: this.player.maxEnergy,
    };
  }

  public synthesizeFuelFromCargo(): { success: boolean; message: string } {
    this.sound.unlock();
    const res = synthesizeRocketFuel(
      this.inventory,
      this.rocketPhysics.fuel,
      this.rocketPhysics.maxFuel,
    );
    if (res.success) {
      this.rocketPhysics.fuel = res.nextFuel;
      this.sound.playHarvest();
      this.savePersistedProgress();
      this.emitTelemetry(true);
    }
    return { success: res.success, message: res.message };
  }

  public rechargeSuitFromCargo(): { success: boolean; message: string } {
    this.sound.unlock();
    const res = rechargeSuitFromResources(
      this.inventory,
      this.player.energy,
      this.player.maxEnergy,
      this.player.health,
      this.player.maxHealth,
    );
    if (res.success) {
      this.player.energy = res.nextEnergy;
      this.player.health = res.nextHealth;
      this.sound.playHarvest();
      this.savePersistedProgress();
      this.emitTelemetry(true);
    }
    return { success: res.success, message: res.message };
  }

  public reviveAtRocket(): void {
    this.sound.unlock();
    this.suitCritical = false;
    this.player.health = this.player.maxHealth;
    this.player.energy = this.player.maxEnergy;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.vz = 0;
    if (this.activePlanet.isHomePlanet) {
      this.player.x = this.rocketPhysics.x;
      this.player.z = Math.min(WORLD_BOUNDARY_RADIUS - 3, this.rocketPhysics.z + 5.0);
      this.player.y = effectiveGroundHeightAt(this.player.x, this.player.z);
    } else if (this.sphericalWalk) {
      const rx = this.rocketPhysics.gx - this.activePlanet.gx;
      const ry = this.rocketPhysics.gy - this.activePlanet.gy;
      const rz = this.rocketPhysics.gz - this.activePlanet.gz;
      const rLen = Math.hypot(rx, ry, rz) || 1;
      const up = { x: rx / rLen, y: ry / rLen, z: rz / rLen };
      const basis = computeSphericalBasis(up);
      const exitDir = new THREE.Vector3(up.x, up.y, up.z)
        .addScaledVector(basis.north, -4.6 / Math.max(20, this.activePlanet.radius))
        .normalize();
      const surfR = proceduralPlanetSurfaceRadius(
        this.activePlanet,
        exitDir.x,
        exitDir.y,
        exitDir.z,
      );
      this.sphericalWalk.gx = this.activePlanet.gx + exitDir.x * surfR;
      this.sphericalWalk.gy = this.activePlanet.gy + exitDir.y * surfR;
      this.sphericalWalk.gz = this.activePlanet.gz + exitDir.z * surfR;
      this.sphericalWalk.vx = 0;
      this.sphericalWalk.vy = 0;
      this.sphericalWalk.vz = 0;
      this.sphericalWalk.radialUp = { x: exitDir.x, y: exitDir.y, z: exitDir.z };
      this.player.x = this.sphericalWalk.gx - this.floatingOrigin.x;
      this.player.y = this.sphericalWalk.gy - this.floatingOrigin.y;
      this.player.z = this.sphericalWalk.gz - this.floatingOrigin.z;
    }
    this.sound.playDiscovery();
    this.emitTelemetry(true);
  }

  public setTouchInput(next: Partial<TouchControlsInput>): void {
    Object.assign(this.touchInput, next);
  }

  public setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
  }

  private loadPersistedProgress(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem('infinity_space_phase4_v1');
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        totalXp?: number;
        inventory?: Partial<ResourceInventory>;
        missions?: Array<{ id: string; progress: number; completed: boolean }>;
        discoveredBiomes?: PlanetBiome[];
      };
      if (typeof parsed.totalXp === 'number') {
        this.totalXp = Math.max(0, parsed.totalXp);
      }
      if (parsed.inventory) {
        this.inventory = { ...createEmptyInventory(), ...parsed.inventory };
      }
      if (Array.isArray(parsed.missions)) {
        for (const saved of parsed.missions) {
          const target = this.missions.find((m) => m.id === saved.id);
          if (target) {
            target.progress = Math.min(target.target, saved.progress);
            target.completed = Boolean(saved.completed);
          }
        }
      }
      if (Array.isArray(parsed.discoveredBiomes)) {
        for (const b of parsed.discoveredBiomes) this.discoveredBiomes.add(b);
      }
    } catch {
      // Ignore malformed localStorage state
    }
  }

  private savePersistedProgress(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(
        'infinity_space_phase4_v1',
        JSON.stringify({
          totalXp: this.totalXp,
          inventory: this.inventory,
          missions: this.missions.map((m) => ({
            id: m.id,
            progress: m.progress,
            completed: m.completed,
          })),
          discoveredBiomes: Array.from(this.discoveredBiomes),
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  private ensureAlienShips(planet: PlanetDescriptor): AlienShipState[] {
    let ships = this.alienShipsByPlanet.get(planet.id);
    if (!ships) {
      ships = spawnAlienShipsForPlanet(planet, this.universeManager.getDestroyedPlanetIds());
      this.alienShipsByPlanet.set(planet.id, ships);
    }
    return ships;
  }

  private collectNearbyAlienShips(candidates: PlanetDescriptor[]): AlienShipState[] {
    const out: AlienShipState[] = [];
    const galPos = this.getActiveGalacticPosition();
    for (const p of candidates) {
      const dist = Math.hypot(p.gx - galPos.x, p.gy - galPos.y, p.gz - galPos.z);
      if (p.id === this.activePlanet.id || dist <= p.radius * 4 + 340) {
        const ships = this.ensureAlienShips(p);
        for (const s of ships) out.push(s);
      }
    }
    return out;
  }

  private ensureSurfaceSession(planet: PlanetDescriptor, landingDir: Vec3): {
    resources: SurfaceResourceNode[];
    ruins: AncientRuinSite[];
    creatures: CreatureState[];
    quest: PlanetQuestState;
  } {
    let session = this.planetSessions.get(planet.id);
    if (!session) {
      const sites = generatePlanetSurfaceSites(planet, landingDir);
      const creatures = spawnPlanetCreatures(planet, landingDir);
      const quest = generatePlanetQuest(planet);
      session = {
        resources: sites.resources,
        ruins: sites.ruins,
        creatures,
        quest,
      };
      this.planetSessions.set(planet.id, session);
    }

    if (this.renderedSurfacePlanetId !== planet.id) {
      this.renderedSurfacePlanetId = planet.id;
      this.surfaceRenderer.rebuildForPlanet(
        planet,
        session.resources,
        session.ruins,
        session.creatures,
      );
      if (planet.isHomePlanet) {
        // Add Home Planet ruin & mineral markers onto minimap once
        for (const ruin of session.ruins) {
          if (!this.worldLayout.minimapMarkers.some((m) => m.id === ruin.id)) {
            this.worldLayout.minimapMarkers.push({
              id: ruin.id,
              x: ruin.gx,
              z: ruin.gz,
              kind: 'ruin',
              discovered: ruin.discovered,
            });
          }
        }
        for (const res of session.resources) {
          if (!this.worldLayout.minimapMarkers.some((m) => m.id === res.id)) {
            this.worldLayout.minimapMarkers.push({
              id: res.id,
              x: res.gx,
              z: res.gz,
              kind: 'resource',
              discovered: res.collected,
            });
          }
        }
      }
    }
    return session;
  }

  private applyMissionProgress(missionId: string, amount: number, absolute = false): void {
    const res = advanceMissionProgress(this.missions, missionId, amount, absolute);
    if (res.xpEarned > 0) {
      this.totalXp += res.xpEarned;
      for (const completed of res.newlyCompleted) {
        this.inventory[completed.bonusResource] += completed.bonusAmount;
        this.activeDiscoveryToast = {
          id: `${completed.id}-${Date.now()}`,
          name: `Mission Complete: ${completed.title}`,
          biome: this.activePlanet.biome,
          moonsCount: 0,
          hasRings: false,
          temperatureC: completed.xpReward,
          accentColor: '#34d399',
          kind: 'quest',
        };
        this.discoveryToastTimer = 4.2;
      }
      this.sound.playDiscovery();
      this.savePersistedProgress();
    }
  }

  private syncRocketCollider(): void {
    const collider = this.worldLayout.colliders.find((c) => c.id === 'rocket-hull');
    if (collider) {
      collider.x = this.rocketPhysics.gx;
      collider.z = this.rocketPhysics.gz;
    }
  }

  private getActiveGalacticPosition(): Vec3 {
    if (this.rocketState === 'boarded' || this.rocketState === 'boarding') {
      return {
        x: this.rocketPhysics.gx,
        y: this.rocketPhysics.gy,
        z: this.rocketPhysics.gz,
      };
    }
    if (this.evaSpacewalk) {
      return {
        x: this.evaPos.x,
        y: this.evaPos.y,
        z: this.evaPos.z,
      };
    }
    if (this.sphericalWalk) {
      return {
        x: this.sphericalWalk.gx,
        y: this.sphericalWalk.gy,
        z: this.sphericalWalk.gz,
      };
    }
    return {
      x: this.floatingOrigin.x + this.player.x,
      y: this.floatingOrigin.y + this.player.y,
      z: this.floatingOrigin.z + this.player.z,
    };
  }

  private applyFloatingOrigin(nextOx: number, nextOy: number, nextOz: number): void {
    const dx = nextOx - this.floatingOrigin.x;
    const dy = nextOy - this.floatingOrigin.y;
    const dz = nextOz - this.floatingOrigin.z;

    this.floatingOrigin = { x: nextOx, y: nextOy, z: nextOz };

    this.rocketPhysics.x = this.rocketPhysics.gx - nextOx;
    this.rocketPhysics.y = this.rocketPhysics.gy - nextOy;
    this.rocketPhysics.z = this.rocketPhysics.gz - nextOz;

    if (this.evaSpacewalk) {
      this.player.x = this.evaPos.x - nextOx;
      this.player.y = this.evaPos.y - nextOy;
      this.player.z = this.evaPos.z - nextOz;
    } else if (this.sphericalWalk) {
      this.player.x = this.sphericalWalk.gx - nextOx;
      this.player.y = this.sphericalWalk.gy - nextOy;
      this.player.z = this.sphericalWalk.gz - nextOz;
    } else if (dx !== 0 || dy !== 0 || dz !== 0) {
      this.player.x -= dx;
      this.player.y -= dy;
      this.player.z -= dz;
    }

    if (dx !== 0 || dy !== 0 || dz !== 0) {
      this.cameraPos.x -= dx;
      this.cameraPos.y -= dy;
      this.cameraPos.z -= dz;
      this.cameraLook.x -= dx;
      this.cameraLook.y -= dy;
      this.cameraLook.z -= dz;
      for (const p of this.dustParticles) {
        if (p.active) {
          p.x -= dx;
          p.y -= dy;
          p.z -= dz;
        }
      }
      this.rocketComplex.shiftExhaustPools(dx, dy, dz);
    }

    this.environment.root.position.set(-nextOx, -nextOy, -nextOz);
    this.rocketComplex.setPadFloatingOrigin(nextOx, nextOy, nextOz);
  }

  private setPhase(next: GamePhaseState): void {
    this.phase = next;
    document.body.dataset.state = next;
    document.body.dataset.boarding =
      this.rocketState === 'boarded' || this.rocketState === 'boarding' ? 'true' : 'false';
    document.body.dataset.flightPhase = this.rocketPhysics.flightPhase;
    this.callbacks.onPhaseChange(next);
  }

  private exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  private clearInputs(): void {
    this.keysPressed.clear();
    this.isMouseDragging = false;
    this.mouseLeftHeld = false;
    this.pointerDownPos.active = false;
    this.jumpQueued = false;
    this.interactQueued = false;
    this.launchQueued = false;
    this.exitRocketQueued = false;
    this.pulseQueued = false;
    this.landingQueued = false;
    this.fireQueued = false;
    this.missileQueued = false;
    this.touchInput.moveX = 0;
    this.touchInput.moveY = 0;
    this.touchInput.jumpPressed = false;
    this.touchInput.interactPressed = false;
    this.touchInput.pulsePressed = false;
    this.touchInput.firePressed = false;
    this.touchInput.missilePressed = false;
    this.touchInput.throttleDelta = 0;
    this.touchInput.rollDelta = 0;
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.disposed) return;
    const code = e.code;

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (this.modalOpen) return;

    if (code === 'Escape' || code === 'KeyP') {
      e.preventDefault();
      if (this.phase === 'playing') this.pauseGame();
      else if (this.phase === 'paused') this.resumeGame();
      return;
    }

    if (this.phase !== 'playing') return;

    if (code === 'Space' && !e.repeat) {
      e.preventDefault();
      if (this.rocketState === 'boarded') {
        if (
          this.rocketPhysics.flightPhase === 'standby' ||
          this.rocketPhysics.flightPhase === 'landed'
        ) {
          this.launchQueued = true;
        }
      } else {
        this.jumpQueued = true;
      }
    }

    if (code === 'KeyE' && !e.repeat && this.rocketState !== 'boarded') {
      e.preventDefault();
      this.interactQueued = true;
    }

    if (code === 'KeyQ' && !e.repeat) {
      e.preventDefault();
      this.firePrimaryWeapon();
    }

    if (code === 'Enter' && !e.repeat && this.rocketState === 'boarded') {
      e.preventDefault();
      this.firePrimaryWeapon();
    }

    if (code === 'KeyB' && !e.repeat && this.rocketState === 'boarded') {
      e.preventDefault();
      this.fireMissile();
    }

    if (code === 'KeyT' && !e.repeat && this.rocketState === 'boarded') {
      e.preventDefault();
      this.toggleAutoFlyLock();
    }

    if (code === 'KeyR' && !e.repeat && this.rocketState !== 'boarded') {
      e.preventDefault();
      this.fireScannerPulse();
    }

    if (code === 'KeyL' && !e.repeat && this.rocketState === 'boarded') {
      e.preventDefault();
      this.initiateLanding();
    }

    if (code === 'KeyF' && !e.repeat && this.rocketState === 'boarded') {
      e.preventDefault();
      this.exitRocket();
    }

    if (code === 'KeyC' && !e.repeat && this.rocketState === 'boarded') {
      e.preventDefault();
      this.cycleCameraMode();
    }

    this.keysPressed.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.code);
  };

  private onWindowBlur = () => {
    this.clearInputs();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.clearInputs();
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;
    this.sound.unlock();

    if (e.pointerType === 'touch') {
      if (this.touchLookPointerId === null) {
        this.touchLookPointerId = e.pointerId;
        this.touchLookLastX = e.clientX;
        this.touchLookLastY = e.clientY;
      }
      return;
    }

    this.isMouseDragging = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerDownPos = {
      x: e.clientX,
      y: e.clientY,
      active: true,
      button: e.button,
    };

    if (e.button === 0 && !this.modalOpen) {
      this.mouseLeftHeld = true;
      this.fireQueued = true;
    } else if (e.button === 2 && !this.modalOpen && this.rocketState === 'boarded') {
      this.missileQueued = true;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;

    if (document.pointerLockElement === this.renderer.domElement) {
      this.cameraYaw -= e.movementX * 0.0032;
      this.cameraPitch = THREE.MathUtils.clamp(
        this.cameraPitch + e.movementY * 0.0026,
        -0.95,
        1.15,
      );
      return;
    }

    if (e.pointerType === 'touch' && e.pointerId === this.touchLookPointerId) {
      const dx = e.clientX - this.touchLookLastX;
      const dy = e.clientY - this.touchLookLastY;
      this.touchLookLastX = e.clientX;
      this.touchLookLastY = e.clientY;
      if (this.rocketState === 'boarded' && this.cameraMode === 'cockpit') {
        this.cockpitSteerYaw = THREE.MathUtils.clamp(this.cockpitSteerYaw - dx * 0.02, -1, 1);
        this.cockpitSteerPitch = THREE.MathUtils.clamp(this.cockpitSteerPitch - dy * 0.02, -1, 1);
      } else {
        this.cameraYaw -= dx * 0.0055;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.0042, -0.95, 1.15);
      }
      return;
    }

    if (this.isMouseDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (this.rocketState === 'boarded' && this.cameraMode === 'cockpit') {
        this.cockpitSteerYaw = THREE.MathUtils.clamp(this.cockpitSteerYaw - dx * 0.018, -1, 1);
        this.cockpitSteerPitch = THREE.MathUtils.clamp(this.cockpitSteerPitch - dy * 0.018, -1, 1);
      } else {
        this.cameraYaw -= dx * 0.0048;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.0038, -0.95, 1.15);
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch' && e.pointerId === this.touchLookPointerId) {
      this.touchLookPointerId = null;
    }
    if (e.pointerType !== 'touch') {
      if (e.button === 0) {
        this.mouseLeftHeld = false;
      }
      this.pointerDownPos.active = false;
      this.isMouseDragging = false;
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    this.cameraDistance = THREE.MathUtils.clamp(
      this.cameraDistance + e.deltaY * 0.005,
      4.5,
      13.5,
    );
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLostChange?.(true);
  };

  private onContextRestored = () => {
    this.callbacks.onContextLostChange?.(false);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
  }

  private spawnDustBurst(x: number, y: number, z: number, count: number, spreadSpeed: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.dustParticles[this.dustCursor];
      this.dustCursor = (this.dustCursor + 1) % this.dustParticles.length;
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.7;
      p.active = true;
      p.x = x + Math.cos(angle) * 0.2;
      p.y = y + 0.12;
      p.z = z + Math.sin(angle) * 0.2;
      p.vx = Math.cos(angle) * spreadSpeed * (0.6 + Math.random() * 0.5);
      p.vy = 0.8 + Math.random() * 1.1;
      p.vz = Math.sin(angle) * spreadSpeed * (0.6 + Math.random() * 0.5);
      p.life = 0;
      p.maxLife = 0.35 + Math.random() * 0.2;
      p.scale = 0.65 + Math.random() * 0.45;
    }
  }

  private updateDustParticles(dt: number): void {
    for (let i = 0; i < this.dustParticles.length; i++) {
      const p = this.dustParticles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dustDummy.position.set(0, -50, 0);
        _dustDummy.scale.setScalar(0.001);
        _dustDummy.updateMatrix();
        this.dustInst.setMatrixAt(i, _dustDummy.matrix);
        continue;
      }
      const t = p.life / p.maxLife;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 2.2 * dt;

      const s = p.scale * Math.sin(t * Math.PI);
      _dustDummy.position.set(p.x, p.y, p.z);
      _dustDummy.scale.setScalar(Math.max(0.01, s));
      _dustDummy.updateMatrix();
      this.dustInst.setMatrixAt(i, _dustDummy.matrix);
    }
    this.dustInst.instanceMatrix.needsUpdate = true;
  }

  private snapCameraToCurrentMode(): void {
    if (this.phase === 'title') {
      this.camera.up.set(0, 1, 0);
      this.cameraPos.set(5.8, 4.6, 10.2);
      this.cameraLook.set(0, 5.2, -26);
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(this.cameraLook);
      return;
    }

    if (this.rocketState === 'boarded' && this.cameraMode === 'cockpit') {
      this.rocketComplex.rocketGroup.updateMatrixWorld(true);
      _cockpitWorldPos
        .copy(this.rocketComplex.cockpitCameraLocalPos)
        .applyMatrix4(this.rocketComplex.rocketGroup.matrixWorld);
      _cockpitWorldLook
        .copy(this.rocketComplex.cockpitCameraLocalLook)
        .applyMatrix4(this.rocketComplex.rocketGroup.matrixWorld);
      _rocketQuat.set(
        this.rocketPhysics.qx,
        this.rocketPhysics.qy,
        this.rocketPhysics.qz,
        this.rocketPhysics.qw,
      );
      _camUpDesired.set(0, 1, 0).applyQuaternion(_rocketQuat).normalize();
      this.camera.up.copy(_camUpDesired);
      this.cameraPos.copy(_cockpitWorldPos);
      this.cameraLook.copy(_cockpitWorldLook);
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(this.cameraLook);
      return;
    }

    if (this.rocketState === 'boarded') {
      if (this.activePlanet.isHomePlanet) {
        this.camera.up.set(0, 1, 0);
        const offsetX = Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * 17.5;
        const offsetY = Math.sin(this.cameraPitch) * 17.5 + 3.8;
        const offsetZ = Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * 17.5;
        this.cameraPos.set(
          this.rocketPhysics.x + offsetX,
          this.rocketPhysics.y + offsetY,
          this.rocketPhysics.z + offsetZ,
        );
        this.cameraLook.set(this.rocketPhysics.x, this.rocketPhysics.y + 3.8, this.rocketPhysics.z);
      } else {
        const rx = this.rocketPhysics.gx - this.activePlanet.gx;
        const ry = this.rocketPhysics.gy - this.activePlanet.gy;
        const rz = this.rocketPhysics.gz - this.activePlanet.gz;
        const rLen = Math.hypot(rx, ry, rz) || 1;
        const upVec = new THREE.Vector3(rx / rLen, ry / rLen, rz / rLen);
        const basis = computeSphericalBasis({ x: upVec.x, y: upVec.y, z: upVec.z });
        const sinCam = Math.sin(this.cameraYaw);
        const cosCam = Math.cos(this.cameraYaw);
        const camFwd = basis.north.clone().multiplyScalar(cosCam).addScaledVector(basis.east, -sinCam);
        this.camera.up.set(0, 1, 0);
        this.cameraPos
          .set(this.rocketPhysics.x, this.rocketPhysics.y, this.rocketPhysics.z)
          .addScaledVector(camFwd, -Math.cos(this.cameraPitch) * 18.0)
          .addScaledVector(basis.upVec, Math.sin(this.cameraPitch) * 18.0 + 4.0);
        this.cameraLook
          .set(this.rocketPhysics.x, this.rocketPhysics.y, this.rocketPhysics.z)
          .addScaledVector(basis.upVec, 2.5);
      }
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(this.cameraLook);
      return;
    }

    if (this.sphericalWalk && !this.activePlanet.isHomePlanet) {
      const basis = computeSphericalBasis(this.sphericalWalk.radialUp);
      const sinCam = Math.sin(this.cameraYaw);
      const cosCam = Math.cos(this.cameraYaw);
      const camFwd = basis.north.clone().multiplyScalar(cosCam).addScaledVector(basis.east, -sinCam);
      this.camera.up.copy(basis.upVec);
      this.cameraPos
        .set(this.player.x, this.player.y, this.player.z)
        .addScaledVector(camFwd, -Math.cos(this.cameraPitch) * this.cameraDistance)
        .addScaledVector(basis.upVec, Math.sin(this.cameraPitch) * this.cameraDistance + 1.85);
      this.cameraLook
        .set(this.player.x, this.player.y, this.player.z)
        .addScaledVector(basis.upVec, 1.95);
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(this.cameraLook);
      return;
    }

    this.camera.up.set(0, 1, 0);
    const offsetX = Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * this.cameraDistance;
    const offsetY = Math.sin(this.cameraPitch) * this.cameraDistance + 1.8;
    const offsetZ = Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * this.cameraDistance;

    this.cameraPos.set(this.player.x + offsetX, this.player.y + offsetY, this.player.z + offsetZ);
    this.cameraLook.set(this.player.x, this.player.y + 2.25, this.player.z);
    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraLook);
  }

  private performRocketExit(): void {
    if (this.rocketState !== 'boarded' || !this.rocketPhysics.canExit) return;

    this.rocketState = 'ready';
    this.rocketPhysics.autoPilotTargetId = null;
    document.body.dataset.boarding = 'false';
    this.rocketComplex.setCockpitViewActive(false);
    this.sound.stopEngineAudio();
    this.astronaut.root.visible = true;

    // Outer Space / Airborne EVA Spacewalk Exit!
    const isSpaceOrAirExit =
      !this.rocketPhysics.grounded &&
      (this.rocketPhysics.flightPhase === 'launched' ||
        this.rocketPhysics.flightPhase === 'space');

    if (isSpaceOrAirExit) {
      this.evaSpacewalk = true;
      this.sphericalWalk = null;
      this.rocketPhysics.throttle = 0;
      this.rocketPhysics.engineActive = false;
      this.rocketPhysics.vx *= 0.04;
      this.rocketPhysics.vy *= 0.04;
      this.rocketPhysics.vz *= 0.04;

      _rocketQuat.set(
        this.rocketPhysics.qx,
        this.rocketPhysics.qy,
        this.rocketPhysics.qz,
        this.rocketPhysics.qw,
      );
      _rocketRight.set(1, 0, 0).applyQuaternion(_rocketQuat).normalize();
      this.evaPos = {
        x: this.rocketPhysics.gx + _rocketRight.x * 6.2,
        y: this.rocketPhysics.gy + 1.8,
        z: this.rocketPhysics.gz + _rocketRight.z * 6.2,
      };
      this.evaVel = { x: 0, y: 0, z: 0 };
      this.player.x = this.evaPos.x - this.floatingOrigin.x;
      this.player.y = this.evaPos.y - this.floatingOrigin.y;
      this.player.z = this.evaPos.z - this.floatingOrigin.z;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.vz = 0;
      this.player.speed = 0;
      this.player.grounded = false;
      this.player.yaw = this.cameraYaw;
      this.astronaut.root.quaternion.set(0, 0, 0, 1);
      this.camera.up.set(0, 1, 0);
      this.cameraPitch = 0.08;
      this.snapCameraToCurrentMode();
      this.sound.playDisembark();
      this.emitTelemetry(true);
      return;
    }

    this.evaSpacewalk = false;
    const landedPlanet =
      this.universeManager.getPlanetById(this.rocketPhysics.landedPlanetId) ?? this.activePlanet;

    if (landedPlanet.isHomePlanet) {
      this.sphericalWalk = null;
      this.applyFloatingOrigin(0, 0, 0);
      const rawX = this.rocketPhysics.gx;
      const rawZ = this.rocketPhysics.gz + 4.8;
      const dist = Math.hypot(rawX, rawZ);
      const clampScale = dist > WORLD_BOUNDARY_RADIUS - 3 ? (WORLD_BOUNDARY_RADIUS - 3) / dist : 1;
      this.player.x = rawX * clampScale;
      this.player.z = rawZ * clampScale;
      this.player.y = effectiveGroundHeightAt(this.player.x, this.player.z);
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.vz = 0;
      this.player.yaw = 0;
      this.astronaut.root.quaternion.set(0, 0, 0, 1);
      this.ensureSurfaceSession(landedPlanet, { x: 0, y: 1, z: 0 });
    } else {
      // Disembark onto procedural spherical planet surface beside the landed rocket!
      const rx = this.rocketPhysics.gx - landedPlanet.gx;
      const ry = this.rocketPhysics.gy - landedPlanet.gy;
      const rz = this.rocketPhysics.gz - landedPlanet.gz;
      const rLen = Math.hypot(rx, ry, rz) || 1;
      const up = { x: rx / rLen, y: ry / rLen, z: rz / rLen };
      const basis = computeSphericalBasis(up);

      const exitDir = new THREE.Vector3(up.x, up.y, up.z)
        .multiplyScalar(1)
        .addScaledVector(basis.north, -4.6 / Math.max(20, landedPlanet.radius))
        .normalize();
      const surfR = proceduralPlanetSurfaceRadius(landedPlanet, exitDir.x, exitDir.y, exitDir.z);
      const gx = landedPlanet.gx + exitDir.x * surfR;
      const gy = landedPlanet.gy + exitDir.y * surfR;
      const gz = landedPlanet.gz + exitDir.z * surfR;

      this.sphericalWalk = {
        gx,
        gy,
        gz,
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
        radialUp: { x: exitDir.x, y: exitDir.y, z: exitDir.z },
      };

      this.player.x = gx - this.floatingOrigin.x;
      this.player.y = gy - this.floatingOrigin.y;
      this.player.z = gz - this.floatingOrigin.z;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.vz = 0;
      this.player.speed = 0;
      this.player.grounded = true;
      this.ensureSurfaceSession(landedPlanet, { x: up.x, y: up.y, z: up.z });
    }

    this.sphericalBasisYaw = 0;
    if (!landedPlanet.isHomePlanet && this.sphericalWalk) {
      const basis = computeSphericalBasis(this.sphericalWalk.radialUp);
      this.camera.up.copy(basis.upVec);
    } else {
      this.camera.up.set(0, 1, 0);
    }
    this.cameraYaw = 0;
    this.cameraPitch = 0.14;
    this.snapCameraToCurrentMode();
    this.sound.playDisembark();
    this.emitTelemetry(true);
  }

  private startBoardingSequence(): void {
    if (this.rocketState === 'boarding' || this.rocketState === 'boarded') return;
    this.rocketState = 'boarding';
    this.boardingTimer = 0;
    document.body.dataset.boarding = 'true';
    this.sound.playBoardRocket();
    this.cameraShakeTrauma = 0.22;
    if (!this.rocketBoardedOnce) {
      this.rocketBoardedOnce = true;
      this.totalXp += 60;
    }
    this.emitTelemetry(true);
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    if (this.discoveryToastTimer > 0) {
      this.discoveryToastTimer = Math.max(0, this.discoveryToastTimer - dt);
      if (this.discoveryToastTimer === 0) {
        this.activeDiscoveryToast = null;
      }
    }

    // Complete Hyperspace Warp jump when timer completes
    if (this.warpTimer > 0 && this.warpTargetPlanetId) {
      this.warpTimer = Math.max(0, this.warpTimer - dt);
      if (this.warpTimer === 0) {
        const target = this.universeManager.getPlanetById(this.warpTargetPlanetId);
        this.warpTargetPlanetId = null;
        if (target) {
          if (target.isHomePlanet) {
            this.applyFloatingOrigin(0, 0, 0);
            this.rocketPhysics.gx = LAUNCHPAD_POS.x;
            this.rocketPhysics.gy = 145;
            this.rocketPhysics.gz = LAUNCHPAD_POS.z + 18;
            this.rocketPhysics.vx = 0;
            this.rocketPhysics.vy = -4;
            this.rocketPhysics.vz = 0;
            this.rocketPhysics.qx = 0;
            this.rocketPhysics.qy = 0;
            this.rocketPhysics.qz = 0;
            this.rocketPhysics.qw = 1;
            this.rocketPhysics.flightPhase = 'launched';
          } else {
            const orbitDist = target.radius * 2.1 + 48;
            this.rocketPhysics.gx = target.gx;
            this.rocketPhysics.gy = target.gy + orbitDist * 0.14;
            this.rocketPhysics.gz = target.gz + orbitDist * 0.99;
            this.rocketPhysics.vx = 0;
            this.rocketPhysics.vy = 0;
            this.rocketPhysics.vz = 0;
            this.rocketPhysics.throttle = 0;
            this.rocketPhysics.engineActive = false;
            this.rocketPhysics.grounded = false;
            this.rocketPhysics.canExit = true;
            this.rocketPhysics.flightPhase = 'space';
            document.body.dataset.flightPhase = this.rocketPhysics.flightPhase;
            // Frame rocket nose and camera straight toward the destination planet
            _planetUp
              .set(
                target.gx - this.rocketPhysics.gx,
                target.gy - this.rocketPhysics.gy,
                target.gz - this.rocketPhysics.gz,
              )
              .normalize();
            _rocketQuat.setFromUnitVectors(_worldUp, _planetUp);
            this.rocketPhysics.qx = _rocketQuat.x;
            this.rocketPhysics.qy = _rocketQuat.y;
            this.rocketPhysics.qz = _rocketQuat.z;
            this.rocketPhysics.qw = _rocketQuat.w;
            this.cameraYaw = 0;
            this.cameraPitch = 0.14;
            this.applyFloatingOrigin(
              this.rocketPhysics.gx,
              this.rocketPhysics.gy,
              this.rocketPhysics.gz,
            );
          }
          this.activePlanet = target;
          this.snapCameraToCurrentMode();
          this.sound.playDiscovery();
          this.emitTelemetry(true);
        }
      }
    }

    const galPos = this.getActiveGalacticPosition();
    const candidates = [this.homePlanet, ...this.universeManager.getLoadedPlanets()];
    this.lastLoadedCandidates = candidates;
    const nearestInfo = findNearestPlanet(galPos.x, galPos.y, galPos.z, candidates);
    if (nearestInfo.planet) {
      this.activePlanet = nearestInfo.planet;
    }

    // Floating-Origin Precision Management (keeps WebGL local coordinates near 0,0,0)
    const nearHomeFlat =
      this.activePlanet.isHomePlanet &&
      Math.hypot(galPos.x, galPos.z) < 150 &&
      galPos.y < 165;
    if (
      nearHomeFlat &&
      (this.floatingOrigin.x !== 0 ||
        this.floatingOrigin.y !== 0 ||
        this.floatingOrigin.z !== 0)
    ) {
      this.applyFloatingOrigin(0, 0, 0);
    } else if (this.rocketState === 'boarded' || this.evaSpacewalk) {
      const refGx = this.evaSpacewalk ? this.evaPos.x : this.rocketPhysics.gx;
      const refGy = this.evaSpacewalk ? this.evaPos.y : this.rocketPhysics.gy;
      const refGz = this.evaSpacewalk ? this.evaPos.z : this.rocketPhysics.gz;
      const shift = evaluateFloatingOriginShift(
        refGx - this.floatingOrigin.x,
        refGy - this.floatingOrigin.y,
        refGz - this.floatingOrigin.z,
        refGx,
        refGy,
        refGz,
        nearHomeFlat,
      );
      if (shift.shifted) {
        this.applyFloatingOrigin(shift.shiftX, shift.shiftY, shift.shiftZ);
      }
    }

    const spaceMix = 1 - this.rocketPhysics.atmosphereFactor;

    // Blend atmosphere & fog color to match nearest procedural planet (or Home Aurelia Prime)
    if (this.activePlanet.isHomePlanet) {
      this.environment.setAtmosphereColors('#8ec5fc', '#1d6be8');
      _fogAtmoColor.set('#6fb7f7');
    } else {
      this.environment.setAtmosphereColors(
        this.activePlanet.fogColor,
        this.activePlanet.primaryColor,
      );
      _fogAtmoColor.set(this.activePlanet.fogColor);
    }

    this.environment.update(this.elapsed, dt, spaceMix);

    // Keep Sky Dome centered around camera even as floating origin shifts across sectors
    this.environment.skyDome.position.set(
      this.floatingOrigin.x + this.cameraPos.x,
      this.floatingOrigin.y + this.cameraPos.y,
      this.floatingOrigin.z + this.cameraPos.z,
    );

    const newDiscovery = this.universeManager.update(
      this.getActiveGalacticPosition(),
      this.floatingOrigin,
      spaceMix,
      dt,
      this.elapsed,
      this.camera.position,
    );
    if (newDiscovery) {
      this.activeDiscoveryToast = newDiscovery;
      this.discoveryToastTimer = 4.6;
      this.totalXp += newDiscovery.kind === 'planet' ? 90 : 65;
      if (newDiscovery.kind === 'planet') {
        this.discoveredBiomes.add(newDiscovery.biome);
        this.applyMissionProgress('mission_biomes', this.discoveredBiomes.size, true);
      }
      this.savePersistedProgress();
      this.sound.playDiscovery();
      this.emitTelemetry(true);
    }

    // Smoothly transition atmospheric fog & sky exposure into outer space
    this.fogExp.density = 0.0028 * this.rocketPhysics.atmosphereFactor;
    this.fogExp.color.copy(_fogAtmoColor).lerp(_fogSpaceColor, spaceMix);

    const prox = this.computeRocketProximity();
    this.rocketComplex.update(
      this.elapsed,
      dt,
      this.rocketState,
      prox.distance,
      this.rocketPhysics,
    );
    this.updateDustParticles(dt);

    // Ensure active planet surface session (Home or Landed Procedural World) is built & animated
    const activeSurfaceVisible =
      this.activePlanet.isHomePlanet ||
      this.rocketPhysics.flightPhase === 'landed' ||
      this.rocketPhysics.flightPhase === 'landing' ||
      this.rocketState !== 'boarded';
    this.surfaceRenderer.root.visible = activeSurfaceVisible;
    const activeSession = activeSurfaceVisible
      ? this.ensureSurfaceSession(
          this.activePlanet,
          this.activePlanet.isHomePlanet
            ? { x: 0, y: 1, z: 0 }
            : (() => {
                const dx = this.rocketPhysics.gx - this.activePlanet.gx;
                const dy = this.rocketPhysics.gy - this.activePlanet.gy;
                const dz = this.rocketPhysics.gz - this.activePlanet.gz;
                const l = Math.hypot(dx, dy, dz) || 1;
                return { x: dx / l, y: dy / l, z: dz / l };
              })(),
        )
      : null;

    if (activeSession) {
      this.surfaceRenderer.update(
        this.activePlanet,
        activeSession.resources,
        activeSession.ruins,
        activeSession.creatures,
        this.floatingOrigin,
        galPos,
        this.phase === 'playing' && this.rocketState !== 'boarded' && this.rocketState !== 'boarding',
        this.elapsed,
        dt,
      );
    }

    if (this.phase === 'title') {
      // Smooth orbital sway inside open spawn vista showing astronaut, launchpad, rocket, and sky planets
      const sway = Math.sin(this.elapsed * 0.32);
      _camDesired.set(
        sway * 5.8,
        4.6 + Math.sin(this.elapsed * 0.24) * 0.45,
        10.2 + Math.cos(this.elapsed * 0.28) * 1.4,
      );
      _camLookTarget.set(0, 5.2, -26);
      const camAlpha = 1 - Math.exp(-3.5 * dt);
      this.cameraPos.lerp(_camDesired, camAlpha);
      this.cameraLook.lerp(_camLookTarget, camAlpha);
      this.camera.up.set(0, 1, 0);
      this.camera.position.copy(this.cameraPos);
      this.camera.lookAt(this.cameraLook);
      this.astronaut.updateAnimation(
        this.player,
        this.elapsed,
        dt,
        effectiveGroundHeightAt(this.player.x, this.player.z),
      );
      return;
    }

    if (this.phase === 'paused') {
      this.sound.stopEngineAudio();
      return;
    }

    this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    this.pulseCooldown = Math.max(0, this.pulseCooldown - dt);
    this.primaryFireCooldown = Math.max(0, this.primaryFireCooldown - dt);
    this.missileCooldown = Math.max(0, this.missileCooldown - dt);
    this.gunAimTimer = Math.max(0, this.gunAimTimer - dt);
    this.gunRecoil = Math.max(0, this.gunRecoil - dt * 6.5);
    this.cockpitSteerPitch *= Math.exp(-8 * dt);
    this.cockpitSteerYaw *= Math.exp(-8 * dt);

    if (this.comboCount > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
      }
    }
    for (let i = this.floatingPopups.length - 1; i >= 0; i--) {
      const pop = this.floatingPopups[i];
      pop.life += dt;
      if (pop.life >= pop.maxLife) {
        this.floatingPopups.splice(i, 1);
      }
    }

    if (this.missileAmmo < ROCKET_MAX_MISSILES) {
      this.missileReloadTimer += dt;
      if (this.missileReloadTimer >= ROCKET_MISSILE_RELOAD_SEC) {
        this.missileReloadTimer = 0;
        this.missileAmmo = Math.min(ROCKET_MAX_MISSILES, this.missileAmmo + 1);
      }
    } else {
      this.missileReloadTimer = 0;
    }

    if (
      this.rocketState === 'boarded' &&
      (this.rocketPhysics.flightPhase === 'standby' ||
        this.rocketPhysics.flightPhase === 'landed' ||
        this.rocketPhysics.flightPhase === 'space')
    ) {
      this.rocketHp = Math.min(this.rocketMaxHp, this.rocketHp + 3.2 * dt);
    }

    // Collect active Alien Spaceships across current and neighboring planets & evaluate camera reticle locks
    const nearbyShips = this.collectNearbyAlienShips(candidates);
    this.camera.updateMatrixWorld(true);
    this.camera.getWorldPosition(_aimOrigin);
    this.camera.getWorldDirection(_aimDir);
    const camGalOrigin: Vec3 = {
      x: _aimOrigin.x + this.floatingOrigin.x,
      y: _aimOrigin.y + this.floatingOrigin.y,
      z: _aimOrigin.z + this.floatingOrigin.z,
    };
    const camForward: Vec3 = { x: _aimDir.x, y: _aimDir.y, z: _aimDir.z };
    this.aimedPlanetInfo = findAimedPlanet(
      camGalOrigin,
      camForward,
      candidates,
      this.universeManager.getDestroyedPlanetIds(),
      0.45,
    );
    this.aimedShip = findAimedAlienShip(camGalOrigin, camForward, nearbyShips, 620, 0.38);

    // Handle touch edge triggers
    const touchJumpJust = this.touchInput.jumpPressed && !this.touchJumpPrev;
    this.touchJumpPrev = this.touchInput.jumpPressed;

    const touchInteractJust = this.touchInput.interactPressed && !this.touchInteractPrev;
    this.touchInteractPrev = this.touchInput.interactPressed;

    const touchPulseJust = Boolean(this.touchInput.pulsePressed) && !this.touchPulsePrev;
    this.touchPulsePrev = Boolean(this.touchInput.pulsePressed);

    const touchFireJust = Boolean(this.touchInput.firePressed) && !this.touchFirePrev;
    this.touchFirePrev = Boolean(this.touchInput.firePressed);

    const touchMissileJust = Boolean(this.touchInput.missilePressed) && !this.touchMissilePrev;
    this.touchMissilePrev = Boolean(this.touchInput.missilePressed);

    const interactNow = this.interactQueued || touchInteractJust;
    this.interactQueued = false;

    const pulseNow = this.pulseQueued || touchPulseJust;
    this.pulseQueued = false;

    const fireHeld =
      this.mouseLeftHeld ||
      this.keysPressed.has('KeyQ') ||
      (this.rocketState === 'boarded' && this.keysPressed.has('Enter')) ||
      Boolean(this.touchInput.firePressed);
    const fireNow = this.fireQueued || touchFireJust || fireHeld;
    this.fireQueued = false;

    const missileNow = this.missileQueued || touchMissileJust;
    this.missileQueued = false;

    if (fireNow && !this.suitCritical && this.rocketState !== 'boarding') {
      this.handlePrimaryWeaponFire(camGalOrigin, camForward);
    }
    if (missileNow && this.rocketState === 'boarded') {
      this.handleMissileLaunch(camGalOrigin, camForward);
    }

    // Optional ArrowLeft / ArrowRight camera orbit
    if (this.keysPressed.has('ArrowLeft')) this.cameraYaw += 1.9 * dt;
    if (this.keysPressed.has('ArrowRight')) this.cameraYaw -= 1.9 * dt;
    if (this.keysPressed.has('ArrowUp')) {
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch - 1.2 * dt, -0.95, 1.15);
    }
    if (this.keysPressed.has('ArrowDown')) {
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + 1.2 * dt, -0.95, 1.15);
    }

    // Rocket Boarding / Boarded Flight State Machine
    if (this.rocketState === 'boarding') {
      this.boardingTimer += dt;
      if (this.evaSpacewalk) {
        const dx = this.rocketPhysics.gx - this.evaPos.x;
        const dy = this.rocketPhysics.gy - this.evaPos.y;
        const dz = this.rocketPhysics.gz - this.evaPos.z;
        const alpha = 1 - Math.exp(-6.5 * dt);
        this.evaPos.x += dx * alpha;
        this.evaPos.y += dy * alpha;
        this.evaPos.z += dz * alpha;
        this.player.x = this.evaPos.x - this.floatingOrigin.x;
        this.player.y = this.evaPos.y - this.floatingOrigin.y;
        this.player.z = this.evaPos.z - this.floatingOrigin.z;
        this.player.speed = Math.hypot(dx, dy, dz) * 3.5;
        this.astronaut.updateAnimation(this.player, this.elapsed, dt, this.player.y, {
          aimTimer: 0,
          recoil: 0,
          evaSpacewalk: true,
        });
      } else if (this.sphericalWalk) {
        const dx = this.rocketPhysics.gx - this.sphericalWalk.gx;
        const dy = this.rocketPhysics.gy - this.sphericalWalk.gy;
        const dz = this.rocketPhysics.gz - this.sphericalWalk.gz;
        const alpha = 1 - Math.exp(-6.5 * dt);
        this.sphericalWalk.gx += dx * alpha;
        this.sphericalWalk.gy += dy * alpha;
        this.sphericalWalk.gz += dz * alpha;
        this.player.x = this.sphericalWalk.gx - this.floatingOrigin.x;
        this.player.y = this.sphericalWalk.gy - this.floatingOrigin.y;
        this.player.z = this.sphericalWalk.gz - this.floatingOrigin.z;
        this.player.speed = Math.hypot(dx, dy, dz) * 3.5;
        this.player.distanceTraveled += this.player.speed * dt;
        this.astronaut.updateAnimation(this.player, this.elapsed, dt, this.player.y);
      } else {
        // Walk astronaut smoothly toward rocket hatch on Home Planet
        const targetX = this.rocketPhysics.x;
        const targetZ = this.rocketPhysics.z + 2.1;
        const dx = targetX - this.player.x;
        const dz = targetZ - this.player.z;
        const alpha = 1 - Math.exp(-6.5 * dt);
        this.player.x += dx * alpha;
        this.player.z += dz * alpha;
        this.player.y = effectiveGroundHeightAt(this.player.x, this.player.z);
        this.player.yaw = 0;
        this.player.speed = Math.hypot(dx, dz) * 3.5;
        this.player.distanceTraveled += this.player.speed * dt;
        this.astronaut.updateAnimation(this.player, this.elapsed, dt, this.player.y);
      }

      if (this.boardingTimer >= 0.72) {
        this.rocketState = 'boarded';
        this.sphericalWalk = null;
        this.evaSpacewalk = false;
        this.astronaut.root.visible = false;
        this.astronaut.root.quaternion.set(0, 0, 0, 1);
        if (this.rocketPhysics.flightPhase === 'standby' || this.rocketPhysics.flightPhase === 'landed') {
          this.setCameraMode('cockpit');
        }
        this.snapCameraToCurrentMode();
        this.emitTelemetry(true);
      }
    } else if (this.rocketState === 'boarded') {
      if (this.exitRocketQueued) {
        this.exitRocketQueued = false;
        this.performRocketExit();
      } else {
        // Gather rocket flight controls (keyboard + touch + mouse cockpit steer)
        let pitch = -this.touchInput.moveY + (this.cameraMode === 'cockpit' ? this.cockpitSteerPitch : 0);
        let yaw = -this.touchInput.moveX + (this.cameraMode === 'cockpit' ? this.cockpitSteerYaw : 0);
        let roll = this.touchInput.rollDelta;

        if (this.keysPressed.has('KeyW')) pitch += 1;
        if (this.keysPressed.has('KeyS')) pitch -= 1;
        if (this.keysPressed.has('KeyA')) yaw += 1;
        if (this.keysPressed.has('KeyD')) yaw -= 1;
        if (this.keysPressed.has('KeyZ')) roll += 1;
        if (this.keysPressed.has('KeyE')) roll -= 1;

        // Manual pitch/yaw cancels Auto-Fly Lock immediately
        if (
          this.rocketPhysics.autoPilotTargetId &&
          (Math.abs(pitch) > 0.12 || Math.abs(yaw) > 0.12)
        ) {
          this.rocketPhysics.autoPilotTargetId = null;
        }

        const launchNow =
          this.launchQueued ||
          (touchJumpJust &&
            (this.rocketPhysics.flightPhase === 'standby' ||
              this.rocketPhysics.flightPhase === 'landed'));
        this.launchQueued = false;

        const throttleUp =
          this.keysPressed.has('ShiftLeft') ||
          this.keysPressed.has('ShiftRight') ||
          this.touchInput.throttleDelta > 0.1;
        const throttleDown =
          this.keysPressed.has('ControlLeft') ||
          this.keysPressed.has('ControlRight') ||
          this.keysPressed.has('KeyX') ||
          this.touchInput.throttleDelta < -0.1;
        const boost =
          this.keysPressed.has('Space') ||
          (this.touchInput.jumpPressed &&
            (this.rocketPhysics.flightPhase === 'launched' ||
              this.rocketPhysics.flightPhase === 'space'));

        // Auto-Fly Lock vector computation toward locked planet orbit
        let autoPilotDir: Vec3 | null = null;
        let autoPilotDistance = 0;
        if (this.rocketPhysics.autoPilotTargetId) {
          const apTarget = this.universeManager.getPlanetById(this.rocketPhysics.autoPilotTargetId);
          if (apTarget) {
            const dx = apTarget.gx - this.rocketPhysics.gx;
            const dy = apTarget.gy - this.rocketPhysics.gy;
            const dz = apTarget.gz - this.rocketPhysics.gz;
            const distCenter = Math.hypot(dx, dy, dz) || 1;
            const surfDist = Math.max(0, distCenter - apTarget.radius);
            autoPilotDistance = surfDist;
            const arriveDist = Math.max(85, apTarget.radius * 1.18);
            if (surfDist <= arriveDist) {
              this.rocketPhysics.autoPilotTargetId = null;
              this.rocketPhysics.throttle = 0.08;
              this.rocketPhysics.vx *= 0.28;
              this.rocketPhysics.vy *= 0.28;
              this.rocketPhysics.vz *= 0.28;
              this.sound.playDiscovery();
              this.emitTelemetry(true);
            } else {
              // Aim slightly above center to settle into smooth orbital approach
              autoPilotDir = {
                x: dx / distCenter,
                y: (dy + apTarget.radius * 0.28) / distCenter,
                z: dz / distCenter,
              };
            }
          } else {
            this.rocketPhysics.autoPilotTargetId = null;
          }
        }

        // Mouse aim target direction in Third-Person Chase view (once clear of launchpad >16m)
        let aimTargetDir: Vec3 | null = null;
        if (
          !autoPilotDir &&
          this.cameraMode === 'third-person' &&
          this.rocketPhysics.altitude > 16 &&
          (this.rocketPhysics.flightPhase === 'launched' ||
            this.rocketPhysics.flightPhase === 'space')
        ) {
          aimTargetDir = {
            x: -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
            y: -Math.sin(this.cameraPitch),
            z: -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch),
          };
        }

        const landingNow = this.landingQueued;
        this.landingQueued = false;

        const rocketEvents = stepRocketPhysics(
          this.rocketPhysics,
          {
            pitch: THREE.MathUtils.clamp(pitch, -1, 1),
            yaw: THREE.MathUtils.clamp(yaw, -1, 1),
            roll: THREE.MathUtils.clamp(roll, -1, 1),
            throttleUp,
            throttleDown,
            boost,
            launchJustPressed: launchNow,
            landingJustPressed: landingNow,
            aimTargetDir,
            autoPilotDir,
            autoPilotDistance,
          },
          dt,
          {
            heightFn: effectiveGroundHeightAt,
            nearestPlanet: this.activePlanet,
            floatingOrigin: this.floatingOrigin,
          },
        );

        document.body.dataset.flightPhase = this.rocketPhysics.flightPhase;
        this.syncRocketCollider();
        this.player.x = this.rocketPhysics.x;
        this.player.z = this.rocketPhysics.z;

        if (rocketEvents.countdownTickSecond !== null) {
          this.sound.playCountdownBeep(rocketEvents.countdownTickSecond);
          this.cameraShakeTrauma = Math.max(this.cameraShakeTrauma, 0.25);
          this.emitTelemetry(true);
        }
        if (rocketEvents.liftoffTriggered) {
          this.sound.playIgnitionBlast();
          this.cameraShakeTrauma = 0.65;
          if (this.cameraMode === 'third-person') {
            this.cameraPitch = -0.36;
          }
          if (!this.rocketLaunchedOnce) {
            this.rocketLaunchedOnce = true;
            this.totalXp += 80;
          }
          this.emitTelemetry(true);
        }
        if (rocketEvents.enteredSpace) {
          this.applyMissionProgress('mission_liftoff', 1, true);
          if (!this.spaceReachedOnce) {
            this.spaceReachedOnce = true;
            this.totalXp += 120;
            this.sound.playDiscovery();
            this.emitTelemetry(true);
          }
        }
        if (rocketEvents.landedTriggered) {
          this.sound.playLand(12);
          this.cameraShakeTrauma = 0.35;
          if (rocketEvents.landedPlanetId) {
            this.universeManager.markPlanetLanded(rocketEvents.landedPlanetId);
            if (rocketEvents.landedPlanetId !== HOME_PLANET_ID) {
              this.applyMissionProgress('mission_touchdown', 1, true);
              const landedP =
                this.universeManager.getPlanetById(rocketEvents.landedPlanetId) ??
                this.activePlanet;
              this.discoveredBiomes.add(landedP.biome);
              this.applyMissionProgress('mission_biomes', this.discoveredBiomes.size, true);
            }
          }
          this.emitTelemetry(true);
        }

        if (this.rocketPhysics.flightPhase === 'countdown') {
          this.cameraShakeTrauma = Math.max(this.cameraShakeTrauma, 0.18 * this.rocketPhysics.throttle);
        } else if (this.rocketPhysics.entryHeat > 0.15) {
          this.cameraShakeTrauma = Math.max(
            this.cameraShakeTrauma,
            this.rocketPhysics.entryHeat * 0.2,
          );
        } else if (this.rocketPhysics.engineActive && this.rocketPhysics.altitude < 60) {
          this.cameraShakeTrauma = Math.max(this.cameraShakeTrauma, 0.12 * this.rocketPhysics.throttle);
        }

        this.survivalState = stepSurvivalChallenge(
          this.player,
          this.activePlanet,
          galPos,
          { x: this.rocketPhysics.gx, y: this.rocketPhysics.gy, z: this.rocketPhysics.gz },
          activeSession?.ruins ?? [],
          false,
          dt,
        );

        this.sound.updateEngineAudio(
          this.rocketPhysics.engineActive,
          this.rocketPhysics.throttle,
        );
      }
    } else {
      // On-Foot Exploration OR Outer Space EVA Spacewalk!
      this.sound.stopEngineAudio();
      this.rocketState =
        prox.inRange && (this.rocketPhysics.grounded || this.evaSpacewalk) ? 'ready' : 'idle';

      let interactedSurface = false;
      if (interactNow && !this.suitCritical) {
        if (prox.inRange && (this.rocketPhysics.grounded || this.evaSpacewalk)) {
          this.startBoardingSequence();
          interactedSurface = true;
        } else if (activeSession) {
          const nearestRes = activeSession.resources
            .filter((r) => !r.collected)
            .map((r) => ({
              r,
              d: Math.hypot(r.gx - galPos.x, r.gy - galPos.y, r.gz - galPos.z),
            }))
            .sort((a, b) => a.d - b.d)[0];

          const harvestReach = this.evaSpacewalk ? 8.2 : 4.5;
          if (nearestRes && nearestRes.d <= harvestReach) {
            nearestRes.r.collected = true;
            this.inventory[nearestRes.r.resourceId] += nearestRes.r.amount;
            this.totalXp += nearestRes.r.rarity === 'exotic' ? 55 : nearestRes.r.rarity === 'rare' ? 38 : 25;
            this.sound.playHarvest();
            this.applyMissionProgress('mission_prospect', 1);
            activeSession.quest.mineralsCollected += 1;
            if (evaluatePlanetQuestCompletion(activeSession.quest)) {
              this.totalXp += activeSession.quest.xpReward;
              this.inventory.void_crystal += 1;
              this.sound.playDiscovery();
            }
            const marker = this.worldLayout.minimapMarkers.find((m) => m.id === nearestRes.r.id);
            if (marker) marker.discovered = true;
            this.savePersistedProgress();
            this.emitTelemetry(true);
            interactedSurface = true;
          } else if (!this.evaSpacewalk) {
            const nearestRuin = activeSession.ruins
              .filter((ruin) => !ruin.activated)
              .map((ruin) => ({
                ruin,
                d: Math.hypot(ruin.gx - galPos.x, ruin.gy - galPos.y, ruin.gz - galPos.z),
              }))
              .sort((a, b) => a.d - b.d)[0];

            if (nearestRuin && nearestRuin.d <= 5.2) {
              nearestRuin.ruin.discovered = true;
              nearestRuin.ruin.activated = true;
              this.inventory[nearestRuin.ruin.rewardResource] += 2;
              this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 45);
              this.player.health = Math.min(this.player.maxHealth, this.player.health + 30);
              this.totalXp += 110;
              this.sound.playRuinAwaken();
              this.applyMissionProgress('mission_ruins', 1);
              activeSession.quest.ruinsActivated += 1;
              if (evaluatePlanetQuestCompletion(activeSession.quest)) {
                this.totalXp += activeSession.quest.xpReward;
              }
              this.activeDiscoveryToast = {
                id: nearestRuin.ruin.id,
                name: `${nearestRuin.ruin.name} Awakened`,
                biome: this.activePlanet.biome,
                moonsCount: 0,
                hasRings: false,
                temperatureC: this.activePlanet.temperatureC,
                accentColor: nearestRuin.ruin.accentColor,
                kind: 'ruin',
              };
              this.discoveryToastTimer = 4.2;
              const marker = this.worldLayout.minimapMarkers.find(
                (m) => m.id === nearestRuin.ruin.id,
              );
              if (marker) marker.discovered = true;
              this.savePersistedProgress();
              this.emitTelemetry(true);
              interactedSurface = true;
            } else {
              const nearestCreature = activeSession.creatures
                .filter((c) => c.aiMode !== 'defeated' && !c.scanned)
                .map((c) => ({
                  c,
                  d: Math.hypot(c.gx - galPos.x, c.gy - galPos.y, c.gz - galPos.z),
                }))
                .sort((a, b) => a.d - b.d)[0];

              if (nearestCreature && nearestCreature.d <= 7.8) {
                nearestCreature.c.scanned = true;
                this.totalXp += 45;
                this.sound.playDiscovery();
                this.applyMissionProgress('mission_xenobiology', 1);
                activeSession.quest.creaturesScanned += 1;
                if (evaluatePlanetQuestCompletion(activeSession.quest)) {
                  this.totalXp += activeSession.quest.xpReward;
                }
                this.savePersistedProgress();
                this.emitTelemetry(true);
                interactedSurface = true;
              }
            }
          }
        }
      }

      // Scanner / Repulsor Pulse Wave ([R] or Touch Pulse button)
      if (pulseNow && this.pulseCooldown <= 0 && !this.suitCritical && activeSession) {
        this.pulseCooldown = 0.65;
        const upVec =
          this.sphericalWalk && !this.activePlanet.isHomePlanet
            ? this.sphericalWalk.radialUp
            : { x: 0, y: 1, z: 0 };
        this.surfaceRenderer.triggerPulseWave(galPos, upVec);
        this.sound.playScannerPulse();
        const pulseResult = applyScannerPulse(activeSession.creatures, galPos);
        if (pulseResult.scannedCreatures.length > 0) {
          this.totalXp += pulseResult.scannedCreatures.length * 45;
          this.applyMissionProgress('mission_xenobiology', pulseResult.scannedCreatures.length);
          activeSession.quest.creaturesScanned += pulseResult.scannedCreatures.length;
        }
        for (const defeated of pulseResult.defeatedCreatures) {
          this.inventory[defeated.rewardResource] += 1;
          this.totalXp += defeated.size === 'giant' ? 140 : 60;
          this.cameraShakeTrauma = Math.max(this.cameraShakeTrauma, 0.22);
        }
        if (evaluatePlanetQuestCompletion(activeSession.quest)) {
          this.totalXp += activeSession.quest.xpReward;
        }
        if (pulseResult.hitAny) {
          this.savePersistedProgress();
          this.emitTelemetry(true);
        }
      }

      if (!interactedSurface && !this.suitCritical) {
        let moveX = this.touchInput.moveX;
        let moveZ = this.touchInput.moveY;
        if (this.keysPressed.has('KeyW')) moveZ -= 1;
        if (this.keysPressed.has('KeyS')) moveZ += 1;
        if (this.keysPressed.has('KeyA')) moveX -= 1;
        if (this.keysPressed.has('KeyD')) moveX += 1;

        const jumpHeld = this.keysPressed.has('Space') || this.touchInput.jumpPressed;
        const jumpJustPressed = this.jumpQueued || touchJumpJust;
        this.jumpQueued = false;

        const sprint =
          this.keysPressed.has('ShiftLeft') ||
          this.keysPressed.has('ShiftRight') ||
          this.touchInput.sprint;

        if (this.evaSpacewalk) {
          // Zero-G EVA Spacewalk Jetpack Flight!
          const descend =
            this.keysPressed.has('ControlLeft') ||
            this.keysPressed.has('ControlRight') ||
            this.keysPressed.has('KeyX');
          this.camera.getWorldDirection(_evaCamFwd);
          _evaCamRight.crossVectors(_evaCamFwd, _worldUp).normalize();
          const upThrust = (jumpHeld ? 1 : 0) - (descend ? 1 : 0);

          const thrustVecX = _evaCamRight.x * moveX + _evaCamFwd.x * -moveZ;
          const thrustVecY = _evaCamFwd.y * -moveZ + upThrust;
          const thrustVecZ = _evaCamRight.z * moveX + _evaCamFwd.z * -moveZ;
          const tMag = Math.hypot(thrustVecX, thrustVecY, thrustVecZ);
          const evaMaxSpeed = sprint ? 26 : 15;
          const accelRate = 28;

          if (tMag > 0.05) {
            this.evaVel.x += (thrustVecX / tMag) * accelRate * dt;
            this.evaVel.y += (thrustVecY / tMag) * accelRate * dt;
            this.evaVel.z += (thrustVecZ / tMag) * accelRate * dt;
          }
          const damp = Math.exp(-2.8 * dt);
          this.evaVel.x *= damp;
          this.evaVel.y *= damp;
          this.evaVel.z *= damp;

          const spd = Math.hypot(this.evaVel.x, this.evaVel.y, this.evaVel.z);
          if (spd > evaMaxSpeed) {
            const sc = evaMaxSpeed / spd;
            this.evaVel.x *= sc;
            this.evaVel.y *= sc;
            this.evaVel.z *= sc;
          }

          this.evaPos.x += this.evaVel.x * dt;
          this.evaPos.y += this.evaVel.y * dt;
          this.evaPos.z += this.evaVel.z * dt;

          // Keep EVA astronaut safely above any solid planet surface
          if (this.activePlanet.isHomePlanet && Math.hypot(this.evaPos.x, this.evaPos.z) < 150) {
            const minH = effectiveGroundHeightAt(this.evaPos.x, this.evaPos.z) + 1.2;
            if (this.evaPos.y < minH) {
              this.evaPos.y = minH;
              if (this.evaVel.y < 0) this.evaVel.y = 0;
            }
          } else if (
            !this.activePlanet.isHomePlanet &&
            !this.universeManager.isPlanetDestroyed(this.activePlanet.id)
          ) {
            const rx = this.evaPos.x - this.activePlanet.gx;
            const ry = this.evaPos.y - this.activePlanet.gy;
            const rz = this.evaPos.z - this.activePlanet.gz;
            const rDist = Math.hypot(rx, ry, rz) || 1;
            const minR =
              proceduralPlanetSurfaceRadius(
                this.activePlanet,
                rx / rDist,
                ry / rDist,
                rz / rDist,
              ) + 1.6;
            if (rDist < minR) {
              const sc = minR / rDist;
              this.evaPos.x = this.activePlanet.gx + rx * sc;
              this.evaPos.y = this.activePlanet.gy + ry * sc;
              this.evaPos.z = this.activePlanet.gz + rz * sc;
            }
          }

          this.player.x = this.evaPos.x - this.floatingOrigin.x;
          this.player.y = this.evaPos.y - this.floatingOrigin.y;
          this.player.z = this.evaPos.z - this.floatingOrigin.z;
          this.player.grounded = false;
          this.player.sprinting = sprint && tMag > 0.05;
          this.player.speed = Math.hypot(this.evaVel.x, this.evaVel.y, this.evaVel.z);
          this.player.distanceTraveled += this.player.speed * dt;
          this.player.yaw = this.cameraYaw;
          this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 12 * dt);

          this.survivalState = {
            hazard: 'none',
            temperatureC: -270,
            hazardLabel: 'EVA Zero-G Suit',
            drainPerSec: 0,
            sheltered: false,
          };

          this.astronaut.root.quaternion.set(0, 0, 0, 1);
          this.astronaut.updateAnimation(this.player, this.elapsed, dt, this.player.y, {
            aimTimer: this.gunAimTimer,
            recoil: this.gunRecoil,
            evaSpacewalk: true,
          });
        } else if (this.sphericalWalk && !this.activePlanet.isHomePlanet) {
          // Walk on procedural 3D spherical planet surface
          const basis = computeSphericalBasis(this.sphericalWalk.radialUp);
          const sinCam = Math.sin(this.cameraYaw);
          const cosCam = Math.cos(this.cameraYaw);
          const camFwd = basis.north.clone().multiplyScalar(cosCam).addScaledVector(basis.east, -sinCam);
          const camRight = basis.east.clone().multiplyScalar(cosCam).addScaledVector(basis.north, sinCam);

          const sphEv = stepSphericalPlayerPhysics(
            this.sphericalWalk,
            this.player,
            { gx: this.activePlanet.gx, gy: this.activePlanet.gy, gz: this.activePlanet.gz },
            this.activePlanet.gravity,
            (nx, ny, nz) => proceduralPlanetSurfaceRadius(this.activePlanet, nx, ny, nz),
            { gx: this.rocketPhysics.gx, gy: this.rocketPhysics.gy, gz: this.rocketPhysics.gz },
            {
              moveX,
              moveZ,
              sprint,
              jumpHeld,
              jumpJustPressed,
              cameraRight: { x: camRight.x, y: camRight.y, z: camRight.z },
              cameraForward: { x: camFwd.x, y: camFwd.y, z: camFwd.z },
            },
            dt,
          );

          if (sphEv.jumped) {
            this.sound.playJump();
            this.spawnDustBurst(this.player.x, this.player.y, this.player.z, 6, 2.0);
          }
          if (sphEv.landed) {
            this.sound.playLand(8);
            this.spawnDustBurst(this.player.x, this.player.y, this.player.z, 8, 2.5);
          }
          if (sphEv.footstepTriggered) {
            this.sound.playFootstep(false);
          }

          this.player.x = this.sphericalWalk.gx - this.floatingOrigin.x;
          this.player.y = this.sphericalWalk.gy - this.floatingOrigin.y;
          this.player.z = this.sphericalWalk.gz - this.floatingOrigin.z;
          this.player.grounded = this.sphericalWalk.grounded;
          this.player.speed = this.sphericalWalk.speed;
          this.player.distanceTraveled = this.sphericalWalk.distanceTraveled;
          this.player.jumpStretch = this.sphericalWalk.jumpStretch;
          this.player.landSquash = this.sphericalWalk.landSquash;
          if (Math.hypot(moveX, moveZ) > 0.05) {
            this.sphericalBasisYaw = this.cameraYaw + this.sphericalWalk.yaw;
          }
          this.player.yaw = this.gunAimTimer > 0 ? this.cameraYaw : this.sphericalBasisYaw;

          const basisPose = computeSphericalBasis(this.sphericalWalk.radialUp);
          const negNorth = basisPose.north.clone().negate();
          const basisMat = new THREE.Matrix4().makeBasis(basisPose.east, basisPose.upVec, negNorth);
          _astroRootQuat.setFromRotationMatrix(basisMat);
          this.astronaut.root.quaternion.copy(_astroRootQuat);
          this.astronaut.updateAnimation(this.player, this.elapsed, dt, this.player.y, {
            aimTimer: this.gunAimTimer,
            recoil: this.gunRecoil,
            evaSpacewalk: false,
          });
        } else {
          const stepEvents = stepPlayerPhysics(
            this.player,
            {
              moveX,
              moveZ,
              sprint,
              jumpHeld,
              jumpJustPressed,
              interactJustPressed: false,
              cameraYaw: this.cameraYaw,
            },
            dt,
            this.worldLayout.colliders,
          );

          if (stepEvents.jumped) {
            this.sound.playJump();
            this.spawnDustBurst(this.player.x, this.player.y, this.player.z, 6, 2.2);
          }
          if (stepEvents.landed) {
            this.sound.playLand(stepEvents.landImpactSpeed);
            this.spawnDustBurst(
              this.player.x,
              this.player.y,
              this.player.z,
              Math.min(12, Math.round(stepEvents.landImpactSpeed * 0.7)),
              3.2,
            );
            if (stepEvents.landImpactSpeed > 15) {
              this.cameraShakeTrauma = Math.min(0.45, stepEvents.landImpactSpeed * 0.02);
            }
          }
          if (stepEvents.footstepTriggered) {
            this.sound.playFootstep(this.player.onLaunchpad);
            if (!this.player.onLaunchpad) {
              this.spawnDustBurst(this.player.x, this.player.y, this.player.z, 2, 1.1);
            }
          }

          // Check Launchpad & Crystal Discovery milestones
          if (this.player.onLaunchpad && !this.launchpadDiscovered) {
            this.launchpadDiscovered = true;
            this.totalXp += 40;
            this.sound.playDiscovery();
            this.emitTelemetry(true);
          }

          for (const node of this.environment.crystalNodes) {
            if (!node.discovered) {
              const dist = Math.hypot(this.player.x - node.x, this.player.z - node.z);
              if (dist <= 3.8) {
                node.discovered = true;
                this.totalXp += 35;
                this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 35);
                this.sound.playDiscovery();
                const marker = this.worldLayout.minimapMarkers.find((m) => m.id === node.id);
                if (marker) marker.discovered = true;
                this.emitTelemetry(true);
              }
            }
          }

          if (this.gunAimTimer > 0) {
            this.player.yaw = this.cameraYaw;
          }
          const groundY = effectiveGroundHeightAt(this.player.x, this.player.z);
          this.astronaut.root.quaternion.set(0, 0, 0, 1);
          this.astronaut.updateAnimation(this.player, this.elapsed, dt, groundY, {
            aimTimer: this.gunAimTimer,
            recoil: this.gunRecoil,
            evaSpacewalk: false,
          });
        }

        // Step Biome Survival Hazard & Alien Creature AI while exploring planetary surface
        if (activeSession && !this.evaSpacewalk) {
          const postMovePos = this.getActiveGalacticPosition();
          this.survivalState = stepSurvivalChallenge(
            this.player,
            this.activePlanet,
            postMovePos,
            { x: this.rocketPhysics.gx, y: this.rocketPhysics.gy, z: this.rocketPhysics.gz },
            activeSession.ruins,
            true,
            dt,
          );

          // Proximity Ancient Ruin discovery
          for (const ruin of activeSession.ruins) {
            if (!ruin.discovered) {
              const dRuin = Math.hypot(
                ruin.gx - postMovePos.x,
                ruin.gy - postMovePos.y,
                ruin.gz - postMovePos.z,
              );
              if (dRuin <= 13.5) {
                ruin.discovered = true;
                this.totalXp += 50;
                this.sound.playDiscovery();
                this.activeDiscoveryToast = {
                  id: `${ruin.id}-disc`,
                  name: `Hidden Ruin: ${ruin.name}`,
                  biome: this.activePlanet.biome,
                  moonsCount: 0,
                  hasRings: false,
                  temperatureC: this.activePlanet.temperatureC,
                  accentColor: ruin.accentColor,
                  kind: 'ruin',
                };
                this.discoveryToastTimer = 3.8;
                const marker = this.worldLayout.minimapMarkers.find((m) => m.id === ruin.id);
                if (marker) marker.discovered = true;
                this.savePersistedProgress();
              }
            }
          }

          const creatureEv = stepCreatureAI(
            activeSession.creatures,
            this.activePlanet,
            postMovePos,
            this.player.sprinting,
            true,
            { x: this.rocketPhysics.gx, y: this.rocketPhysics.gy, z: this.rocketPhysics.gz },
            dt,
            this.elapsed,
          );
          if (creatureEv.attackWarningTriggered) {
            this.sound.playCreatureRoar();
          }
          for (const shot of creatureEv.shotsFired) {
            spawnProjectileInPool(
              this.projectiles,
              'creature_spit',
              shot.origin,
              shot.velocity,
              shot.damage,
              shot.color,
              1.6,
              0.42,
            );
            this.sound.playAlienLaser();
          }
          if (creatureEv.playerDamaged > 0) {
            this.player.health = Math.max(0, this.player.health - creatureEv.playerDamaged);
            this.cameraShakeTrauma = 0.42;
            this.sound.playPlayerHurt();
            if (this.activePlanet.isHomePlanet) {
              this.player.vx += creatureEv.knockbackDir.x * 9.5;
              this.player.vz += creatureEv.knockbackDir.z * 9.5;
            } else if (this.sphericalWalk) {
              this.sphericalWalk.vx += creatureEv.knockbackDir.x * 8.5;
              this.sphericalWalk.vy += creatureEv.knockbackDir.y * 8.5;
              this.sphericalWalk.vz += creatureEv.knockbackDir.z * 8.5;
            }
          }

          if (this.player.health <= 0 && !this.suitCritical) {
            this.suitCritical = true;
            this.clearInputs();
            this.emitTelemetry(true);
          }
        }
      }
    }

    // Step Alien Spaceships, Projectiles & Homing Missiles in Active Combat!
    if (!this.suitCritical) {
      const combatPlayerPos = this.getActiveGalacticPosition();
      const targetVel: Vec3 =
        this.rocketState === 'boarded'
          ? { x: this.rocketPhysics.vx, y: this.rocketPhysics.vy, z: this.rocketPhysics.vz }
          : this.evaSpacewalk
            ? { ...this.evaVel }
            : { x: this.player.vx, y: this.player.vy, z: this.player.vz };
      const playerSafePad =
        this.rocketState !== 'boarded' &&
        !this.evaSpacewalk &&
        (this.player.onLaunchpad ||
          (this.activePlanet.isHomePlanet &&
            Math.hypot(combatPlayerPos.x, combatPlayerPos.z) < 34));

      const combatDt = this.hitstopTimer > 0 ? dt * 0.14 : dt;
      const shipEv = stepAlienShipAI(
        nearbyShips,
        combatPlayerPos,
        targetVel,
        this.activePlanet,
        this.rocketState === 'boarded',
        playerSafePad,
        combatDt,
        this.elapsed,
      );
      for (const shot of shipEv.shotsFired) {
        spawnProjectileInPool(
          this.projectiles,
          'alien_laser',
          shot.origin,
          shot.velocity,
          shot.damage,
          shot.color,
          2.2,
          0.55,
        );
        this.sound.playAlienLaser();
      }

      const combatEv = stepCombatSimulation(
        this.projectiles,
        this.missiles,
        activeSession?.creatures ?? [],
        nearbyShips,
        candidates,
        this.planetIntegrity,
        this.universeManager.getDestroyedPlanetIds(),
        combatPlayerPos,
        { x: this.rocketPhysics.gx, y: this.rocketPhysics.gy, z: this.rocketPhysics.gz },
        this.rocketState === 'boarded',
        combatDt,
      );

      for (const exp of combatEv.explosions) {
        this.combatRenderer.spawnExplosion(exp.gx, exp.gy, exp.gz, exp.radius, exp.color);
        if (exp.radius >= 8) {
          this.sound.playExplosion(exp.radius >= 35);
        }
      }

      if (combatEv.hitEvents.length > 0) {
        for (const hEv of combatEv.hitEvents) {
          this.comboCount += hEv.comboHits;
          this.comboBest = Math.max(this.comboBest, this.comboCount);
          this.comboTimer = COMBO_DECAY_SEC;

          if (this.floatingPopups.length >= 12) {
            this.floatingPopups.shift();
          }
          this.floatingPopups.push({
            id: this.popupSeq++,
            text:
              hEv.amount > 0
                ? hEv.tone === 'missile' || hEv.tone === 'shatter'
                  ? `-${hEv.amount}%`
                  : `-${hEv.amount}`
                : hEv.label ?? 'BLOCKED',
            sublabel: hEv.amount > 0 ? hEv.label : undefined,
            tone: hEv.tone,
            gx: hEv.gx,
            gy: hEv.gy,
            gz: hEv.gz,
            life: 0,
            maxLife: hEv.tone === 'shatter' || hEv.tone === 'crit' ? 1.15 : 0.85,
            jitterX: ((this.popupSeq * 17) % 36) - 18,
          });

          if (hEv.tone === 'shatter' || hEv.tone === 'crit') {
            this.hitstopTimer = 0.045;
            this.cameraShakeTrauma = Math.max(
              this.cameraShakeTrauma,
              hEv.tone === 'shatter' ? 0.85 : 0.34,
            );
          }
        }
        this.emitTelemetry(true);
      }

      if (combatEv.creaturesDefeated.length > 0) {
        for (const defC of combatEv.creaturesDefeated) {
          this.inventory[defC.rewardResource] += 1;
          this.totalXp += defC.size === 'giant' ? 140 : 65;
          if (activeSession && !defC.scanned) {
            defC.scanned = true;
            activeSession.quest.creaturesScanned += 1;
            this.applyMissionProgress('mission_xenobiology', 1);
          }
        }
        if (activeSession && evaluatePlanetQuestCompletion(activeSession.quest)) {
          this.totalXp += activeSession.quest.xpReward;
        }
        this.savePersistedProgress();
        this.emitTelemetry(true);
      }

      if (combatEv.shipsDestroyed.length > 0) {
        for (const ship of combatEv.shipsDestroyed) {
          this.alienShipsDestroyed += 1;
          this.totalXp += 120;
          this.inventory.void_crystal += 2;
          this.rocketPhysics.fuel = Math.min(
            this.rocketPhysics.maxFuel,
            this.rocketPhysics.fuel + 75,
          );
          this.cameraShakeTrauma = Math.max(this.cameraShakeTrauma, 0.35);
          this.activeDiscoveryToast = {
            id: `${ship.id}-ko`,
            name: `${ship.name} Destroyed`,
            biome: this.activePlanet.biome,
            moonsCount: 0,
            hasRings: false,
            temperatureC: 120,
            accentColor: '#fb7185',
            kind: 'combat',
          };
          this.discoveryToastTimer = 3.8;
        }
        this.savePersistedProgress();
        this.emitTelemetry(true);
      }

      for (const pImpact of combatEv.planetImpacts) {
        const { planet: hitP, impact } = pImpact;
        if (impact.shieldedHomeworld) {
          this.activeDiscoveryToast = {
            id: `${hitP.id}-shield`,
            name: 'Aurelia Prime Shielded',
            biome: hitP.biome,
            moonsCount: 0,
            hasRings: false,
            temperatureC: 100,
            accentColor: '#38bdf8',
            kind: 'combat',
          };
          this.discoveryToastTimer = 3.6;
          this.emitTelemetry(true);
        } else if (impact.shatteredNow) {
          this.universeManager.markPlanetDestroyed(hitP.id);
          this.planetsDestroyed += 1;
          this.totalXp += 350;
          this.cameraShakeTrauma = 0.85;

          const destroyedSession = this.planetSessions.get(hitP.id);
          if (destroyedSession) {
            destroyedSession.resources.push(...impact.debrisResources);
            destroyedSession.creatures = [];
          } else {
            this.planetSessions.set(hitP.id, {
              resources: impact.debrisResources,
              ruins: [],
              creatures: [],
              quest: generatePlanetQuest(hitP),
            });
          }
          if (this.renderedSurfacePlanetId === hitP.id) {
            const s = this.planetSessions.get(hitP.id)!;
            this.surfaceRenderer.rebuildForPlanet(hitP, s.resources, s.ruins, s.creatures);
          }

          // Clear any landed/autopilot state on the shattered world
          if (this.rocketPhysics.autoPilotTargetId === hitP.id) {
            this.rocketPhysics.autoPilotTargetId = null;
          }
          if (
            this.rocketState === 'boarded' &&
            (this.rocketPhysics.landedPlanetId === hitP.id ||
              this.rocketPhysics.flightPhase === 'landing')
          ) {
            this.rocketPhysics.flightPhase = 'space';
            this.rocketPhysics.grounded = false;
          }

          this.activeDiscoveryToast = {
            id: `${hitP.id}-shatter`,
            name: `${hitP.name} Shattered`,
            biome: hitP.biome,
            moonsCount: impact.debrisResources.length,
            hasRings: false,
            temperatureC: 350,
            accentColor: '#f97316',
            kind: 'destruction',
          };
          this.discoveryToastTimer = 4.6;
          this.savePersistedProgress();
          this.emitTelemetry(true);
        }
      }

      if (combatEv.playerHitDamage > 0 && this.rocketState !== 'boarded') {
        this.player.health = Math.max(0, this.player.health - combatEv.playerHitDamage);
        this.cameraShakeTrauma = Math.max(this.cameraShakeTrauma, 0.36);
        this.sound.playPlayerHurt();
        if (this.player.health <= 0 && !this.suitCritical) {
          this.suitCritical = true;
          this.clearInputs();
          this.emitTelemetry(true);
        }
      }

      if (combatEv.rocketHitDamage > 0 && this.rocketState === 'boarded') {
        this.rocketHp = Math.max(0, this.rocketHp - combatEv.rocketHitDamage);
        this.cameraShakeTrauma = Math.max(this.cameraShakeTrauma, 0.28);
        this.sound.playPlayerHurt();
        if (this.rocketHp <= 0) {
          this.rocketHp = Math.round(this.rocketMaxHp * 0.55);
          this.activeDiscoveryToast = {
            id: `hull-repair-${Date.now()}`,
            name: 'Emergency Hull Repair',
            biome: this.activePlanet.biome,
            moonsCount: 0,
            hasRings: false,
            temperatureC: 55,
            accentColor: '#38bdf8',
            kind: 'combat',
          };
          this.discoveryToastTimer = 3.0;
        }
      }
    }

    this.combatRenderer.update(
      nearbyShips,
      this.projectiles,
      this.missiles,
      this.floatingOrigin,
      this.elapsed,
      dt,
    );

    // Update Shadow Light to track active character or rocket
    const lightFocusX = this.rocketState === 'boarded' ? this.rocketPhysics.x : this.player.x;
    const lightFocusY = this.rocketState === 'boarded' ? this.rocketPhysics.y : this.player.y;
    const lightFocusZ = this.rocketState === 'boarded' ? this.rocketPhysics.z : this.player.z;
    this.sunLight.position.set(lightFocusX + 26, lightFocusY + 42, lightFocusZ + 22);
    this.sunLight.target.position.set(lightFocusX, lightFocusY, lightFocusZ);

    // Camera Follow & Framing (Third-Person, Cockpit, or Cinematic)
    this.cameraShakeTrauma = Math.max(0, this.cameraShakeTrauma - dt * 1.4);
    const shake = this.cameraShakeTrauma * this.cameraShakeTrauma;

    if (this.rocketState === 'boarded') {
      if (this.cameraMode === 'cockpit') {
        this.rocketComplex.rocketGroup.updateMatrixWorld(true);
        _cockpitWorldPos
          .copy(this.rocketComplex.cockpitCameraLocalPos)
          .applyMatrix4(this.rocketComplex.rocketGroup.matrixWorld);
        _cockpitWorldLook
          .copy(this.rocketComplex.cockpitCameraLocalLook)
          .applyMatrix4(this.rocketComplex.rocketGroup.matrixWorld);
        _rocketQuat.set(
          this.rocketPhysics.qx,
          this.rocketPhysics.qy,
          this.rocketPhysics.qz,
          this.rocketPhysics.qw,
        );
        _camUpDesired.set(0, 1, 0).applyQuaternion(_rocketQuat).normalize();

        // Direct lock prevents dashboard lagging behind steep pitch/roll maneuvers
        this.cameraPos.copy(_cockpitWorldPos);
        this.cameraLook.copy(_cockpitWorldLook);
        this.camera.up.lerp(_camUpDesired, 1 - Math.exp(-16 * dt)).normalize();
      } else if (this.cameraMode === 'cinematic') {
        this.camera.up.set(0, 1, 0);
        const orbitAngle = this.elapsed * 0.28 + this.cameraYaw;
        const cineRadius = 24.0;
        const heightOffset = this.rocketPhysics.altitude > 60 ? 11.5 : 3.6;
        _camDesired.set(
          this.rocketPhysics.x + Math.sin(orbitAngle) * cineRadius,
          this.rocketPhysics.y + heightOffset + Math.sin(this.elapsed * 0.4) * 2.2,
          this.rocketPhysics.z + Math.cos(orbitAngle) * cineRadius,
        );
        if (this.activePlanet.isHomePlanet) {
          const minY = effectiveGroundHeightAt(_camDesired.x, _camDesired.z) + 2.5;
          if (_camDesired.y < minY) _camDesired.y = minY;
        } else {
          const pcx = this.activePlanet.gx - this.floatingOrigin.x;
          const pcy = this.activePlanet.gy - this.floatingOrigin.y;
          const pcz = this.activePlanet.gz - this.floatingOrigin.z;
          const cdx = _camDesired.x - pcx;
          const cdy = _camDesired.y - pcy;
          const cdz = _camDesired.z - pcz;
          const cDist = Math.hypot(cdx, cdy, cdz) || 1;
          const minR =
            proceduralPlanetSurfaceRadius(
              this.activePlanet,
              cdx / cDist,
              cdy / cDist,
              cdz / cDist,
            ) + 3.2;
          if (cDist < minR) {
            const scale = minR / cDist;
            _camDesired.set(pcx + cdx * scale, pcy + cdy * scale, pcz + cdz * scale);
          }
        }
        _camLookTarget.set(
          this.rocketPhysics.x,
          this.rocketPhysics.y + (this.rocketPhysics.altitude > 60 ? 0.5 : 3.5),
          this.rocketPhysics.z,
        );
        const posAlpha = 1 - Math.exp(-6.5 * dt);
        const lookAlpha = 1 - Math.exp(-10.0 * dt);
        this.cameraPos.lerp(_camDesired, posAlpha);
        this.cameraLook.lerp(_camLookTarget, lookAlpha);
      } else {
        // Third-person mouse-aimed chase camera tracking rocket cleanly
        this.camera.up.set(0, 1, 0);
        const chaseDist = 17.5;
        const aimDirX = -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch);
        const aimDirY = -Math.sin(this.cameraPitch);
        const aimDirZ = -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch);

        _camDesired.set(
          this.rocketPhysics.x - aimDirX * chaseDist,
          this.rocketPhysics.y - aimDirY * chaseDist + 3.6,
          this.rocketPhysics.z - aimDirZ * chaseDist,
        );
        if (this.activePlanet.isHomePlanet && Math.hypot(this.rocketPhysics.gx, this.rocketPhysics.gz) < 150) {
          const minCamGround = effectiveGroundHeightAt(_camDesired.x, _camDesired.z) + 1.5;
          if (_camDesired.y < minCamGround) _camDesired.y = minCamGround;
        } else if (!this.activePlanet.isHomePlanet) {
          const pcx = this.activePlanet.gx - this.floatingOrigin.x;
          const pcy = this.activePlanet.gy - this.floatingOrigin.y;
          const pcz = this.activePlanet.gz - this.floatingOrigin.z;
          const cdx = _camDesired.x - pcx;
          const cdy = _camDesired.y - pcy;
          const cdz = _camDesired.z - pcz;
          const cDist = Math.hypot(cdx, cdy, cdz) || 1;
          const minR =
            proceduralPlanetSurfaceRadius(
              this.activePlanet,
              cdx / cDist,
              cdy / cDist,
              cdz / cDist,
            ) + 2.8;
          if (cDist < minR) {
            const scale = minR / cDist;
            _camDesired.set(pcx + cdx * scale, pcy + cdy * scale, pcz + cdz * scale);
          }
        }

        const lookAhead = this.rocketPhysics.altitude > 16 ? 26.0 : 0.0;
        _camLookTarget.set(
          this.rocketPhysics.x + aimDirX * lookAhead,
          this.rocketPhysics.y + 3.8 + aimDirY * lookAhead,
          this.rocketPhysics.z + aimDirZ * lookAhead,
        );
        const posAlpha = 1 - Math.exp(-9.0 * dt);
        const lookAlpha = 1 - Math.exp(-13.0 * dt);
        this.cameraPos.lerp(_camDesired, posAlpha);
        this.cameraLook.lerp(_camLookTarget, lookAlpha);
      }
    } else if (this.rocketState === 'boarding') {
      if (this.sphericalWalk && !this.activePlanet.isHomePlanet) {
        const basis = computeSphericalBasis(this.sphericalWalk.radialUp);
        const sinCam = Math.sin(this.cameraYaw);
        const cosCam = Math.cos(this.cameraYaw);
        const camFwd = basis.north.clone().multiplyScalar(cosCam).addScaledVector(basis.east, -sinCam);
        this.camera.up.lerp(basis.upVec, 1 - Math.exp(-10 * dt)).normalize();
        _camDesired
          .set(this.rocketPhysics.x, this.rocketPhysics.y, this.rocketPhysics.z)
          .addScaledVector(camFwd, -14.5)
          .addScaledVector(basis.upVec, 5.6);
        _camLookTarget
          .set(this.rocketPhysics.x, this.rocketPhysics.y, this.rocketPhysics.z)
          .addScaledVector(basis.upVec, 4.2);
      } else {
        this.camera.up.set(0, 1, 0);
        const orbitYaw = this.cameraYaw + Math.sin(this.elapsed * 0.35) * 0.14;
        _camDesired.set(
          this.rocketPhysics.x + Math.sin(orbitYaw) * 14.5,
          this.rocketPhysics.y + 5.6,
          this.rocketPhysics.z + Math.cos(orbitYaw) * 14.5,
        );
        _camLookTarget.set(
          this.rocketPhysics.x,
          this.rocketPhysics.y + 4.2,
          this.rocketPhysics.z,
        );
      }
      this.cameraPos.lerp(_camDesired, 1 - Math.exp(-11.0 * dt));
      this.cameraLook.lerp(_camLookTarget, 1 - Math.exp(-15.0 * dt));
    } else if (this.sphericalWalk && !this.activePlanet.isHomePlanet) {
      const basis = computeSphericalBasis(this.sphericalWalk.radialUp);
      const sinCam = Math.sin(this.cameraYaw);
      const cosCam = Math.cos(this.cameraYaw);
      const camFwd = basis.north.clone().multiplyScalar(cosCam).addScaledVector(basis.east, -sinCam);
      this.camera.up.lerp(basis.upVec, 1 - Math.exp(-10 * dt)).normalize();

      _camDesired
        .set(this.player.x, this.player.y, this.player.z)
        .addScaledVector(camFwd, -Math.cos(this.cameraPitch) * this.cameraDistance)
        .addScaledVector(basis.upVec, Math.sin(this.cameraPitch) * this.cameraDistance + 1.85);

      const pcx = this.activePlanet.gx - this.floatingOrigin.x;
      const pcy = this.activePlanet.gy - this.floatingOrigin.y;
      const pcz = this.activePlanet.gz - this.floatingOrigin.z;
      const cdx = _camDesired.x - pcx;
      const cdy = _camDesired.y - pcy;
      const cdz = _camDesired.z - pcz;
      const cDist = Math.hypot(cdx, cdy, cdz) || 1;
      const minR =
        proceduralPlanetSurfaceRadius(
          this.activePlanet,
          cdx / cDist,
          cdy / cDist,
          cdz / cDist,
        ) + 0.9;
      if (cDist < minR) {
        const scale = minR / cDist;
        _camDesired.set(pcx + cdx * scale, pcy + cdy * scale, pcz + cdz * scale);
      }

      _camLookTarget
        .set(this.player.x, this.player.y, this.player.z)
        .addScaledVector(basis.upVec, 1.95);
      this.cameraPos.lerp(_camDesired, 1 - Math.exp(-11.0 * dt));
      this.cameraLook.lerp(_camLookTarget, 1 - Math.exp(-15.0 * dt));
    } else {
      this.camera.up.set(0, 1, 0);
      const offsetX = Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * this.cameraDistance;
      const offsetY = Math.sin(this.cameraPitch) * this.cameraDistance + 1.85;
      const offsetZ = Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * this.cameraDistance;

      _camDesired.set(this.player.x + offsetX, this.player.y + offsetY, this.player.z + offsetZ);
      if (!this.evaSpacewalk && this.activePlanet.isHomePlanet) {
        const minCamGround = effectiveGroundHeightAt(_camDesired.x, _camDesired.z) + 0.9;
        if (_camDesired.y < minCamGround) {
          _camDesired.y = minCamGround;
        }
      }

      _camLookTarget.set(this.player.x, this.player.y + 2.25, this.player.z);
      this.cameraPos.lerp(_camDesired, 1 - Math.exp(-11.0 * dt));
      this.cameraLook.lerp(_camLookTarget, 1 - Math.exp(-15.0 * dt));
    }

    this.camera.position.set(
      this.cameraPos.x + (Math.random() - 0.5) * shake * 0.45,
      this.cameraPos.y + (Math.random() - 0.5) * shake * 0.35,
      this.cameraPos.z + (Math.random() - 0.5) * shake * 0.45,
    );
    this.camera.lookAt(this.cameraLook);

    // Dynamic FOV kick for sprinting or supersonic rocket flight
    let targetFov = 58;
    if (this.rocketState === 'boarded') {
      if (this.cameraMode === 'cockpit') {
        targetFov = 66 + Math.min(10, this.rocketPhysics.speed * 0.08);
      } else {
        targetFov = 58 + Math.min(14, this.rocketPhysics.speed * 0.12);
      }
    } else if (this.player.sprinting) {
      targetFov = 64;
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7.0, dt);
      this.camera.updateProjectionMatrix();
    }

    // Throttled HUD update (~12Hz)
    if (this.elapsed - this.lastHudEmit >= 0.08) {
      this.emitTelemetry(false);
    }
  }

  private computeRocketProximity(): { distance: number; inRange: boolean } {
    if (this.evaSpacewalk) {
      const d = Math.hypot(
        this.evaPos.x - this.rocketPhysics.gx,
        this.evaPos.y - this.rocketPhysics.gy,
        this.evaPos.z - this.rocketPhysics.gz,
      );
      return { distance: d, inRange: d <= 12.0 };
    }
    if (this.sphericalWalk) {
      const d = Math.hypot(
        this.sphericalWalk.gx - this.rocketPhysics.gx,
        this.sphericalWalk.gy - this.rocketPhysics.gy,
        this.sphericalWalk.gz - this.rocketPhysics.gz,
      );
      return { distance: d, inRange: d <= 9.2 };
    }
    return checkRocketProximity(
      this.player.x,
      this.player.z,
      this.rocketPhysics.x,
      this.rocketPhysics.z,
    );
  }

  private handlePrimaryWeaponFire(camGalOrigin: Vec3, camForward: Vec3): void {
    if (this.primaryFireCooldown > 0) return;

    if (this.rocketState === 'boarded') {
      this.primaryFireCooldown = 0.15;
      _rocketQuat.set(
        this.rocketPhysics.qx,
        this.rocketPhysics.qy,
        this.rocketPhysics.qz,
        this.rocketPhysics.qw,
      );
      _rocketFwd.set(0, 1, 0).applyQuaternion(_rocketQuat).normalize();
      _rocketRight.set(1, 0, 0).applyQuaternion(_rocketQuat).normalize();

      const shootDir =
        this.cameraMode === 'cinematic'
          ? { x: _rocketFwd.x, y: _rocketFwd.y, z: _rocketFwd.z }
          : camForward;

      // Convergence target along crosshair (snaps cleanly onto locked enemy ship or planet)
      let targetGal: Vec3 = {
        x: camGalOrigin.x + shootDir.x * 260,
        y: camGalOrigin.y + shootDir.y * 260,
        z: camGalOrigin.z + shootDir.z * 260,
      };
      if (this.aimedShip) {
        targetGal = { x: this.aimedShip.gx, y: this.aimedShip.gy, z: this.aimedShip.gz };
      } else if (this.aimedPlanetInfo && !this.aimedPlanetInfo.destroyed) {
        const p = this.aimedPlanetInfo.planet;
        targetGal = { x: p.gx, y: p.gy, z: p.gz };
      }

      // Build camera/aim-aligned cannon basis so wing bolts streak visibly into center crosshair
      _cannonFwd.set(shootDir.x, shootDir.y, shootDir.z).normalize();
      _cannonRight.crossVectors(_cannonFwd, this.camera.up);
      if (_cannonRight.lengthSq() < 0.001) {
        _cannonRight.copy(_rocketRight);
      } else {
        _cannonRight.normalize();
      }
      _cannonUp.crossVectors(_cannonRight, _cannonFwd).normalize();

      const anchorPos: Vec3 =
        this.cameraMode === 'cockpit'
          ? {
              x: camGalOrigin.x + _cannonFwd.x * 4.5 - _cannonUp.x * 0.72,
              y: camGalOrigin.y + _cannonFwd.y * 4.5 - _cannonUp.y * 0.72,
              z: camGalOrigin.z + _cannonFwd.z * 4.5 - _cannonUp.z * 0.72,
            }
          : {
              x: this.rocketPhysics.gx + _cannonFwd.x * 4.2,
              y: this.rocketPhysics.gy + _cannonFwd.y * 4.2,
              z: this.rocketPhysics.gz + _cannonFwd.z * 4.2,
            };

      const boltSpeed = 270;
      for (const side of [-2.05, 2.05]) {
        const origin: Vec3 = {
          x: anchorPos.x + _cannonRight.x * side,
          y: anchorPos.y + _cannonRight.y * side,
          z: anchorPos.z + _cannonRight.z * side,
        };
        const dx = targetGal.x - origin.x;
        const dy = targetGal.y - origin.y;
        const dz = targetGal.z - origin.z;
        const dist = Math.hypot(dx, dy, dz) || 1;
        spawnProjectileInPool(
          this.projectiles,
          'rocket_laser',
          origin,
          {
            x: (dx / dist) * boltSpeed,
            y: (dy / dist) * boltSpeed,
            z: (dz / dist) * boltSpeed,
          },
          48,
          '#22d3ee',
          3.2,
          0.62,
        );
        this.combatRenderer.spawnExplosion(origin.x, origin.y, origin.z, 1.9, '#67e8f9');
      }
      this.cameraShakeTrauma = Math.max(this.cameraShakeTrauma, 0.08);
      this.sound.playBlasterShot();
      return;
    }

    // Explorer Blaster Rifle (on planet OR during outer-space EVA spacewalk!)
    this.primaryFireCooldown = 0.22;
    this.gunAimTimer = 0.72;
    this.gunRecoil = 1.0;

    this.astronaut.getMuzzleWorldPosition(_muzzleWorld);
    const muzzleGal: Vec3 = {
      x: _muzzleWorld.x + this.floatingOrigin.x,
      y: _muzzleWorld.y + this.floatingOrigin.y,
      z: _muzzleWorld.z + this.floatingOrigin.z,
    };

    let targetGal: Vec3 = {
      x: camGalOrigin.x + camForward.x * 120,
      y: camGalOrigin.y + camForward.y * 120,
      z: camGalOrigin.z + camForward.z * 120,
    };
    if (this.aimedShip) {
      targetGal = { x: this.aimedShip.gx, y: this.aimedShip.gy, z: this.aimedShip.gz };
    }

    const dx = targetGal.x - muzzleGal.x;
    const dy = targetGal.y - muzzleGal.y;
    const dz = targetGal.z - muzzleGal.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const boltSpeed = 95;

    spawnProjectileInPool(
      this.projectiles,
      'player_rifle',
      muzzleGal,
      {
        x: (dx / dist) * boltSpeed,
        y: (dy / dist) * boltSpeed,
        z: (dz / dist) * boltSpeed,
      },
      36,
      '#38bdf8',
      1.65,
      0.5,
    );
    this.sound.playBlasterShot();
  }

  private handleMissileLaunch(camGalOrigin: Vec3, camForward: Vec3): void {
    if (this.rocketState !== 'boarded') return;
    if (this.missileAmmo <= 0 || this.missileCooldown > 0) return;

    this.missileAmmo -= 1;
    this.missileCooldown = ROCKET_MISSILE_COOLDOWN_SEC;

    _rocketQuat.set(
      this.rocketPhysics.qx,
      this.rocketPhysics.qy,
      this.rocketPhysics.qz,
      this.rocketPhysics.qw,
    );
    _rocketFwd.set(0, 1, 0).applyQuaternion(_rocketQuat).normalize();
    const launchDir =
      this.cameraMode === 'cinematic'
        ? { x: _rocketFwd.x, y: _rocketFwd.y, z: _rocketFwd.z }
        : camForward;

    let targetKind: HomingMissileState['targetKind'] = 'none';
    let targetId: string | null = null;
    if (this.aimedShip) {
      targetKind = 'ship';
      targetId = this.aimedShip.id;
    } else if (this.aimedPlanetInfo && !this.aimedPlanetInfo.destroyed) {
      targetKind = 'planet';
      targetId = this.aimedPlanetInfo.planet.id;
    } else if (
      this.targetDestinationId &&
      !this.universeManager.isPlanetDestroyed(this.targetDestinationId)
    ) {
      targetKind = 'planet';
      targetId = this.targetDestinationId;
    } else {
      const fallbackPlanet = findFallbackPlanetTarget(
        camGalOrigin,
        launchDir,
        this.lastLoadedCandidates,
        this.universeManager.getDestroyedPlanetIds(),
      );
      if (fallbackPlanet) {
        targetKind = 'planet';
        targetId = fallbackPlanet.id;
      }
    }

    const lLen = Math.hypot(launchDir.x, launchDir.y, launchDir.z) || 1;
    const ux = launchDir.x / lLen;
    const uy = launchDir.y / lLen;
    const uz = launchDir.z / lLen;

    const launchOrigin: Vec3 =
      this.cameraMode === 'cockpit'
        ? {
            x: camGalOrigin.x + ux * 5.2,
            y: camGalOrigin.y + uy * 5.2 - 0.6,
            z: camGalOrigin.z + uz * 5.2,
          }
        : {
            x: this.rocketPhysics.gx + ux * 5.4,
            y: this.rocketPhysics.gy + uy * 5.4 + 1.5,
            z: this.rocketPhysics.gz + uz * 5.4,
          };

    spawnMissileInPool(
      this.missiles,
      launchOrigin,
      {
        x: ux * ROCKET_MISSILE_SPEED,
        y: uy * ROCKET_MISSILE_SPEED,
        z: uz * ROCKET_MISSILE_SPEED,
      },
      targetKind,
      targetId,
      ROCKET_MISSILE_SPEED,
      160,
      ROCKET_MISSILE_MAX_LIFE,
    );
    this.combatRenderer.spawnExplosion(launchOrigin.x, launchOrigin.y, launchOrigin.z, 3.4, '#fbbf24');
    this.sound.playMissileLaunch();
    this.cameraShakeTrauma = Math.max(this.cameraShakeTrauma, 0.32);
    this.emitTelemetry(true);
  }

  private emitTelemetry(force: boolean): void {
    if (!force && this.disposed) return;
    this.lastHudEmit = this.elapsed;

    const prox = this.computeRocketProximity();
    const levelInfo = computeLevelProgress(this.totalXp);
    const discoveredCount = this.environment.crystalNodes.filter((n) => n.discovered).length;
    const totalDiscoverables = this.environment.crystalNodes.length;

    // Project 3D rocket hatch prompt position into screen space
    let promptVisible = false;
    let promptScreenX = 0;
    let promptScreenY = 0;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (this.phase === 'playing' && this.rocketState === 'ready') {
      _projVec.copy(this.rocketComplex.hatchTargetWorld);
      _projVec.project(this.camera);
      if (_projVec.z >= -1 && _projVec.z <= 1) {
        promptScreenX = (_projVec.x * 0.5 + 0.5) * w;
        promptScreenY = (-_projVec.y * 0.5 + 0.5) * h;
        promptVisible =
          promptScreenX > 60 &&
          promptScreenX < w - 60 &&
          promptScreenY > 60 &&
          promptScreenY < h - 60;
      }
    }

    // Project selected Galaxy destination waypoint onto screen (clamped to perimeter if off-screen)
    const galPos = this.getActiveGalacticPosition();
    let targetDestinationName: string | null = null;
    let targetDistance = 0;
    let waypointVisible = false;
    let waypointScreenX = w * 0.5;
    let waypointScreenY = h * 0.5;

    if (this.targetDestinationId) {
      const targetPlanet = this.universeManager.getPlanetById(this.targetDestinationId);
      if (targetPlanet) {
        targetDestinationName = targetPlanet.name;
        const distCenter = Math.hypot(
          targetPlanet.gx - galPos.x,
          targetPlanet.gy - galPos.y,
          targetPlanet.gz - galPos.z,
        );
        targetDistance = Math.max(0, Math.round(distCenter - targetPlanet.radius));

        if (this.phase === 'playing' && targetDistance > 15 && this.warpTimer === 0) {
          _projVec.set(
            targetPlanet.gx - this.floatingOrigin.x,
            targetPlanet.gy - this.floatingOrigin.y,
            targetPlanet.gz - this.floatingOrigin.z,
          );
          _projVec.project(this.camera);
          // Flip behind-camera projection so off-screen chevron still points toward target edge
          if (_projVec.z > 1) {
            _projVec.x = -_projVec.x;
            _projVec.y = -_projVec.y;
          }
          const rawX = (_projVec.x * 0.5 + 0.5) * w;
          const rawY = (-_projVec.y * 0.5 + 0.5) * h;
          const minX = w >= 768 ? 290 : 64;
          const maxX = w >= 768 ? Math.max(290, w - 210) : Math.max(64, w - 64);
          waypointScreenX = THREE.MathUtils.clamp(rawX, minX, maxX);
          waypointScreenY = THREE.MathUtils.clamp(rawY, 92, Math.max(92, h - 88));
          waypointVisible = true;
        }
      }
    }

    const attitude = extractAttitudeAngles(this.rocketPhysics);
    const pctThrottle = Math.round(this.rocketPhysics.throttle * 100);
    let engineStatus = 'STANDBY';
    if (this.warpTimer > 0) {
      engineStatus = 'HYPERSPACE WARP';
    } else if (this.rocketPhysics.flightPhase === 'countdown') {
      engineStatus = `IGNITION T-${Math.max(1, Math.ceil(this.rocketPhysics.countdownTimer))}`;
    } else if (this.rocketPhysics.flightPhase === 'landed') {
      engineStatus = 'LANDED';
    } else if (this.rocketPhysics.fuel <= 0.1) {
      engineStatus = 'FUEL DEPLETED';
    } else if (this.rocketPhysics.engineActive) {
      engineStatus = `THRUST ${pctThrottle}%`;
    } else if (
      this.rocketPhysics.flightPhase === 'launched' ||
      this.rocketPhysics.flightPhase === 'space'
    ) {
      engineStatus = 'COASTING';
    }

    let interactionMessage = '';
    let objectiveText = 'Explore the Frontier & Approach the Launchpad';
    const landingAvailable =
      this.rocketState === 'boarded' &&
      canInitiatePlanetLanding(this.rocketPhysics, this.activePlanet);

    if (this.rocketState === 'boarded') {
      if (this.warpTimer > 0) {
        interactionMessage = 'Engaging Hyperspace Drive...';
        objectiveText = `Warping to ${targetDestinationName ?? 'Destination'}`;
      } else if (this.rocketPhysics.flightPhase === 'landing') {
        interactionMessage = `Atmospheric Entry — Landing on ${this.activePlanet.name}`;
        objectiveText = `Autopilot Descent onto ${this.activePlanet.name} (${this.activePlanet.gravity.toFixed(1)} m/s²)`;
      } else if (this.rocketPhysics.flightPhase === 'standby') {
        interactionMessage = 'Cockpit Ready — Press Space to Launch';
        objectiveText = 'Space Launch · Click/Q Rapid Laser · R-Click/B Missile · G Galaxy';
      } else if (this.rocketPhysics.flightPhase === 'countdown') {
        interactionMessage = `Launch Sequence T-${Math.max(1, Math.ceil(this.rocketPhysics.countdownTimer))}s`;
        objectiveText = 'Main Engine Ignition Sequence Active';
      } else if (this.rocketPhysics.flightPhase === 'space') {
        interactionMessage = landingAvailable
          ? `Approaching ${this.activePlanet.name} — Press L to Land`
          : this.rocketPhysics.autoPilotTargetId
            ? `Auto-Fly Lock Active — Cruising to ${targetDestinationName ?? 'Target'}`
            : 'Click/Q Lasers · R-Click/B Planet Missile · T Auto-Fly · F EVA';
        objectiveText = landingAvailable
          ? `L Land on ${this.activePlanet.name} · B Missile · F EVA Spacewalk`
          : this.aimedPlanetInfo
            ? `Locked ${this.aimedPlanetInfo.planet.name} · B Planet-Buster (2 Hits) · T Auto-Fly`
            : 'Mouse Aim · Click/Q Lasers · R-Click/B Missile · T Auto-Fly · F EVA';
      } else if (this.rocketPhysics.flightPhase === 'landed') {
        interactionMessage = `Touchdown on ${this.activePlanet.name} — Press F to Exit`;
        objectiveText = `Landed on ${this.activePlanet.name} (${this.activePlanet.gravity.toFixed(1)} m/s²) · F Exit · Space Relaunch`;
      } else {
        interactionMessage = landingAvailable
          ? `Press L to Initiate Landing on ${this.activePlanet.name}`
          : 'Atmospheric Ascent — Click/Q Lasers · R-Click/B Missile · T Auto-Fly';
        objectiveText = landingAvailable
          ? `Press L to Land on ${this.activePlanet.name} · G Galaxy Map`
          : 'Mouse Aim · Click/Q Lasers · R-Click/B Missile · T Auto-Fly · F EVA';
      }
    } else if (this.rocketState === 'boarding') {
      interactionMessage = 'Boarding Rocket Airlock...';
      objectiveText = 'Transitioning to Cockpit';
    } else if (this.evaSpacewalk) {
      interactionMessage =
        this.rocketState === 'ready'
          ? 'Press E to Board Rocket'
          : 'EVA Zero-G Spacewalk · WASD Fly · Click/Q Blaster';
      objectiveText =
        'EVA Spacewalk · WASD Fly · Space/Ctrl Vertical · Click/Q Blaster · E Board Rocket';
    } else if (this.rocketState === 'ready') {
      interactionMessage = 'Press E to Board Rocket';
      objectiveText = `Rocket Ready on ${this.activePlanet.name} · E Board · Click/Q Blaster`;
    } else if (!this.activePlanet.isHomePlanet) {
      objectiveText = `Exploring ${this.activePlanet.name} (${this.activePlanet.biome}) · Click/Q Blaster · J Quest`;
    } else if (discoveredCount > 0 && discoveredCount < totalDiscoverables) {
      objectiveText = `Crystals (${discoveredCount}/${totalDiscoverables}) · Click/Q Blaster · E Board · R Pulse`;
    }

    // Nearest surface interactable context hint & nearby creature readout
    const activeSession = this.planetSessions.get(this.activePlanet.id);
    let interactableHint: InteractableHint | null = null;
    let nearbyCreatureName: string | null = null;
    let nearbyCreatureBehavior: HudTelemetry['nearbyCreatureBehavior'] = null;
    let nearbyCreatureHpPct: number | null = null;

    if (this.phase === 'playing' && this.rocketState !== 'boarded' && this.rocketState !== 'boarding' && activeSession) {
      if (this.rocketState === 'ready') {
        interactableHint = {
          kind: 'rocket',
          id: 'rocket',
          label: 'Board Rocket',
          sublabel: this.evaSpacewalk ? 'Space EVA Airlock' : this.activePlanet.name,
          screenX: promptScreenX,
          screenY: promptScreenY,
          visible: promptVisible,
        };
      } else {
        const resHit = activeSession.resources
          .filter((r) => !r.collected)
          .map((r) => ({
            r,
            d: Math.hypot(r.gx - galPos.x, r.gy - galPos.y, r.gz - galPos.z),
          }))
          .sort((a, b) => a.d - b.d)[0];

        const ruinHit = activeSession.ruins
          .filter((r) => !r.activated)
          .map((r) => ({
            r,
            d: Math.hypot(r.gx - galPos.x, r.gy - galPos.y, r.gz - galPos.z),
          }))
          .sort((a, b) => a.d - b.d)[0];

        const scanHit = activeSession.creatures
          .filter((c) => c.aiMode !== 'defeated' && !c.scanned)
          .map((c) => ({
            c,
            d: Math.hypot(c.gx - galPos.x, c.gy - galPos.y, c.gz - galPos.z),
          }))
          .sort((a, b) => a.d - b.d)[0];

        const projectHint = (gx: number, gy: number, gz: number) => {
          _projVec.set(
            gx - this.floatingOrigin.x,
            gy - this.floatingOrigin.y + 1.4,
            gz - this.floatingOrigin.z,
          );
          _projVec.project(this.camera);
          const sx = (_projVec.x * 0.5 + 0.5) * w;
          const sy = (-_projVec.y * 0.5 + 0.5) * h;
          const ok =
            _projVec.z >= -1 &&
            _projVec.z <= 1 &&
            sx > 70 &&
            sx < w - 70 &&
            sy > 70 &&
            sy < h - 70;
          return { sx, sy, ok };
        };

        if (resHit && resHit.d <= 4.5) {
          const p = projectHint(resHit.r.gx, resHit.r.gy, resHit.r.gz);
          interactableHint = {
            kind: 'resource',
            id: resHit.r.id,
            label: `Harvest ${resHit.r.name}`,
            sublabel: `${resHit.r.rarity.toUpperCase()} +${resHit.r.amount}`,
            screenX: p.sx,
            screenY: p.sy,
            visible: p.ok,
          };
        } else if (ruinHit && ruinHit.d <= 5.2) {
          const p = projectHint(ruinHit.r.gx, ruinHit.r.gy, ruinHit.r.gz);
          interactableHint = {
            kind: 'ruin',
            id: ruinHit.r.id,
            label: `Awaken ${ruinHit.r.name}`,
            sublabel: 'Ancient Sanctuary + Relic',
            screenX: p.sx,
            screenY: p.sy,
            visible: p.ok,
          };
        } else if (scanHit && scanHit.d <= 7.8) {
          const p = projectHint(scanHit.c.gx, scanHit.c.gy, scanHit.c.gz);
          interactableHint = {
            kind: 'creature',
            id: scanHit.c.id,
            label: `Scan ${scanHit.c.name}`,
            sublabel: scanHit.c.behavior.toUpperCase(),
            screenX: p.sx,
            screenY: p.sy,
            visible: p.ok,
          };
        }
      }

      const closestCreature = activeSession.creatures
        .filter((c) => c.aiMode !== 'defeated')
        .map((c) => ({
          c,
          d: Math.hypot(c.gx - galPos.x, c.gy - galPos.y, c.gz - galPos.z),
        }))
        .sort((a, b) => a.d - b.d)[0];

      if (closestCreature && closestCreature.d <= 16) {
        nearbyCreatureName = `${closestCreature.c.name}${closestCreature.c.size === 'giant' ? ' (GIANT)' : closestCreature.c.size === 'large' ? ' (LARGE)' : ''}`;
        nearbyCreatureBehavior = closestCreature.c.behavior;
        nearbyCreatureHpPct = Math.round(
          (closestCreature.c.hp / closestCreature.c.maxHp) * 100,
        );
      }
    }

    const activeMission =
      this.missions.find((m) => !m.completed) ?? this.missions[this.missions.length - 1];
    const missionsCompletedCount = this.missions.filter((m) => m.completed).length;

    const sectorCoords = galacticToSector(galPos.x, galPos.y, galPos.z);

    const activeShipsForReadout = this.alienShipsByPlanet.get(this.activePlanet.id) ?? [];
    const closestShip = activeShipsForReadout
      .filter((s) => !s.destroyed)
      .map((s) => ({
        s,
        d: Math.hypot(s.gx - galPos.x, s.gy - galPos.y, s.gz - galPos.z),
      }))
      .sort((a, b) => a.d - b.d)[0];
    const shipDisplay = this.aimedShip ?? (closestShip && closestShip.d <= 220 ? closestShip.s : null);
    const shipDisplayDist = shipDisplay
      ? Math.round(
          Math.hypot(shipDisplay.gx - galPos.x, shipDisplay.gy - galPos.y, shipDisplay.gz - galPos.z),
        )
      : null;

    const aimedPlanetIntegrityPct = this.aimedPlanetInfo
      ? this.aimedPlanetInfo.destroyed
        ? 0
        : (this.planetIntegrity.get(this.aimedPlanetInfo.planet.id) ?? PLANET_BASE_INTEGRITY)
      : null;

    const autoPilotTargetPlanet = this.rocketPhysics.autoPilotTargetId
      ? this.universeManager.getPlanetById(this.rocketPhysics.autoPilotTargetId)
      : null;

    // Project floating damage numbers into clamped viewport screen space
    const damagePopups: DamagePopupTelemetry[] = [];
    for (const pop of this.floatingPopups) {
      const ageRatio = Math.min(1, pop.life / pop.maxLife);
      _projVec.set(
        pop.gx - this.floatingOrigin.x,
        pop.gy - this.floatingOrigin.y,
        pop.gz - this.floatingOrigin.z,
      );
      _projVec.project(this.camera);
      if (_projVec.z >= -1 && _projVec.z <= 1) {
        const sx = THREE.MathUtils.clamp((_projVec.x * 0.5 + 0.5) * w + pop.jitterX, 60, Math.max(60, w - 60));
        const sy = THREE.MathUtils.clamp(
          (-_projVec.y * 0.5 + 0.5) * h - ageRatio * 42,
          56,
          Math.max(56, h - 56),
        );
        damagePopups.push({
          id: pop.id,
          text: pop.text,
          sublabel: pop.sublabel,
          tone: pop.tone,
          screenX: sx,
          screenY: sy,
          ageRatio,
        });
      }
    }

    this.callbacks.onTelemetry({
      health: Math.round(this.player.health),
      maxHealth: this.player.maxHealth,
      energy: Math.round(this.player.energy),
      maxEnergy: this.player.maxEnergy,
      level: levelInfo.level,
      xp: levelInfo.xp,
      xpToNext: levelInfo.xpToNext,
      playerX: this.player.x,
      playerZ: this.player.z,
      playerYaw: this.player.yaw,
      cameraYaw: this.cameraYaw,
      rocketState: this.rocketState,
      distanceToRocket: Math.round(prox.distance),
      interactionMessage,
      objectiveText,
      discoveredCount,
      totalDiscoverables,
      promptScreenX,
      promptScreenY,
      promptVisible,
      speed: Math.round(this.player.speed * 10) / 10,
      grounded: this.player.grounded,
      flightPhase: this.rocketPhysics.flightPhase,
      cameraMode: this.cameraMode,
      altitude: this.rocketPhysics.altitude,
      rocketSpeed: Math.round(this.rocketPhysics.speed * 10) / 10,
      fuel: this.rocketPhysics.fuel,
      maxFuel: this.rocketPhysics.maxFuel,
      throttle: this.rocketPhysics.throttle,
      engineStatus,
      countdownTimer: this.rocketPhysics.countdownTimer,
      pitchDeg: attitude.pitchDeg,
      rollDeg: attitude.rollDeg,
      headingDeg: attitude.headingDeg,
      atmosphereMix: 1 - this.rocketPhysics.atmosphereFactor,
      canExitRocket: this.rocketPhysics.canExit,
      sectorCoords,
      currentPlanetId: this.activePlanet.id,
      currentPlanetName: this.activePlanet.name,
      currentPlanetBiome: this.activePlanet.biome,
      galacticX: Math.round(galPos.x),
      galacticY: Math.round(galPos.y),
      galacticZ: Math.round(galPos.z),
      discoveredPlanetsCount: this.universeManager.getDiscoveredCount(),
      targetDestinationId: this.targetDestinationId,
      targetDestinationName,
      targetDistance,
      waypointScreenX,
      waypointScreenY,
      waypointVisible,
      discoveryToast: this.activeDiscoveryToast,
      warpActive: this.warpTimer > 0,
      planetGravity: this.activePlanet.gravity,
      entryHeat: this.rocketPhysics.entryHeat,
      canInitiateLanding: landingAvailable,
      survival: this.survivalState,
      inventory: { ...this.inventory },
      totalResourcesCount: getTotalResourceCount(this.inventory),
      planetQuest: activeSession ? { ...activeSession.quest } : null,
      activeMissionTitle: activeMission.title,
      activeMissionProgress: activeMission.completed
        ? 'Completed'
        : `${activeMission.progress}/${activeMission.target}`,
      missionsCompletedCount,
      totalMissionsCount: this.missions.length,
      interactableHint,
      nearbyCreatureName,
      nearbyCreatureBehavior,
      nearbyCreatureHpPct,
      pulseCooldownRatio: Math.min(1, this.pulseCooldown / 0.65),
      suitCritical: this.suitCritical,
      evaSpacewalk: this.evaSpacewalk,
      aimedPlanetId: this.aimedPlanetInfo?.planet.id ?? null,
      aimedPlanetName: this.aimedPlanetInfo?.planet.name ?? null,
      aimedPlanetDistance: this.aimedPlanetInfo ? Math.round(this.aimedPlanetInfo.distance) : 0,
      aimedPlanetIntegrityPct,
      aimedPlanetDestroyed: this.aimedPlanetInfo?.destroyed ?? false,
      autoPilotActive: Boolean(this.rocketPhysics.autoPilotTargetId),
      autoPilotTargetName: autoPilotTargetPlanet?.name ?? null,
      missileAmmo: this.missileAmmo,
      maxMissileAmmo: ROCKET_MAX_MISSILES,
      missileCooldownRatio: Math.min(1, this.missileCooldown / ROCKET_MISSILE_COOLDOWN_SEC),
      rocketHp: Math.round(this.rocketHp),
      rocketMaxHp: this.rocketMaxHp,
      nearbyShipName: shipDisplay?.name ?? null,
      nearbyShipHpPct: shipDisplay ? Math.round((shipDisplay.hp / shipDisplay.maxHp) * 100) : null,
      nearbyShipDistance: shipDisplayDist,
      alienShipsDestroyed: this.alienShipsDestroyed,
      planetsDestroyed: this.planetsDestroyed,
      comboCount: this.comboCount,
      comboBest: this.comboBest,
      comboTimerRatio: this.comboCount > 0 ? Math.min(1, this.comboTimer / COMBO_DECAY_SEC) : 0,
      comboRankLabel: getComboRankLabel(this.comboCount),
      damagePopups,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      const clampedTotal = Math.min(rawDt, 0.25);

      // Substep simulation in <= 0.04s increments to prevent tunneling while keeping true speed on low-FPS software WebGL
      let remaining = clampedTotal;
      while (remaining > 0.0001) {
        const subDt = Math.min(remaining, 0.04);
        this.stepSimulation(subDt);
        remaining -= subDt;
      }
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.sound.stopEngineAudio();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindEvents();
    this.exitPointerLock();

    this.environment.dispose();
    this.universeManager.dispose();
    this.surfaceRenderer.dispose();
    this.combatRenderer.dispose();
    this.rocketComplex.dispose();
    this.astronaut.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.envTexture.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
