import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  EnvironmentId,
  MultiplayerFinishEntry,
  MultiplayerModeId,
  MultiplayerParticipant,
  MultiplayerRaceSummary,
  MultiplayerRacerSync,
  MultiplayerRoomSettings,
  MultiplayerRoomState,
  PublicRoomListing,
  RoomInviteNotice,
  RoomStatus,
  RoomVisibility,
} from '../types/game';
import type { ClientIdentityPayload } from './multiplayerClient';

const VALID_ENVS: EnvironmentId[] = [
  'downtown',
  'industrial',
  'highway',
  'tunnel',
  'coastal',
  'suburban',
  'mountain',
  'nightlife',
];

const VALID_MODES: MultiplayerModeId[] = [
  'quick_match',
  'private_room',
  'public_room',
  'friend_race',
  'ranked',
  'custom',
];

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function computeRankTitle(points: number): string {
  if (points >= 2400) return 'Street King';
  if (points >= 1900) return 'Apex Legend';
  if (points >= 1500) return 'Midnight Ace';
  if (points >= 1200) return 'District Pro';
  if (points >= 950) return 'Street Challenger';
  return 'Underground Rookie';
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 48);
}

function generateRoomCode(): string {
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

function sanitizeId(raw: string | undefined, fallback: string, maxLen = 64): string {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, maxLen);
  return cleaned.length >= 1 ? cleaned : fallback;
}

function sanitizeUsername(raw: string | undefined): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_\- ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  return cleaned.length >= 1 ? cleaned : 'StreetRacer';
}

function sanitizeRoomName(raw: string | undefined, fallback: string): string {
  const cleaned = String(raw || '').trim().slice(0, 48);
  return cleaned.length >= 2 ? cleaned : fallback.slice(0, 48);
}

function sanitizeEnv(raw: unknown): EnvironmentId {
  return VALID_ENVS.includes(raw as EnvironmentId) ? (raw as EnvironmentId) : 'nightlife';
}

function sanitizeMode(raw: unknown): MultiplayerModeId {
  return VALID_MODES.includes(raw as MultiplayerModeId) ? (raw as MultiplayerModeId) : 'public_room';
}

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    const sec = Number((val as { seconds: unknown }).seconds);
    if (Number.isFinite(sec)) return sec * 1000;
  }
  return Date.now();
}

function toFinite(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function buildParticipantDoc(
  uid: string,
  profile: ClientIdentityPayload,
  gridSlot: number,
  isHost: boolean,
  ready: boolean
): Record<string, unknown> {
  const avatarId = profile.avatarId
    ? String(profile.avatarId).replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64)
    : undefined;
  const avatarUrl =
    profile.avatarUrl && typeof profile.avatarUrl === 'string' && profile.avatarUrl.length <= 300
      ? profile.avatarUrl
      : undefined;

  return stripUndefined({
    uid: sanitizeId(uid, uid, 128),
    username: sanitizeUsername(profile.username),
    avatarId: avatarId || undefined,
    avatarUrl,
    carId: sanitizeId(profile.carId, 'kuroda_civic_rs', 64),
    carCustom: profile.carCustom || undefined,
    upgrades: profile.upgrades || undefined,
    driverId: sanitizeId(profile.driverId, 'marcus_vega', 64),
    driverCustomization: profile.driverCustomization || undefined,
    rankTitle: String(profile.rankTitle || 'Underground Rookie').slice(0, 40),
    racingPoints: Math.min(1000000, Math.max(0, Math.round(toFinite(profile.racingPoints, 1000)))),
    ready,
    connected: true,
    isHost,
    gridSlot: Math.max(0, Math.min(7, Math.round(gridSlot))),
    pingMs: 18,
    updatedAt: serverTimestamp(),
  });
}

