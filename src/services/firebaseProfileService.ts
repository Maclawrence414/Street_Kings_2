import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { DEFAULT_AVATAR_ID } from '../data/avatars';
import { CARS, createDefaultCustomization } from '../data/cars';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  LeaderboardPeriod,
  MultiplayerRaceSummary,
  MultiplayerStats,
  PlayerSaveData,
  PublicProfileData,
} from '../types/game';
import {
  formatCooldownRemaining,
  getNicknameCooldownRemainingMs,
  nicknameToReservationId,
  validateNickname,
} from '../utils/nickname';
import { createInitialSaveData, xpForNextLevel } from '../utils/storage';

export interface CloudUserRecord {
  uid: string;
  username: string;
  usernameLower: string;
  avatarId: string;
  email?: string;
  lastNicknameChangeAt?: number;
  needsNicknameSetup?: boolean;
  achievements: string[];
  multiplayerStats: MultiplayerStats;
  saveData: PlayerSaveData;
}

export const DEFAULT_MULTIPLAYER_STATS: MultiplayerStats = {
  racesPlayed: 0,
  wins: 0,
  losses: 0,
  podiums: 0,
  rankedPoints: 1000,
  rankTitle: 'Underground Rookie',
  championshipsWon: 0,
  bestFinishStreak: 0,
  currentStreak: 0,
};

export function sanitizeFirestoreUsername(raw: string | null | undefined, fallbackSeed = 'Racer'): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_\- ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  if (cleaned.length >= 3) return cleaned;
  const suffix = fallbackSeed.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || '2077';
  return `Racer_${suffix}`.slice(0, 24);
}

export function sanitizeAvatarId(raw: unknown): string {
  if (typeof raw === 'string' && /^[a-zA-Z0-9_\-]+$/.test(raw) && raw.length <= 64) {
    return raw;
  }
  return DEFAULT_AVATAR_ID;
}

export function getPeriodKey(period: LeaderboardPeriod, now = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  if (period === 'daily') return `${year}-${month}-${day}`;
  if (period === 'weekly') {
    const startOfYear = new Date(Date.UTC(year, 0, 1));
    const days = Math.floor((now.getTime() - startOfYear.getTime()) / 86400000);
    const week = Math.ceil((days + startOfYear.getUTCDay() + 1) / 7);
    return `${year}-W${String(week).padStart(2, '0')}`;
  }
  return 'all_time';
}

