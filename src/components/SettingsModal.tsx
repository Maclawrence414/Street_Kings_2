import { X } from 'lucide-react';
import { useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { GameSettings } from '../types/game';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onResetSave: () => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onUpdateSettings, onResetSave, onClose }: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const update = (patch: Partial<GameSettings>) => {
    const next = { ...settings, ...patch };
    soundEngine.setVolumes(next.masterVolume, next.sfxVolume, next.musicVolume);
    onUpdateSettings(next);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0D11]/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#131720] border border-white/10 rounded-xl p-6 space-y-5">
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

        {/* Audio Sliders */}
        <div className="space-y-3">
          {(
            [
              ['Master Volume', 'masterVolume'],
              ['Engine & SFX Volume', 'sfxVolume'],
              ['Race Music Volume', 'musicVolume'],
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

        {/* Touch Controls & Visuals */}
        <div className="space-y-3 pt-2 border-t border-white/10 text-xs">
          <div>
            <div className="text-slate-300 mb-1.5">On-Screen Touch Controls</div>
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
