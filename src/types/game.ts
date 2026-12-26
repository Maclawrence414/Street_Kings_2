export type VehicleCategory =
  | 'Beginner Street'
  | 'Sports'
  | 'Muscle'
  | 'Supercar'
  | 'Exotic'
  | 'Modified'
  | 'Legendary';

export type VehicleRarity = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Exotic' | 'Legendary';

export type EngineSoundProfile = 'I4_TURBO' | 'ROTARY' | 'V8_MUSCLE' | 'V10_EXOTIC' | 'HYPER_TT';

export type RimStyle = 'five_spoke' | 'deep_mesh' | 'carbon_aero' | 'gold_forged' | 'turbofan';
export type SpoilerStyle = 'none' | 'street_lip' | 'gt_wing' | 'drag_ducktail';
export type BodyKitStyle = 'stock' | 'street_aero' | 'widebody' | 'gt_endurance';
export type BumperStyle = 'stock' | 'splitter' | 'canards';
export type PaintFinishStyle = 'metallic' | 'matte' | 'pearl' | 'carbon' | 'gradient' | 'two_tone';
export type DecalStyle =
  | 'none'
  | 'twin_stripes'
  | 'side_slash'
  | 'number_plate'
  | 'carbon_hood'
  | 'flames'
  | 'geometric'
  | 'camo'
  | 'kanji_drift'
  | 'apex_gt';
export type ExhaustStyle = 'single' | 'dual_chrome' | 'quad_titanium' | 'center_twin';
export type CarBodyStyle =
  | 'hot_hatch'
  | 'euro_hatch'
  | 'drift_coupe'
  | 'rotary_fd'
  | 'muscle_fastback'
  | 'muscle_sedan'
  | 'time_attack'
  | 'awd_supercar'
  | 'mid_exotic'
  | 'hyper_proto';

export interface CarStats {
  maxSpeed: number; // 0-100 scale (maps to px/s & km/h)
  acceleration: number; // 0-100
  handling: number; // 0-100
  braking: number; // 0-100
  nitroCapacity: number; // 0-100
  durability: number; // 0-100
}

export interface CarUpgrades {
  engine: number; // 0..5
  turbo: number; // 0..5
  tires: number; // 0..5
  suspension: number; // 0..5
  brakes: number; // 0..5
  transmission: number; // 0..5
  nitro: number; // 0..5
}

export interface CarCustomization {
  paintColor: string;
  secondaryColor?: string;
  paintFinish: PaintFinishStyle;
  rimStyle: RimStyle;
  rimColor: string;
  spoiler: SpoilerStyle;
  bodyKit: BodyKitStyle;
  bumper: BumperStyle;
  neonColor: string | null;
  windowTint: number; // 0.25 (clear) to 0.92 (limo)
  decal: DecalStyle;
  decalColor: string;
  exhaust: ExhaustStyle;
}

export interface CarChassisVisual {
  bodyStyle: CarBodyStyle;
  length: number; // ~76-88
  width: number; // ~36-44
  hoodRatio: number; // 0.28-0.38
  cabinOffset: number;
  noseTaper: number; // 0.1-0.35
  tailTaper: number; // 0.05-0.25
  headlightStyle: 'hatch' | 'coupe' | 'muscle' | 'wedge' | 'hyper';
  ventStyle: 'none' | 'hood_scoop' | 'twin_vents' | 'naca';
}

export interface CarDefinition {
  id: string;
  name: string;
  brand: string;
  category: VehicleCategory;
  rarity: VehicleRarity;
  price: number;
  unlockRep: number;
  description: string;
  engineProfile: EngineSoundProfile;
  defaultPaint: string;
  baseStats: CarStats;
  chassis: CarChassisVisual;
}

export interface OwnedCarState {
  carId: string;
  upgrades: CarUpgrades;
  customization: CarCustomization;
}

export type GameModeId =
  | 'career'
  | 'quick_race'
  | 'time_trial'
  | 'rival_battle'
  | 'championship'
  | 'elimination'
  | 'drift_challenge'
  | 'traffic_challenge';

export type EnvironmentId =
  | 'downtown'
  | 'industrial'
  | 'highway'
  | 'tunnel'
  | 'coastal'
  | 'suburban'
  | 'mountain'
  | 'nightlife';

export type RoadCondition = 'dry' | 'wet' | 'gravel_edge' | 'tunnel_smooth';

export type SectionType = 'normal' | 'highway' | 'bridge' | 'tunnel' | 'narrow';

export type CityTheme =
  | 'london'
  | 'new_york'
  | 'detroit'
  | 'dubai'
  | 'los_angeles'
  | 'hakone'
  | 'shuto_tunnel'
  | 'tokyo';

