import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { musicPlayer } from './audio/musicPlayer';
import { soundEngine } from './audio/soundEngine';
import { HubLayout, HubTab } from './components/HubLayout';
import { PlayHub } from './components/PlayHub';

const AuthModal = lazy(() => import('./components/AuthModal').then((m) => ({ default: m.AuthModal })));
const CharacterView = lazy(() => import('./components/CharacterView').then((m) => ({ default: m.CharacterView })));
const DealershipView = lazy(() => import('./components/DealershipView').then((m) => ({ default: m.DealershipView })));
const GarageView = lazy(() => import('./components/GarageView').then((m) => ({ default: m.GarageView })));
const MultiplayerHub = lazy(() => import('./components/MultiplayerHub').then((m) => ({ default: m.MultiplayerHub })));
const NicknameModal = lazy(() => import('./components/NicknameModal').then((m) => ({ default: m.NicknameModal })));
const RaceView = lazy(() => import('./components/RaceView').then((m) => ({ default: m.RaceView })));
const RivalsCareerView = lazy(() =>
  import('./components/RivalsCareerView').then((m) => ({ default: m.RivalsCareerView }))
);
const SettingsModal = lazy(() => import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })));
const StatsView = lazy(() => import('./components/StatsView').then((m) => ({ default: m.StatsView })));
import { useAuth } from './contexts/AuthContext';
import { createDefaultCustomization, DEFAULT_UPGRADES } from './data/cars';
import { CHAMPIONSHIPS } from './data/rivals';
import {
  bootstrapCloudUserAccount,
  CloudUserRecord,
  recordVerifiedMultiplayerResult,
  setOnlineStatus,
  syncAvatarToLeaderboard,
  syncSaveToCloud,
} from './services/firebaseProfileService';
import { multiplayerClient } from './services/multiplayerClient';
import {
  CarCustomization,
  CarDefinition,
  CarUpgrades,
  DriverBuild,
  DriverCustomization,
  GameAudioSection,
  GameSettings,
  MultiplayerRoomState,
  PlayerSaveData,
  RaceConfig,
  RaceResult,
  RoomInviteNotice,
} from './types/game';
import { loadSaveData, persistSaveData, resetSaveData, xpForNextLevel } from './utils/storage';

function mapHubTabToAudioSection(tab: HubTab): GameAudioSection {
  switch (tab) {
    case 'dealership':
    case 'driver':
      return 'showroom';
    case 'garage':
      return 'garage';
    case 'rivals':
      return 'career';
    default:
      return 'hub';
  }
}

