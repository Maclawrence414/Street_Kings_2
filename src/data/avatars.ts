import { AvatarCategory, AvatarRarity, MultiplayerStats, PlayerSaveData } from '../types/game';

export type AvatarBackdropStyle =
  | 'city_skyline'
  | 'checkered'
  | 'rain_neon'
  | 'carbon_weave'
  | 'flame_arc'
  | 'cyber_grid'
  | 'sunburst_gold'
  | 'highway_trails'
  | 'touge_mist'
  | 'tunnel_rings'
  | 'smoke_plume'
  | 'holo_prism';

export type AvatarFaceShape = 'sharp' | 'oval' | 'square' | 'anime' | 'strong' | 'slender';
export type AvatarHairStyle =
  | 'none'
  | 'undercut'
  | 'spiky_anime'
  | 'slick_back'
  | 'ponytail'
  | 'bob_cut'
  | 'dreads'
  | 'mohawk'
  | 'long_flow'
  | 'buzz'
  | 'twin_tails'
  | 'pompadour'
  | 'curly_fade'
  | 'side_swept';

export type AvatarHeadwear =
  | 'none'
  | 'cap_forward'
  | 'cap_back'
  | 'beanie'
  | 'bandana'
  | 'helmet_full'
  | 'helmet_rally'
  | 'helmet_cyber'
  | 'helmet_retro'
  | 'helmet_carbon'
  | 'hood_up';

export type AvatarMask =
  | 'none'
  | 'balaclava'
  | 'oni_half'
  | 'respirator'
  | 'street_bandana'
  | 'cyber_jaw'
  | 'gaiter';

export type AvatarEyewear =
  | 'none'
  | 'aviators'
  | 'wrap_shades'
  | 'neon_visor'
  | 'round_tint'
  | 'pit_goggles'
  | 'laser_lens'
  | 'cyber_monocle';

export type AvatarOutfitCollar =
  | 'bomber'
  | 'fia_suit'
  | 'hoodie'
  | 'moto_leather'
  | 'cyber_shell'
  | 'fur_collar'
  | 'trench'
  | 'varsity'
  | 'vest_tactical';

export type AvatarMark = 'none' | 'scar_eye' | 'scar_cheek' | 'war_paint' | 'tattoo_neck' | 'stubble' | 'goatee' | 'freckles';
export type AvatarAccessory = 'none' | 'headphones' | 'chain_gold' | 'chain_silver' | 'earring' | 'radio_mic' | 'collar_pins';
export type AvatarExpression = 'confident' | 'fierce' | 'calm' | 'smirk' | 'focused' | 'intense';

export interface AvatarRecipe {
  backdrop: AvatarBackdropStyle;
  bgA: string;
  bgB: string;
  accent: string;
  skin: string;
  faceShape: AvatarFaceShape;
  expression: AvatarExpression;
  eyeColor: string;
  hair: AvatarHairStyle;
  hairColor: string;
  hairHighlight: string;
  headwear: AvatarHeadwear;
  headwearColor: string;
  mask: AvatarMask;
  maskColor: string;
  eyewear: AvatarEyewear;
  eyewearColor: string;
  collar: AvatarOutfitCollar;
  outfitColor: string;
  outfitTrim: string;
  mark: AvatarMark;
  accessory: AvatarAccessory;
  visorTint?: string;
  glowAura?: boolean;
  frameStyle?: 'clean' | 'chrome' | 'neon' | 'gold' | 'prismatic';
}

export interface AvatarUnlockRule {
  kind:
    | 'starter'
    | 'reputation'
    | 'wins'
    | 'races'
    | 'rivals'
    | 'career'
    | 'championships'
    | 'drift'
    | 'level'
    | 'mp_wins'
    | 'achievement';
  target: number | string;
  label: string;
}

export interface AvatarDefinition {
  id: string;
  name: string;
  category: AvatarCategory;
  styleTag: string;
  rarity: AvatarRarity;
  tagline: string;
  unlock: AvatarUnlockRule;
  recipe: AvatarRecipe;
}

export const AVATAR_CATEGORIES: AvatarCategory[] = [
  'Street Legends',
  'Professional Racers',
  'Underground Racers',
  'Futuristic Drivers',
  'Elite Racers',
  'Rare Avatars',
  'Legendary Avatars',
];

export const DEFAULT_AVATAR_ID = 'sl_01_kai';

const SKIN_TONES = ['#F6D4B8', '#ECC2A1', '#D9A079', '#BC8058', '#8D583B', '#683E28', '#F2CCB0', '#C68B61'];
const HAIR_COLORS: [string, string][] = [
  ['#1A1D24', '#384152'],
  ['#3B2316', '#694029'],
  ['#9A6D3A', '#D6A665'],
  ['#C9CEDA', '#FFFFFF'],
  ['#8B2635', '#E04F5F'],
  ['#1E3A5F', '#4DA1FF'],
  ['#4A2563', '#A855F7'],
  ['#1C3B2F', '#34D399'],
  ['#B85D19', '#F59E0B'],
  ['#2A1F2D', '#EC4899'],
  ['#5A4634', '#9E7D5A'],
  ['#0F172A', '#38BDF8'],
];

const BACKDROPS: AvatarBackdropStyle[] = [
  'city_skyline',
  'checkered',
  'rain_neon',
  'carbon_weave',
  'flame_arc',
  'cyber_grid',
  'sunburst_gold',
  'highway_trails',
  'touge_mist',
  'tunnel_rings',
  'smoke_plume',
  'holo_prism',
];

interface SeedSpec {
  id: string;
  name: string;
  styleTag: string;
  tagline: string;
  unlock: AvatarUnlockRule;
  rarity?: AvatarRarity;
  overrides?: Partial<AvatarRecipe>;
}

function buildAvatar(
  category: AvatarCategory,
  catIndex: number,
  seed: SeedSpec,
  defaultRarity: AvatarRarity,
  palette: [string, string, string][],
  defaults: Partial<AvatarRecipe>
): AvatarDefinition {
  const [bgA, bgB, accent] = palette[catIndex % palette.length];
  const [hairColor, hairHighlight] = HAIR_COLORS[(catIndex * 3 + seed.name.length) % HAIR_COLORS.length];
  const skin = SKIN_TONES[(catIndex * 5 + seed.id.length) % SKIN_TONES.length];
  const backdrop = defaults.backdrop || BACKDROPS[(catIndex * 2 + seed.name.length) % BACKDROPS.length];

  const faces: AvatarFaceShape[] = ['sharp', 'oval', 'square', 'anime', 'strong', 'slender'];
  const expressions: AvatarExpression[] = ['confident', 'fierce', 'calm', 'smirk', 'focused', 'intense'];
  const eyeColors = ['#38BDF8', '#F59E0B', '#34D399', '#A855F7', '#EF4444', '#60A5FA', '#E5E7EB', '#84CC16'];

  const rarity = seed.rarity || defaultRarity;
  const frameStyle =
    rarity === 'Legendary'
      ? 'gold'
      : rarity === 'Elite'
        ? 'prismatic'
        : rarity === 'Rare'
          ? 'neon'
          : rarity === 'Uncommon'
            ? 'chrome'
            : 'clean';

  const recipe: AvatarRecipe = {
    backdrop,
    bgA,
    bgB,
    accent,
    skin,
    faceShape: faces[(catIndex + seed.name.charCodeAt(0)) % faces.length],
    expression: expressions[(catIndex * 2 + seed.id.charCodeAt(0)) % expressions.length],
    eyeColor: eyeColors[(catIndex + seed.name.length) % eyeColors.length],
    hair: 'undercut',
    hairColor,
    hairHighlight,
    headwear: 'none',
    headwearColor: bgB,
    mask: 'none',
    maskColor: '#161B26',
    eyewear: 'none',
    eyewearColor: accent,
    collar: 'bomber',
    outfitColor: '#181E2A',
    outfitTrim: accent,
    mark: 'none',
    accessory: 'none',
    visorTint: accent,
    glowAura: rarity === 'Rare' || rarity === 'Elite' || rarity === 'Legendary',
    frameStyle,
    ...defaults,
    ...(seed.overrides || {}),
  };

  return {
    id: seed.id,
    name: seed.name,
    category,
    styleTag: seed.styleTag,
    rarity,
    tagline: seed.tagline,
    unlock: seed.unlock,
    recipe,
  };
}

// ---------- CATEGORY 1: STREET LEGENDS (18) ----------
const STREET_PALETTE: [string, string, string][] = [
  ['#1E293B', '#0F172A', '#F59E0B'],
  ['#2A161A', '#120A0C', '#EF4444'],
  ['#132635', '#09131B', '#38BDF8'],
  ['#1B2A22', '#0B120E', '#34D399'],
  ['#2A1E36', '#110C17', '#F472B6'],
  ['#2C2217', '#14100B', '#FB923C'],
];