export type WeatherKind = 'clear' | 'mist' | 'rain' | 'heat';

export interface TrackWaypoint {
  x: number;
  y: number;
  widthScale?: number;
  sectionType?: SectionType;
}

export interface EnvironmentDefinition {
  id: EnvironmentId;
  name: string;
  city: string;
  cityTheme: CityTheme;
  weather: WeatherKind;
  subtitle: string;
  description: string;
  roadCondition: RoadCondition;
  gripMultiplier: number;
  roadWidth: number;
  lanes: number;
  trafficDensity: number; // 0 to 1
  isNight: boolean;
  ambientLight: number; // 0.15 (dark) to 1.0 (day)
  fogAlpha: number;
  asphaltColor: string;
  asphaltStripeColor: string;
  shoulderColor: string;
  groundColor: string;
  curbPrimary: string;
  curbSecondary: string;
  accentGlow: string;
  defaultLaps: number;
  bronzeTimeSec: number;
  silverTimeSec: number;
  goldTimeSec: number;
  driftTarget: number;
  unlockRep: number;
  waypoints: TrackWaypoint[];
}

export type RivalStyle = 'aggressive' | 'precision' | 'drift_master' | 'heavy_blocker' | 'speed_demon' | 'champion';

export interface RivalDefinition {
  id: string;
  name: string;
  nickname: string;
  tier: number;
  title: string;
  districtId: EnvironmentId;
  carId: string;
  carColor: string;
  carNeon: string | null;
  carCustom?: Partial<CarCustomization>;
  style: RivalStyle;
  drivingTraits: string;
  record: string;
  difficultyStars: number;
  difficulty: number; // 0.78 to 1.04
  unlockRep: number;
  rewardCash: number;
  rewardRep: number;
  bio: string;
  history: string;
  quote: string;
  portraitUrl: string;
}

export interface CareerEvent {
  id: string;
  chapter: number;
  title: string;
  subtitle: string;
  mode: GameModeId;
  environmentId: EnvironmentId;
  laps: number;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert' | 'Rookie' | 'Pro' | 'Elite' | 'King';
  requiredRep: number;
  rewardCash: number;
  rewardRep: number;
  rivalId?: string;
  description: string;
}

export interface ChampionshipDefinition {
  id: string;
  name: string;
  trophyName: string;
  tier: 'Amateur' | 'Underground' | 'Grand Prix' | 'Street King';
  requiredRep: number;
  entryFee: number;
  rewardCash: number;
  rewardRep: number;
  events: { environmentId: EnvironmentId; laps: number }[];
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert' | 'Rookie' | 'Pro' | 'Elite' | 'King';
}

export type MusicCategory = 'all' | 'pop' | 'rock';
export type MusicRepeatMode = 'all' | 'one' | 'off';
export type GameAudioSection =
  | 'hub'
  | 'showroom'
  | 'garage'
  | 'career'
  | 'rival'
  | 'championship'
  | 'race'
  | 'victory';

export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high' | 'ultra';

export interface GameSettings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  musicEnabled: boolean;
  musicCategory: MusicCategory;
  musicShuffle: boolean;
  musicRepeat: MusicRepeatMode;
  touchControls: 'auto' | 'always' | 'off';
  particleQuality: 'high' | 'medium' | 'low';
  graphicsQuality?: GraphicsQuality;
  targetFps?: 0 | 30 | 60 | 120;
  showFpsCounter?: boolean;
  showSpeedLines: boolean;
  cameraShake: boolean;
  minimapVisible: boolean;
  tutorialCompleted?: boolean;
}

export interface PlayerStats {
  racesPlayed: number;
  racesWon: number;
  rivalsDefeated: number;
  totalDistanceKm: number;
  highestSpeedKmh: number;
  totalDriftPoints: number;
  nearMisses: number;
  takedowns: number;
  totalCashEarned: number;
}

export type DriverRarity = 'Starter' | 'Street' | 'Pro' | 'Elite' | 'Legendary';

export type DriverOutfitStyle =
  | 'street_bomber'
  | 'pro_race_suit'
  | 'hoodie_tech'
  | 'leather_moto'
  | 'cyber_carbon'
  | 'varsity_luxe'
  | 'tactical_shell'
  | 'track_windbreaker';

export type DriverPantsStyle = 'cargo_street' | 'slim_denim' | 'race_trousers' | 'track_joggers';
export type DriverShoeStyle = 'street_sneakers' | 'high_tops' | 'racing_boots' | 'carbon_kicks';
export type DriverHairStyle =
  | 'undercut'
  | 'spiky'
  | 'slick_back'
  | 'ponytail'
  | 'long_flow'
  | 'buzz'
  | 'braids'
  | 'mohawk'
  | 'side_part';
