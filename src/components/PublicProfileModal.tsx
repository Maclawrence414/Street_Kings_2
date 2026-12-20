import { Award, Car, Swords, Trophy, UserPlus, X } from 'lucide-react';
import { useMemo } from 'react';
import { CARS, createDefaultCustomization } from '../data/cars';
import { createDefaultDriverCustomization, DRIVER_BUILDS } from '../data/characters';
import { PublicProfileData } from '../types/game';
import { CarPreviewCanvas } from './CarPreviewCanvas';
import { CharacterPreviewCanvas } from './CharacterPreviewCanvas';

interface PublicProfileModalProps {
  profile: PublicProfileData;
  currentUid?: string;
  isFriend?: boolean;
  onAddFriend?: (profile: PublicProfileData) => void;
  onChallenge?: (profile: PublicProfileData) => void;
  onClose: () => void;
}

export function PublicProfileModal({
  profile,
  currentUid,
  isFriend = false,
  onAddFriend,
  onChallenge,
  onClose,
}: PublicProfileModalProps) {
  const car = useMemo(() => CARS.find((c) => c.id === profile.activeCarId) || CARS[0], [profile.activeCarId]);
  const carCustom = useMemo(
    () => profile.carCustom || createDefaultCustomization(car),
    [profile.carCustom, car]
  );
  const driverBuild = useMemo(
    () => DRIVER_BUILDS.find((d) => d.id === profile.activeDriverId) || DRIVER_BUILDS[0],
    [profile.activeDriverId]
  );
  const driverCustom = useMemo(
    () => profile.driverCustomization || createDefaultDriverCustomization(driverBuild.id),
    [profile.driverCustomization, driverBuild.id]
  );

  const winRate =
    profile.totalRaces > 0 ? Math.round((profile.wins / profile.totalRaces) * 100) : 0;
  const isSelf = currentUid === profile.uid;

  return (
    <div className="fixed inset-0 z-50 bg-[#090B10]/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-[#121620] border border-white/12 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.8)] overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.username}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover border border-amber-500/50"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center font-display font-bold text-amber-400">
                {profile.username.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-2xl font-extrabold text-white truncate">{profile.username}</h2>
                <span
                  className={`w-2 h-2 rounded-full ${profile.isOnline ? 'bg-emerald-400' : 'bg-slate-500'}`}
                  title={profile.isOnline ? 'Online' : 'Offline'}
                />
              </div>
              <p className="text-xs text-amber-400 font-semibold">
                {profile.rankTitle} · {profile.racingPoints.toLocaleString()} PTS · LVL {profile.level ?? 1}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Profile"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Visual Character + Vehicle Showcase */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-4 h-44 rounded-xl bg-[#090B10] border border-white/10 relative overflow-hidden">
              <CharacterPreviewCanvas
                customization={driverCustom}
                physique={driverBuild.physique}
                autoSpin
                className="w-full h-full"
              />
              <div className="absolute bottom-2 left-3 text-[11px] font-semibold text-slate-200">
                {driverBuild.name}
              </div>
            </div>

            <div className="sm:col-span-8 h-44 rounded-xl bg-[#090B10] border border-white/10 relative overflow-hidden">
              <CarPreviewCanvas
                car={car}
                customization={carCustom}
                viewMode="side"
                headlightsOn
                scale={1.8}
                className="w-full h-full"
              />
              <div className="absolute top-2.5 left-3 flex items-center gap-1.5 text-xs font-bold text-white">
                <Car className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  {car.brand} {car.name}
                </span>
              </div>
              <div className="absolute bottom-2.5 left-3 text-[11px] text-slate-400">
                Favorite Ride: {profile.favoriteVehicle || `${car.brand} ${car.name}`}
              </div>
            </div>
          </div>

          {/* Core Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-[#0B0D11] p-4 rounded-xl border border-white/10 text-center">
            <div>
              <div className="text-[11px] text-slate-400">Wins</div>
              <div className="font-mono-tabular font-bold text-lg text-emerald-400">{profile.wins}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Losses</div>
              <div className="font-mono-tabular font-bold text-lg text-slate-200">{profile.losses}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Races</div>
              <div className="font-mono-tabular font-bold text-lg text-white">{profile.totalRaces}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Win Rate</div>
              <div className="font-mono-tabular font-bold text-lg text-amber-400">{winRate}%</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Titles</div>
              <div className="font-mono-tabular font-bold text-lg text-white flex items-center justify-center gap-1">
                <Trophy className="w-4 h-4 text-amber-400" />
                {profile.championshipsWon}
              </div>
            </div>
          </div>

          {/* Achievements */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-400" />
              <span>Verified Honors</span>
            </div>
            {profile.achievements && profile.achievements.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {profile.achievements.map((ach) => (
                  <span
                    key={ach}
                    className="px-2.5 py-1 rounded-md bg-amber-500/12 border border-amber-500/35 text-[11px] font-mono-tabular text-amber-300"
                  >
                    {ach.replace(/^MP_/, '').replace(/_/g, ' ')}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No online achievements unlocked yet.</p>
            )}
          </div>

          {/* Social Actions */}
          {!isSelf && (
            <div className="flex flex-wrap gap-3 pt-2 border-t border-white/10">
              {!isFriend && onAddFriend && (
                <button
                  type="button"
                  onClick={() => onAddFriend(profile)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#1A202C] hover:bg-[#232B3A] border border-white/12 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-amber-400" />
                  <span>Add Friend</span>
                </button>
              )}
              {onChallenge && (
                <button
                  type="button"
                  onClick={() => onChallenge(profile)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  <span>Challenge to 1v1 Race</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
