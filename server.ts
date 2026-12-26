import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  CarCustomization,
  CarUpgrades,
  DriverCustomization,
  EnvironmentId,
  MultiplayerFinishEntry,
  MultiplayerModeId,
  MultiplayerParticipant,
  MultiplayerRaceSummary,
  MultiplayerRacerSync,
  MultiplayerRoomSettings,
  MultiplayerRoomState,
  RoomInviteNotice,
  RoomVisibility,
} from './src/types/game.ts';

interface FirebaseConfigFile {
  projectId: string;
  firestoreDatabaseId?: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseConfigFile;

if (getApps().length === 0) {
  initializeApp({ projectId: firebaseConfig.projectId });
}
const adminAuth = getAuth();

const RACE_SIGNING_SECRET =
  process.env.RACE_SIGNING_SECRET ||
  crypto.createHash('sha256').update(`${firebaseConfig.projectId}:street-kings-2-authoritative`).digest('hex');

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Authoritative base max speeds matching src/data/cars.ts
const CAR_BASE_MAX_SPEED: Record<string, number> = {
  kuroda_civic_rs: 54,
  veloce_hatch_gt: 60,
  aether_silvia_s15: 68,
  nihon_rx_apex: 73,
  ironclad_mustang_v8: 79,
  dominion_charger_rt: 82,
  phantom_supra_mkx: 87,
  valhalla_gtr: 91,
  sovereign_huracan_evo: 95,
  crown_apex_hyper1: 99,
};

const VALID_ENVIRONMENTS: EnvironmentId[] = [
  'suburban',
  'downtown',
  'industrial',
  'highway',
  'coastal',
  'mountain',
  'tunnel',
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

export interface PlayerIdentityPayload {
  username: string;
  avatarId?: string;
  avatarUrl?: string;
  carId: string;
  carCustom: CarCustomization;
  upgrades: CarUpgrades;
  driverId: string;
  driverCustomization: DriverCustomization;
  rankTitle?: string;
  racingPoints?: number;
}

interface InternalRacerState {
  uid: string;
  sync: MultiplayerRacerSync;
  maxSpeedEnvelopePx: number;
  lastTelemetryAtMs: number;
  lastLapAdvanceAtMs: number;
  sectorsVisited: Set<number>;
  strikes: number;
  disconnectDeadlineMs: number | null;
}

interface InternalRoom {
  state: MultiplayerRoomState;
  racers: Map<string, InternalRacerState>;
  countdownTimer: ReturnType<typeof setTimeout> | null;
  raceLoopInterval: ReturnType<typeof setInterval> | null;
  finishTimeout: ReturnType<typeof setTimeout> | null;
  cleanupTimeout: ReturnType<typeof setTimeout> | null;
  finishedBroadcasted: boolean;
}

interface SocketSession {
  ws: WebSocket;
  uid: string | null;
  emailVerified: boolean;
  roomId: string | null;
  lastPingSentMs: number;
  pingMs: number;
  msgWindowStart: number;
  msgCount: number;
}

const rooms = new Map<string, InternalRoom>();
const codeToRoomId = new Map<string, string>();
const userSockets = new Map<string, WebSocket>();
const httpSessions = new Map<string, number>();
const pendingEvents = new Map<string, Record<string, unknown>[]>();
const socketSessions = new Map<WebSocket, SocketSession>();
const userRooms = new Map<string, string>();

const HTTP_SESSION_TTL_MS = 18000;

function isUserOnline(uid: string): boolean {
  const ws = userSockets.get(uid);
  if (ws && ws.readyState === WebSocket.OPEN) return true;
  const lastSeen = httpSessions.get(uid);
  return typeof lastSeen === 'number' && Date.now() - lastSeen <= HTTP_SESSION_TTL_MS;
}

function getOnlineCount(): number {
  const active = new Set<string>();
  const now = Date.now();
  for (const [uid, ws] of userSockets.entries()) {
    if (ws.readyState === WebSocket.OPEN) active.add(uid);
  }
  for (const [uid, lastSeen] of httpSessions.entries()) {
    if (now - lastSeen <= HTTP_SESSION_TTL_MS) {
      active.add(uid);
    } else {
      httpSessions.delete(uid);
      pendingEvents.delete(uid);
    }
  }
  return active.size;
}

function queueUserEvent(uid: string, payload: Record<string, unknown>): void {
  const type = String(payload.type || '');
  // Skip high-frequency frame syncs in queue (served live via heartbeat / race-state)
  if (type === 'race:sync' || type === 'presence:update' || type === 'rooms:updated' || type === 'room:update') {
    return;
  }
  let q = pendingEvents.get(uid);
  if (!q) {
    q = [];
    pendingEvents.set(uid, q);
  }
  q.push(payload);
  if (q.length > 40) q.splice(0, q.length - 40);
}

function deliverToUser(uid: string, payload: Record<string, unknown>): void {
  const ws = userSockets.get(uid);
  if (ws && ws.readyState === WebSocket.OPEN) {
    sendWs(ws, payload);
    return;
  }
  if (isUserOnline(uid)) {
    queueUserEvent(uid, payload);
  }
}

function touchHttpSession(uid: string): void {
  httpSessions.set(uid, Date.now());
  const roomId = userRooms.get(uid);
  if (roomId && rooms.has(roomId)) {
    const room = rooms.get(roomId)!;
    const p = room.state.participants.find((item) => item.uid === uid);
    if (p && !p.connected) {
      p.connected = true;
      const racer = room.racers.get(uid);
      if (racer && !racer.sync.dnf) {
        racer.sync.connected = true;
        racer.disconnectDeadlineMs = null;
      }
      broadcastRoomState(room);
    }
  }
}

function drainPendingEvents(uid: string): Record<string, unknown>[] {
  const q = pendingEvents.get(uid);
  if (!q || q.length === 0) return [];
  pendingEvents.set(uid, []);
  return q;
}

function computeRankTitle(points: number): string {
  if (points >= 2400) return 'Street King';
  if (points >= 1900) return 'Apex Legend';
  if (points >= 1500) return 'Midnight Ace';
  if (points >= 1200) return 'District Pro';
  if (points >= 950) return 'Street Challenger';
  return 'Underground Rookie';
}

function sanitizeUsername(name: unknown): string {
  if (typeof name !== 'string') return 'Racer';
  const cleaned = name.replace(/[^a-zA-Z0-9_\- ]/g, '').trim().slice(0, 24);
  return cleaned.length >= 3 ? cleaned : 'StreetRacer';
}

function computeMaxEnvelopePx(carId: string, upgrades?: CarUpgrades): number {
  const baseMax = CAR_BASE_MAX_SPEED[carId] ?? 80;
  const eng = Math.min(5, Math.max(0, upgrades?.engine ?? 0));
  const turbo = Math.min(5, Math.max(0, upgrades?.turbo ?? 0));
  const trans = Math.min(5, Math.max(0, upgrades?.transmission ?? 0));
  const effectiveMaxStat = Math.min(118, (baseMax + eng * 2.5 + turbo * 2.0 + trans * 1.1) * 1.08);
  return (390 + effectiveMaxStat * 3.2) * 1.44;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 24; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!codeToRoomId.has(code)) return code;
  }
  return `SK${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

function sendWs(ws: WebSocket | undefined, payload: Record<string, unknown>): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // ignore closed socket edge race
  }
}

function broadcastRoom(room: InternalRoom, payload: Record<string, unknown>): void {
  for (const p of room.state.participants) {
    deliverToUser(p.uid, payload);
  }
}

function broadcastRoomState(room: InternalRoom): void {
  broadcastRoom(room, { type: 'room:update', room: room.state });
}

function buildPublicRoomSummaries() {
  return Array.from(rooms.values())
    .filter((r) => r.state.settings.visibility === 'public' && r.state.status !== 'finished')
    .map((r) => {
      const host = r.state.participants.find((p) => p.uid === r.state.hostId);
      const playerCount = r.state.participants.length;
      const availableSlots = Math.max(0, r.state.settings.maxPlayers - playerCount);
      const isFull = playerCount >= r.state.settings.maxPlayers;
      const isJoinable = r.state.status === 'waiting' && !isFull;
      return {
        ...r.state,
        hostName: host?.username || 'Host',
        playerCount,
        availableSlots,
        isFull,
        isJoinable,
      };
    })
    .sort((a, b) => {
      const rank = (s: typeof a) => (s.isJoinable ? 0 : s.status === 'waiting' ? 1 : 2);
      const diff = rank(a) - rank(b);
      return diff !== 0 ? diff : b.createdAtMs - a.createdAtMs;
    })
    .slice(0, 50);
}

function broadcastRoomsDirectory(): void {
  const publicRooms = buildPublicRoomSummaries();
  const onlineCount = getOnlineCount();
  for (const ws of userSockets.values()) {
    sendWs(ws, { type: 'rooms:updated', rooms: publicRooms, onlineCount });
  }
}

function broadcastPresence(): void {
  const onlineCount = getOnlineCount();
  const activeRooms = Array.from(rooms.values()).filter((r) => r.state.status !== 'finished').length;
  for (const ws of userSockets.values()) {
    sendWs(ws, { type: 'presence:update', onlineCount, activeRooms });
  }
}

function clearRoomTimers(room: InternalRoom): void {
  if (room.countdownTimer) {
    clearTimeout(room.countdownTimer);
    room.countdownTimer = null;
  }
  if (room.raceLoopInterval) {
    clearInterval(room.raceLoopInterval);
    room.raceLoopInterval = null;
  }
  if (room.finishTimeout) {
    clearTimeout(room.finishTimeout);
    room.finishTimeout = null;
  }
  if (room.cleanupTimeout) {
    clearTimeout(room.cleanupTimeout);
    room.cleanupTimeout = null;
  }
}

function destroyRoomIfEmpty(room: InternalRoom): void {
  const anyConnected = room.state.participants.some((p) => p.connected);
  if (room.state.participants.length === 0 || (!anyConnected && room.state.status !== 'racing')) {
    clearRoomTimers(room);
    codeToRoomId.delete(room.state.code);
    rooms.delete(room.state.roomId);
    for (const p of room.state.participants) {
      if (userRooms.get(p.uid) === room.state.roomId) {
        userRooms.delete(p.uid);
      }
    }
    broadcastPresence();
    broadcastRoomsDirectory();
  }
}

function createParticipant(uid: string, profile: PlayerIdentityPayload, isHost: boolean, gridSlot: number): MultiplayerParticipant {
  const carId = CAR_BASE_MAX_SPEED[profile.carId] ? profile.carId : 'kuroda_civic_rs';
  const points = typeof profile.racingPoints === 'number' && Number.isFinite(profile.racingPoints)
    ? Math.max(0, Math.min(100000, Math.round(profile.racingPoints)))
    : 1000;
  return {
    uid,
    username: sanitizeUsername(profile.username),
    avatarId:
      typeof profile.avatarId === 'string' && /^[a-zA-Z0-9_\-]+$/.test(profile.avatarId)
        ? profile.avatarId.slice(0, 64)
        : undefined,
    avatarUrl: typeof profile.avatarUrl === 'string' ? profile.avatarUrl.slice(0, 300) : undefined,
    carId,
    carCustom: profile.carCustom,
    upgrades: profile.upgrades,
    driverId: typeof profile.driverId === 'string' ? profile.driverId.slice(0, 64) : 'driver_kai',
    driverCustomization: profile.driverCustomization,
    rankTitle: computeRankTitle(points),
    racingPoints: points,
    ready: isHost,
    connected: true,
    isHost,
    gridSlot,
    pingMs: 24,
  };
}

function reassignGridSlots(room: InternalRoom): void {
  room.state.participants.forEach((p, idx) => {
    p.gridSlot = idx;
    p.isHost = p.uid === room.state.hostId;
  });
}

function createRoomRecord(
  hostUid: string,
  profile: PlayerIdentityPayload,
  settingsInput: Partial<MultiplayerRoomSettings>
): InternalRoom {
  const roomId = `room_${crypto.randomBytes(6).toString('hex')}`;
  const code = generateRoomCode();
  const mode: MultiplayerModeId = VALID_MODES.includes(settingsInput.mode as MultiplayerModeId)
    ? (settingsInput.mode as MultiplayerModeId)
    : 'public_room';
  const visibility: RoomVisibility =
    settingsInput.visibility === 'private' || mode === 'private_room' || mode === 'friend_race'
      ? 'private'
      : 'public';
  const environmentId: EnvironmentId = VALID_ENVIRONMENTS.includes(settingsInput.environmentId as EnvironmentId)
    ? (settingsInput.environmentId as EnvironmentId)
    : 'downtown';
  const laps = Math.min(12, Math.max(1, Math.round(Number(settingsInput.laps) || 3)));
  const maxPlayers = Math.min(8, Math.max(2, Math.round(Number(settingsInput.maxPlayers) || 8)));
  const name =
    typeof settingsInput.name === 'string' && settingsInput.name.trim().length >= 2
      ? settingsInput.name.trim().slice(0, 48)
      : `${sanitizeUsername(profile.username)}'s Circuit`;