export default function App() {
  const { user, authReady, getIdToken } = useAuth();
  const [save, setSave] = useState<PlayerSaveData>(() => loadSaveData());
  const [activeTab, setActiveTab] = useState<HubTab>('play');
  const [activeRace, setActiveRace] = useState<RaceConfig | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [nicknameModalOpen, setNicknameModalOpen] = useState(false);
  const [driverSection, setDriverSection] = useState<'driver' | 'avatars'>('driver');
  const [splashOpen, setSplashOpen] = useState(true);
  const [splashProgress, setSplashProgress] = useState(25);

  // Cloud & Multiplayer Live State
  const [cloudRecord, setCloudRecord] = useState<CloudUserRecord | null>(null);
  const [mpRoom, setMpRoom] = useState<MultiplayerRoomState | null>(null);
  const [onlineCount, setOnlineCount] = useState(0);
  const [invites, setInvites] = useState<RoomInviteNotice[]>([]);
  const [tutorialPromptOpen, setTutorialPromptOpen] = useState(false);
  const preferredUsernameRef = useRef<string | undefined>(undefined);
  const lastCloudSyncJsonRef = useRef<string>('');
  const cloudSyncTimerRef = useRef<number | null>(null);
  const finishedRaceIdsRef = useRef<Set<string>>(new Set());
  const lastOnlineRoomIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!splashOpen) return;
    const t1 = window.setTimeout(() => setSplashProgress(100), 60);
    const t2 = window.setTimeout(() => {
      setSplashOpen(false);
      if (!save.settings.tutorialCompleted) {
        setTutorialPromptOpen(true);
      }
    }, 450);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [splashOpen, save.settings.tutorialCompleted]);

  useEffect(() => {
    musicPlayer.bootstrap(save.settings, 'hub');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    persistSaveData(save);
    soundEngine.setVolumes(save.settings.masterVolume, save.settings.sfxVolume, save.settings.musicVolume);
    musicPlayer.syncFromSettings(save.settings);
  }, [save]);

  useEffect(() => {
    if (activeRace) return;
    musicPlayer.setSection(mapHubTabToAudioSection(activeTab));
  }, [activeTab, activeRace]);

  // Bootstrap Cloud Firestore Profile + WebSocket Connection on Sign-In
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setCloudRecord(null);
      setMpRoom(null);
      setInvites([]);
      lastCloudSyncJsonRef.current = '';
      lastOnlineRoomIdRef.current = null;
      multiplayerClient.disconnect();
      return;
    }

    let cancelled = false;
    void multiplayerClient.connect(getIdToken);
    void bootstrapCloudUserAccount(user, save, preferredUsernameRef.current)
      .then((record) => {
        if (cancelled) return;
        preferredUsernameRef.current = undefined;
        setCloudRecord(record);
        lastCloudSyncJsonRef.current = JSON.stringify(record.saveData);
        setSave(record.saveData);
      })
      .catch((err) => {
        console.error('Cloud bootstrap error:', err);
      });

    const handleUnload = () => {
      void setOnlineStatus(user.uid, false, '');
    };
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      cancelled = true;
      window.removeEventListener('beforeunload', handleUnload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid]);

  // Debounced Save Sync to Cloud Firestore (skips echo & redundant writes)
  useEffect(() => {
    if (!user || !cloudRecord) return;
    const serialized = JSON.stringify(save);
    if (serialized === lastCloudSyncJsonRef.current) return;

    if (cloudSyncTimerRef.current) {
      window.clearTimeout(cloudSyncTimerRef.current);
    }
    cloudSyncTimerRef.current = window.setTimeout(() => {
      lastCloudSyncJsonRef.current = serialized;
      void syncSaveToCloud(
        user.uid,
        cloudRecord.username,
        save,
        cloudRecord.multiplayerStats,
        cloudRecord.achievements,
        user.photoURL || undefined
      ).catch((err) => console.error('Cloud save sync failed:', err));
    }, 3500);

    return () => {
      if (cloudSyncTimerRef.current) {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
    };
  }, [save, user, cloudRecord]);

  // Subscribe to Authoritative Multiplayer Events
  useEffect(() => {
    const unsubRoom = multiplayerClient.onRoom((room) => {
      setMpRoom(room);
      if (user) {
        const nextRoomId = room?.roomId || '';
        if (lastOnlineRoomIdRef.current !== nextRoomId) {
          lastOnlineRoomIdRef.current = nextRoomId;
          void setOnlineStatus(user.uid, true, nextRoomId);
        }
      }
    });
    const unsubPresence = multiplayerClient.onPresence((count) => {
      setOnlineCount(count);
    });
    const unsubInvite = multiplayerClient.onInvite((inv) => {
      setInvites((prev) => [inv, ...prev.filter((i) => i.inviteId !== inv.inviteId)].slice(0, 5));
    });
    const unsubStart = multiplayerClient.onRaceStarted((room, raceStartTimeMs) => {
      if (!user) return;
      setSplashOpen(false);
      setActiveRace({
        mode: 'quick_race',
        environmentId: room.settings.environmentId,
        laps: room.settings.laps,
        difficulty: 'Intermediate',
        multiplayer: {
          roomId: room.roomId,
          mode: room.settings.mode,
          localUid: user.uid,
          participants: room.participants,
          raceStartTimeMs,
          nitroAllowed: room.settings.nitroAllowed,
          collisionsEnabled: room.settings.collisionsEnabled,
        },
      });
    });

    return () => {
      unsubRoom();
      unsubPresence();
      unsubInvite();
      unsubStart();
    };
  }, [user]);

  const handleStartRace = (config: RaceConfig) => {
    // Deduct entry fee if entering Round 1 of a Championship
    if (config.mode === 'championship' && config.championshipRoundIndex === 0 && config.championshipId) {
      const champ = CHAMPIONSHIPS.find((c) => c.id === config.championshipId);
      if (champ && champ.entryFee > 0) {
        setSave((prev) => ({ ...prev, cash: Math.max(0, prev.cash - champ.entryFee) }));
      }
    }
    setActiveRace(config);
  };

  const handleSelectCar = (carId: string) => {
    setSave((prev) => ({ ...prev, activeCarId: carId }));
  };

  const handleBuyCar = (car: CarDefinition) => {
    setSave((prev) => {
      if (prev.ownedCars[car.id] || prev.cash < car.price || prev.reputation < car.unlockRep) return prev;
      soundEngine.playPurchase();
      return {
        ...prev,
        cash: prev.cash - car.price,
        activeCarId: car.id,
        ownedCars: {
          ...prev.ownedCars,
          [car.id]: {
            carId: car.id,
            upgrades: { ...DEFAULT_UPGRADES },
            customization: createDefaultCustomization(car),
          },
        },
      };
    });
  };

  const handleBuyUpgrade = (carId: string, key: keyof CarUpgrades, cost: number) => {
    setSave((prev) => {
      const owned = prev.ownedCars[carId];
      if (!owned || prev.cash < cost || owned.upgrades[key] >= 5) return prev;
      soundEngine.playPurchase();
      return {
        ...prev,
        cash: prev.cash - cost,
        ownedCars: {
          ...prev.ownedCars,
          [carId]: {
            ...owned,
            upgrades: {
              ...owned.upgrades,
              [key]: owned.upgrades[key] + 1,
            },
          },
        },
      };
    });
  };

  const handleApplyCustomization = (
    carId: string,
    nextCustom: CarCustomization,
    cost: number,
    unlockKey?: string
  ) => {
    setSave((prev) => {
      const owned = prev.ownedCars[carId];
      if (!owned || prev.cash < cost) return prev;
      soundEngine.playPurchase();
      const unlockedCosmetics =
        unlockKey && !prev.unlockedCosmetics.includes(unlockKey)
          ? [...prev.unlockedCosmetics, unlockKey]
          : prev.unlockedCosmetics;

      return {
        ...prev,
        cash: prev.cash - cost,
        unlockedCosmetics,
        ownedCars: {
          ...prev.ownedCars,
          [carId]: {
            ...owned,
            customization: nextCustom,
          },
        },
      };
    });
  };

  const handleSelectDriver = (driverId: string) => {
    setSave((prev) => {
      if (!prev.unlockedDrivers.includes(driverId)) return prev;
      return { ...prev, activeDriverId: driverId };
    });
  };

  const handleUnlockDriver = (driver: DriverBuild) => {
    setSave((prev) => {
      if (
        prev.unlockedDrivers.includes(driver.id) ||
        prev.reputation < driver.unlockRep ||
        prev.cash < driver.price
      ) {
        return prev;
      }
      soundEngine.playPurchase();
      return {
        ...prev,
        cash: prev.cash - driver.price,
        activeDriverId: driver.id,
        unlockedDrivers: [...prev.unlockedDrivers, driver.id],
      };
    });
  };

  const handleUpdateDriverCustomization = (next: DriverCustomization) => {
    setSave((prev) => ({
      ...prev,
      driverCustomization: next,
    }));
  };

  const handleSelectAvatar = (avatarId: string) => {
    setSave((prev) => ({
      ...prev,
      avatarId,
    }));
    setCloudRecord((prev) => (prev ? { ...prev, avatarId } : prev));
    if (user) {
      void syncAvatarToLeaderboard(user.uid, avatarId);
    }
  };

  const handleNicknameUpdated = (nextNickname: string, lastChangedAtMs: number) => {
    setSave((prev) => ({
      ...prev,
      nickname: nextNickname,
      lastNicknameChangeAt: lastChangedAtMs,
    }));
    setCloudRecord((prev) =>
      prev
        ? {
            ...prev,
            username: nextNickname,
            usernameLower: nextNickname.toLowerCase(),
            lastNicknameChangeAt: lastChangedAtMs,
            needsNicknameSetup: false,
          }
        : prev
    );
  };

  const handleCompleteRace = (config: RaceConfig, rawResult: RaceResult): RaceResult => {
    // Handle tutorial / practice completion cleanly without inflating career stats
    if (config.tutorial?.active) {
      setSave((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          tutorialCompleted: true,
        },
      }));
      return {
        ...rawResult,
        cashEarned: 0,
        repEarned: 0,
        xpEarned: 0,
        bonusReasons: [],
      };
    }

    // Handle server-verified Multiplayer completion cleanly (deduplicated by raceId)
    if (config.multiplayer && rawResult.multiplayerSummary && user && cloudRecord) {
      const summary = rawResult.multiplayerSummary;
      if (finishedRaceIdsRef.current.has(summary.raceId)) {
        return rawResult;
      }
      finishedRaceIdsRef.current.add(summary.raceId);
      void recordVerifiedMultiplayerResult(
        user.uid,
        cloudRecord.username,
        save,
        cloudRecord.multiplayerStats,
        cloudRecord.achievements,
        summary,
        user.photoURL || undefined
      )
        .then(({ nextSave, nextMpStats, nextAchievements }) => {
          lastCloudSyncJsonRef.current = JSON.stringify(nextSave);
          setSave(nextSave);
          setCloudRecord((prev) =>
            prev
              ? {
                  ...prev,
                  multiplayerStats: nextMpStats,
                  achievements: nextAchievements,
                  saveData: nextSave,
                }
              : prev
          );
        })
        .catch((err) => console.error('Failed to persist verified multiplayer result:', err));

      return rawResult;
    }

    let enrichedResult = { ...rawResult };

    // Handle Championship final round tally
    if (config.mode === 'championship' && config.championshipId) {
      const champ = CHAMPIONSHIPS.find((c) => c.id === config.championshipId);
      const ptsTable = [10, 7, 5, 3, 2, 1];
      const earnedPts = ptsTable[rawResult.position - 1] ?? 1;
      const totalPts = (config.championshipStandings?.player ?? 0) + earnedPts;
      const isFinalRound = champ && (config.championshipRoundIndex ?? 0) >= champ.events.length - 1;

      if (champ && isFinalRound) {
        const wonChamp = totalPts >= 20 || (rawResult.won && totalPts >= 17);
        enrichedResult = {
          ...enrichedResult,
          championshipComplete: true,
          cashEarned: enrichedResult.cashEarned + (wonChamp ? champ.rewardCash : 0),
          repEarned: enrichedResult.repEarned + (wonChamp ? champ.rewardRep : 0),
          trophyAwarded: wonChamp ? champ.trophyName : undefined,
        };
        if (wonChamp) {
          enrichedResult.bonusReasons = [
            ...enrichedResult.bonusReasons,
            { label: `${champ.name} Championship Purse`, amount: champ.rewardCash },
          ];
        }
      }
    }

    setSave((prev) => {
      let cash = prev.cash + enrichedResult.cashEarned;
      let rep = prev.reputation + enrichedResult.repEarned;
      let xp = prev.xp + enrichedResult.xpEarned;
      let level = prev.level;

      while (xp >= xpForNextLevel(level)) {
        xp -= xpForNextLevel(level);
        level += 1;
      }

      const defeatedRivals = [...prev.defeatedRivals];
      if (config.rivalId && enrichedResult.won && !defeatedRivals.includes(config.rivalId)) {
        defeatedRivals.push(config.rivalId);
      }

      const completedCareerEvents = [...prev.completedCareerEvents];
      if (config.careerEventId && enrichedResult.won && !completedCareerEvents.includes(config.careerEventId)) {
        completedCareerEvents.push(config.careerEventId);
      }

      const wonChampionships = [...prev.wonChampionships];
      if (
        enrichedResult.trophyAwarded &&
        config.championshipId &&
        !wonChampionships.includes(config.championshipId)
      ) {
        wonChampionships.push(config.championshipId);
      }

      const bestLapTimes = { ...prev.bestLapTimes };
      if (
        enrichedResult.bestLapSec !== null &&
        (!bestLapTimes[config.environmentId] || enrichedResult.bestLapSec < bestLapTimes[config.environmentId])
      ) {
        bestLapTimes[config.environmentId] = enrichedResult.bestLapSec;
      }

      const bestDriftScores = { ...prev.bestDriftScores };
      if (enrichedResult.driftScore > (bestDriftScores[config.environmentId] ?? 0)) {
        bestDriftScores[config.environmentId] = enrichedResult.driftScore;
      }

      return {
        ...prev,
        cash,
        reputation: rep,
        xp,
        level,
        defeatedRivals,
        completedCareerEvents,
        wonChampionships,
        bestLapTimes,
        bestDriftScores,
        stats: {
          racesPlayed: prev.stats.racesPlayed + 1,
          racesWon: prev.stats.racesWon + (enrichedResult.won ? 1 : 0),
          rivalsDefeated: defeatedRivals.length,
          totalDistanceKm: prev.stats.totalDistanceKm,
          highestSpeedKmh: Math.max(prev.stats.highestSpeedKmh, enrichedResult.topSpeedKmh),
          totalDriftPoints: prev.stats.totalDriftPoints + enrichedResult.driftScore,
          nearMisses: prev.stats.nearMisses + enrichedResult.nearMisses,
          takedowns: prev.stats.takedowns,
          totalCashEarned: prev.stats.totalCashEarned + enrichedResult.cashEarned,
        },
      };
    });

    return enrichedResult;
  };

  const handleUpdateSettings = (next: GameSettings) => {
    setSave((prev) => ({ ...prev, settings: next }));
  };

  const handleResetSave = () => {
    const fresh = resetSaveData();
    setSave(fresh);
    setActiveTab('play');
  };

  if (activeRace) {
    return (
      <Suspense
        fallback={
          <div className="w-screen h-screen bg-[#0B0D11] flex items-center justify-center">
            <div className="text-center space-y-2">
              <div className="font-display text-2xl font-bold text-amber-400 tracking-wider">LOADING TRACK</div>
              <div className="w-40 h-1 bg-white/10 rounded-full overflow-hidden mx-auto">
                <div className="h-full w-2/3 bg-amber-500 animate-pulse" />
              </div>
            </div>
          </div>
        }
      >
        <RaceView
          config={activeRace}
          save={save}
          onUpdateSettings={handleUpdateSettings}
          onCompleteRace={handleCompleteRace}
          onNextChampionshipRound={(nextCfg) => setActiveRace(nextCfg)}
          onReturnToLobby={() => {
            setActiveRace(null);
            setActiveTab('multiplayer');
          }}
          onExitToHub={() => {
            if (activeRace.multiplayer) {
              multiplayerClient.leaveRoom();
            }
            setActiveRace(null);
          }}
        />
      </Suspense>
    );
  }

  if (splashOpen) {
    return (
      <div className="relative w-screen h-screen overflow-hidden bg-[#090B10] flex items-center justify-center p-6">
        <img
          src="/src/assets/images/street_king_2_splash_1797705582726.jpg"
          alt="STREET KINGS 2"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-[#090B10]/55 to-[#090B10]/70" />
        <div className="relative z-10 max-w-xl w-full text-center space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold tracking-widest text-amber-400">UNDERGROUND STREET RACING</p>
            <h1 className="font-display text-6xl sm:text-7xl font-extrabold tracking-wider text-white">
              STREET <span className="text-amber-500">KINGS 2</span>
            </h1>
          </div>
          <div className="max-w-xs mx-auto space-y-2">
            <div className="h-1.5 bg-white/15 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-all duration-300 ease-out"
                style={{ width: `${splashProgress}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-300 font-mono-tabular">Loading City Circuits & Garage</div>
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick(740);
              if (save.settings.musicEnabled) {
                musicPlayer.play();
              }
              setSplashOpen(false);
              if (!save.settings.tutorialCompleted) {
                setTutorialPromptOpen(true);
              }
            }}
            className="px-7 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm cursor-pointer shadow-[0_0_28px_rgba(245,158,11,0.38)]"
          >
            Enter Streets
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <HubLayout
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'multiplayer' && user && cloudRecord?.needsNicknameSetup) {
            setNicknameModalOpen(true);
          }
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onUpdateSettings={handleUpdateSettings}
        onlineUsername={cloudRecord?.username || (user ? user.displayName || 'Online' : null)}
        onlineCount={onlineCount}
        pendingInviteCount={invites.length}
        save={save}
      >
        <Suspense
          fallback={
            <div className="py-16 flex items-center justify-center">
              <div className="text-xs font-mono-tabular text-slate-400">Loading view…</div>
            </div>
          }
        >
          {activeTab === 'play' && (
            <PlayHub
              save={save}
              onStartRace={handleStartRace}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}
          {activeTab === 'multiplayer' && (
            <MultiplayerHub
              save={save}
              cloudRecord={cloudRecord}
              room={mpRoom}
              onlineCount={onlineCount}
              invites={invites}
              onDismissInvite={(id) => setInvites((prev) => prev.filter((i) => i.inviteId !== id))}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          )}
          {activeTab === 'garage' && (
            <GarageView
              save={save}
              onSelectCar={handleSelectCar}
              onBuyUpgrade={handleBuyUpgrade}
              onApplyCustomization={handleApplyCustomization}
            />
          )}
          {activeTab === 'dealership' && (
            <DealershipView
              save={save}
              onBuyCar={handleBuyCar}
              onSelectCar={handleSelectCar}
              onOpenGarage={() => setActiveTab('garage')}
            />
          )}
          {activeTab === 'driver' && (
            <CharacterView
              key={driverSection}
              save={save}
              mpStats={cloudRecord?.multiplayerStats}
              achievements={cloudRecord?.achievements}
              initialSection={driverSection}
              onSelectDriver={handleSelectDriver}
              onUnlockDriver={handleUnlockDriver}
              onUpdateCustomization={handleUpdateDriverCustomization}
              onSelectAvatar={handleSelectAvatar}
            />
          )}
          {activeTab === 'rivals' && (
            <RivalsCareerView save={save} onStartRace={handleStartRace} />
          )}
          {activeTab === 'stats' && (
            <StatsView
              save={save}
              nickname={cloudRecord?.username || save.nickname}
              lastNicknameChangeAt={cloudRecord?.lastNicknameChangeAt ?? save.lastNicknameChangeAt}
              mpStats={cloudRecord?.multiplayerStats}
              achievements={cloudRecord?.achievements}
              onEditNickname={() => setNicknameModalOpen(true)}
              onChooseAvatar={() => {
                setDriverSection('avatars');
                setActiveTab('driver');
              }}
            />
          )}
        </Suspense>
      </HubLayout>

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            settings={save.settings}
            onUpdateSettings={handleUpdateSettings}
            onResetSave={handleResetSave}
            onStartTutorial={(practiceMode) => {
              handleStartRace({
                mode: 'quick_race',
                environmentId: 'suburban',
                laps: practiceMode ? 2 : 1,
                difficulty: 'Beginner',
                tutorial: { active: true, practiceMode },
              });
            }}
            onClose={() => setSettingsOpen(false)}
          />
        </Suspense>
      )}

      {tutorialPromptOpen && !activeRace && (
        <div className="fixed inset-0 z-50 bg-[#0B0D11]/82 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#131720] border border-amber-500/40 p-6 space-y-4 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
            <div className="space-y-1">
              <div className="text-[11px] font-bold tracking-wider text-amber-400">WELCOME TO STREET KINGS 2</div>
              <h2 className="font-display text-3xl font-extrabold text-white">Ready for a Quick Driving Tutorial?</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Learn acceleration, steering, braking, reverse, drifting, nitro, and overtaking in one short interactive lap — automatically tailored to your device.
              </p>
            </div>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick(780);
                  setTutorialPromptOpen(false);
                  handleStartRace({
                    mode: 'quick_race',
                    environmentId: 'suburban',
                    laps: 1,
                    difficulty: 'Beginner',
                    tutorial: { active: true, practiceMode: false },
                  });
                }}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm cursor-pointer"
              >
                Start Beginner Tutorial
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick(700);
                    setTutorialPromptOpen(false);
                    handleStartRace({
                      mode: 'quick_race',
                      environmentId: 'suburban',
                      laps: 2,
                      difficulty: 'Beginner',
                      tutorial: { active: true, practiceMode: true },
                    });
                  }}
                  className="py-2.5 rounded-xl bg-white/8 hover:bg-white/14 text-slate-200 font-semibold text-xs border border-white/10 cursor-pointer"
                >
                  Practice Mode
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setTutorialPromptOpen(false);
                    setSave((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, tutorialCompleted: true },
                    }));
                  }}
                  className="py-2.5 rounded-xl bg-transparent hover:bg-white/6 text-slate-400 hover:text-white font-semibold text-xs border border-white/10 cursor-pointer"
                >
                  Skip for Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            onAuthenticated={(uname) => {
              preferredUsernameRef.current = uname;
            }}
            onClose={() => setAuthModalOpen(false)}
          />
        </Suspense>
      )}

      {nicknameModalOpen && (
        <Suspense fallback={null}>
          <NicknameModal
            currentNickname={cloudRecord?.username || save.nickname || ''}
            lastNicknameChangeAt={cloudRecord?.lastNicknameChangeAt ?? save.lastNicknameChangeAt}
            uid={user?.uid}
            isInitialSetup={Boolean(user && cloudRecord?.needsNicknameSetup)}
            onSuccess={handleNicknameUpdated}
            onClose={() => setNicknameModalOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
