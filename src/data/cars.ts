import {
  BodyKitStyle,
  BumperStyle,
  CarCustomization,
  CarDefinition,
  CarStats,
  CarUpgrades,
  DecalStyle,
  ExhaustStyle,
  RimStyle,
  SpoilerStyle,
} from '../types/game';

export const CARS: CarDefinition[] = [
  {
    id: 'kuroda_civic_rs',
    name: 'Civic RS',
    brand: 'Kuroda',
    category: 'Beginner Street',
    price: 0,
    unlockRep: 0,
    description: 'Nimble front-wheel street hatchback built for tight city corners and reliable entry-level tuning.',
    engineProfile: 'I4_TURBO',
    defaultPaint: '#E11D48',
    baseStats: {
      maxSpeed: 54,
      acceleration: 56,
      handling: 68,
      braking: 64,
      nitroCapacity: 55,
      durability: 68,
    },
    chassis: {
      length: 74,
      width: 35,
      hoodRatio: 0.28,
      cabinOffset: -2,
      noseTaper: 0.16,
      tailTaper: 0.06,
      headlightStyle: 'hatch',
      ventStyle: 'none',
    },
  },
  {
    id: 'veloce_hatch_gt',
    name: 'Hatch GT',
    brand: 'Veloce',
    category: 'Beginner Street',
    price: 6500,
    unlockRep: 150,
    description: 'European hot hatch with crisp turn-in response and punchy mid-range turbo boost.',
    engineProfile: 'I4_TURBO',
    defaultPaint: '#2563EB',
    baseStats: {
      maxSpeed: 60,
      acceleration: 62,
      handling: 74,
      braking: 70,
      nitroCapacity: 60,
      durability: 65,
    },
    chassis: {
      length: 75,
      width: 36,
      hoodRatio: 0.3,
      cabinOffset: -3,
      noseTaper: 0.18,
      tailTaper: 0.07,
      headlightStyle: 'hatch',
      ventStyle: 'twin_vents',
    },
  },
  {
    id: 'aether_silvia_s15',
    name: 'Silvia S15',
    brand: 'Aether',
    category: 'Sports',
    price: 14500,
    unlockRep: 400,
    description: 'Balanced rear-wheel drift coupe engineered for long sideways slides and clean apex exits.',
    engineProfile: 'I4_TURBO',
    defaultPaint: '#F59E0B',
    baseStats: {
      maxSpeed: 68,
      acceleration: 68,
      handling: 78,
      braking: 72,
      nitroCapacity: 68,
      durability: 64,
    },
    chassis: {
      length: 80,
      width: 37,
      hoodRatio: 0.34,
      cabinOffset: -5,
      noseTaper: 0.22,
      tailTaper: 0.14,
      headlightStyle: 'coupe',
      ventStyle: 'twin_vents',
    },
  },
  {
    id: 'nihon_rx_apex',
    name: 'RX-Apex',
    brand: 'Nihon',
    category: 'Sports',
    price: 21000,
    unlockRep: 750,
    description: 'Featherweight twin-rotor icon screaming to 9,000 RPM with razor-sharp mountain switchback agility.',
    engineProfile: 'ROTARY',
    defaultPaint: '#10B981',
    baseStats: {
      maxSpeed: 73,
      acceleration: 74,
      handling: 84,
      braking: 77,
      nitroCapacity: 72,
      durability: 58,
    },
    chassis: {
      length: 79,
      width: 38,
      hoodRatio: 0.35,
      cabinOffset: -6,
      noseTaper: 0.25,
      tailTaper: 0.15,
      headlightStyle: 'coupe',
      ventStyle: 'naca',
    },
  },
  {
    id: 'ironclad_mustang_v8',
    name: 'Mustang V8',
    brand: 'Ironclad',
    category: 'Muscle',
    price: 26500,
    unlockRep: 1100,
    description: 'Supercharged V8 brute built for straight-line highway dominance and heavy fender-to-fender battles.',
    engineProfile: 'V8_MUSCLE',
    defaultPaint: '#DC2626',
    baseStats: {
      maxSpeed: 79,
      acceleration: 80,
      handling: 62,
      braking: 65,
      nitroCapacity: 76,
      durability: 88,
    },
    chassis: {
      length: 84,
      width: 40,
      hoodRatio: 0.37,
      cabinOffset: -7,
      noseTaper: 0.12,
      tailTaper: 0.08,
      headlightStyle: 'muscle',
      ventStyle: 'hood_scoop',
    },
  },
  {
    id: 'dominion_charger_rt',
    name: 'Charger RT',
    brand: 'Dominion',
    category: 'Muscle',
    price: 34000,
    unlockRep: 1600,
    description: 'Armored street brawler with monstrous low-end torque and unmatched collision durability.',
    engineProfile: 'V8_MUSCLE',
    defaultPaint: '#1F2937',
    baseStats: {
      maxSpeed: 82,
      acceleration: 83,
      handling: 64,
      braking: 68,
      nitroCapacity: 80,
      durability: 94,
    },
    chassis: {
      length: 86,
      width: 41,
      hoodRatio: 0.36,
      cabinOffset: -6,
      noseTaper: 0.1,
      tailTaper: 0.06,
      headlightStyle: 'muscle',
      ventStyle: 'hood_scoop',
    },
  },
  {
    id: 'phantom_supra_mkx',
    name: 'Supra MK-X',
    brand: 'Phantom',
    category: 'Modified',
    price: 46000,
    unlockRep: 2200,
    description: 'Full underground time-attack build with oversized twin turbos and high-downforce widebody aero.',
    engineProfile: 'I4_TURBO',
    defaultPaint: '#F97316',
    baseStats: {
      maxSpeed: 87,
      acceleration: 86,
      handling: 83,
      braking: 82,
      nitroCapacity: 88,
      durability: 74,
    },
    chassis: {
      length: 82,
      width: 40,
      hoodRatio: 0.35,
      cabinOffset: -6,
      noseTaper: 0.24,
      tailTaper: 0.14,
      headlightStyle: 'coupe',
      ventStyle: 'twin_vents',
    },
  },
  {
    id: 'valhalla_gtr',
    name: 'GT-R Spec-V',
    brand: 'Valhalla',
    category: 'Supercar',
    price: 68000,
    unlockRep: 3000,
    description: 'All-wheel-drive launch rocket combining supercar top speed with relentless cornering traction.',
    engineProfile: 'V10_EXOTIC',
    defaultPaint: '#E5E7EB',
    baseStats: {
      maxSpeed: 91,
      acceleration: 92,
      handling: 88,
      braking: 89,
      nitroCapacity: 84,
      durability: 78,
    },
    chassis: {
      length: 83,
      width: 41,
      hoodRatio: 0.33,
      cabinOffset: -4,
      noseTaper: 0.22,
      tailTaper: 0.12,
      headlightStyle: 'wedge',
      ventStyle: 'naca',
    },
  },
  {
    id: 'sovereign_huracan_evo',
    name: 'Huracan EVO',
    brand: 'Sovereign',
    category: 'Exotic',
    price: 96000,
    unlockRep: 4200,
    description: 'Mid-engine V10 razor sculpted for pure aerodynamic velocity and hair-trigger steering precision.',
    engineProfile: 'V10_EXOTIC',
    defaultPaint: '#EAB308',
    baseStats: {
      maxSpeed: 95,
      acceleration: 94,
      handling: 93,
      braking: 92,
      nitroCapacity: 86,
      durability: 68,
    },
    chassis: {
      length: 84,
      width: 42,
      hoodRatio: 0.29,
      cabinOffset: 3,
      noseTaper: 0.32,
      tailTaper: 0.14,
      headlightStyle: 'wedge',
      ventStyle: 'naca',
    },
  },
  {
    id: 'crown_apex_hyper1',
    name: 'Apex Hyper-1',
    brand: 'Crown',
    category: 'Legendary',
    price: 150000,
    unlockRep: 6000,
    description: 'Mythical underground carbon hypercar reserved only for contenders to the Street King throne.',
    engineProfile: 'HYPER_TT',
    defaultPaint: '#18181B',
    baseStats: {
      maxSpeed: 99,
      acceleration: 98,
      handling: 97,
      braking: 96,
      nitroCapacity: 95,
      durability: 82,
    },
    chassis: {
      length: 87,
      width: 43,
      hoodRatio: 0.28,
      cabinOffset: 4,
      noseTaper: 0.35,
      tailTaper: 0.18,
      headlightStyle: 'hyper',
      ventStyle: 'naca',
    },
  },
];

