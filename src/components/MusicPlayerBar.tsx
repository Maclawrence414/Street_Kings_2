import {
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MouseEvent, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { musicPlayer } from '../audio/musicPlayer';
import { soundEngine } from '../audio/soundEngine';
import { SECTION_LABELS } from '../data/soundtrack';
import { GameSettings, MusicCategory, MusicRepeatMode } from '../types/game';

interface MusicPlayerBarProps {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  variant?: 'header' | 'compact';
}

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function MusicPlayerBar({ settings, onUpdateSettings, variant = 'header' }: MusicPlayerBarProps) {
  const snap = useSyncExternalStore(musicPlayer.subscribe, musicPlayer.getSnapshot);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open || variant !== 'header') return;

    const handlePointerDown = (e: globalThis.MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, variant]);

  const patchSettings = (patch: Partial<GameSettings>) => {
    const next = { ...settings, ...patch };
    soundEngine.setVolumes(next.masterVolume, next.sfxVolume, next.musicVolume);
    musicPlayer.syncFromSettings(next);
    onUpdateSettings(next);
  };

  const handleCategory = (cat: MusicCategory) => {
    soundEngine.playUiClick(680);
    patchSettings({ musicCategory: cat });
  };

  const handleTogglePlay = () => {
    soundEngine.playUiClick(720);
    if (!settings.musicEnabled) {
      patchSettings({ musicEnabled: true });
      musicPlayer.play();
    } else {
      musicPlayer.togglePlay();
    }
  };

  const handleToggleShuffle = () => {
    soundEngine.playUiClick(660);
    patchSettings({ musicShuffle: !settings.musicShuffle });
  };

  const handleCycleRepeat = () => {
    soundEngine.playUiClick(660);
    const order: MusicRepeatMode[] = ['all', 'one', 'off'];
    const nextMode = order[(order.indexOf(settings.musicRepeat) + 1) % order.length];
    patchSettings({ musicRepeat: nextMode });
  };

  const handleSeek = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    musicPlayer.seekTo(ratio * snap.durationSec);
  };

  const isAudiblyPlaying = snap.isPlaying && settings.musicEnabled && settings.musicVolume > 0;
  const categoryLabel = snap.currentTrack.category === 'pop' ? 'Pop' : 'Rock';

  if (variant === 'compact') {
    return (
      <div className="bg-[#0B0D11] border border-white/10 rounded-xl p-4 space-y-3 text-left">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">{snap.currentTrack.title}</div>
            <div className="text-[11px] text-slate-400 truncate">
              {categoryLabel} · {snap.currentTrack.subgenre} · {snap.currentTrack.bpm} BPM
            </div>
          </div>
          <div className="flex items-center gap-1 p-0.5 bg-[#131720] border border-white/10 rounded-lg shrink-0">
            {(['all', 'pop', 'rock'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategory(cat)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  settings.musicCategory === cat
                    ? 'bg-amber-500 text-black'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <div
            role="slider"
            tabIndex={0}
            aria-label="Track playback progress"
            aria-valuemin={0}
            aria-valuemax={Math.round(snap.durationSec)}
            aria-valuenow={Math.round(snap.currentTimeSec)}
            onClick={handleSeek}
            className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden cursor-pointer group"
          >
            <div
              className="h-full bg-amber-500 group-hover:bg-amber-400 transition-[width] duration-150"
              style={{ width: `${snap.progressPct}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] font-mono-tabular text-slate-400">
            <span>{formatClock(snap.currentTimeSec)}</span>
            <span>{formatClock(snap.durationSec)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleToggleShuffle}
              aria-label="Toggle shuffle"
              title="Shuffle"
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                settings.musicShuffle ? 'text-amber-400 bg-amber-500/15' : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick(650);
                musicPlayer.previousTrack();
              }}
              aria-label="Previous track"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/8 cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={snap.isPlaying ? 'Pause music' : 'Play music'}
              className="p-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black cursor-pointer transition-colors"
            >
              {snap.isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick(700);
                musicPlayer.nextTrack(true);
              }}
              aria-label="Next track"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/8 cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleCycleRepeat}
              aria-label={`Repeat mode: ${settings.musicRepeat}`}
              title={`Repeat: ${settings.musicRepeat}`}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                settings.musicRepeat !== 'off'
                  ? 'text-amber-400 bg-amber-500/15'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {settings.musicRepeat === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex items-center gap-2 min-w-[105px]">
            <button
              type="button"
              onClick={() => patchSettings({ musicEnabled: !settings.musicEnabled })}
              aria-label={settings.musicEnabled ? 'Mute background music' : 'Enable background music'}
              className="text-slate-300 hover:text-white cursor-pointer"
            >
              {settings.musicEnabled && settings.musicVolume > 0 ? (
                <Volume2 className="w-4 h-4 text-amber-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicEnabled ? settings.musicVolume : 0}
              aria-label="Music volume"
              onChange={(e) => {
                const vol = parseFloat(e.target.value);
                patchSettings({ musicVolume: vol, musicEnabled: vol > 0 });
              }}
              className="w-20 accent-amber-500 cursor-pointer"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      {/* Compact Header Control */}
      <div className="h-9 inline-flex items-center bg-[#161B26]/75 border border-white/15 rounded-lg overflow-hidden transition-colors hover:border-white/25">
        <button
          type="button"
          onClick={() => {
            soundEngine.playUiClick(660);
            setOpen((v) => !v);
          }}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={`Music player: ${snap.currentTrack.title}`}
          title={`${snap.currentTrack.title} · ${categoryLabel}`}
          className="h-full inline-flex items-center gap-2 px-2.5 text-xs font-medium text-slate-200 hover:text-white hover:bg-white/6 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-inset"
        >
          <Music2
            className={`w-3.5 h-3.5 shrink-0 transition-colors ${
              isAudiblyPlaying ? 'text-amber-400' : 'text-slate-400'
            }`}
          />
          <span className="hidden xl:inline max-w-[108px] truncate text-[11px] font-medium">
            {snap.currentTrack.title}
          </span>
        </button>

        <div className="w-px h-4 bg-white/12 shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label={snap.isPlaying ? 'Pause music' : 'Play music'}
          title={snap.isPlaying ? 'Pause' : 'Play'}
          className="h-full px-2.5 inline-flex items-center justify-center text-slate-200 hover:text-amber-400 hover:bg-white/6 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-inset"
        >
          {isAudiblyPlaying ? (
            <Pause className="w-3 h-3 fill-current" />
          ) : (
            <Play className="w-3 h-3 fill-current" />
          )}
        </button>
      </div>

      {/* Discreet Dropdown Popover */}
      {open && (
        <div
          role="dialog"
          aria-label="Music controls"
          className="absolute right-0 top-full mt-2 w-[288px] sm:w-[304px] bg-[#11151E]/95 backdrop-blur-xl border border-white/14 rounded-xl shadow-[0_18px_48px_rgba(0,0,0,0.65)] p-4 space-y-3.5 animate-fade-in z-50"
        >
          {/* Current Track */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">{snap.currentTrack.title}</div>
              <div className="text-[11px] text-slate-400 truncate">
                {categoryLabel} · {snap.currentTrack.subgenre} · {SECTION_LABELS[snap.section]}
              </div>
            </div>
            <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0 pt-0.5">
              {snap.currentTrack.bpm} BPM
            </span>
          </div>

          {/* Subtle Playback Progress */}
          <div className="space-y-1">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Track playback progress"
              aria-valuemin={0}
              aria-valuemax={Math.round(snap.durationSec)}
              aria-valuenow={Math.round(snap.currentTimeSec)}
              onClick={handleSeek}
              className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden cursor-pointer group"
            >
              <div
                className="h-full bg-amber-500 group-hover:bg-amber-400 transition-[width] duration-150"
                style={{ width: `${snap.progressPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono-tabular text-slate-400">
              <span>{formatClock(snap.currentTimeSec)}</span>
              <span>{formatClock(snap.durationSec)}</span>
            </div>
          </div>

          {/* Transport Controls */}
          <div className="flex items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleShuffle}
              aria-label="Toggle shuffle"
              title={settings.musicShuffle ? 'Shuffle: On' : 'Shuffle: Off'}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                settings.musicShuffle
                  ? 'text-amber-400 bg-amber-500/14'
                  : 'text-slate-400 hover:text-white hover:bg-white/6'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick(650);
                musicPlayer.previousTrack();
              }}
              aria-label="Previous track"
              title="Previous track"
              className="p-2 rounded-lg text-slate-200 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isAudiblyPlaying ? 'Pause music' : 'Play music'}
              className="w-9 h-9 rounded-lg bg-amber-500 hover:bg-amber-400 text-black flex items-center justify-center transition-colors cursor-pointer"
            >
              {isAudiblyPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick(700);
                musicPlayer.nextTrack(true);
              }}
              aria-label="Next track"
              title="Next track"
              className="p-2 rounded-lg text-slate-200 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleCycleRepeat}
              aria-label={`Repeat mode: ${settings.musicRepeat}`}
              title={`Repeat: ${settings.musicRepeat === 'all' ? 'All Tracks' : settings.musicRepeat === 'one' ? 'Current Track' : 'Off'}`}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                settings.musicRepeat !== 'off'
                  ? 'text-amber-400 bg-amber-500/14'
                  : 'text-slate-400 hover:text-white hover:bg-white/6'
              }`}
            >
              {settings.musicRepeat === 'one' ? (
                <Repeat1 className="w-3.5 h-3.5" />
              ) : (
                <Repeat className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {/* Pop / Rock Category Selector */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0D11] border border-white/10 rounded-lg">
            {(
              [
                ['all', 'All'],
                ['pop', 'Pop'],
                ['rock', 'Rock'],
              ] as const
            ).map(([cat, label]) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategory(cat)}
                className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  settings.musicCategory === cat
                    ? 'bg-amber-500 text-black'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Compact Volume Control */}
          <div className="flex items-center gap-2.5 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => patchSettings({ musicEnabled: !settings.musicEnabled })}
              aria-label={settings.musicEnabled ? 'Mute background music' : 'Unmute background music'}
              className="p-1 rounded text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              {settings.musicEnabled && settings.musicVolume > 0 ? (
                <Volume2 className="w-4 h-4 text-amber-400" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-500" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicEnabled ? settings.musicVolume : 0}
              aria-label="Music volume"
              onChange={(e) => {
                const vol = parseFloat(e.target.value);
                patchSettings({ musicVolume: vol, musicEnabled: vol > 0 });
              }}
              className="flex-1 accent-amber-500 cursor-pointer"
            />
            <span className="w-8 text-right text-[11px] font-mono-tabular text-slate-400">
              {settings.musicEnabled ? Math.round(settings.musicVolume * 100) : 0}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