const STREET_SEEDS: SeedSpec[] = [
  {
    id: 'sl_01_kai',
    name: 'Kai "Apex"',
    styleTag: 'Street Racer',
    tagline: 'Downtown regular chasing clean corner exits.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { hair: 'undercut', collar: 'bomber', eyewear: 'none', headwear: 'none', backdrop: 'city_skyline', outfitColor: '#1E2433', mark: 'scar_cheek' },
  },
  {
    id: 'sl_02_maya',
    name: 'Maya Vega',
    styleTag: 'Streetwear',
    tagline: 'Late-night canyon runner in cropped bomber.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { faceShape: 'slender', hair: 'ponytail', hairColor: '#2E1A18', hairHighlight: '#F472B6', collar: 'hoodie', outfitColor: '#271E30', accessory: 'earring', backdrop: 'highway_trails', expression: 'smirk' },
  },
  {
    id: 'sl_03_marcus',
    name: 'Marcus Cole',
    styleTag: 'Muscle Icon',
    tagline: 'Detroit V8 bruiser with iron composure.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { faceShape: 'strong', skin: '#8D583B', hair: 'buzz', headwear: 'cap_forward', headwearColor: '#1E1E24', eyewear: 'aviators', collar: 'varsity', outfitColor: '#2D1A1A', mark: 'stubble', backdrop: 'flame_arc' },
  },
  {
    id: 'sl_04_ren',
    name: 'Ren Sato',
    styleTag: 'Anime Racer',
    tagline: 'Touge drift prodigy with razor-sharp focus.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { faceShape: 'anime', skin: '#F6D4B8', hair: 'spiky_anime', hairColor: '#0F172A', hairHighlight: '#38BDF8', collar: 'moto_leather', outfitColor: '#131A26', backdrop: 'touge_mist', expression: 'focused' },
  },
  {
    id: 'sl_05_zara',
    name: 'Zara K.',
    styleTag: 'Stylish',
    tagline: 'High-speed street stylist owning Neon Mile.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { faceShape: 'oval', skin: '#BC8058', hair: 'bob_cut', hairColor: '#19191F', hairHighlight: '#F59E0B', eyewear: 'round_tint', eyewearColor: '#F59E0B', collar: 'fur_collar', outfitColor: '#261C15', accessory: 'chain_gold', backdrop: 'rain_neon' },
  },
  {
    id: 'sl_06_devon',
    name: 'Devon Blaze',
    styleTag: 'Streetwear',
    tagline: 'Beats spinning, tires smoking down Fifth.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { skin: '#683E28', hair: 'dreads', hairColor: '#1D1815', hairHighlight: '#F59E0B', headwear: 'bandana', headwearColor: '#991B1B', accessory: 'headphones', collar: 'hoodie', outfitColor: '#19222B', backdrop: 'smoke_plume' },
  },
  {
    id: 'sl_07_elena',
    name: 'Elena Cross',
    styleTag: 'Aggressive',
    tagline: 'Zero lift through hairpin chicane exits.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { faceShape: 'sharp', hair: 'side_swept', hairColor: '#5C1B24', hairHighlight: '#EF4444', eyewear: 'wrap_shades', collar: 'moto_leather', outfitColor: '#1C1416', mark: 'scar_eye', backdrop: 'highway_trails', expression: 'fierce' },
  },
  {
    id: 'sl_08_troy',
    name: 'Troy Vance',
    styleTag: 'Street Racer',
    tagline: 'Quarter-mile mechanic turned street ace.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { hair: 'pompadour', hairColor: '#3B2316', hairHighlight: '#9E7D5A', collar: 'varsity', outfitColor: '#1A2622', headwear: 'none', mark: 'goatee', accessory: 'collar_pins', backdrop: 'checkered' },
  },
  {
    id: 'sl_09_haru',
    name: 'Haru Drift',
    styleTag: 'Anime Racer',
    tagline: 'Silky clutch kicks under violet streetlights.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { faceShape: 'anime', hair: 'twin_tails', hairColor: '#3B1E4A', hairHighlight: '#F472B6', eyewear: 'none', collar: 'bomber', outfitColor: '#241830', accessory: 'headphones', backdrop: 'rain_neon', expression: 'smirk' },
  },
  {
    id: 'sl_10_lucas',
    name: 'Lucas Grey',
    styleTag: 'Streetwear',
    tagline: 'Quiet observer who strikes on the final lap.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { hair: 'curly_fade', headwear: 'beanie', headwearColor: '#334155', collar: 'trench', outfitColor: '#1E242E', eyewear: 'none', backdrop: 'city_skyline', expression: 'calm' },
  },
  {
    id: 'sl_11_nina',
    name: 'Nina Volt',
    styleTag: 'Stylish',
    tagline: 'Electric pace, sharp angles, clean lines.',
    unlock: { kind: 'races', target: 2, label: 'Complete 2 Races' },
    rarity: 'Uncommon',
    overrides: { faceShape: 'slender', hair: 'long_flow', hairColor: '#12263A', hairHighlight: '#38BDF8', eyewear: 'neon_visor', eyewearColor: '#38BDF8', collar: 'bomber', outfitColor: '#102030', accessory: 'earring', backdrop: 'tunnel_rings' },
  },
  {
    id: 'sl_12_dante',
    name: 'Dante Rios',
    styleTag: 'Aggressive',
    tagline: 'Late braker with a fearless grin.',
    unlock: { kind: 'wins', target: 2, label: 'Win 2 Races' },
    rarity: 'Uncommon',
    overrides: { faceShape: 'square', hair: 'slick_back', hairColor: '#18181B', hairHighlight: '#EF4444', eyewear: 'aviators', collar: 'moto_leather', outfitColor: '#2B1115', accessory: 'chain_silver', mark: 'scar_cheek', backdrop: 'flame_arc' },
  },
  {
    id: 'sl_13_sora',
    name: 'Sora Takeda',
    styleTag: 'Anime Racer',
    tagline: 'Midnight touge prodigy carving wet switchbacks.',
    unlock: { kind: 'reputation', target: 350, label: 'Reach 350 REP' },
    rarity: 'Uncommon',
    overrides: { faceShape: 'anime', hair: 'spiky_anime', hairColor: '#B85D19', hairHighlight: '#FBBF24', collar: 'hoodie', outfitColor: '#241B12', mark: 'war_paint', backdrop: 'touge_mist', expression: 'intense' },
  },
  {
    id: 'sl_14_amara',
    name: 'Amara Shaw',
    styleTag: 'Streetwear',
    tagline: 'Backstreet queen with custom carbon kicks.',
    unlock: { kind: 'races', target: 5, label: 'Complete 5 Races' },
    rarity: 'Uncommon',
    overrides: { skin: '#8D583B', hair: 'dreads', hairColor: '#231510', hairHighlight: '#34D399', headwear: 'cap_back', headwearColor: '#11221B', collar: 'bomber', outfitColor: '#14261E', accessory: 'chain_gold', backdrop: 'city_skyline' },
  },
  {
    id: 'sl_15_jude',
    name: 'Jude Mercer',
    styleTag: 'Street Racer',
    tagline: 'Highway slipstream strategist from West Bay.',
    unlock: { kind: 'reputation', target: 600, label: 'Reach 600 REP' },
    rarity: 'Uncommon',
    overrides: { hair: 'undercut', eyewear: 'wrap_shades', collar: 'trench', outfitColor: '#1B1D24', mark: 'stubble', backdrop: 'highway_trails', expression: 'calm' },
  },
  {
    id: 'sl_16_kiko',
    name: 'Kiko Star',
    styleTag: 'Stylish',
    tagline: 'Chrome rims and high-RPM synth vibes.',
    unlock: { kind: 'drift', target: 2500, label: '2,500 Career Drift' },
    rarity: 'Uncommon',
    overrides: { faceShape: 'anime', hair: 'bob_cut', hairColor: '#4A2563', hairHighlight: '#E879F9', eyewear: 'round_tint', eyewearColor: '#EC4899', collar: 'varsity', outfitColor: '#26142E', accessory: 'headphones', backdrop: 'smoke_plume' },
  },
  {
    id: 'sl_17_rico',
    name: 'Rico Vega',
    styleTag: 'Aggressive',
    tagline: 'No mercy on harbor bridge straights.',
    unlock: { kind: 'wins', target: 5, label: 'Win 5 Races' },
    rarity: 'Rare',
    overrides: { hair: 'mohawk', hairColor: '#2B1115', hairHighlight: '#F59E0B', collar: 'moto_leather', outfitColor: '#201815', mask: 'street_bandana', maskColor: '#991B1B', mark: 'tattoo_neck', backdrop: 'flame_arc' },
  },
  {
    id: 'sl_18_akira',
    name: 'Akira Kaze',
    styleTag: 'Street Legend',
    tagline: 'Undefeated midnight sprinter of Harbor Ring.',
    unlock: { kind: 'rivals', target: 1, label: 'Defeat 1 Rival' },
    rarity: 'Rare',
    overrides: { faceShape: 'sharp', hair: 'long_flow', hairColor: '#0F172A', hairHighlight: '#F59E0B', headwear: 'bandana', headwearColor: '#F59E0B', collar: 'trench', outfitColor: '#13161E', mark: 'scar_eye', backdrop: 'city_skyline', expression: 'intense' },
  },
];

// ---------- CATEGORY 2: PROFESSIONAL RACERS (16) ----------
const PRO_PALETTE: [string, string, string][] = [
  ['#1E293B', '#0B1120', '#EAB308'],
  ['#2A1717', '#120A0A', '#F87171'],
  ['#102331', '#07111A', '#22D3EE'],
  ['#16291F', '#0A140F', '#4ADE80'],
  ['#222229', '#0F0F13', '#F3F4F6'],
];

