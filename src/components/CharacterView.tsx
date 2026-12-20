import { ArrowLeftRight, Check, Lock, RotateCw, ShieldCheck, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  DRIVER_BUILDS,
  EYEWEAR_OPTIONS,
  HAIR_COLORS,
  HAIR_OPTIONS,
  HEADGEAR_OPTIONS,
  JEWELRY_OPTIONS,
  OUTFIT_COLORS,
  OUTFIT_OPTIONS,
  PANTS_COLORS,
  PANTS_OPTIONS,
  SHOE_COLORS,
  SHOE_OPTIONS,
  SKIN_TONES,
} from '../data/characters';
import { DriverBuild, DriverCustomization, DriverPerks, DriverRarity, MultiplayerStats, PlayerSaveData } from '../types/game';
import { AvatarSelector } from './AvatarSelector';
import { CharacterPreviewCanvas } from './CharacterPreviewCanvas';

interface CharacterViewProps {
  save: PlayerSaveData;
  mpStats?: MultiplayerStats | null;
  achievements?: string[];
  initialSection?: 'driver' | 'avatars';
  onSelectDriver: (driverId: string) => void;
  onUnlockDriver: (driver: DriverBuild) => void;
  onUpdateCustomization: (next: DriverCustomization) => void;
  onSelectAvatar: (avatarId: string) => void;
}

type CustomTab = 'builds' | 'outfit' | 'shoes' | 'hair' | 'accessories';

const PERK_ROWS: { key: keyof DriverPerks; label: string }[] = [
  { key: 'speedBonusPct', label: 'Top Speed' },
  { key: 'accelBonusPct', label: 'Acceleration' },
  { key: 'handlingBonusPct', label: 'Handling & Grip' },
  { key: 'brakingBonusPct', label: 'Braking Power' },
  { key: 'driftBonusPct', label: 'Drift Score Multiplier' },
  { key: 'nitroRechargePct', label: 'Nitro Recharge Rate' },
  { key: 'nitroDurationPct', label: 'Nitro Duration' },
];

function rarityTextColor(rarity: DriverRarity): string {
  switch (rarity) {
    case 'Legendary':
      return 'text-amber-400';
    case 'Elite':
      return 'text-rose-400';
    case 'Pro':
      return 'text-sky-400';
    case 'Street':
      return 'text-emerald-400';
    default:
      return 'text-slate-300';
  }
}