export const DEFAULT_UPGRADES: CarUpgrades = {
  engine: 0,
  turbo: 0,
  tires: 0,
  suspension: 0,
  brakes: 0,
  transmission: 0,
  nitro: 0,
};

export function createDefaultCustomization(car: CarDefinition): CarCustomization {
  return {
    paintColor: car.defaultPaint,
    paintFinish: 'metallic',
    rimStyle: 'five_spoke',
    rimColor: '#D1D5DB',
    spoiler: car.category === 'Supercar' || car.category === 'Exotic' || car.category === 'Legendary' ? 'gt_wing' : 'none',
    bodyKit: 'stock',
    bumper: 'stock',
    neonColor: null,
    windowTint: 0.55,
    decal: 'none',
    decalColor: '#FFFFFF',
    exhaust: car.category === 'Muscle' || car.category === 'Supercar' ? 'dual_chrome' : 'single',
  };
}

export function computeEffectiveStats(car: CarDefinition, upgrades: CarUpgrades): CarStats {
  const clamp = (v: number) => Math.min(115, Math.round(v));
  return {
    maxSpeed: clamp(car.baseStats.maxSpeed + upgrades.engine * 2.4 + upgrades.transmission * 1.4 + upgrades.turbo * 1.0),
    acceleration: clamp(car.baseStats.acceleration + upgrades.turbo * 2.6 + upgrades.engine * 1.6 + upgrades.transmission * 1.4),
    handling: clamp(car.baseStats.handling + upgrades.tires * 2.4 + upgrades.suspension * 2.2),
    braking: clamp(car.baseStats.braking + upgrades.brakes * 3.4 + upgrades.tires * 1.2),
    nitroCapacity: clamp(car.baseStats.nitroCapacity + upgrades.nitro * 4.2),
    durability: clamp(car.baseStats.durability + upgrades.suspension * 1.5),
  };
}