const PRO_SEEDS: SeedSpec[] = [
  {
    id: 'pr_01_nico',
    name: 'Nico Bell',
    styleTag: 'Motorsport',
    tagline: 'Clean FIA lines, metronomic lap splits.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { headwear: 'helmet_full', headwearColor: '#F3F4F6', visorTint: '#38BDF8', collar: 'fia_suit', outfitColor: '#1E293B', backdrop: 'checkered' },
  },
  {
    id: 'pr_02_claire',
    name: 'Claire Moreau',
    styleTag: 'Pro Driver',
    tagline: 'Endurance specialist with surgical braking.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { faceShape: 'oval', hair: 'ponytail', hairColor: '#9A6D3A', hairHighlight: '#FDE68A', collar: 'fia_suit', outfitColor: '#B91C1C', outfitTrim: '#FFFFFF', accessory: 'radio_mic', backdrop: 'checkered' },
  },
  {
    id: 'pr_03_tobias',
    name: 'Tobias Lind',
    styleTag: 'Rally Ace',
    tagline: 'Gravel-to-asphalt veteran built for wet grip.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { headwear: 'helmet_rally', headwearColor: '#1D4ED8', eyewear: 'pit_goggles', eyewearColor: '#F59E0B', collar: 'fia_suit', outfitColor: '#172554', backdrop: 'touge_mist' },
  },
  {
    id: 'pr_04_mateo',
    name: 'Mateo Cruz',
    styleTag: 'Motorsport',
    tagline: 'Factory test driver chasing tenths.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { hair: 'slick_back', collar: 'fia_suit', outfitColor: '#0F172A', outfitTrim: '#EAB308', accessory: 'radio_mic', eyewear: 'wrap_shades', backdrop: 'highway_trails', expression: 'focused' },
  },
  {
    id: 'pr_05_hannah',
    name: 'Hannah Park',
    styleTag: 'Pro Driver',
    tagline: 'Paddock calm, merciless qualifying pace.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { faceShape: 'slender', hair: 'bob_cut', hairColor: '#171717', hairHighlight: '#22D3EE', collar: 'fia_suit', outfitColor: '#0E7490', outfitTrim: '#FFFFFF', accessory: 'collar_pins', backdrop: 'tunnel_rings' },
  },
  {
    id: 'pr_06_stefan',
    name: 'Stefan Volkov',
    styleTag: 'Helmeted',
    tagline: 'Silver Arrow aero specialist.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { headwear: 'helmet_full', headwearColor: '#1F2937', visorTint: '#F59E0B', collar: 'fia_suit', outfitColor: '#374151', outfitTrim: '#F59E0B', backdrop: 'carbon_weave' },
  },
  {
    id: 'pr_07_seb',
    name: 'Sebastien K.',
    styleTag: 'Retro GP',
    tagline: 'Old-school heel-toe purist from Monaco.',
    unlock: { kind: 'races', target: 4, label: 'Complete 4 Races' },
    rarity: 'Uncommon',
    overrides: { headwear: 'helmet_retro', headwearColor: '#7F1D1D', eyewear: 'pit_goggles', eyewearColor: '#FDE68A', collar: 'fia_suit', outfitColor: '#292524', outfitTrim: '#F59E0B', backdrop: 'sunburst_gold' },
  },
  {
    id: 'pr_08_giulia',
    name: 'Giulia Conti',
    styleTag: 'Motorsport',
    tagline: 'Italian GT sprint champion.',
    unlock: { kind: 'wins', target: 3, label: 'Win 3 Races' },
    rarity: 'Uncommon',
    overrides: { faceShape: 'oval', hair: 'long_flow', hairColor: '#3B2316', hairHighlight: '#D6A665', collar: 'fia_suit', outfitColor: '#991B1B', outfitTrim: '#22C55E', accessory: 'earring', backdrop: 'checkered' },
  },
  {
    id: 'pr_09_karl',
    name: 'Karl Richter',
    styleTag: 'Helmeted',
    tagline: 'Nurburgring dawn tester.',
    unlock: { kind: 'reputation', target: 500, label: 'Reach 500 REP' },
    rarity: 'Uncommon',
    overrides: { headwear: 'helmet_carbon', headwearColor: '#18181B', visorTint: '#EF4444', collar: 'fia_suit', outfitColor: '#111827', outfitTrim: '#EF4444', backdrop: 'carbon_weave' },
  },
  {
    id: 'pr_10_kenji',
    name: 'Kenji Mori',
    styleTag: 'Pro Driver',
    tagline: 'Super GT rain master.',
    unlock: { kind: 'races', target: 8, label: 'Complete 8 Races' },
    rarity: 'Uncommon',
    overrides: { hair: 'side_swept', eyewear: 'wrap_shades', collar: 'fia_suit', outfitColor: '#1E293B', outfitTrim: '#38BDF8', accessory: 'radio_mic', backdrop: 'rain_neon' },
  },
  {
    id: 'pr_11_olivia',
    name: 'Olivia Hart',
    styleTag: 'Rally Ace',
    tagline: 'Stage champion sliding millimetres off barriers.',
    unlock: { kind: 'drift', target: 4000, label: '4,000 Career Drift' },
    rarity: 'Uncommon',
    overrides: { headwear: 'helmet_rally', headwearColor: '#047857', visorTint: '#FBBF24', collar: 'fia_suit', outfitColor: '#064E3B', outfitTrim: '#FBBF24', backdrop: 'touge_mist' },
  },
  {
    id: 'pr_12_carlos',
    name: 'Carlos Mendes',
    styleTag: 'Motorsport',
    tagline: 'Hard charger who thrives in slipstream packs.',
    unlock: { kind: 'wins', target: 6, label: 'Win 6 Races' },
    rarity: 'Uncommon',
    overrides: { faceShape: 'square', hair: 'curly_fade', headwear: 'cap_forward', headwearColor: '#B91C1C', collar: 'fia_suit', outfitColor: '#7F1D1D', outfitTrim: '#FBBF24', mark: 'stubble', backdrop: 'checkered' },
  },
  {
    id: 'pr_13_felix',
    name: 'Felix Novak',
    styleTag: 'Helmeted',
    tagline: 'White visor. Zero emotion. Pure speed.',
    unlock: { kind: 'reputation', target: 900, label: 'Reach 900 REP' },
    rarity: 'Rare',
    overrides: { headwear: 'helmet_full', headwearColor: '#0F172A', visorTint: '#22D3EE', collar: 'fia_suit', outfitColor: '#1E293B', outfitTrim: '#22D3EE', backdrop: 'tunnel_rings' },
  },
  {
    id: 'pr_14_freya',
    name: 'Freya Lindholm',
    styleTag: 'Retro GP',
    tagline: 'Scandinavian flick specialist.',
    unlock: { kind: 'career', target: 3, label: 'Clear 3 Career Events' },
    rarity: 'Rare',
    overrides: { headwear: 'helmet_retro', headwearColor: '#1E3A8A', eyewear: 'pit_goggles', eyewearColor: '#FFFFFF', collar: 'fia_suit', outfitColor: '#172554', outfitTrim: '#FACC15', backdrop: 'highway_trails' },
  },
  {
    id: 'pr_15_andre',
    name: 'Andre Laurent',
    styleTag: 'Pro Driver',
    tagline: 'Le Mans 24H night-stint specialist.',
    unlock: { kind: 'level', target: 5, label: 'Reach Level 5' },
    rarity: 'Rare',
    overrides: { hair: 'slick_back', hairColor: '#C9CEDA', hairHighlight: '#FFFFFF', eyewear: 'aviators', collar: 'fia_suit', outfitColor: '#18181B', outfitTrim: '#38BDF8', mark: 'goatee', backdrop: 'highway_trails' },
  },
  {
    id: 'pr_16_valeria',
    name: 'Valeria Rossi',
    styleTag: 'Champion',
    tagline: 'Two-time GT circuit title holder.',
    unlock: { kind: 'championships', target: 1, label: 'Win 1 Championship' },
    rarity: 'Elite',
    overrides: { headwear: 'helmet_carbon', headwearColor: '#450A0A', visorTint: '#FBBF24', collar: 'fia_suit', outfitColor: '#7F1D1D', outfitTrim: '#FBBF24', backdrop: 'sunburst_gold' },
  },
];

// ---------- CATEGORY 3: UNDERGROUND RACERS (16) ----------
const UNDER_PALETTE: [string, string, string][] = [
  ['#1B1520', '#0B080D', '#EF4444'],
  ['#171D1A', '#0A0E0C', '#10B981'],
  ['#1E1B16', '#0D0B08', '#F59E0B'],
  ['#181822', '#0B0B10', '#A855F7'],
  ['#22161C', '#0E090C', '#EC4899'],
];