export async function checkNicknameAvailability(
  rawNickname: string,
  currentUid?: string
): Promise<{ available: boolean; error?: string; normalized: string; reservationId: string }> {
  const check = validateNickname(rawNickname);
  const reservationId = nicknameToReservationId(check.normalized);
  if (!check.valid) {
    return { available: false, error: check.error, normalized: check.normalized, reservationId };
  }
  if (!reservationId || !/^[a-zA-Z0-9_\-]+$/.test(reservationId)) {
    return {
      available: false,
      error: 'Nickname contains unsupported characters.',
      normalized: check.normalized,
      reservationId,
    };
  }
  if (!currentUid) {
    return { available: true, normalized: check.normalized, reservationId };
  }
  try {
    const snap = await getDoc(doc(db, 'nicknames', reservationId));
    if (!snap.exists()) {
      return { available: true, normalized: check.normalized, reservationId };
    }
    const data = snap.data();
    if (data?.uid === currentUid) {
      return { available: true, normalized: check.normalized, reservationId };
    }
    return {
      available: false,
      error: 'That racing nickname is already taken.',
      normalized: check.normalized,
      reservationId,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to check nickname right now.';
    return { available: false, error: message, normalized: check.normalized, reservationId };
  }
}

export async function claimOrChangeNickname(params: {
  uid: string;
  newNickname: string;
  currentNickname?: string;
  isInitialSetup?: boolean;
}): Promise<{ nickname: string; nicknameLower: string; lastNicknameChangeAt: number }> {
  const { uid, newNickname, currentNickname, isInitialSetup = false } = params;
  const check = validateNickname(newNickname);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid nickname.');
  }

  const nextName = check.normalized;
  const nextLower = nextName.toLowerCase();
  const nextResId = nicknameToReservationId(nextName);
  const oldResId = currentNickname ? nicknameToReservationId(currentNickname) : null;
  const nowMs = Date.now();

  const userRef = doc(db, 'users', uid);
  const publicRef = doc(db, 'publicProfiles', uid);
  const nextNickRef = doc(db, 'nicknames', nextResId);
  const oldNickRef = oldResId && oldResId !== nextResId ? doc(db, 'nicknames', oldResId) : null;

  try {
    await runTransaction(db, async (tx) => {
      // Firestore requires ALL reads to execute before ANY write in a transaction.
      const userSnap = await tx.get(userRef);
      const nextNickSnap = await tx.get(nextNickRef);
      const oldNickSnap = oldNickRef ? await tx.get(oldNickRef) : null;
      const pubSnap = await tx.get(publicRef);

      if (!userSnap.exists()) {
        throw new Error('Driver profile not found. Please sign in again.');
      }
      const userData = userSnap.data();

      // Enforce cooldown if this is a subsequent nickname change
      if (!isInitialSetup) {
        const prevChangedAt =
          typeof userData.lastNicknameChangeAt === 'number' ? userData.lastNicknameChangeAt : null;
        const remaining = getNicknameCooldownRemainingMs(prevChangedAt);
        if (remaining > 0 && userData.usernameLower !== nextLower) {
          throw new Error(`Nickname change available in ${formatCooldownRemaining(remaining)}.`);
        }
      }

      if (nextNickSnap.exists() && nextNickSnap.data()?.uid !== uid) {
        throw new Error('That racing nickname is already taken.');
      }

      const canDeleteOld = Boolean(oldNickRef && oldNickSnap?.exists() && oldNickSnap.data()?.uid === uid);

      if (!nextNickSnap.exists()) {
        tx.set(nextNickRef, {
          uid,
          nickname: nextName,
          nicknameLower: nextLower,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(nextNickRef, {
          nickname: nextName,
          nicknameLower: nextLower,
          updatedAt: serverTimestamp(),
        });
      }

      if (oldNickRef && canDeleteOld) {
        tx.delete(oldNickRef);
      }

      tx.update(userRef, {
        username: nextName,
        usernameLower: nextLower,
        nicknameClaimed: true,
        lastNicknameChangeAt: nowMs,
        updatedAt: serverTimestamp(),
      });

      if (pubSnap.exists()) {
        tx.update(publicRef, {
          username: nextName,
          usernameLower: nextLower,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('already taken') || err.message.includes('available in') || err.message.includes('not found'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `nicknames/${nextResId}`);
  }

  // Best-effort sync to current leaderboard period docs so rankings show new nickname immediately
  const periods: LeaderboardPeriod[] = ['daily', 'weekly', 'all_time'];
  await Promise.all(
    periods.map(async (period) => {
      const entryId = `${period}_${getPeriodKey(period)}_${uid}`;
      try {
        const ref = doc(db, 'leaderboardEntries', entryId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            username: nextName,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal if user hasn't raced in this period yet
      }
    })
  );

  return { nickname: nextName, nicknameLower: nextLower, lastNicknameChangeAt: nowMs };
}

function mergeSaves(localSave: PlayerSaveData, cloudDoc: Record<string, unknown>): PlayerSaveData {
  const initial = createInitialSaveData();
  const cloudOwned = (cloudDoc.ownedCars as PlayerSaveData['ownedCars']) || {};
  const mergedOwned = {
    ...initial.ownedCars,
    ...localSave.ownedCars,
    ...cloudOwned,
  };

  const localTotalScore = localSave.cash + localSave.reputation * 2 + localSave.stats.racesPlayed * 500;
  const cloudCash = typeof cloudDoc.cash === 'number' ? cloudDoc.cash : 0;
  const cloudRep = typeof cloudDoc.reputation === 'number' ? cloudDoc.reputation : 0;
  const cloudStats = (cloudDoc.stats as Partial<PlayerSaveData['stats']>) || {};
  const cloudTotalScore = cloudCash + cloudRep * 2 + (cloudStats.racesPlayed || 0) * 500;
  const preferCloud = cloudTotalScore >= localTotalScore;

  const unlockedDrivers = Array.from(
    new Set([
      ...(localSave.unlockedDrivers || []),
      ...((Array.isArray(cloudDoc.unlockedDrivers) ? cloudDoc.unlockedDrivers : []) as string[]),
    ])
  );
  const defeatedRivals = Array.from(
    new Set([
      ...(localSave.defeatedRivals || []),
      ...((Array.isArray(cloudDoc.defeatedRivals) ? cloudDoc.defeatedRivals : []) as string[]),
    ])
  );
  const completedCareerEvents = Array.from(
    new Set([
      ...(localSave.completedCareerEvents || []),
      ...((Array.isArray(cloudDoc.completedCareerEvents) ? cloudDoc.completedCareerEvents : []) as string[]),
    ])
  );
  const wonChampionships = Array.from(
    new Set([
      ...(localSave.wonChampionships || []),
      ...((Array.isArray(cloudDoc.wonChampionships) ? cloudDoc.wonChampionships : []) as string[]),
    ])
  );
  const unlockedCosmetics = Array.from(
    new Set([
      ...(localSave.unlockedCosmetics || []),
      ...((Array.isArray(cloudDoc.unlockedCosmetics) ? cloudDoc.unlockedCosmetics : []) as string[]),
    ])
  );

  const resolvedAvatarId =
    typeof cloudDoc.avatarId === 'string' && cloudDoc.avatarId.trim()
      ? sanitizeAvatarId(cloudDoc.avatarId)
      : sanitizeAvatarId(localSave.avatarId);

  return {
    cash: preferCloud ? cloudCash : Math.max(cloudCash, localSave.cash),
    reputation: preferCloud ? cloudRep : Math.max(cloudRep, localSave.reputation),
    xp: typeof cloudDoc.xp === 'number' && preferCloud ? cloudDoc.xp : localSave.xp,
    level: typeof cloudDoc.level === 'number' ? Math.max(cloudDoc.level, localSave.level) : localSave.level,
    avatarId: resolvedAvatarId,
    nickname: typeof cloudDoc.username === 'string' ? cloudDoc.username : localSave.nickname,
    lastNicknameChangeAt:
      typeof cloudDoc.lastNicknameChangeAt === 'number'
        ? cloudDoc.lastNicknameChangeAt
        : localSave.lastNicknameChangeAt,
    activeCarId:
      preferCloud && typeof cloudDoc.activeCarId === 'string' && mergedOwned[cloudDoc.activeCarId]
        ? cloudDoc.activeCarId
        : localSave.activeCarId,
    ownedCars: mergedOwned,
    activeDriverId:
      preferCloud && typeof cloudDoc.activeDriverId === 'string' ? cloudDoc.activeDriverId : localSave.activeDriverId,
    unlockedDrivers,
    driverCustomization:
      preferCloud && cloudDoc.driverCustomization
        ? (cloudDoc.driverCustomization as PlayerSaveData['driverCustomization'])
        : localSave.driverCustomization,
    defeatedRivals,
    completedCareerEvents,
    wonChampionships,
    bestLapTimes: {
      ...localSave.bestLapTimes,
      ...((cloudDoc.bestLapTimes as Record<string, number>) || {}),
    },
    bestDriftScores: {
      ...localSave.bestDriftScores,
      ...((cloudDoc.bestDriftScores as Record<string, number>) || {}),
    },
    unlockedCosmetics,
    stats: {
      ...initial.stats,
      ...localSave.stats,
      ...(preferCloud ? cloudStats : {}),
    },
    settings: {
      ...initial.settings,
      ...localSave.settings,
      ...((cloudDoc.settings as Partial<PlayerSaveData['settings']>) || {}),
    },
  };
}

export async function bootstrapCloudUserAccount(
  user: User,
  localSave: PlayerSaveData,
  preferredUsername?: string
): Promise<CloudUserRecord> {
  const userRef = doc(db, 'users', user.uid);
  const publicRef = doc(db, 'publicProfiles', user.uid);

  let existingUserData: Record<string, unknown> | null = null;
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      existingUserData = snap.data();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
  }

  const chosenName = sanitizeFirestoreUsername(
    preferredUsername ||
      (existingUserData?.username as string | undefined) ||
      user.displayName ||
      `Racer_${user.uid.slice(0, 6)}`,
    user.uid
  );

  let mergedSave: PlayerSaveData;
  let mpStats: MultiplayerStats = { ...DEFAULT_MULTIPLAYER_STATS };
  let achievements: string[] = [];
  let needsNicknameSetup = false;
  let lastNicknameChangeAt: number | undefined;

  if (!existingUserData) {
    let resolvedNewName = chosenName;
    let hasCustomFromRegister = Boolean(preferredUsername && validateNickname(preferredUsername).valid);
    let nicknameResIdToClaim: string | null = null;

    if (hasCustomFromRegister) {
      const candidateResId = nicknameToReservationId(resolvedNewName);
      try {
        const nickSnap = await getDoc(doc(db, 'nicknames', candidateResId));
        if (nickSnap.exists() && nickSnap.data()?.uid !== user.uid) {
          resolvedNewName = sanitizeFirestoreUsername(`Racer_${user.uid.slice(0, 6)}`, user.uid);
          hasCustomFromRegister = false;
        } else {
          nicknameResIdToClaim = candidateResId;
        }
      } catch {
        resolvedNewName = sanitizeFirestoreUsername(`Racer_${user.uid.slice(0, 6)}`, user.uid);
        hasCustomFromRegister = false;
      }
    }

    mergedSave = {
      ...localSave,
      avatarId: sanitizeAvatarId(localSave.avatarId),
      nickname: resolvedNewName,
    };
    const activeCar = CARS.find((c) => c.id === mergedSave.activeCarId) || CARS[0];
    const carCustom = mergedSave.ownedCars[activeCar.id]?.customization || createDefaultCustomization(activeCar);
    needsNicknameSetup = !hasCustomFromRegister;

    // Reserve nickname cleanly BEFORE marking nicknameClaimed: true
    if (hasCustomFromRegister && nicknameResIdToClaim) {
      try {
        await setDoc(doc(db, 'nicknames', nicknameResIdToClaim), {
          uid: user.uid,
          nickname: resolvedNewName,
          nicknameLower: resolvedNewName.toLowerCase(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        resolvedNewName = sanitizeFirestoreUsername(`Racer_${user.uid.slice(0, 6)}`, user.uid);
        mergedSave.nickname = resolvedNewName;
        hasCustomFromRegister = false;
        needsNicknameSetup = true;
      }
    }

    try {
      await setDoc(userRef, {
        uid: user.uid,
        username: resolvedNewName,
        usernameLower: resolvedNewName.toLowerCase(),
        avatarId: mergedSave.avatarId,
        nicknameClaimed: hasCustomFromRegister,
        ...(user.email ? { email: user.email } : {}),
        cash: Math.round(mergedSave.cash),
        reputation: Math.round(mergedSave.reputation),
        xp: Math.round(mergedSave.xp),
        level: Math.max(1, Math.round(mergedSave.level)),
        activeCarId: mergedSave.activeCarId,
        activeDriverId: mergedSave.activeDriverId,
        ownedCars: mergedSave.ownedCars,
        unlockedDrivers: mergedSave.unlockedDrivers.slice(0, 20),
        driverCustomization: mergedSave.driverCustomization,
        defeatedRivals: mergedSave.defeatedRivals.slice(0, 32),
        completedCareerEvents: mergedSave.completedCareerEvents.slice(0, 64),
        wonChampionships: mergedSave.wonChampionships.slice(0, 24),
        bestLapTimes: mergedSave.bestLapTimes,
        bestDriftScores: mergedSave.bestDriftScores,
        unlockedCosmetics: mergedSave.unlockedCosmetics.slice(0, 128),
        achievements: [],
        stats: mergedSave.stats,
        multiplayerStats: mpStats,
        settings: mergedSave.settings,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
    }

    try {
      await setDoc(publicRef, {
        uid: user.uid,
        isPublic: true,
        username: resolvedNewName,
        usernameLower: resolvedNewName.toLowerCase(),
        avatarId: mergedSave.avatarId,
        ...(user.photoURL ? { avatarUrl: user.photoURL.slice(0, 300) } : {}),
        activeCarId: activeCar.id,
        activeCarName: `${activeCar.brand} ${activeCar.name}`,
        carCustom,
        activeDriverId: mergedSave.activeDriverId,
        driverCustomization: mergedSave.driverCustomization,
        favoriteVehicle: `${activeCar.brand} ${activeCar.name}`,
        rankTitle: mpStats.rankTitle,
        racingPoints: mpStats.rankedPoints,
        wins: 0,
        losses: 0,
        totalRaces: 0,
        championshipsWon: mergedSave.wonChampionships.length,
        achievements: [],
        level: Math.max(1, mergedSave.level),
        reputation: Math.round(mergedSave.reputation),
        isOnline: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `publicProfiles/${user.uid}`);
    }
  } else {
    mergedSave = mergeSaves(localSave, existingUserData);
    mergedSave.avatarId = sanitizeAvatarId(mergedSave.avatarId);
    mergedSave.nickname = chosenName;
    mpStats = {
      ...DEFAULT_MULTIPLAYER_STATS,
      ...((existingUserData.multiplayerStats as Partial<MultiplayerStats>) || {}),
    };
    achievements = Array.isArray(existingUserData.achievements) ? (existingUserData.achievements as string[]) : [];
    lastNicknameChangeAt =
      typeof existingUserData.lastNicknameChangeAt === 'number'
        ? existingUserData.lastNicknameChangeAt
        : undefined;
    needsNicknameSetup = existingUserData.nicknameClaimed === false;

    const activeCar = CARS.find((c) => c.id === mergedSave.activeCarId) || CARS[0];
    const carCustom = mergedSave.ownedCars[activeCar.id]?.customization || createDefaultCustomization(activeCar);
    try {
      const pubSnap = await getDoc(publicRef);
      if (!pubSnap.exists()) {
        await setDoc(publicRef, {
          uid: user.uid,
          isPublic: true,
          username: chosenName,
          usernameLower: chosenName.toLowerCase(),
          avatarId: mergedSave.avatarId,
          ...(user.photoURL ? { avatarUrl: user.photoURL.slice(0, 300) } : {}),
          activeCarId: activeCar.id,
          activeCarName: `${activeCar.brand} ${activeCar.name}`,
          carCustom,
          activeDriverId: mergedSave.activeDriverId,
          driverCustomization: mergedSave.driverCustomization,
          favoriteVehicle: `${activeCar.brand} ${activeCar.name}`,
          rankTitle: mpStats.rankTitle,
          racingPoints: mpStats.rankedPoints,
          wins: mpStats.wins,
          losses: mpStats.losses,
          totalRaces: mpStats.racesPlayed,
          championshipsWon: mergedSave.wonChampionships.length + mpStats.championshipsWon,
          achievements: achievements.slice(0, 40),
          level: Math.max(1, mergedSave.level),
          reputation: Math.round(mergedSave.reputation),
          isOnline: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(publicRef, {
          avatarId: mergedSave.avatarId,
          activeCarId: activeCar.id,
          activeCarName: `${activeCar.brand} ${activeCar.name}`,
          carCustom,
          activeDriverId: mergedSave.activeDriverId,
          driverCustomization: mergedSave.driverCustomization,
          favoriteVehicle: `${activeCar.brand} ${activeCar.name}`,
          level: Math.max(1, mergedSave.level),
          reputation: Math.round(mergedSave.reputation),
          isOnline: true,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `publicProfiles/${user.uid}`);
    }
  }

  const finalName = mergedSave.nickname || chosenName;
  return {
    uid: user.uid,
    username: finalName,
    usernameLower: finalName.toLowerCase(),
    avatarId: sanitizeAvatarId(mergedSave.avatarId),
    email: user.email || undefined,
    lastNicknameChangeAt,
    needsNicknameSetup,
    achievements,
    multiplayerStats: mpStats,
    saveData: mergedSave,
  };
}

export async function syncSaveToCloud(
  uid: string,
  username: string,
  saveData: PlayerSaveData,
  mpStats: MultiplayerStats,
  achievements: string[],
  avatarUrl?: string
): Promise<void> {
  const cleanName = sanitizeFirestoreUsername(username, uid);
  const avatarId = sanitizeAvatarId(saveData.avatarId);
  const activeCar = CARS.find((c) => c.id === saveData.activeCarId) || CARS[0];
  const carCustom = saveData.ownedCars[activeCar.id]?.customization || createDefaultCustomization(activeCar);

  try {
    await updateDoc(doc(db, 'users', uid), {
      username: cleanName,
      usernameLower: cleanName.toLowerCase(),
      avatarId,
      cash: Math.max(0, Math.round(saveData.cash)),
      reputation: Math.max(0, Math.round(saveData.reputation)),
      xp: Math.max(0, Math.round(saveData.xp)),
      level: Math.max(1, Math.round(saveData.level)),
      activeCarId: saveData.activeCarId,
      activeDriverId: saveData.activeDriverId,
      ownedCars: saveData.ownedCars,
      unlockedDrivers: saveData.unlockedDrivers.slice(0, 20),
      driverCustomization: saveData.driverCustomization,
      defeatedRivals: saveData.defeatedRivals.slice(0, 32),
      completedCareerEvents: saveData.completedCareerEvents.slice(0, 64),
      wonChampionships: saveData.wonChampionships.slice(0, 24),
      bestLapTimes: saveData.bestLapTimes,
      bestDriftScores: saveData.bestDriftScores,
      unlockedCosmetics: saveData.unlockedCosmetics.slice(0, 128),
      achievements: achievements.slice(0, 40),
      stats: saveData.stats,
      multiplayerStats: mpStats,
      settings: saveData.settings,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }

  try {
    await updateDoc(doc(db, 'publicProfiles', uid), {
      username: cleanName,
      usernameLower: cleanName.toLowerCase(),
      avatarId,
      ...(avatarUrl ? { avatarUrl: avatarUrl.slice(0, 300) } : {}),
      activeCarId: activeCar.id,
      activeCarName: `${activeCar.brand} ${activeCar.name}`,
      carCustom,
      activeDriverId: saveData.activeDriverId,
      driverCustomization: saveData.driverCustomization,
      favoriteVehicle: `${activeCar.brand} ${activeCar.name}`,
      rankTitle: mpStats.rankTitle,
      racingPoints: Math.max(0, mpStats.rankedPoints),
      wins: Math.max(0, mpStats.wins),
      losses: Math.max(0, mpStats.losses),
      totalRaces: Math.max(0, mpStats.racesPlayed),
      championshipsWon: saveData.wonChampionships.length + mpStats.championshipsWon,
      achievements: achievements.slice(0, 40),
      level: Math.max(1, saveData.level),
      reputation: Math.max(0, Math.round(saveData.reputation)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${uid}`);
  }
}

export async function syncAvatarToLeaderboard(uid: string, avatarId: string): Promise<void> {
  const cleanAvatarId = sanitizeAvatarId(avatarId);
  const periods: LeaderboardPeriod[] = ['daily', 'weekly', 'all_time'];
  await Promise.all(
    periods.map(async (period) => {
      const entryId = `${period}_${getPeriodKey(period)}_${uid}`;
      try {
        const ref = doc(db, 'leaderboardEntries', entryId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            avatarId: cleanAvatarId,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal if user hasn't raced in this period yet
      }
    })
  );
}

export async function setOnlineStatus(uid: string, isOnline: boolean, currentRoomId = ''): Promise<void> {
  try {
    await updateDoc(doc(db, 'publicProfiles', uid), {
      isOnline,
      currentRoomId: currentRoomId.slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal during unload/sign-out
  }
}

export async function getPublicProfile(uid: string): Promise<PublicProfileData | null> {
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid));
    if (!snap.exists()) return null;
    return snap.data() as PublicProfileData;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `publicProfiles/${uid}`);
  }
}

export async function searchPublicProfiles(term: string): Promise<PublicProfileData[]> {
  const clean = term.trim().toLowerCase();
  try {
    const col = collection(db, 'publicProfiles');
    const q = clean
      ? query(
          col,
          where('isPublic', '==', true),
          where('usernameLower', '>=', clean),
          where('usernameLower', '<=', `${clean}\uf8ff`),
          limit(24)
        )
      : query(col, where('isPublic', '==', true), orderBy('racingPoints', 'desc'), limit(24));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicProfileData);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'publicProfiles');
  }
}

export async function recordVerifiedMultiplayerResult(
  uid: string,
  username: string,
  localSave: PlayerSaveData,
  prevMpStats: MultiplayerStats,
  prevAchievements: string[],
  summary: MultiplayerRaceSummary,
  avatarUrl?: string
): Promise<{
  nextSave: PlayerSaveData;
  nextMpStats: MultiplayerStats;
  nextAchievements: string[];
}> {
  const myEntry = summary.results.find((r) => r.uid === uid);
  if (!myEntry) {
    return { nextSave: localSave, nextMpStats: prevMpStats, nextAchievements: prevAchievements };
  }

  let cash = localSave.cash + myEntry.cashEarned;
  let rep = localSave.reputation + myEntry.repEarned;
  let xp = localSave.xp + myEntry.xpEarned;
  let level = localSave.level;
  while (xp >= xpForNextLevel(level)) {
    xp -= xpForNextLevel(level);
    level += 1;
  }

  const won = !myEntry.dnf && myEntry.position === 1;
  const podium = !myEntry.dnf && myEntry.position <= 3;
  const nextStreak = won ? prevMpStats.currentStreak + 1 : 0;

  const unlockedCosmetics =
    myEntry.unlockedCosmetic && !localSave.unlockedCosmetics.includes(myEntry.unlockedCosmetic)
      ? [...localSave.unlockedCosmetics, myEntry.unlockedCosmetic]
      : localSave.unlockedCosmetics;

  const nextSave: PlayerSaveData = {
    ...localSave,
    cash,
    reputation: rep,
    xp,
    level,
    unlockedCosmetics,
    stats: {
      ...localSave.stats,
      racesPlayed: localSave.stats.racesPlayed + 1,
      racesWon: localSave.stats.racesWon + (won ? 1 : 0),
      highestSpeedKmh: Math.max(localSave.stats.highestSpeedKmh, myEntry.topSpeedKmh),
      totalCashEarned: localSave.stats.totalCashEarned + myEntry.cashEarned,
    },
  };

  const nextAchievements = Array.from(
    new Set([
      ...prevAchievements,
      ...myEntry.unlockedAchievements,
      ...(nextStreak >= 3 ? ['MP_WIN_STREAK_3'] : []),
    ])
  ).slice(0, 40);

  const nextMpStats: MultiplayerStats = {
    racesPlayed: prevMpStats.racesPlayed + 1,
    wins: prevMpStats.wins + (won ? 1 : 0),
    losses: prevMpStats.losses + (won ? 0 : 1),
    podiums: prevMpStats.podiums + (podium ? 1 : 0),
    rankedPoints: myEntry.newPoints,
    rankTitle: myEntry.newRankTitle,
    championshipsWon: prevMpStats.championshipsWon + (won && summary.mode === 'ranked' ? 1 : 0),
    bestFinishStreak: Math.max(prevMpStats.bestFinishStreak, nextStreak),
    currentStreak: nextStreak,
  };

  await syncSaveToCloud(uid, username, nextSave, nextMpStats, nextAchievements, avatarUrl);

  const winRate =
    nextMpStats.racesPlayed > 0
      ? Math.round((nextMpStats.wins / nextMpStats.racesPlayed) * 100)
      : 0;
  const avatarId = sanitizeAvatarId(nextSave.avatarId);

  const periods: LeaderboardPeriod[] = ['daily', 'weekly', 'all_time'];
  for (const period of periods) {
    const periodKey = getPeriodKey(period);
    const entryId = `${period}_${periodKey}_${uid}`;
    const ref = doc(db, 'leaderboardEntries', entryId);
    try {
      const existing = await getDoc(ref);
      const baseData = {
        username: sanitizeFirestoreUsername(username, uid),
        avatarId,
        ...(avatarUrl ? { avatarUrl: avatarUrl.slice(0, 300) } : {}),
        activeCarId: nextSave.activeCarId,
        rankTitle: nextMpStats.rankTitle,
        racingPoints: nextMpStats.rankedPoints,
        wins: nextMpStats.wins,
        losses: nextMpStats.losses,
        totalRaces: nextMpStats.racesPlayed,
        championshipsWon: nextSave.wonChampionships.length + nextMpStats.championshipsWon,
        winRate,
        updatedAt: serverTimestamp(),
      };
      if (!existing.exists()) {
        await setDoc(ref, {
          entryId,
          uid,
          isPublic: true,
          period,
          periodKey,
          ...baseData,
        });
      } else {
        await updateDoc(ref, baseData);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `leaderboardEntries/${entryId}`);
    }
  }

  try {
    const historyRef = doc(db, 'raceHistory', summary.raceId);
    const histSnap = await getDoc(historyRef);
    if (!histSnap.exists()) {
      await setDoc(historyRef, {
        raceId: summary.raceId,
        roomId: summary.roomId,
        mode: summary.mode,
        environmentId: summary.environmentId,
        laps: summary.laps,
        winnerId: summary.winnerId,
        participantIds: summary.results.map((r) => r.uid),
        results: summary.results,
        serverSignature: summary.serverSignature,
        createdAt: serverTimestamp(),
      });
    }
  } catch {
    // Another participant may have written the immutable race record first; ignore benign race
  }

  return { nextSave, nextMpStats, nextAchievements };
}
