import {
  EnvironmentId,
  MultiplayerModeId,
  MultiplayerRaceSummary,
  MultiplayerRacerSync,
  MultiplayerRoomSettings,
  MultiplayerRoomState,
  PlayerSaveData,
  PublicRoomListing,
  RoomInviteNotice,
} from '../types/game';
import { CARS, createDefaultCustomization, DEFAULT_UPGRADES } from '../data/cars';
import { auth } from '../firebase';
import {
  fsCreateRoom,
  fsFetchOnlineCount,
  fsFetchPublicRooms,
  fsJoinRoomByCode,
  fsJoinRoomById,
  fsKickPlayer,
  fsLeaveRoom,
  fsMatchmake,
  fsSendDirectChallenge,
  fsSendInvite,
  fsSendRaceState,
  fsSetOnlinePresence,
  fsSetReady,
  fsStartRace,
  fsSubscribeInvites,
  fsSubscribePublicRooms,
  fsSubscribeRoom,
  fsUpdateRoomSettings,
} from './firestoreMultiplayerService';
import {
  deleteRoomFromFirestore,
  syncRoomCreatedToFirestore,
  syncRoomUpdateToFirestore,
} from './roomDirectoryService';

export interface ClientIdentityPayload {
  username: string;
  avatarId?: string;
  avatarUrl?: string;
  carId: string;
  carCustom: PlayerSaveData['ownedCars'][string]['customization'];
  upgrades: PlayerSaveData['ownedCars'][string]['upgrades'];
  driverId: string;
  driverCustomization: PlayerSaveData['driverCustomization'];
  rankTitle: string;
  racingPoints: number;
}

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export function buildIdentityPayload(
  username: string,
  save: PlayerSaveData,
  rankTitle: string,
  racingPoints: number,
  avatarUrl?: string
): ClientIdentityPayload {
  const car = CARS.find((c) => c.id === save.activeCarId) || CARS[0];
  const owned = save.ownedCars[car.id];
  return {
    username,
    avatarId: save.avatarId,
    avatarUrl,
    carId: car.id,
    carCustom: owned ? owned.customization : createDefaultCustomization(car),
    upgrades: owned ? owned.upgrades : { ...DEFAULT_UPGRADES },
    driverId: save.activeDriverId,
    driverCustomization: save.driverCustomization,
    rankTitle,
    racingPoints,
  };
}

export type ServerCorrectionPayload = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  lap: number;
  progressDist: number;
};

class HttpMissingEndpointError extends Error {
  constructor(status: number) {
    super(`Server returned an unexpected response (HTTP ${status}).`);
    this.name = 'HttpMissingEndpointError';
  }
}

async function safeReadJson<T>(res: Response): Promise<T & { error?: string }> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text();
  if (!text) return {} as T & { error?: string };
  try {
    return JSON.parse(text) as T & { error?: string };
  } catch {
    if (res.status === 404 || (!contentType.includes('application/json') && res.status >= 400)) {
      throw new HttpMissingEndpointError(res.status);
    }
    throw new Error(`Server returned an unexpected response (HTTP ${res.status}).`);
  }
}