const UNDER_SEEDS: SeedSpec[] = [
  {
    id: 'ug_01_ghost',
    name: 'Nocturne',
    styleTag: 'Masked Driver',
    tagline: 'No plates. No name. Just taillights fading.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { mask: 'balaclava', maskColor: '#14171F', headwear: 'hood_up', headwearColor: '#1F2937', collar: 'hoodie', outfitColor: '#12151C', backdrop: 'rain_neon', expression: 'intense' },
  },
  {
    id: 'ug_02_viper',
    name: 'Viper Hex',
    styleTag: 'Masked Driver',
    tagline: 'Dockyard runner breathing pure boost.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { mask: 'respirator', maskColor: '#1B2420', hair: 'mohawk', hairColor: '#0F172A', hairHighlight: '#10B981', collar: 'vest_tactical', outfitColor: '#121A16', backdrop: 'smoke_plume' },
  },
  {
    id: 'ug_03_ash',
    name: 'Ash Burner',
    styleTag: 'Aggressive',
    tagline: 'Leaves rubber signatures on every overpass.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { mask: 'street_bandana', maskColor: '#7F1D1D', headwear: 'beanie', headwearColor: '#18181B', collar: 'moto_leather', outfitColor: '#1C1414', mark: 'scar_eye', backdrop: 'flame_arc' },
  },
  {
    id: 'ug_04_shade',
    name: 'Shade 09',
    styleTag: 'Masked Driver',
    tagline: 'Appears in mirrors after midnight.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { mask: 'gaiter', maskColor: '#1F2430', eyewear: 'wrap_shades', headwear: 'cap_forward', headwearColor: '#111827', collar: 'trench', outfitColor: '#141720', backdrop: 'tunnel_rings' },
  },
  {
    id: 'ug_05_ronin',
    name: 'Ronin Drift',
    styleTag: 'Oni Mask',
    tagline: 'Underground touge outcast seeking redemption.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { mask: 'oni_half', maskColor: '#B91C1C', hair: 'spiky_anime', hairColor: '#18181B', hairHighlight: '#EF4444', collar: 'fur_collar', outfitColor: '#1E1517', backdrop: 'touge_mist' },
  },
  {
    id: 'ug_06_jinx',
    name: 'Jinx Pulse',
    styleTag: 'Streetwear',
    tagline: 'Chaos magnet thriving in tight warehouse alleys.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { faceShape: 'anime', hair: 'twin_tails', hairColor: '#161B26', hairHighlight: '#A855F7', mask: 'gaiter', maskColor: '#4C1D95', collar: 'hoodie', outfitColor: '#1E142E', backdrop: 'rain_neon', expression: 'fierce' },
  },
  {
    id: 'ug_07_razor',
    name: 'Razor Fang',
    styleTag: 'Aggressive',
    tagline: 'Bumper-to-bumper tunnel brawler.',
    unlock: { kind: 'wins', target: 4, label: 'Win 4 Races' },
    rarity: 'Uncommon',
    overrides: { hair: 'buzz', mask: 'respirator', maskColor: '#27272A', eyewear: 'pit_goggles', eyewearColor: '#F59E0B', collar: 'moto_leather', outfitColor: '#231910', mark: 'scar_cheek', backdrop: 'carbon_weave' },
  },
  {
    id: 'ug_08_smoke',
    name: 'Smokescreen',
    styleTag: 'Masked Driver',
    tagline: 'Twin-turbo burnout king of Industrial Yard.',
    unlock: { kind: 'drift', target: 3000, label: '3,000 Career Drift' },
    rarity: 'Uncommon',
    overrides: { headwear: 'hood_up', headwearColor: '#1F2937', mask: 'balaclava', maskColor: '#0F172A', eyewear: 'neon_visor', eyewearColor: '#10B981', collar: 'hoodie', outfitColor: '#131B18', backdrop: 'smoke_plume' },
  },
  {
    id: 'ug_09_nyx',
    name: 'Nyx Rogue',
    styleTag: 'Stylish',
    tagline: 'Pink-slip collector with ruthless exits.',
    unlock: { kind: 'reputation', target: 750, label: 'Reach 750 REP' },
    rarity: 'Uncommon',
    overrides: { faceShape: 'sharp', hair: 'bob_cut', hairColor: '#111827', hairHighlight: '#EC4899', mask: 'street_bandana', maskColor: '#831843', collar: 'fur_collar', outfitColor: '#24121D', accessory: 'earring', backdrop: 'rain_neon' },
  },
  {
    id: 'ug_10_krane',
    name: 'Krane IX',
    styleTag: 'Masked Driver',
    tagline: 'Steel mill outlaw with armored fenders.',
    unlock: { kind: 'races', target: 10, label: 'Complete 10 Races' },
    rarity: 'Uncommon',
    overrides: { headwear: 'helmet_rally', headwearColor: '#27272A', mask: 'respirator', maskColor: '#18181B', collar: 'vest_tactical', outfitColor: '#1C1917', backdrop: 'flame_arc' },
  },
  {
    id: 'ug_11_mako',
    name: 'Mako Surge',
    styleTag: 'Aggressive',
    tagline: 'Hunts leaders inside subway tunnels.',
    unlock: { kind: 'rivals', target: 2, label: 'Defeat 2 Rivals' },
    rarity: 'Rare',
    overrides: { hair: 'undercut', hairColor: '#0F172A', hairHighlight: '#38BDF8', mask: 'oni_half', maskColor: '#1E3A8A', collar: 'moto_leather', outfitColor: '#0F172A', mark: 'tattoo_neck', backdrop: 'tunnel_rings' },
  },
  {
    id: 'ug_12_vesper',
    name: 'Vesper',
    styleTag: 'Oni Mask',
    tagline: 'Silence before the redline scream.',
    unlock: { kind: 'career', target: 4, label: 'Clear 4 Career Events' },
    rarity: 'Rare',
    overrides: { mask: 'oni_half', maskColor: '#581C87', headwear: 'hood_up', headwearColor: '#1E1B2E', collar: 'trench', outfitColor: '#141122', backdrop: 'touge_mist' },
  },
  {
    id: 'ug_13_diesel',
    name: 'Diesel Jack',
    styleTag: 'Aggressive',
    tagline: 'Heavy muscle brute built to block.',
    unlock: { kind: 'wins', target: 8, label: 'Win 8 Races' },
    rarity: 'Rare',
    overrides: { faceShape: 'strong', hair: 'buzz', headwear: 'bandana', headwearColor: '#18181B', mask: 'street_bandana', maskColor: '#3F3F46', collar: 'vest_tactical', outfitColor: '#292524', accessory: 'chain_silver', backdrop: 'smoke_plume' },
  },
  {
    id: 'ug_14_phantom',
    name: 'Phantom K',
    styleTag: 'Masked Driver',
    tagline: 'Ghost of the 3AM expressway meet.',
    unlock: { kind: 'mp_wins', target: 1, label: 'Win 1 Online Race' },
    rarity: 'Rare',
    overrides: { headwear: 'helmet_full', headwearColor: '#09090B', visorTint: '#A855F7', collar: 'trench', outfitColor: '#18181B', outfitTrim: '#A855F7', backdrop: 'highway_trails' },
  },
  {
    id: 'ug_15_kuro',
    name: 'Kuro Shin',
    styleTag: 'Oni Mask',
    tagline: 'Black-flag legend of the docks.',
    unlock: { kind: 'rivals', target: 3, label: 'Defeat 3 Rivals' },
    rarity: 'Elite',
    overrides: { mask: 'oni_half', maskColor: '#111827', hair: 'long_flow', hairColor: '#09090B', hairHighlight: '#EF4444', collar: 'fur_collar', outfitColor: '#1A0D10', outfitTrim: '#EF4444', backdrop: 'flame_arc' },
  },
  {
    id: 'ug_16_reaper',
    name: 'Grim Apex',
    styleTag: 'Masked Driver',
    tagline: 'Takes pink slips without saying a word.',
    unlock: { kind: 'reputation', target: 1800, label: 'Reach 1,800 REP' },
    rarity: 'Elite',
    overrides: { headwear: 'hood_up', headwearColor: '#09090B', mask: 'balaclava', maskColor: '#050507', eyewear: 'laser_lens', eyewearColor: '#EF4444', collar: 'cyber_shell', outfitColor: '#120C0E', outfitTrim: '#EF4444', backdrop: 'rain_neon' },
  },
];

// ---------- CATEGORY 4: FUTURISTIC DRIVERS (16) ----------
const CYBER_PALETTE: [string, string, string][] = [
  ['#0B1F2E', '#040C14', '#22D3EE'],
  ['#1C1030', '#090412', '#C084FC'],
  ['#0A2420', '#04100E', '#2DD4BF'],
  ['#2A1128', '#0E040D', '#F472B6'],
  ['#111827', '#050811', '#60A5FA'],
];

