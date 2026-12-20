import {
  EnvironmentId,
  MultiplayerModeId,
  MultiplayerRaceSummary,
  MultiplayerRacerSync,
  MultiplayerRoomSettings,
  MultiplayerRoomState,
  PlayerSaveData,
  RoomInviteNotice,
} from '../types/game';
import { CARS, createDefaultCustomization, DEFAULT_UPGRADES } from '../data/cars';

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

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private getTokenFn: (() => Promise<string | null>) | null = null;
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private shouldStayConnected = false;
  private lastPingMs = 24;

  public connected = false;
  public onlineCount = 0;
  public currentRoom: MultiplayerRoomState | null = null;

  private roomListeners = new Set<(room: MultiplayerRoomState | null) => void>();
  private presenceListeners = new Set<(count: number) => void>();
  private inviteListeners = new Set<(invite: RoomInviteNotice) => void>();
  private raceStartListeners = new Set<(room: MultiplayerRoomState, raceStartTimeMs: number) => void>();
  private raceSyncListeners = new Set<(racers: MultiplayerRacerSync[], serverTimeMs: number) => void>();
  private raceCorrectListeners = new Set<(patch: ServerCorrectionPayload) => void>();
  private raceFinishedListeners = new Set<(summary: MultiplayerRaceSummary) => void>();
  private errorListeners = new Set<(msg: string) => void>();

  public async connect(getToken: () => Promise<string | null>): Promise<void> {
    this.getTokenFn = getToken;
    this.shouldStayConnected = true;

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const token = await getToken();
    if (!token) return;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = async () => {
      const freshToken = (await this.getTokenFn?.()) || token;
      this.sendRaw({ type: 'auth', token: freshToken });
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
        this.connected = true;
        this.onlineCount = Number(msg.onlineCount || 1);
        this.emitPresence();
        if (msg.activeRoom) {
          this.setRoom(msg.activeRoom as MultiplayerRoomState);
          const room = msg.activeRoom as MultiplayerRoomState;
          if ((room.status === 'countdown' || room.status === 'racing') && room.raceStartTimeMs) {
            this.raceStartListeners.forEach((cb) => cb(room, room.raceStartTimeMs!));
          }
        }
        if (Array.isArray(msg.rejoinSync)) {
          this.raceSyncListeners.forEach((cb) => cb(msg.rejoinSync as MultiplayerRacerSync[], Date.now()));
        }
        this.startPingLoop();
      } else if (type === 'presence:update') {
        this.onlineCount = Number(msg.onlineCount || this.onlineCount);
        this.emitPresence();
      } else if (type === 'pong') {
        const sent = Number(msg.clientTime || Date.now());
        this.lastPingMs = Math.max(4, Math.min(999, Math.round(Date.now() - sent)));
        this.onlineCount = Number(msg.onlineCount || this.onlineCount);
        this.emitPresence();
      } else if (type === 'room:joined' || type === 'room:update') {
        this.setRoom((msg.room as MultiplayerRoomState) || null);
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
    };

    ws.onclose = () => {
      this.connected = false;
      this.stopPingLoop();
      if (this.shouldStayConnected && !this.reconnectTimer) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          if (this.getTokenFn) {
            void this.connect(this.getTokenFn);
          }
        }, 1800);
      }
    };
  }

  public disconnect(): void {
    this.shouldStayConnected = false;
    this.stopPingLoop();
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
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

  private sendRaw(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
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

  public async fetchPublicRooms(): Promise<{ rooms: MultiplayerRoomState[]; onlineCount: number }> {
    const headers = await this.authHeaders();
    const res = await fetch('/api/multiplayer/rooms', { headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to fetch rooms');
    return data as { rooms: MultiplayerRoomState[]; onlineCount: number };
  }

  public async createRoom(
    profile: ClientIdentityPayload,
    settings: Partial<MultiplayerRoomSettings>
  ): Promise<MultiplayerRoomState> {
    const headers = await this.authHeaders();
    const res = await fetch('/api/multiplayer/rooms', {
      method: 'POST',
      headers,
      body: JSON.stringify({ profile, settings }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create room');
    this.setRoom(data.room as MultiplayerRoomState);
    return data.room as MultiplayerRoomState;
  }

  public async joinRoomByCode(code: string, profile: ClientIdentityPayload): Promise<MultiplayerRoomState> {
    const headers = await this.authHeaders();
    const res = await fetch('/api/multiplayer/rooms/join-code', {
      method: 'POST',
      headers,
      body: JSON.stringify({ code, profile }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to join room');
    this.setRoom(data.room as MultiplayerRoomState);
    return data.room as MultiplayerRoomState;
  }

  public async matchmake(
    mode: Extract<MultiplayerModeId, 'quick_match' | 'ranked'>,
    environmentId: EnvironmentId,
    profile: ClientIdentityPayload
  ): Promise<MultiplayerRoomState> {
    const headers = await this.authHeaders();
    const res = await fetch('/api/multiplayer/matchmake', {
      method: 'POST',
      headers,
      body: JSON.stringify({ mode, environmentId, profile }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Matchmaking failed');
    this.setRoom(data.room as MultiplayerRoomState);
    return data.room as MultiplayerRoomState;
  }

  public joinRoom(roomId: string, profile: ClientIdentityPayload): void {
    this.sendRaw({ type: 'room:join', roomId, profile });
  }

  public leaveRoom(): void {
    this.sendRaw({ type: 'room:leave' });
    this.setRoom(null);
  }

  public setReady(ready: boolean, profile?: ClientIdentityPayload): void {
    this.sendRaw({ type: 'room:ready', ready, profile });
  }

  public updateRoomSettings(settings: Partial<MultiplayerRoomSettings>): void {
    this.sendRaw({ type: 'room:update_settings', settings });
  }

  public kickPlayer(targetUid: string): void {
    this.sendRaw({ type: 'room:kick', targetUid });
  }

  public sendRoomInvite(toUid: string): void {
    this.sendRaw({ type: 'invite:send', toUid });
  }

  public sendDirectChallenge(toUid: string, environmentId: EnvironmentId, profile: ClientIdentityPayload): void {
    this.sendRaw({ type: 'challenge:send', toUid, environmentId, profile });
  }

  public startRace(): void {
    this.sendRaw({ type: 'room:start' });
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
    this.sendRaw({ type: 'race:state', ...payload });
  }

  public onRoom(cb: (room: MultiplayerRoomState | null) => void): () => void {
    this.roomListeners.add(cb);
    cb(this.currentRoom);
    return () => this.roomListeners.delete(cb);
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
