export type GamePhaseState = 'title' | 'playing' | 'paused';

export type RocketInteractionState = 'idle' | 'ready' | 'boarding' | 'boarded';

export type RocketFlightPhase =
  | 'standby'
  | 'countdown'
  | 'launched'
  | 'space'
  | 'landing'
  | 'landed';

export type CameraViewMode = 'third-person' | 'cockpit' | 'cinematic';

export type PlanetBiome =
  | 'Desert'
  | 'Jungle'
  | 'Ice'
  | 'Lava'
  | 'Ocean'
  | 'Crystal'
  | 'Alien';

export type ResourceId =
  | 'ferrite'
  | 'silicate'
  | 'cryo_shard'
  | 'magma_core'
  | 'bio_amber'
  | 'void_crystal';

export type ResourceInventory = Record<ResourceId, number>;

export type HazardKind = 'none' | 'cryo' | 'thermal' | 'toxic';

export type CreatureBehavior = 'peaceful' | 'neutral' | 'hostile';
export type CreatureSize = 'small' | 'medium' | 'large' | 'giant';
export type CreatureArchetype = 'strider' | 'golem' | 'stalker' | 'leviathan';
export type CreatureAiMode =
  | 'wander'
  | 'flee'
  | 'chase'
  | 'windup'
  | 'lunge'
  | 'stunned'
  | 'defeated';

export interface CreatureState {
  id: string;
  name: string;
  archetype: CreatureArchetype;
  behavior: CreatureBehavior;
  size: CreatureSize;
  scale: number;
  gx: number;
  gy: number;
  gz: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  aiMode: CreatureAiMode;
  modeTimer: number;
  attackCooldown: number;
  hitFlashTimer: number;
  dissolveProgress: number;
  scanned: boolean;
  provoked: boolean;
  homeGx: number;
  homeGy: number;
  homeGz: number;
  patrolPhase: number;
  primaryColor: string;
  accentColor: string;
  rewardResource: ResourceId;
}

export interface SurfaceResourceNode {
  id: string;
  resourceId: ResourceId;
  name: string;
  rarity: 'common' | 'rare' | 'exotic';
  amount: number;
  gx: number;
  gy: number;
  gz: number;
  scale: number;
  color: string;
  collected: boolean;
}

export interface AncientRuinSite {
  id: string;
  name: string;
  gx: number;
  gy: number;
  gz: number;
  yaw: number;
  discovered: boolean;
  activated: boolean;
  rewardResource: ResourceId;
  accentColor: string;
}

export interface MissionRecord {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  completed: boolean;
  xpReward: number;
  bonusResource: ResourceId;
  bonusAmount: number;
}

export interface PlanetQuestState {
  planetId: string;
  planetName: string;
  biome: PlanetBiome;
  title: string;
  mineralsCollected: number;
  mineralsTarget: number;
  creaturesScanned: number;
  creaturesTarget: number;
  ruinsActivated: number;
  ruinsTarget: number;
  completed: boolean;
  xpReward: number;
}

export interface SurvivalState {
  hazard: HazardKind;
  temperatureC: number;
  hazardLabel: string;
  drainPerSec: number;
  sheltered: boolean;
}

