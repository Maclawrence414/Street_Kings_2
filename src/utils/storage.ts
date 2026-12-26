import { DEFAULT_AVATAR_ID } from '../data/avatars';
import { CARS, createDefaultCustomization, DEFAULT_UPGRADES } from '../data/cars';
import { createDefaultDriverCustomization, DRIVER_BUILDS } from '../data/characters';
import { GameSettings, PlayerSaveData } from '../types/game';

const STORAGE_KEY = 'street_kings_2_save_v1';
const LEGACY_KEYS = ['street_king_2_save_v1', 'street_kings_save_v1'];

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.7,
  sfxVolume: 0.8,
  musicVolume: 0.55,
  musicEnabled: true,
  musicCategory: 'all',
  musicShuffle: false,
  musicRepeat: 'all',
  touchControls: 'auto',
  particleQuality: 'high',
  graphicsQuality: 'auto',
  targetFps: 0,
  showFpsCounter: false,
  showSpeedLines: true,
  cameraShake: true,
  minimapVisible: true,
  tutorialCompleted: false,
};

export function createInitialSaveData(): PlayerSaveData {
  const starterCar = CARS[0];
  const starterDriver = DRIVER_BUILDS[0];
  return {
    cash: 2500,
    reputation: 0,
    xp: 0,
    level: 1,
    avatarId: DEFAULT_AVATAR_ID,
    activeCarId: starterCar.id,
    ownedCars: {
      [starterCar.id]: {
        carId: starterCar.id,
        upgrades: { ...DEFAULT_UPGRADES },
        customization: createDefaultCustomization(starterCar),
      },
    },
    activeDriverId: starterDriver.id,
    unlockedDrivers: [starterDriver.id],
    driverCustomization: createDefaultDriverCustomization(starterDriver.id),
    defeatedRivals: [],
    completedCareerEvents: [],
    wonChampionships: [],
    bestLapTimes: {},
    bestDriftScores: {},
    unlockedCosmetics: [],
    stats: {
      racesPlayed: 0,
      racesWon: 0,
      rivalsDefeated: 0,
      totalDistanceKm: 0,
      highestSpeedKmh: 0,
      totalDriftPoints: 0,
      nearMisses: 0,
      takedowns: 0,
      totalCashEarned: 0,
    },
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadSaveData(): PlayerSaveData {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      LEGACY_KEYS.map((k) => localStorage.getItem(k)).find((v) => v !== null) ||
      null;
    if (!raw) return createInitialSaveData();
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
    const initial = createInitialSaveData();
    return {
      ...initial,
      ...parsed,
      avatarId: typeof parsed.avatarId === 'string' && parsed.avatarId.trim() ? parsed.avatarId : DEFAULT_AVATAR_ID,
      ownedCars: {
        ...initial.ownedCars,
        ...(parsed.ownedCars || {}),
      },
      unlockedDrivers:
        Array.isArray(parsed.unlockedDrivers) && parsed.unlockedDrivers.length > 0
          ? parsed.unlockedDrivers
          : initial.unlockedDrivers,
      driverCustomization: {
        ...initial.driverCustomization,
        ...(parsed.driverCustomization || {}),
      },
      stats: {
        ...initial.stats,
        ...(parsed.stats || {}),
      },
      settings: {
        ...initial.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return createInitialSaveData();
  }
}

export function persistSaveData(data: PlayerSaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export function resetSaveData(): PlayerSaveData {
  const fresh = createInitialSaveData();
  persistSaveData(fresh);
  return fresh;
}

export function xpForNextLevel(level: number): number {
  return Math.round(500 * Math.pow(1.28, level - 1));
}