const CYBER_SEEDS: SeedSpec[] = [
  {
    id: 'fd_01_nova',
    name: 'Nova Pulse',
    styleTag: 'Futuristic',
    tagline: 'HUD-synced neural apex targeting.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { headwear: 'helmet_cyber', headwearColor: '#0F172A', visorTint: '#22D3EE', collar: 'cyber_shell', outfitColor: '#0C1B2A', outfitTrim: '#22D3EE', backdrop: 'cyber_grid' },
  },
  {
    id: 'fd_02_cipher',
    name: 'Cipher 07',
    styleTag: 'Cyber Racer',
    tagline: 'Augmented reflexes built for 400 km/h.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { hair: 'undercut', hairColor: '#0F172A', hairHighlight: '#C084FC', eyewear: 'neon_visor', eyewearColor: '#C084FC', collar: 'cyber_shell', outfitColor: '#1E1130', outfitTrim: '#C084FC', backdrop: 'cyber_grid' },
  },
  {
    id: 'fd_03_axon',
    name: 'Axon Zero',
    styleTag: 'Futuristic',
    tagline: 'Telemetry-driven hyper-ev pilot.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { mask: 'cyber_jaw', maskColor: '#0F172A', hair: 'spiky_anime', hairColor: '#C9CEDA', hairHighlight: '#2DD4BF', collar: 'cyber_shell', outfitColor: '#0D211F', outfitTrim: '#2DD4BF', backdrop: 'holo_prism' },
  },
  {
    id: 'fd_04_kira',
    name: 'Kira Synth',
    styleTag: 'Cyber Racer',
    tagline: 'Neon circuit idol running active aero.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { faceShape: 'anime', hair: 'bob_cut', hairColor: '#1E1B4B', hairHighlight: '#F472B6', eyewear: 'cyber_monocle', eyewearColor: '#F472B6', collar: 'cyber_shell', outfitColor: '#261128', outfitTrim: '#F472B6', backdrop: 'rain_neon' },
  },
  {
    id: 'fd_05_vector',
    name: 'Vector X',
    styleTag: 'Helmeted',
    tagline: 'Zero drag profile through midnight tunnels.',
    unlock: { kind: 'starter', target: 0, label: 'Starter Unlock' },
    overrides: { headwear: 'helmet_cyber', headwearColor: '#111827', visorTint: '#60A5FA', collar: 'cyber_shell', outfitColor: '#0F172A', outfitTrim: '#60A5FA', backdrop: 'tunnel_rings' },
  },
  {
    id: 'fd_06_orion',
    name: 'Orion Drift',
    styleTag: 'Futuristic',
    tagline: 'Quantum traction lines on wet glass roads.',
    unlock: { kind: 'races', target: 6, label: 'Complete 6 Races' },
    rarity: 'Uncommon',
    overrides: { hair: 'slick_back', hairColor: '#1E3A5F', hairHighlight: '#38BDF8', mask: 'cyber_jaw', maskColor: '#1E293B', eyewear: 'laser_lens', eyewearColor: '#38BDF8', collar: 'cyber_shell', outfitColor: '#0B1A2B', backdrop: 'cyber_grid' },
  },
  {
    id: 'fd_07_echo',
    name: 'Echo Flux',
    styleTag: 'Cyber Racer',
    tagline: 'Sub-millisecond shift timing.',
    unlock: { kind: 'reputation', target: 650, label: 'Reach 650 REP' },
    rarity: 'Uncommon',
    overrides: { faceShape: 'slender', hair: 'ponytail', hairColor: '#164E63', hairHighlight: '#22D3EE', eyewear: 'neon_visor', eyewearColor: '#2DD4BF', collar: 'hoodie', outfitColor: '#0E2424', accessory: 'headphones', backdrop: 'holo_prism' },
  },
  {
    id: 'fd_08_tron',
    name: 'Grid Runner',
    styleTag: 'Helmeted',
    tagline: 'Laser-straight braking zones.',
    unlock: { kind: 'wins', target: 5, label: 'Win 5 Races' },
    rarity: 'Uncommon',
    overrides: { headwear: 'helmet_cyber', headwearColor: '#0A0F1D', visorTint: '#34D399', collar: 'cyber_shell', outfitColor: '#0A1F1A', outfitTrim: '#34D399', backdrop: 'cyber_grid' },
  },
  {
    id: 'fd_09_lumen',
    name: 'Lumen V',
    styleTag: 'Anime Cyber',
    tagline: 'Plasma boost addict of Neo Shibuya.',
    unlock: { kind: 'drift', target: 5500, label: '5,500 Career Drift' },
    rarity: 'Uncommon',
    overrides: { faceShape: 'anime', hair: 'twin_tails', hairColor: '#312E81', hairHighlight: '#38BDF8', eyewear: 'cyber_monocle', eyewearColor: '#22D3EE', collar: 'cyber_shell', outfitColor: '#171738', backdrop: 'tunnel_rings' },
  },
  {
    id: 'fd_10_hex',
    name: 'Hex Core',
    styleTag: 'Futuristic',
    tagline: 'Encrypted chassis, untraceable speed.',
    unlock: { kind: 'level', target: 4, label: 'Reach Level 4' },
    rarity: 'Uncommon',
    overrides: { mask: 'cyber_jaw', maskColor: '#1E1B4B', headwear: 'hood_up', headwearColor: '#1E1B4B', eyewear: 'laser_lens', eyewearColor: '#C084FC', collar: 'cyber_shell', outfitColor: '#140E29', backdrop: 'cyber_grid' },
  },
  {
    id: 'fd_11_zeta',
    name: 'Zeta Prime',
    styleTag: 'Helmeted',
    tagline: 'Holographic HUD visor built for night attacks.',
    unlock: { kind: 'reputation', target: 1100, label: 'Reach 1,100 REP' },
    rarity: 'Rare',
    overrides: { headwear: 'helmet_cyber', headwearColor: '#1F1233', visorTint: '#F472B6', collar: 'cyber_shell', outfitColor: '#1B0D29', outfitTrim: '#F472B6', backdrop: 'holo_prism' },
  },
  {
    id: 'fd_12_vortex',
    name: 'Vortex MkII',
    styleTag: 'Cyber Racer',
    tagline: 'Splits the air at 380 km/h.',
    unlock: { kind: 'wins', target: 10, label: 'Win 10 Races' },
    rarity: 'Rare',
    overrides: { hair: 'mohawk', hairColor: '#0F172A', hairHighlight: '#22D3EE', mask: 'cyber_jaw', maskColor: '#0F172A', eyewear: 'neon_visor', eyewearColor: '#22D3EE', collar: 'cyber_shell', outfitColor: '#091826', backdrop: 'tunnel_rings' },
  },
  {
    id: 'fd_13_siren',
    name: 'Siren Chrome',
    styleTag: 'Futuristic',
    tagline: 'Liquid-metal visor reflecting downtown neon.',
    unlock: { kind: 'career', target: 5, label: 'Clear 5 Career Events' },
    rarity: 'Rare',
    overrides: { faceShape: 'sharp', hair: 'long_flow', hairColor: '#C9CEDA', hairHighlight: '#FFFFFF', eyewear: 'neon_visor', eyewearColor: '#EC4899', collar: 'cyber_shell', outfitColor: '#1F1A24', outfitTrim: '#EC4899', backdrop: 'holo_prism' },
  },
  {
    id: 'fd_14_aegis',
    name: 'Aegis Spec',
    styleTag: 'Helmeted',
    tagline: 'Experimental prototype test pilot.',
    unlock: { kind: 'mp_wins', target: 2, label: 'Win 2 Online Races' },
    rarity: 'Elite',
    overrides: { headwear: 'helmet_cyber', headwearColor: '#09111E', visorTint: '#FACC15', collar: 'cyber_shell', outfitColor: '#0F172A', outfitTrim: '#FACC15', backdrop: 'cyber_grid' },
  },
  {
    id: 'fd_15_quantum',
    name: 'Quantum Ace',
    styleTag: 'Cyber Racer',
    tagline: 'Already exiting the corner before you brake.',
    unlock: { kind: 'level', target: 8, label: 'Reach Level 8' },
    rarity: 'Elite',
    overrides: { headwear: 'helmet_carbon', headwearColor: '#0B1324', visorTint: '#22D3EE', collar: 'cyber_shell', outfitColor: '#081829', outfitTrim: '#22D3EE', backdrop: 'holo_prism' },
  },
  {
    id: 'fd_16_valkyrie',
    name: 'Cyber Valkyrie',
    styleTag: 'Future Elite',
    tagline: 'Apex predator of the 2099 skyline ring.',
    unlock: { kind: 'reputation', target: 2400, label: 'Reach 2,400 REP' },
    rarity: 'Elite',
    overrides: { faceShape: 'anime', hair: 'long_flow', hairColor: '#F3F4F6', hairHighlight: '#22D3EE', mask: 'cyber_jaw', maskColor: '#0F172A', eyewear: 'laser_lens', eyewearColor: '#F472B6', collar: 'cyber_shell', outfitColor: '#160E2B', outfitTrim: '#22D3EE', backdrop: 'holo_prism' },
  },
];

// ---------- CATEGORY 5: ELITE RACERS (15) ----------
const ELITE_PALETTE: [string, string, string][] = [
  ['#1E1B24', '#0B0910', '#F59E0B'],
  ['#14202E', '#080E16', '#38BDF8'],
  ['#2A141E', '#10070B', '#F43F5E'],
  ['#142420', '#07100E', '#10B981'],
  ['#252116', '#100D08', '#FACC15'],
];

