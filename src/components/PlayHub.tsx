import { Flag, Gauge, Play, ShieldAlert, Timer, Trophy, Users, Zap } from 'lucide-react';
import { useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { CARS, computeEffectiveStats, DEFAULT_UPGRADES } from '../data/cars';
import { ENVIRONMENTS } from '../data/environments';
import { CAREER_EVENTS, CHAMPIONSHIPS, GAME_MODES, RIVALS } from '../data/rivals';
import { EnvironmentId, GameModeId, PlayerSaveData, RaceConfig } from '../types/game';

interface PlayHubProps {
  save: PlayerSaveData;
  onStartRace: (config: RaceConfig) => void;
  onNavigate: (tab: 'garage' | 'dealership' | 'rivals') => void;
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

export function PlayHub({ save, onStartRace, onNavigate }: PlayHubProps) {
  const [selectedMode, setSelectedMode] = useState<GameModeId>('quick_race');
  const [selectedEnv, setSelectedEnv] = useState<EnvironmentId>('suburban');
  const [laps, setLaps] = useState<number>(2);
  const [difficulty, setDifficulty] = useState<'Rookie' | 'Pro' | 'Elite' | 'King'>('Pro');
  const [selectedRivalId, setSelectedRivalId] = useState<string>(RIVALS[0].id);

  const activeCar = CARS.find((c) => c.id === save.activeCarId) || CARS[0];
  const owned = save.ownedCars[activeCar.id];
  const stats = computeEffectiveStats(activeCar, owned ? owned.upgrades : DEFAULT_UPGRADES);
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
        difficulty: rival.tier >= 5 ? 'King' : rival.tier >= 3 ? 'Elite' : 'Pro',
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
      {/* Hero Banner with Focal Anchor */}
      <section className="relative rounded-xl overflow-hidden border border-white/10 bg-[#131720] min-h-[290px] flex items-end">
        <img
          src="/src/assets/images/street_kings_hero_1797698956504.jpg"
          alt="Street Kings night street racing drift battle"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D11] via-[#0B0D11]/65 to-transparent" />
        <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs font-medium tracking-wide text-amber-400">
              Underground Racing Circuit · 8 Extended Districts · {save.defeatedRivals.length}/{RIVALS.length} Rivals Defeated
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-none text-balance">
              Own the asphalt. Claim the Street King crown.
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-xl">
              Build your machine in the tuning bay, unleash instant nitro across bridges and tunnels, and rise from unknown contender to undisputed champion.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleLaunch}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap"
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
              className="px-5 py-3.5 bg-[#191E29] hover:bg-[#232A38] text-white font-semibold text-sm rounded-lg border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              Tune {activeCar.name}
            </button>
          </div>
        </div>
      </section>

      {/* 8 Game Modes Selector */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-bold text-white tracking-wide">Select Game Mode</h2>
          <span className="text-xs text-slate-400">Choose a discipline to configure your event</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {GAME_MODES.map((mode) => {
            const Icon = MODE_ICON_MAP[mode.id];
            const active = selectedMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick(680);
                  setSelectedMode(mode.id);
                }}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#191F2B] border-amber-500/80 shadow-lg shadow-amber-500/5'
                    : 'bg-[#131720] border-white/10 hover:border-white/25 hover:bg-[#161B26]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-display text-xl font-bold text-white">{mode.name}</span>
                  <Icon className="w-4 h-4 shrink-0" style={{ color: active ? '#F59E0B' : mode.accent }} />
                </div>
                <p className="text-xs font-medium text-amber-400/90 mb-1.5">{mode.tagline}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{mode.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Event Configuration Split */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left 2 Columns: District / Rival / Championship Picker */}
        <div className="lg:col-span-2 bg-[#131720] border border-white/10 rounded-xl p-5 sm:p-6 space-y-5">
          {selectedMode === 'career' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl font-bold text-white">Next Career Contract</h3>
                <span className="text-xs text-slate-400 font-mono-tabular">
                  {save.completedCareerEvents.length} / {CAREER_EVENTS.length} Completed
                </span>
              </div>
              <div className="p-5 rounded-lg bg-[#0E1118] border border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>Chapter {nextCareerEvent.chapter} · {nextCareerEvent.subtitle}</span>
                  <span className="text-amber-400 font-semibold">{nextCareerEvent.difficulty} Tier</span>
                </div>
                <h4 className="font-display text-2xl font-bold text-white">{nextCareerEvent.title}</h4>
                <p className="text-sm text-slate-300">{nextCareerEvent.description}</p>
                <div className="pt-2 flex flex-wrap items-center gap-6 text-xs font-mono-tabular">
                  <span className="text-emerald-400">Reward: ${nextCareerEvent.rewardCash.toLocaleString()}</span>
                  <span className="text-amber-400">+{nextCareerEvent.rewardRep} REP</span>
                  <span className="text-slate-300">{nextCareerEvent.laps} Laps</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('rivals')}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
              >
                View all Career chapters & Rivals →
              </button>
            </div>
          ) : selectedMode === 'championship' ? (
            <div className="space-y-4">
              <h3 className="font-display text-2xl font-bold text-white">Championship Series</h3>
              <div className="grid grid-cols-1 gap-3">
                {CHAMPIONSHIPS.map((champ) => {
                  const locked = save.reputation < champ.requiredRep || save.cash < champ.entryFee;
                  const won = save.wonChampionships.includes(champ.id);
                  return (
                    <div
                      key={champ.id}
                      className="p-4 rounded-lg bg-[#0E1118] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-3 text-xs text-slate-400">
                          <span>{champ.tier} Series</span>
                          <span>·</span>
                          <span>3 Extended Races</span>
                          {won && <span className="text-emerald-400 font-semibold">· Trophy Won</span>}
                        </div>
                        <h4 className="font-display text-xl font-bold text-white">{champ.name}</h4>
                        <p className="text-xs text-slate-400 font-mono-tabular">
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
                        className={`px-4 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                          locked
                            ? 'bg-white/5 text-slate-500 cursor-not-allowed'
                            : 'bg-amber-500 hover:bg-amber-400 text-black'
                        }`}
                      >
                        {save.reputation < champ.requiredRep
                          ? `Requires ${champ.requiredRep} REP`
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
              <h3 className="font-display text-2xl font-bold text-white">Select Rival Challenger</h3>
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
                      className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                        locked
                          ? 'bg-[#0E1118]/60 border-white/5 opacity-55 cursor-not-allowed'
                          : active
                            ? 'bg-[#191F2B] border-amber-500'
                            : 'bg-[#0E1118] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                        <span>Tier {rival.tier} · {rival.title}</span>
                        {defeated && <span className="text-emerald-400 font-semibold">Defeated</span>}
                      </div>
                      <div className="font-display text-lg font-bold text-white">
                        {rival.name} <span className="text-amber-400">"{rival.nickname}"</span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1 font-mono-tabular">
                        {locked ? `Unlocks at ${rival.unlockRep} REP` : `Reward $${rival.rewardCash.toLocaleString()} · +${rival.rewardRep} REP`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-2xl font-bold text-white">Select City District</h3>
                <span className="text-xs text-slate-400">
                  {currentEnv.roadCondition === 'wet'
                    ? 'Wet Asphalt (Low Grip)'
                    : currentEnv.roadCondition === 'gravel_edge'
                      ? 'Gravel Shoulders'
                      : currentEnv.roadCondition === 'tunnel_smooth'
                        ? 'High-Speed Tunnel'
                        : 'Dry Tarmac'}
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
                        soundEngine.playUiClick();
                        setSelectedEnv(env.id);
                      }}
                      className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                        locked
                          ? 'bg-[#0E1118]/60 border-white/5 opacity-55 cursor-not-allowed'
                          : active
                            ? 'bg-[#191F2B] border-amber-500'
                            : 'bg-[#0E1118] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-display text-lg font-bold text-white">{env.name}</span>
                        <span className="text-[11px] text-slate-400">
                          {env.isNight ? 'Night' : 'Daylight'} · {env.lanes} Lanes
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 line-clamp-2">{env.description}</p>
                      {locked && (
                        <p className="text-[11px] text-amber-400 mt-1.5 font-mono-tabular">
                          Unlocks at {env.unlockRep.toLocaleString()} REP
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Race Setup & Active Car Summary */}
        <div className="bg-[#131720] border border-white/10 rounded-xl p-5 sm:p-6 space-y-5">
          <h3 className="font-display text-2xl font-bold text-white">Race Setup</h3>

          {selectedMode !== 'career' && selectedMode !== 'championship' && selectedMode !== 'rival_battle' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 mb-2">Race Distance & Target Duration</label>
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
                      className={`py-2 px-2 rounded-md border cursor-pointer transition-colors text-center ${
                        laps === preset.val
                          ? 'bg-amber-500 text-black border-amber-500'
                          : 'bg-[#0E1118] text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-bold">{preset.label}</div>
                      <div className={`text-[10px] font-mono-tabular ${laps === preset.val ? 'text-black/75' : 'text-slate-400'}`}>
                        {preset.val} Laps · {preset.sub}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {selectedMode !== 'time_trial' && selectedMode !== 'drift_challenge' && (
                <div>
                  <label className="block text-xs text-slate-400 mb-2">Rival Difficulty</label>
                  <div className="grid grid-cols-4 gap-2">
                    {(['Rookie', 'Pro', 'Elite', 'King'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setDifficulty(d);
                        }}
                        className={`py-2 text-xs font-semibold rounded-md border cursor-pointer transition-colors ${
                          difficulty === d
                            ? 'bg-amber-500 text-black border-amber-500'
                            : 'bg-[#0E1118] text-slate-300 border-white/10 hover:border-white/25'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Active Car</span>
              <span className="font-semibold text-white">{activeCar.brand} {activeCar.name}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center bg-[#0E1118] p-3 rounded-lg border border-white/5">
              <div>
                <div className="text-[11px] text-slate-400">Top Speed</div>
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
            className="w-full py-3.5 bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start Race</span>
          </button>

          <p className="text-[11px] text-slate-400 text-center">
            W/↑ Gas · S/↓ Brake · A/D Steer · SPACE Nitro · Shift Drift · R Recover
          </p>
        </div>
      </section>
    </div>
  );
}
