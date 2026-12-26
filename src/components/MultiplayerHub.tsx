import {
  Check,
  Copy,
  Crown,
  Globe,
  History,
  KeyRound,
  LogIn,
  LogOut,
  Play,
  RefreshCw,
  Search,
  Shield,
  SlidersHorizontal,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { useAuth } from '../contexts/AuthContext';
import { CARS, createDefaultCustomization } from '../data/cars';
import { ENVIRONMENTS } from '../data/environments';
import { db } from '../firebase';
import {
  CloudUserRecord,
  getPublicProfile,
  searchPublicProfiles,
} from '../services/firebaseProfileService';
import {
  acceptFriendRequest,
  removeOrDeclineFriend,
  sendFriendRequest,
  subscribeFriendships,
} from '../services/friendsService';
import { fetchLeaderboard } from '../services/leaderboardService';
import { buildIdentityPayload, ConnectionState, multiplayerClient } from '../services/multiplayerClient';
import {
  EnvironmentId,
  FriendRecord,
  LeaderboardPeriod,
  LeaderboardRecord,
  MultiplayerModeId,
  MultiplayerRoomState,
  PlayerSaveData,
  PublicProfileData,
  PublicRoomListing,
  RoomInviteNotice,
} from '../types/game';
import { AvatarPortrait } from './AvatarPortrait';
import { CarPreviewCanvas } from './CarPreviewCanvas';
import { PublicProfileModal } from './PublicProfileModal';

interface MultiplayerHubProps {
  save: PlayerSaveData;
  cloudRecord: CloudUserRecord | null;
  room: MultiplayerRoomState | null;
  onlineCount: number;
  invites: RoomInviteNotice[];
  onDismissInvite: (inviteId: string) => void;
  onOpenAuth: () => void;
}

type MpSubTab = 'modes' | 'friends' | 'leaderboards' | 'history';

interface RaceHistoryItem {
  raceId: string;
  mode: string;
  environmentId: EnvironmentId;
  laps: number;
  winnerId: string;
  results: {
    uid: string;
    username: string;
    position: number;
    cashEarned: number;
    pointsDelta: number;
    finishTimeMs: number | null;
    dnf: boolean;
  }[];
}

const MODE_CARDS: {
  id: MultiplayerModeId;
  title: string;
  subtitle: string;
  accent: string;
  icon: typeof Zap;
}[] = [
  {
    id: 'quick_match',
    title: 'Quick Match',
    subtitle: 'Instant 2–8 racer matchmaking',
    accent: 'border-amber-500/45 hover:border-amber-400',
    icon: Zap,
  },
  {
    id: 'public_room',
    title: 'Public Rooms',
    subtitle: 'Browse or open a public circuit',
    accent: 'border-sky-500/40 hover:border-sky-400',
    icon: Globe,
  },
  {
    id: 'private_room',
    title: 'Private Room',
    subtitle: 'Invite-only lobby with room code',
    accent: 'border-emerald-500/40 hover:border-emerald-400',
    icon: KeyRound,
  },
  {
    id: 'friend_race',
    title: 'Friend Racing',
    subtitle: 'Challenge online friends directly',
    accent: 'border-cyan-500/40 hover:border-cyan-400',
    icon: Users,
  },
  {
    id: 'ranked',
    title: 'Ranked Racing',
    subtitle: 'ELO points & global leaderboards',
    accent: 'border-purple-500/45 hover:border-purple-400',
    icon: Trophy,
  },
  {
    id: 'custom',
    title: 'Custom Racing',
    subtitle: 'Track, laps, nitro & collision rules',
    accent: 'border-orange-500/40 hover:border-orange-400',
    icon: SlidersHorizontal,
  },
];

export function MultiplayerHub({
  save,
  cloudRecord,
  room,
  onlineCount,
  invites,
  onDismissInvite,
  onOpenAuth,
}: MultiplayerHubProps) {
  const { user, logout, resendVerificationEmail } = useAuth();
  const [subTab, setSubTab] = useState<MpSubTab>('modes');
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Room directory & join-by-code
  const [publicRooms, setPublicRooms] = useState<PublicRoomListing[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [connState, setConnState] = useState<ConnectionState>(multiplayerClient.connectionState);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Custom / Create room config
  const [createPanelMode, setCreatePanelMode] = useState<MultiplayerModeId | null>(null);
  const [roomName, setRoomName] = useState('Midnight Apex Run');
  const [roomEnv, setRoomEnv] = useState<EnvironmentId>('nightlife');
  const [roomLaps, setRoomLaps] = useState(3);
  const [roomMaxPlayers, setRoomMaxPlayers] = useState(6);
  const [roomNitro, setRoomNitro] = useState(true);
  const [roomCollisions, setRoomCollisions] = useState(true);

  // Friends state
  const [friendships, setFriendships] = useState<FriendRecord[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<Record<string, PublicProfileData>>({});
  const fetchedFriendUidsRef = useRef<Set<string>>(new Set());
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<PublicProfileData[]>([]);
  const [searching, setSearching] = useState(false);

  // Leaderboards state
  const [lbPeriod, setLbPeriod] = useState<LeaderboardPeriod>('all_time');
  const [lbEntries, setLbEntries] = useState<LeaderboardRecord[]>([]);
  const [lbLoading, setLbLoading] = useState(false);

  // Race History
  const [historyRows, setHistoryRows] = useState<RaceHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Inspect public profile modal
  const [inspectedProfile, setInspectedProfile] = useState<PublicProfileData | null>(null);

  const identity = useMemo(() => {
    const username = cloudRecord?.username || user?.displayName || 'StreetRacer';
    const mpStats = cloudRecord?.multiplayerStats;
    return buildIdentityPayload(
      username,
      save,
      mpStats?.rankTitle || 'Underground Rookie',
      mpStats?.rankedPoints ?? 1000,
      user?.photoURL || undefined
    );
  }, [cloudRecord, save, user]);

  // Listen to WebSocket errors, connection state, and live public room directory pushes
  useEffect(() => {
    const offErr = multiplayerClient.onError((msg) => setErrorMsg(msg));
    const offConn = multiplayerClient.onConnectionState((state) => setConnState(state));
    const offRooms = multiplayerClient.onRoomsUpdated((rows) => {
      setPublicRooms(rows);
      setRoomsError(null);
    });
    return () => {
      offErr();
      offConn();
      offRooms();
    };
  }, []);

  // Load public rooms
  const refreshPublicRooms = useCallback(async () => {
    if (!user) return;
    setRoomsLoading(true);
    try {
      const data = await multiplayerClient.fetchPublicRooms();
      setPublicRooms(data.rooms);
      setRoomsError(null);
    } catch (err) {
      setRoomsError(err instanceof Error ? err.message : 'Unable to reach multiplayer server.');
    } finally {
      setRoomsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user || room) return;
    void refreshPublicRooms();
    // Skip redundant polling when live push transport (Firestore onSnapshot or WebSocket) is active
    if (multiplayerClient.transportMode === 'firestore' || multiplayerClient.transportMode === 'websocket') {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      if (multiplayerClient.transportMode === 'firestore' || multiplayerClient.transportMode === 'websocket') {
        return;
      }
      void refreshPublicRooms();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [user, room, refreshPublicRooms, connState]);

  // Subscribe to friendships
  useEffect(() => {
    if (!user) {
      setFriendships([]);
      fetchedFriendUidsRef.current.clear();
      return;
    }
    const unsub = subscribeFriendships(user.uid, (rows) => {
      setFriendships(rows);
    });
    return () => unsub();
  }, [user]);

  // Hydrate friend public profiles (deduplicated to avoid redundant Firestore reads)
  useEffect(() => {
    if (!user || friendships.length === 0) return;
    const otherUids = Array.from(
      new Set(
        friendships
          .filter((f) => f.status === 'accepted')
          .map((f) => (f.requesterId === user.uid ? f.recipientId : f.requesterId))
      )
    );
    otherUids.forEach((uid) => {
      if (fetchedFriendUidsRef.current.has(uid)) return;
      fetchedFriendUidsRef.current.add(uid);
      void getPublicProfile(uid)
        .then((prof) => {
          if (prof) {
            setFriendProfiles((prev) => ({ ...prev, [uid]: prof }));
          }
        })
        .catch(() => {
          fetchedFriendUidsRef.current.delete(uid);
        });
    });
  }, [user, friendships]);

  // Fetch Leaderboards when tab active
  const loadLeaderboards = useCallback(async (period: LeaderboardPeriod) => {
    if (!user) return;
    setLbLoading(true);
    try {
      const rows = await fetchLeaderboard(period);
      setLbEntries(rows);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load leaderboards.');
    } finally {
      setLbLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (subTab === 'leaderboards' && user) {
      void loadLeaderboards(lbPeriod);
    }
  }, [subTab, lbPeriod, user, loadLeaderboards]);

  // Fetch Recent Race History
  useEffect(() => {
    if (subTab !== 'history' || !user) return;
    setHistoryLoading(true);
    const q = query(
      collection(db, 'raceHistory'),
      where('participantIds', 'array-contains', user.uid),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    getDocs(q)
      .then((snap) => {
        setHistoryRows(snap.docs.map((d) => d.data() as RaceHistoryItem));
      })
      .catch(() => {
        // Fallback without composite index
        const qSimple = query(
          collection(db, 'raceHistory'),
          where('participantIds', 'array-contains', user.uid),
          limit(20)
        );
        getDocs(qSimple)
          .then((snap) => setHistoryRows(snap.docs.map((d) => d.data() as RaceHistoryItem)))
          .catch(() => setHistoryRows([]));
      })
      .finally(() => setHistoryLoading(false));
  }, [subTab, user]);

  const handleModeClick = async (mode: MultiplayerModeId) => {
    soundEngine.playUiClick(740);
    if (!user) {
      onOpenAuth();
      return;
    }
    setErrorMsg(null);

    if (mode === 'quick_match' || mode === 'ranked') {
      setBusyMsg(mode === 'ranked' ? 'Matching ranked drivers...' : 'Finding open race...');
      try {
        await multiplayerClient.matchmake(mode, roomEnv, identity);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Matchmaking failed.');
      } finally {
        setBusyMsg(null);
      }
      return;
    }

    if (mode === 'friend_race') {
      setSubTab('friends');
      return;
    }

    setCreatePanelMode(mode);
    setRoomName(
      mode === 'private_room'
        ? `${identity.username}'s Private Room`
        : mode === 'custom'
          ? `${identity.username}'s Custom GP`
          : `${identity.username}'s Public Circuit`
    );
  };

  const handleCreateRoomSubmit = async () => {
    if (!user || !createPanelMode) return;
    soundEngine.playUiClick(780);
    setErrorMsg(null);
    setBusyMsg('Creating lobby...');
    try {
      await multiplayerClient.createRoom(identity, {
        name: roomName,
        mode: createPanelMode,
        visibility: createPanelMode === 'private_room' ? 'private' : 'public',
        environmentId: roomEnv,
        laps: roomLaps,
        maxPlayers: roomMaxPlayers,
        nitroAllowed: roomNitro,
        collisionsEnabled: roomCollisions,
      });
      setCreatePanelMode(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleJoinPublicRoom = async (target: PublicRoomListing) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    const playerCount = target.playerCount ?? target.participants.length;
    const isFull = target.isFull ?? playerCount >= target.settings.maxPlayers;
    if (target.status !== 'waiting' || isFull) {
      setErrorMsg(isFull ? 'This room is already full.' : 'This race has already started.');
      return;
    }
    if (busyMsg) return;
    setErrorMsg(null);
    setBusyMsg(`Joining ${target.settings.name}...`);
    try {
      await multiplayerClient.joinRoomById(target.roomId, identity);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to join room.');
      void refreshPublicRooms();
    } finally {
      setBusyMsg(null);
    }
  };

  const handleJoinByCode = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (busyMsg) return;
    const clean = joinCodeInput.trim().toUpperCase();
    if (clean.length < 4) {
      setErrorMsg('Enter a valid room code (at least 4 characters).');
      return;
    }
    setErrorMsg(null);
    setBusyMsg(`Joining ${clean}...`);
    try {
      await multiplayerClient.joinRoomByCode(clean, identity);
      setJoinCodeInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Room code not found.');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleSearchPlayers = async () => {
    if (!user) return;
    setSearching(true);
    setErrorMsg(null);
    try {
      const results = await searchPublicProfiles(searchTerm);
      setSearchResults(results.filter((p) => p.uid !== user.uid));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleSendFriendRequest = async (target: PublicProfileData) => {
    if (!user) return;
    try {
      await sendFriendRequest(
        user.uid,
        identity.username,
        target.uid,
        target.username,
        save.avatarId,
        target.avatarId
      );
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send friend request.');
    }
  };

  const handleInspectUid = async (uid: string) => {
    if (!user) return;
    try {
      const prof = await getPublicProfile(uid);
      if (prof) setInspectedProfile(prof);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load profile.');
    }
  };

  const acceptedFriends = useMemo(
    () => friendships.filter((f) => f.status === 'accepted'),
    [friendships]
  );
  const incomingRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.recipientId === user?.uid),
    [friendships, user?.uid]
  );
  const outgoingRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.requesterId === user?.uid),
    [friendships, user?.uid]
  );
  const friendUidSet = useMemo(() => {
    const s = new Set<string>();
    acceptedFriends.forEach((f) => {
      if (user) s.add(f.requesterId === user.uid ? f.recipientId : f.requesterId);
    });
    return s;
  }, [acceptedFriends, user]);

  // ---------------------------------------------------------------------------
  // RENDER: ACTIVE MULTIPLAYER ROOM LOBBY
  // ---------------------------------------------------------------------------
  if (room && user) {
    const isHost = room.hostId === user.uid;
    const localPart = room.participants.find((p) => p.uid === user.uid);
    const roomTrack = ENVIRONMENTS.find((e) => e.id === room.settings.environmentId) || ENVIRONMENTS[0];
    const allOthersReady = room.participants.every((p) => p.isHost || p.ready);
    const canStart = isHost && room.participants.length >= 2 && allOthersReady && room.status === 'waiting';

    return (
      <div className="space-y-6">
        {/* Lobby Header */}
        <div className="rounded-2xl bg-[#11151F]/90 backdrop-blur-md border border-white/12 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 text-xs font-semibold text-amber-400">
              <span>{room.settings.mode.replace('_', ' ').toUpperCase()}</span>
              <span className="text-white/25">·</span>
              <span className={room.settings.visibility === 'private' ? 'text-sky-300' : 'text-slate-300'}>
                {room.settings.visibility.toUpperCase()}
              </span>
              <span className="text-white/25">·</span>
              <span className="text-emerald-400 font-mono-tabular uppercase">{room.status}</span>
            </div>
            <h1 className="font-display text-3xl font-extrabold text-white">{room.settings.name}</h1>
            <p className="text-xs text-slate-300">
              {roomTrack.city} · {roomTrack.name} · {room.settings.laps} Laps ·{' '}
              {room.settings.nitroAllowed ? 'Nitro On' : 'No Nitro'} ·{' '}
              {room.settings.collisionsEnabled ? 'Collisions On' : 'Ghost'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(room.code);
                setCopiedCode(true);
                window.setTimeout(() => setCopiedCode(false), 1800);
              }}
              className="px-4 py-2.5 rounded-xl bg-[#0B0D11] border border-amber-500/40 text-amber-300 font-mono-tabular font-bold text-sm flex items-center gap-2 cursor-pointer"
            >
              <span>CODE: {room.code}</span>
              {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                multiplayerClient.leaveRoom();
              }}
              className="px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-xs font-bold cursor-pointer"
            >
              Leave Lobby
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="px-4 py-3 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-200 flex items-center justify-between">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Player Grid Cards (2–8 Racers) */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">
                Starting Grid ({room.participants.length} / {room.settings.maxPlayers})
              </h2>
              <span className="text-xs text-slate-400 font-mono-tabular">{onlineCount} Players Online</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {room.participants.map((p) => {
                const pCar = CARS.find((c) => c.id === p.carId) || CARS[0];
                const isSelf = p.uid === user.uid;
                return (
                  <div
                    key={p.uid}
                    className={`rounded-xl bg-[#11151F]/90 border p-3.5 space-y-3 ${
                      isSelf ? 'border-amber-500/55' : 'border-white/10'
                    }`}
                  >
                    <div className="h-24 rounded-lg bg-[#090B10] border border-white/8 relative overflow-hidden">
                      <CarPreviewCanvas
                        car={pCar}
                        customization={p.carCustom || createDefaultCustomization(pCar)}
                        viewMode="side"
                        headlightsOn
                        autoSpin={false}
                        scale={1.55}
                        className="w-full h-full"
                      />
                      <span className="absolute top-2 left-2 text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-[#0B0D11]/85 text-slate-200 border border-white/10">
                        GRID #{p.gridSlot + 1}
                      </span>
                      <span className="absolute top-2 right-2 text-[10px] font-mono-tabular px-2 py-0.5 rounded bg-[#0B0D11]/85 text-emerald-400 border border-white/10">
                        {p.pingMs}ms
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleInspectUid(p.uid)}
                        className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer group"
                      >
                        <AvatarPortrait avatarId={p.avatarId} size={34} rounded="lg" showFrame />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                            <span className="font-bold text-sm text-white truncate group-hover:text-amber-300">
                              {p.username}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {pCar.brand} {pCar.name} · {p.rankTitle}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-md border ${
                            p.ready
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-white/5 border-white/10 text-slate-400'
                          }`}
                        >
                          {p.isHost ? 'HOST' : p.ready ? 'READY' : 'WAITING'}
                        </span>
                        {isHost && !isSelf && (
                          <button
                            type="button"
                            onClick={() => multiplayerClient.kickPlayer(p.uid)}
                            title="Remove player"
                            className="p-1.5 rounded-md bg-red-500/10 hover:bg-red-500/25 text-red-300 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Sidebar: Ready / Start + Host Settings + Invite Friends */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-xl bg-[#11151F]/90 border border-white/12 p-5 space-y-4">
              {isHost ? (
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={() => {
                    soundEngine.playUiClick(840);
                    multiplayerClient.startRace();
                  }}
                  className="w-full py-3.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-white/10 disabled:text-slate-400 text-black font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {room.participants.length < 2
                      ? 'Waiting for 2+ Racers'
                      : !allOthersReady
                        ? 'Waiting for Ready Checks'
                        : 'Launch Online Race'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick(740);
                    multiplayerClient.setReady(!(localPart?.ready ?? false), identity);
                  }}
                  className={`w-full py-3.5 px-4 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                    localPart?.ready
                      ? 'bg-emerald-500 text-black hover:bg-emerald-400'
                      : 'bg-amber-500 text-black hover:bg-amber-400'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>{localPart?.ready ? 'Ready for Grid (Click to Unready)' : 'Mark Ready'}</span>
                </button>
              )}

              {/* Host Settings Editor */}
              {isHost && room.status === 'waiting' && (
                <div className="space-y-3 pt-3 border-t border-white/10">
                  <div className="text-xs font-bold text-slate-200">Host Race Controls</div>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-slate-400">Circuit</span>
                    <select
                      value={room.settings.environmentId}
                      onChange={(e) =>
                        multiplayerClient.updateRoomSettings({ environmentId: e.target.value as EnvironmentId })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/12 text-xs text-white"
                    >
                      {ENVIRONMENTS.map((env) => (
                        <option key={env.id} value={env.id}>
                          {env.city} — {env.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-400">Laps</span>
                      <select
                        value={room.settings.laps}
                        onChange={(e) => multiplayerClient.updateRoomSettings({ laps: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/12 text-xs text-white font-mono-tabular"
                      >
                        {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                          <option key={n} value={n}>
                            {n} {n === 1 ? 'Lap' : 'Laps'}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-400">Max Grid</span>
                      <select
                        value={room.settings.maxPlayers}
                        onChange={(e) =>
                          multiplayerClient.updateRoomSettings({ maxPlayers: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/12 text-xs text-white font-mono-tabular"
                      >
                        {[2, 4, 6, 8]
                          .filter((n) => n >= room.participants.length)
                          .map((n) => (
                            <option key={n} value={n}>
                              {n} Racers
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-slate-300">Allow Nitro</span>
                    <input
                      type="checkbox"
                      checked={room.settings.nitroAllowed}
                      onChange={(e) => multiplayerClient.updateRoomSettings({ nitroAllowed: e.target.checked })}
                      className="accent-amber-500 w-4 h-4 cursor-pointer"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Car Collisions</span>
                    <input
                      type="checkbox"
                      checked={room.settings.collisionsEnabled}
                      onChange={(e) =>
                        multiplayerClient.updateRoomSettings({ collisionsEnabled: e.target.checked })
                      }
                      className="accent-amber-500 w-4 h-4 cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Invite Friends to Current Lobby */}
            <div className="rounded-xl bg-[#11151F]/90 border border-white/12 p-5 space-y-3">
              <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-amber-400" />
                <span>Invite Friends</span>
              </div>
              {acceptedFriends.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Add friends in the Friends tab to send instant room invites.
                </p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {acceptedFriends.map((f) => {
                    const otherUid = f.requesterId === user.uid ? f.recipientId : f.requesterId;
                    const prof = friendProfiles[otherUid];
                    const name =
                      prof?.username ||
                      (f.requesterId === user.uid ? f.recipientName : f.requesterName) ||
                      'Friend';
                    const alreadyIn = room.participants.some((p) => p.uid === otherUid);
                    return (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/8 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              prof?.isOnline ? 'bg-emerald-400' : 'bg-slate-600'
                            }`}
                          />
                          <span className="truncate font-semibold text-white">{name}</span>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyIn}
                          onClick={() => multiplayerClient.sendRoomInvite(otherUid)}
                          className="px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 text-amber-300 font-semibold cursor-pointer"
                        >
                          {alreadyIn ? 'In Room' : 'Invite'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {inspectedProfile && (
          <PublicProfileModal
            profile={inspectedProfile}
            currentUid={user.uid}
            isFriend={friendUidSet.has(inspectedProfile.uid)}
            onAddFriend={handleSendFriendRequest}
            onClose={() => setInspectedProfile(null)}
          />
        )}
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // RENDER: MULTIPLAYER MAIN HUB (MODES / FRIENDS / LEADERBOARDS / HISTORY)
  // ---------------------------------------------------------------------------
  return (
    <div className="space-y-6">
      {/* Live Account & Online Status Header */}
      <div className="rounded-2xl bg-[#11151F]/88 backdrop-blur-md border border-white/12 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {user ? (
            <AvatarPortrait avatarId={save.avatarId} size={52} rounded="xl" showFrame />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center font-display text-lg font-extrabold text-amber-400">
              <Shield className="w-5 h-5" />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white truncate">
                {user ? identity.username : 'Online Street Racing'}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-mono-tabular ${
                  connState === 'connected'
                    ? 'text-emerald-400'
                    : connState === 'reconnecting' || connState === 'connecting'
                      ? 'text-amber-400'
                      : user
                        ? 'text-red-400'
                        : 'text-slate-400'
                }`}
              >
                <Wifi className="w-3.5 h-3.5" />
                {connState === 'connected'
                  ? `${onlineCount} Online`
                  : connState === 'connecting'
                    ? 'Connecting...'
                    : connState === 'reconnecting'
                      ? 'Reconnecting...'
                      : user
                        ? 'Server Offline'
                        : `${onlineCount} Online`}
              </span>
              {user && (connState === 'reconnecting' || connState === 'error' || connState === 'disconnected') && (
                <button
                  type="button"
                  onClick={() => multiplayerClient.manualReconnect()}
                  className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 underline cursor-pointer"
                >
                  Reconnect
                </button>
              )}
            </div>
            {user ? (
              <p className="text-xs text-slate-300 font-mono-tabular">
                {identity.rankTitle} · {identity.racingPoints.toLocaleString()} PTS ·{' '}
                {cloudRecord?.multiplayerStats.wins ?? 0}W / {cloudRecord?.multiplayerStats.losses ?? 0}L
                {!user.emailVerified && user.email && (
                  <button
                    type="button"
                    onClick={() => void resendVerificationEmail()}
                    className="ml-3 text-amber-400 underline cursor-pointer"
                  >
                    Verify Email
                  </button>
                )}
              </p>
            ) : (
              <p className="text-xs text-slate-300">
                Sign in with Google or Email to race 2–8 real drivers, add friends, and climb ranked leaderboards.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {user ? (
            <>
              <button
                type="button"
                onClick={() => void handleInspectUid(user.uid)}
                className="px-3.5 py-2 rounded-lg bg-[#19202E] hover:bg-[#232C3E] border border-white/12 text-xs font-semibold text-white cursor-pointer"
              >
                My Public Card
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/12 text-xs font-semibold text-slate-300 flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs flex items-center gap-2 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In / Register</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Incoming Room Invites */}
      {invites.length > 0 && (
        <div className="space-y-2">
          {invites.map((inv) => (
            <div
              key={inv.inviteId}
              className="px-4 py-3 rounded-xl bg-amber-500/12 border border-amber-500/45 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="text-xs text-white">
                <span className="font-bold text-amber-300">{inv.fromName}</span> invited you to{' '}
                <span className="font-semibold">{inv.roomName}</span> ({inv.roomCode})
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    multiplayerClient.joinRoom(inv.roomId, identity);
                    onDismissInvite(inv.inviteId);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs cursor-pointer"
                >
                  Join Race
                </button>
                <button
                  type="button"
                  onClick={() => onDismissInvite(inv.inviteId)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-3 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-200 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {busyMsg && (
        <div className="px-4 py-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-200">
          {busyMsg}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
        {(
          [
            { id: 'modes', label: 'Race & Lobbies', icon: Swords },
            {
              id: 'friends',
              label: `Friends${incomingRequests.length > 0 ? ` (${incomingRequests.length})` : ''}`,
              icon: Users,
            },
            { id: 'leaderboards', label: 'Global Leaderboards', icon: Trophy },
            { id: 'history', label: 'Match History', icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                soundEngine.playUiClick(680);
                setSubTab(tab.id);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                active
                  ? 'bg-amber-500 text-black'
                  : 'bg-[#121620] text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: MODES & PUBLIC ROOMS */}
      {subTab === 'modes' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {MODE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => void handleModeClick(card.id)}
                  className={`text-left rounded-2xl bg-[#11151F]/90 backdrop-blur-md border p-5 space-y-2 transition-all cursor-pointer ${card.accent}`}
                >
                  <div className="flex items-center justify-between">
                    <Icon className="w-5 h-5 text-amber-400" />
                    <span className="text-[11px] font-mono-tabular text-slate-400">2–8 RACERS</span>
                  </div>
                  <div className="font-display text-2xl font-extrabold text-white">{card.title}</div>
                  <p className="text-xs text-slate-400">{card.subtitle}</p>
                </button>
              );
            })}
          </div>

          {/* Room Creation Modal / Panel */}
          {createPanelMode && (
            <div className="rounded-2xl bg-[#131824] border border-amber-500/40 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-extrabold text-white">
                  Configure {createPanelMode.replace('_', ' ').toUpperCase()}
                </h2>
                <button
                  type="button"
                  onClick={() => setCreatePanelMode(null)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Lobby Name</span>
                  <input
                    type="text"
                    maxLength={48}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/12 text-xs text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Track</span>
                  <select
                    value={roomEnv}
                    onChange={(e) => setRoomEnv(e.target.value as EnvironmentId)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/12 text-xs text-white"
                  >
                    {ENVIRONMENTS.map((env) => (
                      <option key={env.id} value={env.id}>
                        {env.city} — {env.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Laps</span>
                  <select
                    value={roomLaps}
                    onChange={(e) => setRoomLaps(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/12 text-xs text-white font-mono-tabular"
                  >
                    {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Lap' : 'Laps'}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Max Players</span>
                  <select
                    value={roomMaxPlayers}
                    onChange={(e) => setRoomMaxPlayers(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/12 text-xs text-white font-mono-tabular"
                  >
                    {[2, 4, 6, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} Racers
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/10">
                <div className="flex items-center gap-6 text-xs text-slate-300">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={roomNitro}
                      onChange={(e) => setRoomNitro(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>Nitro Enabled</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={roomCollisions}
                      onChange={(e) => setRoomCollisions(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>Collisions Enabled</span>
                  </label>
                </div>
                <button
                  type="button"
                  disabled={Boolean(busyMsg) || roomName.trim().length < 2}
                  onClick={() => void handleCreateRoomSubmit()}
                  className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold text-xs cursor-pointer"
                >
                  {busyMsg ? 'Creating...' : 'Open Room Lobby'}
                </button>
              </div>
            </div>
          )}

          {/* Join by Code + Public Room Browser */}
          <div className="rounded-2xl bg-[#11151F]/90 border border-white/12 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Live Public Lobbies</h2>
                <p className="text-xs text-slate-400">Join open circuits or enter a private room code.</p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={10}
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => e.key === 'Enter' && void handleJoinByCode()}
                  placeholder="ROOM CODE"
                  className="w-32 px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/15 text-xs font-mono-tabular text-white uppercase"
                />
                <button
                  type="button"
                  onClick={() => void handleJoinByCode()}
                  className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs cursor-pointer"
                >
                  Join Code
                </button>
                {user && (
                  <button
                    type="button"
                    onClick={() => void refreshPublicRooms()}
                    title="Refresh public lobbies"
                    className="p-2 rounded-lg bg-[#0B0D11] border border-white/12 text-slate-300 hover:text-white cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {roomsError && user && (
              <div className="px-3.5 py-2.5 rounded-xl bg-red-500/12 border border-red-500/35 text-xs text-red-200 flex items-center justify-between gap-3">
                <span>{roomsError}</span>
                <button
                  type="button"
                  onClick={() => void refreshPublicRooms()}
                  className="px-2.5 py-1 rounded-md bg-red-500/20 hover:bg-red-500/30 text-white font-semibold cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {!user ? (
              <div className="py-6 text-center text-xs text-slate-400">
                Sign in to view and join live multiplayer lobbies.
              </div>
            ) : roomsLoading && publicRooms.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">Loading live public servers...</div>
            ) : publicRooms.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                No active public rooms right now — click Quick Match or Public Rooms above to host one!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {publicRooms.map((r) => {
                  const env = ENVIRONMENTS.find((e) => e.id === r.settings.environmentId);
                  const count = r.playerCount ?? r.participants.length;
                  const openSlots = r.availableSlots ?? Math.max(0, r.settings.maxPlayers - count);
                  const isFull = r.isFull ?? count >= r.settings.maxPlayers;
                  const isJoinable = r.isJoinable ?? (r.status === 'waiting' && !isFull);
                  const statusLabel =
                    r.status === 'waiting'
                      ? isFull
                        ? 'FULL'
                        : 'WAITING'
                      : r.status === 'countdown'
                        ? 'STARTING'
                        : 'IN RACE';
                  const statusColor =
                    r.status === 'waiting' && !isFull
                      ? 'text-emerald-400 border-emerald-500/35 bg-emerald-500/10'
                      : isFull
                        ? 'text-red-300 border-red-500/35 bg-red-500/10'
                        : 'text-amber-300 border-amber-500/35 bg-amber-500/10';

                  return (
                    <div
                      key={r.roomId}
                      className={`flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0B0D11] border ${
                        isJoinable ? 'border-white/12' : 'border-white/6 opacity-80'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-sm text-white truncate">{r.settings.name}</span>
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${statusColor}`}>
                            {statusLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {env?.city} · {r.settings.laps}L · {r.settings.mode.replace('_', ' ')}
                          {r.hostName ? ` · Host: ${r.hostName}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="font-mono-tabular text-xs font-bold text-amber-400">
                            {count}/{r.settings.maxPlayers}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono-tabular">
                            {isFull ? '0 open' : `${openSlots} open`}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!isJoinable || Boolean(busyMsg)}
                          onClick={() => void handleJoinPublicRoom(r)}
                          className={`px-3.5 py-1.5 rounded-lg font-bold text-xs transition-colors ${
                            isJoinable
                              ? 'bg-amber-500 hover:bg-amber-400 text-black cursor-pointer disabled:opacity-50'
                              : 'bg-white/8 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {isFull ? 'Full' : r.status !== 'waiting' ? 'In Race' : 'Join'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FRIENDS & PLAYER SEARCH */}
      {subTab === 'friends' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            {/* Search Racers */}
            <div className="rounded-2xl bg-[#11151F]/90 border border-white/12 p-5 space-y-4">
              <div className="text-sm font-bold text-white">Find Street Racers</div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && void handleSearchPlayers()}
                    placeholder="Search exact username prefix (or blank for top drivers)"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0B0D11] border border-white/12 text-xs text-white"
                  />
                </div>
                <button
                  type="button"
                  disabled={!user || searching}
                  onClick={() => void handleSearchPlayers()}
                  className="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs cursor-pointer disabled:opacity-50"
                >
                  {searching ? '...' : 'Search'}
                </button>
              </div>

              {searchResults.length > 0 && (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {searchResults.map((p) => {
                    const alreadyFriend = friendUidSet.has(p.uid);
                    return (
                      <div
                        key={p.uid}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0B0D11] border border-white/10 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => setInspectedProfile(p)}
                          className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                        >
                          <AvatarPortrait avatarId={p.avatarId} size={32} rounded="lg" showFrame />
                          <div className="min-w-0">
                            <div className="font-bold text-white flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${p.isOnline ? 'bg-emerald-400' : 'bg-slate-600'}`}
                              />
                              <span className="truncate">{p.username}</span>
                            </div>
                            <div className="text-slate-400">
                              {p.rankTitle} · {p.racingPoints} PTS · {p.wins}W
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          {!alreadyFriend && (
                            <button
                              type="button"
                              onClick={() => void handleSendFriendRequest(p)}
                              className="px-3 py-1.5 rounded-lg bg-[#1A202C] hover:bg-[#232B3A] border border-white/12 text-amber-300 font-semibold cursor-pointer"
                            >
                              Add Friend
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => multiplayerClient.sendDirectChallenge(p.uid, roomEnv, identity)}
                            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold cursor-pointer"
                          >
                            1v1 Race
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Accepted Friends List */}
            <div className="rounded-2xl bg-[#11151F]/90 border border-white/12 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-white">
                  Friends ({acceptedFriends.length})
                </h2>
              </div>
              {!user ? (
                <p className="text-xs text-slate-400">Sign in to manage friends and direct challenges.</p>
              ) : acceptedFriends.length === 0 ? (
                <p className="text-xs text-slate-400">No friends added yet. Search usernames above to connect.</p>
              ) : (
                <div className="space-y-2">
                  {acceptedFriends.map((f) => {
                    const otherUid = f.requesterId === user.uid ? f.recipientId : f.requesterId;
                    const prof = friendProfiles[otherUid];
                    const name =
                      prof?.username ||
                      (f.requesterId === user.uid ? f.recipientName : f.requesterName) ||
                      'Racer';
                    return (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0B0D11] border border-white/10 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => void handleInspectUid(otherUid)}
                          className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                        >
                          <AvatarPortrait avatarId={prof?.avatarId} size={32} rounded="lg" showFrame />
                          <div className="min-w-0">
                            <div className="font-bold text-white flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${prof?.isOnline ? 'bg-emerald-400' : 'bg-slate-600'}`}
                              />
                              <span className="truncate">{name}</span>
                            </div>
                            <div className="text-slate-400">
                              {prof ? `${prof.rankTitle} · ${prof.racingPoints} PTS` : 'View profile'}
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => multiplayerClient.sendDirectChallenge(otherUid, roomEnv, identity)}
                            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold cursor-pointer"
                          >
                            Challenge
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeOrDeclineFriend(f.id)}
                            title="Remove friend"
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-300 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Pending Requests */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl bg-[#11151F]/90 border border-white/12 p-5 space-y-3">
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-amber-400" />
                <span>Incoming Requests ({incomingRequests.length})</span>
              </div>
              {incomingRequests.length === 0 ? (
                <p className="text-xs text-slate-400">No pending friend requests.</p>
              ) : (
                <div className="space-y-2">
                  {incomingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#0B0D11] border border-white/10 text-xs"
                    >
                      <span className="font-bold text-white truncate">{req.requesterName || 'Driver'}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void acceptFriendRequest(req.id)}
                          className="px-3 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-black font-bold cursor-pointer"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeOrDeclineFriend(req.id)}
                          className="px-2.5 py-1 rounded bg-white/5 hover:bg-red-500/20 text-slate-300 cursor-pointer"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {outgoingRequests.length > 0 && (
              <div className="rounded-2xl bg-[#11151F]/90 border border-white/12 p-5 space-y-2">
                <div className="text-xs font-bold text-slate-300">Sent Requests</div>
                {outgoingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-[#0B0D11] border border-white/8 text-xs text-slate-300"
                  >
                    <span>{req.recipientName || 'Racer'}</span>
                    <button
                      type="button"
                      onClick={() => void removeOrDeclineFriend(req.id)}
                      className="text-slate-400 hover:text-red-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL LEADERBOARDS */}
      {subTab === 'leaderboards' && (
        <div className="rounded-2xl bg-[#11151F]/90 border border-white/12 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-extrabold text-white">Global Street Rankings</h2>
              <p className="text-xs text-slate-400">Click any driver to inspect their profile, vehicle, and honors.</p>
            </div>
            <div className="flex items-center gap-1.5 bg-[#0B0D11] p-1 rounded-xl border border-white/10">
              {(
                [
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'all_time', label: 'All-Time' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setLbPeriod(p.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    lbPeriod === p.id ? 'bg-amber-500 text-black' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {!user ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Sign in to view live global leaderboards and compete for the Street King crown.
            </div>
          ) : lbLoading ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading leaderboard standings...</div>
          ) : lbEntries.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No ranked races completed in this period yet. Complete an online race to claim #1!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2.5 pr-3">Rank</th>
                    <th className="py-2.5 pr-3">Driver</th>
                    <th className="py-2.5 pr-3">Tier</th>
                    <th className="py-2.5 pr-3 text-right">W / L</th>
                    <th className="py-2.5 pr-3 text-right">Win %</th>
                    <th className="py-2.5 pr-3 text-right">Titles</th>
                    <th className="py-2.5 text-right">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {lbEntries.map((row, idx) => {
                    const isSelf = row.uid === user.uid;
                    return (
                      <tr
                        key={row.entryId}
                        onClick={() => void handleInspectUid(row.uid)}
                        className={`border-b border-white/6 hover:bg-white/5 cursor-pointer ${
                          isSelf ? 'bg-amber-500/10' : ''
                        }`}
                      >
                        <td className="py-3 pr-3 font-mono-tabular font-bold text-amber-400">#{idx + 1}</td>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <AvatarPortrait avatarId={row.avatarId} size={28} rounded="lg" showFrame />
                            <span className="font-semibold text-white truncate">{row.username}</span>
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-slate-300">{row.rankTitle}</td>
                        <td className="py-3 pr-3 text-right font-mono-tabular text-slate-200">
                          {row.wins} / {row.losses}
                        </td>
                        <td className="py-3 pr-3 text-right font-mono-tabular text-emerald-400">{row.winRate}%</td>
                        <td className="py-3 pr-3 text-right font-mono-tabular text-slate-300">
                          {row.championshipsWon}
                        </td>
                        <td className="py-3 text-right font-mono-tabular font-bold text-white">
                          {row.racingPoints.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: VERIFIED MATCH HISTORY */}
      {subTab === 'history' && (
        <div className="rounded-2xl bg-[#11151F]/90 border border-white/12 p-5 space-y-4">
          <h2 className="font-display text-2xl font-extrabold text-white">Verified Online Race History</h2>
          {!user ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Sign in to track your verified online race history.
            </div>
          ) : historyLoading ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading race history...</div>
          ) : historyRows.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No online races recorded yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {historyRows.map((race) => {
                const env = ENVIRONMENTS.find((e) => e.id === race.environmentId);
                const myRes = race.results.find((r) => r.uid === user.uid);
                return (
                  <div
                    key={race.raceId}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0B0D11] border border-white/10 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">
                        {env?.city || race.environmentId} · {race.mode.replace('_', ' ').toUpperCase()} ({race.laps} Laps)
                      </div>
                      <div className="text-slate-400">{race.results.length} Racers</div>
                    </div>
                    {myRes && (
                      <div className="flex items-center gap-4 font-mono-tabular">
                        <span className="font-bold text-amber-400">
                          {myRes.dnf ? 'DNF' : `P${myRes.position}`}
                        </span>
                        <span className="text-emerald-400">+${myRes.cashEarned.toLocaleString()}</span>
                        <span className={myRes.pointsDelta >= 0 ? 'text-sky-400' : 'text-red-400'}>
                          {myRes.pointsDelta >= 0 ? `+${myRes.pointsDelta}` : myRes.pointsDelta} PTS
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {inspectedProfile && (
        <PublicProfileModal
          profile={inspectedProfile}
          currentUid={user?.uid}
          isFriend={friendUidSet.has(inspectedProfile.uid)}
          onAddFriend={handleSendFriendRequest}
          onChallenge={(prof) => {
            setInspectedProfile(null);
            multiplayerClient.sendDirectChallenge(prof.uid, roomEnv, identity);
          }}
          onClose={() => setInspectedProfile(null)}
        />
      )}
    </div>
  );
}
