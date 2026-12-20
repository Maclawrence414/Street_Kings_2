import { Check, Lock, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  AVATAR_CATEGORIES,
  AvatarDefinition,
  AVATARS,
  getAvatarById,
  getAvatarRarityColor,
  getAvatarUnlockProgress,
} from '../data/avatars';
import { AvatarCategory, MultiplayerStats, PlayerSaveData } from '../types/game';
import { AvatarPortrait } from './AvatarPortrait';

interface AvatarSelectorProps {
  save: PlayerSaveData;
  mpStats?: MultiplayerStats | null;
  achievements?: string[];
  onSelectAvatar: (avatarId: string) => void;
}

export function AvatarSelector({
  save,
  mpStats,
  achievements = [],
  onSelectAvatar,
}: AvatarSelectorProps) {
  const currentId = save.avatarId || AVATARS[0].id;
  const [category, setCategory] = useState<'All' | AvatarCategory>('All');
  const [onlyUnlocked, setOnlyUnlocked] = useState(false);
  const [search, setSearch] = useState('');
  const [previewId, setPreviewId] = useState<string>(currentId);

  const enriched = useMemo(() => {
    return AVATARS.map((av) => ({
      avatar: av,
      unlockState: getAvatarUnlockProgress(av, save, mpStats, achievements),
    }));
  }, [save, mpStats, achievements]);

  const unlockedTotal = useMemo(
    () => enriched.filter((item) => item.unlockState.unlocked).length,
    [enriched]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ avatar, unlockState }) => {
      if (category !== 'All' && avatar.category !== category) return false;
      if (onlyUnlocked && !unlockState.unlocked) return false;
      if (q) {
        return (
          avatar.name.toLowerCase().includes(q) ||
          avatar.category.toLowerCase().includes(q) ||
          avatar.styleTag.toLowerCase().includes(q) ||
          avatar.rarity.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [enriched, category, onlyUnlocked, search]);

  const previewAvatar: AvatarDefinition = getAvatarById(previewId);
  const previewUnlock = getAvatarUnlockProgress(previewAvatar, save, mpStats, achievements);
  const isEquipped = previewAvatar.id === currentId;
  const rarityColor = getAvatarRarityColor(previewAvatar.rarity);
  const pct = previewUnlock.target > 0
    ? Math.min(100, Math.round((previewUnlock.current / previewUnlock.target) * 100))
    : 100;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Large Live Preview Stage */}
      <div className="lg:col-span-4 space-y-4">
        <div className="rounded-2xl bg-[#11151F]/92 backdrop-blur-md border border-white/12 p-6 space-y-5 lg:sticky lg:top-24">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold text-slate-200">Avatar Preview</span>
            <span className="font-mono-tabular">
              {unlockedTotal} / {AVATARS.length} Unlocked
            </span>
          </div>

          <div className="flex flex-col items-center text-center gap-4">
            <AvatarPortrait
              avatar={previewAvatar}
              size={188}
              rounded="2xl"
              locked={!previewUnlock.unlocked}
              showFrame
            />

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: rarityColor }}>
                {previewAvatar.rarity} · {previewAvatar.styleTag}
              </div>
              <h3 className="font-display text-3xl font-extrabold text-white tracking-wide">
                {previewAvatar.name}
              </h3>
              <div className="text-xs text-slate-400">{previewAvatar.category}</div>
              <p className="text-xs text-slate-300 max-w-xs leading-relaxed pt-1">
                {previewAvatar.tagline}
              </p>
            </div>
          </div>

          {/* Unlock Requirement & Progress */}
          <div className="rounded-xl bg-[#0B0D11] border border-white/10 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Unlock Requirement</span>
              <span className={previewUnlock.unlocked ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {previewUnlock.unlocked ? 'Unlocked' : previewAvatar.unlock.label}
              </span>
            </div>
            {!previewUnlock.unlocked && (
              <>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-400 text-right">
                  {previewUnlock.progressText}
                </div>
              </>
            )}
          </div>

          {/* Action Button */}
          {previewUnlock.unlocked ? (
            <button
              type="button"
              disabled={isEquipped}
              onClick={() => {
                soundEngine.playUiClick(780);
                onSelectAvatar(previewAvatar.id);
              }}
              className={`w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isEquipped
                  ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 cursor-default'
                  : 'bg-amber-500 hover:bg-amber-400 text-black'
              }`}
            >
              {isEquipped ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Equipped Avatar</span>
                </>
              ) : (
                <span>Select Avatar</span>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="w-full py-3 rounded-xl bg-white/5 border border-white/10 text-slate-400 font-bold text-sm flex items-center justify-center gap-2 cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Lock className="w-4 h-4" />
              <span>Locked</span>
            </button>
          )}
        </div>
      </div>

      {/* Right: Filter Bar + 108 Avatar Grid */}
      <div className="lg:col-span-8 space-y-4">
        <div className="rounded-2xl bg-[#11151F]/90 border border-white/12 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search 108 avatars by name, style, or rarity..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0B0D11] border border-white/12 text-xs text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={onlyUnlocked}
                onChange={(e) => setOnlyUnlocked(e.target.checked)}
                className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
              />
              <span>Unlocked only</span>
            </label>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['All', ...AVATAR_CATEGORIES] as const).map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick(650);
                    setCategory(cat);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-amber-500 text-black'
                      : 'bg-[#0B0D11] text-slate-300 hover:text-white border border-white/10'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-3 max-h-[600px] overflow-y-auto pr-1">
          {filtered.map(({ avatar, unlockState }) => {
            const selected = avatar.id === previewAvatar.id;
            const equipped = avatar.id === currentId;
            const rc = getAvatarRarityColor(avatar.rarity);
            return (
              <button
                key={avatar.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick(680);
                  setPreviewId(avatar.id);
                }}
                className={`group rounded-xl p-2 flex flex-col items-center gap-2 text-center transition-all cursor-pointer border ${
                  selected
                    ? 'bg-amber-500/14 border-amber-500/70'
                    : equipped
                      ? 'bg-emerald-500/10 border-emerald-500/45'
                      : 'bg-[#11151F]/80 border-white/10 hover:border-white/25'
                }`}
              >
                <div className="relative">
                  <AvatarPortrait
                    avatar={avatar}
                    size={72}
                    rounded="xl"
                    locked={!unlockState.unlocked}
                    showFrame
                  />
                  {!unlockState.unlocked && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-7 h-7 rounded-full bg-black/70 flex items-center justify-center border border-white/20">
                        <Lock className="w-3.5 h-3.5 text-slate-200" />
                      </div>
                    </div>
                  )}
                  {equipped && (
                    <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                  )}
                </div>

                <div className="w-full min-w-0">
                  <div className="text-[11px] font-bold text-white truncate">{avatar.name}</div>
                  <div className="text-[10px] font-semibold truncate" style={{ color: rc }}>
                    {avatar.rarity}
                  </div>
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full py-12 text-center text-xs text-slate-400">
              No avatars match your current filter.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