export interface InteractableHint {
  kind: 'rocket' | 'resource' | 'ruin' | 'creature';
  id: string;
  label: string;
  sublabel: string;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export const ALL_BIOMES: readonly PlanetBiome[] = [
  'Desert',
  'Jungle',
  'Ice',
  'Lava',
  'Ocean',
  'Crystal',
  'Alien',
] as const;

export interface Vec2 {
  x: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SectorCoord {
  sx: number;
  sy: number;
  sz: number;
}

export interface MoonDescriptor {
  id: string;
  name: string;
  radius: number;
  orbitRadius: number;
  orbitSpeed: number;
  orbitPhase: number;
  orbitTilt: number;
  color: string;
}

export interface PlanetDescriptor {
  id: string;
  name: string;
  biome: PlanetBiome;
  seed: number;
  sector: SectorCoord;
  gx: number;
  gy: number;
  gz: number;
  radius: number;
  atmosphereRadius: number;
  gravity: number;
  temperatureC: number;
  hasRings: boolean;
  ringInnerRatio: number;
  ringOuterRatio: number;
  ringTiltX: number;
  ringTiltZ: number;
  ringColor: string;
  atmosphereColor: string;
  fogColor: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  hasOceanShell: boolean;
  oceanColor: string;
  surfaceFeatureCount: number;
  moons: MoonDescriptor[];
  isHomePlanet: boolean;
}

export type CosmicFeatureKind = 'asteroid_belt' | 'space_station' | 'abandoned_ship';

export interface CosmicFeatureDescriptor {
  id: string;
  name: string;
  kind: CosmicFeatureKind;
  seed: number;
  sector: SectorCoord;
  gx: number;
  gy: number;
  gz: number;
  radius: number;
  rotationSpeed: number;
}

export interface NebulaDescriptor {
  id: string;
  gx: number;
  gy: number;
  gz: number;
  scale: number;
  primaryColor: string;
  secondaryColor: string;
}

export interface SectorDescriptor {
  key: string;
  sector: SectorCoord;
  seed: number;
  planets: PlanetDescriptor[];
  features: CosmicFeatureDescriptor[];
  nebulae: NebulaDescriptor[];
}

export interface DiscoveredPlanetRecord {
  id: string;
  name: string;
  biome: PlanetBiome;
  sector: SectorCoord;
  gx: number;
  gy: number;
  gz: number;
  radius: number;
  moonsCount: number;
  hasRings: boolean;
  temperatureC: number;
  primaryColor: string;
  atmosphereColor: string;
  landedOn: boolean;
  discoveredAt: number;
  isHomePlanet: boolean;
}

export interface DiscoveryToast {
  id: string;
  name: string;
  biome: PlanetBiome;
  moonsCount: number;
  hasRings: boolean;
  temperatureC: number;
  accentColor: string;
  kind: 'planet' | 'station' | 'ship' | 'ruin' | 'quest' | 'combat' | 'destruction';
}

export interface ColliderCylinder {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  kind: 'rock' | 'tree' | 'crystal' | 'gantry' | 'rocket';
}

export interface WorldLandmark {
  id: string;
  x: number;
  z: number;
  scale: number;
  rotation: number;
  kind: 'tree' | 'crystal' | 'rock' | 'shrub';
  colorVariant: number;
}

export interface PlayerPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpHeldPrev: boolean;
  sprinting: boolean;
  speed: number;
  distanceTraveled: number;
  health: number;
  maxHealth: number;
  energy: number;
  maxEnergy: number;
  peakFallSpeed: number;
  landSquash: number;
  jumpStretch: number;
  onLaunchpad: boolean;
}

export interface InputSnapshot {
  moveX: number; // -1..1 (right positive)
  moveZ: number; // -1..1 (forward negative in local camera space)
  sprint: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  interactJustPressed: boolean;
  cameraYaw: number;
}

export interface RocketPhysicsState {
  // Local render-space position (relative to floatingOrigin)
  x: number;
  y: number;
  z: number;
  // Double-precision galactic coordinates
  gx: number;
  gy: number;
  gz: number;
  vx: number;
  vy: number;
  vz: number;
  // Unit quaternion components (x, y, z, w) representing rocket attitude (nose = local +Y)
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  pitchRate: number;
  yawRate: number;
  rollRate: number;
  throttle: number; // 0..1
  fuel: number; // 0..maxFuel (300)
  maxFuel: number;
  flightPhase: RocketFlightPhase;
  countdownTimer: number; // counts down from 3.0 to 0
  altitude: number; // meters above active planet surface (or space range)
  speed: number; // m/s magnitude
  engineActive: boolean;
  atmosphereFactor: number; // 1.0 at surface, 0.0 in deep space
  entryHeat: number; // 0..1 atmospheric entry plasma heating
  canExit: boolean;
  grounded: boolean;
  landedPlanetId: string;
  lastInputPitch: number;
  lastInputYaw: number;
  lastInputRoll: number;
  autoPilotTargetId?: string | null;
}

export interface RocketInputSnapshot {
  pitch: number; // -1..1
  yaw: number; // -1..1
  roll: number; // -1..1
  throttleUp: boolean;
  throttleDown: boolean;
  boost: boolean;
  launchJustPressed: boolean;
  landingJustPressed?: boolean;
  aimTargetDir?: Vec3 | null;
  autoPilotDir?: Vec3 | null;
  autoPilotDistance?: number;
}

export interface MinimapMarker {
  id: string;
  x: number;
  z: number;
  kind: 'rocket' | 'crystal' | 'tree' | 'rock' | 'ruin' | 'resource';
  discovered?: boolean;
}

export interface GalaxyPlanetSummary {
  id: string;
  name: string;
  biome: PlanetBiome;
  sector: SectorCoord;
  gx: number;
  gy: number;
  gz: number;
  radius: number;
  moonsCount: number;
  hasRings: boolean;
  temperatureC: number;
  primaryColor: string;
  atmosphereColor: string;
  distance: number;
  discovered: boolean;
  landedOn: boolean;
  isHomePlanet: boolean;
  destroyed?: boolean;
}

export interface HudTelemetry {
  health: number;
  maxHealth: number;
  energy: number;
  maxEnergy: number;
  level: number;
  xp: number;
  xpToNext: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  cameraYaw: number;
  rocketState: RocketInteractionState;
  distanceToRocket: number;
  interactionMessage: string;
  objectiveText: string;
  discoveredCount: number;
  totalDiscoverables: number;
  promptScreenX: number;
  promptScreenY: number;
  promptVisible: boolean;
  speed: number;
  grounded: boolean;
  // Phase 02 Flight Telemetry
  flightPhase: RocketFlightPhase;
  cameraMode: CameraViewMode;
  altitude: number;
  rocketSpeed: number;
  fuel: number;
  maxFuel: number;
  throttle: number;
  engineStatus: string;
  countdownTimer: number;
  pitchDeg: number;
  rollDeg: number;
  headingDeg: number;
  atmosphereMix: number; // 0 = planet surface, 1 = outer space
  canExitRocket: boolean;
  // Phase 03 Infinite Procedural Universe Telemetry
  sectorCoords: SectorCoord;
  currentPlanetId: string;
  currentPlanetName: string;
  currentPlanetBiome: PlanetBiome;
  galacticX: number;
  galacticY: number;
  galacticZ: number;
  discoveredPlanetsCount: number;
  targetDestinationId: string | null;
  targetDestinationName: string | null;
  targetDistance: number;
  waypointScreenX: number;
  waypointScreenY: number;
  waypointVisible: boolean;
  discoveryToast: DiscoveryToast | null;
  warpActive: boolean;
  // Phase 04 Planet Landing, Survival, Exploration & Progression Telemetry
  planetGravity: number;
  entryHeat: number;
  canInitiateLanding: boolean;
  survival: SurvivalState;
  inventory: ResourceInventory;
  totalResourcesCount: number;
  planetQuest: PlanetQuestState | null;
  activeMissionTitle: string;
  activeMissionProgress: string;
  missionsCompletedCount: number;
  totalMissionsCount: number;
  interactableHint: InteractableHint | null;
  nearbyCreatureName: string | null;
  nearbyCreatureBehavior: CreatureBehavior | null;
  nearbyCreatureHpPct: number | null;
  pulseCooldownRatio: number;
  suitCritical: boolean;
  // Phase 05 Combat, EVA Spacewalk, Assisted Aim-Flight & Planet Destruction Telemetry
  evaSpacewalk: boolean;
  aimedPlanetId: string | null;
  aimedPlanetName: string | null;
  aimedPlanetDistance: number;
  aimedPlanetIntegrityPct: number | null;
  aimedPlanetDestroyed: boolean;
  autoPilotActive: boolean;
  autoPilotTargetName: string | null;
  missileAmmo: number;
  maxMissileAmmo: number;
  missileCooldownRatio: number;
  rocketHp: number;
  rocketMaxHp: number;
  nearbyShipName: string | null;
  nearbyShipHpPct: number | null;
  nearbyShipDistance: number | null;
  alienShipsDestroyed: number;
  planetsDestroyed: number;
  // Fighting-Game Combo & Floating Damage Telemetry
  comboCount: number;
  comboBest: number;
  comboTimerRatio: number;
  comboRankLabel: string;
  damagePopups: DamagePopupTelemetry[];
}

export interface DamagePopupTelemetry {
  id: number;
  text: string;
  sublabel?: string;
  tone: 'laser' | 'missile' | 'crit' | 'shatter' | 'shield' | 'player';
  screenX: number;
  screenY: number;
  ageRatio: number; // 0 (fresh) .. 1 (fading out)
}

export interface TouchControlsInput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  jumpPressed: boolean;
  interactPressed: boolean;
  pulsePressed?: boolean;
  firePressed?: boolean;
  missilePressed?: boolean;
  throttleDelta: number;
  rollDelta: number;
}

export type AlienShipKind = 'interceptor' | 'raider';

export interface AlienShipState {
  id: string;
  name: string;
  kind: AlienShipKind;
  planetId: string;
  inAtmosphere: boolean;
  gx: number;
  gy: number;
  gz: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  orbitAngle: number;
  orbitRadius: number;
  orbitAltitude: number;
  fireCooldown: number;
  hitFlashTimer: number;
  dissolveProgress: number;
  destroyed: boolean;
  primaryColor: string;
  accentColor: string;
}

export type ProjectileKind = 'player_rifle' | 'rocket_laser' | 'alien_laser' | 'creature_spit';

export interface ProjectileState {
  active: boolean;
  kind: ProjectileKind;
  gx: number;
  gy: number;
  gz: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  damage: number;
  radius: number;
  color: string;
}

export interface HomingMissileState {
  active: boolean;
  gx: number;
  gy: number;
  gz: number;
  vx: number;
  vy: number;
  vz: number;
  speed: number;
  life: number;
  maxLife: number;
  targetKind: 'ship' | 'planet' | 'none';
  targetId: string | null;
  damage: number;
}

export interface AimedPlanetInfo {
  planet: PlanetDescriptor;
  distance: number;
  angleRad: number;
  destroyed: boolean;
}

