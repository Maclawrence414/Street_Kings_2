import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { LeaderboardPeriod, LeaderboardRecord } from '../types/game';
import { getPeriodKey } from './firebaseProfileService';

export async function fetchLeaderboard(period: LeaderboardPeriod): Promise<LeaderboardRecord[]> {
  const periodKey = getPeriodKey(period);
  try {
    const q = query(
      collection(db, 'leaderboardEntries'),
      where('isPublic', '==', true),
      where('period', '==', period),
      where('periodKey', '==', periodKey),
      orderBy('racingPoints', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardRecord);
  } catch (err) {
    // Fallback if composite index for periodKey + orderBy isn't built yet: filter/sort bounded slice safely
    try {
      const qFallback = query(
        collection(db, 'leaderboardEntries'),
        where('isPublic', '==', true),
        where('period', '==', period),
        limit(100)
      );
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((d) => d.data() as LeaderboardRecord)
        .filter((row) => row.periodKey === periodKey)
        .sort((a, b) => b.racingPoints - a.racingPoints)
        .slice(0, 50);
    } catch (innerErr) {
      handleFirestoreError(innerErr ?? err, OperationType.LIST, 'leaderboardEntries');
    }
  }
}