const ELITE_SEEDS: SeedSpec[] = [
  {
    id: 'el_01_darius',
    name: 'Darius Lux',
    styleTag: 'Elite',
    tagline: 'Tailored leather and twin-turbo pedigree.',
    unlock: { kind: 'reputation', target: 1000, label: 'Reach 1,000 REP' },
    overrides: { hair: 'slick_back', eyewear: 'aviators', eyewearColor: '#F59E0B', collar: 'trench', outfitColor: '#1C1917', accessory: 'chain_gold', backdrop: 'sunburst_gold' },
  },
  {
    id: 'el_02_camille',
    name: 'Camille Noir',
    styleTag: 'Stylish',
    tagline: 'Parisian night-run royalty.',
    unlock: { kind: 'reputation', target: 1200, label: 'Reach 1,200 REP' },
    overrides: { faceShape: 'slender', hair: 'bob_cut', hairColor: '#09090B', hairHighlight: '#FACC15', eyewear: 'round_tint', eyewearColor: '#FACC15', collar: 'fur_collar', outfitColor: '#18181B', accessory: 'earring', backdrop: 'city_skyline' },
  },
  {
    id: 'el_03_roman',
    name: 'Roman Steel',
    styleTag: 'Elite',
    tagline: 'Unshakeable under 300 km/h pressure.',
    unlock: { kind: 'wins', target: 9, label: 'Win 9 Races' },
    overrides: { faceShape: 'strong', hair: 'side_swept', eyewear: 'wrap_shades', collar: 'fia_suit', outfitColor: '#0F172A', outfitTrim: '#38BDF8', mark: 'scar_cheek', backdrop: 'checkered' },
  },
  {
    id: 'el_04_yumi',
    name: 'Yumi Hayashi',
    styleTag: 'Anime Elite',
    tagline: 'Flawless touge ballerina.',
    unlock: { kind: 'drift', target: 8000, label: '8,000 Career Drift' },
    overrides: { faceShape: 'anime', hair: 'long_flow', hairColor: '#1E1B24', hairHighlight: '#F43F5E', collar: 'moto_leather', outfitColor: '#260F18', outfitTrim: '#F43F5E', mark: 'war_paint', backdrop: 'touge_mist' },
  },
  {
    id: 'el_05_viktor',
    name: 'Viktor Kaine',
    styleTag: 'Helmeted',
    tagline: 'Carbon aero mask, surgical aggression.',
    unlock: { kind: 'rivals', target: 3, label: 'Defeat 3 Rivals' },
    overrides: { headwear: 'helmet_carbon', headwearColor: '#111827', visorTint: '#10B981', collar: 'cyber_shell', outfitColor: '#0C1B17', outfitTrim: '#10B981', backdrop: 'carbon_weave' },
  },
  {
    id: 'el_06_isabella',
    name: 'Isabella Cruz',
    styleTag: 'Elite',
    tagline: 'Paddock icon and undefeated sprinter.',
    unlock: { kind: 'wins', target: 12, label: 'Win 12 Races' },
    overrides: { faceShape: 'oval', hair: 'ponytail', hairColor: '#3B2316', hairHighlight: '#F59E0B', collar: 'varsity', outfitColor: '#271419', outfitTrim: '#F59E0B', accessory: 'chain_gold', backdrop: 'highway_trails' },
  },
  {
    id: 'el_07_ryo',
    name: 'Ryo Tempest',
    styleTag: 'Anime Elite',
    tagline: 'Lightning downshift combos.',
    unlock: { kind: 'level', target: 6, label: 'Reach Level 6' },
    overrides: { faceShape: 'anime', hair: 'spiky_anime', hairColor: '#0F172A', hairHighlight: '#FACC15', eyewear: 'neon_visor', eyewearColor: '#FACC15', collar: 'moto_leather', outfitColor: '#18181B', backdrop: 'flame_arc' },
  },
  {
    id: 'el_08_arthur',
    name: 'Arthur Sterling',
    styleTag: 'Elite',
    tagline: 'Classic grand tourer connoisseur.',
    unlock: { kind: 'championships', target: 1, label: 'Win 1 Championship' },
    overrides: { hair: 'pompadour', hairColor: '#C9CEDA', hairHighlight: '#FFFFFF', eyewear: 'aviators', collar: 'trench', outfitColor: '#1F242E', outfitTrim: '#F59E0B', mark: 'goatee', backdrop: 'sunburst_gold' },
  },
  {
    id: 'el_09_naomi',
    name: 'Naomi Eclipse',
    styleTag: 'Masked Elite',
    tagline: 'Rules the midnight bridge circuits.',
    unlock: { kind: 'mp_wins', target: 3, label: 'Win 3 Online Races' },
    overrides: { headwear: 'helmet_full', headwearColor: '#14111F', visorTint: '#F43F5E', collar: 'fia_suit', outfitColor: '#1F101A', outfitTrim: '#F43F5E', backdrop: 'tunnel_rings' },
  },
  {
    id: 'el_10_gabriel',
    name: 'Gabriel Vance',
    styleTag: 'Elite',
    tagline: 'Cold-blooded apex hunter.',
    unlock: { kind: 'races', target: 16, label: 'Complete 16 Races' },
    overrides: { hair: 'undercut', hairColor: '#18181B', hairHighlight: '#38BDF8', mask: 'gaiter', maskColor: '#0F172A', collar: 'trench', outfitColor: '#111827', outfitTrim: '#38BDF8', backdrop: 'rain_neon' },
  },
  {
    id: 'el_11_selene',
    name: 'Selene Frost',
    styleTag: 'Stylish',
    tagline: 'Platinum precision through icy hairpins.',
    unlock: { kind: 'reputation', target: 1900, label: 'Reach 1,900 REP' },
    overrides: { faceShape: 'sharp', hair: 'long_flow', hairColor: '#E5E7EB', hairHighlight: '#FFFFFF', eyewear: 'wrap_shades', eyewearColor: '#38BDF8', collar: 'fur_collar', outfitColor: '#0F1D2C', backdrop: 'holo_prism' },
  },
  {
    id: 'el_12_enzo',
    name: 'Enzo Ferri',
    styleTag: 'Motorsport',
    tagline: 'Red-suit royalty of the Riviera.',
    unlock: { kind: 'career', target: 6, label: 'Clear 6 Career Events' },
    overrides: { faceShape: 'square', hair: 'slick_back', headwear: 'cap_forward', headwearColor: '#991B1B', collar: 'fia_suit', outfitColor: '#B91C1C', outfitTrim: '#FACC15', mark: 'stubble', backdrop: 'checkered' },
  },
  {
    id: 'el_13_zack',
    name: 'Zack Nitro',
    styleTag: 'Aggressive',
    tagline: 'Full bottle straight off the line.',
    unlock: { kind: 'wins', target: 15, label: 'Win 15 Races' },
    overrides: { hair: 'mohawk', hairColor: '#B85D19', hairHighlight: '#FACC15', eyewear: 'pit_goggles', eyewearColor: '#EF4444', collar: 'bomber', outfitColor: '#29150A', mark: 'scar_eye', backdrop: 'flame_arc' },
  },
  {
    id: 'el_14_mei',
    name: 'Mei Lotus',
    styleTag: 'Anime Elite',
    tagline: 'Graceful lines at brutal velocity.',
    unlock: { kind: 'level', target: 7, label: 'Reach Level 7' },
    overrides: { faceShape: 'anime', hair: 'ponytail', hairColor: '#1F1226', hairHighlight: '#10B981', eyewear: 'none', collar: 'moto_leather', outfitColor: '#0C1F1A', outfitTrim: '#10B981', accessory: 'earring', backdrop: 'touge_mist' },
  },
  {
    id: 'el_15_titan',
    name: 'Titan Prime',
    styleTag: 'Helmeted',
    tagline: 'Unstoppable heavy-hitting circuit boss.',
    unlock: { kind: 'reputation', target: 2600, label: 'Reach 2,600 REP' },
    overrides: { headwear: 'helmet_carbon', headwearColor: '#18181B', visorTint: '#F59E0B', collar: 'vest_tactical', outfitColor: '#1F1B14', outfitTrim: '#F59E0B', backdrop: 'sunburst_gold' },
  },
];

// ---------- CATEGORY 6: RARE AVATARS (14) ----------
const RARE_PALETTE: [string, string, string][] = [
  ['#102038', '#060D18', '#38BDF8'],
  ['#2A142E', '#110614', '#E879F9'],
  ['#0F2B24', '#05120F', '#34D399'],
  ['#301814', '#140806', '#FB923C'],
  ['#1E1E38', '#0A0A18', '#818CF8'],
];

