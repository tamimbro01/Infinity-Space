import { useCallback, useEffect, useRef, useState } from 'react';
import { GalaxyModal } from './components/GalaxyModal';
import { GameHud } from './components/GameHud';
import { MissionsCargoModal } from './components/MissionsCargoModal';
import { PauseModal } from './components/PauseModal';
import { TitleOverlay } from './components/TitleOverlay';
import { createEmptyInventory } from './game/exploration';
import { GameEngine } from './game/GameEngine';
import { HOME_PLANET_ID } from './game/universe';
import type {
  CameraViewMode,
  GalaxyPlanetSummary,
  GamePhaseState,
  HudTelemetry,
  MinimapMarker,
  MissionRecord,
  PlanetQuestState,
  ResourceInventory,
  TouchControlsInput,
} from './game/types';

const INITIAL_TELEMETRY: HudTelemetry = {
  health: 100,
  maxHealth: 100,
  energy: 100,
  maxEnergy: 100,
  level: 1,
  xp: 0,
  xpToNext: 100,
  playerX: 0,
  playerZ: 3,
  playerYaw: 0,
  cameraYaw: 0,
  rocketState: 'idle',
  distanceToRocket: 27,
  interactionMessage: '',
  objectiveText: 'Explore the Frontier & Approach the Launchpad',
  discoveredCount: 0,
  totalDiscoverables: 10,
  promptScreenX: 0,
  promptScreenY: 0,
  promptVisible: false,
  speed: 0,
  grounded: true,
  flightPhase: 'standby',
  cameraMode: 'cockpit',
  altitude: 0,
  rocketSpeed: 0,
  fuel: 300,
  maxFuel: 300,
  throttle: 0,
  engineStatus: 'STANDBY',
  countdownTimer: 3,
  pitchDeg: 0,
  rollDeg: 0,
  headingDeg: 0,
  atmosphereMix: 0,
  canExitRocket: true,
  sectorCoords: { sx: 0, sy: 0, sz: 0 },
  currentPlanetId: HOME_PLANET_ID,
  currentPlanetName: 'Aurelia Prime',
  currentPlanetBiome: 'Desert',
  galacticX: 0,
  galacticY: 0,
  galacticZ: 3,
  discoveredPlanetsCount: 1,
  targetDestinationId: null,
  targetDestinationName: null,
  targetDistance: 0,
  waypointScreenX: 0,
  waypointScreenY: 0,
  waypointVisible: false,
  discoveryToast: null,
  warpActive: false,
  planetGravity: 15.5,
  entryHeat: 0,
  canInitiateLanding: false,
  survival: {
    hazard: 'none',
    temperatureC: 34,
    hazardLabel: 'Nominal Atmosphere',
    drainPerSec: 0,
    sheltered: false,
  },
  inventory: createEmptyInventory(),
  totalResourcesCount: 0,
  planetQuest: null,
  activeMissionTitle: 'Pioneer Liftoff',
  activeMissionProgress: '0/1',
  missionsCompletedCount: 0,
  totalMissionsCount: 6,
  interactableHint: null,
  nearbyCreatureName: null,
  nearbyCreatureBehavior: null,
  nearbyCreatureHpPct: null,
  pulseCooldownRatio: 0,
  suitCritical: false,
  evaSpacewalk: false,
  aimedPlanetId: null,
  aimedPlanetName: null,
  aimedPlanetDistance: 0,
  aimedPlanetIntegrityPct: null,
  aimedPlanetDestroyed: false,
  autoPilotActive: false,
  autoPilotTargetName: null,
  missileAmmo: 6,
  maxMissileAmmo: 6,
  missileCooldownRatio: 0,
  rocketHp: 200,
  rocketMaxHp: 200,
  nearbyShipName: null,
  nearbyShipHpPct: null,
  nearbyShipDistance: null,
  alienShipsDestroyed: 0,
  planetsDestroyed: 0,
  comboCount: 0,
  comboBest: 0,
  comboTimerRatio: 0,
  comboRankLabel: '',
  damagePopups: [],
};