export function CharacterView({
  save,
  mpStats,
  achievements = [],
  initialSection = 'driver',
  onSelectDriver,
  onUnlockDriver,
  onUpdateCustomization,
  onSelectAvatar,
}: CharacterViewProps) {
  const [section, setSection] = useState<'driver' | 'avatars'>(initialSection);
  const [tab, setTab] = useState<CustomTab>('builds');
  const [inspectedId, setInspectedId] = useState<string>(save.activeDriverId);
  const [targetYaw, setTargetYaw] = useState<number | null>(0.18);
  const [autoSpin, setAutoSpin] = useState(false);

  const equippedBuild = DRIVER_BUILDS.find((d) => d.id === save.activeDriverId) || DRIVER_BUILDS[0];
  const inspectedBuild = DRIVER_BUILDS.find((d) => d.id === inspectedId) || equippedBuild;
  const isUnlocked = save.unlockedDrivers.includes(inspectedBuild.id);
  const isEquipped = save.activeDriverId === inspectedBuild.id;
  const repMet = save.reputation >= inspectedBuild.unlockRep;
  const cashMet = save.cash >= inspectedBuild.price;

  const custom = save.driverCustomization;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white tracking-wide">
            {section === 'avatars' ? 'Racer Avatar Vault' : 'Driver Atelier & Builds'}
          </h1>
          <p className="text-xs text-slate-300">
            {section === 'avatars'
              ? 'Choose from 108 unique racing portraits across 7 tiers — unlock Rare, Elite & Legendary frames'
              : 'Customize your racer from head to toe · Compare distinct driver builds, physiques & racing perks'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-[#0B0D11] border border-white/12">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick(650);
                setSection('driver');
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                section === 'driver' ? 'bg-amber-500 text-black' : 'text-slate-300 hover:text-white'
              }`}
            >
              Full-Body Driver
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick(680);
                setSection('avatars');
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                section === 'avatars' ? 'bg-amber-500 text-black' : 'text-slate-300 hover:text-white'
              }`}
            >
              Avatars (108)
            </button>
          </div>
          {section === 'driver' && (
            <div className="inline-flex items-center gap-2 text-xs text-emerald-300 bg-[#0F131C]/80 border border-emerald-500/25 px-3.5 py-2 rounded-lg whitespace-nowrap">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong className="text-white">{equippedBuild.name}</strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {section === 'avatars' ? (
        <AvatarSelector
          save={save}
          mpStats={mpStats}
          achievements={achievements}
          onSelectAvatar={onSelectAvatar}
        />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 5 Cols: Full-Body Animated Stage */}
        <div className="lg:col-span-5 space-y-4">
          <div className="relative rounded-2xl overflow-hidden border border-white/14 bg-[#0B0E14]/82 backdrop-blur-xl h-[500px]">
            <img
              src="/src/assets/images/showroom_carbon_vault_1797704649655.jpg"
              alt="Driver showcase studio"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-40"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090B10] via-transparent to-[#090B10]/65" />

            {/* Top Info Overlay */}
            <div className="absolute top-3.5 left-4 right-4 z-20 flex items-start justify-between gap-2">
              <div>
                <div className={`text-xs font-semibold ${rarityTextColor(inspectedBuild.rarity)}`}>
                  {inspectedBuild.rarity} · {inspectedBuild.title}
                </div>
                <div className="font-display text-2xl font-extrabold text-white leading-tight">
                  {inspectedBuild.name}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setTargetYaw(null);
                  setAutoSpin((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                  autoSpin
                    ? 'bg-amber-500 text-black border-amber-400'
                    : 'bg-[#0B0D11]/85 border-white/15 text-slate-200 hover:text-white'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Auto Spin</span>
              </button>
            </div>

            {/* Full-Body Canvas */}
            <div className="relative z-10 w-full h-full pt-10 pb-12">
              <CharacterPreviewCanvas
                customization={custom}
                physique={inspectedBuild.physique}
                targetYaw={targetYaw}
                autoSpin={autoSpin}
                accentColor={custom.outfitColor}
              />
            </div>

            {/* Bottom Rotation Presets */}
            <div className="absolute bottom-3 left-3 right-3 z-20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-[#0B0D11]/85 backdrop-blur-md p-1 rounded-lg border border-white/12">
                {[
                  { label: 'Front', yaw: 0 },
                  { label: 'Right', yaw: Math.PI * 0.5 },
                  { label: 'Back', yaw: Math.PI },
                  { label: 'Left', yaw: -Math.PI * 0.5 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setAutoSpin(false);
                      setTargetYaw(preset.yaw);
                    }}
                    className="px-2.5 py-1 rounded text-[11px] font-semibold text-slate-200 hover:bg-amber-500 hover:text-black transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <span className="text-[10px] text-slate-300 bg-[#0B0D11]/75 px-2.5 py-1 rounded border border-white/10">
                Drag to rotate 360°
              </span>
            </div>
          </div>

          {/* Unlock / Equip Active Build Bar */}
          <div className="space-y-2">
            {isUnlocked ? (
              <button
                type="button"
                disabled={isEquipped}
                onClick={() => {
                  soundEngine.playUiClick(740);
                  onSelectDriver(inspectedBuild.id);
                }}
                className={`w-full py-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  isEquipped
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 cursor-default'
                    : 'bg-amber-500 hover:bg-amber-400 text-black shadow-[0_0_22px_rgba(245,158,11,0.25)]'
                }`}
              >
                {isEquipped && <Check className="w-4 h-4" />}
                <span>{isEquipped ? `${inspectedBuild.name} Active in Race` : `Activate ${inspectedBuild.name} Build`}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!repMet || !cashMet}
                onClick={() => onUnlockDriver(inspectedBuild)}
                className={`w-full py-3.5 rounded-xl text-xs font-bold font-mono-tabular flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  !repMet || !cashMet
                    ? 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
                    : 'bg-amber-500 hover:bg-amber-400 text-black shadow-[0_0_22px_rgba(245,158,11,0.28)]'
                }`}
              >
                {!repMet ? (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Requires {inspectedBuild.unlockRep.toLocaleString()} REP</span>
                  </>
                ) : !cashMet ? (
                  <span>Need ${inspectedBuild.price.toLocaleString()} Cash</span>
                ) : (
                  <span>Unlock {inspectedBuild.name} — ${inspectedBuild.price.toLocaleString()}</span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick(680);
                onUpdateCustomization({ ...inspectedBuild.defaultCosmetics });
              }}
              className="w-full py-2.5 rounded-xl bg-[#111622] hover:bg-[#192030] border border-white/12 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Wear {inspectedBuild.name.split(' ')[0]}'s Signature Look</span>
            </button>
          </div>
        </div>

        {/* Right 7 Cols: Build Selector, Comparison & Full-Body Cosmetics */}
        <div className="lg:col-span-7 bg-[#0F131C]/80 backdrop-blur-xl border border-white/12 rounded-2xl p-5 sm:p-6 space-y-5">
          {/* Category Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0D11] rounded-lg border border-white/10 w-fit">
            {(
              [
                { id: 'builds', label: 'Builds & Perks' },
                { id: 'outfit', label: 'Jackets & Trousers' },
                { id: 'shoes', label: 'Sneakers & Boots' },
                { id: 'hair', label: 'Hair & Skin' },
                { id: 'accessories', label: 'Headgear & Gear' },
              ] as { id: CustomTab; label: string }[]
            ).map((tItem) => (
              <button
                key={tItem.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setTab(tItem.id);
                }}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  tab === tItem.id ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tItem.label}
              </button>
            ))}
          </div>

          {tab === 'builds' && (
            <div className="space-y-5">
              {/* Driver Build Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DRIVER_BUILDS.map((drv) => {
                  const unlocked = save.unlockedDrivers.includes(drv.id);
                  const active = save.activeDriverId === drv.id;
                  const inspecting = inspectedBuild.id === drv.id;
                  return (
                    <button
                      key={drv.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setInspectedId(drv.id);
                      }}
                      className={`p-4 rounded-xl border text-left transition-all cursor-pointer space-y-1.5 ${
                        inspecting
                          ? 'bg-[#171F2E]/95 border-amber-500 shadow-[0_0_20px_rgba(245,158,11,0.16)]'
                          : 'bg-[#0B0E15]/85 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className={`font-semibold ${rarityTextColor(drv.rarity)}`}>
                          {drv.rarity} · {drv.title}
                        </span>
                        {active ? (
                          <span className="text-emerald-400 font-semibold">Active</span>
                        ) : unlocked ? (
                          <span className="text-slate-300">Unlocked</span>
                        ) : (
                          <span className="font-mono-tabular text-amber-400">
                            {drv.unlockRep} REP / ${drv.price.toLocaleString()}
                          </span>
                        )}
                      </div>
                      <div className="font-display text-xl font-bold text-white">{drv.name}</div>
                      <div className="text-xs text-amber-300/90 font-medium">{drv.specialty}</div>
                      <div className="text-[11px] text-slate-400 line-clamp-2">{drv.personality}</div>
                    </button>
                  );
                })}
              </div>

              {/* Inspected Bio & Side-by-Side Comparison */}
              <div className="p-5 rounded-xl bg-[#0B0E15] border border-white/12 space-y-4">
                <div>
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-400">
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Side-by-Side Perk Comparison</span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{inspectedBuild.bio}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Stance: <span className="capitalize text-slate-200">{inspectedBuild.physique.stance}</span> ·{' '}
                    Personality: <span className="text-slate-200">{inspectedBuild.personality}</span>
                  </p>
                </div>

                <div className="grid grid-cols-12 text-[11px] font-semibold text-slate-400 pb-2 border-b border-white/10">
                  <div className="col-span-5">Racing Attribute</div>
                  <div className="col-span-3 text-right truncate">Equipped ({equippedBuild.name.split(' ')[0]})</div>
                  <div className="col-span-2 text-right truncate text-amber-400">
                    {inspectedBuild.name.split(' ')[0]}
                  </div>
                  <div className="col-span-2 text-right">Delta</div>
                </div>

                <div className="space-y-2.5">
                  {PERK_ROWS.map((row) => {
                    const curVal = equippedBuild.perks[row.key];
                    const nextVal = inspectedBuild.perks[row.key];
                    const delta = nextVal - curVal;
                    return (
                      <div key={row.key} className="grid grid-cols-12 items-center text-xs">
                        <div className="col-span-5 text-slate-200">{row.label}</div>
                        <div className="col-span-3 text-right font-mono-tabular text-slate-300">
                          {curVal >= 0 ? `+${curVal}%` : `${curVal}%`}
                        </div>
                        <div className="col-span-2 text-right font-mono-tabular font-bold text-white">
                          {nextVal >= 0 ? `+${nextVal}%` : `${nextVal}%`}
                        </div>
                        <div
                          className={`col-span-2 text-right font-mono-tabular font-bold ${
                            delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-rose-400' : 'text-slate-500'
                          }`}
                        >
                          {delta > 0 ? `+${delta}%` : delta < 0 ? `${delta}%` : '—'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab !== 'builds' && (
            <div className="space-y-5">
              <p className="text-[11px] text-slate-400 bg-[#0B0D11]/70 px-3 py-2 rounded-lg border border-white/8">
                Every outfit item, trouser cut, sneaker, cap, beanie, helmet, eyewear, glove & watch renders live on your full-body driver model.
              </p>

              {tab === 'outfit' && (
                <div className="space-y-5">
                  <div>
                    <div className="text-xs text-slate-300 font-medium mb-2">Jackets, Hoodies & Racing Suits</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {OUTFIT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateCustomization({ ...custom, outfitId: opt.id });
                          }}
                          className={`p-3.5 rounded-xl border text-left cursor-pointer flex items-center justify-between ${
                            custom.outfitId === opt.id
                              ? 'bg-[#1D2432] border-amber-500 text-white'
                              : 'bg-[#0B0E15] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <span className="text-xs font-semibold">{opt.label}</span>
                          <span className="text-[11px] text-amber-400">{opt.tag}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-300 font-medium mb-2">Top Color</div>
                    <div className="flex flex-wrap gap-2">
                      {OUTFIT_COLORS.map((col) => (
                        <button
                          key={col.hex}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateCustomization({ ...custom, outfitColor: col.hex });
                          }}
                          className={`px-3 py-2 rounded-lg border flex items-center gap-2 text-xs cursor-pointer ${
                            custom.outfitColor === col.hex
                              ? 'bg-[#1D2432] border-amber-500 text-white'
                              : 'bg-[#0B0E15] border-white/10 text-slate-300'
                          }`}
                        >
                          <span className="w-4 h-4 rounded-full border border-white/25" style={{ backgroundColor: col.hex }} />
                          <span>{col.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-300 font-medium mb-2">Trousers & Trackwear Style</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {PANTS_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateCustomization({ ...custom, pantsId: opt.id });
                          }}
                          className={`p-3 rounded-xl border text-left cursor-pointer text-xs font-semibold ${
                            custom.pantsId === opt.id
                              ? 'bg-[#1D2432] border-amber-500 text-white'
                              : 'bg-[#0B0E15] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-300 font-medium mb-2">Trousers Color</div>
                    <div className="flex flex-wrap gap-2">
                      {PANTS_COLORS.map((col) => (
                        <button
                          key={col.hex}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateCustomization({ ...custom, pantsColor: col.hex });
                          }}
                          className={`px-3 py-2 rounded-lg border flex items-center gap-2 text-xs cursor-pointer ${
                            custom.pantsColor === col.hex
                              ? 'bg-[#1D2432] border-amber-500 text-white'
                              : 'bg-[#0B0E15] border-white/10 text-slate-300'
                          }`}
                        >
                          <span className="w-4 h-4 rounded-full border border-white/25" style={{ backgroundColor: col.hex }} />
                          <span>{col.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'shoes' && (
                <div className="space-y-5">
                  <div>
                    <div className="text-xs text-slate-300 font-medium mb-2">Footwear Style</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {SHOE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateCustomization({ ...custom, shoeId: opt.id });
                          }}
                          className={`p-3.5 rounded-xl border text-left cursor-pointer ${
                            custom.shoeId === opt.id
                              ? 'bg-[#1D2432] border-amber-500 text-white'
                              : 'bg-[#0B0E15] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div className="text-xs font-semibold">{opt.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-300 font-medium mb-2">Footwear Accent Color</div>
                    <div className="flex flex-wrap gap-2.5">
                      {SHOE_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateCustomization({ ...custom, shoeColor: hex });
                          }}
                          className={`w-9 h-9 rounded-full border-2 cursor-pointer ${
                            custom.shoeColor === hex ? 'border-amber-500 scale-110' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: hex }}
                          aria-label={`Shoe color ${hex}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'hair' && (
                <div className="space-y-5">
                  <div>
                    <div className="text-xs text-slate-300 font-medium mb-2">Hairstyle</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {HAIR_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateCustomization({ ...custom, hairId: opt.id });
                          }}
                          className={`p-3.5 rounded-xl border text-left cursor-pointer ${
                            custom.hairId === opt.id
                              ? 'bg-[#1D2432] border-amber-500 text-white'
                              : 'bg-[#0B0E15] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div className="text-xs font-semibold">{opt.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-300 font-medium mb-2">Hair Color</div>
                    <div className="flex flex-wrap gap-2.5">
                      {HAIR_COLORS.map((hc) => (
                        <button
                          key={hc.hex}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateCustomization({ ...custom, hairColor: hc.hex });
                          }}
                          className={`px-3 py-2 rounded-lg border flex items-center gap-2 text-xs cursor-pointer ${
                            custom.hairColor === hc.hex
                              ? 'bg-[#1D2432] border-amber-500 text-white'
                              : 'bg-[#0B0E15] border-white/10 text-slate-300'
                          }`}
                        >
                          <span className="w-4 h-4 rounded-full border border-white/25" style={{ backgroundColor: hc.hex }} />
                          <span>{hc.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-300 font-medium mb-2">Skin Tone</div>
                    <div className="flex flex-wrap gap-2.5">
                      {SKIN_TONES.map((tone) => (
                        <button
                          key={tone}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateCustomization({ ...custom, skinTone: tone });
                          }}
                          className={`w-9 h-9 rounded-full border-2 cursor-pointer ${
                            custom.skinTone === tone ? 'border-amber-500 scale-110' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: tone }}
                          aria-label={`Skin tone ${tone}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'accessories' && (
                <div className="space-y-5">
                  <div>
                    <div className="text-xs text-slate-300 font-medium mb-2">Caps, Beanies & Helmets</div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {HEADGEAR_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateCustomization({ ...custom, headgearId: opt.id });
                          }}
                          className={`p-3 rounded-xl border text-left cursor-pointer text-xs font-semibold ${
                            custom.headgearId === opt.id
                              ? 'bg-[#1D2432] border-amber-500 text-white'
                              : 'bg-[#0B0E15] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs text-slate-300 font-medium mb-2">Sunglasses & Visor Goggles</div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {EYEWEAR_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUpdateCustomization({ ...custom, eyewearId: opt.id });
                          }}
                          className={`p-3 rounded-xl border text-left cursor-pointer text-xs font-semibold ${
                            custom.eyewearId === opt.id
                              ? 'bg-[#1D2432] border-amber-500 text-white'
                              : 'bg-[#0B0E15] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs text-slate-300 font-medium mb-2">Racing Gloves</div>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          onUpdateCustomization({ ...custom, glovesOn: !custom.glovesOn });
                        }}
                        className={`w-full p-3 rounded-xl border text-left cursor-pointer flex items-center justify-between text-xs font-semibold ${
                          custom.glovesOn
                            ? 'bg-[#1D2432] border-amber-500 text-white'
                            : 'bg-[#0B0E15] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <span>Armored Racing Gloves</span>
                        <span className={custom.glovesOn ? 'text-emerald-400' : 'text-slate-500'}>
                          {custom.glovesOn ? 'Equipped' : 'Off'}
                        </span>
                      </button>
                    </div>

                    <div>
                      <div className="text-xs text-slate-300 font-medium mb-2">Watches & Street Chains</div>
                      <div className="grid grid-cols-1 gap-2">
                        {JEWELRY_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              onUpdateCustomization({ ...custom, jewelryId: opt.id });
                            }}
                            className={`px-3 py-2 rounded-lg border text-left cursor-pointer text-xs font-semibold ${
                              custom.jewelryId === opt.id
                                ? 'bg-[#1D2432] border-amber-500 text-white'
                                : 'bg-[#0B0E15] border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