const RARE_SEEDS: SeedSpec[] = [
  {
    id: 'ra_01_frostbite',
    name: 'Frostbite',
    styleTag: 'Special FX',
    tagline: 'Ice-blue helmet radiating cold focus.',
    unlock: { kind: 'reputation', target: 800, label: 'Reach 800 REP' },
    overrides: { headwear: 'helmet_full', headwearColor: '#E0F2FE', visorTint: '#0284C7', collar: 'cyber_shell', outfitColor: '#0C4A6E', outfitTrim: '#7DD3FC', backdrop: 'holo_prism' },
  },
  {
    id: 'ra_02_prism',
    name: 'Prism Runner',
    styleTag: 'Special FX',
    tagline: 'Refracted chrome aura across midnight lanes.',
    unlock: { kind: 'drift', target: 6000, label: '6,000 Career Drift' },
    overrides: { hair: 'spiky_anime', hairColor: '#4C1D95', hairHighlight: '#E879F9', eyewear: 'neon_visor', eyewearColor: '#E879F9', collar: 'bomber', outfitColor: '#2E1065', outfitTrim: '#F0ABFC', backdrop: 'holo_prism' },
  },
  {
    id: 'ra_03_crimson_oni',
    name: 'Crimson Oni',
    styleTag: 'Oni Mask',
    tagline: 'Feared night-king of Hakone switchbacks.',
    unlock: { kind: 'rivals', target: 2, label: 'Defeat 2 Rivals' },
    overrides: { mask: 'oni_half', maskColor: '#DC2626', hair: 'long_flow', hairColor: '#18181B', hairHighlight: '#FB923C', collar: 'fur_collar', outfitColor: '#450A0A', outfitTrim: '#F97316', backdrop: 'flame_arc' },
  },
  {
    id: 'ra_04_emerald_fox',
    name: 'Emerald Fox',
    styleTag: 'Stylish',
    tagline: 'Slipstream phantom clad in emerald carbon.',
    unlock: { kind: 'wins', target: 7, label: 'Win 7 Races' },
    overrides: { faceShape: 'anime', hair: 'bob_cut', hairColor: '#064E3B', hairHighlight: '#34D399', mask: 'gaiter', maskColor: '#065F46', eyewear: 'cyber_monocle', eyewearColor: '#34D399', collar: 'moto_leather', outfitColor: '#022C22', backdrop: 'rain_neon' },
  },
  {
    id: 'ra_05_comet',
    name: 'Blue Comet',
    styleTag: 'Helmeted',
    tagline: 'Leaves a streak across coastal bridges.',
    unlock: { kind: 'races', target: 12, label: 'Complete 12 Races' },
    overrides: { headwear: 'helmet_cyber', headwearColor: '#1E3A8A', visorTint: '#38BDF8', collar: 'fia_suit', outfitColor: '#172554', outfitTrim: '#7DD3FC', backdrop: 'highway_trails' },
  },
  {
    id: 'ra_06_sakura',
    name: 'Sakura Drift',
    styleTag: 'Anime Racer',
    tagline: 'Petal-smooth countersteer at 220 km/h.',
    unlock: { kind: 'drift', target: 7000, label: '7,000 Career Drift' },
    overrides: { faceShape: 'anime', hair: 'twin_tails', hairColor: '#F472B6', hairHighlight: '#FDF2F8', collar: 'varsity', outfitColor: '#4A044E', outfitTrim: '#F472B6', accessory: 'earring', backdrop: 'touge_mist' },
  },
  {
    id: 'ra_07_hazard',
    name: 'Biohazard',
    styleTag: 'Masked Driver',
    tagline: 'Toxic green respirator, ruthless overtakes.',
    unlock: { kind: 'reputation', target: 1350, label: 'Reach 1,350 REP' },
    overrides: { mask: 'respirator', maskColor: '#14532D', headwear: 'hood_up', headwearColor: '#052E16', eyewear: 'pit_goggles', eyewearColor: '#84CC16', collar: 'vest_tactical', outfitColor: '#0A1F10', backdrop: 'smoke_plume' },
  },
  {
    id: 'ra_08_cobalt',
    name: 'Cobalt Wolf',
    styleTag: 'Street Legend',
    tagline: 'Hunts solo packs down the expressway.',
    unlock: { kind: 'mp_wins', target: 2, label: 'Win 2 Online Races' },
    overrides: { hair: 'undercut', hairColor: '#1E3A8A', hairHighlight: '#60A5FA', mask: 'oni_half', maskColor: '#1D4ED8', collar: 'fur_collar', outfitColor: '#0F172A', outfitTrim: '#60A5FA', backdrop: 'city_skyline' },
  },
  {
    id: 'ra_09_retro_84',
    name: 'Outrun 84',
    styleTag: 'Retro Synth',
    tagline: 'VHS twilight aviator chasing sunset grids.',
    unlock: { kind: 'career', target: 4, label: 'Clear 4 Career Events' },
    overrides: { hair: 'pompadour', hairColor: '#1F1233', hairHighlight: '#EC4899', eyewear: 'aviators', eyewearColor: '#F472B6', collar: 'bomber', outfitColor: '#2E1065', outfitTrim: '#38BDF8', backdrop: 'cyber_grid' },
  },
  {
    id: 'ra_10_magma',
    name: 'Magma Core',
    styleTag: 'Helmeted',
    tagline: 'Glowing vents and volcanic downshifts.',
    unlock: { kind: 'wins', target: 11, label: 'Win 11 Races' },
    overrides: { headwear: 'helmet_carbon', headwearColor: '#290E08', visorTint: '#FB923C', collar: 'moto_leather', outfitColor: '#1C0D08', outfitTrim: '#F97316', backdrop: 'flame_arc' },
  },
  {
    id: 'ra_11_silvertongue',
    name: 'Silver Bullet',
    styleTag: 'Pro Driver',
    tagline: 'Chrome aero specialist breaking track records.',
    unlock: { kind: 'level', target: 6, label: 'Reach Level 6' },
    overrides: { headwear: 'helmet_retro', headwearColor: '#94A3B8', visorTint: '#0F172A', eyewear: 'pit_goggles', eyewearColor: '#38BDF8', collar: 'fia_suit', outfitColor: '#334155', outfitTrim: '#E2E8F0', backdrop: 'carbon_weave' },
  },
  {
    id: 'ra_12_amethyst',
    name: 'Amethyst',
    styleTag: 'Stylish',
    tagline: 'Royal violet finish with midnight swagger.',
    unlock: { kind: 'reputation', target: 1500, label: 'Reach 1,500 REP' },
    overrides: { faceShape: 'slender', hair: 'long_flow', hairColor: '#581C87', hairHighlight: '#E879F9', eyewear: 'round_tint', eyewearColor: '#C084FC', collar: 'trench', outfitColor: '#2E1065', accessory: 'chain_silver', backdrop: 'holo_prism' },
  },
  {
    id: 'ra_13_blitz',
    name: 'Blitz Surge',
    styleTag: 'Cyber Racer',
    tagline: 'Electric apex arcs under stormy skies.',
    unlock: { kind: 'drift', target: 10000, label: '10,000 Career Drift' },
    overrides: { hair: 'mohawk', hairColor: '#1E1B4B', hairHighlight: '#818CF8', eyewear: 'laser_lens', eyewearColor: '#818CF8', collar: 'cyber_shell', outfitColor: '#1E1B4B', outfitTrim: '#818CF8', backdrop: 'tunnel_rings' },
  },
  {
    id: 'ra_14_obsidian',
    name: 'Obsidian Zero',
    styleTag: 'Masked Driver',
    tagline: 'Forged carbon stealth on the final lap.',
    unlock: { kind: 'rivals', target: 4, label: 'Defeat 4 Rivals' },
    overrides: { headwear: 'helmet_full', headwearColor: '#09090B', visorTint: '#F59E0B', collar: 'cyber_shell', outfitColor: '#09090B', outfitTrim: '#F59E0B', backdrop: 'carbon_weave' },
  },
];

// ---------- CATEGORY 7: LEGENDARY AVATARS (13) ----------
const LEGEND_PALETTE: [string, string, string][] = [
  ['#3B2608', '#140C02', '#FBBF24'],
  ['#3A1414', '#140505', '#F59E0B'],
  ['#1E1B4B', '#09071A', '#FACC15'],
  ['#14292B', '#051012', '#FBBF24'],
  ['#2B142E', '#0F0510', '#FDE047'],
];

