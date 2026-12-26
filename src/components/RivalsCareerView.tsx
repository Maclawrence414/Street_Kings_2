import { CheckCircle2, Crown, Lock, MapPin, Star, Swords, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { musicPlayer } from '../audio/musicPlayer';
import { soundEngine } from '../audio/soundEngine';
import { CARS, createDefaultCustomization } from '../data/cars';
import { ENVIRONMENTS } from '../data/environments';
import { CAREER_EVENTS, CHAMPIONSHIPS, RIVALS } from '../data/rivals';
import { CarCustomization, PlayerSaveData, RaceConfig } from '../types/game';
import { normalizeDifficulty } from '../utils/difficulty';
import { CarPreviewCanvas } from './CarPreviewCanvas';

interface RivalsCareerViewProps {
  save: PlayerSaveData;
  onStartRace: (config: RaceConfig) => void;
}

type CareerTab = 'journey' | 'rivals' | 'championships';

const CHAPTER_META: { chapter: number; title: string; subtitle: string }[] = [
  { chapter: 1, title: 'Stage 1 · Local Street Circuits', subtitle: 'Build early cash, unlock New York & face Viper' },
  { chapter: 2, title: 'Stage 2 · Underground & City Series', subtitle: 'Traffic slaloms, knockouts & mountain touge duels' },
  { chapter: 3, title: 'Stage 3 · Regional Gauntlet', subtitle: 'Heavy harbor muscle, coastal marathons & Shuto tunnels' },
  { chapter: 4, title: 'Stage 4 · Street Kings 2 Finale', subtitle: 'Rain-soaked Tokyo elite & the Dubai Skyway throne' },
];

function getCareerRank(rep: number, defeatedCount: number): { title: string; nextRep: number | null } {
  if (defeatedCount >= RIVALS.length) return { title: 'Undisputed STREET KINGS 2 Champion', nextRep: null };
  if (rep >= 4800) return { title: 'Crown Contender', nextRep: null };
  if (rep >= 3200) return { title: 'Midnight Sovereign', nextRep: 4800 };
  if (rep >= 1800) return { title: 'Apex Syndicate Ace', nextRep: 3200 };
  if (rep >= 800) return { title: 'Underground Captain', nextRep: 1800 };
  if (rep >= 200) return { title: 'District Challenger', nextRep: 800 };
  return { title: 'Unknown Street Rookie', nextRep: 200 };
}

export function RivalsCareerView({ save, onStartRace }: RivalsCareerViewProps) {
  const [subTab, setSubTab] = useState<CareerTab>('journey');

  useEffect(() => {
    const nextSection = subTab === 'rivals' ? 'rival' : subTab === 'championships' ? 'championship' : 'career';
    musicPlayer.setSection(nextSection);
  }, [subTab]);

  const careerRank = useMemo(
    () => getCareerRank(save.reputation, save.defeatedRivals.length),
    [save.reputation, save.defeatedRivals.length]
  );

  const unlockedCitiesCount = useMemo(
    () => ENVIRONMENTS.filter((e) => save.reputation >= e.unlockRep).length,
    [save.reputation]
  );

  const nextSpotlightRival = useMemo(
    () => RIVALS.find((r) => !save.defeatedRivals.includes(r.id)) || RIVALS[RIVALS.length - 1],
    [save.defeatedRivals]
  );
  const spotlightCar = CARS.find((c) => c.id === nextSpotlightRival.carId) || CARS[2];
  const spotlightCarCustom: CarCustomization = {
    ...createDefaultCustomization(spotlightCar),
    ...(nextSpotlightRival.carCustom || {}),
    paintColor: nextSpotlightRival.carColor,
    neonColor: nextSpotlightRival.carNeon,
  };
  const spotlightLocked = save.reputation < nextSpotlightRival.unlockRep;

  const repProgressPct = careerRank.nextRep
    ? Math.min(100, Math.round((save.reputation / careerRank.nextRep) * 100))
    : 100;

  return (
    <div className="space-y-8">
      {/* Career Progression Overview + Next Opponent Spotlight */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-white/14 bg-[#0F131C]/84 backdrop-blur-xl p-6 flex flex-col justify-between gap-5">
          <img
            src="/src/assets/images/street_king_2_splash_1797705582726.jpg"
            alt="STREET KINGS 2 Career Progression"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-22 pointer-events-none"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D11]/94 via-[#0B0D11]/82 to-[#0B0D11]/55" />

          <div className="relative z-10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                <Crown className="w-4 h-4" />
                STREET KINGS 2 Career Progression
              </span>
              <span className="text-xs font-mono-tabular text-slate-300">
                {save.reputation.toLocaleString()} REP
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-wide">
              {careerRank.title}
            </h1>
            {careerRank.nextRep && (
              <div className="space-y-1.5 max-w-md">
                <div className="flex justify-between text-[11px] text-slate-300 font-mono-tabular">
                  <span>Next Rank Progress</span>
                  <span>
                    {save.reputation.toLocaleString()} / {careerRank.nextRep.toLocaleString()} REP
                  </span>
                </div>
                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-amber-500 rounded-full transition-all duration-300" style={{ width: `${repProgressPct}%` }} />
                </div>
              </div>
            )}
          </div>

          <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-white/10">
            <div className="bg-[#0B0D11]/75 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">Events Cleared</div>
              <div className="font-display text-xl font-bold text-white font-mono-tabular">
                {save.completedCareerEvents.length}/{CAREER_EVENTS.length}
              </div>
            </div>
            <div className="bg-[#0B0D11]/75 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">Rivals Beaten</div>
              <div className="font-display text-xl font-bold text-amber-400 font-mono-tabular">
                {save.defeatedRivals.length}/{RIVALS.length}
              </div>
            </div>
            <div className="bg-[#0B0D11]/75 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">Cities Unlocked</div>
              <div className="font-display text-xl font-bold text-sky-400 font-mono-tabular">
                {unlockedCitiesCount}/{ENVIRONMENTS.length}
              </div>
            </div>
            <div className="bg-[#0B0D11]/75 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">Trophies</div>
              <div className="font-display text-xl font-bold text-emerald-400 font-mono-tabular">
                {save.wonChampionships.length}/{CHAMPIONSHIPS.length}
              </div>
            </div>
          </div>
        </div>

        {/* Next Major Opponent Spotlight */}
        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-amber-500/35 bg-[#0F131C]/86 backdrop-blur-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start gap-4">
            <img
              src={nextSpotlightRival.portraitUrl}
              alt={nextSpotlightRival.name}
              referrerPolicy="no-referrer"
              className="w-20 h-20 rounded-xl object-cover border border-amber-400/50 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-amber-400">
                Next Major Rival · Tier {nextSpotlightRival.tier}
              </div>
              <h2 className="font-display text-2xl font-extrabold text-white truncate">
                {nextSpotlightRival.name} <span className="text-amber-400">"{nextSpotlightRival.nickname}"</span>
              </h2>
              <div className="text-xs text-slate-300 mt-0.5">
                {nextSpotlightRival.title} · Record {nextSpotlightRival.record}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                {nextSpotlightRival.drivingTraits}
              </div>
            </div>
          </div>

          <div className="h-24 rounded-xl bg-[#090B10]/90 border border-white/10 overflow-hidden relative">
            <CarPreviewCanvas
              car={spotlightCar}
              customization={spotlightCarCustom}
              viewMode="side"
              headlightsOn
              scale={1.55}
            />
            <div className="absolute top-2 left-3 text-[11px] font-semibold text-slate-200">
              {spotlightCar.brand} {spotlightCar.name}
            </div>
            <div className="absolute top-2 right-3 text-[11px] font-mono-tabular text-emerald-400 font-bold">
              ${nextSpotlightRival.rewardCash.toLocaleString()}
            </div>
          </div>

          <button
            type="button"
            disabled={spotlightLocked}
            onClick={() => {
              soundEngine.playUiClick(780);
              onStartRace({
                mode: 'rival_battle',
                environmentId: nextSpotlightRival.districtId,
                laps: nextSpotlightRival.tier >= 5 ? 4 : 3,
                difficulty: nextSpotlightRival.tier >= 5 ? 'Expert' : nextSpotlightRival.tier >= 3 ? 'Advanced' : 'Intermediate',
                rivalId: nextSpotlightRival.id,
              });
            }}
            className={`w-full py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              spotlightLocked
                ? 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
                : 'bg-amber-500 hover:bg-amber-400 text-black shadow-[0_0_20px_rgba(245,158,11,0.28)]'
            }`}
          >
            {spotlightLocked ? <Lock className="w-3.5 h-3.5" /> : <Swords className="w-4 h-4" />}
            <span>
              {spotlightLocked
                ? `Unlocks at ${nextSpotlightRival.unlockRep.toLocaleString()} REP`
                : `Challenge ${nextSpotlightRival.nickname}`}
            </span>
          </button>
        </div>
      </section>

      {/* Segmented Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#0B0D11]/90 rounded-xl border border-white/12">
          {(
            [
              { id: 'journey', label: 'Career Journey Map' },
              { id: 'rivals', label: `Street Rivals (${RIVALS.length})` },
              { id: 'championships', label: `Championships (${CHAMPIONSHIPS.length})` },
            ] as { id: CareerTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setSubTab(t.id);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                subTab === t.id ? 'bg-amber-500 text-black' : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: Visual Career Journey Map */}
      {subTab === 'journey' && (
        <div className="space-y-7">
          {CHAPTER_META.map((chap) => {
            const events = CAREER_EVENTS.filter((e) => e.chapter === chap.chapter);
            const clearedInChapter = events.filter((e) => save.completedCareerEvents.includes(e.id)).length;

            return (
              <section key={chap.chapter} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">{chap.title}</h2>
                    <p className="text-xs text-slate-400">{chap.subtitle}</p>
                  </div>
                  <span className="text-xs font-mono-tabular text-amber-400 font-semibold">
                    {clearedInChapter} / {events.length} Cleared
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {events.map((ev) => {
                    const done = save.completedCareerEvents.includes(ev.id);
                    const locked = save.reputation < ev.requiredRep;
                    const env = ENVIRONMENTS.find((e) => e.id === ev.environmentId);
                    const rival = ev.rivalId ? RIVALS.find((r) => r.id === ev.rivalId) : null;

                    return (
                      <div
                        key={ev.id}
                        className={`relative rounded-2xl overflow-hidden border backdrop-blur-xl flex flex-col justify-between transition-all ${
                          done
                            ? 'bg-[#0E171D]/85 border-emerald-500/45'
                            : locked
                              ? 'bg-[#0B0D11]/70 border-white/8 opacity-65'
                              : 'bg-[#121723]/88 border-amber-500/40 shadow-[0_12px_30px_rgba(0,0,0,0.35)]'
                        }`}
                      >
                        <div className="p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1 text-slate-300">
                              <MapPin className="w-3 h-3 text-amber-400" />
                              {env?.city} · {env?.name}
                            </span>
                            {done ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Cleared
                              </span>
                            ) : (
                              <span className="text-amber-400 font-semibold">{normalizeDifficulty(ev.difficulty)}</span>
                            )}
                          </div>

                          <div className="flex items-start gap-3">
                            {rival && (
                              <img
                                src={rival.portraitUrl}
                                alt={rival.name}
                                referrerPolicy="no-referrer"
                                className="w-12 h-12 rounded-lg object-cover border border-amber-400/50 shrink-0"
                              />
                            )}
                            <div>
                              <h3 className="font-display text-xl font-bold text-white leading-tight">{ev.title}</h3>
                              <div className="text-[11px] text-amber-300/90 mt-0.5">{ev.subtitle}</div>
                            </div>
                          </div>

                          <p className="text-xs text-slate-300 leading-relaxed">{ev.description}</p>
                        </div>

                        <div className="px-4 py-3 bg-[#090B10]/90 border-t border-white/8 flex items-center justify-between gap-3">
                          <div className="text-xs font-mono-tabular">
                            <span className="text-emerald-400 font-bold">${ev.rewardCash.toLocaleString()}</span>
                            <span className="text-slate-500 mx-1.5">·</span>
                            <span className="text-amber-400">+{ev.rewardRep} REP</span>
                          </div>

                          <button
                            type="button"
                            disabled={locked}
                            onClick={() => {
                              soundEngine.playUiClick(760);
                              onStartRace({
                                mode: ev.mode,
                                environmentId: ev.environmentId,
                                laps: ev.laps,
                                difficulty: ev.difficulty,
                                careerEventId: ev.id,
                                rivalId: ev.rivalId,
                              });
                            }}
                            className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                              locked
                                ? 'bg-white/5 text-slate-500 cursor-not-allowed'
                                : done
                                  ? 'bg-[#1D2432] hover:bg-[#262F40] text-white border border-white/15'
                                  : 'bg-amber-500 hover:bg-amber-400 text-black'
                            }`}
                          >
                            {locked ? `${ev.requiredRep} REP` : done ? 'Replay' : 'Race Event'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* TAB 2: Memorable Street Rivals Roster */}
      {subTab === 'rivals' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {RIVALS.map((rival) => {
            const defeated = save.defeatedRivals.includes(rival.id);
            const locked = save.reputation < rival.unlockRep;
            const car = CARS.find((c) => c.id === rival.carId) || CARS[0];
            const district = ENVIRONMENTS.find((e) => e.id === rival.districtId);
            const rCustom: CarCustomization = {
              ...createDefaultCustomization(car),
              ...(rival.carCustom || {}),
              paintColor: rival.carColor,
              neonColor: rival.carNeon,
            };

            return (
              <div
                key={rival.id}
                className="bg-[#0F131C]/82 backdrop-blur-xl border border-white/12 rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div className="p-5 space-y-4">
                  {/* Portrait + Identity + Difficulty Stars */}
                  <div className="flex items-start gap-4">
                    <img
                      src={rival.portraitUrl}
                      alt={`${rival.name} portrait`}
                      referrerPolicy="no-referrer"
                      className="w-24 h-24 rounded-xl object-cover border border-white/15 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-amber-400 font-semibold">
                          Tier {rival.tier} · {rival.title}
                        </span>
                        {defeated ? (
                          <span className="text-emerald-400 font-semibold">Defeated</span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-amber-400">
                            {Array.from({ length: rival.difficultyStars }).map((_, idx) => (
                              <Star key={idx} className="w-3 h-3 fill-current" />
                            ))}
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-2xl font-extrabold text-white truncate">
                        {rival.name} <span className="text-amber-400">"{rival.nickname}"</span>
                      </h3>
                      <div className="text-xs text-slate-300 font-mono-tabular">
                        Record: <strong className="text-white">{rival.record}</strong> · {district?.city} ({district?.name})
                      </div>
                      <div className="text-[11px] text-sky-300">{rival.drivingTraits}</div>
                    </div>
                  </div>

                  {/* Personal Car Preview */}
                  <div className="h-28 rounded-xl bg-[#090B10]/90 border border-white/10 relative overflow-hidden">
                    <CarPreviewCanvas
                      car={car}
                      customization={rCustom}
                      viewMode="side"
                      headlightsOn
                      scale={1.72}
                    />
                    <div className="absolute top-2 left-3 text-[11px] font-semibold text-white">
                      {car.brand} {car.name}
                    </div>
                    <div className="absolute top-2 right-3 text-[10px] text-slate-400 capitalize">
                      {rCustom.paintFinish.replace('_', ' ')} · {rCustom.decal.replace('_', ' ')}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs text-slate-200 leading-relaxed">{rival.bio}</p>
                    <p className="text-[11px] text-slate-400">{rival.history}</p>
                    <p className="text-xs italic text-amber-300/90 pt-1">"{rival.quote}"</p>
                  </div>
                </div>

                <div className="px-5 py-3.5 bg-[#0A0C12] border-t border-white/8 flex items-center justify-between gap-3">
                  <div className="text-xs font-mono-tabular">
                    <span className="text-emerald-400 font-bold">${rival.rewardCash.toLocaleString()}</span>
                    <span className="text-slate-500 mx-1.5">·</span>
                    <span className="text-amber-400">+{rival.rewardRep} REP</span>
                  </div>

                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      soundEngine.playUiClick(760);
                      onStartRace({
                        mode: 'rival_battle',
                        environmentId: rival.districtId,
                        laps: rival.tier >= 5 ? 4 : 3,
                        difficulty: rival.tier >= 5 ? 'Expert' : rival.tier >= 3 ? 'Advanced' : 'Intermediate',
                        rivalId: rival.id,
                      });
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                      locked
                        ? 'bg-white/5 text-slate-500 cursor-not-allowed'
                        : 'bg-amber-500 hover:bg-amber-400 text-black'
                    }`}
                  >
                    {locked ? <Lock className="w-3.5 h-3.5" /> : <Swords className="w-3.5 h-3.5" />}
                    <span>{locked ? `${rival.unlockRep} REP` : defeated ? 'Rematch' : 'Challenge'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* TAB 3: Image-Driven Championships */}
      {subTab === 'championships' && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {CHAMPIONSHIPS.map((champ) => {
            const won = save.wonChampionships.includes(champ.id);
            const repLocked = save.reputation < champ.requiredRep;
            const cashLocked = save.cash < champ.entryFee;
            const locked = repLocked || cashLocked;

            return (
              <div
                key={champ.id}
                className="rounded-2xl overflow-hidden border border-white/14 bg-[#0F131C]/86 backdrop-blur-xl flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-44 overflow-hidden border-b border-white/10">
                    <img
                      src="/src/assets/images/championship_trophy_cup_1797705583992.jpg"
                      alt={champ.trophyName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D11] via-[#0B0D11]/35 to-transparent" />
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between text-xs">
                      <span className="font-semibold text-amber-400 bg-[#0B0D11]/80 px-2.5 py-1 rounded">
                        {champ.tier}
                      </span>
                      {won && (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold bg-[#0B0D11]/80 px-2.5 py-1 rounded">
                          <Trophy className="w-3.5 h-3.5" /> Champion
                        </span>
                      )}
                    </div>
                    <div className="absolute bottom-3 left-4 right-4">
                      <div className="text-[11px] text-amber-300">{champ.trophyName}</div>
                      <h3 className="font-display text-2xl font-extrabold text-white">{champ.name}</h3>
                    </div>
                  </div>

                  <div className="p-5 space-y-3">
                    <div className="text-xs text-slate-300 font-medium">3-Round Circuit Schedule</div>
                    <div className="space-y-1.5">
                      {champ.events.map((ev, idx) => {
                        const circuit = ENVIRONMENTS.find((e) => e.id === ev.environmentId);
                        return (
                          <div
                            key={`${champ.id}_${idx}`}
                            className="flex items-center justify-between text-xs bg-[#0B0D11]/80 px-3 py-2 rounded-lg border border-white/8"
                          >
                            <span className="text-slate-200">
                              Rd {idx + 1} · {circuit?.city} ({circuit?.name})
                            </span>
                            <span className="font-mono-tabular text-slate-400">{ev.laps} Laps</span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between text-xs font-mono-tabular pt-2 border-t border-white/10">
                      <span className="text-slate-400">Entry ${champ.entryFee.toLocaleString()}</span>
                      <span className="text-emerald-400 font-bold">
                        Purse ${champ.rewardCash.toLocaleString()} · +{champ.rewardRep} REP
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-4 pt-0">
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
                    className={`w-full py-3 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      locked
                        ? 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
                        : 'bg-amber-500 hover:bg-amber-400 text-black shadow-[0_0_20px_rgba(245,158,11,0.25)]'
                    }`}
                  >
                    {repLocked
                      ? `Requires ${champ.requiredRep.toLocaleString()} REP`
                      : cashLocked
                        ? `Need $${champ.entryFee.toLocaleString()} Entry`
                        : 'Enter Championship Series'}
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
