export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
export type LegacyDifficultyLevel = 'Rookie' | 'Pro' | 'Elite' | 'King';
export type AnyDifficultyLevel = DifficultyLevel | LegacyDifficultyLevel;

export const DIFFICULTY_LEVELS: DifficultyLevel[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
  'Expert',
];

export function normalizeDifficulty(diff?: AnyDifficultyLevel | string): DifficultyLevel {
  switch (diff) {
    case 'Beginner':
    case 'Rookie':
      return 'Beginner';
    case 'Intermediate':
    case 'Pro':
      return 'Intermediate';
    case 'Advanced':
    case 'Elite':
      return 'Advanced';
    case 'Expert':
    case 'King':
      return 'Expert';
    default:
      return 'Intermediate';
  }
}

export function getDifficultyMeta(diff: AnyDifficultyLevel): {
  level: DifficultyLevel;
  description: string;
  basePace: number;
  cornerSkill: number;
  nitroSkill: number;
  overtakeAggression: number;
  defenseSkill: number;
  mistakeRate: number;
  rewardMult: number;
  adaptiveMin: number;
  adaptiveMax: number;
} {
  const level = normalizeDifficulty(diff);
  switch (level) {
    case 'Beginner':
      return {
        level,
        description: 'Forgiving AI lines, gentle braking, room to learn corners.',
        basePace: 0.78,
        cornerSkill: 0.62,
        nitroSkill: 0.4,
        overtakeAggression: 0.35,
        defenseSkill: 0.15,
        mistakeRate: 0.14,
        rewardMult: 0.9,
        adaptiveMin: 0.92,
        adaptiveMax: 1.03,
      };
    case 'Intermediate':
      return {
        level,
        description: 'Balanced street racers that brake smartly and pass traffic.',
        basePace: 0.89,
        cornerSkill: 0.78,
        nitroSkill: 0.65,
        overtakeAggression: 0.62,
        defenseSkill: 0.42,
        mistakeRate: 0.07,
        rewardMult: 1.15,
        adaptiveMin: 0.94,
        adaptiveMax: 1.06,
      };
    case 'Advanced':
      return {
        level,
        description: 'Sharp apex lines, aggressive overtakes, and smart nitro timing.',
        basePace: 0.97,
        cornerSkill: 0.9,
        nitroSkill: 0.85,
        overtakeAggression: 0.82,
        defenseSkill: 0.72,
        mistakeRate: 0.03,
        rewardMult: 1.4,
        adaptiveMin: 0.97,
        adaptiveMax: 1.08,
      };
    case 'Expert':
      return {
        level,
        description: 'Relentless P1 battles, late braking, defensive blocking, near-zero errors.',
        basePace: 1.04,
        cornerSkill: 0.98,
        nitroSkill: 0.96,
        overtakeAggression: 0.95,
        defenseSkill: 0.9,
        mistakeRate: 0.01,
        rewardMult: 1.75,
        adaptiveMin: 1.0,
        adaptiveMax: 1.1,
      };
  }
}