interface ProgressionSnapshotState {
  missions: MissionRecord[];
  planetQuest: PlanetQuestState | null;
  inventory: ResourceInventory;
  fuel: number;
  maxFuel: number;
  health: number;
  maxHealth: number;
  energy: number;
  maxEnergy: number;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [phase, setPhase] = useState<GamePhaseState>('title');
  const [telemetry, setTelemetry] = useState<HudTelemetry>(INITIAL_TELEMETRY);
  const [markers, setMarkers] = useState<MinimapMarker[]>([]);
  const [muted, setMuted] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [galaxyOpen, setGalaxyOpen] = useState(false);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [galaxyPlanets, setGalaxyPlanets] = useState<GalaxyPlanetSummary[]>([]);
  const [progressionSnapshot, setProgressionSnapshot] = useState<ProgressionSnapshotState>({
    missions: [],
    planetQuest: null,
    inventory: createEmptyInventory(),
    fuel: 300,
    maxFuel: 300,
    health: 100,
    maxHealth: 100,
    energy: 100,
    maxEnergy: 100,
  });
  const [showTouchControls, setShowTouchControls] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.innerWidth < 900 ||
      window.matchMedia('(pointer: coarse)').matches
    );
  });

  // Keep touch controls synced on viewport resize to mobile width
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 900) {
        setShowTouchControls(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Mount Three.js engine once
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new GameEngine(
      mountEl,
      {
        onPhaseChange: (nextPhase) => {
          setPhase(nextPhase);
          if (nextPhase !== 'playing') {
            setGalaxyOpen(false);
            setMissionsOpen(false);
            engineRef.current?.setModalOpen(false);
          }
        },
        onTelemetry: (next) => setTelemetry(next),
        onContextLostChange: (lost) => setContextLost(lost),
      },
      autostart,
    );

    engineRef.current = engine;
    setMarkers(engine.getMinimapMarkers());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const refreshGalaxyList = useCallback(() => {
    if (engineRef.current) {
      setGalaxyPlanets(engineRef.current.getGalaxyPlanets());
    }
  }, []);

  const refreshProgression = useCallback(() => {
    if (engineRef.current) {
      setProgressionSnapshot(engineRef.current.getProgressionSnapshot());
    }
  }, []);

  const openGalaxyModal = useCallback(() => {
    if (!engineRef.current) return;
    setMissionsOpen(false);
    refreshGalaxyList();
    setGalaxyOpen(true);
    engineRef.current.setModalOpen(true);
  }, [refreshGalaxyList]);

  const closeGalaxyModal = useCallback(() => {
    setGalaxyOpen(false);
    engineRef.current?.setModalOpen(false);
  }, []);

  const openMissionsModal = useCallback(() => {
    if (!engineRef.current) return;
    setGalaxyOpen(false);
    refreshProgression();
    setMissionsOpen(true);
    engineRef.current.setModalOpen(true);
  }, [refreshProgression]);

  const closeMissionsModal = useCallback(() => {
    setMissionsOpen(false);
    engineRef.current?.setModalOpen(false);
  }, []);

  // Global M (Mute), G (Galaxy Map), J (Missions & Cargo), and Escape modal dismissal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !e.repeat) {
        setMuted((prev) => {
          const next = !prev;
          engineRef.current?.setMuted(next);
          return next;
        });
        return;
      }
      if (e.code === 'KeyG' && !e.repeat && phase === 'playing') {
        e.preventDefault();
        if (galaxyOpen) {
          closeGalaxyModal();
        } else {
          openGalaxyModal();
        }
        return;
      }
      if (e.code === 'KeyJ' && !e.repeat && phase === 'playing') {
        e.preventDefault();
        if (missionsOpen) {
          closeMissionsModal();
        } else {
          openMissionsModal();
        }
        return;
      }
      if (e.code === 'Escape' && !e.repeat && (galaxyOpen || missionsOpen)) {
        e.preventDefault();
        if (galaxyOpen) closeGalaxyModal();
        if (missionsOpen) closeMissionsModal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    phase,
    galaxyOpen,
    missionsOpen,
    openGalaxyModal,
    closeGalaxyModal,
    openMissionsModal,
    closeMissionsModal,
  ]);

  // Refresh planet distances periodically while Galaxy modal is open
  useEffect(() => {
    if (!galaxyOpen) return;
    refreshGalaxyList();
    const id = window.setInterval(refreshGalaxyList, 450);
    return () => window.clearInterval(id);
  }, [galaxyOpen, refreshGalaxyList]);

  // Keep modal progression & telemetry live while Missions/Cargo modal is open
  useEffect(() => {
    if (!missionsOpen) return;
    refreshProgression();
    const id = window.setInterval(refreshProgression, 450);
    return () => window.clearInterval(id);
  }, [missionsOpen, refreshProgression]);

  // Sync modal pause state when Suit Critical Beacon appears
  useEffect(() => {
    if (telemetry.suitCritical) {
      setGalaxyOpen(false);
      setMissionsOpen(false);
      engineRef.current?.setModalOpen(true);
    }
  }, [telemetry.suitCritical]);

  const handleStart = useCallback(() => {
    engineRef.current?.startGame();
  }, []);

  const handlePause = useCallback(() => {
    setGalaxyOpen(false);
    setMissionsOpen(false);
    engineRef.current?.setModalOpen(false);
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handleReset = useCallback(() => {
    setGalaxyOpen(false);
    setMissionsOpen(false);
    engineRef.current?.setModalOpen(false);
    engineRef.current?.resetToSpawn();
  }, []);

  const handleExitToTitle = useCallback(() => {
    setGalaxyOpen(false);
    setMissionsOpen(false);
    engineRef.current?.setModalOpen(false);
    engineRef.current?.returnToTitle();
  }, []);

  const handleInteract = useCallback(() => {
    engineRef.current?.triggerInteract();
  }, []);

  const handlePulse = useCallback(() => {
    engineRef.current?.fireScannerPulse();
  }, []);

  const handleFirePrimary = useCallback(() => {
    engineRef.current?.firePrimaryWeapon();
  }, []);

  const handleFireMissile = useCallback(() => {
    engineRef.current?.fireMissile();
  }, []);

  const handleToggleAutoPilot = useCallback(() => {
    engineRef.current?.toggleAutoFlyLock();
  }, []);

  const handleLaunchRocket = useCallback(() => {
    engineRef.current?.launchRocket();
  }, []);

  const handleInitiateLanding = useCallback(() => {
    engineRef.current?.initiateLanding();
  }, []);

  const handleCycleCamera = useCallback(() => {
    engineRef.current?.cycleCameraMode();
  }, []);

  const handleSetCameraMode = useCallback((mode: CameraViewMode) => {
    engineRef.current?.setCameraMode(mode);
  }, []);

  const handleAdjustThrottle = useCallback((delta: number) => {
    engineRef.current?.adjustThrottle(delta);
  }, []);

  const handleExitRocket = useCallback(() => {
    engineRef.current?.exitRocket();
  }, []);

  const handleSelectDestination = useCallback(
    (planetId: string | null) => {
      engineRef.current?.setTargetDestination(planetId);
      refreshGalaxyList();
    },
    [refreshGalaxyList],
  );

  const handleWarpToPlanet = useCallback((planetId: string) => {
    engineRef.current?.warpToPlanet(planetId);
  }, []);

  const handleSynthesizeFuel = useCallback(() => {
    if (!engineRef.current) {
      return { success: false, message: 'Engine unavailable.' };
    }
    const res = engineRef.current.synthesizeFuelFromCargo();
    refreshProgression();
    return res;
  }, [refreshProgression]);

  const handleRechargeSuit = useCallback(() => {
    if (!engineRef.current) {
      return { success: false, message: 'Engine unavailable.' };
    }
    const res = engineRef.current.rechargeSuitFromCargo();
    refreshProgression();
    return res;
  }, [refreshProgression]);

  const handleReviveAtRocket = useCallback(() => {
    engineRef.current?.setModalOpen(false);
    engineRef.current?.reviveAtRocket();
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleTouchChange = useCallback((input: Partial<TouchControlsInput>) => {
    engineRef.current?.setTouchInput(input);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-sky-400/40 bg-slate-900 p-6">
            <h2 className="font-display font-bold text-xl text-white">Graphics Context Interrupted</h2>
            <p className="mt-2 text-sm text-slate-300">
              Your browser temporarily suspended 3D rendering. Restoring viewport...
            </p>
          </div>
        </div>
      )}

      {phase === 'title' && <TitleOverlay onStart={handleStart} />}

      {phase !== 'title' && (
        <GameHud
          telemetry={telemetry}
          markers={markers}
          muted={muted}
          showTouchControls={showTouchControls}
          onToggleTouchControls={() => setShowTouchControls((v) => !v)}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onInteract={handleInteract}
          onPulse={handlePulse}
          onFirePrimary={handleFirePrimary}
          onFireMissile={handleFireMissile}
          onToggleAutoPilot={handleToggleAutoPilot}
          onLaunchRocket={handleLaunchRocket}
          onInitiateLanding={handleInitiateLanding}
          onCycleCamera={handleCycleCamera}
          onSetCameraMode={handleSetCameraMode}
          onAdjustThrottle={handleAdjustThrottle}
          onExitRocket={handleExitRocket}
          onOpenGalaxy={openGalaxyModal}
          onOpenMissions={openMissionsModal}
          onTouchChange={handleTouchChange}
        />
      )}

      {phase === 'playing' && (
        <>
          <GalaxyModal
            open={galaxyOpen}
            telemetry={telemetry}
            planets={galaxyPlanets}
            onClose={closeGalaxyModal}
            onSelectDestination={handleSelectDestination}
            onWarpToPlanet={handleWarpToPlanet}
          />

          <MissionsCargoModal
            open={missionsOpen}
            missions={progressionSnapshot.missions}
            planetQuest={progressionSnapshot.planetQuest}
            inventory={progressionSnapshot.inventory}
            fuel={progressionSnapshot.fuel}
            maxFuel={progressionSnapshot.maxFuel}
            health={progressionSnapshot.health}
            maxHealth={progressionSnapshot.maxHealth}
            energy={progressionSnapshot.energy}
            maxEnergy={progressionSnapshot.maxEnergy}
            onClose={closeMissionsModal}
            onSynthesizeFuel={handleSynthesizeFuel}
            onRechargeSuit={handleRechargeSuit}
          />

          {telemetry.suitCritical && (
            <div
              data-testid="suit-critical-modal"
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              style={{ backgroundColor: 'rgba(3, 7, 18, 0.86)' }}
            >
              <div
                className="w-full max-w-md rounded-2xl border-2 border-rose-400/70 p-6 text-center shadow-[0_24px_64px_rgba(2,6,23,0.92)]"
                style={{ backgroundColor: 'rgba(15, 23, 42, 0.96)' }}
              >
                <div className="font-display font-bold text-xs uppercase tracking-widest text-rose-300">
                  Emergency Life-Support Beacon
                </div>
                <h2 className="mt-1 font-display font-bold text-2xl text-white">
                  Suit Integrity Critical
                </h2>
                <p className="mt-2 text-sm text-slate-300">
                  Environmental hazards or hostile wildlife depleted your suit shielding on{' '}
                  <span className="font-semibold text-white">{telemetry.currentPlanetName}</span>.
                  Recall back to your landed rocket airlock to restore life support.
                </p>
                <button
                  type="button"
                  data-testid="rescue-at-rocket-btn"
                  onClick={handleReviveAtRocket}
                  className="mt-5 w-full py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-sm uppercase tracking-wide cursor-pointer"
                >
                  Rescue at Rocket
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {phase === 'paused' && (
        <PauseModal
          telemetry={telemetry}
          onResume={handleResume}
          onReset={handleReset}
          onExitToTitle={handleExitToTitle}
        />
      )}
    </main>
  );
}
