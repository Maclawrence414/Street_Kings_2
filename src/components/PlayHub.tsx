import { CarFront, Flag, Gauge, Lock, Play, ShieldAlert, Timer, Trophy, UserCheck, Users, Wrench, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { CARS, computeEffectiveStats, createDefaultCustomization, DEFAULT_UPGRADES } from '../data/cars';
import { DRIVER_BUILDS } from '../data/characters';
import { ENVIRONMENTS } from '../data/environments';
import { CAREER_EVENTS, CHAMPIONSHIPS, GAME_MODES, RIVALS } from '../data/rivals';
import { EnvironmentDefinition, EnvironmentId, GameModeId, PlayerSaveData, RaceConfig } from '../types/game';
import { DIFFICULTY_LEVELS, DifficultyLevel, getDifficultyMeta, normalizeDifficulty } from '../utils/difficulty';
import { CarPreviewCanvas } from './CarPreviewCanvas';

interface PlayHubProps {
  save: PlayerSaveData;
  onStartRace: (config: RaceConfig) => void;
  onNavigate: (tab: 'garage' | 'dealership' | 'driver' | 'rivals') => void;
}

const MODE_ICON_MAP: Record<GameModeId, typeof Flag> = {
  career: Trophy,
  quick_race: Flag,
  rival_battle: Users,
  championship: Trophy,
  time_trial: Timer,
  elimination: ShieldAlert,
  drift_challenge: Zap,
  traffic_challenge: Gauge,
};

function TrackSilhouette({ env, active }: { env: EnvironmentDefinition; active: boolean }) {
  const pathD = useMemo(() => {
    const pts = env.waypoints;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const w = 68;
    const h = 44;
    const pad = 5;
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
    const offX = (w - spanX * scale) * 0.5;
    const offY = (h - spanY * scale) * 0.5;

    return (
      pts
        .map((p, i) => {
          const sx = offX + (p.x - minX) * scale;
          const sy = offY + (p.y - minY) * scale;
          return `${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' ') + ' Z'
    );
  }, [env.waypoints]);

  return (
    <svg width={68} height={44} viewBox="0 0 68 44" className="shrink-0" aria-hidden="true">
      <path
        d={pathD}
        fill="none"
        stroke={active ? '#F59E0B' : 'rgba(255,255,255,0.28)'}
        strokeWidth={active ? '3' : '2.2'}
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PlayHub({ save, onStartRace, onNavigate }: PlayHubProps) {
  const [selectedMode, setSelectedMode] = useState<GameModeId>('quick_race');
  const [selectedEnv, setSelectedEnv] = useState<EnvironmentId>('suburban');
  const [laps, setLaps] = useState<number>(2);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Intermediate');
  const [selectedRivalId, setSelectedRivalId] = useState<string>(RIVALS[0].id);

  const activeCar = CARS.find((c) => c.id === save.activeCarId) || CARS[0];
  const owned = save.ownedCars[activeCar.id];
  const stats = computeEffectiveStats(activeCar, owned ? owned.upgrades : DEFAULT_UPGRADES);
  const currentCustom = owned ? owned.customization : createDefaultCustomization(activeCar);
  const currentEnv = ENVIRONMENTS.find((e) => e.id === selectedEnv) || ENVIRONMENTS[0];
  const currentModeMeta = GAME_MODES.find((m) => m.id === selectedMode) || GAME_MODES[0];

  const nextCareerEvent =
    CAREER_EVENTS.find((ev) => !save.completedCareerEvents.includes(ev.id) && save.reputation >= ev.requiredRep) ||
    CAREER_EVENTS[CAREER_EVENTS.length - 1];

  const handleLaunch = () => {
    soundEngine.playUiClick(780);
    if (selectedMode === 'career') {
      onStartRace({
        mode: nextCareerEvent.mode,
        environmentId: nextCareerEvent.environmentId,
        laps: nextCareerEvent.laps,
        difficulty: nextCareerEvent.difficulty,
        careerEventId: nextCareerEvent.id,
        rivalId: nextCareerEvent.rivalId,
      });
      return;
    }

    if (selectedMode === 'rival_battle') {
      const rival = RIVALS.find((r) => r.id === selectedRivalId) || RIVALS[0];
      onStartRace({
        mode: 'rival_battle',
        environmentId: rival.districtId,
        laps: rival.tier >= 5 ? 4 : 3,
        difficulty: rival.tier >= 5 ? 'Expert' : rival.tier >= 3 ? 'Advanced' : 'Intermediate',
        rivalId: rival.id,
      });
      return;
    }

    if (selectedMode === 'championship') {
      const champ = CHAMPIONSHIPS[0];
      onStartRace({
        mode: 'championship',
        environmentId: champ.events[0].environmentId,
        laps: champ.events[0].laps,
        difficulty: champ.difficulty,
        championshipId: champ.id,
        championshipRoundIndex: 0,
        championshipStandings: { player: 0 },
      });
      return;
    }

    onStartRace({
      mode: selectedMode,
      environmentId: selectedEnv,
      laps,
      difficulty,
    });
  };

  return (
    <div className="space-y-8">
      {/* Translucent Glass Hero Spotlight + Live Vehicle Stage */}
      <section className="relative rounded-2xl overflow-hidden border border-white/15 bg-[#0E121A]/70 backdrop-blur-xl shadow-[0_24px_60px_rgba(0,0,0,0.48)]">
        <img
          src={currentModeMeta.imageUrl}
          alt={currentModeMeta.name}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-28 transition-opacity duration-300"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D11]/92 via-[#0B0D11]/72 to-[#0B0D11]/45" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left: Crisp Title & Primary Launch Controls */}
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <p className="text-xs font-medium text-amber-400">
                STREET KINGS 2 · Tokyo · New York · London · Dubai · Los Angeles · {save.defeatedRivals.length}/{RIVALS.length} Rivals Beaten
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[0.96] text-balance">
                Own the Streets. Claim the Crown.
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleLaunch}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm rounded-lg transition-all duration-150 hover:scale-[1.02] cursor-pointer whitespace-nowrap shadow-[0_0_25px_rgba(245,158,11,0.3)]"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start {currentModeMeta.name}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onNavigate('garage');
                }}
                className="inline-flex items-center gap-2 px-5 py-3.5 bg-[#161B26]/80 hover:bg-[#1F2636] text-white font-semibold text-sm rounded-lg border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Wrench className="w-4 h-4 text-amber-400" />
                <span>Garage</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onNavigate('dealership');
                }}
                className="inline-flex items-center gap-2 px-5 py-3.5 bg-[#161B26]/80 hover:bg-[#1F2636] text-white font-semibold text-sm rounded-lg border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <CarFront className="w-4 h-4 text-sky-400" />
                <span>Showroom</span>
              </button>
            </div>
          </div>

          {/* Right: Live Animated Active Car Showcase */}
          <div className="lg:col-span-5 relative min-h-[210px] border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0B0D11]/35 flex flex-col justify-between p-4">
            <div className="flex items-center justify-between text-xs z-10">
              <span className="font-display text-lg font-bold text-white">
                {activeCar.brand} {activeCar.name}
              </span>
              <span className="font-mono-tabular text-amber-400 font-semibold">
                SPD {stats.maxSpeed} · ACC {stats.acceleration} · HND {stats.handling}
              </span>
            </div>
            <div className="h-[155px] w-full">
              <CarPreviewCanvas
                car={activeCar}
                customization={currentCustom}
                headlightsOn
                scale={2.0}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Visual Image-Based Game Mode Cards (Minimal Words, Maximum Impact) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">Race Modes</h2>
          <span className="text-xs text-slate-300">Select discipline · {currentModeMeta.name}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {GAME_MODES.map((mode) => {
            const Icon = MODE_ICON_MAP[mode.id];
            const active = selectedMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick(700);
                  setSelectedMode(mode.id);
                }}
                className={`group relative rounded-xl overflow-hidden border text-left h-44 transition-all duration-200 cursor-pointer ${
                  active
                    ? 'border-amber-400 ring-1 ring-amber-400/50 -translate-y-0.5 shadow-[0_14px_32px_rgba(245,158,11,0.22)]'
                    : 'border-white/12 hover:border-white/30 hover:-translate-y-0.5'
                }`}
              >
                <img
                  src={mode.imageUrl}
                  alt={mode.name}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div
                  className={`absolute inset-0 transition-opacity duration-200 ${
                    active
                      ? 'bg-gradient-to-t from-[#0B0D11] via-[#0B0D11]/55 to-amber-500/15'
                      : 'bg-gradient-to-t from-[#0B0D11]/95 via-[#0B0D11]/55 to-black/20'
                  }`}
                />

                <div className="relative z-10 h-full p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <div
                      className="w-8 h-8 rounded-lg bg-[#0B0D11]/75 backdrop-blur-md border border-white/15 flex items-center justify-center"
                    >
                      <Icon className="w-4 h-4" style={{ color: active ? '#F59E0B' : mode.accent }} />
                    </div>
                    {active && <span className="text-[11px] font-bold text-amber-400 tracking-wide">SELECTED</span>}
                  </div>

                  <div>
                    <h3 className="font-display text-2xl font-extrabold text-white leading-none">{mode.name}</h3>
                    <p className="text-xs text-slate-300 mt-1">{mode.tagline}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Visual Access Cards for Garage, Showroom & Driver Customisation */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick(680);
            onNavigate('garage');
          }}
          className="group relative rounded-xl overflow-hidden border border-white/12 hover:border-amber-400/70 h-32 text-left transition-all duration-200 cursor-pointer"
        >
          <img
            src="/src/assets/images/garage_bay_backdrop_1797698957518.jpg"
            alt="Tuning Garage & Customisation"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D11]/92 via-[#0B0D11]/70 to-transparent" />
          <div className="relative z-10 h-full p-5 flex items-center justify-between">
            <div>
              <div className="text-xs text-amber-400 font-semibold">Visual Parts · Paint · Body Kits</div>
              <div className="font-display text-2xl font-extrabold text-white mt-0.5">Tuning Garage</div>
            </div>
            <Wrench className="w-7 h-7 text-amber-400 opacity-85 group-hover:rotate-12 transition-transform" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick(680);
            onNavigate('dealership');
          }}
          className="group relative rounded-xl overflow-hidden border border-white/12 hover:border-sky-400/70 h-32 text-left transition-all duration-200 cursor-pointer"
        >
          <img
            src="/src/assets/images/showroom_luxury_atelier_1797704649429.jpg"
            alt="Car Collection & Showroom"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D11]/92 via-[#0B0D11]/70 to-transparent" />
          <div className="relative z-10 h-full p-5 flex items-center justify-between">
            <div>
              <div className="text-xs text-sky-400 font-semibold">
                {Object.keys(save.ownedCars).length} / {CARS.length} Vehicles Owned
              </div>
              <div className="font-display text-2xl font-extrabold text-white mt-0.5">Car Showroom</div>
            </div>
            <CarFront className="w-7 h-7 text-sky-400 opacity-85 group-hover:translate-x-1 transition-transform" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick(680);
            onNavigate('driver');
          }}
          className="group relative rounded-xl overflow-hidden border border-white/12 hover:border-emerald-400/70 h-32 text-left transition-all duration-200 cursor-pointer"
        >
          <img
            src="/src/assets/images/showroom_carbon_vault_1797704649655.jpg"
            alt="Driver Customisation & Builds"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D11]/92 via-[#0B0D11]/70 to-transparent" />
          <div className="relative z-10 h-full p-5 flex items-center justify-between">
            <div>
              <div className="text-xs text-emerald-400 font-semibold">
                {(DRIVER_BUILDS.find((d) => d.id === save.activeDriverId) || DRIVER_BUILDS[0]).name}
              </div>
              <div className="font-display text-2xl font-extrabold text-white mt-0.5">Driver Atelier</div>
            </div>
            <UserCheck className="w-7 h-7 text-emerald-400 opacity-85 group-hover:scale-110 transition-transform" />
          </div>
        </button>
      </section>

      {/* Semi-Transparent Event & City Circuit Split */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left 2 Columns: Living City Circuits / Career / Championship / Rivals */}
        <div className="lg:col-span-2 bg-[#0F131C]/74 backdrop-blur-xl border border-white/12 rounded-2xl p-5 sm:p-6 space-y-5 shadow-[0_18px_45px_rgba(0,0,0,0.38)]">
          {selectedMode === 'career' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl font-bold text-white">Next Career Event</h3>
                <span className="text-xs text-slate-300 font-mono-tabular">
                  {save.completedCareerEvents.length} / {CAREER_EVENTS.length} Cleared
                </span>
              </div>
              <div className="p-5 rounded-xl bg-[#0B0D11]/70 border border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                  <span>Chapter {nextCareerEvent.chapter} · {nextCareerEvent.subtitle}</span>
                  <span className="text-amber-400 font-semibold">{normalizeDifficulty(nextCareerEvent.difficulty)} Tier</span>
                </div>
                <h4 className="font-display text-2xl font-bold text-white">{nextCareerEvent.title}</h4>
                <div className="pt-1 flex flex-wrap items-center gap-6 text-xs font-mono-tabular">
                  <span className="text-emerald-400 font-bold">${nextCareerEvent.rewardCash.toLocaleString()}</span>
                  <span className="text-amber-400 font-bold">+{nextCareerEvent.rewardRep} REP</span>
                  <span className="text-slate-200">{nextCareerEvent.laps} Laps</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('rivals')}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
              >
                Open Career Ladder & Rivals →
              </button>
            </div>
          ) : selectedMode === 'championship' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl font-bold text-white">Championship Series</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('rivals')}
                  className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  View All Trophies →
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3">
                {CHAMPIONSHIPS.map((champ) => {
                  const locked = save.reputation < champ.requiredRep || save.cash < champ.entryFee;
                  const won = save.wonChampionships.includes(champ.id);
                  return (
                    <div
                      key={champ.id}
                      className="relative rounded-xl overflow-hidden bg-[#0B0D11]/85 border border-white/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <img
                        src="/src/assets/images/championship_trophy_cup_1797705583992.jpg"
                        alt={champ.trophyName}
                        referrerPolicy="no-referrer"
                        className="absolute right-0 top-0 h-full w-40 object-cover opacity-20 pointer-events-none"
                      />
                      <div className="relative z-10 space-y-1">
                        <div className="flex items-center gap-2 text-xs text-slate-300">
                          <span className="text-amber-400 font-semibold">{champ.tier}</span>
                          <span>·</span>
                          <span>{champ.trophyName}</span>
                          {won && <span className="text-emerald-400 font-semibold">· Won</span>}
                        </div>
                        <h4 className="font-display text-xl font-bold text-white">{champ.name}</h4>
                        <p className="text-xs text-slate-300 font-mono-tabular">
                          Purse ${champ.rewardCash.toLocaleString()} · +{champ.rewardRep} REP · Entry ${champ.entryFee.toLocaleString()}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          soundEngine.playUiClick(780);
                          onStartRace({
                            mode: 'championship',
                            environmentId: champ.events[0].environmentId,
                            laps: champ.events[0].laps,
                            difficulty: champ.difficulty,
                            championshipId: champ.id,
                            championshipRoundIndex: 0,
                            championshipStandings: { player: 0 },
                          });
                        }}
                        className={`relative z-10 px-4 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                          locked
                            ? 'bg-white/5 text-slate-500 cursor-not-allowed'
                            : 'bg-amber-500 hover:bg-amber-400 text-black'
                        }`}
                      >
                        {save.reputation < champ.requiredRep
                          ? `${champ.requiredRep} REP Req`
                          : save.cash < champ.entryFee
                            ? `Need $${champ.entryFee}`
                            : 'Enter Series'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : selectedMode === 'rival_battle' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl font-bold text-white">Select Rival</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('rivals')}
                  className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  Open Rivals Roster →
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {RIVALS.map((rival) => {
                  const locked = save.reputation < rival.unlockRep;
                  const active = selectedRivalId === rival.id;
                  const defeated = save.defeatedRivals.includes(rival.id);
                  return (
                    <button
                      key={rival.id}
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedRivalId(rival.id);
                      }}
                      className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-center gap-3 ${
                        locked
                          ? 'bg-[#0B0D11]/45 border-white/5 opacity-55 cursor-not-allowed'
                          : active
                            ? 'bg-[#19202E]/90 border-amber-500'
                            : 'bg-[#0B0D11]/65 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <img
                        src={rival.portraitUrl}
                        alt={rival.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-cover border border-white/15 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-300">
                          <span className="truncate">Tier {rival.tier} · {rival.title}</span>
                          {defeated && <span className="text-emerald-400 font-semibold ml-1">Defeated</span>}
                        </div>
                        <div className="font-display text-lg font-bold text-white truncate">
                          {rival.name} <span className="text-amber-400">"{rival.nickname}"</span>
                        </div>
                        <div className="text-[11px] text-slate-300 font-mono-tabular">
                          {locked ? `Unlocks at ${rival.unlockRep} REP` : `${rival.record} · $${rival.rewardCash.toLocaleString()}`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-2xl font-bold text-white">City Circuits</h3>
                <span className="text-xs text-slate-300">
                  {currentEnv.city} · {currentEnv.isNight ? 'Night' : 'Daylight'} · {currentEnv.lanes} Lanes
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ENVIRONMENTS.map((env) => {
                  const locked = save.reputation < env.unlockRep;
                  const active = selectedEnv === env.id;
                  return (
                    <button
                      key={env.id}
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        soundEngine.playUiClick(660);
                        setSelectedEnv(env.id);
                      }}
                      className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        locked
                          ? 'bg-[#0B0D11]/45 border-white/5 opacity-55 cursor-not-allowed'
                          : active
                            ? 'bg-[#19202E]/90 border-amber-500 shadow-[0_0_18px_rgba(245,158,11,0.16)]'
                            : 'bg-[#0B0D11]/65 border-white/10 hover:border-white/28'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-display text-lg font-bold text-white truncate">{env.name}</div>
                        <div className="text-[11px] text-slate-300 mt-0.5">
                          {env.isNight ? 'Night' : 'Day'} ·{' '}
                          {env.weather === 'rain' ? 'Rain' : env.weather === 'mist' ? 'Mist' : env.weather === 'heat' ? 'Heat' : 'Clear'} ·{' '}
                          {env.lanes} Lanes
                        </div>
                        {locked && (
                          <div className="inline-flex items-center gap-1 text-[11px] text-amber-400 mt-1 font-mono-tabular">
                            <Lock className="w-3 h-3" /> {env.unlockRep.toLocaleString()} REP
                          </div>
                        )}
                      </div>
                      <TrackSilhouette env={env} active={active} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Translucent Race Setup & Launch Card */}
        <div className="bg-[#0F131C]/76 backdrop-blur-xl border border-white/12 rounded-2xl p-5 sm:p-6 space-y-5 shadow-[0_18px_45px_rgba(0,0,0,0.38)]">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl font-bold text-white">Race Setup</h3>
            <span className="text-xs font-semibold text-amber-400">{currentEnv.city}</span>
          </div>

          {selectedMode !== 'career' && selectedMode !== 'championship' && selectedMode !== 'rival_battle' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-slate-300 mb-2">Distance & Target Duration</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Short', sub: '2–3 min', val: 2 },
                    { label: 'Medium', sub: '4–6 min', val: 4 },
                    { label: 'Long', sub: '7–10 min', val: 6 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setLaps(preset.val);
                      }}
                      className={`py-2 px-2 rounded-lg border cursor-pointer transition-colors text-center ${
                        laps === preset.val
                          ? 'bg-amber-500 text-black border-amber-400'
                          : 'bg-[#0B0D11]/70 text-slate-200 border-white/12 hover:border-white/30'
                      }`}
                    >
                      <div className="text-xs font-bold">{preset.label}</div>
                      <div className={`text-[10px] font-mono-tabular ${laps === preset.val ? 'text-black/80' : 'text-slate-400'}`}>
                        {preset.val} Laps · {preset.sub}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {selectedMode !== 'time_trial' && selectedMode !== 'drift_challenge' && (
                <div className="space-y-1.5">
                  <label className="block text-xs text-slate-300">NPC Difficulty</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {DIFFICULTY_LEVELS.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setDifficulty(d);
                        }}
                        className={`py-2 px-1 text-[11px] font-semibold rounded-lg border cursor-pointer transition-colors ${
                          difficulty === d
                            ? 'bg-amber-500 text-black border-amber-400'
                            : 'bg-[#0B0D11]/70 text-slate-200 border-white/12 hover:border-white/30'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-400">
                    {getDifficultyMeta(difficulty).description}
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">Active Ride</span>
              <span className="font-semibold text-white">{activeCar.brand} {activeCar.name}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center bg-[#0B0D11]/65 p-3 rounded-xl border border-white/10">
              <div>
                <div className="text-[11px] text-slate-400">Speed</div>
                <div className="font-mono-tabular font-bold text-sm text-white">{stats.maxSpeed}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Accel</div>
                <div className="font-mono-tabular font-bold text-sm text-white">{stats.acceleration}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Handling</div>
                <div className="font-mono-tabular font-bold text-sm text-white">{stats.handling}</div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLaunch}
            className="w-full py-3.5 bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_24px_rgba(245,158,11,0.28)]"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start Race</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick(700);
                onStartRace({
                  mode: 'quick_race',
                  environmentId: 'suburban',
                  laps: 1,
                  difficulty: 'Beginner',
                  tutorial: { active: true, practiceMode: false },
                });
              }}
              className="py-2 rounded-lg bg-white/6 hover:bg-white/12 border border-white/12 text-[11px] font-semibold text-slate-200 cursor-pointer"
            >
              Driving Tutorial
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick(700);
                onStartRace({
                  mode: 'quick_race',
                  environmentId: selectedEnv,
                  laps: 2,
                  difficulty: 'Beginner',
                  tutorial: { active: true, practiceMode: true },
                });
              }}
              className="py-2 rounded-lg bg-white/6 hover:bg-white/12 border border-white/12 text-[11px] font-semibold text-slate-200 cursor-pointer"
            >
              Practice Mode
            </button>
          </div>

          <p className="text-[11px] text-slate-300 text-center">
            W/↑ Gas · S/↓ Brake · A/D Steer · SPACE Nitro · Shift Drift · R Recover
          </p>
        </div>
      </section>
    </div>
  );
}
