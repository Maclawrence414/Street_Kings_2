import { Trophy } from 'lucide-react';
import { ENVIRONMENTS } from '../data/environments';
import { CHAMPIONSHIPS, RIVALS } from '../data/rivals';
import { PlayerSaveData } from '../types/game';

interface StatsViewProps {
  save: PlayerSaveData;
}

function formatLap(sec: number | undefined): string {
  if (!sec) return '--:--.--';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

export function StatsView({ save }: StatsViewProps) {
  const winRate =
    save.stats.racesPlayed > 0 ? Math.round((save.stats.racesWon / save.stats.racesPlayed) * 100) : 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl font-extrabold text-white tracking-wide">Driver Profile & Records</h1>
        <p className="text-xs text-slate-400">Lifetime telemetry, championship trophies, and district lap benchmarks</p>
      </div>

      {/* Career Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Races Entered', value: save.stats.racesPlayed.toLocaleString() },
          { label: 'Victories', value: `${save.stats.racesWon} (${winRate}%)` },
          { label: 'Rivals Defeated', value: `${save.defeatedRivals.length} / ${RIVALS.length}` },
          { label: 'Peak Speed', value: `${save.stats.highestSpeedKmh} km/h` },
          { label: 'Total Drift Score', value: save.stats.totalDriftPoints.toLocaleString() },
          { label: 'Traffic Near Misses', value: save.stats.nearMisses.toLocaleString() },
          { label: 'Total Cash Earned', value: `$${save.stats.totalCashEarned.toLocaleString()}` },
          { label: 'Owned Vehicles', value: `${Object.keys(save.ownedCars).length} / 10` },
        ].map((item) => (
          <div key={item.label} className="bg-[#0F131C]/74 backdrop-blur-xl border border-white/12 rounded-2xl p-4 space-y-1">
            <div className="text-xs text-slate-400">{item.label}</div>
            <div className="font-display text-2xl font-bold text-white font-mono-tabular">{item.value}</div>
          </div>
        ))}
      </div>

      {/* Championship Trophies */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold text-white">Championship Trophies</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CHAMPIONSHIPS.map((champ) => {
            const won = save.wonChampionships.includes(champ.id);
            return (
              <div
                key={champ.id}
                className={`p-5 rounded-2xl border backdrop-blur-xl flex items-center gap-4 ${
                  won ? 'bg-[#19202E]/88 border-amber-500/60' : 'bg-[#0F131C]/74 border-white/12 opacity-70'
                }`}
              >
                <Trophy className={`w-9 h-9 shrink-0 ${won ? 'text-amber-400' : 'text-slate-600'}`} />
                <div>
                  <div className="text-xs text-slate-400">{champ.tier} Series</div>
                  <div className="font-display text-xl font-bold text-white">{champ.trophyName}</div>
                  <div className={`text-xs mt-0.5 ${won ? 'text-emerald-400 font-semibold' : 'text-slate-500'}`}>
                    {won ? 'Awarded' : 'Not yet won'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* District Lap & Drift Records */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold text-white">District Records</h2>
        <div className="bg-[#0F131C]/74 backdrop-blur-xl border border-white/12 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E1118] text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-3 px-4 font-semibold">District</th>
                  <th className="py-3 px-4 font-semibold">Surface</th>
                  <th className="py-3 px-4 font-semibold">Best Lap</th>
                  <th className="py-3 px-4 font-semibold">Best Drift</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {ENVIRONMENTS.map((env) => (
                  <tr key={env.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4 font-semibold text-white">{env.name}</td>
                    <td className="py-3 px-4 text-slate-400 capitalize">{env.roadCondition.replace('_', ' ')}</td>
                    <td className="py-3 px-4 font-mono-tabular text-amber-400">{formatLap(save.bestLapTimes[env.id])}</td>
                    <td className="py-3 px-4 font-mono-tabular text-emerald-400">
                      {(save.bestDriftScores[env.id] ?? 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
