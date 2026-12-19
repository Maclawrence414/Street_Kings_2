import { CheckCircle2, Lock, Swords } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { CARS } from '../data/cars';
import { ENVIRONMENTS } from '../data/environments';
import { CAREER_EVENTS, RIVALS } from '../data/rivals';
import { PlayerSaveData, RaceConfig } from '../types/game';

interface RivalsCareerViewProps {
  save: PlayerSaveData;
  onStartRace: (config: RaceConfig) => void;
}

export function RivalsCareerView({ save, onStartRace }: RivalsCareerViewProps) {
  return (
    <div className="space-y-10">
      {/* Section 1: Underground Rivals */}
      <section className="space-y-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white tracking-wide">Street Rivals</h1>
          <p className="text-xs text-slate-400">
            Defeat all six district bosses in 1v1 duels to unlock high-tier territories and claim the Street King crown
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {RIVALS.map((rival) => {
            const defeated = save.defeatedRivals.includes(rival.id);
            const locked = save.reputation < rival.unlockRep;
            const car = CARS.find((c) => c.id === rival.carId);
            const district = ENVIRONMENTS.find((e) => e.id === rival.districtId);

            return (
              <div
                key={rival.id}
                className="bg-[#0F131C]/74 backdrop-blur-xl border border-white/12 rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="p-5 flex items-start gap-4">
                    {/* Portrait or Bespoke Driver Crest */}
                    {rival.portraitUrl ? (
                      <img
                        src={rival.portraitUrl}
                        alt={`${rival.name} portrait`}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-lg object-cover border border-white/15 shrink-0"
                      />
                    ) : (
                      <div
                        className="w-16 h-16 rounded-lg border border-white/15 shrink-0 flex items-center justify-center font-display text-2xl font-extrabold text-white"
                        style={{
                          background: `linear-gradient(135deg, ${rival.carColor}40, #0B0D11)`,
                        }}
                      >
                        {rival.nickname.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>Tier {rival.tier} · {rival.title}</span>
                        {defeated && <span className="text-emerald-400 font-semibold">Defeated</span>}
                      </div>
                      <h2 className="font-display text-2xl font-bold text-white truncate">
                        {rival.name} <span className="text-amber-400">"{rival.nickname}"</span>
                      </h2>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {car?.brand} {car?.name} · {district?.name}
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-4 space-y-2">
                    <p className="text-xs text-slate-300 leading-relaxed">{rival.bio}</p>
                    <p className="text-xs italic text-slate-400">"{rival.quote}"</p>
                  </div>
                </div>

                <div className="px-5 py-3.5 bg-[#0E1118] border-t border-white/8 flex items-center justify-between gap-3">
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
                        laps: 3,
                        difficulty: rival.tier >= 5 ? 'King' : rival.tier >= 3 ? 'Elite' : 'Pro',
                        rivalId: rival.id,
                      });
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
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
        </div>
      </section>

      {/* Section 2: Career Mode Progression Ladder */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-bold text-white tracking-wide">Career Ladder</h2>
          <span className="text-xs text-slate-400 font-mono-tabular">
            {save.completedCareerEvents.length} / {CAREER_EVENTS.length} Events Cleared
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {CAREER_EVENTS.map((ev) => {
            const done = save.completedCareerEvents.includes(ev.id);
            const locked = save.reputation < ev.requiredRep;
            const env = ENVIRONMENTS.find((e) => e.id === ev.environmentId);

            return (
              <div
                key={ev.id}
                className="p-4 rounded-2xl bg-[#0F131C]/74 backdrop-blur-xl border border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span>Chapter {ev.chapter}</span>
                    <span>·</span>
                    <span>{env?.name}</span>
                    <span>·</span>
                    <span>{ev.difficulty}</span>
                    {done && (
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                        · <CheckCircle2 className="w-3.5 h-3.5" /> Cleared
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">{ev.title}</h3>
                  <p className="text-xs text-slate-400">{ev.description}</p>
                  <div className="text-xs font-mono-tabular pt-1">
                    <span className="text-emerald-400">${ev.rewardCash.toLocaleString()}</span>
                    <span className="text-slate-500 mx-1.5">·</span>
                    <span className="text-amber-400">+{ev.rewardRep} REP</span>
                  </div>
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
                  className={`px-4 py-2.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    locked
                      ? 'bg-white/5 text-slate-500 cursor-not-allowed'
                      : done
                        ? 'bg-[#1D2432] hover:bg-[#262F40] text-white border border-white/15'
                        : 'bg-amber-500 hover:bg-amber-400 text-black'
                  }`}
                >
                  {locked ? `Need ${ev.requiredRep} REP` : done ? 'Replay' : 'Race Event'}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