const LEGEND_SEEDS: SeedSpec[] = [
  {
    id: 'lg_01_crown_king',
    name: 'Street Sovereign',
    styleTag: 'Crown Legend',
    tagline: 'Ruler of every neon district in the city.',
    unlock: { kind: 'championships', target: 1, label: 'Win 1 Championship' },
    overrides: { headwear: 'helmet_cyber', headwearColor: '#1C1408', visorTint: '#FBBF24', collar: 'fur_collar', outfitColor: '#291D08', outfitTrim: '#FBBF24', accessory: 'chain_gold', backdrop: 'sunburst_gold' },
  },
  {
    id: 'lg_02_gold_oni',
    name: 'Gilded Oni',
    styleTag: 'Oni Legend',
    tagline: 'Gold-leafed mask forged for midnight kings.',
    unlock: { kind: 'rivals', target: 5, label: 'Defeat 5 Rivals' },
    overrides: { mask: 'oni_half', maskColor: '#D97706', hair: 'long_flow', hairColor: '#09090B', hairHighlight: '#FDE047', collar: 'fur_collar', outfitColor: '#1C1104', outfitTrim: '#FBBF24', backdrop: 'sunburst_gold' },
  },
  {
    id: 'lg_03_solar_apex',
    name: 'Solar Apex',
    styleTag: 'Legendary',
    tagline: 'Blinding gold visor slicing through twilight.',
    unlock: { kind: 'reputation', target: 2500, label: 'Reach 2,500 REP' },
    overrides: { headwear: 'helmet_full', headwearColor: '#F59E0B', visorTint: '#09090B', collar: 'fia_suit', outfitColor: '#18181B', outfitTrim: '#FBBF24', backdrop: 'flame_arc' },
  },
  {
    id: 'lg_04_tokyo_emperor',
    name: 'Tokyo Emperor',
    styleTag: 'Anime Legend',
    tagline: 'Untouchable ghost of the elevated loop.',
    unlock: { kind: 'wins', target: 20, label: 'Win 20 Races' },
    overrides: { faceShape: 'anime', hair: 'spiky_anime', hairColor: '#FFFFFF', hairHighlight: '#FBBF24', eyewear: 'laser_lens', eyewearColor: '#FBBF24', collar: 'trench', outfitColor: '#1F120A', outfitTrim: '#FBBF24', mark: 'scar_eye', backdrop: 'city_skyline' },
  },
  {
    id: 'lg_05_hyper_nova',
    name: 'Hypernova',
    styleTag: 'Future Legend',
    tagline: 'Pure plasma telemetry inside carbon armor.',
    unlock: { kind: 'level', target: 10, label: 'Reach Level 10' },
    overrides: { headwear: 'helmet_cyber', headwearColor: '#0F172A', visorTint: '#FDE047', collar: 'cyber_shell', outfitColor: '#1E1B4B', outfitTrim: '#FDE047', backdrop: 'holo_prism' },
  },
  {
    id: 'lg_06_valour',
    name: 'Champion Valour',
    styleTag: 'Motorsport',
    tagline: 'Grand Prix crown forged in pure grit.',
    unlock: { kind: 'championships', target: 2, label: 'Win 2 Championships' },
    overrides: { headwear: 'helmet_carbon', headwearColor: '#451A03', visorTint: '#FDE047', collar: 'fia_suit', outfitColor: '#78350F', outfitTrim: '#FDE047', backdrop: 'sunburst_gold' },
  },
  {
    id: 'lg_07_eclipse_queen',
    name: 'Eclipse Queen',
    styleTag: 'Legendary',
    tagline: 'Bends headlights and headlines at will.',
    unlock: { kind: 'reputation', target: 3200, label: 'Reach 3,200 REP' },
    overrides: { faceShape: 'sharp', hair: 'long_flow', hairColor: '#111827', hairHighlight: '#FBBF24', eyewear: 'neon_visor', eyewearColor: '#FBBF24', collar: 'fur_collar', outfitColor: '#2E1065', outfitTrim: '#FDE047', accessory: 'chain_gold', backdrop: 'holo_prism' },
  },
  {
    id: 'lg_08_midnight_monarch',
    name: 'Midnight Monarch',
    styleTag: 'Online Legend',
    tagline: 'Dominates live multiplayer grids worldwide.',
    unlock: { kind: 'mp_wins', target: 5, label: 'Win 5 Online Races' },
    overrides: { headwear: 'helmet_full', headwearColor: '#0B0D11', visorTint: '#FACC15', collar: 'trench', outfitColor: '#0B0D11', outfitTrim: '#FACC15', backdrop: 'tunnel_rings' },
  },
  {
    id: 'lg_09_drift_god',
    name: 'Drift Deity',
    styleTag: 'Drift Legend',
    tagline: 'Tire smoke paints gold across every canyon.',
    unlock: { kind: 'drift', target: 20000, label: '20,000 Career Drift' },
    overrides: { mask: 'oni_half', maskColor: '#F59E0B', headwear: 'bandana', headwearColor: '#18181B', hair: 'spiky_anime', hairColor: '#18181B', hairHighlight: '#F59E0B', collar: 'moto_leather', outfitColor: '#291D08', backdrop: 'smoke_plume' },
  },
  {
    id: 'lg_10_phoenix',
    name: 'Phoenix GT',
    styleTag: 'Legendary',
    tagline: 'Born from redline fire and checkered flags.',
    unlock: { kind: 'career', target: 8, label: 'Clear 8 Career Events' },
    overrides: { headwear: 'helmet_cyber', headwearColor: '#7F1D1D', visorTint: '#FDE047', collar: 'fia_suit', outfitColor: '#450A0A', outfitTrim: '#FBBF24', backdrop: 'flame_arc' },
  },
  {
    id: 'lg_11_diamond_ace',
    name: 'Diamond Ace',
    styleTag: 'Legendary',
    tagline: 'Crystal-clean lines, zero wasted motion.',
    unlock: { kind: 'reputation', target: 4000, label: 'Reach 4,000 REP' },
    overrides: { hair: 'slick_back', hairColor: '#F8FAFC', hairHighlight: '#38BDF8', eyewear: 'aviators', eyewearColor: '#FDE047', collar: 'trench', outfitColor: '#0F172A', outfitTrim: '#38BDF8', accessory: 'chain_gold', backdrop: 'holo_prism' },
  },
  {
    id: 'lg_12_shogun',
    name: 'Asphalt Shogun',
    styleTag: 'Oni Legend',
    tagline: 'Final boss of the midnight expressway.',
    unlock: { kind: 'rivals', target: 6, label: 'Defeat 6 Rivals' },
    overrides: { mask: 'oni_half', maskColor: '#991B1B', headwear: 'helmet_cyber', headwearColor: '#18181B', visorTint: '#FBBF24', collar: 'fur_collar', outfitColor: '#1C0D0A', outfitTrim: '#FBBF24', backdrop: 'sunburst_gold' },
  },
  {
    id: 'lg_13_eternal_king',
    name: 'Eternal King',
    styleTag: 'Ultimate',
    tagline: 'Immortalized in the Street Kings 2 Hall of Fame.',
    unlock: { kind: 'wins', target: 30, label: 'Win 30 Races' },
    overrides: { headwear: 'helmet_carbon', headwearColor: '#0B0D11', visorTint: '#FDE047', collar: 'cyber_shell', outfitColor: '#1F1605', outfitTrim: '#FDE047', backdrop: 'sunburst_gold' },
  },
];

export const AVATARS: AvatarDefinition[] = [
  ...STREET_SEEDS.map((s, i) => buildAvatar('Street Legends', i, s, 'Common', STREET_PALETTE, {})),
  ...PRO_SEEDS.map((s, i) => buildAvatar('Professional Racers', i, s, 'Common', PRO_PALETTE, {})),
  ...UNDER_SEEDS.map((s, i) => buildAvatar('Underground Racers', i, s, 'Common', UNDER_PALETTE, {})),
  ...CYBER_SEEDS.map((s, i) => buildAvatar('Futuristic Drivers', i, s, 'Common', CYBER_PALETTE, {})),
  ...ELITE_SEEDS.map((s, i) => buildAvatar('Elite Racers', i, s, 'Elite', ELITE_PALETTE, {})),
  ...RARE_SEEDS.map((s, i) => buildAvatar('Rare Avatars', i, s, 'Rare', RARE_PALETTE, {})),
  ...LEGEND_SEEDS.map((s, i) => buildAvatar('Legendary Avatars', i, s, 'Legendary', LEGEND_PALETTE, {})),
];

export const AVATAR_MAP: Record<string, AvatarDefinition> = Object.fromEntries(
  AVATARS.map((a) => [a.id, a])
);

export function getAvatarById(id?: string | null): AvatarDefinition {
  if (id && AVATAR_MAP[id]) return AVATAR_MAP[id];
  return AVATAR_MAP[DEFAULT_AVATAR_ID] || AVATARS[0];
}

export function getAvatarUnlockProgress(
  avatar: AvatarDefinition,
  save: PlayerSaveData,
  mpStats?: MultiplayerStats | null,
  achievements: string[] = []
): { unlocked: boolean; current: number; target: number; progressText: string } {
  const rule = avatar.unlock;
  const totalWins = save.stats.racesWon + (mpStats?.wins ?? 0);
  const totalRaces = save.stats.racesPlayed + (mpStats?.racesPlayed ?? 0);
  const totalChamps = save.wonChampionships.length + (mpStats?.championshipsWon ?? 0);

  switch (rule.kind) {
    case 'starter':
      return { unlocked: true, current: 1, target: 1, progressText: 'Unlocked' };
    case 'reputation': {
      const target = Number(rule.target);
      const current = save.reputation;
      return {
        unlocked: current >= target,
        current,
        target,
        progressText: `${Math.min(current, target).toLocaleString()} / ${target.toLocaleString()} REP`,
      };
    }
    case 'wins': {
      const target = Number(rule.target);
      return {
        unlocked: totalWins >= target,
        current: totalWins,
        target,
        progressText: `${Math.min(totalWins, target)} / ${target} Wins`,
      };
    }
    case 'races': {
      const target = Number(rule.target);
      return {
        unlocked: totalRaces >= target,
        current: totalRaces,
        target,
        progressText: `${Math.min(totalRaces, target)} / ${target} Races`,
      };
    }
    case 'rivals': {
      const target = Number(rule.target);
      const current = save.defeatedRivals.length;
      return {
        unlocked: current >= target,
        current,
        target,
        progressText: `${Math.min(current, target)} / ${target} Rivals`,
      };
    }
    case 'career': {
      const target = Number(rule.target);
      const current = save.completedCareerEvents.length;
      return {
        unlocked: current >= target,
        current,
        target,
        progressText: `${Math.min(current, target)} / ${target} Events`,
      };
    }
    case 'championships': {
      const target = Number(rule.target);
      return {
        unlocked: totalChamps >= target,
        current: totalChamps,
        target,
        progressText: `${Math.min(totalChamps, target)} / ${target} Titles`,
      };
    }
    case 'drift': {
      const target = Number(rule.target);
      const current = save.stats.totalDriftPoints;
      return {
        unlocked: current >= target,
        current,
        target,
        progressText: `${Math.min(current, target).toLocaleString()} / ${target.toLocaleString()} Drift`,
      };
    }
    case 'level': {
      const target = Number(rule.target);
      const current = save.level;
      return {
        unlocked: current >= target,
        current,
        target,
        progressText: `Lvl ${Math.min(current, target)} / ${target}`,
      };
    }
    case 'mp_wins': {
      const target = Number(rule.target);
      const current = mpStats?.wins ?? 0;
      return {
        unlocked: current >= target,
        current,
        target,
        progressText: `${Math.min(current, target)} / ${target} Online Wins`,
      };
    }
    case 'achievement': {
      const key = String(rule.target);
      const ok = achievements.includes(key);
      return { unlocked: ok, current: ok ? 1 : 0, target: 1, progressText: ok ? 'Earned' : rule.label };
    }
  }
}

export function getAvatarRarityColor(rarity: AvatarRarity): string {
  switch (rarity) {
    case 'Legendary':
      return '#FBBF24';
    case 'Elite':
      return '#E879F9';
    case 'Rare':
      return '#38BDF8';
    case 'Uncommon':
      return '#34D399';
    default:
      return '#94A3B8';
  }
}