  const state: MultiplayerRoomState = {
    roomId,
    code,
    hostId: hostUid,
    status: 'waiting',
    settings: {
      name,
      mode,
      visibility,
      environmentId,
      laps,
      maxPlayers,
      nitroAllowed: settingsInput.nitroAllowed !== false,
      collisionsEnabled: settingsInput.collisionsEnabled !== false,
    },
    participants: [createParticipant(hostUid, profile, true, 0)],
    invitedUids: [],
    createdAtMs: Date.now(),
  };

  const room: InternalRoom = {
    state,
    racers: new Map(),
    countdownTimer: null,
    raceLoopInterval: null,
    finishTimeout: null,
    cleanupTimeout: null,
    finishedBroadcasted: false,
  };

  rooms.set(roomId, room);
  codeToRoomId.set(code, roomId);
  return room;
}

function finalizeMultiplayerRace(room: InternalRoom): void {
  if (room.finishedBroadcasted) return;
  room.finishedBroadcasted = true;
  clearRoomTimers(room);

  room.state.status = 'finished';
  const totalRacers = room.state.participants.length;
  const raceId = `race_${crypto.randomBytes(8).toString('hex')}`;

  const rankedList = Array.from(room.racers.values()).sort((a, b) => {
    if (a.sync.dnf && !b.sync.dnf) return 1;
    if (!a.sync.dnf && b.sync.dnf) return -1;
    if (a.sync.finished && b.sync.finished) {
      return (a.sync.finishTimeMs ?? 0) - (b.sync.finishTimeMs ?? 0);
    }
    if (a.sync.finished) return -1;
    if (b.sync.finished) return 1;
    return b.sync.progressDist - a.sync.progressDist;
  });

  const isRanked = room.state.settings.mode === 'ranked';
  const modeBonusMult = isRanked ? 1.45 : room.state.settings.mode === 'custom' ? 1.15 : 1.1;
  const lapMult = Math.min(2.2, 0.75 + room.state.settings.laps * 0.2);

  const results: MultiplayerFinishEntry[] = rankedList.map((entry, idx) => {
    const position = idx + 1;
    const participant = room.state.participants.find((p) => p.uid === entry.uid);
    const username = participant?.username || 'Racer';
    const carId = participant?.carId || 'kuroda_civic_rs';
    const prevPoints = participant?.racingPoints ?? 1000;

    // Anti-exploit: Disconnected / DNF racers earn zero cash/rep/xp and lose ranked rating
    if (entry.sync.dnf) {
      const penalty = isRanked ? -32 : -15;
      const newPoints = Math.max(0, prevPoints + penalty);
      if (participant) {
        participant.racingPoints = newPoints;
        participant.rankTitle = computeRankTitle(newPoints);
      }
      return {
        uid: entry.uid,
        username,
        avatarId: participant?.avatarId,
        carId,
        position,
        finishTimeMs: null,
        dnf: true,
        topSpeedKmh: entry.sync.topSpeedKmh,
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
    const newRankTitle = computeRankTitle(newPoints);

    if (participant) {
      participant.racingPoints = newPoints;
      participant.rankTitle = newRankTitle;
    }

    const unlockedAchievements: string[] = [];
    if (position === 1) unlockedAchievements.push('MP_FIRST_WIN');
    if (position <= 3 && totalRacers >= 4) unlockedAchievements.push('MP_PODIUM_CONTENDER');
    if (isRanked && newPoints >= 1500) unlockedAchievements.push('MP_MIDNIGHT_ACE');

    let unlockedCosmetic: string | undefined;
    if (position === 1 && totalRacers >= 3) {
      unlockedCosmetic = 'apex_gt';
    }

    return {
      uid: entry.uid,
      username,
      avatarId: participant?.avatarId,
      carId,
      position,
      finishTimeMs: entry.sync.finishTimeMs,
      dnf: false,
      topSpeedKmh: entry.sync.topSpeedKmh,
      cashEarned,
      repEarned,
      xpEarned,
      pointsDelta: rawDelta,
      newPoints,
      newRankTitle,
      unlockedAchievements,
      unlockedCosmetic,
    };
  });

  const winnerId = results[0]?.uid || room.state.hostId;
  const canonicalPayload = JSON.stringify({
    raceId,
    roomId: room.state.roomId,
    winnerId,
    results: results.map((r) => [r.uid, r.position, r.cashEarned, r.repEarned, r.xpEarned, r.pointsDelta]),
  });
  const serverSignature = crypto.createHmac('sha256', RACE_SIGNING_SECRET).update(canonicalPayload).digest('hex');

  const summary: MultiplayerRaceSummary = {
    raceId,
    roomId: room.state.roomId,
    mode: room.state.settings.mode,
    environmentId: room.state.settings.environmentId,
    laps: room.state.settings.laps,
    winnerId,
    results,
    serverSignature,
    finishedAtMs: Date.now(),
  };

  broadcastRoom(room, { type: 'race:finished', summary });

  // Reset room back to waiting after a short delay so players can rematch cleanly
  room.cleanupTimeout = setTimeout(() => {
    room.state.status = 'waiting';
    room.state.raceStartTimeMs = undefined;
    room.racers.clear();
    room.finishedBroadcasted = false;
    room.state.participants = room.state.participants.filter((p) => p.connected);
    if (room.state.participants.length === 0) {
      destroyRoomIfEmpty(room);
      return;
    }
    if (!room.state.participants.some((p) => p.uid === room.state.hostId)) {
      room.state.hostId = room.state.participants[0].uid;
    }
    for (const p of room.state.participants) {
      p.ready = p.uid === room.state.hostId;
    }
    reassignGridSlots(room);
    broadcastRoomState(room);
    broadcastRoomsDirectory();
  }, 4500);
  broadcastRoomsDirectory();
}

function broadcastRaceSync(room: InternalRoom): void {
  const racers = Array.from(room.racers.values()).sort((a, b) => {
    if (a.sync.dnf && !b.sync.dnf) return 1;
    if (!a.sync.dnf && b.sync.dnf) return -1;
    if (a.sync.finished && b.sync.finished) {
      return (a.sync.finishTimeMs ?? 0) - (b.sync.finishTimeMs ?? 0);
    }
    if (a.sync.finished) return -1;
    if (b.sync.finished) return 1;
    return b.sync.progressDist - a.sync.progressDist;
  });

  racers.forEach((r, idx) => {
    r.sync.position = idx + 1;
  });

  const payload = {
    type: 'race:sync',
    roomId: room.state.roomId,
    serverTimeMs: Date.now(),
    racers: racers.map((r) => r.sync),
  };
  broadcastRoom(room, payload);
}

function startMultiplayerRace(room: InternalRoom): void {
  clearRoomTimers(room);
  room.finishedBroadcasted = false;
  reassignGridSlots(room);

  const raceStartTimeMs = Date.now() + 3400;
  room.state.status = 'countdown';
  room.state.raceStartTimeMs = raceStartTimeMs;
  room.racers.clear();

  for (const p of room.state.participants) {
    room.racers.set(p.uid, {
      uid: p.uid,
      maxSpeedEnvelopePx: computeMaxEnvelopePx(p.carId, p.upgrades),
      lastTelemetryAtMs: 0,
      lastLapAdvanceAtMs: raceStartTimeMs,
      sectorsVisited: new Set([0]),
      strikes: 0,
      disconnectDeadlineMs: null,
      sync: {
        uid: p.uid,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        angle: 0,
        steerAngle: 0,
        wheelSpin: 0,
        braking: false,
        reversing: false,
        nitroActive: false,
        drifting: false,
        slipAngle: 0,
        bodyRoll: 0,
        pitch: 0,
        lap: 1,
        sampleIdx: 0,
        progressDist: -p.gridSlot * 40,
        finished: false,
        finishTimeMs: null,
        dnf: false,
        connected: p.connected,
        position: p.gridSlot + 1,
        topSpeedKmh: 0,
        serverTimeMs: Date.now(),
      },
    });
  }

  broadcastRoomState(room);
  broadcastRoom(room, {
    type: 'race:started',
    room: room.state,
    raceStartTimeMs,
  });

  room.countdownTimer = setTimeout(() => {
    if (room.state.status === 'countdown') {
      room.state.status = 'racing';
      broadcastRoomState(room);
      broadcastRoomsDirectory();
    }
  }, 3400);
  broadcastRoomsDirectory();

  // Authoritative 25Hz broadcast loop (every 40ms)
  room.raceLoopInterval = setInterval(() => {
    const now = Date.now();
    // Enforce 20s reconnect grace timeout on disconnected racers
    let allResolved = true;
    let anyFinished = false;

    for (const r of room.racers.values()) {
      if (!r.sync.connected && !r.sync.finished && !r.sync.dnf && r.disconnectDeadlineMs && now >= r.disconnectDeadlineMs) {
        r.sync.dnf = true;
      }
      if (r.sync.finished) anyFinished = true;
      if (!r.sync.finished && !r.sync.dnf) allResolved = false;
    }

    broadcastRaceSync(room);

    if (allResolved && room.racers.size > 0) {
      finalizeMultiplayerRace(room);
      return;
    }

    // If at least one racer finished and others still racing, start 25s finish grace window
    if (anyFinished && !room.finishTimeout) {
      room.finishTimeout = setTimeout(() => {
        for (const r of room.racers.values()) {
          if (!r.sync.finished && !r.sync.dnf) {
            r.sync.dnf = !r.sync.connected;
            if (r.sync.connected) {
              r.sync.finished = true;
              r.sync.finishTimeMs = Date.now() - (room.state.raceStartTimeMs || Date.now());
            }
          }
        }
        finalizeMultiplayerRace(room);
      }, 25000);
    }
  }, 40);
}

function leaveCurrentRoom(uid: string): void {
  const currentRoomId = userRooms.get(uid);
  if (!currentRoomId) return;
  userRooms.delete(uid);

  const room = rooms.get(currentRoomId);
  if (!room) return;

  if (room.state.status === 'countdown' || room.state.status === 'racing') {
    const participant = room.state.participants.find((p) => p.uid === uid);
    if (participant) participant.connected = false;
    const racer = room.racers.get(uid);
    if (racer) {
      racer.sync.connected = false;
      racer.disconnectDeadlineMs = Date.now() + 20000;
    }
    broadcastRoomState(room);
    return;
  }

  room.state.participants = room.state.participants.filter((p) => p.uid !== uid);
  if (room.state.hostId === uid && room.state.participants.length > 0) {
    room.state.hostId = room.state.participants[0].uid;
    room.state.participants[0].ready = true;
  }
  reassignGridSlots(room);
  broadcastRoomState(room);
  broadcastRoomsDirectory();
  destroyRoomIfEmpty(room);
}

function joinRoom(uid: string, room: InternalRoom, profile: PlayerIdentityPayload): { ok: boolean; error?: string } {
  // Check reconnect to active race first
  const existingParticipant = room.state.participants.find((p) => p.uid === uid);
  if (existingParticipant) {
    existingParticipant.connected = true;
    const racer = room.racers.get(uid);
    if (racer) {
      racer.sync.connected = true;
      racer.disconnectDeadlineMs = null;
    }
    userRooms.set(uid, room.state.roomId);
    broadcastRoomState(room);
    return { ok: true };
  }

  if (room.state.status !== 'waiting') {
    return { ok: false, error: 'Race is already in progress.' };
  }
  if (room.state.participants.length >= room.state.settings.maxPlayers) {
    return { ok: false, error: 'Room is full.' };
  }

  const prevRoomId = userRooms.get(uid);
  if (prevRoomId && prevRoomId !== room.state.roomId) {
    leaveCurrentRoom(uid);
  }

  const p = createParticipant(uid, profile, false, room.state.participants.length);
  room.state.participants.push(p);
  reassignGridSlots(room);
  userRooms.set(uid, room.state.roomId);
  broadcastRoomState(room);
  broadcastPresence();
  broadcastRoomsDirectory();
  return { ok: true };
}

async function verifyBearerToken(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization Bearer token' });
    return;
  }
  const token = header.slice(7).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired Firebase ID token' });
  }
}