function parseParticipantDoc(
  docId: string,
  data: Record<string, unknown>,
  hostId: string
): { participant: MultiplayerParticipant; sync: MultiplayerRacerSync | null } {
  const uid = String(data.uid || docId);
  const participant: MultiplayerParticipant = {
    uid,
    username: sanitizeUsername(typeof data.username === 'string' ? data.username : 'Racer'),
    avatarId: typeof data.avatarId === 'string' ? data.avatarId : undefined,
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : undefined,
    carId: typeof data.carId === 'string' ? data.carId : 'kuroda_civic_rs',
    carCustom: (data.carCustom as MultiplayerParticipant['carCustom']) || ({} as MultiplayerParticipant['carCustom']),
    upgrades:
      (data.upgrades as MultiplayerParticipant['upgrades']) ||
      ({ engine: 0, turbo: 0, tires: 0, suspension: 0, brakes: 0, transmission: 0, nitro: 0 }),
    driverId: typeof data.driverId === 'string' ? data.driverId : 'marcus_vega',
    driverCustomization:
      (data.driverCustomization as MultiplayerParticipant['driverCustomization']) ||
      ({} as MultiplayerParticipant['driverCustomization']),
    rankTitle: typeof data.rankTitle === 'string' ? data.rankTitle : 'Underground Rookie',
    racingPoints: toFinite(data.racingPoints, 1000),
    ready: Boolean(data.ready),
    connected: data.connected !== false,
    isHost: Boolean(data.isHost || uid === hostId),
    gridSlot: Math.max(0, Math.min(7, Math.round(toFinite(data.gridSlot, 0)))),
    pingMs: Math.max(0, Math.min(999, Math.round(toFinite(data.pingMs, 24)))),
  };

  let sync: MultiplayerRacerSync | null = null;
  if (data.sync && typeof data.sync === 'object') {
    const s = data.sync as Record<string, unknown>;
    const updatedMs = tsToMs(data.updatedAt);
    sync = {
      uid,
      x: toFinite(s.x, 0),
      y: toFinite(s.y, 0),
      vx: toFinite(s.vx, 0),
      vy: toFinite(s.vy, 0),
      angle: toFinite(s.angle, 0),
      steerAngle: toFinite(s.steerAngle, 0),
      wheelSpin: toFinite(s.wheelSpin, 0),
      braking: Boolean(s.braking),
      reversing: Boolean(s.reversing),
      nitroActive: Boolean(s.nitroActive),
      drifting: Boolean(s.drifting),
      slipAngle: toFinite(s.slipAngle, 0),
      bodyRoll: toFinite(s.bodyRoll, 0),
      pitch: toFinite(s.pitch, 0),
      lap: Math.max(1, Math.round(toFinite(s.lap, 1))),
      sampleIdx: Math.max(0, Math.round(toFinite(s.sampleIdx, 0))),
      progressDist: toFinite(s.progressDist, 0),
      finished: Boolean(s.finished),
      finishTimeMs: typeof s.finishTimeMs === 'number' && Number.isFinite(s.finishTimeMs) ? s.finishTimeMs : null,
      dnf: Boolean(s.dnf),
      connected: Date.now() - updatedMs < 20000 && participant.connected,
      position: Math.max(1, Math.round(toFinite(s.position, 1))),
      topSpeedKmh: toFinite(s.topSpeedKmh, 0),
      serverTimeMs: updatedMs,
    };
  }

  return { participant, sync };
}

function buildPublicListing(roomDocId: string, data: Record<string, unknown>): PublicRoomListing | null {
  const status = (data.status as RoomStatus) || 'waiting';
  if (status === 'finished') return null;

  const visibility: RoomVisibility = data.visibility === 'private' ? 'private' : 'public';
  if (visibility !== 'public') return null;

  const maxPlayers = Math.max(2, Math.min(8, Math.round(toFinite(data.maxPlayers, 6))));
  const participantIds = Array.isArray(data.participantIds)
    ? data.participantIds.filter((id): id is string => typeof id === 'string')
    : [];
  const hostId = String(data.hostId || '');
  const hostName = typeof data.hostName === 'string' && data.hostName.trim() ? data.hostName.trim() : 'Host';

  // Placeholder participant stubs sized accurately so listing cards show real occupancy before joining
  const participants: MultiplayerParticipant[] = participantIds.map((uid, idx) => ({
    uid,
    username: uid === hostId ? hostName : `Racer ${idx + 1}`,
    carId: 'kuroda_civic_rs',
    carCustom: {} as MultiplayerParticipant['carCustom'],
    upgrades: { engine: 0, turbo: 0, tires: 0, suspension: 0, brakes: 0, transmission: 0, nitro: 0 },
    driverId: 'marcus_vega',
    driverCustomization: {} as MultiplayerParticipant['driverCustomization'],
    rankTitle: 'Underground Rookie',
    racingPoints: 1000,
    ready: true,
    connected: true,
    isHost: uid === hostId,
    gridSlot: idx,
    pingMs: 24,
  }));

  const playerCount = participantIds.length;
  const availableSlots = Math.max(0, maxPlayers - playerCount);
  const isFull = playerCount >= maxPlayers;
  const isJoinable = status === 'waiting' && !isFull;

  return {
    roomId: String(data.roomId || roomDocId),
    code: String(data.code || '').toUpperCase(),
    hostId,
    hostName,
    status,
    settings: {
      name: sanitizeRoomName(typeof data.name === 'string' ? data.name : undefined, 'Street Lobby'),
      mode: sanitizeMode(data.mode),
      visibility,
      environmentId: sanitizeEnv(data.environmentId),
      laps: Math.max(1, Math.min(12, Math.round(toFinite(data.laps, 3)))),
      maxPlayers,
      nitroAllowed: data.nitroAllowed !== false,
      collisionsEnabled: data.collisionsEnabled !== false,
    },
    participants,
    invitedUids: Array.isArray(data.invitedUids)
      ? data.invitedUids.filter((id): id is string => typeof id === 'string')
      : [],
    raceStartTimeMs:
      typeof data.raceStartTimeMs === 'number' && Number.isFinite(data.raceStartTimeMs)
        ? data.raceStartTimeMs
        : undefined,
    createdAtMs: tsToMs(data.createdAt),
    playerCount,
    availableSlots,
    isFull,
    isJoinable,
  };
}