export interface UpgradeCategoryMeta {
  key: keyof CarUpgrades;
  label: string;
  description: string;
  effectText: string;
  baseCost: number;
}

export const UPGRADE_CATEGORIES: UpgradeCategoryMeta[] = [
  {
    key: 'engine',
    label: 'Engine Block',
    description: 'Forged pistons, ported heads, and high-lift cams for raw top-end horsepower.',
    effectText: '+Max Speed, +Acceleration',
    baseCost: 850,
  },
  {
    key: 'turbo',
    label: 'Turbocharger',
    description: 'Ball-bearing twin-scroll boost system for explosive corner-exit punch.',
    effectText: '+Acceleration, +Max Speed',
    baseCost: 900,
  },
  {
    key: 'tires',
    label: 'Racing Tires',
    description: 'Soft-compound semi-slicks delivering higher lateral grip and shorter stops.',
    effectText: '+Handling, +Braking',
    baseCost: 700,
  },
  {
    key: 'suspension',
    label: 'Coilover Suspension',
    description: 'Adjustable dampers and sway bars to stabilize weight transfer in drifts.',
    effectText: '+Handling, +Durability',
    baseCost: 750,
  },
  {
    key: 'brakes',
    label: 'Carbon Brakes',
    description: 'Slotted rotors and six-piston calipers for late braking into hairpins.',
    effectText: '+Braking',
    baseCost: 650,
  },
  {
    key: 'transmission',
    label: 'Sequential Gearbox',
    description: 'Close-ratio dog-ring transmission eliminating shift lag.',
    effectText: '+Max Speed, +Acceleration',
    baseCost: 800,
  },
  {
    key: 'nitro',
    label: 'Nitro System',
    description: 'Dual-stage N2O bottles with high-flow solenoids for longer boost.',
    effectText: '+Nitro Capacity',
    baseCost: 750,
  },
];

export function getUpgradeCost(baseCost: number, currentLevel: number, carPrice: number): number {
  const carTierMult = 1 + Math.min(1.6, carPrice / 75000);
  return Math.round(baseCost * Math.pow(1.55, currentLevel) * carTierMult / 50) * 50;
}