export type DriverHeadgearStyle = 'none' | 'street_cap' | 'backwards_cap' | 'knit_beanie' | 'visor_helmet' | 'cyber_helmet';
export type DriverEyewearStyle = 'none' | 'aviators' | 'sport_shades' | 'tech_goggles' | 'neon_visor';
export type DriverJewelryStyle = 'none' | 'gold_watch' | 'chrono_watch' | 'gold_chain' | 'watch_and_chain' | 'silver_cuban';
export type DriverAccessoryStyle =
  | 'none'
  | 'aviators'
  | 'visor_helmet'
  | 'racing_gloves'
  | 'street_cap'
  | 'tech_goggles';

export interface DriverPhysique {
  shoulderScale: number; // 0.9 to 1.15
  heightScale: number; // 0.95 to 1.05
  jawShape: 'sharp' | 'oval' | 'square';
  facialHair?: 'none' | 'stubble' | 'goatee';
  scar?: boolean;
  stance: 'focused' | 'relaxed' | 'aggressive' | 'poised';
}

export interface DriverPerks {
  speedBonusPct: number;
  accelBonusPct: number;
  handlingBonusPct: number;
  brakingBonusPct: number;
  driftBonusPct: number;
  nitroRechargePct: number;
  nitroDurationPct: number;
}

export interface DriverCustomization {
  outfitId: DriverOutfitStyle;
  outfitColor: string;
  pantsId: DriverPantsStyle;
  pantsColor: string;
  shoeId: DriverShoeStyle;
  shoeColor: string;
  hairId: DriverHairStyle;
  hairColor: string;
  skinTone: string;
  headgearId: DriverHeadgearStyle;
  eyewearId: DriverEyewearStyle;
  jewelryId: DriverJewelryStyle;
  glovesOn: boolean;
  accessoryId?: DriverAccessoryStyle;
}

export interface DriverBuild {
  id: string;
  name: string;
  title: string;
  rarity: DriverRarity;
  unlockRep: number;
  price: number;
  specialty: string;
  personality: string;
  bio: string;
  physique: DriverPhysique;
  perks: DriverPerks;
  defaultCosmetics: DriverCustomization;
}

export type AvatarCategory =
  | 'Street Legends'
  | 'Professional Racers'
  | 'Underground Racers'
  | 'Futuristic Drivers'
  | 'Elite Racers'
  | 'Rare Avatars'
  | 'Legendary Avatars';

export type AvatarRarity = 'Common' | 'Uncommon' | 'Rare' | 'Elite' | 'Legendary';

export interface PlayerSaveData {
  cash: number;
  reputation: number;
  xp: number;
  level: number;
  avatarId?: string;
  nickname?: string;
  lastNicknameChangeAt?: number;
  activeCarId: string;
  ownedCars: Record<string, OwnedCarState>;
  activeDriverId: string;
  unlockedDrivers: string[];
  driverCustomization: DriverCustomization;
  defeatedRivals: string[];
  completedCareerEvents: string[];
  wonChampionships: string[];
  bestLapTimes: Record<string, number>;
  bestDriftScores: Record<string, number>;
  unlockedCosmetics: string[];
  stats: PlayerStats;
  settings: GameSettings;
}

export type TutorialStepId =
  | 'accelerate'
  | 'steer'
  | 'brake'
  | 'reverse'
  | 'drift'
  | 'nitro'
  | 'overtake'
  | 'finish';

export interface TutorialSnapshot {
  active: boolean;
  practiceMode: boolean;
  stepIndex: number;
  totalSteps: number;
  stepId: TutorialStepId;
  completedSteps: TutorialStepId[];
  stepProgress: number; // 0..1
  allComplete: boolean;
}

export interface RaceConfig {
  mode: GameModeId;
  environmentId: EnvironmentId;
  laps: number;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert' | 'Rookie' | 'Pro' | 'Elite' | 'King';
  careerEventId?: string;
  rivalId?: string;
  championshipId?: string;
  championshipRoundIndex?: number;
  championshipStandings?: Record<string, number>;
  tutorial?: {
    active: boolean;
    practiceMode?: boolean;
  };
  multiplayer?: {
    roomId: string;
    mode: MultiplayerModeId;
    localUid: string;
    participants: MultiplayerParticipant[];
    raceStartTimeMs: number;
    nitroAllowed: boolean;
    collisionsEnabled: boolean;
  };
}