function sortPublicRooms(rooms: PublicRoomListing[]): PublicRoomListing[] {
  return [...rooms].sort((a, b) => {
    const aJoin = a.isJoinable ? 1 : 0;
    const bJoin = b.isJoinable ? 1 : 0;
    if (aJoin !== bJoin) return bJoin - aJoin;
    return b.createdAtMs - a.createdAtMs;
  });
}

function buildRoomStateFromDocs(
  roomDocId: string,
  roomData: Record<string, unknown>,
  participants: MultiplayerParticipant[]
): MultiplayerRoomState {
  const hostId = String(roomData.hostId || '');
  const sortedParticipants = [...participants].sort((a, b) => {
    if (a.gridSlot !== b.gridSlot) return a.gridSlot - b.gridSlot;
    return a.uid.localeCompare(b.uid);
  });

  return {
    roomId: String(roomData.roomId || roomDocId),
    code: String(roomData.code || '').toUpperCase(),
    hostId,
    status: (roomData.status as RoomStatus) || 'waiting',
    settings: {
      name: sanitizeRoomName(typeof roomData.name === 'string' ? roomData.name : undefined, 'Street Lobby'),
      mode: sanitizeMode(roomData.mode),
      visibility: roomData.visibility === 'private' ? 'private' : 'public',
      environmentId: sanitizeEnv(roomData.environmentId),
      laps: Math.max(1, Math.min(12, Math.round(toFinite(roomData.laps, 3)))),
      maxPlayers: Math.max(2, Math.min(8, Math.round(toFinite(roomData.maxPlayers, 6)))),
      nitroAllowed: roomData.nitroAllowed !== false,
      collisionsEnabled: roomData.collisionsEnabled !== false,
    },
    participants: sortedParticipants,
    invitedUids: Array.isArray(roomData.invitedUids)
      ? roomData.invitedUids.filter((id): id is string => typeof id === 'string')
      : [],
    raceStartTimeMs:
      typeof roomData.raceStartTimeMs === 'number' && Number.isFinite(roomData.raceStartTimeMs)
        ? roomData.raceStartTimeMs
        : undefined,
    createdAtMs: tsToMs(roomData.createdAt),
  };
}

function rankSyncs(syncs: MultiplayerRacerSync[]): MultiplayerRacerSync[] {
  const ranked = [...syncs].sort((a, b) => {
    if (a.finished && b.finished) {
      return (a.finishTimeMs ?? Number.MAX_SAFE_INTEGER) - (b.finishTimeMs ?? Number.MAX_SAFE_INTEGER);
    }
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progressDist - a.progressDist;
  });
  return ranked.map((s, idx) => ({ ...s, position: idx + 1 }));
}