export const PAINT_PALETTE: { name: string; hex: string }[] = [
  { name: 'Crimson Fury', hex: '#E11D48' },
  { name: 'Signal Amber', hex: '#F59E0B' },
  { name: 'Cobalt Track', hex: '#2563EB' },
  { name: 'Emerald Apex', hex: '#10B981' },
  { name: 'Papaya Orange', hex: '#F97316' },
  { name: 'Obsidian Black', hex: '#18181B' },
  { name: 'Gunmetal Grey', hex: '#4B5563' },
  { name: 'Championship White', hex: '#F3F4F6' },
  { name: 'Solar Yellow', hex: '#EAB308' },
  { name: 'Midnight Violet', hex: '#7C3AED' },
  { name: 'Glacier Silver', hex: '#94A3B8' },
  { name: 'British Racing', hex: '#065F46' },
];

export const RIM_OPTIONS: { id: RimStyle; label: string; price: number }[] = [
  { id: 'five_spoke', label: 'Street 5-Spoke', price: 0 },
  { id: 'deep_mesh', label: 'Deep Dish Mesh', price: 650 },
  { id: 'carbon_aero', label: 'Carbon Aero', price: 1100 },
  { id: 'gold_forged', label: 'Forged Monoblock', price: 1450 },
  { id: 'turbofan', label: 'Track Turbofan', price: 1800 },
];

export const SPOILER_OPTIONS: { id: SpoilerStyle; label: string; price: number }[] = [
  { id: 'none', label: 'Clean Deck', price: 0 },
  { id: 'street_lip', label: 'Carbon Lip', price: 550 },
  { id: 'drag_ducktail', label: 'Drag Ducktail', price: 950 },
  { id: 'gt_wing', label: 'GT Carbon Wing', price: 1600 },
];

export const BODYKIT_OPTIONS: { id: BodyKitStyle; label: string; price: number }[] = [
  { id: 'stock', label: 'Factory Body', price: 0 },
  { id: 'street_aero', label: 'Street Aero Skirt', price: 1200 },
  { id: 'widebody', label: 'Riveted Widebody', price: 2400 },
  { id: 'gt_endurance', label: 'GT3 Endurance', price: 3600 },
];

export const BUMPER_OPTIONS: { id: BumperStyle; label: string; price: number }[] = [
  { id: 'stock', label: 'Stock Valance', price: 0 },
  { id: 'splitter', label: 'Front Splitter', price: 750 },
  { id: 'canards', label: 'Carbon Canards', price: 1250 },
];

export const NEON_OPTIONS: { id: string; label: string; color: string | null; price: number }[] = [
  { id: 'none', label: 'Off', color: null, price: 0 },
  { id: 'amber', label: 'Amber Gold', color: '#F59E0B', price: 500 },
  { id: 'ice', label: 'Ice Blue', color: '#38BDF8', price: 500 },
  { id: 'crimson', label: 'Crimson Red', color: '#EF4444', price: 500 },
  { id: 'emerald', label: 'Emerald', color: '#10B981', price: 500 },
  { id: 'violet', label: 'Ultraviolet', color: '#A855F7', price: 650 },
];

export const DECAL_OPTIONS: { id: DecalStyle; label: string; price: number }[] = [
  { id: 'none', label: 'Clean Paint', price: 0 },
  { id: 'twin_stripes', label: 'Twin Racing Stripes', price: 450 },
  { id: 'side_slash', label: 'Side Livery Slash', price: 650 },
  { id: 'number_plate', label: 'Track Number Plate', price: 550 },
  { id: 'carbon_hood', label: 'Exposed Carbon Hood', price: 850 },
];

export const EXHAUST_OPTIONS: { id: ExhaustStyle; label: string; price: number }[] = [
  { id: 'single', label: 'Single Street Tip', price: 0 },
  { id: 'dual_chrome', label: 'Dual Chrome', price: 450 },
  { id: 'center_twin', label: 'Center Twin Pipe', price: 750 },
  { id: 'quad_titanium', label: 'Quad Titanium', price: 1150 },
];
