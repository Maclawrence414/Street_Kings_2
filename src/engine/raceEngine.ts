import { soundEngine } from '../audio/soundEngine';
import { CARS, computeEffectiveStats, createDefaultCustomization, DEFAULT_UPGRADES } from '../data/cars';
import { DRIVER_BUILDS } from '../data/characters';
import { ENVIRONMENTS } from '../data/environments';
import { RIVALS } from '../data/rivals';
import {
  CarCustomization,
  CarDefinition,
  CarStats,
  DriverPerks,
  EnvironmentDefinition,
  GameSettings,
  MultiplayerRacerSync,
  MultiplayerRaceSummary,
  PlayerSaveData,
  RaceConfig,
  RaceResult,
  RivalStyle,
  SectionType,
  TutorialSnapshot,
  TutorialStepId,
} from '../types/game';
import { multiplayerClient } from '../services/multiplayerClient';
import { getDifficultyMeta, normalizeDifficulty } from '../utils/difficulty';
import { drawDetailedCar } from './carRenderer';
import { BuiltTrack, buildTrack, findClosestSample, SceneryProp } from './trackGeometry';

const TUTORIAL_STEPS: TutorialStepId[] = [
  'accelerate',
  'steer',
  'brake',
  'reverse',
  'drift',
  'nitro',
  'overtake',
  'finish',
];

export interface TouchInputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  drift: boolean;
  nitro: boolean;
}

export interface HudSnapshot {
  countdown: number; // >0 means counting down (3,2,1), 0 means GO/racing
  countdownLabel: string;
  speedKmh: number;
  maxSpeedKmh: number;
  gear: number;
  rpmNorm: number; // 0..1
  nitroNorm: number; // 0..1
  nitroActive: boolean;
  durabilityNorm: number; // 0..1
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  elapsedSec: number;
  currentLapSec: number;
  bestLapSec: number | null;
  driftScore: number;
  activeDriftPoints: number;
  driftMultiplier: number;
  isDrifting: boolean;
  nearMisses: number;
  overtakes: number;
  activeBanner: string | null;
  racersMinimap: { x: number; y: number; isPlayer: boolean; color: string; eliminated: boolean }[];
  trackBounds: { minX: number; minY: number; maxX: number; maxY: number };
  trackPath: { x: number; y: number }[];
  racerStandings: { name: string; isPlayer: boolean; color: string; eliminated: boolean; progress: number }[];
  targetDrift?: number;
  targetTimeSec?: number;
  sectionType: SectionType;
  inputState: TouchInputState;
  tutorial?: TutorialSnapshot;
}

interface RacerEntity {
  id: string;
  name: string;
  isPlayer: boolean;
  car: CarDefinition;
  custom: CarCustomization;
  stats: CarStats;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  steerAngle: number;
  wheelSpin: number;
  nitro: number;
  maxNitro: number;
  nitroActive: boolean;
  durability: number;
  maxDurability: number;
  sampleIdx: number;
  lap: number;
  progressDist: number; // total unwrapped distance along track
  finished: boolean;
  finishTime: number;
  eliminated: boolean;
  laneOffset: number;
  aiStyle: RivalStyle;
  aiSkill: number;
  aiTargetLane: number;
  aiLaneTimer: number;
  aiMistakeTimer: number;
  aiStuckTimer: number;
  aiRecoverTimer: number;
  aiAdaptiveBias: number;
  braking: boolean;
  reversing: boolean;
  drifting: boolean;
  slipAngle: number;
  bodyRoll: number;
  pitch: number;
  suspensionPhase: number;
  hitFlash: number;
  isRemote?: boolean;
  connected?: boolean;
  dnf?: boolean;
  remoteTarget?: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    angle: number;
    steerAngle: number;
    wheelSpin: number;
    braking: boolean;
    reversing: boolean;
    nitroActive: boolean;
    drifting: boolean;
    slipAngle: number;
    bodyRoll: number;
    pitch: number;
    lap: number;
    sampleIdx: number;
    progressDist: number;
    finished: boolean;
    finishTimeMs: number | null;
    dnf: boolean;
    connected: boolean;
    receivedAtMs: number;
  };
}

interface TrafficEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  sampleIdx: number;
  laneOffset: number;
  targetSpeed: number;
  length: number;
  width: number;
  color: string;
  kind: 'sedan' | 'taxi' | 'van' | 'truck' | 'bus' | 'luxury';
  nearMissedCooldown: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  grow: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'smoke' | 'spark' | 'spray' | 'dust';
}