function computeRaceSummary(room: MultiplayerRoomState, syncs: MultiplayerRacerSync[]): MultiplayerRaceSummary {
  const ranked = rankSyncs(syncs);
  const byUid = new Map(ranked.map((s) => [s.uid, s]));
  const totalRacers = Math.max(1, room.participants.length);

  const orderedEntries = [...room.participants].sort((a, b) => {
    const sa = byUid.get(a.uid);
    const sb = byUid.get(b.uid);
    if (sa?.finished && sb?.finished) {
      return (sa.finishTimeMs ?? Number.MAX_SAFE_INTEGER) - (sb.finishTimeMs ?? Number.MAX_SAFE_INTEGER);
    }
    if (sa?.finished) return -1;
    if (sb?.finished) return 1;
    return (sb?.progressDist ?? 0) - (sa?.progressDist ?? 0);
  });

  const isRanked = room.settings.mode === 'ranked';
  const modeBonusMult = isRanked ? 1.45 : room.settings.mode === 'custom' ? 1.15 : 1.1;
  const lapMult = Math.min(2.2, 0.75 + room.settings.laps * 0.2);

  const results: MultiplayerFinishEntry[] = orderedEntries.map((p, idx) => {
    const position = idx + 1;
    const sync = byUid.get(p.uid);
    const isDnf = Boolean(sync?.dnf || (!sync?.finished && room.status === 'finished'));
    const prevPoints = p.racingPoints ?? 1000;

    if (isDnf) {
      const penalty = isRanked ? -32 : -15;
      const newPoints = Math.max(0, prevPoints + penalty);
      return {
        uid: p.uid,
        username: p.username,
        avatarId: p.avatarId,
        carId: p.carId,
        position,
        finishTimeMs: null,
        dnf: true,
        topSpeedKmh: Math.round(sync?.topSpeedKmh ?? 0),
        cashEarned: 0,
        repEarned: 0,
        xpEarned: 0,
        pointsDelta: penalty,
        newPoints,
        newRankTitle: computeRankTitle(newPoints),
        unlockedAchievements: [],
      };
    }

    const posShare = Math.max(0.22, (totalRacers - position + 1) / Math.max(2, totalRacers));
    const cashEarned = Math.round((position === 1 ? 5200 : 3200 * posShare) * modeBonusMult * lapMult);
    const repEarned = Math.round((position === 1 ? 420 : 250 * posShare) * modeBonusMult * lapMult);
    const xpEarned = Math.round(cashEarned * 0.16 + repEarned * 0.85);
    const expectedRank = (totalRacers + 1) * 0.5;
    const rawDelta = Math.round((expectedRank - position) * (isRanked ? 24 : 12) + (position === 1 ? 14 : 0));
    const newPoints = Math.max(100, prevPoints + rawDelta);

    const unlockedAchievements: string[] = [];
    if (position === 1) unlockedAchievements.push('MP_FIRST_WIN');
    if (position <= 3 && totalRacers >= 4) unlockedAchievements.push('MP_PODIUM_CONTENDER');
    if (isRanked && newPoints >= 1500) unlockedAchievements.push('MP_MIDNIGHT_ACE');

    return {
      uid: p.uid,
      username: p.username,
      avatarId: p.avatarId,
      carId: p.carId,
      position,
      finishTimeMs: sync?.finishTimeMs ?? null,
      dnf: false,
      topSpeedKmh: Math.round(sync?.topSpeedKmh ?? 0),
      cashEarned,
      repEarned,
      xpEarned,
      pointsDelta: rawDelta,
      newPoints,
      newRankTitle: computeRankTitle(newPoints),
      unlockedAchievements,
      unlockedCosmetic: position === 1 && totalRacers >= 3 ? 'apex_gt' : undefined,
    };
  });

  const raceStartMs = room.raceStartTimeMs || Date.now();
  const raceId = sanitizeId(`fs_${room.roomId}_${raceStartMs}`, generateId('race'), 64);

  return {
    raceId,
    roomId: room.roomId,
    mode: room.settings.mode,
    environmentId: room.settings.environmentId,
    laps: room.settings.laps,
    winnerId: results[0]?.uid || room.hostId,
    results,
    serverSignature: `firestore_verified_${raceStartMs}`.slice(0, 128),
    finishedAtMs: Date.now(),
  };
}

export async function fsFetchOnlineCount(): Promise<number> {
  try {
    const q = query(
      collection(db, 'publicProfiles'),
      where('isPublic', '==', true),
      where('isOnline', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    return Math.max(1, snap.size);
  } catch {
    return 1;
  }
}

export async function fsFetchPublicRooms(): Promise<PublicRoomListing[]> {
  const q = query(
    collection(db, 'rooms'),
    where('visibility', '==', 'public'),
    limit(40)
  );
  const snap = await getDocs(q);
  const rows: PublicRoomListing[] = [];
  snap.forEach((docSnap) => {
    const listing = buildPublicListing(docSnap.id, docSnap.data() as Record<string, unknown>);
    if (listing) rows.push(listing);
  });
  return sortPublicRooms(rows);
}

export function fsSubscribePublicRooms(onUpdate: (rooms: PublicRoomListing[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'rooms'),
    where('visibility', '==', 'public'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: PublicRoomListing[] = [];
      snap.forEach((docSnap) => {
        const listing = buildPublicListing(docSnap.id, docSnap.data() as Record<string, unknown>);
        if (listing) rows.push(listing);
      });
      onUpdate(sortPublicRooms(rows));
    },
    () => {
      // Keep last known rooms on transient snapshot hiccup
    }
  );
}

export function fsSubscribeInvites(
  uid: string,
  onInvite: (invite: RoomInviteNotice) => void
): Unsubscribe {
  const seen = new Set<string>();
  const q = query(collection(db, 'roomInvites'), where('toUid', '==', uid), limit(10));
  return onSnapshot(
    q,
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type !== 'added') return;
        const data = change.doc.data() as Record<string, unknown>;
        const inviteId = String(data.inviteId || change.doc.id);
        if (seen.has(inviteId)) return;
        seen.add(inviteId);

        const notice: RoomInviteNotice = {
          inviteId,
          roomId: String(data.roomId || ''),
          roomCode: String(data.roomCode || ''),
          roomName: String(data.roomName || 'Street Lobby'),
          mode: sanitizeMode(data.mode),
          environmentId: sanitizeEnv(data.environmentId),
          fromUid: String(data.fromUid || ''),
          fromName: String(data.fromName || 'Racer'),
          sentAtMs: toFinite(data.sentAtMs, Date.now()),
        };
        if (notice.roomId) {
          onInvite(notice);
        }
        // Clean up delivered invite doc so it doesn't replay on refresh
        void deleteDoc(change.doc.ref).catch(() => {});
      });
    },
    () => {
      // Non-fatal
    }
  );
}

