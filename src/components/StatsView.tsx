import { Award, Car, Edit3, Shield, Trophy } from 'lucide-react';
import { getAvatarById, getAvatarRarityColor } from '../data/avatars';
import { CARS, createDefaultCustomization } from '../data/cars';
import { CAREER_EVENTS, CHAMPIONSHIPS, RIVALS } from '../data/rivals';
import { ENVIRONMENTS } from '../data/environments';
import { MultiplayerStats, PlayerSaveData } from '../types/game';
import { formatCooldownRemaining, getNicknameCooldownRemainingMs } from '../utils/nickname';
import { xpForNextLevel } from '../utils/storage';
import { AvatarPortrait } from './AvatarPortrait';
import { CarPreviewCanvas } from './CarPreviewCanvas';

interface StatsViewProps {
  save: PlayerSaveData;
  nickname?: string;
  lastNicknameChangeAt?: number;
  mpStats?: MultiplayerStats | null;
  achievements?: string[];
  onEditNickname?: () => void;
  onChooseAvatar?: () => void;
}

function formatLap(sec: number | undefined): string {
  if (!sec) return '--:--.--';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
}

export function StatsView({
  save,
  nickname,
  lastNicknameChangeAt,
  mpStats,
  achievements = [],
  onEditNickname,
  onChooseAvatar,
}: StatsViewProps) {
  const displayName = nickname || save.nickname || 'Street Racer';
  const avatar = getAvatarById(save.avatarId);
  const rarityColor = getAvatarRarityColor(avatar.rarity);
  const activeCar = CARS.find((c) => c.id === save.activeCarId) || CARS[0];
  const carCustom = save.ownedCars[activeCar.id]?.customization || createDefaultCustomization(activeCar);
  const rankTitle = mpStats?.rankTitle || (save.reputation >= 2500 ? 'Street King' : save.reputation >= 1200 ? 'District Pro' : 'Underground Rookie');
  const totalWins = save.stats.racesWon + (mpStats?.wins ?? 0);
  const totalRaces = save.stats.racesPlayed + (mpStats?.racesPlayed ?? 0);
  const winRate = totalRaces > 0 ? Math.round((totalWins / totalRaces) * 100) : 0;
  const totalChampionships = save.wonChampionships.length + (mpStats?.championshipsWon ?? 0);
  const nextXp = xpForNextLevel(save.level);
  const xpPct = Math.min(100, Math.round((save.xp / nextXp) * 100));
  const careerPct = Math.min(100, Math.round((save.completedCareerEvents.length / Math.max(1, CAREER_EVENTS.length)) * 100));
  const cooldownMs = getNicknameCooldownRemainingMs(lastNicknameChangeAt ?? save.lastNicknameChangeAt);

  return (
    <div className="space-y-8">
      {/* Hero Profile Banner */}
      <section className="rounded-2xl bg-[#11151F]/88 backdrop-blur-xl border border-white/12 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left">
          <div className="flex flex-col items-center gap-2.5 shrink-0">
            <AvatarPortrait avatar={avatar} size={116} rounded="2xl" showFrame />
            {onChooseAvatar && (
              <button
                type="button"
                onClick={onChooseAvatar}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 hover:underline cursor-pointer whitespace-nowrap"
              >
                Change Avatar
              </button>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: rarityColor }}>
              {avatar.rarity} · {avatar.name} · {rankTitle}
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
              <h1 className="font-display text-4xl font-extrabold text-white tracking-wide truncate">
                {displayName}
              </h1>
              {onEditNickname && (
                <button
                  type="button"
                  onClick={onEditNickname}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#19202E] hover:bg-[#232C3E] border border-white/12 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                  <span>{cooldownMs > 0 ? `Change (${formatCooldownRemaining(cooldownMs)})` : 'Change Nickname'}</span>
                </button>
              )}
            </div>

            <p className="text-xs text-slate-300 font-mono-tabular">
              Level {save.level} · {save.reputation.toLocaleString()} REP · {mpStats?.rankedPoints ?? 1000} Online PTS
            </p>

            {/* Level XP & Career Progression */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 max-w-lg mx-auto sm:mx-0">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Driver Level XP</span>
                  <span className="font-mono-tabular text-slate-200">
                    {save.xp.toLocaleString()} / {nextXp.toLocaleString()}
                  </span>
                </div>
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-amber-500 transition-all duration-300" style={{ width: `${xpPct}%` }} />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Career Progress</span>
                  <span className="font-mono-tabular text-emerald-400">
                    {save.completedCareerEvents.length} / {CAREER_EVENTS.length} ({careerPct}%)
                  </span>
                </div>
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-400 transition-all duration-300" style={{ width: `${careerPct}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Favorite / Active Car Card */}
        <div className="lg:col-span-5 h-40 rounded-xl bg-[#090B10] border border-white/10 relative overflow-hidden">
          <CarPreviewCanvas
            car={activeCar}
            customization={carCustom}
            viewMode="side"
            headlightsOn
            scale={1.85}
            className="w-full h-full"
          />
          <div className="absolute top-2.5 left-3.5 flex items-center gap-1.5 text-xs font-bold text-white">
            <Car className="w-3.5 h-3.5 text-amber-400" />
            <span>Favorite Vehicle</span>
          </div>
          <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between text-xs">
            <span className="font-display text-lg font-bold text-white">
              {activeCar.brand} {activeCar.name}
            </span>
            <span className="font-mono-tabular text-[11px] text-amber-400">{activeCar.category}</span>
          </div>
        </div>
      </section>

      {/* Core Racing Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Races', value: totalRaces.toLocaleString() },
          { label: 'Total Wins', value: `${totalWins} (${winRate}%)` },
          { label: 'Championships Won', value: totalChampionships.toString() },
          { label: 'Reputation', value: `${save.reputation.toLocaleString()} REP` },
          { label: 'Rivals Defeated', value: `${save.defeatedRivals.length} / ${RIVALS.length}` },
          { label: 'Peak Speed', value: `${save.stats.highestSpeedKmh} km/h` },
          { label: 'Total Drift Score', value: save.stats.totalDriftPoints.toLocaleString() },
          { label: 'Owned Vehicles', value: `${Object.keys(save.ownedCars).length} / ${CARS.length}` },
        ].map((item) => (
          <div key={item.label} className="bg-[#0F131C]/74 backdrop-blur-xl border border-white/12 rounded-2xl p-4 space-y-1">
            <div className="text-xs text-slate-400">{item.label}</div>
            <div className="font-display text-2xl font-bold text-white font-mono-tabular">{item.value}</div>
          </div>
        ))}
      </div>

      {/* Achievements & Honors */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Award className="w-5 h-5 text-amber-400" />
          <h2 className="font-display text-2xl font-bold text-white">Achievements & Honors</h2>
        </div>
        {achievements.length > 0 || save.defeatedRivals.length > 0 || save.wonChampionships.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {achievements.map((ach) => (
              <div
                key={ach}
                className="p-4 rounded-xl bg-[#11151F]/85 border border-amber-500/35 flex items-center gap-3"
              >
                <Shield className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-white">{ach.replace(/^MP_/, '').replace(/_/g, ' ')}</div>
                  <div className="text-[11px] text-amber-400/90">Verified Online Honor</div>
                </div>
              </div>
            ))}
            {save.defeatedRivals.length > 0 && (
              <div className="p-4 rounded-xl bg-[#11151F]/85 border border-emerald-500/35 flex items-center gap-3">
                <Award className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-white">Rival Hunter</div>
                  <div className="text-[11px] text-slate-400">
                    Defeated {save.defeatedRivals.length} Street Rivals
                  </div>
                </div>
              </div>
            )}
            {save.stats.totalDriftPoints >= 5000 && (
              <div className="p-4 rounded-xl bg-[#11151F]/85 border border-sky-500/35 flex items-center gap-3">
                <Award className="w-5 h-5 text-sky-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-white">Sideways Specialist</div>
                  <div className="text-[11px] text-slate-400">
                    {save.stats.totalDriftPoints.toLocaleString()} Lifetime Drift Points
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl bg-[#0F131C]/74 border border-white/10 p-5 text-xs text-slate-400">
            Win races, beat district rivals, and finish online matches to unlock racing honors and rare avatars.
          </div>
        )}
      </section>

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
