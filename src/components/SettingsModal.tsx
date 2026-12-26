import { X } from 'lucide-react';
import { useState } from 'react';
import { musicPlayer } from '../audio/musicPlayer';
import { soundEngine } from '../audio/soundEngine';
import { GameSettings, GraphicsQuality, MusicCategory, MusicRepeatMode } from '../types/game';
import { detectDevice, getDeviceLabel } from '../utils/deviceDetection';
import { detectHardwareCapabilities } from '../utils/performance';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onResetSave: () => void;
  onStartTutorial?: (practiceMode: boolean) => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onUpdateSettings,
  onResetSave,
  onStartTutorial,
  onClose,
}: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [deviceInfo] = useState(() => detectDevice());
  const [hwCaps] = useState(() => detectHardwareCapabilities());

  const update = (patch: Partial<GameSettings>) => {
    const next = { ...settings, ...patch };
    soundEngine.setVolumes(next.masterVolume, next.sfxVolume, next.musicVolume);
    musicPlayer.syncFromSettings(next);
    onUpdateSettings(next);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0D11]/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-md bg-[#131720] border border-white/10 rounded-xl p-6 space-y-5 my-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-white">Game Settings</h2>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close Settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Audio Volume Sliders */}
        <div className="space-y-3">
          {(
            [
              ['Master Volume', 'masterVolume'],
              ['Sound Effects Volume', 'sfxVolume'],
              ['Music Volume', 'musicVolume'],
            ] as const
          ).map(([label, key]) => (
            <div key={key} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">{label}</span>
                <span className="font-mono-tabular text-amber-400">{Math.round(settings[key] * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings[key]}
                onChange={(e) => update({ [key]: parseFloat(e.target.value) })}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>
          ))}
        </div>

        {/* Soundtrack & Music Preferences */}
        <div className="space-y-3 pt-2 border-t border-white/10 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-300">Background Music</span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                update({ musicEnabled: !settings.musicEnabled });
              }}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                settings.musicEnabled ? 'bg-amber-500 text-black' : 'bg-[#0E1118] text-slate-400 border border-white/10'
              }`}
            >
              {settings.musicEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div>
            <div className="text-slate-300 mb-1.5">Preferred Music Category</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['all', 'All (Pop & Rock)'],
                  ['pop', 'Pop'],
                  ['rock', 'Rock'],
                ] as [MusicCategory, string][]
              ).map(([cat, label]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    update({ musicCategory: cat });
                  }}
                  className={`py-2 px-2 rounded-md font-semibold border cursor-pointer whitespace-nowrap ${
                    settings.musicCategory === cat
                      ? 'bg-amber-500 text-black border-amber-500'
                      : 'bg-[#0E1118] text-slate-300 border-white/10 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-300">Random Track Selection (Shuffle)</span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                update({ musicShuffle: !settings.musicShuffle });
              }}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                settings.musicShuffle ? 'bg-amber-500 text-black' : 'bg-[#0E1118] text-slate-400 border border-white/10'
              }`}
            >
              {settings.musicShuffle ? 'On' : 'Off'}
            </button>
          </div>

          <div>
            <div className="text-slate-300 mb-1.5">Track Repeat</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['all', 'Loop All'],
                  ['one', 'Repeat Track'],
                  ['off', 'Off'],
                ] as [MusicRepeatMode, string][]
              ).map(([rep, label]) => (
                <button
                  key={rep}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    update({ musicRepeat: rep });
                  }}
                  className={`py-2 rounded-md font-semibold border cursor-pointer whitespace-nowrap ${
                    settings.musicRepeat === rep
                      ? 'bg-amber-500 text-black border-amber-500'
                      : 'bg-[#0E1118] text-slate-300 border-white/10 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Touch Controls & Visuals */}
        <div className="space-y-3 pt-2 border-t border-white/10 text-xs">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-slate-300">On-Screen Touch Controls</span>
              <span className="text-[10px] font-mono-tabular text-amber-400">
                Detected: {getDeviceLabel(deviceInfo)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['auto', 'always', 'off'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    update({ touchControls: mode });
                  }}
                  className={`py-2 rounded-md capitalize font-semibold border cursor-pointer ${
                    settings.touchControls === mode
                      ? 'bg-amber-500 text-black border-amber-500'
                      : 'bg-[#0E1118] text-slate-300 border-white/10'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {onStartTutorial && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick(740);
                  onClose();
                  onStartTutorial(false);
                }}
                className="py-2 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 font-semibold cursor-pointer"
              >
                Replay Tutorial
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick(740);
                  onClose();
                  onStartTutorial(true);
                }}
                className="py-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/12 text-slate-200 font-semibold cursor-pointer"
              >
                Practice Mode
              </button>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <span className="text-slate-300">Speed Lines & Nitro Vignette</span>
            <button
              type="button"
              onClick={() => update({ showSpeedLines: !settings.showSpeedLines })}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                settings.showSpeedLines ? 'bg-amber-500 text-black' : 'bg-[#0E1118] text-slate-400 border border-white/10'
              }`}
            >
              {settings.showSpeedLines ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-300">Impact Camera Shake</span>
            <button
              type="button"
              onClick={() => update({ cameraShake: !settings.cameraShake })}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                settings.cameraShake ? 'bg-amber-500 text-black' : 'bg-[#0E1118] text-slate-400 border border-white/10'
              }`}
            >
              {settings.cameraShake ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-300">Race Minimap</span>
            <button
              type="button"
              onClick={() => update({ minimapVisible: !settings.minimapVisible })}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                settings.minimapVisible ? 'bg-amber-500 text-black' : 'bg-[#0E1118] text-slate-400 border border-white/10'
              }`}
            >
              {settings.minimapVisible ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        {/* Performance & Graphics */}
        <div className="space-y-3 pt-2 border-t border-white/10 text-xs">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-slate-300">Graphics Quality</span>
              <span className="text-[10px] font-mono-tabular text-amber-400 uppercase">
                Recommended: {hwCaps.recommendedPreset}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {(['auto', 'low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    update({ graphicsQuality: mode });
                  }}
                  className={`py-2 rounded-md capitalize font-semibold border cursor-pointer text-[11px] ${
                    (settings.graphicsQuality ?? 'auto') === mode
                      ? 'bg-amber-500 text-black border-amber-500'
                      : 'bg-[#0E1118] text-slate-300 border-white/10 hover:text-white'
                  }`}
                >
                  {mode === 'medium' ? 'Med' : mode}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-slate-300">Frame Rate Cap</span>
              <span className="text-[10px] font-mono-tabular text-slate-400">
                {hwCaps.device.isMobile ? 'Battery saver on Auto' : 'Uncapped on Auto'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  [0, 'Auto'],
                  [30, '30 FPS'],
                  [60, '60 FPS'],
                  [120, '120 FPS'],
                ] as const
              ).map(([cap, label]) => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    update({ targetFps: cap });
                  }}
                  className={`py-2 rounded-md font-semibold border cursor-pointer ${
                    (settings.targetFps ?? 0) === cap
                      ? 'bg-amber-500 text-black border-amber-500'
                      : 'bg-[#0E1118] text-slate-300 border-white/10 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-300">FPS & Performance Monitor</span>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                update({ showFpsCounter: !settings.showFpsCounter });
              }}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                settings.showFpsCounter ? 'bg-amber-500 text-black' : 'bg-[#0E1118] text-slate-400 border border-white/10'
              }`}
            >
              {settings.showFpsCounter ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        {/* Save Management */}
        <div className="pt-3 border-t border-white/10">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full py-2.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-semibold cursor-pointer"
            >
              Reset Career Progress
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetSave();
                  setConfirmReset(false);
                  onClose();
                }}
                className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Erase Save
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-4 py-2.5 rounded-lg bg-white/5 text-slate-300 text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