export async function fsCreateRoom(
  uid: string,
  profile: ClientIdentityPayload,
  settings: Partial<MultiplayerRoomSettings>,
  extraInvitedUids: string[] = []
): Promise<MultiplayerRoomState> {
  const roomId = generateId('rm');
  let code = generateRoomCode();
  // Ensure generated code isn't colliding
  for (let i = 0; i < 4; i += 1) {
    const existing = await getDoc(doc(db, 'roomCodes', code));
    if (!existing.exists()) break;
    code = generateRoomCode();
  }

  const cleanMode = sanitizeMode(settings.mode || 'public_room');
  const visibility: RoomVisibility =
    settings.visibility === 'private' || cleanMode === 'private_room' ? 'private' : 'public';
  const cleanName = sanitizeRoomName(
    settings.name,
    visibility === 'private' ? `${sanitizeUsername(profile.username)}'s Private Room` : 'Street Lobby'
  );
  const envId = sanitizeEnv(settings.environmentId);
  const laps = Math.max(1, Math.min(12, Math.round(toFinite(settings.laps, 3))));
  const maxPlayers = Math.max(2, Math.min(8, Math.round(toFinite(settings.maxPlayers, 6))));
  const nitroAllowed = settings.nitroAllowed !== false;
  const collisionsEnabled = settings.collisionsEnabled !== false;
  const cleanHost = sanitizeUsername(profile.username);

  const batch = writeBatch(db);
  batch.set(doc(db, 'rooms', roomId), {
    roomId,
    code,
    name: cleanName,
    hostId: uid,
    hostName: cleanHost,
    visibility,
    mode: cleanMode,
    environmentId: envId,
    laps,
    maxPlayers,
    status: 'waiting',
    participantIds: [uid],
    invitedUids: extraInvitedUids.slice(0, 16),
    nitroAllowed,
    collisionsEnabled,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'roomCodes', code), {
    code,
    roomId,
    hostId: uid,
    createdAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'rooms', roomId, 'participants', uid),
    buildParticipantDoc(uid, profile, 0, true, true)
  );
  await batch.commit();

  const participant = parseParticipantDoc(
    uid,
    {
      ...buildParticipantDoc(uid, profile, 0, true, true),
      updatedAt: Date.now(),
    },
    uid
  ).participant;

  return {
    roomId,
    code,
    hostId: uid,
    status: 'waiting',
    settings: {
      name: cleanName,
      mode: cleanMode,
      visibility,
      environmentId: envId,
      laps,
      maxPlayers,
      nitroAllowed,
      collisionsEnabled,
    },
    participants: [participant],
    invitedUids: extraInvitedUids.slice(0, 16),
    createdAtMs: Date.now(),
  };
}