async function bootstrapServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/multiplayer/status', (_req, res) => {
    const publicWaiting = Array.from(rooms.values()).filter(
      (r) => r.state.settings.visibility === 'public' && r.state.status === 'waiting'
    ).length;
    res.json({
      onlineCount: getOnlineCount(),
      totalRooms: rooms.size,
      publicWaitingRooms: publicWaiting,
    });
  });

  app.get('/api/multiplayer/rooms', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    touchHttpSession(user.uid);
    res.json({ rooms: buildPublicRoomSummaries(), onlineCount: getOnlineCount() });
  });

  app.post('/api/multiplayer/heartbeat', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    touchHttpSession(user.uid);
    const activeRoomId = userRooms.get(user.uid);
    const room = activeRoomId ? rooms.get(activeRoomId) : undefined;
    const raceSync =
      room && (room.state.status === 'countdown' || room.state.status === 'racing')
        ? Array.from(room.racers.values()).map((r) => r.sync)
        : null;
    res.json({
      uid: user.uid,
      onlineCount: getOnlineCount(),
      activeRoom: room ? room.state : null,
      rooms: buildPublicRoomSummaries(),
      events: drainPendingEvents(user.uid),
      raceSync,
      serverTimeMs: Date.now(),
    });
  });

  app.post('/api/multiplayer/rooms', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    const body = req.body as {
      profile?: PlayerIdentityPayload;
      settings?: Partial<MultiplayerRoomSettings>;
    };
    if (!body?.profile?.carId) {
      res.status(400).json({ error: 'Missing player profile payload.' });
      return;
    }
    const cleanName = typeof body.settings?.name === 'string' ? body.settings.name.trim() : '';
    if (cleanName && cleanName.length < 2) {
      res.status(400).json({ error: 'Room name must be at least 2 characters.' });
      return;
    }
    leaveCurrentRoom(user.uid);
    const room = createRoomRecord(user.uid, body.profile, body.settings || {});
    userRooms.set(user.uid, room.state.roomId);
    const session = userSockets.get(user.uid) ? socketSessions.get(userSockets.get(user.uid)!) : undefined;
    if (session) session.roomId = room.state.roomId;
    touchHttpSession(user.uid);
    broadcastPresence();
    broadcastRoomsDirectory();
    res.json({ room: room.state });
  });

  app.post('/api/multiplayer/rooms/join', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    const body = req.body as { roomId?: string; profile?: PlayerIdentityPayload };
    const roomId = String(body?.roomId || '').trim();
    if (!roomId || !rooms.has(roomId)) {
      res.status(404).json({ error: 'Room no longer exists.' });
      return;
    }
    if (!body?.profile?.carId) {
      res.status(400).json({ error: 'Missing player profile payload.' });
      return;
    }
    const room = rooms.get(roomId)!;
    const result = joinRoom(user.uid, room, body.profile);
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }
    const ws = userSockets.get(user.uid);
    const session = ws ? socketSessions.get(ws) : undefined;
    if (session) session.roomId = room.state.roomId;
    touchHttpSession(user.uid);
    res.json({ room: room.state });
  });

  app.post('/api/multiplayer/rooms/join-code', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    const body = req.body as { code?: string; profile?: PlayerIdentityPayload };
    const cleanCode = String(body?.code || '').trim().toUpperCase();
    const roomId = codeToRoomId.get(cleanCode);
    if (!roomId || !rooms.has(roomId)) {
      res.status(404).json({ error: 'Room code not found.' });
      return;
    }
    if (!body?.profile?.carId) {
      res.status(400).json({ error: 'Missing player profile payload.' });
      return;
    }
    const room = rooms.get(roomId)!;
    const result = joinRoom(user.uid, room, body.profile);
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }
    const ws = userSockets.get(user.uid);
    const session = ws ? socketSessions.get(ws) : undefined;
    if (session) session.roomId = room.state.roomId;
    touchHttpSession(user.uid);
    res.json({ room: room.state });
  });

  app.post('/api/multiplayer/matchmake', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    const body = req.body as {
      mode?: 'quick_match' | 'ranked';
      environmentId?: EnvironmentId;
      profile?: PlayerIdentityPayload;
    };
    if (!body?.profile?.carId) {
      res.status(400).json({ error: 'Missing player profile payload.' });
      return;
    }
    const targetMode: MultiplayerModeId = body.mode === 'ranked' ? 'ranked' : 'quick_match';
    const playerPoints = body.profile.racingPoints ?? 1000;

    // Look for an open matching waiting room
    const candidates = Array.from(rooms.values())
      .filter(
        (r) =>
          r.state.status === 'waiting' &&
          r.state.settings.visibility === 'public' &&
          r.state.settings.mode === targetMode &&
          r.state.participants.length < r.state.settings.maxPlayers
      )
      .sort((a, b) => {
        if (targetMode === 'ranked') {
          const avgA = a.state.participants.reduce((s, p) => s + p.racingPoints, 0) / Math.max(1, a.state.participants.length);
          const avgB = b.state.participants.reduce((s, p) => s + p.racingPoints, 0) / Math.max(1, b.state.participants.length);
          return Math.abs(avgA - playerPoints) - Math.abs(avgB - playerPoints);
        }
        return b.state.participants.length - a.state.participants.length;
      });

    let chosenRoom = candidates[0];
    if (chosenRoom) {
      const joined = joinRoom(user.uid, chosenRoom, body.profile);
      if (!joined.ok) chosenRoom = undefined as unknown as InternalRoom;
    }

    if (!chosenRoom) {
      leaveCurrentRoom(user.uid);
      const envId = VALID_ENVIRONMENTS.includes(body.environmentId as EnvironmentId)
        ? body.environmentId!
        : targetMode === 'ranked'
          ? 'nightlife'
          : 'downtown';
      chosenRoom = createRoomRecord(user.uid, body.profile, {
        name: targetMode === 'ranked' ? 'Ranked Street Circuit' : 'Quick Match Sprint',
        mode: targetMode,
        visibility: 'public',
        environmentId: envId,
        laps: targetMode === 'ranked' ? 3 : 2,
        maxPlayers: 8,
        nitroAllowed: true,
        collisionsEnabled: true,
      });
      userRooms.set(user.uid, chosenRoom.state.roomId);
    }

    const ws = userSockets.get(user.uid);
    const session = ws ? socketSessions.get(ws) : undefined;
    if (session) session.roomId = chosenRoom.state.roomId;
    touchHttpSession(user.uid);
    broadcastPresence();
    broadcastRoomsDirectory();
    res.json({ room: chosenRoom.state });
  });

  app.post('/api/multiplayer/rooms/:roomId/leave', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    touchHttpSession(user.uid);
    leaveCurrentRoom(user.uid);
    const ws = userSockets.get(user.uid);
    const session = ws ? socketSessions.get(ws) : undefined;
    if (session) session.roomId = null;
    broadcastPresence();
    res.json({ ok: true });
  });

  app.post('/api/multiplayer/rooms/:roomId/ready', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    touchHttpSession(user.uid);
    const room = rooms.get(String(req.params.roomId || ''));
    if (!room || room.state.status !== 'waiting') {
      res.status(404).json({ error: 'Room is not available.' });
      return;
    }
    const p = room.state.participants.find((item) => item.uid === user.uid);
    if (!p) {
      res.status(403).json({ error: 'Not a participant in this room.' });
      return;
    }
    p.ready = Boolean(req.body?.ready);
    const profile = req.body?.profile as PlayerIdentityPayload | undefined;
    if (profile && profile.carId) {
      p.carId = CAR_BASE_MAX_SPEED[profile.carId] ? profile.carId : p.carId;
      p.carCustom = profile.carCustom;
      p.upgrades = profile.upgrades;
      p.driverId = profile.driverId;
      p.driverCustomization = profile.driverCustomization;
    }
    broadcastRoomState(room);
    res.json({ room: room.state });
  });

  app.post('/api/multiplayer/rooms/:roomId/settings', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    touchHttpSession(user.uid);
    const room = rooms.get(String(req.params.roomId || ''));
    if (!room || room.state.status !== 'waiting' || room.state.hostId !== user.uid) {
      res.status(403).json({ error: 'Only the host can update settings while waiting.' });
      return;
    }
    const patch = req.body?.settings as Partial<MultiplayerRoomSettings> | undefined;
    if (patch) {
      if (patch.environmentId && VALID_ENVIRONMENTS.includes(patch.environmentId)) {
        room.state.settings.environmentId = patch.environmentId;
      }
      if (typeof patch.laps === 'number') {
        room.state.settings.laps = Math.min(12, Math.max(1, Math.round(patch.laps)));
      }
      if (typeof patch.maxPlayers === 'number') {
        room.state.settings.maxPlayers = Math.min(8, Math.max(Math.max(2, room.state.participants.length), Math.round(patch.maxPlayers)));
      }
      if (typeof patch.nitroAllowed === 'boolean') room.state.settings.nitroAllowed = patch.nitroAllowed;
      if (typeof patch.collisionsEnabled === 'boolean') room.state.settings.collisionsEnabled = patch.collisionsEnabled;
      if (patch.visibility === 'public' || patch.visibility === 'private') room.state.settings.visibility = patch.visibility;
      if (typeof patch.name === 'string' && patch.name.trim().length >= 2) {
        room.state.settings.name = patch.name.trim().slice(0, 48);
      }
      for (const p of room.state.participants) {
        if (p.uid !== room.state.hostId) p.ready = false;
      }
      broadcastRoomState(room);
      broadcastRoomsDirectory();
    }
    res.json({ room: room.state });
  });

  app.post('/api/multiplayer/rooms/:roomId/kick', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    touchHttpSession(user.uid);
    const room = rooms.get(String(req.params.roomId || ''));
    const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid : '';
    if (!room || room.state.status !== 'waiting' || room.state.hostId !== user.uid || !targetUid || targetUid === user.uid) {
      res.status(403).json({ error: 'Unable to remove player.' });
      return;
    }
    room.state.participants = room.state.participants.filter((p) => p.uid !== targetUid);
    if (userRooms.get(targetUid) === room.state.roomId) userRooms.delete(targetUid);
    const targetWs = userSockets.get(targetUid);
    if (targetWs) {
      const tSess = socketSessions.get(targetWs);
      if (tSess) tSess.roomId = null;
    }
    deliverToUser(targetUid, { type: 'room:kicked', roomId: room.state.roomId });
    reassignGridSlots(room);
    broadcastRoomState(room);
    broadcastRoomsDirectory();
    res.json({ room: room.state });
  });

  app.post('/api/multiplayer/rooms/:roomId/start', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    touchHttpSession(user.uid);
    const room = rooms.get(String(req.params.roomId || ''));
    if (!room || room.state.status !== 'waiting' || room.state.hostId !== user.uid) {
      res.status(403).json({ error: 'Only the host can start the race.' });
      return;
    }
    if (room.state.participants.length < 2) {
      res.status(400).json({ error: 'Need at least 2 players in the lobby to start.' });
      return;
    }
    const unready = room.state.participants.filter((p) => p.uid !== room.state.hostId && !p.ready);
    if (unready.length > 0) {
      res.status(400).json({ error: 'Wait until all racers mark Ready.' });
      return;
    }
    startMultiplayerRace(room);
    res.json({ room: room.state, raceStartTimeMs: room.state.raceStartTimeMs });
  });

  app.post('/api/multiplayer/rooms/:roomId/invite', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    touchHttpSession(user.uid);
    const room = rooms.get(String(req.params.roomId || ''));
    const toUid = typeof req.body?.toUid === 'string' ? req.body.toUid : '';
    if (!room || !toUid || toUid === user.uid) {
      res.status(400).json({ error: 'Invalid invite target.' });
      return;
    }
    const sender = room.state.participants.find((p) => p.uid === user.uid);
    if (!sender) {
      res.status(403).json({ error: 'Not in this room.' });
      return;
    }
    if (!room.state.invitedUids.includes(toUid) && room.state.invitedUids.length < 16) {
      room.state.invitedUids.push(toUid);
    }
    const notice: RoomInviteNotice = {
      inviteId: `inv_${crypto.randomBytes(4).toString('hex')}`,
      roomId: room.state.roomId,
      roomCode: room.state.code,
      roomName: room.state.settings.name,
      mode: room.state.settings.mode,
      environmentId: room.state.settings.environmentId,
      fromUid: user.uid,
      fromName: sender.username || 'Friend',
      sentAtMs: Date.now(),
    };
    deliverToUser(toUid, { type: 'invite:received', invite: notice });
    broadcastRoomState(room);
    res.json({ ok: true, invite: notice });
  });

  app.post('/api/multiplayer/challenge', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    touchHttpSession(user.uid);
    const toUid = typeof req.body?.toUid === 'string' ? req.body.toUid : '';
    const profile = req.body?.profile as PlayerIdentityPayload | undefined;
    const environmentId = VALID_ENVIRONMENTS.includes(req.body?.environmentId as EnvironmentId)
      ? (req.body.environmentId as EnvironmentId)
      : 'nightlife';
    if (!toUid || toUid === user.uid || !profile?.carId) {
      res.status(400).json({ error: 'Invalid challenge request.' });
      return;
    }
    leaveCurrentRoom(user.uid);
    const room = createRoomRecord(user.uid, profile, {
      name: `${sanitizeUsername(profile.username)} 1v1 Duel`,
      mode: 'friend_race',
      visibility: 'private',
      environmentId,
      laps: 3,
      maxPlayers: 2,
      nitroAllowed: true,
      collisionsEnabled: true,
    });
    room.state.invitedUids.push(toUid);
    userRooms.set(user.uid, room.state.roomId);
    const ws = userSockets.get(user.uid);
    const session = ws ? socketSessions.get(ws) : undefined;
    if (session) session.roomId = room.state.roomId;

    const notice: RoomInviteNotice = {
      inviteId: `inv_${crypto.randomBytes(4).toString('hex')}`,
      roomId: room.state.roomId,
      roomCode: room.state.code,
      roomName: room.state.settings.name,
      mode: 'friend_race',
      environmentId,
      fromUid: user.uid,
      fromName: sanitizeUsername(profile.username),
      sentAtMs: Date.now(),
    };
    deliverToUser(toUid, { type: 'invite:received', invite: notice });
    broadcastPresence();
    res.json({ room: room.state });
  });

  app.post('/api/multiplayer/rooms/:roomId/race-state', verifyBearerToken, (req, res) => {
    const user = (req as Request & { firebaseUser?: DecodedIdToken }).firebaseUser!;
    touchHttpSession(user.uid);
    const room = rooms.get(String(req.params.roomId || ''));
    if (!room) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    const now = Date.now();
    const racer = room.racers.get(user.uid);
    let correction: Record<string, unknown> | null = null;
    if (racer && !racer.sync.finished && !racer.sync.dnf && (room.state.status === 'countdown' || room.state.status === 'racing')) {
      const msg = req.body as Record<string, unknown>;
      const raceStartMs = room.state.raceStartTimeMs || now;
      if (now >= raceStartMs - 150) {
        const x = Number(msg.x);
        const y = Number(msg.y);
        const vx = Number(msg.vx);
        const vy = Number(msg.vy);
        const angle = Number(msg.angle);
        const lap = Math.max(1, Math.round(Number(msg.lap || 1)));
        const sampleIdx = Math.max(0, Math.round(Number(msg.sampleIdx || 0)));
        const sampleCount = Math.max(64, Math.round(Number(msg.sampleCount || 512)));
        const progressDist = Number(msg.progressDist || 0);
        const topSpeedKmh = Math.max(0, Math.round(Number(msg.topSpeedKmh || 0)));
        if ([x, y, vx, vy, angle, progressDist].every(Number.isFinite)) {
          const maxEnv = racer.maxSpeedEnvelopePx;
          if (Math.hypot(vx, vy) > maxEnv * 1.15) {
            racer.strikes += 1;
            correction = {
              x: racer.sync.x,
              y: racer.sync.y,
              vx: racer.sync.vx * 0.5,
              vy: racer.sync.vy * 0.5,
              lap: racer.sync.lap,
              progressDist: racer.sync.progressDist,
            };
          } else {
            const sector = Math.min(3, Math.floor((sampleIdx / sampleCount) * 4));
            racer.sectorsVisited.add(sector);
            let acceptedLap = racer.sync.lap;
            if (lap > racer.sync.lap) {
              const lapElapsedMs = now - racer.lastLapAdvanceAtMs;
              if (racer.sectorsVisited.size >= 3 && lapElapsedMs >= 10000) {
                acceptedLap = racer.sync.lap + 1;
                racer.lastLapAdvanceAtMs = now;
                racer.sectorsVisited.clear();
                racer.sectorsVisited.add(sector);
              } else {
                correction = { x, y, vx, vy, lap: racer.sync.lap, progressDist: racer.sync.progressDist };
              }
            }
            racer.lastTelemetryAtMs = now;
            racer.sync.x = x;
            racer.sync.y = y;
            racer.sync.vx = vx;
            racer.sync.vy = vy;
            racer.sync.angle = angle;
            racer.sync.steerAngle = Number(msg.steerAngle || 0);
            racer.sync.wheelSpin = Number(msg.wheelSpin || 0);
            racer.sync.braking = Boolean(msg.braking);
            racer.sync.reversing = Boolean(msg.reversing);
            racer.sync.nitroActive = room.state.settings.nitroAllowed && Boolean(msg.nitroActive);
            racer.sync.drifting = Boolean(msg.drifting);
            racer.sync.slipAngle = Number(msg.slipAngle || 0);
            racer.sync.bodyRoll = Number(msg.bodyRoll || 0);
            racer.sync.pitch = Number(msg.pitch || 0);
            racer.sync.lap = acceptedLap;
            racer.sync.sampleIdx = sampleIdx;
            racer.sync.progressDist = Math.max(racer.sync.progressDist - 250, progressDist);
            racer.sync.topSpeedKmh = Math.min(Math.round(maxEnv * 0.46), Math.max(racer.sync.topSpeedKmh, topSpeedKmh));
            racer.sync.serverTimeMs = now;
            if (acceptedLap > room.state.settings.laps) {
              racer.sync.finished = true;
              racer.sync.finishTimeMs = Math.max(1000, now - raceStartMs);
              broadcastRoom(room, { type: 'race:player_finished', uid: user.uid, finishTimeMs: racer.sync.finishTimeMs });
            }
          }
        }
      }
    }
    res.json({
      racers: Array.from(room.racers.values()).map((r) => r.sync),
      serverTimeMs: now,
      correction,
      events: drainPendingEvents(user.uid),
    });
  });

  if (!IS_PROD) {
    // Vite 8 still serves /@vite/client with an unconditional HMR WebSocket even when
    // hmr: false and ws: false are passed in middlewareMode. Serve a WebSocket-free
    // client shim with full CSS injection support so browsers never hit a dead HMR socket
    // while our own /ws multiplayer WebSocket remains completely unaffected.
    const viteClientShim = `
const sheetsMap = new Map();
const cspNonce = document.querySelector('meta[property=csp-nonce]')?.nonce;
let lastInsertedStyle;

export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (cspNonce) style.setAttribute('nonce', cspNonce);
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}

export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}

const BaseElement = typeof HTMLElement === 'function' ? HTMLElement : class {};
export class ErrorOverlay extends BaseElement {}
`;
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(viteClientShim);
    });

    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const session: SocketSession = {
      ws,
      uid: null,
      emailVerified: false,
      roomId: null,
      lastPingSentMs: 0,
      pingMs: 25,
      msgWindowStart: Date.now(),
      msgCount: 0,
    };
    socketSessions.set(ws, session);

    const authTimeout = setTimeout(() => {
      if (!session.uid && ws.readyState === WebSocket.OPEN) {
        sendWs(ws, { type: 'error', message: 'Authentication timeout' });
        ws.close(4001, 'Auth timeout');
      }
    }, 8000);

    ws.on('message', async (raw) => {
      const now = Date.now();
      if (now - session.msgWindowStart > 1000) {
        session.msgWindowStart = now;
        session.msgCount = 0;
      }
      session.msgCount += 1;
      if (session.msgCount > 60) {
        return; // per-socket anti-flood drop
      }

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'auth') {
        const token = typeof msg.token === 'string' ? msg.token : '';
        try {
          const decoded = await adminAuth.verifyIdToken(token);
          clearTimeout(authTimeout);

          // Single-session replacement if uid already connected
          const oldWs = userSockets.get(decoded.uid);
          if (oldWs && oldWs !== ws) {
            const oldSession = socketSessions.get(oldWs);
            if (oldSession) oldSession.uid = null;
            oldWs.close(4002, 'Session replaced');
          }

          session.uid = decoded.uid;
          session.emailVerified = Boolean(decoded.email_verified);
          userSockets.set(decoded.uid, ws);

          const activeRoomId = userRooms.get(decoded.uid);
          let activeRoom: MultiplayerRoomState | null = null;
          let rejoinSync: MultiplayerRacerSync[] | null = null;

          if (activeRoomId && rooms.has(activeRoomId)) {
            const r = rooms.get(activeRoomId)!;
            session.roomId = activeRoomId;
            const p = r.state.participants.find((item) => item.uid === decoded.uid);
            if (p) p.connected = true;
            const racer = r.racers.get(decoded.uid);
            if (racer && !racer.sync.dnf) {
              racer.sync.connected = true;
              racer.disconnectDeadlineMs = null;
            }
            activeRoom = r.state;
            if (r.state.status === 'countdown' || r.state.status === 'racing') {
              rejoinSync = Array.from(r.racers.values()).map((x) => x.sync);
            }
            broadcastRoomState(r);
          }

          sendWs(ws, {
            type: 'auth:ok',
            uid: decoded.uid,
            onlineCount: getOnlineCount(),
            activeRoom,
            rejoinSync,
          });
          broadcastPresence();
        } catch {
          sendWs(ws, { type: 'error', message: 'Authentication failed' });
          ws.close(4003, 'Unauthorized');
        }
        return;
      }

      if (!session.uid) {
        sendWs(ws, { type: 'error', message: 'Authenticate first' });
        return;
      }

      const uid = session.uid;

      if (type === 'ping') {
        const clientTime = Number(msg.clientTime || Date.now());
        const room = session.roomId ? rooms.get(session.roomId) : undefined;
        if (room) {
          const p = room.state.participants.find((item) => item.uid === uid);
          if (p && typeof msg.measuredPingMs === 'number') {
            p.pingMs = Math.max(4, Math.min(999, Math.round(msg.measuredPingMs)));
          }
        }
        sendWs(ws, {
          type: 'pong',
          clientTime,
          serverTime: Date.now(),
          onlineCount: getOnlineCount(),
        });
        return;
      }

      if (type === 'room:join') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : '';
        const code = typeof msg.code === 'string' ? msg.code.trim().toUpperCase() : '';
        const resolvedId = roomId || (code ? codeToRoomId.get(code) || '' : '');
        const room = rooms.get(resolvedId);
        const profile = msg.profile as PlayerIdentityPayload | undefined;
        if (!room || !profile?.carId) {
          sendWs(ws, { type: 'error', message: 'Room not found' });
          return;
        }
        const joined = joinRoom(uid, room, profile);
        if (!joined.ok) {
          sendWs(ws, { type: 'error', message: joined.error || 'Unable to join room' });
          return;
        }
        session.roomId = room.state.roomId;
        sendWs(ws, { type: 'room:joined', room: room.state });
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(uid);
        session.roomId = null;
        sendWs(ws, { type: 'room:left' });
        broadcastPresence();
        return;
      }

      if (type === 'room:ready') {
        const roomId = userRooms.get(uid);
        const room = roomId ? rooms.get(roomId) : undefined;
        if (!room || room.state.status !== 'waiting') return;
        const p = room.state.participants.find((item) => item.uid === uid);
        if (!p) return;
        p.ready = Boolean(msg.ready);
        const profile = msg.profile as PlayerIdentityPayload | undefined;
        if (profile && profile.carId) {
          p.carId = CAR_BASE_MAX_SPEED[profile.carId] ? profile.carId : p.carId;
          p.carCustom = profile.carCustom;
          p.upgrades = profile.upgrades;
          p.driverId = profile.driverId;
          p.driverCustomization = profile.driverCustomization;
        }
        broadcastRoomState(room);
        return;
      }

      if (type === 'room:update_settings') {
        const roomId = userRooms.get(uid);
        const room = roomId ? rooms.get(roomId) : undefined;
        if (!room || room.state.status !== 'waiting' || room.state.hostId !== uid) return;
        const patch = msg.settings as Partial<MultiplayerRoomSettings> | undefined;
        if (!patch) return;

        if (patch.environmentId && VALID_ENVIRONMENTS.includes(patch.environmentId)) {
          room.state.settings.environmentId = patch.environmentId;
        }
        if (typeof patch.laps === 'number') {
          room.state.settings.laps = Math.min(12, Math.max(1, Math.round(patch.laps)));
        }
        if (typeof patch.maxPlayers === 'number') {
          room.state.settings.maxPlayers = Math.min(8, Math.max(Math.max(2, room.state.participants.length), Math.round(patch.maxPlayers)));
        }
        if (typeof patch.nitroAllowed === 'boolean') {
          room.state.settings.nitroAllowed = patch.nitroAllowed;
        }
        if (typeof patch.collisionsEnabled === 'boolean') {
          room.state.settings.collisionsEnabled = patch.collisionsEnabled;
        }
        if (patch.visibility === 'public' || patch.visibility === 'private') {
          room.state.settings.visibility = patch.visibility;
        }
        if (typeof patch.name === 'string' && patch.name.trim().length >= 2) {
          room.state.settings.name = patch.name.trim().slice(0, 48);
        }

        for (const p of room.state.participants) {
          if (p.uid !== room.state.hostId) p.ready = false;
        }
        broadcastRoomState(room);
        broadcastRoomsDirectory();
        return;
      }

      if (type === 'room:kick') {
        const roomId = userRooms.get(uid);
        const room = roomId ? rooms.get(roomId) : undefined;
        const targetUid = typeof msg.targetUid === 'string' ? msg.targetUid : '';
        if (!room || room.state.status !== 'waiting' || room.state.hostId !== uid || !targetUid || targetUid === uid) return;

        room.state.participants = room.state.participants.filter((p) => p.uid !== targetUid);
        if (userRooms.get(targetUid) === room.state.roomId) userRooms.delete(targetUid);
        const targetWs = userSockets.get(targetUid);
        if (targetWs) {
          const tSess = socketSessions.get(targetWs);
          if (tSess) tSess.roomId = null;
        }
        deliverToUser(targetUid, { type: 'room:kicked', roomId: room.state.roomId });
        reassignGridSlots(room);
        broadcastRoomState(room);
        return;
      }

      if (type === 'invite:send') {
        const roomId = userRooms.get(uid);
        const room = roomId ? rooms.get(roomId) : undefined;
        const toUid = typeof msg.toUid === 'string' ? msg.toUid : '';
        if (!room || !toUid || toUid === uid) return;

        const sender = room.state.participants.find((p) => p.uid === uid);
        if (!room.state.invitedUids.includes(toUid) && room.state.invitedUids.length < 16) {
          room.state.invitedUids.push(toUid);
        }

        const notice: RoomInviteNotice = {
          inviteId: `inv_${crypto.randomBytes(4).toString('hex')}`,
          roomId: room.state.roomId,
          roomCode: room.state.code,
          roomName: room.state.settings.name,
          mode: room.state.settings.mode,
          environmentId: room.state.settings.environmentId,
          fromUid: uid,
          fromName: sender?.username || 'Friend',
          sentAtMs: Date.now(),
        };
        deliverToUser(toUid, { type: 'invite:received', invite: notice });
        broadcastRoomState(room);
        return;
      }

      if (type === 'challenge:send') {
        const toUid = typeof msg.toUid === 'string' ? msg.toUid : '';
        const profile = msg.profile as PlayerIdentityPayload | undefined;
        const environmentId = VALID_ENVIRONMENTS.includes(msg.environmentId as EnvironmentId)
          ? (msg.environmentId as EnvironmentId)
          : 'nightlife';
        if (!toUid || toUid === uid || !profile?.carId) return;

        leaveCurrentRoom(uid);
        const room = createRoomRecord(uid, profile, {
          name: `${sanitizeUsername(profile.username)} 1v1 Duel`,
          mode: 'friend_race',
          visibility: 'private',
          environmentId,
          laps: 3,
          maxPlayers: 2,
          nitroAllowed: true,
          collisionsEnabled: true,
        });
        room.state.invitedUids.push(toUid);
        userRooms.set(uid, room.state.roomId);
        session.roomId = room.state.roomId;

        sendWs(ws, { type: 'room:joined', room: room.state });
        const notice: RoomInviteNotice = {
          inviteId: `inv_${crypto.randomBytes(4).toString('hex')}`,
          roomId: room.state.roomId,
          roomCode: room.state.code,
          roomName: room.state.settings.name,
          mode: 'friend_race',
          environmentId,
          fromUid: uid,
          fromName: sanitizeUsername(profile.username),
          sentAtMs: Date.now(),
        };
        deliverToUser(toUid, { type: 'invite:received', invite: notice });
        broadcastPresence();
        return;
      }

      if (type === 'room:start') {
        const roomId = userRooms.get(uid);
        const room = roomId ? rooms.get(roomId) : undefined;
        if (!room || room.state.status !== 'waiting' || room.state.hostId !== uid) return;

        if (room.state.participants.length < 2) {
          sendWs(ws, { type: 'error', message: 'Need at least 2 players in the lobby to start.' });
          return;
        }
        const unready = room.state.participants.filter((p) => p.uid !== room.state.hostId && !p.ready);
        if (unready.length > 0) {
          sendWs(ws, { type: 'error', message: 'Wait until all racers mark Ready.' });
          return;
        }
        startMultiplayerRace(room);
        return;
      }

      if (type === 'race:state') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : session.roomId || '';
        const room = rooms.get(roomId);
        if (!room || (room.state.status !== 'countdown' && room.state.status !== 'racing')) return;

        const racer = room.racers.get(uid);
        if (!racer || racer.sync.finished || racer.sync.dnf) return;

        const raceStartMs = room.state.raceStartTimeMs || now;
        if (now < raceStartMs - 150) return;

        const x = Number(msg.x);
        const y = Number(msg.y);
        const vx = Number(msg.vx);
        const vy = Number(msg.vy);
        const angle = Number(msg.angle);
        const steerAngle = Number(msg.steerAngle || 0);
        const wheelSpin = Number(msg.wheelSpin || 0);
        const lap = Math.max(1, Math.round(Number(msg.lap || 1)));
        const sampleIdx = Math.max(0, Math.round(Number(msg.sampleIdx || 0)));
        const sampleCount = Math.max(64, Math.round(Number(msg.sampleCount || 512)));
        const progressDist = Number(msg.progressDist || 0);
        const topSpeedKmh = Math.max(0, Math.round(Number(msg.topSpeedKmh || 0)));

        if (![x, y, vx, vy, angle, progressDist].every(Number.isFinite)) return;

        // Anti-Cheat Speed Envelope + Teleport Rejection
        const maxEnv = racer.maxSpeedEnvelopePx;
        const reportedSpeed = Math.hypot(vx, vy);
        if (reportedSpeed > maxEnv * 1.15) {
          racer.strikes += 1;
          sendWs(ws, {
            type: 'race:correct',
            x: racer.sync.x,
            y: racer.sync.y,
            vx: racer.sync.vx * 0.5,
            vy: racer.sync.vy * 0.5,
            lap: racer.sync.lap,
            progressDist: racer.sync.progressDist,
          });
          return;
        }

        if (racer.lastTelemetryAtMs > 0) {
          const dtSec = Math.max(0.02, (now - racer.lastTelemetryAtMs) / 1000);
          const displacement = Math.hypot(x - racer.sync.x, y - racer.sync.y);
          const allowedMax = maxEnv * dtSec + 260;
          if (displacement > allowedMax) {
            racer.strikes += 1;
            if (racer.strikes >= 2) {
              sendWs(ws, {
                type: 'race:correct',
                x: racer.sync.x,
                y: racer.sync.y,
                vx: racer.sync.vx * 0.6,
                vy: racer.sync.vy * 0.6,
                lap: racer.sync.lap,
                progressDist: racer.sync.progressDist,
              });
              return;
            }
          } else {
            racer.strikes = Math.max(0, racer.strikes - 0.25);
          }
        }
        racer.lastTelemetryAtMs = now;

        // 4-Sector Checkpoint Anti-Cheat Validation
        const sector = Math.min(3, Math.floor((sampleIdx / sampleCount) * 4));
        racer.sectorsVisited.add(sector);

        let acceptedLap = racer.sync.lap;
        if (lap > racer.sync.lap) {
          const lapElapsedMs = now - racer.lastLapAdvanceAtMs;
          if (racer.sectorsVisited.size >= 3 && lapElapsedMs >= 10000) {
            acceptedLap = racer.sync.lap + 1;
            racer.lastLapAdvanceAtMs = now;
            racer.sectorsVisited.clear();
            racer.sectorsVisited.add(sector);
          } else {
            sendWs(ws, {
              type: 'race:correct',
              x,
              y,
              vx,
              vy,
              lap: racer.sync.lap,
              progressDist: racer.sync.progressDist,
            });
          }
        }

        racer.sync.x = x;
        racer.sync.y = y;
        racer.sync.vx = vx;
        racer.sync.vy = vy;
        racer.sync.angle = angle;
        racer.sync.steerAngle = steerAngle;
        racer.sync.wheelSpin = wheelSpin;
        racer.sync.braking = Boolean(msg.braking);
        racer.sync.reversing = Boolean(msg.reversing);
        racer.sync.nitroActive = room.state.settings.nitroAllowed && Boolean(msg.nitroActive);
        racer.sync.drifting = Boolean(msg.drifting);
        racer.sync.slipAngle = Number(msg.slipAngle || 0);
        racer.sync.bodyRoll = Number(msg.bodyRoll || 0);
        racer.sync.pitch = Number(msg.pitch || 0);
        racer.sync.lap = acceptedLap;
        racer.sync.sampleIdx = sampleIdx;
        racer.sync.progressDist = Math.max(racer.sync.progressDist - 250, progressDist);
        racer.sync.topSpeedKmh = Math.min(Math.round(maxEnv * 0.46), Math.max(racer.sync.topSpeedKmh, topSpeedKmh));
        racer.sync.serverTimeMs = now;

        if (acceptedLap > room.state.settings.laps) {
          racer.sync.finished = true;
          racer.sync.finishTimeMs = Math.max(1000, now - raceStartMs);
          broadcastRoom(room, {
            type: 'race:player_finished',
            uid,
            finishTimeMs: racer.sync.finishTimeMs,
          });
        }
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      socketSessions.delete(ws);
      if (session.uid && userSockets.get(session.uid) === ws) {
        userSockets.delete(session.uid);
        if (!isUserOnline(session.uid)) {
          const roomId = userRooms.get(session.uid);
          if (roomId && rooms.has(roomId)) {
            const room = rooms.get(roomId)!;
            if (room.state.status === 'countdown' || room.state.status === 'racing') {
              const p = room.state.participants.find((item) => item.uid === session.uid);
              if (p) p.connected = false;
              const racer = room.racers.get(session.uid);
              if (racer) {
                racer.sync.connected = false;
                racer.disconnectDeadlineMs = Date.now() + 20000;
              }
              broadcastRoomState(room);
            } else {
              leaveCurrentRoom(session.uid);
            }
          }
        }
        broadcastPresence();
      }
    });
  });

  // Lightweight janitor to remove stale abandoned rooms every 30 seconds
  setInterval(() => {
    const now = Date.now();
    let removedAny = false;
    for (const room of Array.from(rooms.values())) {
      const anyConnected = room.state.participants.some((p) => p.connected);
      const ageMs = now - room.state.createdAtMs;
      if (
        (!anyConnected && room.state.status !== 'racing' && ageMs > 15000) ||
        (room.state.status === 'waiting' && room.state.participants.length === 0) ||
        (room.state.status === 'finished' && !room.cleanupTimeout)
      ) {
        clearRoomTimers(room);
        codeToRoomId.delete(room.state.code);
        rooms.delete(room.state.roomId);
        for (const p of room.state.participants) {
          if (userRooms.get(p.uid) === room.state.roomId) userRooms.delete(p.uid);
        }
        removedAny = true;
      }
    }
    if (removedAny) {
      broadcastPresence();
      broadcastRoomsDirectory();
    }
  }, 30000);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`STREET KINGS 2 server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });
}

void bootstrapServer();
