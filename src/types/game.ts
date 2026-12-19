export type VehicleCategory =
  | 'Beginner Street'
  | 'Sports'
  | 'Muscle'
  | 'Supercar'
  | 'Exotic'
  | 'Modified'
  | 'Legendary';

export type EngineSoundProfile = 'I4_TURBO' | 'ROTARY' | 'V8_MUSCLE' | 'V10_EXOTIC' | 'HYPER_TT';

export type RimStyle = 'five_spoke' | 'deep_mesh' | 'carbon_aero' | 'gold_forged' | 'turbofan';
export type SpoilerStyle = 'none' | 'street_lip' | 'gt_wing' | 'drag_ducktail';
export type BodyKitStyle = 'stock' | 'street_aero' | 'widebody' | 'gt_endurance';
export type BumperStyle = 'stock' | 'splitter' | 'canards';
export type DecalStyle = 'none' | 'twin_stripes' | 'side_slash' | 'number_plate' | 'carbon_hood';
export type ExhaustStyle = 'single' | 'dual_chrome' | 'quad_titanium' | 'center_twin';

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
  paintFinish: 'metallic' | 'matte' | 'pearl';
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
  style: RivalStyle;
  difficulty: number; // 0.78 to 1.04
  unlockRep: number;
  rewardCash: number;
  rewardRep: number;
  bio: string;
  quote: string;
  portraitUrl?: string;
}

export interface CareerEvent {
  id: string;
  chapter: number;
  title: string;
  subtitle: string;
  mode: GameModeId;
  environmentId: EnvironmentId;
  laps: number;
  difficulty: 'Rookie' | 'Pro' | 'Elite' | 'King';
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
  difficulty: 'Rookie' | 'Pro' | 'Elite' | 'King';
}

export interface GameSettings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  touchControls: 'auto' | 'always' | 'off';
  particleQuality: 'high' | 'medium' | 'low';
  showSpeedLines: boolean;
  cameraShake: boolean;
  minimapVisible: boolean;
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

export interface PlayerSaveData {
  cash: number;
  reputation: number;
  xp: number;
  level: number;
  activeCarId: string;
  ownedCars: Record<string, OwnedCarState>;
  defeatedRivals: string[];
  completedCareerEvents: string[];
  wonChampionships: string[];
  bestLapTimes: Record<string, number>;
  bestDriftScores: Record<string, number>;
  unlockedCosmetics: string[];
  stats: PlayerStats;
  settings: GameSettings;
}

export interface RaceConfig {
  mode: GameModeId;
  environmentId: EnvironmentId;
  laps: number;
  difficulty: 'Rookie' | 'Pro' | 'Elite' | 'King';
  careerEventId?: string;
  rivalId?: string;
  championshipId?: string;
  championshipRoundIndex?: number;
  championshipStandings?: Record<string, number>;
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
}