export async function fsJoinRoomById(
  uid: string,
  roomId: string,
  profile: ClientIdentityPayload
): Promise<MultiplayerRoomState> {
  const cleanRoomId = sanitizeId(roomId, '', 64);
  if (!cleanRoomId) throw new Error('Invalid room ID.');

  const roomRef = doc(db, 'rooms', cleanRoomId);
  const roomSnap = await getDoc(roomRef);
  if (!roomSnap.exists()) {
    throw new Error('Room not found or has already closed.');
  }

  const roomData = roomSnap.data() as Record<string, unknown>;
  const status = (roomData.status as RoomStatus) || 'waiting';
  const participantIds = Array.isArray(roomData.participantIds)
    ? roomData.participantIds.filter((id): id is string => typeof id === 'string')
    : [];
  const maxPlayers = Math.max(2, Math.min(8, Math.round(toFinite(roomData.maxPlayers, 6))));
  const alreadyMember = participantIds.includes(uid);

  if (!alreadyMember) {
    if (status !== 'waiting') {
      throw new Error('This race has already started.');
    }
    if (participantIds.length >= maxPlayers) {
      throw new Error('This room is already full.');
    }
  }

  const gridSlot = alreadyMember
    ? Math.max(0, participantIds.indexOf(uid))
    : Math.min(7, participantIds.length);
  const isHost = roomData.hostId === uid;

  if (!alreadyMember) {
    await updateDoc(roomRef, {
      participantIds: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  }

  await setDoc(
    doc(db, 'rooms', cleanRoomId, 'participants', uid),
    buildParticipantDoc(uid, profile, gridSlot, isHost, isHost)
  );

  const partSnap = await getDocs(collection(db, 'rooms', cleanRoomId, 'participants'));
  const participants: MultiplayerParticipant[] = [];
  partSnap.forEach((d) => {
    participants.push(parseParticipantDoc(d.id, d.data() as Record<string, unknown>, String(roomData.hostId || '')).participant);
  });

  const nextRoomData = {
    ...roomData,
    participantIds: alreadyMember ? participantIds : [...participantIds, uid],
  };
  return buildRoomStateFromDocs(cleanRoomId, nextRoomData, participants);
}

export async function fsJoinRoomByCode(
  uid: string,
  code: string,
  profile: ClientIdentityPayload
): Promise<MultiplayerRoomState> {
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  if (cleanCode.length < 4) {
    throw new Error('Enter a valid room code (at least 4 characters).');
  }
  const codeSnap = await getDoc(doc(db, 'roomCodes', cleanCode));
  if (!codeSnap.exists()) {
    throw new Error('Room code not found. Check the code and try again.');
  }
  const data = codeSnap.data() as Record<string, unknown>;
  const roomId = typeof data.roomId === 'string' ? data.roomId : '';
  if (!roomId) {
    throw new Error('Room code is no longer valid.');
  }
  return fsJoinRoomById(uid, roomId, profile);
}

export async function fsMatchmake(
  uid: string,
  mode: Extract<MultiplayerModeId, 'quick_match' | 'ranked'>,
  environmentId: EnvironmentId,
  profile: ClientIdentityPayload
): Promise<MultiplayerRoomState> {
  const q = query(
    collection(db, 'rooms'),
    where('visibility', '==', 'public'),
    where('status', '==', 'waiting'),
    limit(25)
  );
  const snap = await getDocs(q);
  const candidates: PublicRoomListing[] = [];
  snap.forEach((d) => {
    const listing = buildPublicListing(d.id, d.data() as Record<string, unknown>);
    if (listing && listing.isJoinable && listing.settings.mode === mode) {
      candidates.push(listing);
    }
  });
  candidates.sort((a, b) => (b.playerCount ?? 0) - (a.playerCount ?? 0));

  for (const room of candidates) {
    try {
      return await fsJoinRoomById(uid, room.roomId, profile);
    } catch {
      // Room filled up right before joining; try next open room
    }
  }

  const label = mode === 'ranked' ? 'Ranked Apex Lobby' : 'Quick Match Circuit';
  return fsCreateRoom(uid, profile, {
    name: `${sanitizeUsername(profile.username)}'s ${label}`.slice(0, 48),
    mode,
    visibility: 'public',
    environmentId,
    laps: mode === 'ranked' ? 3 : 2,
    maxPlayers: 6,
    nitroAllowed: true,
    collisionsEnabled: true,
  });
}

export function fsSubscribeRoom(
  roomId: string,
  localUid: string,
  callbacks: {
    onRoom: (room: MultiplayerRoomState) => void;
    onRemoved: (reason: 'left' | 'kicked' | 'closed') => void;
    onRaceStarted: (room: MultiplayerRoomState, raceStartTimeMs: number) => void;
    onRaceSync: (racers: MultiplayerRacerSync[], serverTimeMs: number) => void;
    onRaceFinished: (summary: MultiplayerRaceSummary) => void;
  }
): Unsubscribe {
  let latestRoomData: Record<string, unknown> | null = null;
  let latestParticipants: MultiplayerParticipant[] = [];
  let latestSyncs: MultiplayerRacerSync[] = [];
  let lastStatus: RoomStatus | null = null;
  let startedEmittedFor: number | null = null;
  let finishedEmittedFor: string | null = null;
  let finishGraceTimer: number | null = null;
  let disposed = false;

  const clearGrace = () => {
    if (finishGraceTimer !== null) {
      window.clearTimeout(finishGraceTimer);
      finishGraceTimer = null;
    }
  };

  const maybeEmitUpdate = () => {
    if (disposed || !latestRoomData) return;
    const room = buildRoomStateFromDocs(roomId, latestRoomData, latestParticipants);
    callbacks.onRoom(room);

    if (
      (room.status === 'countdown' || room.status === 'racing') &&
      room.raceStartTimeMs &&
      startedEmittedFor !== room.raceStartTimeMs &&
      (lastStatus === 'waiting' || lastStatus === null)
    ) {
      startedEmittedFor = room.raceStartTimeMs;
      callbacks.onRaceStarted(room, room.raceStartTimeMs);
    }

    if (latestSyncs.length > 0) {
      callbacks.onRaceSync(rankSyncs(latestSyncs), Date.now());
    }

    // Check race finish conditions
    if (room.status === 'countdown' || room.status === 'racing' || room.status === 'finished') {
      const raceKey = `${room.roomId}_${room.raceStartTimeMs || 0}`;
      const anyFinished = latestSyncs.some((s) => s.finished);
      const expectedCount = Math.max(1, room.participants.length);
      const allFinished =
        latestSyncs.length >= expectedCount && latestSyncs.every((s) => s.finished || s.dnf);

      const triggerFinish = () => {
        if (disposed || finishedEmittedFor === raceKey) return;
        finishedEmittedFor = raceKey;
        clearGrace();
        const summary = computeRaceSummary(room, latestSyncs);
        callbacks.onRaceFinished(summary);
        if (room.hostId === localUid && room.status !== 'finished') {
          void updateDoc(doc(db, 'rooms', roomId), {
            status: 'finished',
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      };

      if ((room.status === 'finished' || allFinished) && finishedEmittedFor !== raceKey) {
        triggerFinish();
      } else if (anyFinished && finishedEmittedFor !== raceKey && finishGraceTimer === null) {
        finishGraceTimer = window.setTimeout(triggerFinish, 15000);
      }
    }

    lastStatus = room.status;
  };

  const unsubRoom = onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      if (disposed) return;
      if (!snap.exists()) {
        clearGrace();
        callbacks.onRemoved('closed');
        return;
      }
      const data = snap.data() as Record<string, unknown>;
      const participantIds = Array.isArray(data.participantIds)
        ? data.participantIds.filter((id): id is string => typeof id === 'string')
        : [];
      if (!participantIds.includes(localUid)) {
        clearGrace();
        callbacks.onRemoved('kicked');
        return;
      }
      latestRoomData = data;
      maybeEmitUpdate();
    },
    () => {
      // Transient listener error
    }
  );

  const unsubParts = onSnapshot(
    collection(db, 'rooms', roomId, 'participants'),
    (snap) => {
      if (disposed) return;
      const hostId = latestRoomData ? String(latestRoomData.hostId || '') : '';
      const participants: MultiplayerParticipant[] = [];
      const syncs: MultiplayerRacerSync[] = [];
      snap.forEach((d) => {
        const parsed = parseParticipantDoc(d.id, d.data() as Record<string, unknown>, hostId);
        participants.push(parsed.participant);
        if (parsed.sync) syncs.push(parsed.sync);
      });
      latestParticipants = participants;
      latestSyncs = syncs;
      maybeEmitUpdate();
    },
    () => {
      // Transient listener error
    }
  );

  return () => {
    disposed = true;
    clearGrace();
    unsubRoom();
    unsubParts();
  };
}

export async function fsLeaveRoom(uid: string, room: MultiplayerRoomState): Promise<void> {
  const roomRef = doc(db, 'rooms', room.roomId);
  const partRef = doc(db, 'rooms', room.roomId, 'participants', uid);

  if (room.hostId === uid) {
    // Host leaving deletes room code lookup and room doc so nobody is stranded in a hostless lobby
    const batch = writeBatch(db);
    batch.delete(partRef);
    batch.delete(roomRef);
    if (room.code) {
      batch.delete(doc(db, 'roomCodes', room.code.toUpperCase()));
    }
    await batch.commit().catch(async () => {
      await deleteDoc(partRef).catch(() => {});
      await deleteDoc(roomRef).catch(() => {});
    });
    return;
  }

  await deleteDoc(partRef).catch(() => {});
  await updateDoc(roomRef, {
    participantIds: arrayRemove(uid),
    updatedAt: serverTimestamp(),
  }).catch(() => {});
}

export async function fsSetReady(
  uid: string,
  roomId: string,
  ready: boolean,
  profile?: ClientIdentityPayload
): Promise<void> {
  const partRef = doc(db, 'rooms', roomId, 'participants', uid);
  const patch: Record<string, unknown> = {
    ready,
    connected: true,
    updatedAt: serverTimestamp(),
  };
  if (profile) {
    patch.username = sanitizeUsername(profile.username);
    patch.carId = sanitizeId(profile.carId, 'kuroda_civic_rs', 64);
    patch.carCustom = profile.carCustom;
    patch.upgrades = profile.upgrades;
    patch.driverId = sanitizeId(profile.driverId, 'marcus_vega', 64);
    patch.driverCustomization = profile.driverCustomization;
    if (profile.avatarId) {
      patch.avatarId = sanitizeId(profile.avatarId, profile.avatarId, 64);
    }
  }
  await updateDoc(partRef, patch);
}

export async function fsUpdateRoomSettings(
  roomId: string,
  settings: Partial<MultiplayerRoomSettings>
): Promise<void> {
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (settings.name !== undefined) patch.name = sanitizeRoomName(settings.name, 'Street Lobby');
  if (settings.environmentId !== undefined) patch.environmentId = sanitizeEnv(settings.environmentId);
  if (settings.laps !== undefined) patch.laps = Math.max(1, Math.min(12, Math.round(settings.laps)));
  if (settings.maxPlayers !== undefined) {
    patch.maxPlayers = Math.max(2, Math.min(8, Math.round(settings.maxPlayers)));
  }
  if (settings.visibility !== undefined) {
    patch.visibility = settings.visibility === 'private' ? 'private' : 'public';
  }
  if (settings.nitroAllowed !== undefined) patch.nitroAllowed = Boolean(settings.nitroAllowed);
  if (settings.collisionsEnabled !== undefined) patch.collisionsEnabled = Boolean(settings.collisionsEnabled);
  await updateDoc(doc(db, 'rooms', roomId), patch);
}

export async function fsKickPlayer(room: MultiplayerRoomState, targetUid: string): Promise<void> {
  if (targetUid === room.hostId) return;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'rooms', room.roomId, 'participants', targetUid));
  batch.update(doc(db, 'rooms', room.roomId), {
    participantIds: arrayRemove(targetUid),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function fsSendInvite(
  fromUid: string,
  fromName: string,
  room: MultiplayerRoomState,
  toUid: string
): Promise<void> {
  if (!toUid || toUid === fromUid) return;
  const inviteId = generateId('inv');
  const batch = writeBatch(db);
  batch.set(doc(db, 'roomInvites', inviteId), {
    inviteId,
    roomId: room.roomId,
    roomCode: room.code.toUpperCase(),
    roomName: sanitizeRoomName(room.settings.name, 'Street Lobby'),
    mode: room.settings.mode,
    environmentId: room.settings.environmentId,
    fromUid,
    fromName: sanitizeUsername(fromName),
    toUid,
    sentAtMs: Date.now(),
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'rooms', room.roomId), {
    invitedUids: arrayUnion(toUid),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function fsSendDirectChallenge(
  fromUid: string,
  toUid: string,
  environmentId: EnvironmentId,
  profile: ClientIdentityPayload
): Promise<MultiplayerRoomState> {
  const room = await fsCreateRoom(
    fromUid,
    profile,
    {
      name: `${sanitizeUsername(profile.username)}'s 1v1 Duel`.slice(0, 48),
      mode: 'friend_race',
      visibility: 'private',
      environmentId,
      laps: 3,
      maxPlayers: 2,
      nitroAllowed: true,
      collisionsEnabled: true,
    },
    [toUid]
  );
  await fsSendInvite(fromUid, profile.username, room, toUid);
  return room;
}

export async function fsStartRace(room: MultiplayerRoomState): Promise<number> {
  const raceStartTimeMs = Date.now() + 3400;
  await updateDoc(doc(db, 'rooms', room.roomId), {
    status: 'countdown',
    raceStartTimeMs,
    updatedAt: serverTimestamp(),
  });
  return raceStartTimeMs;
}

export async function fsSendRaceState(
  uid: string,
  payload: {
    roomId: string;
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
    topSpeedKmh: number;
    finished: boolean;
  }
): Promise<void> {
  const finishTimeMs = payload.finished ? Date.now() : null;
  await updateDoc(doc(db, 'rooms', payload.roomId, 'participants', uid), {
    connected: true,
    sync: {
      x: Math.round(payload.x * 10) / 10,
      y: Math.round(payload.y * 10) / 10,
      vx: Math.round(payload.vx * 10) / 10,
      vy: Math.round(payload.vy * 10) / 10,
      angle: Math.round(payload.angle * 1000) / 1000,
      steerAngle: Math.round(payload.steerAngle * 1000) / 1000,
      wheelSpin: Math.round(payload.wheelSpin * 100) / 100,
      braking: Boolean(payload.braking),
      reversing: Boolean(payload.reversing),
      nitroActive: Boolean(payload.nitroActive),
      drifting: Boolean(payload.drifting),
      slipAngle: Math.round(payload.slipAngle * 1000) / 1000,
      bodyRoll: Math.round(payload.bodyRoll * 1000) / 1000,
      pitch: Math.round(payload.pitch * 1000) / 1000,
      lap: Math.max(1, Math.round(payload.lap)),
      sampleIdx: Math.max(0, Math.round(payload.sampleIdx)),
      progressDist: Math.round(payload.progressDist),
      topSpeedKmh: Math.round(payload.topSpeedKmh),
      finished: Boolean(payload.finished),
      finishTimeMs,
      dnf: false,
    },
    updatedAt: serverTimestamp(),
  });
}

export async function fsSetOnlinePresence(uid: string, isOnline: boolean, currentRoomId?: string): Promise<void> {
  try {
    const patch: Record<string, unknown> = {
      isOnline,
      updatedAt: serverTimestamp(),
    };
    if (currentRoomId !== undefined) {
      patch.currentRoomId = currentRoomId.slice(0, 64);
    }
    await updateDoc(doc(db, 'publicProfiles', uid), patch);
  } catch {
    // Profile doc may not exist during first-time registration
  }
}