export interface RaceResult {
  finished: boolean;
  won: boolean;
  position: number;
  totalRacers: number;
  totalTimeSec: number;
  bestLapSec: number | null;
  driftScore: number;
  nearMisses: number;
  overtakes: number;
  topSpeedKmh: number;
  cashEarned: number;
  repEarned: number;
  xpEarned: number;
  bonusReasons: { label: string; amount: number }[];
  eliminated?: boolean;
  medal?: 'Gold' | 'Silver' | 'Bronze' | 'None';
  championshipComplete?: boolean;
  championshipRank?: number;
  trophyAwarded?: string;
  multiplayerSummary?: MultiplayerRaceSummary;
}

export type MultiplayerModeId =
  | 'quick_match'
  | 'private_room'
  | 'public_room'
  | 'friend_race'
  | 'ranked'
  | 'custom';

export type RoomVisibility = 'public' | 'private';
export type RoomStatus = 'waiting' | 'countdown' | 'racing' | 'finished';

export interface MultiplayerStats {
  racesPlayed: number;
  wins: number;
  losses: number;
  podiums: number;
  rankedPoints: number;
  rankTitle: string;
  championshipsWon: number;
  bestFinishStreak: number;
  currentStreak: number;
}

export interface MultiplayerParticipant {
  uid: string;
  username: string;
  avatarId?: string;
  avatarUrl?: string;
  carId: string;
  carCustom: CarCustomization;
  upgrades: CarUpgrades;
  driverId: string;
  driverCustomization: DriverCustomization;
  rankTitle: string;
  racingPoints: number;
  ready: boolean;
  connected: boolean;
  isHost: boolean;
  gridSlot: number;
  pingMs: number;
}

export interface MultiplayerRoomSettings {
  name: string;
  mode: MultiplayerModeId;
  visibility: RoomVisibility;
  environmentId: EnvironmentId;
  laps: number;
  maxPlayers: number;
  nitroAllowed: boolean;
  collisionsEnabled: boolean;
}

export interface MultiplayerRoomState {
  roomId: string;
  code: string;
  hostId: string;
  status: RoomStatus;
  settings: MultiplayerRoomSettings;
  participants: MultiplayerParticipant[];
  invitedUids: string[];
  raceStartTimeMs?: number;
  createdAtMs: number;
}

export interface PublicRoomListing extends MultiplayerRoomState {
  hostName?: string;
  playerCount?: number;
  availableSlots?: number;
  isFull?: boolean;
  isJoinable?: boolean;
}

export interface MultiplayerRacerSync {
  uid: string;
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
  position: number;
  topSpeedKmh: number;
  serverTimeMs: number;
}

export interface MultiplayerFinishEntry {
  uid: string;
  username: string;
  avatarId?: string;
  carId: string;
  position: number;
  finishTimeMs: number | null;
  dnf: boolean;
  topSpeedKmh: number;
  cashEarned: number;
  repEarned: number;
  xpEarned: number;
  pointsDelta: number;
  newPoints: number;
  newRankTitle: string;
  unlockedAchievements: string[];
  unlockedCosmetic?: string;
}

export interface MultiplayerRaceSummary {
  raceId: string;
  roomId: string;
  mode: MultiplayerModeId;
  environmentId: EnvironmentId;
  laps: number;
  winnerId: string;
  results: MultiplayerFinishEntry[];
  serverSignature: string;
  finishedAtMs: number;
}

export interface PublicProfileData {
  uid: string;
  isPublic: true;
  username: string;
  usernameLower: string;
  avatarId?: string;
  avatarUrl?: string;
  activeCarId: string;
  activeCarName: string;
  carCustom: CarCustomization;
  activeDriverId: string;
  driverCustomization: DriverCustomization;
  favoriteVehicle: string;
  rankTitle: string;
  racingPoints: number;
  wins: number;
  losses: number;
  totalRaces: number;
  championshipsWon: number;
  achievements: string[];
  level: number;
  reputation: number;
  isOnline: boolean;
  currentRoomId?: string;
}

export interface FriendRecord {
  id: string;
  userIds: string[];
  requesterId: string;
  recipientId: string;
  requesterName?: string;
  recipientName?: string;
  requesterAvatarId?: string;
  recipientAvatarId?: string;
  status: 'pending' | 'accepted';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LeaderboardPeriod = 'daily' | 'weekly' | 'all_time';

export interface LeaderboardRecord {
  entryId: string;
  uid: string;
  isPublic: true;
  period: LeaderboardPeriod;
  periodKey: string;
  username: string;
  avatarId?: string;
  avatarUrl?: string;
  activeCarId: string;
  rankTitle: string;
  racingPoints: number;
  wins: number;
  losses: number;
  totalRaces: number;
  championshipsWon: number;
  winRate: number;
}

export interface RoomInviteNotice {
  inviteId: string;
  roomId: string;
  roomCode: string;
  roomName: string;
  mode: MultiplayerModeId;
  environmentId: EnvironmentId;
  fromUid: string;
  fromName: string;
  sentAtMs: number;
}