interface SkidMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
  width: number;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export class RaceEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private config: RaceConfig;
  private save: PlayerSaveData;
  private settings: GameSettings;
  private playerPerks: DriverPerks;
  private env: EnvironmentDefinition;
  private track: BuiltTrack;

  private racers: RacerEntity[] = [];
  private traffic: TrafficEntity[] = [];
  private particles: Particle[] = [];
  private skids: SkidMark[] = [];
  private popups: FloatingPopup[] = [];

  private keys = new Set<string>();
  private codes = new Set<string>();
  private playerInputState: TouchInputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    drift: false,
    nitro: false,
  };
  public touchInput: TouchInputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    drift: false,
    nitro: false,
  };

  private rafId = 0;
  private lastTimestamp = 0;
  private paused = false;
  private destroyed = false;
  private raceStarted = false;
  private countdownTimer = 3.4;
  private lastBeepSec = 4;
  private elapsedSec = 0;
  private lapStartSec = 0;
  private bestLapSec: number | null = null;
  private prevPlayerPos = 1;

  private totalDriftScore = 0;
  private activeDriftPoints = 0;
  private driftMultiplier = 1;
  private driftHoldTimer = 0;
  private nearMisses = 0;
  private overtakes = 0;
  private topSpeedKmh = 0;
  private distanceMeters = 0;
  private eliminationLapCursor = 1;
  private activeBanner: string | null = null;
  private bannerTimer = 0;

  private camX = 0;
  private camY = 0;
  private camZoom = 1;
  private shakeMag = 0;
  private hudEmitAccum = 0;

  private onHudUpdate: (hud: HudSnapshot) => void;
  private onPauseToggle: () => void;
  private onFinish: (result: RaceResult) => void;

  private mpSyncAccum = 0;
  private mpWaitingFinished = false;
  private mpUnsubscribes: (() => void)[] = [];

  // Interactive tutorial state
  private tutorialActive = false;
  private tutorialPractice = false;
  private tutorialStepIndex = 0;
  private tutorialCompletedSteps = new Set<TutorialStepId>();
  private tutorialStepProgress = 0;
  private tutorialSteeredLeft = false;
  private tutorialSteeredRight = false;
  private tutorialOvertakes = 0;
  private tutorialPauseButtonHeld = false;
  private adaptivePlayerFactor = 1.0;

  constructor(
    canvas: HTMLCanvasElement,
    config: RaceConfig,
    save: PlayerSaveData,
    callbacks: {
      onHudUpdate: (hud: HudSnapshot) => void;
      onPauseToggle: () => void;
      onFinish: (result: RaceResult) => void;
    }
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D unavailable');
    this.ctx = context;
    this.config = config;
    this.save = save;
    this.settings = save.settings;
    const activeDriver = DRIVER_BUILDS.find((d) => d.id === save.activeDriverId) || DRIVER_BUILDS[0];
    this.playerPerks = activeDriver.perks;
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onPauseToggle = callbacks.onPauseToggle;
    this.onFinish = callbacks.onFinish;

    this.env = ENVIRONMENTS.find((e) => e.id === config.environmentId) || ENVIRONMENTS[0];
    this.track = buildTrack(this.env);
    this.tutorialActive = Boolean(config.tutorial?.active);
    this.tutorialPractice = Boolean(config.tutorial?.practiceMode);

    this.initRacers();
    this.initTraffic();
    this.bindEvents();
    this.bindMultiplayerEvents();

    if (this.config.multiplayer) {
      const remainSec = (this.config.multiplayer.raceStartTimeMs - Date.now()) / 1000;
      this.countdownTimer = Math.max(0, remainSec);
      this.raceStarted = remainSec <= 0;
      if (this.raceStarted) {
        this.elapsedSec = Math.max(0, -remainSec);
      }
    }

    const player = this.racers[0];
    this.camX = player.x;
    this.camY = player.y;
    this.camZoom = 1.24;

    soundEngine.setVolumes(this.settings.masterVolume, this.settings.sfxVolume, this.settings.musicVolume);
    soundEngine.startEngineLoop(player.car.engineProfile);
    soundEngine.startRaceMusic();
  }

  private initRacers(): void {
    const owned = this.save.ownedCars[this.save.activeCarId];
    const playerCar = CARS.find((c) => c.id === this.save.activeCarId) || CARS[0];
    const rawStats = computeEffectiveStats(playerCar, owned ? owned.upgrades : DEFAULT_UPGRADES);
    const p = this.playerPerks;
    const playerStats: CarStats = {
      maxSpeed: rawStats.maxSpeed * (1 + p.speedBonusPct / 100),
      acceleration: rawStats.acceleration * (1 + p.accelBonusPct / 100),
      handling: rawStats.handling * (1 + p.handlingBonusPct / 100),
      braking: rawStats.braking * (1 + p.brakingBonusPct / 100),
      nitroCapacity: rawStats.nitroCapacity,
      durability: rawStats.durability,
    };
    const playerCustom = owned ? owned.customization : createDefaultCustomization(playerCar);

    const startSamples = this.track.samples;
    const n = startSamples.length;

    const makeRacer = (
      id: string,
      name: string,
      isPlayer: boolean,
      car: CarDefinition,
      custom: CarCustomization,
      stats: CarStats,
      gridIndex: number,
      aiStyle: RivalStyle,
      aiSkill: number
    ): RacerEntity => {
      const backSamples = Math.floor(gridIndex / 2) * 5 + 3;
      const idx = ((n - backSamples) % n + n) % n;
      const s = startSamples[idx];
      const lateralSign = gridIndex % 2 === 0 ? -1 : 1;
      const laneOffset = lateralSign * (this.track.roadWidth * 0.18);
      const maxNitro = 70 + stats.nitroCapacity * 0.8;
      const maxDur = 80 + stats.durability * 0.8;

      return {
        id,
        name,
        isPlayer,
        car,
        custom,
        stats,
        x: s.x + s.nx * laneOffset,
        y: s.y + s.ny * laneOffset,
        vx: 0,
        vy: 0,
        angle: Math.atan2(s.ty, s.tx),
        steerAngle: 0,
        wheelSpin: 0,
        nitro: maxNitro,
        maxNitro,
        nitroActive: false,
        durability: maxDur,
        maxDurability: maxDur,
        sampleIdx: idx,
        lap: 1,
        progressDist: -backSamples * (this.track.totalLength / n),
        finished: false,
        finishTime: 0,
        eliminated: false,
        laneOffset,
        aiStyle,
        aiSkill,
        aiTargetLane: laneOffset,
        aiLaneTimer: 1.5 + Math.random() * 2,
        aiMistakeTimer: 0,
        aiStuckTimer: 0,
        aiRecoverTimer: 0,
        aiAdaptiveBias: 1,
        braking: false,
        reversing: false,
        drifting: false,
        slipAngle: 0,
        bodyRoll: 0,
        pitch: 0,
        suspensionPhase: Math.random() * Math.PI * 2,
        hitFlash: 0,
      };
    };

    if (this.config.multiplayer) {
      const mp = this.config.multiplayer;
      const sortedParts = [...mp.participants].sort((a, b) => a.gridSlot - b.gridSlot);
      const localPart = sortedParts.find((p) => p.uid === mp.localUid);
      const localSlot = localPart ? localPart.gridSlot : 0;

      const player = makeRacer(
        mp.localUid,
        localPart?.username || 'You',
        true,
        playerCar,
        playerCustom,
        playerStats,
        localSlot,
        'precision',
        1
      );
      player.connected = true;
      this.racers.push(player);

      for (const part of sortedParts) {
        if (part.uid === mp.localUid) continue;
        const rCar = CARS.find((c) => c.id === part.carId) || CARS[0];
        const rStats = computeEffectiveStats(rCar, part.upgrades || DEFAULT_UPGRADES);
        const rCustom = part.carCustom || createDefaultCustomization(rCar);
        const remote = makeRacer(
          part.uid,
          part.username,
          false,
          rCar,
          rCustom,
          rStats,
          part.gridSlot,
          'precision',
          1
        );
        remote.isRemote = true;
        remote.connected = part.connected;
        this.racers.push(remote);
      }
      return;
    }

    const player = makeRacer(
      'player',
      'You',
      true,
      playerCar,
      playerCustom,
      playerStats,
      0,
      'precision',
      1
    );
    this.racers.push(player);

    const isSoloMode =
      this.config.mode === 'time_trial' ||
      this.config.mode === 'drift_challenge' ||
      this.config.mode === 'traffic_challenge';

    if (isSoloMode) return;

    // Tutorial mode spawns 2 gentle pace cars ahead for Lesson 7 (Overtake)
    if (this.tutorialActive) {
      const paceCars = [CARS[0], CARS[1] || CARS[0]];
      const paceColors = ['#38BDF8', '#10B981'];
      paceCars.forEach((pCar, idx) => {
        const paceRacer = makeRacer(
          `tut_pace_${idx}`,
          idx === 0 ? 'Pace Car Alpha' : 'Pace Car Beta',
          false,
          pCar,
          { ...createDefaultCustomization(pCar), paintColor: paceColors[idx] },
          pCar.baseStats,
          idx + 1,
          'precision',
          idx === 0 ? 0.42 : 0.48
        );
        // Position pace cars slightly ahead on the straight so overtaking is clear and fair
        const aheadIdx = (14 + idx * 16) % n;
        const aheadSample = startSamples[aheadIdx];
        const side = idx === 0 ? -this.track.roadWidth * 0.2 : this.track.roadWidth * 0.2;
        paceRacer.sampleIdx = aheadIdx;
        paceRacer.laneOffset = side;
        paceRacer.aiTargetLane = side;
        paceRacer.x = aheadSample.x + aheadSample.nx * side;
        paceRacer.y = aheadSample.y + aheadSample.ny * side;
        paceRacer.angle = Math.atan2(aheadSample.ty, aheadSample.tx);
        paceRacer.progressDist = aheadSample.dist;
        this.racers.push(paceRacer);
      });
      return;
    }

    const diffMeta = getDifficultyMeta(this.config.difficulty);
    const diffBase = diffMeta.basePace;

    if (this.config.mode === 'rival_battle') {
      const rival = RIVALS.find((r) => r.id === this.config.rivalId) || RIVALS[0];
      const rCar = CARS.find((c) => c.id === rival.carId) || CARS[2];
      const rUpgrades = {
        engine: Math.min(5, rival.tier),
        turbo: Math.min(5, rival.tier),
        tires: Math.min(5, rival.tier),
        suspension: Math.min(5, rival.tier - 1),
        brakes: Math.min(5, rival.tier),
        transmission: Math.min(5, rival.tier - 1),
        nitro: Math.min(5, rival.tier),
      };
      const rStats = computeEffectiveStats(rCar, rUpgrades);
      const rCustom: CarCustomization = {
        ...createDefaultCustomization(rCar),
        ...(rival.carCustom || {}),
        paintColor: rival.carColor,
        neonColor: rival.carNeon,
      };
      this.racers.push(
        makeRacer(rival.id, `${rival.name} "${rival.nickname}"`, false, rCar, rCustom, rStats, 1, rival.style, rival.difficulty)
      );
      return;
    }

    // Multi-car field (Quick Race, Career, Championship, Elimination)
    const count = this.config.mode === 'elimination' ? 4 : 5;
    const aiNames = ['K. Sato', 'M. Cruz', 'J. Mercer', 'A. Novak', 'R. Sterling'];
    const aiColors = ['#38BDF8', '#10B981', '#F97316', '#A855F7', '#E11D48'];
    const aiDecals: CarCustomization['decal'][] = ['twin_stripes', 'side_slash', 'geometric', 'number_plate', 'kanji_drift'];
    const aiStyles: RivalStyle[] = ['precision', 'aggressive', 'drift_master', 'speed_demon', 'heavy_blocker'];

    const playerPower = playerStats.maxSpeed + playerStats.acceleration;
    const eligibleCars = CARS.filter((c) => {
      const p = c.baseStats.maxSpeed + c.baseStats.acceleration;
      return p >= playerPower * 0.72 && p <= playerPower * 1.15;
    });
    const pool = eligibleCars.length >= 2 ? eligibleCars : CARS.slice(0, 5);

    for (let i = 0; i < count; i++) {
      const car = pool[(i + 1) % pool.length];
      const diffLvl = normalizeDifficulty(this.config.difficulty);
      const upgLvl = diffLvl === 'Beginner' ? 1 : diffLvl === 'Intermediate' ? 2 : diffLvl === 'Advanced' ? 4 : 5;
      const rStats = computeEffectiveStats(car, {
        engine: upgLvl,
        turbo: upgLvl,
        tires: upgLvl,
        suspension: upgLvl,
        brakes: upgLvl,
        transmission: upgLvl,
        nitro: upgLvl,
      });
      const rCustom: CarCustomization = {
        ...createDefaultCustomization(car),
        paintColor: aiColors[i % aiColors.length],
        spoiler: i % 2 === 0 ? 'street_lip' : 'gt_wing',
        decal: aiDecals[i % aiDecals.length],
      };
      const skillVariance = diffBase + (i === 0 ? 0.04 : -i * 0.025);
      this.racers.push(
        makeRacer(
          `ai_${i}`,
          aiNames[i % aiNames.length],
          false,
          car,
          rCustom,
          rStats,
          i + 1,
          aiStyles[i % aiStyles.length],
          skillVariance
        )
      );
    }
  }

  private initTraffic(): void {
    if (
      this.tutorialActive ||
      this.config.multiplayer ||
      this.config.mode === 'time_trial' ||
      this.config.mode === 'drift_challenge'
    ) {
      return;
    }
    let density = this.env.trafficDensity;
    if (this.config.mode === 'traffic_challenge') density = 0.95;

    const count = Math.round(density * 52);
    const samples = this.track.samples;
    const theme = this.env.cityTheme;

    const kinds: TrafficEntity['kind'][] =
      theme === 'london'
        ? ['sedan', 'bus', 'taxi', 'sedan', 'van']
        : theme === 'new_york'
          ? ['taxi', 'taxi', 'sedan', 'van', 'truck']
          : theme === 'dubai'
            ? ['luxury', 'luxury', 'sedan', 'van']
            : theme === 'detroit'
              ? ['truck', 'van', 'sedan', 'truck']
              : theme === 'los_angeles'
                ? ['luxury', 'sedan', 'van', 'sedan']
                : ['sedan', 'taxi', 'van', 'sedan', 'truck'];

    const colors =
      theme === 'dubai'
        ? ['#F8FAFC', '#0F172A', '#38BDF8', '#E2E8F0', '#F59E0B']
        : ['#64748B', '#475569', '#D97706', '#94A3B8', '#334155', '#E5E7EB'];

    for (let i = 0; i < count; i++) {
      const idx = Math.floor(((i + 1) / (count + 2)) * (samples.length - 45)) + 22;
      const s = samples[idx];
      const kind = kinds[i % kinds.length];
      const sameDir = i % 3 !== 0;
      const laneMag = s.width * (this.env.lanes >= 4 ? (i % 2 === 0 ? 0.14 : 0.32) : 0.22);
      const laneOffset = sameDir ? laneMag : -laneMag;
      const angle = Math.atan2(s.ty, s.tx) + (sameDir ? 0 : Math.PI);

      const taxiColor = theme === 'london' ? '#18181B' : theme === 'tokyo' ? '#22C55E' : '#FBBF24';
      const busColor = theme === 'london' ? '#DC2626' : '#2563EB';

      this.traffic.push({
        x: s.x + s.nx * laneOffset,
        y: s.y + s.ny * laneOffset,
        vx: 0,
        vy: 0,
        angle,
        sampleIdx: idx,
        laneOffset,
        targetSpeed:
          kind === 'truck'
            ? 160
            : kind === 'bus'
              ? 172
              : kind === 'van'
                ? 198
                : kind === 'luxury'
                  ? 265
                  : 230,
        length: kind === 'truck' ? 105 : kind === 'bus' ? 108 : kind === 'van' ? 76 : 66,
        width: kind === 'truck' || kind === 'bus' ? 38 : 32,
        color:
          kind === 'taxi'
            ? taxiColor
            : kind === 'bus'
              ? busColor
              : colors[i % colors.length],
        kind,
        nearMissedCooldown: 0,
      });
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    const targetTag = (e.target as HTMLElement | null)?.tagName;
    if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') return;

    if (
      ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'spacebar'].includes(k) ||
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    this.keys.add(k);
    if (e.code) this.codes.add(e.code);

    if ((k === 'escape' || k === 'p' || e.code === 'Escape' || e.code === 'KeyP') && !e.repeat && !this.destroyed) {
      this.onPauseToggle();
    }
    if ((k === 'r' || e.code === 'KeyR') && !e.repeat && this.raceStarted && !this.paused) {
      this.recoverPlayerToTrack();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
    if (e.code) this.codes.delete(e.code);
    // Guard against CapsLock / Shift changing e.key case between keydown and keyup
    if (e.code === 'KeyW') this.keys.delete('w');
    if (e.code === 'KeyS') this.keys.delete('s');
    if (e.code === 'KeyA') this.keys.delete('a');
    if (e.code === 'KeyD') this.keys.delete('d');
    if (e.code === 'KeyC') this.keys.delete('c');
    if (e.code === 'KeyE') this.keys.delete('e');
    if (e.code === 'Space') this.keys.delete(' ');
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.keys.delete('shift');
  };

  private handleWindowBlur = (): void => {
    this.keys.clear();
    this.codes.clear();
    this.clearTouchInputs();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.codes.clear();
      this.clearTouchInputs();
    }
  };

  public clearTouchInputs(): void {
    this.touchInput.throttle = false;
    this.touchInput.brake = false;
    this.touchInput.left = false;
    this.touchInput.right = false;
    this.touchInput.drift = false;
    this.touchInput.nitro = false;
  }

  public skipTutorialStep(): void {
    if (!this.tutorialActive || this.tutorialStepIndex >= TUTORIAL_STEPS.length - 1) return;
    const current = TUTORIAL_STEPS[this.tutorialStepIndex];
    this.tutorialCompletedSteps.add(current);
    this.tutorialStepIndex += 1;
    this.tutorialStepProgress = 0;
    this.showBanner(`LESSON ${this.tutorialStepIndex + 1}/8`);
  }

  private pollGamepad(): {
    throttle: boolean;
    brake: boolean;
    left: boolean;
    right: boolean;
    drift: boolean;
    nitro: boolean;
  } {
    const empty = { throttle: false, brake: false, left: false, right: false, drift: false, nitro: false };
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return empty;
    const pads = navigator.getGamepads();
    const pad = pads.find((p) => p && p.connected);
    if (!pad) return empty;
    const axisX = pad.axes[0] ?? 0;
    const rt = pad.buttons[7]?.value ?? 0;
    const lt = pad.buttons[6]?.value ?? 0;
    const pausePressed = Boolean(pad.buttons[9]?.pressed);
    if (pausePressed && !this.tutorialPauseButtonHeld && !this.destroyed) {
      this.onPauseToggle();
    }
    this.tutorialPauseButtonHeld = pausePressed;
    return {
      throttle: rt > 0.25 || Boolean(pad.buttons[0]?.pressed),
      brake: lt > 0.25 || Boolean(pad.buttons[1]?.pressed),
      left: axisX < -0.25 || Boolean(pad.buttons[14]?.pressed),
      right: axisX > 0.25 || Boolean(pad.buttons[15]?.pressed),
      nitro: Boolean(pad.buttons[2]?.pressed || pad.buttons[5]?.pressed),
      drift: Boolean(pad.buttons[3]?.pressed || pad.buttons[4]?.pressed),
    };
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public start(): void {
    this.lastTimestamp = performance.now();
    const loop = (now: number) => {
      if (this.destroyed) return;
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (!this.paused || this.config.multiplayer) {
        this.update(dt);
      }
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public setPaused(p: boolean): void {
    this.paused = p;
    if (p && !this.config.multiplayer) {
      soundEngine.updateEngine(0.1, this.racers[0].car.engineProfile, 0, false, false);
    }
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    for (const unsub of this.mpUnsubscribes) {
      unsub();
    }
    this.mpUnsubscribes = [];
    soundEngine.stopEngineLoop();
    soundEngine.stopRaceMusic();
  }

  public triggerRecover(): void {
    if (this.raceStarted && !this.paused && !this.destroyed) {
      this.recoverPlayerToTrack();
    }
  }

  private recoverPlayerToTrack(): void {
    const p = this.racers[0];
    const s = this.track.samples[p.sampleIdx];
    p.x = s.x;
    p.y = s.y;
    p.vx *= 0.2;
    p.vy *= 0.2;
    p.angle = Math.atan2(s.ty, s.tx);
    this.showBanner('RECOVERED TO TRACK');
  }

  private showBanner(msg: string): void {
    this.activeBanner = msg;
    this.bannerTimer = 2.0;
  }

  private update(dt: number): void {
    // Countdown logic
    if (!this.raceStarted) {
      this.countdownTimer -= dt;
      const secCeil = Math.ceil(this.countdownTimer);
      if (secCeil < this.lastBeepSec && secCeil >= 1 && secCeil <= 3) {
        this.lastBeepSec = secCeil;
        soundEngine.playCountdownBeep(false);
      }
      if (this.countdownTimer <= 0) {
        this.raceStarted = true;
        soundEngine.playCountdownBeep(true);
        this.showBanner('GO!');
      } else {
        // Allow revving engine on grid
        const throttle =
          this.keys.has('w') ||
          this.codes.has('KeyW') ||
          this.keys.has('arrowup') ||
          this.codes.has('ArrowUp') ||
          this.touchInput.throttle;
        soundEngine.updateEngine(throttle ? 0.72 : 0.15, this.racers[0].car.engineProfile, 0, false, throttle);
        this.emitHud(dt);
        return;
      }
    }

    this.elapsedSec += dt;
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.activeBanner = null;
    }

    // Update all racers
    for (const r of this.racers) {
      if (r.eliminated || r.finished) {
        if (r.isRemote && r.remoteTarget) {
          this.updateRemoteInterpolation(r, dt);
        } else {
          r.vx *= 0.96;
          r.vy *= 0.96;
          r.x += r.vx * dt;
          r.y += r.vy * dt;
        }
        continue;
      }
      if (r.isPlayer) {
        if (this.config.multiplayer && this.paused) {
          this.stepCarPhysics(r, dt, false, true, 0, false, false);
        } else {
          this.updatePlayerPhysics(r, dt);
        }
      } else if (r.isRemote) {
        this.updateRemoteInterpolation(r, dt);
      } else {
        this.updateAiPhysics(r, dt);
      }
    }

    // Send authoritative 20Hz client telemetry in multiplayer
    if (this.config.multiplayer) {
      this.mpSyncAccum += dt;
      if (this.mpSyncAccum >= 0.05) {
        this.mpSyncAccum = 0;
        const p = this.racers[0];
        multiplayerClient.sendRaceState({
          roomId: this.config.multiplayer.roomId,
          x: p.x,
          y: p.y,
          vx: p.vx,
          vy: p.vy,
          angle: p.angle,
          steerAngle: p.steerAngle,
          wheelSpin: p.wheelSpin,
          braking: p.braking,
          reversing: p.reversing,
          nitroActive: p.nitroActive,
          drifting: p.drifting,
          slipAngle: p.slipAngle,
          bodyRoll: p.bodyRoll,
          pitch: p.pitch,
          lap: p.lap,
          sampleIdx: p.sampleIdx,
          sampleCount: this.track.samples.length,
          progressDist: p.progressDist,
          topSpeedKmh: this.topSpeedKmh,
          finished: p.finished,
        });
      }
    }

    // Update traffic
    this.updateTraffic(dt);

    // Collisions: Racer vs Racer & Racer vs Traffic
    this.handleCollisions(dt);

    // Check positions, overtakes, elimination & finish
    this.updateRaceStandings();

    // Update particles & skids
    this.updateParticles(dt);

    // Smooth camera follow with velocity look-ahead & nitro FOV kick
    const player = this.racers[0];
    const speed = Math.hypot(player.vx, player.vy);
    const lookAhead = Math.min(150, speed * 0.24);
    const targetCamX = player.x + Math.cos(player.angle) * lookAhead;
    const targetCamY = player.y + Math.sin(player.angle) * lookAhead;
    this.camX += (targetCamX - this.camX) * Math.min(1, dt * 9.5);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 9.5);

    const targetZoom = player.nitroActive ? 1.04 : Math.max(1.1, 1.28 - (speed / 780) * 0.17);
    this.camZoom += (targetZoom - this.camZoom) * Math.min(1, dt * 5.2);

    if (this.shakeMag > 0) {
      this.shakeMag = Math.max(0, this.shakeMag - dt * 28);
    }

    this.emitHud(dt);
  }

  private updatePlayerPhysics(r: RacerEntity, dt: number): void {
    const gp = this.pollGamepad();
    const throttle =
      this.keys.has('w') ||
      this.codes.has('KeyW') ||
      this.keys.has('arrowup') ||
      this.codes.has('ArrowUp') ||
      this.touchInput.throttle ||
      gp.throttle;
    const brake =
      this.keys.has('s') ||
      this.codes.has('KeyS') ||
      this.keys.has('arrowdown') ||
      this.codes.has('ArrowDown') ||
      this.touchInput.brake ||
      gp.brake;
    const steerLeft =
      this.keys.has('a') ||
      this.codes.has('KeyA') ||
      this.keys.has('arrowleft') ||
      this.codes.has('ArrowLeft') ||
      this.touchInput.left ||
      gp.left;
    const steerRight =
      this.keys.has('d') ||
      this.codes.has('KeyD') ||
      this.keys.has('arrowright') ||
      this.codes.has('ArrowRight') ||
      this.touchInput.right ||
      gp.right;
    // SPACEBAR is dedicated NITRO
    const wantNitro = this.keys.has(' ') || this.codes.has('Space') || this.touchInput.nitro || gp.nitro;
    // SHIFT / C / E for Handbrake Drift
    const handbrake =
      this.keys.has('shift') ||
      this.codes.has('ShiftLeft') ||
      this.codes.has('ShiftRight') ||
      this.keys.has('c') ||
      this.codes.has('KeyC') ||
      this.keys.has('e') ||
      this.codes.has('KeyE') ||
      this.touchInput.drift ||
      gp.drift;

    this.playerInputState = {
      throttle,
      brake,
      left: steerLeft,
      right: steerRight,
      drift: handbrake,
      nitro: wantNitro,
    };

    const steerInput = (steerRight ? 1 : 0) - (steerLeft ? 1 : 0);
    this.stepCarPhysics(r, dt, throttle, brake, steerInput, handbrake, wantNitro);

    if (this.tutorialActive) {
      this.updateTutorialProgress(r, dt, throttle, brake, steerLeft, steerRight, handbrake, wantNitro);
    }

    const speed = Math.hypot(r.vx, r.vy);
    const speedKmh = Math.round(speed * 0.44);
    if (speedKmh > this.topSpeedKmh) this.topSpeedKmh = speedKmh;
    this.distanceMeters += speed * dt * 0.12;

    // Drift scoring (scaled by active driver drift & nitro recharge perks)
    if (r.drifting && speed > 140) {
      this.driftHoldTimer += dt;
      this.driftMultiplier = Math.min(5, 1 + Math.floor(this.driftHoldTimer / 1.4));
      const driftPerkMult = 1 + this.playerPerks.driftBonusPct / 100;
      const rechargeMult = 1 + this.playerPerks.nitroRechargePct / 100;
      this.activeDriftPoints +=
        dt * 420 * (0.5 + Math.abs(r.slipAngle) * 1.4) * this.driftMultiplier * driftPerkMult;
      r.nitro = Math.min(r.maxNitro, r.nitro + dt * 7.5 * rechargeMult);
    } else if (this.activeDriftPoints > 0) {
      const banked = Math.round(this.activeDriftPoints);
      if (banked >= 50) {
        this.totalDriftScore += banked;
        this.popups.push({
          x: r.x,
          y: r.y - 36,
          text: `DRIFT +${banked}`,
          color: '#10B981',
          life: 1.2,
          maxLife: 1.2,
        });
      }
      this.activeDriftPoints = 0;
      this.driftHoldTimer = 0;
      this.driftMultiplier = 1;
    }

    // Audio telemetry
    const maxPxSpeed = 370 + r.stats.maxSpeed * 3.1;
    const speedRatio = Math.min(1, speed / maxPxSpeed);
    const gear = Math.min(6, Math.max(1, Math.floor(speedRatio * 5.8) + 1));
    const rpmInGear = ((speedRatio * 5.8) % 1) * 0.65 + 0.35;
    soundEngine.updateEngine(
      rpmInGear,
      r.car.engineProfile,
      r.drifting ? Math.min(1, Math.abs(r.slipAngle) * 1.8) : 0,
      r.nitroActive,
      throttle
    );
  }

  private updateTutorialProgress(
    r: RacerEntity,
    dt: number,
    throttle: boolean,
    brake: boolean,
    steerLeft: boolean,
    steerRight: boolean,
    handbrake: boolean,
    wantNitro: boolean
  ): void {
    const speed = Math.hypot(r.vx, r.vy);
    const step = TUTORIAL_STEPS[this.tutorialStepIndex];
    if (!step) return;

    const completeStep = (id: TutorialStepId) => {
      if (this.tutorialCompletedSteps.has(id)) return;
      this.tutorialCompletedSteps.add(id);
      soundEngine.playUiClick(880);
      if (this.tutorialStepIndex < TUTORIAL_STEPS.length - 1) {
        this.tutorialStepIndex += 1;
        this.tutorialStepProgress = 0;
        this.showBanner(`NICE! NEXT: ${TUTORIAL_STEPS[this.tutorialStepIndex].toUpperCase()}`);
      }
    };

    // Track cumulative overtakes of tutorial pace cars
    const aheadCount = this.racers.filter((o) => !o.isPlayer && o.progressDist > r.progressDist).length;
    const passed = Math.max(0, this.racers.length - 1 - aheadCount);
    if (passed > this.tutorialOvertakes) this.tutorialOvertakes = passed;

    if (step === 'accelerate') {
      if (throttle && speed > 105) {
        this.tutorialStepProgress = Math.min(1, this.tutorialStepProgress + dt * 0.95);
        if (this.tutorialStepProgress >= 1) completeStep('accelerate');
      }
    } else if (step === 'steer') {
      if (steerLeft) this.tutorialSteeredLeft = true;
      if (steerRight) this.tutorialSteeredRight = true;
      this.tutorialStepProgress =
        (this.tutorialSteeredLeft ? 0.5 : 0) + (this.tutorialSteeredRight ? 0.5 : 0);
      if (this.tutorialSteeredLeft && this.tutorialSteeredRight) completeStep('steer');
    } else if (step === 'brake') {
      if (brake && r.braking) {
        this.tutorialStepProgress = Math.min(1, this.tutorialStepProgress + dt * 1.4);
        if (this.tutorialStepProgress >= 1) completeStep('brake');
      } else if (brake && speed < 40) {
        this.tutorialStepProgress = Math.min(1, this.tutorialStepProgress + dt * 0.85);
        if (this.tutorialStepProgress >= 1) completeStep('brake');
      }
    } else if (step === 'reverse') {
      const fwdDot = r.vx * Math.cos(r.angle) + r.vy * Math.sin(r.angle);
      if (brake && (r.reversing || fwdDot < -12)) {
        this.tutorialStepProgress = Math.min(1, this.tutorialStepProgress + dt * 1.15);
        if (this.tutorialStepProgress >= 1) completeStep('reverse');
      }
    } else if (step === 'drift') {
      if ((handbrake && speed > 110) || (r.drifting && speed > 120)) {
        this.tutorialStepProgress = Math.min(1, this.tutorialStepProgress + dt * 0.9);
        if (this.tutorialStepProgress >= 1) completeStep('drift');
      }
    } else if (step === 'nitro') {
      if ((wantNitro && r.nitroActive) || r.nitroActive) {
        this.tutorialStepProgress = Math.min(1, this.tutorialStepProgress + dt * 1.0);
        if (this.tutorialStepProgress >= 1) completeStep('nitro');
      }
    } else if (step === 'overtake') {
      this.tutorialStepProgress = Math.min(1, this.tutorialOvertakes);
      if (this.tutorialOvertakes >= 1) completeStep('overtake');
    } else if (step === 'finish') {
      this.tutorialStepProgress = Math.min(1, Math.max(0, r.progressDist / Math.max(1, this.track.totalLength * this.config.laps)));
    }
  }

  private updateAiPhysics(r: RacerEntity, dt: number): void {
    const samples = this.track.samples;
    const n = samples.length;
    const diffMeta = getDifficultyMeta(this.config.difficulty);
    const player = this.racers[0];
    const speed = Math.hypot(r.vx, r.vy);
    const fwdX = Math.cos(r.angle);
    const fwdY = Math.sin(r.angle);
    const roadHalf = this.track.roadWidth * 0.5;
    const maxSafeOffset = roadHalf * 0.72;

    // Gentle pace cars in Tutorial mode just cruise cleanly in their lane
    if (this.tutorialActive) {
      const lookIdx = (r.sampleIdx + 12) % n;
      const targetSample = samples[lookIdx];
      const tx = targetSample.x + targetSample.nx * r.aiTargetLane;
      const ty = targetSample.y + targetSample.ny * r.aiTargetLane;
      let angleDiff = Math.atan2(ty - r.y, tx - r.x) - r.angle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      const steer = Math.max(-1, Math.min(1, angleDiff * 2.2));
      this.stepCarPhysics(r, dt, speed < 210, false, steer, false, false);
      return;
    }

    // 1. Stuck / wall-pin recovery logic
    const offRoadNow = Math.abs(r.laneOffset) > roadHalf * 0.88;
    if (speed < 45 && this.elapsedSec > 2.2) {
      r.aiStuckTimer += dt;
      if (r.aiStuckTimer > 0.75) {
        r.aiRecoverTimer = 0.7;
        r.aiStuckTimer = 0;
      }
    } else {
      r.aiStuckTimer = Math.max(0, r.aiStuckTimer - dt * 1.5);
    }

    if (r.aiRecoverTimer > 0) {
      r.aiRecoverTimer -= dt;
      const recoverSide = -Math.sign(r.laneOffset || 1) * 0.65;
      this.stepCarPhysics(r, dt, false, true, recoverSide, false, false);
      return;
    }

    // 2. Dynamic difficulty adaptation (smoothly tracks player gap within bounded range)
    const gapToPlayer = player.progressDist - r.progressDist;
    const targetAdaptive = Math.max(
      diffMeta.adaptiveMin,
      Math.min(diffMeta.adaptiveMax, 1 + gapToPlayer / 3800)
    );
    this.adaptivePlayerFactor += (targetAdaptive - this.adaptivePlayerFactor) * Math.min(1, dt * 0.45);
    r.aiAdaptiveBias = this.adaptivePlayerFactor;

    // 3. Outside-Inside-Outside Racing Line based on upcoming corner curvature
    const nearIdx = (r.sampleIdx + 8) % n;
    const midIdx = (r.sampleIdx + 16) % n;
    const farIdx = (r.sampleIdx + 28) % n;
    const apexIdx = (r.sampleIdx + 40) % n;
    const nearSample = samples[nearIdx];
    const midSample = samples[midIdx];
    const farSample = samples[farIdx];
    const apexSample = samples[apexIdx];

    const signedCurv = midSample.curvature * 0.55 + farSample.curvature * 0.45;
    const absNear = Math.abs(nearSample.curvature);
    const absMid = Math.abs(midSample.curvature);
    const absFar = Math.abs(farSample.curvature);
    const maxUpcomingCurv = Math.max(absNear, absMid, absFar, Math.abs(apexSample.curvature) * 0.8);

    // Corner apex hugging: positive curvature curves right/left along track normal
    let racingLineOffset = 0;
    if (Math.abs(signedCurv) > 0.00055) {
      const apexSign = signedCurv > 0 ? 1 : -1;
      const intensity = Math.min(1, Math.abs(signedCurv) / 0.0022);
      // Enter slightly wide, clip the apex on corner skill
      if (absFar > absNear * 1.25) {
        racingLineOffset = -apexSign * maxSafeOffset * 0.48 * intensity * diffMeta.cornerSkill;
      } else {
        racingLineOffset = apexSign * maxSafeOffset * 0.62 * intensity * diffMeta.cornerSkill;
      }
    } else {
      // On straights, subtle periodic line preference
      r.aiLaneTimer -= dt;
      if (r.aiLaneTimer <= 0) {
        r.aiLaneTimer = 1.8 + Math.random() * 2.2;
        const spread = maxSafeOffset * (r.aiStyle === 'precision' ? 0.25 : 0.55);
        racingLineOffset = (Math.random() - 0.5) * 2 * spread;
        r.aiTargetLane = racingLineOffset;
      } else {
        racingLineOffset = r.aiTargetLane;
      }
    }

    // 4. Intelligent Overtaking & Collision Avoidance (scans BOTH traffic & slower opponents)
    let leftBlocked = false;
    let rightBlocked = false;
    let forceAvoidOffset = 0;
    let blockingThreatBehind = false;
    let closeLeadRacer = false;
    let inSlipstream = false;

    const considerObstacle = (ox: number, oy: number, oSpeed: number, halfWidth: number, isRacer: boolean) => {
      const dx = ox - r.x;
      const dy = oy - r.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 310 || dist < 1) return;
      const fwdDot = dx * fwdX + dy * fwdY;
      const latDot = -dx * fwdY + dy * fwdX;

      if (fwdDot > 18 && fwdDot < (isRacer ? 280 : 250)) {
        if (isRacer && fwdDot < 200 && Math.abs(latDot) < 34 && oSpeed > speed * 0.85) {
          inSlipstream = true;
        }
        const closing = speed - oSpeed > -25;
        if (closing && Math.abs(latDot) < halfWidth + 30) {
          if (latDot >= 0) rightBlocked = true;
          else leftBlocked = true;
          // Pick wider side relative to road centerline
          const currentLat = r.laneOffset;
          const roomLeft = currentLat + maxSafeOffset;
          const roomRight = maxSafeOffset - currentLat;
          const pickRight = roomRight > roomLeft;
          const shift = (halfWidth + 46) * (pickRight ? 1 : -1);
          forceAvoidOffset = Math.abs(forceAvoidOffset) > Math.abs(shift) ? forceAvoidOffset : shift;
        } else if (Math.abs(latDot) < halfWidth + 68) {
          if (latDot > 0) rightBlocked = true;
          else leftBlocked = true;
        }
      } else if (isRacer && fwdDot < -12 && fwdDot > -170 && Math.abs(latDot) < 72 && oSpeed > speed * 0.9) {
        blockingThreatBehind = true;
        // Defensive inside-line coverage
        if (Math.random() < dt * 2.5 * diffMeta.defenseSkill) {
          r.aiTargetLane = Math.max(-maxSafeOffset, Math.min(maxSafeOffset, r.laneOffset + Math.sign(latDot || 1) * 18));
        }
      }
    };

    for (const t of this.traffic) {
      considerObstacle(t.x, t.y, Math.hypot(t.vx, t.vy), t.width * 0.55, false);
    }
    for (const other of this.racers) {
      if (other.id === r.id || other.eliminated || other.finished) continue;
      const oSpeed = Math.hypot(other.vx, other.vy);
      considerObstacle(other.x, other.y, oSpeed, 24, true);
      if (other.progressDist > r.progressDist && other.progressDist - r.progressDist < 220) {
        closeLeadRacer = true;
      }
    }

    // Defensive blocking when ahead of player (weighted by personality & difficulty)
    const defAggression =
      r.aiStyle === 'heavy_blocker'
        ? 0.95
        : r.aiStyle === 'aggressive'
          ? 0.72
          : r.aiStyle === 'champion'
            ? 0.85
            : 0.35;
    if (
      !forceAvoidOffset &&
      (blockingThreatBehind || (gapToPlayer < -25 && gapToPlayer > -190)) &&
      maxUpcomingCurv < 0.0014
    ) {
      const playerLane = player.laneOffset;
      const defendStrength = diffMeta.defenseSkill * defAggression;
      if (defendStrength > 0.25 && Math.abs(playerLane - r.laneOffset) < roadHalf * 0.9) {
        racingLineOffset += (playerLane - racingLineOffset) * Math.min(0.85, defendStrength);
      }
    }

    // Avoid driving onto off-road dirt unless completely boxed in
    let desiredOffset = racingLineOffset + forceAvoidOffset;
    if (forceAvoidOffset !== 0 && leftBlocked && rightBlocked) {
      desiredOffset = 0;
    }
    if (offRoadNow) {
      desiredOffset = 0;
    }
    desiredOffset = Math.max(-maxSafeOffset, Math.min(maxSafeOffset, desiredOffset));

    // Smooth steering target point further ahead as speed rises
    const dynamicLook = Math.round(10 + Math.min(14, speed / 52));
    const targetSample = samples[(r.sampleIdx + dynamicLook) % n];
    const tx = targetSample.x + targetSample.nx * desiredOffset;
    const ty = targetSample.y + targetSample.ny * desiredOffset;

    const desiredAngle = Math.atan2(ty - r.y, tx - r.x);
    let angleDiff = desiredAngle - r.angle;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

    // Occasional human-like minor mistake on lower difficulties
    if (r.aiMistakeTimer > 0) {
      r.aiMistakeTimer -= dt;
      angleDiff += Math.sin(this.elapsedSec * 7) * 0.14;
    } else if (diffMeta.mistakeRate > 0 && absMid > 0.0015 && Math.random() < diffMeta.mistakeRate * dt * 0.6) {
      r.aiMistakeTimer = 0.45 + Math.random() * 0.35;
    }

    const steerGain = 2.4 + diffMeta.cornerSkill * 0.8;
    const steerInput = Math.max(-1, Math.min(1, angleDiff * steerGain));

    // 5. Physics-informed Braking Zone & Corner Speed Target
    const gripFactor = Math.max(0.72, this.env.gripMultiplier);
    const baseMaxSpeed = 390 + r.stats.maxSpeed * 3.2;
    const styleCornerBonus =
      r.aiStyle === 'precision'
        ? 1.07
        : r.aiStyle === 'drift_master'
          ? 1.04
          : r.aiStyle === 'champion'
            ? 1.09
            : 0.98;
    const rawCornerCap =
      maxUpcomingCurv > 0.0024
        ? 235
        : maxUpcomingCurv > 0.0017
          ? 305
          : maxUpcomingCurv > 0.0011
            ? 405
            : maxUpcomingCurv > 0.0007
              ? 515
              : baseMaxSpeed * 1.3;
    const targetSpeed =
      rawCornerCap *
      gripFactor *
      styleCornerBonus *
      (0.84 + diffMeta.cornerSkill * 0.24) *
      r.aiSkill *
      r.aiAdaptiveBias;

    const mustSlowForBoxedTraffic = leftBlocked && rightBlocked && forceAvoidOffset === 0;
    const throttle = !mustSlowForBoxedTraffic && speed < targetSpeed * 1.04;
    const brake =
      mustSlowForBoxedTraffic ||
      (speed > targetSpeed * (r.aiStyle === 'aggressive' ? 1.18 : 1.08) && (Math.abs(angleDiff) > 0.24 || absMid > 0.0015));

    // 6. Smart Drift & Nitro Timing (overtaking, slipstreaming, fighting for P1)
    const drift =
      (r.aiStyle === 'drift_master' || (diffMeta.cornerSkill >= 0.88 && absMid > 0.0019)) &&
      Math.abs(angleDiff) > 0.42 &&
      speed > 215 &&
      !offRoadNow;

    const straightEnough = absNear < 0.00085 && absMid < 0.001 && Math.abs(angleDiff) < 0.16;
    const wantPush =
      inSlipstream ||
      closeLeadRacer ||
      gapToPlayer > 75 ||
      r.aiStyle === 'speed_demon' ||
      r.aiStyle === 'champion' ||
      (diffMeta.overtakeAggression >= 0.8 && forceAvoidOffset !== 0);
    const nitroThreshold = 20 + (1 - diffMeta.nitroSkill) * 45;
    const nitro = straightEnough && r.nitro > nitroThreshold && wantPush && !brake;

    this.stepCarPhysics(r, dt, throttle, brake, steerInput, drift, nitro);
  }

  private stepCarPhysics(
    r: RacerEntity,
    dt: number,
    throttle: boolean,
    brake: boolean,
    steerInput: number,
    handbrake: boolean,
    wantNitro: boolean
  ): void {
    const dmgFactor = r.durability < r.maxDurability * 0.25 ? 0.85 : 1.0;
    const maxPxSpeed = (390 + r.stats.maxSpeed * 3.2) * dmgFactor * (r.isPlayer ? 1 : r.aiSkill);
    const accelForce = (395 + r.stats.acceleration * 4.4) * dmgFactor;
    const brakeForce = 560 + r.stats.braking * 5.2;

    const fwdX = Math.cos(r.angle);
    const fwdY = Math.sin(r.angle);
    const rightX = -fwdY;
    const rightY = fwdX;

    // Instant Nitro activation (works immediately on press, scaled by driver nitro duration & recharge perks)
    const wasNitro = r.nitroActive;
    const nitroAllowed = this.config.multiplayer ? this.config.multiplayer.nitroAllowed : true;
    const drainRate = r.isPlayer ? 20 / Math.max(0.5, 1 + this.playerPerks.nitroDurationPct / 100) : 20;
    const rechargeRate = r.isPlayer ? 3.8 * (1 + this.playerPerks.nitroRechargePct / 100) : 3.8;
    if (nitroAllowed && wantNitro && r.nitro > 1.5 && !brake) {
      r.nitroActive = true;
      r.nitro = Math.max(0, r.nitro - dt * drainRate);
      if (!wasNitro && r.isPlayer) {
        soundEngine.playNitroIgnite();
        r.vx += fwdX * 52;
        r.vy += fwdY * 52;
        if (this.settings.cameraShake) this.shakeMag = Math.max(this.shakeMag, 4.8);
      }
    } else {
      r.nitroActive = false;
      r.nitro = Math.min(r.maxNitro, r.nitro + dt * rechargeRate);
    }

    let fwdSpeed = r.vx * fwdX + r.vy * fwdY;
    let latSpeed = r.vx * rightX + r.vy * rightY;

    // Check road surface under car
    const closest = findClosestSample(r.x, r.y, this.track.samples, r.sampleIdx);
    const prevIdx = r.sampleIdx;
    r.sampleIdx = closest.index;
    r.laneOffset = closest.lateral;

    // Track lap progression cleanly across finish line index 0
    const n = this.track.samples.length;
    let deltaIdx = r.sampleIdx - prevIdx;
    if (deltaIdx < -n * 0.5) {
      deltaIdx += n;
      r.lap += 1;
      if (r.isPlayer && r.lap > 1) {
        const lapDur = this.elapsedSec - this.lapStartSec;
        this.lapStartSec = this.elapsedSec;
        if (this.bestLapSec === null || lapDur < this.bestLapSec) {
          this.bestLapSec = lapDur;
        }
      }
    } else if (deltaIdx > n * 0.5) {
      deltaIdx -= n;
      r.lap -= 1;
    }

    r.progressDist = (r.lap - 1) * this.track.totalLength + this.track.samples[r.sampleIdx].dist;

    const currentSample = this.track.samples[r.sampleIdx];
    const halfRoad = currentSample.width * 0.5;
    const offRoad = Math.abs(closest.lateral) > halfRoad - 6;

    // Soft barrier containment at outer shoulder
    const barrierLimit = halfRoad + 24;
    if (Math.abs(closest.lateral) > barrierLimit) {
      const s = currentSample;
      const sign = Math.sign(closest.lateral);
      r.x = s.x + s.nx * sign * barrierLimit;
      r.y = s.y + s.ny * sign * barrierLimit;

      // Deflect velocity inward & spawn sparks
      const impact = Math.abs(r.vx * s.nx + r.vy * s.ny);
      if (impact > 95) {
        r.hitFlash = Math.min(1, impact / 220);
        this.spawnSparks(r.x, r.y, Math.min(10, Math.floor(impact / 28)));
        if (r.isPlayer) {
          soundEngine.playCollision(Math.min(0.85, impact / 320));
          if (this.settings.cameraShake) this.shakeMag = Math.min(10, impact / 35);
          if (this.activeDriftPoints > 120) {
            this.activeDriftPoints = 0;
            this.driftHoldTimer = 0;
            this.popups.push({ x: r.x, y: r.y - 30, text: 'WALL HIT! DRIFT LOST', color: '#EF4444', life: 1.1, maxLife: 1.1 });
          }
        }
      }
      r.vx *= 0.82;
      r.vy *= 0.82;
      const dotN = r.vx * s.nx + r.vy * s.ny;
      if (dotN * sign > 0) {
        r.vx -= s.nx * dotN * 1.45;
        r.vy -= s.ny * dotN * 1.45;
      }
      // Re-align slightly toward track tangent
      const trackAng = Math.atan2(s.ty, s.tx);
      let diff = trackAng - r.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      r.angle += diff * 0.25;
    }

    // Acceleration / Braking / Reverse
    r.braking = false;
    r.reversing = false;

    const effectiveDrive = throttle || r.nitroActive;
    const topCap = r.nitroActive ? maxPxSpeed * 1.34 : maxPxSpeed;
    const activeAccel = r.nitroActive ? accelForce * 1.85 : accelForce;

    if (effectiveDrive) {
      const ratio = Math.max(0.2, 1 - Math.max(0, fwdSpeed) / (topCap * 1.06));
      fwdSpeed += activeAccel * ratio * dt;
    }
    if (brake) {
      if (fwdSpeed > 25) {
        fwdSpeed -= brakeForce * dt;
        r.braking = true;
      } else {
        fwdSpeed = Math.max(-185, fwdSpeed - accelForce * 0.55 * dt);
        r.reversing = true;
      }
    }

    // Rolling drag + off-road drag
    const drag = offRoad ? 1.85 : effectiveDrive ? 0.3 : 0.82;
    fwdSpeed *= Math.max(0, 1 - drag * dt);
    if (fwdSpeed > topCap) {
      fwdSpeed += (topCap - fwdSpeed) * Math.min(1, dt * 4);
    }

    // Responsive Steering & Drift Physics
    const speedMag = Math.hypot(fwdSpeed, latSpeed);
    const turnRateBase = 2.25 + (r.stats.handling / 100) * 1.35;
    const speedSteerScale = Math.min(1, speedMag / 95) * (1 - Math.min(0.28, (speedMag / 860) * 0.28));
    const dirSign = fwdSpeed >= -5 ? 1 : -1;

    const targetWheelSteer = steerInput * 0.44;
    r.steerAngle += (targetWheelSteer - r.steerAngle) * Math.min(1, dt * 18);

    const driftBoostTurn = handbrake ? 1.36 : 1.0;
    r.angle += steerInput * turnRateBase * speedSteerScale * driftBoostTurn * dirSign * dt;

    // Lateral Grip
    const surfaceGrip = this.env.gripMultiplier * (offRoad ? 0.68 : 1.0);
    const baseGrip = (5.6 + (r.stats.handling / 100) * 4.6) * surfaceGrip;
    const activeGrip = handbrake ? baseGrip * 0.22 : baseGrip;
    latSpeed *= Math.max(0, 1 - Math.min(0.98, activeGrip * dt));

    const newFwdX = Math.cos(r.angle);
    const newFwdY = Math.sin(r.angle);
    const newRightX = -newFwdY;
    const newRightY = newFwdX;

    r.vx = newFwdX * fwdSpeed + newRightX * latSpeed;
    r.vy = newFwdY * fwdSpeed + newRightY * latSpeed;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.wheelSpin += fwdSpeed * dt * 0.08;

    // Slip angle & Drift state
    const velAngle = Math.atan2(r.vy, r.vx);
    let slip = velAngle - r.angle;
    while (slip > Math.PI) slip -= Math.PI * 2;
    while (slip < -Math.PI) slip += Math.PI * 2;
    r.slipAngle = speedMag > 80 ? slip : 0;
    r.drifting = speedMag > 135 && (handbrake || Math.abs(r.slipAngle) > 0.22);

    // Suspension Weight Transfer: Body Roll, Squat/Dive & Road Ripple
    const speedNorm = Math.min(1, speedMag / 560);
    const clampedSlip = Math.max(-0.9, Math.min(0.9, r.slipAngle));
    const targetRoll = Math.max(-1, Math.min(1, -(steerInput * speedNorm * 0.72 + clampedSlip * 0.85)));
    r.bodyRoll += (targetRoll - r.bodyRoll) * Math.min(1, dt * 11);

    const targetPitch = r.braking
      ? 0.95
      : r.nitroActive
        ? -0.95
        : effectiveDrive && fwdSpeed < topCap * 0.88
          ? -0.45
          : 0;
    r.pitch += (targetPitch - r.pitch) * Math.min(1, dt * 9.5);
    r.suspensionPhase += dt * (4 + speedNorm * 22);
    r.hitFlash = Math.max(0, r.hitFlash - dt * 5.2);

    // Emit tire smoke, skidmarks, water spray, gravel dust
    if (this.settings.particleQuality !== 'low') {
      const rearX = r.x - newFwdX * (r.car.chassis.length * 0.36);
      const rearY = r.y - newFwdY * (r.car.chassis.length * 0.36);
      const halfW = r.car.chassis.width * 0.42;

      if (r.drifting || (r.braking && speedMag > 210)) {
        for (const side of [-1, 1]) {
          const wx = rearX + newRightX * halfW * side;
          const wy = rearY + newRightY * halfW * side;
          this.skids.push({
            x1: wx,
            y1: wy,
            x2: wx - r.vx * dt * 1.15,
            y2: wy - r.vy * dt * 1.15,
            alpha: 0.42,
            width: 4.5,
          });
        }
        if (this.skids.length > 520) this.skids.splice(0, 20);

        if (Math.random() < (this.settings.particleQuality === 'high' ? 0.75 : 0.4)) {
          this.particles.push({
            x: rearX + (Math.random() - 0.5) * 18,
            y: rearY + (Math.random() - 0.5) * 18,
            vx: -r.vx * 0.12 + (Math.random() - 0.5) * 28,
            vy: -r.vy * 0.12 + (Math.random() - 0.5) * 28,
            size: 6 + Math.random() * 6,
            grow: 22,
            alpha: 0.45,
            life: 0.55,
            maxLife: 0.55,
            color: offRoad ? '#A8A29E' : '#E5E7EB',
            kind: offRoad ? 'dust' : 'smoke',
          });
        }
      } else if (this.env.roadCondition === 'wet' && speedMag > 190 && Math.random() < 0.45) {
        this.particles.push({
          x: rearX + (Math.random() - 0.5) * 22,
          y: rearY + (Math.random() - 0.5) * 22,
          vx: -r.vx * 0.18 + (Math.random() - 0.5) * 35,
          vy: -r.vy * 0.18 + (Math.random() - 0.5) * 35,
          size: 4,
          grow: 15,
          alpha: 0.3,
          life: 0.35,
          maxLife: 0.35,
          color: '#BAE6FD',
          kind: 'spray',
        });
      }

      // Nitro exhaust embers & slipstream motion particles
      if (r.nitroActive && Math.random() < 0.85) {
        this.particles.push({
          x: rearX - newFwdX * 14 + (Math.random() - 0.5) * 12,
          y: rearY - newFwdY * 14 + (Math.random() - 0.5) * 12,
          vx: -newFwdX * 220 + (Math.random() - 0.5) * 45,
          vy: -newFwdY * 220 + (Math.random() - 0.5) * 45,
          size: 3.5 + Math.random() * 2.5,
          grow: -4,
          alpha: 0.9,
          life: 0.24,
          maxLife: 0.24,
          color: Math.random() > 0.4 ? '#38BDF8' : '#F59E0B',
          kind: 'spark',
        });
      }
    }
  }

  private updateTraffic(dt: number): void {
    const samples = this.track.samples;
    const n = samples.length;
    const player = this.racers[0];

    for (const t of this.traffic) {
      if (t.nearMissedCooldown > 0) t.nearMissedCooldown -= dt;

      const sameDir = t.laneOffset >= 0;
      const step = sameDir ? 5 : -5;
      const nextIdx = ((t.sampleIdx + step) % n + n) % n;
      const s = samples[nextIdx];
      const tx = s.x + s.nx * t.laneOffset;
      const ty = s.y + s.ny * t.laneOffset;
      const desired = Math.atan2(ty - t.y, tx - t.x);
      let diff = desired - t.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      t.angle += diff * Math.min(1, dt * 6);
      t.vx = Math.cos(t.angle) * t.targetSpeed;
      t.vy = Math.sin(t.angle) * t.targetSpeed;
      t.x += t.vx * dt;
      t.y += t.vy * dt;

      const c = findClosestSample(t.x, t.y, samples, t.sampleIdx);
      t.sampleIdx = c.index;

      // Near-miss detection for player
      if (t.nearMissedCooldown <= 0 && !player.finished) {
        const dist = Math.hypot(player.x - t.x, player.y - t.y);
        const playerSpd = Math.hypot(player.vx, player.vy);
        if (dist > 44 && dist < 82 && playerSpd > 240) {
          t.nearMissedCooldown = 3.0;
          this.nearMisses += 1;
          player.nitro = Math.min(player.maxNitro, player.nitro + 12);
          this.popups.push({
            x: player.x,
            y: player.y - 40,
            text: 'NEAR MISS +NITRO',
            color: '#F59E0B',
            life: 1.0,
            maxLife: 1.0,
          });
        }
      }
    }
  }

  private handleCollisions(dt: number): void {
    // Racer vs Racer
    const collisionsAllowed = this.config.multiplayer ? this.config.multiplayer.collisionsEnabled : true;
    for (let i = 0; collisionsAllowed && i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        if (a.eliminated || b.eliminated || a.dnf || b.dnf) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = 44;
        if (dist > 0 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          a.x -= nx * overlap * 0.5;
          a.y -= ny * overlap * 0.5;
          b.x += nx * overlap * 0.5;
          b.y += ny * overlap * 0.5;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlong = rvx * nx + rvy * ny;
          if (velAlong < 0) {
            const impulse = -velAlong * 0.85;
            a.vx -= nx * impulse;
            a.vy -= ny * impulse;
            b.vx += nx * impulse;
            b.vy += ny * impulse;

            const impact = Math.abs(velAlong);
            if (impact > 55) {
              a.hitFlash = 1;
              b.hitFlash = 1;
              this.spawnSparks((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 8);
              if (a.isPlayer || b.isPlayer) {
                soundEngine.playCollision(Math.min(1, impact / 250));
                if (this.settings.cameraShake) this.shakeMag = Math.min(12, impact / 25);
                const player = a.isPlayer ? a : b;
                player.durability = Math.max(5, player.durability - impact * 0.04);
              }
            }
          }
        }
      }
    }

    // Racer vs Traffic
    for (const r of this.racers) {
      if (r.eliminated) continue;
      for (const t of this.traffic) {
        const dx = r.x - t.x;
        const dy = r.y - t.y;
        const dist = Math.hypot(dx, dy);
        const minDist = t.kind === 'truck' || t.kind === 'bus' ? 49 : 41;
        if (dist > 0 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;
          r.x += nx * overlap;
          r.y += ny * overlap;

          const relSpeed = Math.hypot(r.vx - t.vx, r.vy - t.vy);
          r.vx = r.vx * 0.45 + nx * Math.max(80, relSpeed * 0.4);
          r.vy = r.vy * 0.45 + ny * Math.max(80, relSpeed * 0.4);
          t.x -= nx * overlap * 0.35;
          t.y -= ny * overlap * 0.35;
          t.nearMissedCooldown = 2.0;

          if (relSpeed > 65) {
            r.hitFlash = 1;
            this.spawnSparks((r.x + t.x) * 0.5, (r.y + t.y) * 0.5, 11);
            if (r.isPlayer) {
              soundEngine.playCollision(Math.min(1, relSpeed / 260));
              if (this.settings.cameraShake) this.shakeMag = Math.min(14, relSpeed / 22);
              r.durability = Math.max(5, r.durability - relSpeed * 0.075);
              if (this.activeDriftPoints > 0) {
                this.activeDriftPoints = 0;
                this.driftHoldTimer = 0;
                this.popups.push({ x: r.x, y: r.y - 30, text: 'CRASH! DRIFT LOST', color: '#EF4444', life: 1.1, maxLife: 1.1 });
              }
            }
          }
        }
      }
      // Passive slight frame recovery? Keep durability persistent as tension mechanic
      void dt;
    }
  }

  private spawnSparks(x: number, y: number, count: number): void {
    if (this.settings.particleQuality === 'low') return;
    const actual = this.settings.particleQuality === 'high' ? count : Math.ceil(count * 0.5);
    for (let i = 0; i < actual; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 240;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.5 + Math.random() * 2,
        grow: -2,
        alpha: 1,
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
        color: Math.random() > 0.3 ? '#FBBF24' : '#F97316',
        kind: 'spark',
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size = Math.max(0.5, p.size + p.grow * dt);
      p.alpha = Math.max(0, (p.life / p.maxLife) * (p.kind === 'spark' ? 1 : 0.45));
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y -= 26 * dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  private updateRaceStandings(): void {
    const active = this.racers.filter((r) => !r.eliminated);
    const sorted = [...active].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progressDist - a.progressDist;
    });

    const player = this.racers[0];
    const playerPos = sorted.findIndex((r) => r.isPlayer) + 1;
    if (playerPos < this.prevPlayerPos && this.elapsedSec > 2.5) {
      this.overtakes += this.prevPlayerPos - playerPos;
      this.popups.push({
        x: player.x,
        y: player.y - 36,
        text: 'OVERTAKE!',
        color: '#38BDF8',
        life: 1.0,
        maxLife: 1.0,
      });
    }
    this.prevPlayerPos = playerPos;

    // Elimination mode lap check
    if (this.config.mode === 'elimination' && active.length > 1) {
      const leader = sorted[0];
      if (leader.lap > this.eliminationLapCursor && this.eliminationLapCursor <= this.config.laps) {
        this.eliminationLapCursor += 1;
        const lastRacer = sorted[sorted.length - 1];
        lastRacer.eliminated = true;
        if (lastRacer.isPlayer) {
          this.finishRace(true);
          return;
        } else {
          this.showBanner(`${lastRacer.name.toUpperCase()} ELIMINATED`);
        }
      }
    }

    // Check finish condition for racers
    for (const r of active) {
      if (!r.finished && !r.isRemote && r.lap > this.config.laps) {
        r.finished = true;
        r.finishTime = this.elapsedSec;
      }
    }

    if (this.config.multiplayer) {
      if (player.finished && !this.mpWaitingFinished) {
        this.mpWaitingFinished = true;
        this.showBanner(`FINISHED P${playerPos} · WAITING FOR SERVER`);
      }
      return;
    }

    const remainingActive = this.racers.filter((r) => !r.eliminated);
    if (player.finished || (this.config.mode === 'elimination' && remainingActive.length === 1 && !player.eliminated)) {
      this.finishRace(false);
    }
  }

  private finishRace(eliminated: boolean): void {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    soundEngine.stopEngineLoop();
    soundEngine.stopRaceMusic();

    const sorted = [...this.racers].sort((a, b) => {
      if (a.eliminated && !b.eliminated) return 1;
      if (!a.eliminated && b.eliminated) return -1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progressDist - a.progressDist;
    });

    const position = sorted.findIndex((r) => r.isPlayer) + 1;
    const totalRacers = this.racers.length;

    let won = false;
    let medal: RaceResult['medal'] = 'None';
    if (this.config.mode === 'time_trial') {
      const targetMult = this.config.laps / this.env.defaultLaps;
      const gold = this.env.goldTimeSec * targetMult;
      const silver = this.env.silverTimeSec * targetMult;
      const bronze = this.env.bronzeTimeSec * targetMult;
      if (this.elapsedSec <= gold) medal = 'Gold';
      else if (this.elapsedSec <= silver) medal = 'Silver';
      else if (this.elapsedSec <= bronze) medal = 'Bronze';
      won = medal !== 'None';
    } else if (this.config.mode === 'drift_challenge') {
      const totalDrift = Math.round(this.totalDriftScore + this.activeDriftPoints);
      this.totalDriftScore = totalDrift;
      won = totalDrift >= this.env.driftTarget;
    } else if (this.config.mode === 'traffic_challenge') {
      const targetTime = this.env.silverTimeSec * (this.config.laps / this.env.defaultLaps) * 1.12;
      won = this.elapsedSec <= targetTime;
    } else {
      won = !eliminated && position === 1;
    }

    // Compute payouts
    const bonusReasons: { label: string; amount: number }[] = [];
    const diffMult = getDifficultyMeta(this.config.difficulty).rewardMult;

    let basePurse = 0;
    if (this.config.mode === 'rival_battle') {
      const rival = RIVALS.find((r) => r.id === this.config.rivalId);
      basePurse = won ? rival?.rewardCash ?? 4000 : 450;
    } else if (this.config.mode === 'time_trial') {
      basePurse = medal === 'Gold' ? 3200 : medal === 'Silver' ? 2000 : medal === 'Bronze' ? 1100 : 400;
    } else if (this.config.mode === 'drift_challenge') {
      basePurse = won ? 2600 : 550;
    } else if (this.config.mode === 'traffic_challenge') {
      basePurse = won ? 2800 : 600;
    } else {
      const posMult = position === 1 ? 1.0 : position === 2 ? 0.6 : position === 3 ? 0.38 : 0.18;
      basePurse = Math.round(2200 * diffMult * posMult);
    }
    bonusReasons.push({ label: won ? 'Race Purse' : 'Participation Purse', amount: basePurse });

    const driftBonus = Math.min(2500, Math.round(this.totalDriftScore * 0.22));
    if (driftBonus > 0) bonusReasons.push({ label: 'Drift Mastery', amount: driftBonus });

    const nearMissBonus = this.nearMisses * 150;
    if (nearMissBonus > 0) bonusReasons.push({ label: `Near Misses (${this.nearMisses})`, amount: nearMissBonus });

    const overtakeBonus = this.overtakes * 120;
    if (overtakeBonus > 0) bonusReasons.push({ label: `Clean Overtakes (${this.overtakes})`, amount: overtakeBonus });

    const cashEarned = bonusReasons.reduce((sum, b) => sum + b.amount, 0);
    const repEarned = Math.round((won ? 240 : 75) * diffMult + this.nearMisses * 12 + (this.totalDriftScore > 2000 ? 60 : 0));
    const xpEarned = Math.round(cashEarned * 0.15 + repEarned * 0.9);

    soundEngine.playVictory(won);

    this.onFinish({
      finished: true,
      won,
      position,
      totalRacers,
      totalTimeSec: this.elapsedSec,
      bestLapSec: this.bestLapSec,
      driftScore: Math.round(this.totalDriftScore),
      nearMisses: this.nearMisses,
      overtakes: this.overtakes,
      topSpeedKmh: this.topSpeedKmh,
      cashEarned,
      repEarned,
      xpEarned,
      bonusReasons,
      eliminated,
      medal,
    });
  }

  private emitHud(dt: number): void {
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum < 0.05) return;
    this.hudEmitAccum = 0;

    const p = this.racers[0];
    const speed = Math.hypot(p.vx, p.vy);
    const speedKmh = Math.round(speed * 0.44);
    const maxPx = 370 + p.stats.maxSpeed * 3.1;
    const maxSpeedKmh = Math.round(maxPx * 0.44);
    const ratio = Math.min(1, speed / maxPx);
    const gear = Math.min(6, Math.max(1, Math.floor(ratio * 5.8) + 1));
    const rpmNorm = speed < 15 ? 0.14 : ((ratio * 5.8) % 1) * 0.65 + 0.35;

    const active = this.racers.filter((r) => !r.eliminated);
    const sorted = [...this.racers].sort((a, b) => {
      if (a.eliminated && !b.eliminated) return 1;
      if (!a.eliminated && b.eliminated) return -1;
      return b.progressDist - a.progressDist;
    });
    const position = Math.max(1, sorted.findIndex((r) => r.isPlayer) + 1);

    const countdownInt = Math.max(0, Math.ceil(this.countdownTimer));
    const countdownLabel = !this.raceStarted ? String(Math.max(1, countdownInt)) : this.bannerTimer > 0 && this.activeBanner === 'GO!' ? 'GO!' : '';

    this.onHudUpdate({
      countdown: this.raceStarted ? 0 : countdownInt,
      countdownLabel,
      speedKmh,
      maxSpeedKmh,
      gear,
      rpmNorm,
      nitroNorm: p.nitro / p.maxNitro,
      nitroActive: p.nitroActive,
      durabilityNorm: p.durability / p.maxDurability,
      position,
      totalRacers: active.length,
      lap: Math.min(this.config.laps, Math.max(1, p.lap)),
      totalLaps: this.config.laps,
      elapsedSec: this.elapsedSec,
      currentLapSec: Math.max(0, this.elapsedSec - this.lapStartSec),
      bestLapSec: this.bestLapSec,
      driftScore: Math.round(this.totalDriftScore),
      activeDriftPoints: Math.round(this.activeDriftPoints),
      driftMultiplier: this.driftMultiplier,
      isDrifting: p.drifting,
      nearMisses: this.nearMisses,
      overtakes: this.overtakes,
      activeBanner: this.activeBanner,
      racersMinimap: this.racers.map((r) => ({
        x: r.x,
        y: r.y,
        isPlayer: r.isPlayer,
        color: r.isPlayer ? '#F59E0B' : r.custom.paintColor,
        eliminated: r.eliminated,
      })),
      trackBounds: this.track.bounds,
      trackPath: this.track.samples.filter((_, idx) => idx % 8 === 0).map((s) => ({ x: s.x, y: s.y })),
      racerStandings: sorted.map((r) => ({
        name: r.name,
        isPlayer: r.isPlayer,
        color: r.isPlayer ? '#F59E0B' : r.custom.paintColor,
        eliminated: r.eliminated,
        progress: r.progressDist,
      })),
      targetDrift: this.config.mode === 'drift_challenge' ? this.env.driftTarget : undefined,
      targetTimeSec:
        this.config.mode === 'time_trial'
          ? this.env.goldTimeSec * (this.config.laps / this.env.defaultLaps)
          : this.config.mode === 'traffic_challenge'
            ? this.env.silverTimeSec * (this.config.laps / this.env.defaultLaps) * 1.12
            : undefined,
      sectionType: this.track.samples[p.sampleIdx].sectionType,
      inputState: { ...this.playerInputState },
      tutorial: this.tutorialActive
        ? {
            active: true,
            practiceMode: this.tutorialPractice,
            stepIndex: this.tutorialStepIndex,
            totalSteps: TUTORIAL_STEPS.length,
            stepId: TUTORIAL_STEPS[this.tutorialStepIndex] || 'finish',
            completedSteps: Array.from(this.tutorialCompletedSteps),
            stepProgress: this.tutorialStepProgress,
            allComplete: this.tutorialCompletedSteps.size >= TUTORIAL_STEPS.length - 1 && p.finished,
          }
        : undefined,
    });
  }

  private render(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);

    // 1. Ground Base Fill
    ctx.fillStyle = this.env.groundColor;
    ctx.fillRect(0, 0, w, h);

    // Camera Transform
    const shakeX = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag : 0;
    const shakeY = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag : 0;

    ctx.save();
    ctx.translate(w * 0.5 + shakeX, h * 0.5 + shakeY);
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-this.camX, -this.camY);

    // 2. Environment-specific background textures (Ocean waves on Coastal, City grid blocks on Downtown/Nightlife)
    this.renderEnvironmentGround(ctx, w, h);

    // 3. Road Shoulders, Curbs, Asphalt, Lane Markings, Start/Finish Line
    this.renderRoad(ctx);

    // 4. Persistent Tire Skidmarks
    for (const sk of this.skids) {
      ctx.strokeStyle = `rgba(12, 12, 14, ${sk.alpha})`;
      ctx.lineWidth = sk.width;
      ctx.beginPath();
      ctx.moveTo(sk.x1, sk.y1);
      ctx.lineTo(sk.x2, sk.y2);
      ctx.stroke();
    }

    // 5. Traffic Vehicles
    for (const t of this.traffic) {
      this.renderTrafficCar(ctx, t);
    }

    // 6. Racing Cars (AI + Player) — Showroom-grade detail at crisp 1.12x road proportions
    const nowSec = performance.now() * 0.001;
    const lightIntensity = this.env.isNight ? 0.38 : 0.14;
    for (const r of this.racers) {
      if (r.eliminated) continue;
      const spd = Math.hypot(r.vx, r.vy);
      const spdNorm = Math.min(1, spd / 560);
      const bounce = Math.sin(r.suspensionPhase) * spdNorm * 0.45;
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.angle);
      ctx.scale(1.12, 1.12);
      drawDetailedCar(ctx, r.car, r.custom, {
        steerAngle: r.steerAngle,
        wheelSpin: r.wheelSpin,
        braking: r.braking,
        reversing: r.reversing,
        nitroActive: r.nitroActive,
        headlightsOn: this.env.isNight || this.env.id === 'tunnel' || r.nitroActive,
        lightIntensity,
        durabilityRatio: r.durability / r.maxDurability,
        throttleVib: spd > 20 ? 0.38 : 0.22,
        speedNorm: spdNorm,
        bodyRoll: r.bodyRoll,
        pitch: r.pitch,
        suspensionBounce: bounce,
        hitFlash: r.hitFlash,
        timeSec: nowSec,
      });
      ctx.restore();

      // Clean floating nickname above vehicles (all opponents + local player in multiplayer)
      if (!r.isPlayer || this.config.multiplayer) {
        const label =
          r.isRemote && !r.connected
            ? `${r.name} (RECONNECTING)`
            : r.isRemote && r.dnf
              ? `${r.name} (DNF)`
              : r.name;
        ctx.save();
        ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle =
          r.isRemote && !r.connected
            ? 'rgba(127, 29, 29, 0.88)'
            : r.isPlayer
              ? 'rgba(245, 158, 11, 0.92)'
              : 'rgba(11, 13, 17, 0.82)';
        const tw = ctx.measureText(label).width + 14;
        ctx.beginPath();
        ctx.roundRect(r.x - tw * 0.5, r.y - 52, tw, 18, 4);
        ctx.fill();
        ctx.fillStyle = r.isPlayer ? '#0B0D11' : r.isRemote ? '#FCD34D' : '#F3F4F6';
        ctx.fillText(label, r.x, r.y - 39);
        ctx.restore();
      }
    }

    // 7. Particles (smoke, spray, dust, sparks)
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 8. Roadside Buildings, Trees, Streetlights, Pedestrians, Elevated Trains (culled to camera viewport!)
    this.renderPedestrians(ctx, w, h, nowSec);
    this.renderScenery(ctx, w, h, nowSec);
    this.renderElevatedTrains(ctx, w, h, nowSec);

    // 9. World-space Score Popups
    for (const pop of this.popups) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      ctx.font = '700 15px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0B0D11';
      ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    ctx.restore(); // end camera transform

    // 10. Atmospheric Night/Fog Vignette & Speed Motion Lines
    this.renderScreenOverlays(ctx, w, h);

    ctx.restore();
  }

  private renderEnvironmentGround(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const viewHalfW = (w * 0.55) / this.camZoom;
    const viewHalfH = (h * 0.55) / this.camZoom;
    const minX = this.camX - viewHalfW;
    const maxX = this.camX + viewHalfW;
    const minY = this.camY - viewHalfH;
    const maxY = this.camY + viewHalfH;

    if (this.env.cityTheme === 'los_angeles') {
      // Animated ocean water shimmer along PCH coast
      const t = performance.now() * 0.0012;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.lineWidth = 2;
      const startY = Math.floor(minY / 90) * 90;
      for (let y = startY; y < maxY; y += 90) {
        ctx.beginPath();
        for (let x = Math.floor(minX / 80) * 80; x < maxX; x += 80) {
          const waveY = y + Math.sin(x * 0.012 + t) * 10;
          if (x === Math.floor(minX / 80) * 80) ctx.moveTo(x, waveY);
          else ctx.lineTo(x, waveY);
        }
        ctx.stroke();
      }
    } else if (this.env.cityTheme === 'dubai') {
      // Subtle desert dune contour lines
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.05)';
      ctx.lineWidth = 2;
      const step = 180;
      for (let y = Math.floor(minY / step) * step; y < maxY; y += step) {
        ctx.beginPath();
        for (let x = Math.floor(minX / 120) * 120; x < maxX; x += 120) {
          const duneY = y + Math.sin(x * 0.005) * 18;
          if (x === Math.floor(minX / 120) * 120) ctx.moveTo(x, duneY);
          else ctx.lineTo(x, duneY);
        }
        ctx.stroke();
      }
    } else if (
      this.env.cityTheme === 'new_york' ||
      this.env.cityTheme === 'tokyo' ||
      this.env.cityTheme === 'detroit' ||
      this.env.cityTheme === 'london'
    ) {
      // Subtle city block & sidewalk grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
      ctx.lineWidth = 1;
      const step = 140;
      for (let x = Math.floor(minX / step) * step; x < maxX; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, minY);
        ctx.lineTo(x, maxY);
        ctx.stroke();
      }
      for (let y = Math.floor(minY / step) * step; y < maxY; y += step) {
        ctx.beginPath();
        ctx.moveTo(minX, y);
        ctx.lineTo(maxX, y);
        ctx.stroke();
      }
    }
  }

  private renderRoad(ctx: CanvasRenderingContext2D): void {
    const samples = this.track.samples;
    const n = samples.length;

    // Helper to draw variable-width closed ribbon segments
    const fillVariableRibbon = (extraWidth: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const s = samples[i];
        const hw = s.width * 0.5 + extraWidth;
        const x = s.x + s.nx * hw;
        const y = s.y + s.ny * hw;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = n - 1; i >= 0; i--) {
        const s = samples[i];
        const hw = s.width * 0.5 + extraWidth;
        ctx.lineTo(s.x - s.nx * hw, s.y - s.ny * hw);
      }
      ctx.closePath();
      ctx.fill();
    };

    // Bridge under-water / canyon backdrop on bridge sections
    for (let i = 0; i < n; i += 2) {
      const s = samples[i];
      if (s.sectionType !== 'bridge') continue;
      const next = samples[(i + 2) % n];
      ctx.save();
      ctx.strokeStyle = this.env.id === 'mountain' ? '#1C1917' : '#082F49';
      ctx.lineWidth = s.width + 260;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();
      ctx.restore();
    }

    // Outer shoulder / barrier apron
    fillVariableRibbon(24, this.env.shoulderColor);

    // Alternating rumble curbs
    fillVariableRibbon(9, this.env.curbSecondary);
    for (let i = 0; i < n; i++) {
      if (i % 4 < 2) {
        const s1 = samples[i];
        const s2 = samples[(i + 1) % n];
        const hw1 = s1.width * 0.5 + 9;
        const hw2 = s2.width * 0.5 + 9;
        ctx.fillStyle = this.env.curbPrimary;
        ctx.beginPath();
        ctx.moveTo(s1.x + s1.nx * hw1, s1.y + s1.ny * hw1);
        ctx.lineTo(s2.x + s2.nx * hw2, s2.y + s2.ny * hw2);
        ctx.lineTo(s2.x - s2.nx * hw2, s2.y - s2.ny * hw2);
        ctx.lineTo(s1.x - s1.nx * hw1, s1.y - s1.ny * hw1);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Main asphalt surface
    fillVariableRibbon(0, this.env.asphaltColor);

    // Section-specific deck overlays (Bridge steel rails & Tunnel walls)
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const next = samples[(i + 1) % n];
      if (s.sectionType === 'bridge') {
        const hw = s.width * 0.5 + 4;
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 4;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(s.x + s.nx * hw * side, s.y + s.ny * hw * side);
          ctx.lineTo(next.x + next.nx * (next.width * 0.5 + 4) * side, next.y + next.ny * (next.width * 0.5 + 4) * side);
          ctx.stroke();
        }
        if (i % 6 === 0) {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(s.x - s.nx * (s.width * 0.5), s.y - s.ny * (s.width * 0.5));
          ctx.lineTo(s.x + s.nx * (s.width * 0.5), s.y + s.ny * (s.width * 0.5));
          ctx.stroke();
        }
      } else if (s.sectionType === 'tunnel') {
        const hw = s.width * 0.5 + 14;
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 14;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(s.x + s.nx * hw * side, s.y + s.ny * hw * side);
          ctx.lineTo(next.x + next.nx * (next.width * 0.5 + 14) * side, next.y + next.ny * (next.width * 0.5 + 14) * side);
          ctx.stroke();
        }
      }
    }

    // Wet sheen on coastal & nightlife tracks
    if (this.env.roadCondition === 'wet') {
      fillVariableRibbon(-this.track.roadWidth * 0.16, 'rgba(148, 163, 184, 0.08)');
    }

    // Road edge solid lines
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const s = samples[i];
        const off = s.width * 0.5 - 7;
        const px = s.x + s.nx * off * side;
        const py = s.y + s.ny * off * side;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Center dashed lane dividers
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let i = 1; i < n; i++) ctx.lineTo(samples[i].x, samples[i].y);
    ctx.closePath();
    ctx.strokeStyle = this.env.asphaltStripeColor;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = this.env.lanes >= 4 ? 3.5 : 2.5;
    ctx.setLineDash([34, 34]);
    ctx.stroke();
    ctx.restore();

    if (this.env.lanes >= 4) {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const s = samples[i];
          const off = s.width * 0.25;
          const px = s.x + s.nx * off * side;
          const py = s.y + s.ny * off * side;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 2;
        ctx.setLineDash([22, 34]);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Start / Finish Checkered Line at sample 0
    const s0 = samples[0];
    const s0w = s0.width;
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(Math.atan2(s0.ty, s0.tx));
    const cols = 2;
    const rows = Math.floor(s0w / 14);
    const cellH = s0w / rows;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = (c + r) % 2 === 0 ? '#F9FAFB' : '#111827';
        ctx.fillRect(-10 + c * 10, -s0w * 0.5 + r * cellH, 10, cellH);
      }
    }
    ctx.restore();
  }

  private renderTrafficCar(ctx: CanvasRenderingContext2D, t: TrafficEntity): void {
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(t.angle);

    const hl = t.length * 0.5;
    const hw = t.width * 0.5;

    // Headlight beam if night
    if (this.env.isNight) {
      const grad = ctx.createLinearGradient(hl, 0, hl + 120, 0);
      grad.addColorStop(0, 'rgba(254, 243, 199, 0.22)');
      grad.addColorStop(1, 'rgba(254, 243, 199, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(hl, -hw * 0.6);
      ctx.lineTo(hl + 120, -34);
      ctx.lineTo(hl + 120, 34);
      ctx.lineTo(hl, hw * 0.6);
      ctx.closePath();
      ctx.fill();
    }

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.roundRect(-hl - 2, -hw + 3, t.length + 4, t.width, 5);
    ctx.fill();

    // Body
    ctx.fillStyle = t.color;
    ctx.beginPath();
    ctx.roundRect(-hl, -hw, t.length, t.width, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (t.kind === 'truck') {
      // Cab vs cargo trailer
      ctx.fillStyle = '#E5E7EB';
      ctx.fillRect(-hl + 4, -hw + 3, t.length * 0.66, t.width - 6);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(hl - 18, -hw + 4, 10, t.width - 8);
    } else if (t.kind === 'bus') {
      // Iconic double-decker / city bus roof with AC pods & skylight strip
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(-hl + 10, -hw + 5, t.length - 22, t.width - 10);
      ctx.fillStyle = '#111827';
      ctx.fillRect(hl - 11, -hw + 4, 7, t.width - 8);
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(-hl + 18, -hw + 8, 18, t.width - 16);
      ctx.fillRect(-6, -hw + 8, 18, t.width - 16);
    } else if (t.kind === 'luxury') {
      // Sleek panoramic glass roof & aero vents
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(-hl * 0.42, -hw + 4, t.length * 0.52, t.width - 8, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(-hl * 0.15, -hw + 6, t.length * 0.25, t.width - 12);
    } else {
      // Windshield & rear glass
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.roundRect(-hl * 0.45, -hw + 4, t.length * 0.48, t.width - 8, 3);
      ctx.fill();
      if (t.kind === 'taxi') {
        ctx.fillStyle = this.env.cityTheme === 'london' ? '#F59E0B' : '#FEF3C7';
        ctx.fillRect(-3, -5, 6, 10);
      }
    }

    // Headlights & Taillights
    ctx.fillStyle = '#FEF08A';
    ctx.fillRect(hl - 3, -hw + 4, 3, 5);
    ctx.fillRect(hl - 3, hw - 9, 3, 5);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(-hl, -hw + 4, 2.5, 5);
    ctx.fillRect(-hl, hw - 9, 2.5, 5);

    ctx.restore();
  }

  private renderPedestrians(ctx: CanvasRenderingContext2D, w: number, h: number, nowSec: number): void {
    const viewMargin = 220;
    const halfW = (w * 0.5) / this.camZoom + viewMargin;
    const halfH = (h * 0.5) / this.camZoom + viewMargin;

    for (const ped of this.track.pedestrians) {
      if (Math.abs(ped.baseX - this.camX) > halfW || Math.abs(ped.baseY - this.camY) > halfH) continue;
      const walk = Math.sin(nowSec * ped.speed + ped.phase) * ped.range;
      const px = ped.baseX + ped.tx * walk;
      const py = ped.baseY + ped.ty * walk;

      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.arc(px + 2, py + 2, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ped.jacketColor;
      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(px, py, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private renderElevatedTrains(ctx: CanvasRenderingContext2D, w: number, h: number, nowSec: number): void {
    const viewMargin = 600;
    const halfW = (w * 0.5) / this.camZoom + viewMargin;
    const halfH = (h * 0.5) / this.camZoom + viewMargin;

    for (const rail of this.track.railCorridors) {
      const midX = (rail.x1 + rail.x2) * 0.5;
      const midY = (rail.y1 + rail.y2) * 0.5;
      if (Math.abs(midX - this.camX) > halfW + rail.length * 0.5 || Math.abs(midY - this.camY) > halfH + rail.length * 0.5) {
        continue;
      }

      ctx.save();
      ctx.translate(rail.x1, rail.y1);
      ctx.rotate(rail.angle);

      // Viaduct shadow + concrete bridge deck + dual steel rails
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.fillRect(0, -14, rail.length, 44);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(0, -22, rail.length, 44);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(rail.length, -10);
      ctx.moveTo(0, 10);
      ctx.lineTo(rail.length, 10);
      ctx.stroke();

      // Animated 4-car commuter train gliding smoothly across viaduct
      const cycle = ((nowSec * rail.speed + rail.phase * rail.length) % (rail.length + 700)) - 350;
      const cars = 4;
      const carLen = 96;
      const gap = 8;
      for (let c = 0; c < cars; c++) {
        const cx = cycle - c * (carLen + gap);
        ctx.fillStyle = rail.trainColor;
        ctx.beginPath();
        ctx.roundRect(cx, -14, carLen, 28, c === 0 ? 7 : 3);
        ctx.fill();

        ctx.fillStyle = rail.stripeColor;
        ctx.fillRect(cx + 4, -2, carLen - 8, 4);

        // Glowing passenger windows
        ctx.fillStyle = '#FEF3C7';
        for (let wx = cx + 10; wx < cx + carLen - 16; wx += 14) {
          ctx.fillRect(wx, -11, 8, 4);
          ctx.fillRect(wx, 7, 8, 4);
        }
      }

      // Leading train headlight cone
      const headGrad = ctx.createLinearGradient(cycle + carLen, 0, cycle + carLen + 140, 0);
      headGrad.addColorStop(0, 'rgba(254, 243, 199, 0.45)');
      headGrad.addColorStop(1, 'rgba(254, 243, 199, 0)');
      ctx.fillStyle = headGrad;
      ctx.beginPath();
      ctx.moveTo(cycle + carLen, -8);
      ctx.lineTo(cycle + carLen + 140, -26);
      ctx.lineTo(cycle + carLen + 140, 26);
      ctx.lineTo(cycle + carLen, 8);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  private renderScenery(ctx: CanvasRenderingContext2D, w: number, h: number, nowSec: number): void {
    const viewMargin = 280;
    const halfW = (w * 0.5) / this.camZoom + viewMargin;
    const halfH = (h * 0.5) / this.camZoom + viewMargin;

    for (const p of this.track.props) {
      if (Math.abs(p.x - this.camX) > halfW || Math.abs(p.y - this.camY) > halfH) continue;
      this.drawProp(ctx, p, nowSec);
    }
  }

  private drawProp(ctx: CanvasRenderingContext2D, p: SceneryProp, nowSec: number): void {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    if (p.kind === 'building' || p.kind === 'skyscraper') {
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.fillRect(-p.w * 0.5 + 10, -p.h * 0.5 + 10, p.w, p.h);

      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);

      // Illuminated facade strips + rooftop helipad/HVAC
      ctx.fillStyle = p.accent;
      ctx.globalAlpha = p.kind === 'skyscraper' ? 0.72 : 0.55;
      ctx.fillRect(-p.w * 0.42, -p.h * 0.5 + 2, p.w * 0.84, 3);
      ctx.fillRect(-p.w * 0.42, p.h * 0.5 - 5, p.w * 0.84, 3);
      ctx.globalAlpha = 1;

      if (p.kind === 'skyscraper') {
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(p.w, p.h) * 0.22, 0, Math.PI * 2);
        ctx.stroke();
        // Blinking aviation beacon on tall towers
        if (Math.sin(nowSec * 3.2 + p.seed * 6) > 0.3) {
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.arc(-p.w * 0.32, -p.h * 0.32, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-12, -10, 24, 20);
      }
    } else if (p.kind === 'brownstone' || p.kind === 'pub') {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-p.w * 0.5 + 6, -p.h * 0.5 + 6, p.w, p.h);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.strokeRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      // Warm street-level shop/pub awning glow
      ctx.fillStyle = p.accent;
      ctx.globalAlpha = 0.78;
      ctx.fillRect(-p.w * 0.38, -p.h * 0.5 + 2, p.w * 0.76, 4);
      ctx.fillRect(-p.w * 0.38, p.h * 0.5 - 6, p.w * 0.76, 4);
      ctx.globalAlpha = 1;
      if (p.kind === 'brownstone') {
        // Rooftop fire-escape metal grate detail
        ctx.strokeStyle = '#1F2937';
        ctx.lineWidth = 2;
        ctx.strokeRect(-p.w * 0.35, -p.h * 0.35, p.w * 0.7, p.h * 0.7);
      }
    } else if (p.kind === 'shopfront') {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-p.w * 0.5 + 6, -p.h * 0.5 + 6, p.w, p.h);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      const pulse = 0.65 + 0.35 * Math.sin(nowSec * 3.5 + p.seed * 8);
      ctx.fillStyle = p.accent;
      ctx.globalAlpha = pulse;
      ctx.fillRect(-p.w * 0.44, -p.h * 0.5 + 2, p.w * 0.88, 5);
      ctx.fillRect(-p.w * 0.44, p.h * 0.5 - 7, p.w * 0.88, 5);
      ctx.globalAlpha = 1;
    } else if (p.kind === 'billboard') {
      ctx.fillStyle = '#0B0D11';
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      const shift = Math.sin(nowSec * 2.8 + p.seed * 10) > 0;
      ctx.fillStyle = shift ? p.accent : '#F8FAFC';
      ctx.globalAlpha = 0.82;
      ctx.fillRect(-p.w * 0.44, -p.h * 0.38, p.w * 0.88, p.h * 0.76);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
    } else if (p.kind === 'neon_sign') {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.save();
      ctx.shadowColor = p.accent;
      ctx.shadowBlur = 18;
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 3;
      ctx.strokeRect(-p.w * 0.42, -p.h * 0.42, p.w * 0.84, p.h * 0.84);
      ctx.restore();
    } else if (p.kind === 'traffic_light') {
      const cycle = (nowSec + p.seed) % 9;
      const sigColor = cycle < 4.5 ? '#22C55E' : cycle < 6 ? '#F59E0B' : '#EF4444';
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(-5, -9, 10, 18);
      ctx.fillStyle = sigColor;
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `${sigColor}33`;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'parked_car') {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.roundRect(-p.w * 0.5 + 2, -p.h * 0.5 + 2, p.w, p.h, 4);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.roundRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h, 4);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(-p.w * 0.2, -p.h * 0.36, p.w * 0.44, p.h * 0.72, 2);
      ctx.fill();
    } else if (p.kind === 'construction') {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -4, p.w, 8);
      ctx.fillStyle = '#F8FAFC';
      for (let x = -p.w * 0.45; x < p.w * 0.45; x += 18) {
        ctx.fillRect(x, -4, 8, 8);
      }
      if (Math.sin(nowSec * 6 + p.seed) > 0) {
        ctx.fillStyle = p.accent;
        ctx.beginPath();
        ctx.arc(-p.w * 0.42, 0, 4, 0, Math.PI * 2);
        ctx.arc(p.w * 0.42, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (p.kind === 'warehouse') {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-p.w * 0.5 + 6, -p.h * 0.5 + 6, p.w, p.h);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 2;
      for (let x = -p.w * 0.45; x < p.w * 0.45; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x, -p.h * 0.5);
        ctx.lineTo(x, p.h * 0.5);
        ctx.stroke();
      }
    } else if (p.kind === 'container') {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.strokeRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
    } else if (p.kind === 'house') {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-p.w * 0.5 + 5, -p.h * 0.5 + 5, p.w, p.h);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-p.w * 0.48, 0);
      ctx.lineTo(p.w * 0.48, 0);
      ctx.stroke();
    } else if (p.kind === 'tree' || p.kind === 'pine') {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.arc(4, 4, p.w * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.w * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.kind === 'pine' ? '#166534' : p.accent;
      ctx.beginPath();
      ctx.arc(-3, -3, p.w * 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'palm') {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.arc(5, 5, 16, 0, Math.PI * 2);
      ctx.fill();
      for (let f = 0; f < 6; f++) {
        ctx.save();
        ctx.rotate((f * Math.PI) / 3);
        ctx.fillStyle = f % 2 === 0 ? p.color : p.accent;
        ctx.beginPath();
        ctx.ellipse(14, 0, 14, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (p.kind === 'rock') {
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.w * 0.46, p.h * 0.36, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#78716C';
      ctx.beginPath();
      ctx.ellipse(-3, -3, p.w * 0.25, p.h * 0.2, 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'pier') {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      for (let y = -p.h * 0.45; y < p.h * 0.45; y += 10) {
        ctx.beginPath();
        ctx.moveTo(-p.w * 0.5, y);
        ctx.lineTo(p.w * 0.5, y);
        ctx.stroke();
      }
    } else if (p.kind === 'streetlight') {
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 72);
      grad.addColorStop(0, 'rgba(254, 243, 199, 0.32)');
      grad.addColorStop(0.4, `${p.color}33`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'tunnel_light') {
      ctx.fillStyle = 'rgba(20, 22, 28, 0.75)';
      ctx.fillRect(-5, -p.w * 0.5, 10, p.w);
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 88);
      grad.addColorStop(0, 'rgba(251, 191, 36, 0.25)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 88, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF3C7';
      ctx.fillRect(-3, -18, 6, 36);
    } else if (p.kind === 'gantry') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(-6, -p.w * 0.5, 12, p.w);
      ctx.fillStyle = '#065F46';
      ctx.fillRect(-8, -56, 16, 112);
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 1;
      ctx.strokeRect(-8, -56, 16, 112);
    }

    ctx.restore();
  }

  private renderScreenOverlays(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // Weather overlays: Tokyo rain streaks & mist atmosphere
    if (this.env.weather === 'rain') {
      const t = performance.now() * 0.04;
      ctx.save();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 42; i++) {
        const rx = ((i * 197 + t * 14) % (w + 120)) - 60;
        const ry = ((i * 313 + t * 26) % (h + 120)) - 60;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 14, ry + 32);
        ctx.stroke();
      }
      ctx.restore();
    } else if (this.env.weather === 'heat') {
      const warm = ctx.createLinearGradient(0, 0, w, h);
      warm.addColorStop(0, 'rgba(245, 158, 11, 0.08)');
      warm.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = warm;
      ctx.fillRect(0, 0, w, h);
    }

    // Atmospheric dark edge vignette on night tracks
    if (this.env.isNight) {
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, `rgba(4, 6, 10, ${1 - this.env.ambientLight})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    // High-speed & Nitro radial speed lines + edge boost vignette
    const player = this.racers[0];
    const speed = Math.hypot(player.vx, player.vy);
    if (player.nitroActive) {
      const nitroVig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      nitroVig.addColorStop(0, 'rgba(56, 189, 248, 0)');
      nitroVig.addColorStop(1, 'rgba(14, 165, 233, 0.22)');
      ctx.fillStyle = nitroVig;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.settings.showSpeedLines && (player.nitroActive || speed > 440)) {
      const intensity = player.nitroActive ? 0.52 : Math.min(0.28, (speed - 440) / 380);
      ctx.save();
      ctx.strokeStyle = player.nitroActive ? `rgba(56, 189, 248, ${intensity})` : `rgba(255, 255, 255, ${intensity})`;
      ctx.lineWidth = player.nitroActive ? 2.1 : 1.6;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const rInner = Math.min(w, h) * (player.nitroActive ? 0.29 : 0.35);
      const rOuter = Math.max(w, h) * 0.74;
      const count = player.nitroActive ? 34 : 22;
      const phase = performance.now() * 0.02;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (phase % 0.25);
        const startR = rInner + ((i * 37) % 45);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * startR, cy + Math.sin(ang) * startR);
        ctx.lineTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private bindMultiplayerEvents(): void {
    const mp = this.config.multiplayer;
    if (!mp) return;

    const unsubSync = multiplayerClient.onRaceSync((syncs: MultiplayerRacerSync[]) => {
      const now = Date.now();
      for (const s of syncs) {
        if (s.uid === mp.localUid) continue;
        const r = this.racers.find((item) => item.id === s.uid);
        if (!r) continue;
        r.connected = s.connected;
        r.dnf = s.dnf;
        if (s.dnf) {
          r.eliminated = true;
        }
        r.remoteTarget = {
          x: s.x,
          y: s.y,
          vx: s.vx,
          vy: s.vy,
          angle: s.angle,
          steerAngle: s.steerAngle,
          wheelSpin: s.wheelSpin,
          braking: s.braking,
          reversing: s.reversing,
          nitroActive: s.nitroActive,
          drifting: s.drifting,
          slipAngle: s.slipAngle,
          bodyRoll: s.bodyRoll,
          pitch: s.pitch,
          lap: s.lap,
          sampleIdx: s.sampleIdx,
          progressDist: s.progressDist,
          finished: s.finished,
          finishTimeMs: s.finishTimeMs,
          dnf: s.dnf,
          connected: s.connected,
          receivedAtMs: now,
        };
      }
    });

    const unsubCorrect = multiplayerClient.onRaceCorrection((patch) => {
      const p = this.racers[0];
      if (!p) return;
      p.x = patch.x;
      p.y = patch.y;
      p.vx = patch.vx;
      p.vy = patch.vy;
      p.lap = Math.max(1, patch.lap);
      p.progressDist = patch.progressDist;
    });

    const unsubFinish = multiplayerClient.onRaceFinished((summary: MultiplayerRaceSummary) => {
      this.finishMultiplayerRace(summary);
    });

    this.mpUnsubscribes.push(unsubSync, unsubCorrect, unsubFinish);
  }

  private updateRemoteInterpolation(r: RacerEntity, dt: number): void {
    const t = r.remoteTarget;
    if (!t) return;

    const ageSec = Math.min(0.18, Math.max(0, (Date.now() - t.receivedAtMs) / 1000));
    const predX = t.x + t.vx * ageSec;
    const predY = t.y + t.vy * ageSec;

    const jumpDist = Math.hypot(predX - r.x, predY - r.y);
    if (jumpDist > 420) {
      r.x = predX;
      r.y = predY;
    } else {
      const alpha = Math.min(1, dt * 16);
      r.x += (predX - r.x) * alpha;
      r.y += (predY - r.y) * alpha;
    }

    r.vx += (t.vx - r.vx) * Math.min(1, dt * 14);
    r.vy += (t.vy - r.vy) * Math.min(1, dt * 14);

    let angleDiff = t.angle - r.angle;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    r.angle += angleDiff * Math.min(1, dt * 16);

    r.steerAngle += (t.steerAngle - r.steerAngle) * Math.min(1, dt * 18);
    r.wheelSpin += Math.hypot(r.vx, r.vy) * dt * 0.08;
    r.braking = t.braking;
    r.reversing = t.reversing;
    r.nitroActive = t.nitroActive;
    r.drifting = t.drifting;
    r.slipAngle = t.slipAngle;
    r.bodyRoll += (t.bodyRoll - r.bodyRoll) * Math.min(1, dt * 12);
    r.pitch += (t.pitch - r.pitch) * Math.min(1, dt * 12);
    r.lap = t.lap;
    r.sampleIdx = t.sampleIdx;
    r.progressDist = t.progressDist;
    r.finished = t.finished;
    r.finishTime = t.finishTimeMs !== null ? t.finishTimeMs / 1000 : r.finishTime;
    r.suspensionPhase += dt * (4 + Math.min(1, Math.hypot(r.vx, r.vy) / 560) * 22);
    r.hitFlash = Math.max(0, r.hitFlash - dt * 5.2);

    if (this.settings.particleQuality !== 'low') {
      const fwdX = Math.cos(r.angle);
      const fwdY = Math.sin(r.angle);
      const rearX = r.x - fwdX * (r.car.chassis.length * 0.36);
      const rearY = r.y - fwdY * (r.car.chassis.length * 0.36);
      if (r.drifting && Math.random() < 0.45) {
        this.particles.push({
          x: rearX + (Math.random() - 0.5) * 14,
          y: rearY + (Math.random() - 0.5) * 14,
          vx: -r.vx * 0.1 + (Math.random() - 0.5) * 20,
          vy: -r.vy * 0.1 + (Math.random() - 0.5) * 20,
          size: 5 + Math.random() * 5,
          grow: 20,
          alpha: 0.4,
          life: 0.45,
          maxLife: 0.45,
          color: '#E5E7EB',
          kind: 'smoke',
        });
      }
      if (r.nitroActive && Math.random() < 0.65) {
        this.particles.push({
          x: rearX - fwdX * 12 + (Math.random() - 0.5) * 10,
          y: rearY - fwdY * 12 + (Math.random() - 0.5) * 10,
          vx: -fwdX * 200,
          vy: -fwdY * 200,
          size: 3.5,
          grow: -3,
          alpha: 0.85,
          life: 0.2,
          maxLife: 0.2,
          color: '#38BDF8',
          kind: 'spark',
        });
      }
    }
  }

  private finishMultiplayerRace(summary: MultiplayerRaceSummary): void {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    for (const unsub of this.mpUnsubscribes) {
      unsub();
    }
    this.mpUnsubscribes = [];
    soundEngine.stopEngineLoop();
    soundEngine.stopRaceMusic();

    const localUid = this.config.multiplayer?.localUid || '';
    const myEntry = summary.results.find((r) => r.uid === localUid) || summary.results[0];
    const won = Boolean(myEntry && !myEntry.dnf && myEntry.position === 1);
    soundEngine.playVictory(won);

    const bonusReasons: { label: string; amount: number }[] = myEntry
      ? [
          {
            label: won ? 'Multiplayer Victory Purse' : `Finished P${myEntry.position} Purse`,
            amount: myEntry.cashEarned,
          },
        ]
      : [];

    this.onFinish({
      finished: true,
      won,
      position: myEntry?.position || 1,
      totalRacers: summary.results.length,
      totalTimeSec: myEntry?.finishTimeMs ? myEntry.finishTimeMs / 1000 : this.elapsedSec,
      bestLapSec: this.bestLapSec,
      driftScore: Math.round(this.totalDriftScore),
      nearMisses: this.nearMisses,
      overtakes: this.overtakes,
      topSpeedKmh: Math.max(this.topSpeedKmh, myEntry?.topSpeedKmh || 0),
      cashEarned: myEntry?.cashEarned || 0,
      repEarned: myEntry?.repEarned || 0,
      xpEarned: myEntry?.xpEarned || 0,
      bonusReasons,
      eliminated: myEntry?.dnf || false,
      medal: won ? 'Gold' : myEntry?.position === 2 ? 'Silver' : myEntry?.position === 3 ? 'Bronze' : 'None',
      multiplayerSummary: summary,
    });
  }
}
