import { useEffect, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { DealershipView } from './components/DealershipView';
import { GarageView } from './components/GarageView';
import { HubLayout, HubTab } from './components/HubLayout';
import { PlayHub } from './components/PlayHub';
import { RaceView } from './components/RaceView';
import { RivalsCareerView } from './components/RivalsCareerView';
import { SettingsModal } from './components/SettingsModal';
import { StatsView } from './components/StatsView';
import { createDefaultCustomization, DEFAULT_UPGRADES } from './data/cars';
import { CHAMPIONSHIPS } from './data/rivals';
import {
  CarCustomization,
  CarDefinition,
  CarUpgrades,
  GameSettings,
  PlayerSaveData,
  RaceConfig,
  RaceResult,
} from './types/game';
import { loadSaveData, persistSaveData, resetSaveData, xpForNextLevel } from './utils/storage';

export default function App() {
  const [save, setSave] = useState<PlayerSaveData>(() => loadSaveData());
  const [activeTab, setActiveTab] = useState<HubTab>('play');
  const [activeRace, setActiveRace] = useState<RaceConfig | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    persistSaveData(save);
    soundEngine.setVolumes(save.settings.masterVolume, save.settings.sfxVolume, save.settings.musicVolume);
  }, [save]);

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

  const handleCompleteRace = (config: RaceConfig, rawResult: RaceResult): RaceResult => {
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
      <RaceView
        config={activeRace}
        save={save}
        onCompleteRace={handleCompleteRace}
        onNextChampionshipRound={(nextCfg) => setActiveRace(nextCfg)}
        onExitToHub={() => setActiveRace(null)}
      />
    );
  }

  return (
    <>
      <HubLayout
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenSettings={() => setSettingsOpen(true)}
        save={save}
      >
        {activeTab === 'play' && (
          <PlayHub
            save={save}
            onStartRace={handleStartRace}
            onNavigate={(tab) => setActiveTab(tab)}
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
          />
        )}
        {activeTab === 'rivals' && (
          <RivalsCareerView save={save} onStartRace={handleStartRace} />
        )}
        {activeTab === 'stats' && <StatsView save={save} />}
      </HubLayout>

      {settingsOpen && (
        <SettingsModal
          settings={save.settings}
          onUpdateSettings={handleUpdateSettings}
          onResetSave={handleResetSave}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </>
  );
}