export type TransportMode = 'websocket' | 'http' | 'firestore' | 'none';
type BackendMode = 'unknown' | 'express' | 'firestore';

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private getTokenFn: (() => Promise<string | null>) | null = null;
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private httpPollTimer: number | null = null;
  private wsProbeTimer: number | null = null;
  private fsPresenceTimer: number | null = null;
  private unsubFsRooms: (() => void) | null = null;
  private unsubFsInvites: (() => void) | null = null;
  private unsubFsRoom: (() => void) | null = null;
  private fsAttachedRoomId: string | null = null;
  private backendMode: BackendMode = 'unknown';
  private probePromise: Promise<'express' | 'firestore'> | null = null;
  private reconnectAttempts = 0;
  private wsFailures = 0;
  private wsOpenedAuthed = false;
  private shouldStayConnected = false;
  private lastPingMs = 24;
  private localUid: string | null = null;
  private lastRacePostMs = 0;
  private racePostInFlight = false;
  private activePollIntervalMs = 2500;

  public connected = false;
  public connectionState: ConnectionState = 'disconnected';
  public transportMode: TransportMode = 'none';
  public onlineCount = 0;
  public currentRoom: MultiplayerRoomState | null = null;

  private roomListeners = new Set<(room: MultiplayerRoomState | null) => void>();
  private roomsListListeners = new Set<(rooms: PublicRoomListing[], onlineCount: number) => void>();
  private presenceListeners = new Set<(count: number) => void>();
  private connListeners = new Set<(state: ConnectionState) => void>();
  private inviteListeners = new Set<(invite: RoomInviteNotice) => void>();
  private raceStartListeners = new Set<(room: MultiplayerRoomState, raceStartTimeMs: number) => void>();
  private raceSyncListeners = new Set<(racers: MultiplayerRacerSync[], serverTimeMs: number) => void>();
  private raceCorrectListeners = new Set<(patch: ServerCorrectionPayload) => void>();
  private raceFinishedListeners = new Set<(summary: MultiplayerRaceSummary) => void>();
  private errorListeners = new Set<(msg: string) => void>();

  private setConnectionState(next: ConnectionState): void {
    this.connectionState = next;
    this.connected = next === 'connected';
    this.connListeners.forEach((cb) => cb(next));
  }

  private handleServerEvent(msg: Record<string, unknown>): void {
    const type = String(msg.type || '');
    if (type === 'presence:update') {
      this.onlineCount = Number(msg.onlineCount || this.onlineCount);
      this.emitPresence();
    } else if (type === 'rooms:updated') {
      const rooms = Array.isArray(msg.rooms) ? (msg.rooms as PublicRoomListing[]) : [];
      this.onlineCount = Number(msg.onlineCount || this.onlineCount);
      this.emitPresence();
      this.roomsListListeners.forEach((cb) => cb(rooms, this.onlineCount));
    } else if (type === 'room:joined' || type === 'room:update') {
      const nextRoom = (msg.room as MultiplayerRoomState) || null;
      this.setRoom(nextRoom);
      if (nextRoom && this.localUid) {
        void syncRoomUpdateToFirestore(nextRoom, this.localUid);
      }
    } else if (type === 'room:left' || type === 'room:kicked') {
      this.setRoom(null);
      if (type === 'room:kicked') {
        this.emitError('You were removed from the room by the host.');
      }
    } else if (type === 'invite:received') {
      const invite = msg.invite as RoomInviteNotice;
      this.inviteListeners.forEach((cb) => cb(invite));
    } else if (type === 'race:started') {
      const room = msg.room as MultiplayerRoomState;
      const raceStartTimeMs = Number(msg.raceStartTimeMs || Date.now() + 3000);
      this.setRoom(room);
      if (this.localUid && room.hostId === this.localUid) {
        void syncRoomUpdateToFirestore(room, this.localUid);
      }
      this.raceStartListeners.forEach((cb) => cb(room, raceStartTimeMs));
    } else if (type === 'race:sync') {
      const racers = (msg.racers as MultiplayerRacerSync[]) || [];
      const serverTimeMs = Number(msg.serverTimeMs || Date.now());
      this.raceSyncListeners.forEach((cb) => cb(racers, serverTimeMs));
    } else if (type === 'race:correct') {
      this.raceCorrectListeners.forEach((cb) =>
        cb({
          x: Number(msg.x),
          y: Number(msg.y),
          vx: Number(msg.vx),
          vy: Number(msg.vy),
          lap: Number(msg.lap),
          progressDist: Number(msg.progressDist),
        })
      );
    } else if (type === 'race:finished') {
      const summary = msg.summary as MultiplayerRaceSummary;
      this.raceFinishedListeners.forEach((cb) => cb(summary));
    } else if (type === 'error') {
      this.emitError(String(msg.message || 'Server error'));
    }
  }

  private getCurrentUid(): string | null {
    return this.localUid || auth.currentUser?.uid || null;
  }

  private async ensureBackendMode(): Promise<'express' | 'firestore'> {
    if (this.backendMode !== 'unknown') return this.backendMode;
    if (this.probePromise) return this.probePromise;

    this.probePromise = (async () => {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 4000);
      try {
        const res = await fetch('/api/multiplayer/status', {
          method: 'GET',
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && contentType.includes('application/json')) {
          this.backendMode = 'express';
          return 'express' as const;
        }
        // Host serves only static SPA assets (e.g., 404 HTML/text) — use live Cloud Firestore multiplayer
        this.backendMode = 'firestore';
        return 'firestore' as const;
      } catch {
        this.backendMode = 'firestore';
        return 'firestore' as const;
      } finally {
        window.clearTimeout(timeoutId);
        this.probePromise = null;
      }
    })();

    return this.probePromise;
  }

  private switchToFirestoreMode(): void {
    this.backendMode = 'firestore';
    this.stopPingLoop();
    this.stopHttpPoll();
    this.clearWsProbeTimer();
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      ws.close();
    }
    this.activateFirestoreTransport();
  }

  private activateFirestoreTransport(): void {
    if (!this.shouldStayConnected) return;
    const uid = this.getCurrentUid();
    this.localUid = uid;
    this.reconnectAttempts = 0;
    this.transportMode = 'firestore';
    this.setConnectionState('connected');

    if (uid) {
      void fsSetOnlinePresence(uid, true, this.currentRoom?.roomId || '');
    }

    const refreshOnline = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void fsFetchOnlineCount().then((count) => {
        if (!this.shouldStayConnected || this.transportMode !== 'firestore') return;
        this.onlineCount = Math.max(1, count);
        this.emitPresence();
      });
    };

    refreshOnline();
    if (!this.fsPresenceTimer) {
      this.fsPresenceTimer = window.setInterval(() => {
        if (!this.shouldStayConnected || this.transportMode !== 'firestore') return;
        refreshOnline();
      }, 60000);
    }

    if (!this.unsubFsRooms) {
      this.unsubFsRooms = fsSubscribePublicRooms((rooms) => {
        if (!this.shouldStayConnected || this.transportMode !== 'firestore') return;
        this.roomsListListeners.forEach((cb) => cb(rooms, Math.max(1, this.onlineCount)));
      });
    }

    if (uid && !this.unsubFsInvites) {
      this.unsubFsInvites = fsSubscribeInvites(uid, (invite) => {
        if (!this.shouldStayConnected || this.transportMode !== 'firestore') return;
        this.inviteListeners.forEach((cb) => cb(invite));
      });
    }

    if (this.currentRoom) {
      this.attachFirestoreRoomListener(this.currentRoom.roomId);
    }
  }

  private attachFirestoreRoomListener(roomId: string): void {
    const uid = this.getCurrentUid();
    if (!uid) return;
    if (this.fsAttachedRoomId === roomId && this.unsubFsRoom) return;
    this.detachFirestoreRoomListener();
    this.fsAttachedRoomId = roomId;
    this.unsubFsRoom = fsSubscribeRoom(roomId, uid, {
      onRoom: (room) => {
        this.setRoom(room);
      },
      onRemoved: (reason) => {
        this.detachFirestoreRoomListener();
        this.setRoom(null);
        if (reason === 'kicked') {
          this.emitError('You were removed from the room by the host.');
        } else if (reason === 'closed') {
          this.emitError('The host closed the room.');
        }
      },
      onRaceStarted: (room, raceStartTimeMs) => {
        this.setRoom(room);
        this.raceStartListeners.forEach((cb) => cb(room, raceStartTimeMs));
      },
      onRaceSync: (racers, serverTimeMs) => {
        this.raceSyncListeners.forEach((cb) => cb(racers, serverTimeMs));
      },
      onRaceFinished: (summary) => {
        this.raceFinishedListeners.forEach((cb) => cb(summary));
      },
    });
  }

  private detachFirestoreRoomListener(): void {
    if (this.unsubFsRoom) {
      this.unsubFsRoom();
      this.unsubFsRoom = null;
    }
    this.fsAttachedRoomId = null;
  }

  private stopFirestoreTransport(): void {
    if (this.fsPresenceTimer) {
      window.clearInterval(this.fsPresenceTimer);
      this.fsPresenceTimer = null;
    }
    if (this.unsubFsRooms) {
      this.unsubFsRooms();
      this.unsubFsRooms = null;
    }
    if (this.unsubFsInvites) {
      this.unsubFsInvites();
      this.unsubFsInvites = null;
    }
    this.detachFirestoreRoomListener();
  }

  public async connect(getToken: () => Promise<string | null>, preferWs = true): Promise<void> {
    this.getTokenFn = getToken;
    this.shouldStayConnected = true;
    if (auth.currentUser?.uid) {
      this.localUid = auth.currentUser.uid;
    }

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    if (this.transportMode !== 'http' && this.transportMode !== 'firestore') {
      this.setConnectionState(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');
    }

    const mode = await this.ensureBackendMode();
    if (!this.shouldStayConnected) {
      this.setConnectionState('disconnected');
      return;
    }

    // Use real Cloud Firestore multiplayer directly when no Express backend exists on this host
    if (mode === 'firestore') {
      this.activateFirestoreTransport();
      return;
    }

    let token: string | null = null;
    try {
      token = await getToken();
    } catch {
      this.setConnectionState('error');
      this.scheduleReconnect();
      return;
    }

    if (!token || !this.shouldStayConnected) {
      this.setConnectionState('disconnected');
      return;
    }

    // If WebSockets already failed behind a proxy, run the authenticated HTTPS live transport immediately
    if (!preferWs || this.wsFailures >= 1) {
      const ok = await this.runHttpHeartbeat();
      if (ok) {
        this.activateHttpTransport();
        return;
      }
      if (this.backendMode === 'firestore') {
        this.activateFirestoreTransport();
        return;
      }
      this.setConnectionState('reconnecting');
      this.scheduleReconnect();
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.wsFailures += 1;
      const ok = await this.runHttpHeartbeat();
      if (ok) {
        this.activateHttpTransport();
      } else {
        this.setConnectionState('error');
        this.scheduleReconnect();
      }
      return;
    }
    this.ws = ws;
    this.wsOpenedAuthed = false;

    ws.onopen = async () => {
      if (this.ws !== ws) return;
      try {
        const freshToken = (await this.getTokenFn?.()) || token;
        this.sendRaw({ type: 'auth', token: freshToken });
      } catch {
        this.setConnectionState('error');
      }
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      // Let onclose handle failover cleanly without flashing a false offline error
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      if (type === 'auth:ok') {
        this.wsOpenedAuthed = true;
        this.wsFailures = 0;
        this.reconnectAttempts = 0;
        this.stopHttpPoll();
        this.clearWsProbeTimer();
        this.transportMode = 'websocket';
        this.localUid = typeof msg.uid === 'string' ? msg.uid : null;
        this.setConnectionState('connected');
        this.onlineCount = Number(msg.onlineCount || 1);
        this.emitPresence();
        if (msg.activeRoom) {
          const room = msg.activeRoom as MultiplayerRoomState;
          this.setRoom(room);
          if ((room.status === 'countdown' || room.status === 'racing') && room.raceStartTimeMs) {
            this.raceStartListeners.forEach((cb) => cb(room, room.raceStartTimeMs!));
          }
        }
        if (Array.isArray(msg.rejoinSync)) {
          this.raceSyncListeners.forEach((cb) => cb(msg.rejoinSync as MultiplayerRacerSync[], Date.now()));
        }
        this.startPingLoop();
      } else if (type === 'pong') {
        const sent = Number(msg.clientTime || Date.now());
        this.lastPingMs = Math.max(4, Math.min(999, Math.round(Date.now() - sent)));
        this.onlineCount = Number(msg.onlineCount || this.onlineCount);
        this.emitPresence();
      } else {
        this.handleServerEvent(msg);
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.stopPingLoop();
      if (!this.shouldStayConnected) {
        this.transportMode = 'none';
        this.setConnectionState('disconnected');
        return;
      }

      if (!this.wsOpenedAuthed) {
        this.wsFailures += 1;
        // Immediately fail over to authenticated HTTPS live transport so the player never stalls on Reconnecting...
        void this.runHttpHeartbeat().then((ok) => {
          if (!this.shouldStayConnected) return;
          if (this.backendMode === 'firestore') {
            this.activateFirestoreTransport();
          } else if (ok) {
            this.activateHttpTransport();
          } else {
            this.setConnectionState('reconnecting');
            this.scheduleReconnect();
          }
        });
        return;
      }

      this.setConnectionState('reconnecting');
      this.scheduleReconnect();
    };
  }

  public manualReconnect(): void {
    if (!this.getTokenFn) return;
    this.backendMode = 'unknown';
    this.probePromise = null;
    this.wsFailures = 0;
    this.reconnectAttempts = 0;
    this.clearWsProbeTimer();
    this.stopHttpPoll();
    this.stopFirestoreTransport();
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      ws.close();
    }
    void this.connect(this.getTokenFn, true);
  }

  private activateHttpTransport(): void {
    if (!this.shouldStayConnected) return;
    this.transportMode = 'http';
    this.reconnectAttempts = 0;
    this.setConnectionState('connected');
    this.startHttpPoll();
    // Gently probe WebSocket upgrade every 45s in case proxy starts allowing WS
    this.clearWsProbeTimer();
    this.wsProbeTimer = window.setTimeout(() => {
      this.wsProbeTimer = null;
      if (this.shouldStayConnected && this.transportMode === 'http' && this.getTokenFn && !this.currentRoom) {
        this.wsFailures = 0;
        void this.connect(this.getTokenFn, true);
      }
    }, 45000);
  }

  private async runHttpHeartbeat(): Promise<boolean> {
    if (!this.getTokenFn || !this.shouldStayConnected) return false;
    try {
      const headers = await this.authHeaders();
      const res = await fetch('/api/multiplayer/heartbeat', { method: 'POST', headers });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (res.status === 404 && !contentType.includes('application/json')) {
        this.switchToFirestoreMode();
        return false;
      }
      if (!res.ok) return false;
      const data = await safeReadJson<{
        uid?: string;
        onlineCount?: number;
        activeRoom?: MultiplayerRoomState | null;
        rooms?: PublicRoomListing[];
        events?: Record<string, unknown>[];
        raceSync?: MultiplayerRacerSync[] | null;
        serverTimeMs?: number;
      }>(res);
      if (typeof data.uid === 'string') this.localUid = data.uid;
      if (typeof data.onlineCount === 'number') {
        this.onlineCount = data.onlineCount;
        this.emitPresence();
      }
      if (Array.isArray(data.rooms)) {
        this.roomsListListeners.forEach((cb) => cb(data.rooms!, this.onlineCount));
      }
      if (data.activeRoom !== undefined) {
        const prevRoomId = this.currentRoom?.roomId;
        const prevStatus = this.currentRoom?.status;
        this.setRoom(data.activeRoom);
        if (
          data.activeRoom &&
          (data.activeRoom.status === 'countdown' || data.activeRoom.status === 'racing') &&
          data.activeRoom.raceStartTimeMs &&
          (prevRoomId !== data.activeRoom.roomId || prevStatus === 'waiting')
        ) {
          this.raceStartListeners.forEach((cb) => cb(data.activeRoom!, data.activeRoom!.raceStartTimeMs!));
        }
      }
      if (Array.isArray(data.raceSync)) {
        this.raceSyncListeners.forEach((cb) => cb(data.raceSync!, Number(data.serverTimeMs || Date.now())));
      }
      if (Array.isArray(data.events)) {
        data.events.forEach((evt) => this.handleServerEvent(evt));
      }
      this.reconnectAttempts = 0;
      if (this.connectionState !== 'connected') {
        this.transportMode = 'http';
        this.setConnectionState('connected');
      }
      return true;
    } catch {
      return false;
    }
  }

  private startHttpPoll(): void {
    this.stopHttpPoll();
    const desiredMs = this.currentRoom ? 1100 : 2500;
    this.activePollIntervalMs = desiredMs;
    this.httpPollTimer = window.setInterval(() => {
      if (!this.shouldStayConnected || this.transportMode !== 'http') {
        this.stopHttpPoll();
        return;
      }
      const nextDesired = this.currentRoom ? 1100 : 2500;
      if (nextDesired !== this.activePollIntervalMs) {
        this.startHttpPoll();
        return;
      }
      void this.runHttpHeartbeat().then((ok) => {
        if (this.backendMode === 'firestore') return;
        if (!ok && this.shouldStayConnected && this.transportMode === 'http') {
          this.setConnectionState('reconnecting');
        }
      });
    }, desiredMs);
  }

  private stopHttpPoll(): void {
    if (this.httpPollTimer) {
      window.clearInterval(this.httpPollTimer);
      this.httpPollTimer = null;
    }
  }

  private clearWsProbeTimer(): void {
    if (this.wsProbeTimer) {
      window.clearTimeout(this.wsProbeTimer);
      this.wsProbeTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (!this.shouldStayConnected || this.reconnectTimer) return;
    this.reconnectAttempts = Math.min(8, this.reconnectAttempts + 1);
    const delayMs = Math.min(10000, 1200 * Math.pow(1.45, this.reconnectAttempts - 1));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldStayConnected && this.getTokenFn) {
        void this.connect(this.getTokenFn, this.wsFailures === 0);
      }
    }, delayMs);
  }

  public disconnect(): void {
    const prevUid = this.getCurrentUid();
    const wasFirestore = this.transportMode === 'firestore';
    this.shouldStayConnected = false;
    this.reconnectAttempts = 0;
    this.wsFailures = 0;
    this.transportMode = 'none';
    this.localUid = null;
    this.stopPingLoop();
    this.stopHttpPoll();
    this.stopFirestoreTransport();
    this.clearWsProbeTimer();
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      ws.close();
    }
    if (wasFirestore && prevUid) {
      void fsSetOnlinePresence(prevUid, false, '');
    }
    this.setConnectionState('disconnected');
    this.setRoom(null);
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      this.sendRaw({ type: 'ping', clientTime: Date.now(), measuredPingMs: this.lastPingMs });
    }, 3000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private sendRaw(payload: Record<string, unknown>): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  private setRoom(room: MultiplayerRoomState | null): void {
    this.currentRoom = room;
    this.roomListeners.forEach((cb) => cb(room));
  }

  private emitPresence(): void {
    this.presenceListeners.forEach((cb) => cb(this.onlineCount));
  }

  private emitError(msg: string): void {
    this.errorListeners.forEach((cb) => cb(msg));
  }

  private async authHeaders(): Promise<HeadersInit> {
    const token = await this.getTokenFn?.();
    if (!token) throw new Error('Sign in required for online multiplayer.');
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  }

  public async fetchPublicRooms(): Promise<{ rooms: PublicRoomListing[]; onlineCount: number }> {
    const mode = await this.ensureBackendMode();
    if (mode === 'firestore') {
      const [rooms, onlineCount] = await Promise.all([fsFetchPublicRooms(), fsFetchOnlineCount()]);
      this.onlineCount = Math.max(1, onlineCount);
      this.emitPresence();
      return { rooms, onlineCount: this.onlineCount };
    }
    try {
      const headers = await this.authHeaders();
      const res = await fetch('/api/multiplayer/rooms', { headers });
      const data = await safeReadJson<{ rooms: PublicRoomListing[]; onlineCount: number }>(res);
      if (!res.ok) throw new Error(data.error || 'Failed to fetch public rooms');
      this.onlineCount = Number(data.onlineCount ?? this.onlineCount);
      this.emitPresence();
      return {
        rooms: Array.isArray(data.rooms) ? data.rooms : [],
        onlineCount: this.onlineCount,
      };
    } catch (err) {
      if (err instanceof HttpMissingEndpointError) {
        this.switchToFirestoreMode();
        const [rooms, onlineCount] = await Promise.all([fsFetchPublicRooms(), fsFetchOnlineCount()]);
        this.onlineCount = Math.max(1, onlineCount);
        this.emitPresence();
        return { rooms, onlineCount: this.onlineCount };
      }
      throw err;
    }
  }

  public async createRoom(
    profile: ClientIdentityPayload,
    settings: Partial<MultiplayerRoomSettings>
  ): Promise<MultiplayerRoomState> {
    const mode = await this.ensureBackendMode();
    if (mode === 'firestore') {
      const uid = this.getCurrentUid();
      if (!uid) throw new Error('Sign in required for online multiplayer.');
      const room = await fsCreateRoom(uid, profile, settings);
      this.setRoom(room);
      this.attachFirestoreRoomListener(room.roomId);
      return room;
    }
    try {
      const headers = await this.authHeaders();
      const res = await fetch('/api/multiplayer/rooms', {
        method: 'POST',
        headers,
        body: JSON.stringify({ profile, settings }),
      });
      const data = await safeReadJson<{ room: MultiplayerRoomState }>(res);
      if (!res.ok || !data.room) throw new Error(data.error || 'Failed to create room');
      this.setRoom(data.room);
      void syncRoomCreatedToFirestore(data.room, profile.username);
      return data.room;
    } catch (err) {
      if (err instanceof HttpMissingEndpointError) {
        this.switchToFirestoreMode();
        const uid = this.getCurrentUid();
        if (!uid) throw new Error('Sign in required for online multiplayer.');
        const room = await fsCreateRoom(uid, profile, settings);
        this.setRoom(room);
        this.attachFirestoreRoomListener(room.roomId);
        return room;
      }
      throw err;
    }
  }

  public async joinRoomById(roomId: string, profile: ClientIdentityPayload): Promise<MultiplayerRoomState> {
    const mode = await this.ensureBackendMode();
    if (mode === 'firestore') {
      const uid = this.getCurrentUid();
      if (!uid) throw new Error('Sign in required for online multiplayer.');
      const room = await fsJoinRoomById(uid, roomId, profile);
      this.setRoom(room);
      this.attachFirestoreRoomListener(room.roomId);
      return room;
    }
    try {
      const headers = await this.authHeaders();
      const res = await fetch('/api/multiplayer/rooms/join', {
        method: 'POST',
        headers,
        body: JSON.stringify({ roomId, profile }),
      });
      const data = await safeReadJson<{ room: MultiplayerRoomState }>(res);
      if (!res.ok || !data.room) throw new Error(data.error || 'Failed to join room');
      this.setRoom(data.room);
      if (this.localUid) void syncRoomUpdateToFirestore(data.room, this.localUid);
      return data.room;
    } catch (err) {
      if (err instanceof HttpMissingEndpointError) {
        this.switchToFirestoreMode();
        const uid = this.getCurrentUid();
        if (!uid) throw new Error('Sign in required for online multiplayer.');
        const room = await fsJoinRoomById(uid, roomId, profile);
        this.setRoom(room);
        this.attachFirestoreRoomListener(room.roomId);
        return room;
      }
      throw err;
    }
  }

  public async joinRoomByCode(code: string, profile: ClientIdentityPayload): Promise<MultiplayerRoomState> {
    const mode = await this.ensureBackendMode();
    if (mode === 'firestore') {
      const uid = this.getCurrentUid();
      if (!uid) throw new Error('Sign in required for online multiplayer.');
      const room = await fsJoinRoomByCode(uid, code, profile);
      this.setRoom(room);
      this.attachFirestoreRoomListener(room.roomId);
      return room;
    }
    try {
      const headers = await this.authHeaders();
      const res = await fetch('/api/multiplayer/rooms/join-code', {
        method: 'POST',
        headers,
        body: JSON.stringify({ code, profile }),
      });
      const data = await safeReadJson<{ room: MultiplayerRoomState }>(res);
      if (!res.ok || !data.room) throw new Error(data.error || 'Failed to join room');
      this.setRoom(data.room);
      if (this.localUid) void syncRoomUpdateToFirestore(data.room, this.localUid);
      return data.room;
    } catch (err) {
      if (err instanceof HttpMissingEndpointError) {
        this.switchToFirestoreMode();
        const uid = this.getCurrentUid();
        if (!uid) throw new Error('Sign in required for online multiplayer.');
        const room = await fsJoinRoomByCode(uid, code, profile);
        this.setRoom(room);
        this.attachFirestoreRoomListener(room.roomId);
        return room;
      }
      throw err;
    }
  }

  public async matchmake(
    mode: Extract<MultiplayerModeId, 'quick_match' | 'ranked'>,
    environmentId: EnvironmentId,
    profile: ClientIdentityPayload
  ): Promise<MultiplayerRoomState> {
    const backend = await this.ensureBackendMode();
    if (backend === 'firestore') {
      const uid = this.getCurrentUid();
      if (!uid) throw new Error('Sign in required for online multiplayer.');
      const room = await fsMatchmake(uid, mode, environmentId, profile);
      this.setRoom(room);
      this.attachFirestoreRoomListener(room.roomId);
      return room;
    }
    try {
      const headers = await this.authHeaders();
      const res = await fetch('/api/multiplayer/matchmake', {
        method: 'POST',
        headers,
        body: JSON.stringify({ mode, environmentId, profile }),
      });
      const data = await safeReadJson<{ room: MultiplayerRoomState }>(res);
      if (!res.ok || !data.room) throw new Error(data.error || 'Matchmaking failed');
      this.setRoom(data.room);
      if (data.room.participants.length === 1) {
        void syncRoomCreatedToFirestore(data.room, profile.username);
      } else if (this.localUid) {
        void syncRoomUpdateToFirestore(data.room, this.localUid);
      }
      return data.room;
    } catch (err) {
      if (err instanceof HttpMissingEndpointError) {
        this.switchToFirestoreMode();
        const uid = this.getCurrentUid();
        if (!uid) throw new Error('Sign in required for online multiplayer.');
        const room = await fsMatchmake(uid, mode, environmentId, profile);
        this.setRoom(room);
        this.attachFirestoreRoomListener(room.roomId);
        return room;
      }
      throw err;
    }
  }

  public joinRoom(roomId: string, profile: ClientIdentityPayload): void {
    if (this.transportMode === 'firestore') {
      void this.joinRoomById(roomId, profile).catch((err) => {
        this.emitError(err instanceof Error ? err.message : 'Unable to join room.');
      });
      return;
    }
    const sent = this.sendRaw({ type: 'room:join', roomId, profile });
    if (!sent) {
      void this.joinRoomById(roomId, profile).catch((err) => {
        this.emitError(err instanceof Error ? err.message : 'Unable to join room.');
      });
    }
  }

  private async authedPost<T>(url: string, body: Record<string, unknown> = {}): Promise<T & { error?: string }> {
    const headers = await this.authHeaders();
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    const data = await safeReadJson<T>(res);
    if (!res.ok) throw new Error(data.error || 'Multiplayer request failed.');
    return data;
  }

  public leaveRoom(): void {
    const leavingRoom = this.currentRoom;
    if (this.transportMode === 'firestore') {
      const uid = this.getCurrentUid();
      this.detachFirestoreRoomListener();
      this.setRoom(null);
      if (leavingRoom && uid) {
        void fsLeaveRoom(uid, leavingRoom);
      }
      return;
    }
    const sent = this.sendRaw({ type: 'room:leave' });
    this.setRoom(null);
    if (!sent && leavingRoom) {
      void this.authedPost(`/api/multiplayer/rooms/${encodeURIComponent(leavingRoom.roomId)}/leave`).catch(() => {
        // Non-blocking leave cleanup
      });
    }
    if (leavingRoom && this.localUid && leavingRoom.hostId === this.localUid && leavingRoom.participants.length <= 1) {
      void deleteRoomFromFirestore(leavingRoom.roomId);
    }
  }

  public setReady(ready: boolean, profile?: ClientIdentityPayload): void {
    if (this.transportMode === 'firestore') {
      const uid = this.getCurrentUid();
      if (uid && this.currentRoom) {
        void fsSetReady(uid, this.currentRoom.roomId, ready, profile).catch((err) =>
          this.emitError(err instanceof Error ? err.message : 'Unable to update ready state.')
        );
      }
      return;
    }
    const sent = this.sendRaw({ type: 'room:ready', ready, profile });
    if (!sent && this.currentRoom) {
      void this.authedPost<{ room?: MultiplayerRoomState }>(
        `/api/multiplayer/rooms/${encodeURIComponent(this.currentRoom.roomId)}/ready`,
        { ready, profile }
      )
        .then((data) => {
          if (data.room) this.setRoom(data.room);
        })
        .catch((err) => this.emitError(err instanceof Error ? err.message : 'Unable to update ready state.'));
    }
  }

  public updateRoomSettings(settings: Partial<MultiplayerRoomSettings>): void {
    if (this.transportMode === 'firestore') {
      if (this.currentRoom) {
        void fsUpdateRoomSettings(this.currentRoom.roomId, settings).catch((err) =>
          this.emitError(err instanceof Error ? err.message : 'Unable to update room settings.')
        );
      }
      return;
    }
    const sent = this.sendRaw({ type: 'room:update_settings', settings });
    if (!sent && this.currentRoom) {
      void this.authedPost<{ room?: MultiplayerRoomState }>(
        `/api/multiplayer/rooms/${encodeURIComponent(this.currentRoom.roomId)}/settings`,
        { settings }
      )
        .then((data) => {
          if (data.room) this.setRoom(data.room);
        })
        .catch((err) => this.emitError(err instanceof Error ? err.message : 'Unable to update room settings.'));
    }
  }

  public kickPlayer(targetUid: string): void {
    if (this.transportMode === 'firestore') {
      if (this.currentRoom) {
        void fsKickPlayer(this.currentRoom, targetUid).catch((err) =>
          this.emitError(err instanceof Error ? err.message : 'Unable to remove player.')
        );
      }
      return;
    }
    const sent = this.sendRaw({ type: 'room:kick', targetUid });
    if (!sent && this.currentRoom) {
      void this.authedPost<{ room?: MultiplayerRoomState }>(
        `/api/multiplayer/rooms/${encodeURIComponent(this.currentRoom.roomId)}/kick`,
        { targetUid }
      )
        .then((data) => {
          if (data.room) this.setRoom(data.room);
        })
        .catch((err) => this.emitError(err instanceof Error ? err.message : 'Unable to remove player.'));
    }
  }

  public sendRoomInvite(toUid: string): void {
    if (this.transportMode === 'firestore') {
      const uid = this.getCurrentUid();
      const room = this.currentRoom;
      if (uid && room) {
        const localName =
          room.participants.find((p) => p.uid === uid)?.username ||
          auth.currentUser?.displayName ||
          'StreetRacer';
        void fsSendInvite(uid, localName, room, toUid).catch((err) =>
          this.emitError(err instanceof Error ? err.message : 'Unable to send invite.')
        );
      }
      return;
    }
    const sent = this.sendRaw({ type: 'invite:send', toUid });
    if (!sent && this.currentRoom) {
      void this.authedPost(`/api/multiplayer/rooms/${encodeURIComponent(this.currentRoom.roomId)}/invite`, { toUid }).catch(
        (err) => this.emitError(err instanceof Error ? err.message : 'Unable to send invite.')
      );
    }
  }

  public sendDirectChallenge(toUid: string, environmentId: EnvironmentId, profile: ClientIdentityPayload): void {
    if (this.transportMode === 'firestore') {
      const uid = this.getCurrentUid();
      if (!uid) {
        this.emitError('Sign in required for online multiplayer.');
        return;
      }
      void fsSendDirectChallenge(uid, toUid, environmentId, profile)
        .then((room) => {
          this.setRoom(room);
          this.attachFirestoreRoomListener(room.roomId);
        })
        .catch((err) => this.emitError(err instanceof Error ? err.message : 'Unable to send 1v1 challenge.'));
      return;
    }
    const sent = this.sendRaw({ type: 'challenge:send', toUid, environmentId, profile });
    if (!sent) {
      void this.authedPost<{ room?: MultiplayerRoomState }>('/api/multiplayer/challenge', {
        toUid,
        environmentId,
        profile,
      })
        .then((data) => {
          if (data.room) this.setRoom(data.room);
        })
        .catch((err) => this.emitError(err instanceof Error ? err.message : 'Unable to send 1v1 challenge.'));
    }
  }

  public startRace(): void {
    if (this.transportMode === 'firestore') {
      if (this.currentRoom) {
        const room = this.currentRoom;
        void fsStartRace(room).catch((err) =>
          this.emitError(err instanceof Error ? err.message : 'Unable to start race.')
        );
      }
      return;
    }
    const sent = this.sendRaw({ type: 'room:start' });
    if (!sent && this.currentRoom) {
      void this.authedPost<{ room?: MultiplayerRoomState; raceStartTimeMs?: number }>(
        `/api/multiplayer/rooms/${encodeURIComponent(this.currentRoom.roomId)}/start`
      )
        .then((data) => {
          if (data.room && data.raceStartTimeMs) {
            this.setRoom(data.room);
            this.raceStartListeners.forEach((cb) => cb(data.room!, data.raceStartTimeMs!));
          }
        })
        .catch((err) => this.emitError(err instanceof Error ? err.message : 'Unable to start race.'));
    }
  }

  public sendRaceState(payload: {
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
    sampleCount: number;
    progressDist: number;
    topSpeedKmh: number;
    finished: boolean;
  }): void {
    if (this.transportMode === 'firestore') {
      const uid = this.getCurrentUid();
      if (!uid || !this.shouldStayConnected) return;
      const now = Date.now();
      if (!payload.finished && (this.racePostInFlight || now - this.lastRacePostMs < 200)) return;
      this.lastRacePostMs = now;
      this.racePostInFlight = true;
      void fsSendRaceState(uid, payload)
        .catch(() => {
          // Retry cleanly on next tick
        })
        .finally(() => {
          this.racePostInFlight = false;
        });
      return;
    }

    const sent = this.sendRaw({ type: 'race:state', ...payload });
    if (sent || !this.shouldStayConnected) return;

    // Rate-limited HTTPS race telemetry sync fallback (max ~8Hz, single in-flight request)
    const now = Date.now();
    if (this.racePostInFlight || now - this.lastRacePostMs < 120) return;
    this.lastRacePostMs = now;
    this.racePostInFlight = true;
    void this.authedPost<{
      racers?: MultiplayerRacerSync[];
      serverTimeMs?: number;
      correction?: ServerCorrectionPayload | null;
      events?: Record<string, unknown>[];
    }>(`/api/multiplayer/rooms/${encodeURIComponent(payload.roomId)}/race-state`, payload)
      .then((data) => {
        if (Array.isArray(data.racers)) {
          this.raceSyncListeners.forEach((cb) => cb(data.racers!, Number(data.serverTimeMs || Date.now())));
        }
        if (data.correction) {
          this.raceCorrectListeners.forEach((cb) => cb(data.correction!));
        }
        if (Array.isArray(data.events)) {
          data.events.forEach((evt) => this.handleServerEvent(evt));
        }
      })
      .catch((err) => {
        if (err instanceof HttpMissingEndpointError) {
          this.switchToFirestoreMode();
        }
      })
      .finally(() => {
        this.racePostInFlight = false;
      });
  }

  public onRoom(cb: (room: MultiplayerRoomState | null) => void): () => void {
    this.roomListeners.add(cb);
    cb(this.currentRoom);
    return () => this.roomListeners.delete(cb);
  }

  public onRoomsUpdated(cb: (rooms: PublicRoomListing[], onlineCount: number) => void): () => void {
    this.roomsListListeners.add(cb);
    return () => this.roomsListListeners.delete(cb);
  }

  public onConnectionState(cb: (state: ConnectionState) => void): () => void {
    this.connListeners.add(cb);
    cb(this.connectionState);
    return () => this.connListeners.delete(cb);
  }

  public onPresence(cb: (count: number) => void): () => void {
    this.presenceListeners.add(cb);
    cb(this.onlineCount);
    return () => this.presenceListeners.delete(cb);
  }

  public onInvite(cb: (invite: RoomInviteNotice) => void): () => void {
    this.inviteListeners.add(cb);
    return () => this.inviteListeners.delete(cb);
  }

  public onRaceStarted(cb: (room: MultiplayerRoomState, raceStartTimeMs: number) => void): () => void {
    this.raceStartListeners.add(cb);
    return () => this.raceStartListeners.delete(cb);
  }

  public onRaceSync(cb: (racers: MultiplayerRacerSync[], serverTimeMs: number) => void): () => void {
    this.raceSyncListeners.add(cb);
    return () => this.raceSyncListeners.delete(cb);
  }

  public onRaceCorrection(cb: (patch: ServerCorrectionPayload) => void): () => void {
    this.raceCorrectListeners.add(cb);
    return () => this.raceCorrectListeners.delete(cb);
  }

  public onRaceFinished(cb: (summary: MultiplayerRaceSummary) => void): () => void {
    this.raceFinishedListeners.add(cb);
    return () => this.raceFinishedListeners.delete(cb);
  }

  public onError(cb: (msg: string) => void): () => void {
    this.errorListeners.add(cb);
    return () => this.errorListeners.delete(cb);
  }
}

export const multiplayerClient = new MultiplayerClient();
