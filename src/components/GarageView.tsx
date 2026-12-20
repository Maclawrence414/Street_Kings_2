import { ArrowRight, Flame, Lightbulb, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  BODYKIT_OPTIONS,
  BUMPER_OPTIONS,
  CARS,
  computeEffectiveStats,
  DECAL_OPTIONS,
  EXHAUST_OPTIONS,
  getUpgradeCost,
  NEON_OPTIONS,
  PAINT_FINISH_OPTIONS,
  PAINT_PALETTE,
  RIM_OPTIONS,
  SPOILER_OPTIONS,
  UPGRADE_CATEGORIES,
} from '../data/cars';
import { ShowroomViewMode } from '../engine/carRenderer';
import { CarCustomization, CarUpgrades, PlayerSaveData } from '../types/game';
import { CarPreviewCanvas } from './CarPreviewCanvas';
import { UpgradePartIllustration } from './UpgradePartIllustration';

interface GarageViewProps {
  save: PlayerSaveData;
  onSelectCar: (carId: string) => void;
  onBuyUpgrade: (carId: string, key: keyof CarUpgrades, cost: number) => void;
  onApplyCustomization: (carId: string, nextCustom: CarCustomization, cost: number, unlockKey?: string) => void;
}

type CustomSection = 'paint' | 'rims' | 'spoiler' | 'bodykit' | 'bumper' | 'neon' | 'tint' | 'decal' | 'exhaust';

const VIEW_MODES: { id: ShowroomViewMode; label: string }[] = [
  { id: 'side', label: 'Side' },
  { id: 'turntable', label: '360°' },
  { id: 'front', label: 'Front' },
  { id: 'rear', label: 'Rear' },
];

export function GarageView({ save, onSelectCar, onBuyUpgrade, onApplyCustomization }: GarageViewProps) {
  const [modeTab, setModeTab] = useState<'upgrades' | 'visuals'>('upgrades');
  const [selectedPartKey, setSelectedPartKey] = useState<keyof CarUpgrades>('engine');
  const [customSection, setCustomSection] = useState<CustomSection>('paint');
  const [viewMode, setViewMode] = useState<ShowroomViewMode>('side');
  const [headlightsOn, setHeadlightsOn] = useState(true);
  const [revving, setRevving] = useState(false);
  const [previewCustom, setPreviewCustom] = useState<CarCustomization | null>(null);

  const ownedIds = Object.keys(save.ownedCars);
  const activeCar = CARS.find((c) => c.id === save.activeCarId) || CARS[0];
  const ownedState = save.ownedCars[activeCar.id];
  const currentCustom = previewCustom ?? ownedState.customization;
  const stats = computeEffectiveStats(activeCar, ownedState.upgrades);

  const inspectedPart = UPGRADE_CATEGORIES.find((u) => u.key === selectedPartKey) || UPGRADE_CATEGORIES[0];
  const inspectedLvl = ownedState.upgrades[inspectedPart.key];
  const inspectedIsMax = inspectedLvl >= 5;
  const inspectedCost = inspectedIsMax ? 0 : getUpgradeCost(inspectedPart.baseCost, inspectedLvl, activeCar.price);
  const inspectedCanAfford = save.cash >= inspectedCost;
  const nextUpgrades: CarUpgrades = inspectedIsMax
    ? ownedState.upgrades
    : { ...ownedState.upgrades, [inspectedPart.key]: inspectedLvl + 1 };
  const projectedStats = computeEffectiveStats(activeCar, nextUpgrades);

  const triggerRev = () => {
    setRevving(true);
    soundEngine.playRevPreview(activeCar.engineProfile);
    window.setTimeout(() => setRevving(false), 850);
  };

  const handleCarSwitch = (id: string) => {
    soundEngine.playUiClick();
    setPreviewCustom(null);
    onSelectCar(id);
  };

  const getCustomDiffPrice = (next: CarCustomization): { cost: number; unlockKey?: string } => {
    const saved = ownedState.customization;
    let cost = 0;
    let unlockKey: string | undefined;

    if (
      next.paintColor !== saved.paintColor ||
      next.paintFinish !== saved.paintFinish ||
      next.secondaryColor !== saved.secondaryColor
    ) {
      const fin = PAINT_FINISH_OPTIONS.find((f) => f.id === next.paintFinish);
      cost += fin ? fin.price : 350;
    }
    if (next.rimStyle !== saved.rimStyle) {
      const opt = RIM_OPTIONS.find((r) => r.id === next.rimStyle);
      const key = `${activeCar.id}:rim:${next.rimStyle}`;
      if (opt && opt.price > 0 && !save.unlockedCosmetics.includes(key)) {
        cost += opt.price;
        unlockKey = key;
      }
    }
    if (next.spoiler !== saved.spoiler) {
      const opt = SPOILER_OPTIONS.find((s) => s.id === next.spoiler);
      const key = `${activeCar.id}:spoiler:${next.spoiler}`;
      if (opt && opt.price > 0 && !save.unlockedCosmetics.includes(key)) {
        cost += opt.price;
        unlockKey = key;
      }
    }
    if (next.bodyKit !== saved.bodyKit) {
      const opt = BODYKIT_OPTIONS.find((b) => b.id === next.bodyKit);
      const key = `${activeCar.id}:bodykit:${next.bodyKit}`;
      if (opt && opt.price > 0 && !save.unlockedCosmetics.includes(key)) {
        cost += opt.price;
        unlockKey = key;
      }
    }
    if (next.bumper !== saved.bumper) {
      const opt = BUMPER_OPTIONS.find((b) => b.id === next.bumper);
      const key = `${activeCar.id}:bumper:${next.bumper}`;
      if (opt && opt.price > 0 && !save.unlockedCosmetics.includes(key)) {
        cost += opt.price;
        unlockKey = key;
      }
    }
    if (next.neonColor !== saved.neonColor && next.neonColor !== null) {
      const opt = NEON_OPTIONS.find((n) => n.color === next.neonColor);
      const key = `${activeCar.id}:neon:${opt?.id}`;
      if (opt && opt.price > 0 && !save.unlockedCosmetics.includes(key)) {
        cost += opt.price;
        unlockKey = key;
      }
    }
    if (next.windowTint !== saved.windowTint) {
      cost += 200;
    }
    if (next.decal !== saved.decal || next.decalColor !== saved.decalColor) {
      const opt = DECAL_OPTIONS.find((d) => d.id === next.decal);
      const key = `${activeCar.id}:decal:${next.decal}`;
      if (opt && opt.price > 0 && !save.unlockedCosmetics.includes(key)) {
        cost += opt.price;
        unlockKey = key;
      } else if (next.decalColor !== saved.decalColor && next.decal !== 'none') {
        cost += 150;
      }
    }
    if (next.exhaust !== saved.exhaust) {
      const opt = EXHAUST_OPTIONS.find((e) => e.id === next.exhaust);
      const key = `${activeCar.id}:exhaust:${next.exhaust}`;
      if (opt && opt.price > 0 && !save.unlockedCosmetics.includes(key)) {
        cost += opt.price;
        unlockKey = key;
      }
    }

    return { cost, unlockKey };
  };

  const hasUnsavedPreview =
    previewCustom !== null && JSON.stringify(previewCustom) !== JSON.stringify(ownedState.customization);
  const previewDiff = previewCustom ? getCustomDiffPrice(previewCustom) : { cost: 0 };

  const statRows: { label: string; value: number; projected: number; base: number }[] = [
    { label: 'Max Speed', value: stats.maxSpeed, projected: projectedStats.maxSpeed, base: activeCar.baseStats.maxSpeed },
    {
      label: 'Acceleration',
      value: stats.acceleration,
      projected: projectedStats.acceleration,
      base: activeCar.baseStats.acceleration,
    },
    { label: 'Handling', value: stats.handling, projected: projectedStats.handling, base: activeCar.baseStats.handling },
    { label: 'Braking', value: stats.braking, projected: projectedStats.braking, base: activeCar.baseStats.braking },
    {
      label: 'Nitro Capacity',
      value: stats.nitroCapacity,
      projected: projectedStats.nitroCapacity,
      base: activeCar.baseStats.nitroCapacity,
    },
    {
      label: 'Durability',
      value: stats.durability,
      projected: projectedStats.durability,
      base: activeCar.baseStats.durability,
    },
  ];

  const changedStatRows = statRows.filter((row) => row.projected > row.value);

  return (
    <div className="space-y-6">
      {/* Owned Vehicle Selector Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white tracking-wide">Tuning Garage</h1>
          <p className="text-xs text-slate-300">
            Select mechanical parts to inspect performance gains · Switch angles to verify body & wheel mods
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {ownedIds.map((id) => {
            const c = CARS.find((item) => item.id === id);
            if (!c) return null;
            const active = c.id === activeCar.id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleCarSwitch(id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-amber-500 text-black border-amber-400'
                    : 'bg-[#10141D]/76 backdrop-blur-md text-slate-200 border-white/12 hover:border-white/28'
                }`}
              >
                {c.brand} {c.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Garage Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 5 Cols: Interactive Vehicle Preview + Live Specs */}
        <div className="lg:col-span-5 space-y-4">
          <div className="relative rounded-2xl overflow-hidden border border-white/14 bg-[#10131B]/78 backdrop-blur-xl h-[340px]">
            <img
              src="/src/assets/images/garage_bay_backdrop_1797698957518.jpg"
              alt="Underground tuning garage bay"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D11] via-transparent to-[#0B0D11]/60" />

            <div className="relative z-10 w-full h-full">
              <CarPreviewCanvas
                car={activeCar}
                customization={currentCustom}
                viewMode={viewMode}
                headlightsOn={headlightsOn}
                revving={revving}
                scale={viewMode === 'side' ? 2.55 : viewMode === 'turntable' ? 2.45 : 2.75}
              />
            </div>

            {/* Overlay Header & Controls */}
            <div className="absolute top-3 left-4 right-4 z-20 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-amber-400 font-medium">
                  {activeCar.category} · {activeCar.rarity}
                </div>
                <div className="font-display text-2xl font-bold text-white leading-tight">
                  {activeCar.brand} {activeCar.name}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setHeadlightsOn((v) => !v);
                  }}
                  className={`p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                    headlightsOn
                      ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                      : 'bg-[#131720]/80 border-white/10 text-slate-400'
                  }`}
                  title="Toggle Headlights"
                >
                  <Lightbulb className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={triggerRev}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#131720]/90 hover:bg-[#1D2330] border border-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <span>Rev</span>
                </button>
              </div>
            </div>

            {/* Bottom Angle Switcher */}
            <div className="absolute bottom-3 left-4 z-20 flex items-center gap-1 bg-[#0B0D11]/82 backdrop-blur-md p-1 rounded-lg border border-white/12">
              {VIEW_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setViewMode(m.id);
                  }}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                    viewMode === m.id ? 'bg-amber-500 text-black' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Preview Purchase Bar */}
          {hasUnsavedPreview && (
            <div className="p-4 rounded-xl bg-[#191F2B] border border-amber-500/60 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">Previewing Custom Parts</div>
                <div className="text-xs text-slate-300 font-mono-tabular">
                  {previewDiff.cost > 0 ? `Install Cost: $${previewDiff.cost.toLocaleString()}` : 'Already Owned · Free Install'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setPreviewCustom(null);
                  }}
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                  title="Reset Preview"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={save.cash < previewDiff.cost}
                  onClick={() => {
                    if (!previewCustom) return;
                    onApplyCustomization(activeCar.id, previewCustom, previewDiff.cost, previewDiff.unlockKey);
                    setPreviewCustom(null);
                  }}
                  className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    save.cash < previewDiff.cost
                      ? 'bg-white/10 text-slate-500 cursor-not-allowed'
                      : 'bg-amber-500 hover:bg-amber-400 text-black'
                  }`}
                >
                  {save.cash < previewDiff.cost ? 'Insufficient Cash' : previewDiff.cost > 0 ? `Buy & Fit ($${previewDiff.cost})` : 'Apply'}
                </button>
              </div>
            </div>
          )}

          {/* Live Vehicle Telemetry Stats (highlights projected gains from selected part!) */}
          <div className="bg-[#0F131C]/78 backdrop-blur-xl border border-white/12 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">Performance Telemetry</h2>
              {modeTab === 'upgrades' && !inspectedIsMax && (
                <span className="text-[11px] text-sky-400 font-medium">Previewing {inspectedPart.label}</span>
              )}
            </div>
            <div className="space-y-2.5">
              {statRows.map((row) => {
                const bonus = row.value - row.base;
                const nextGain = modeTab === 'upgrades' && !inspectedIsMax ? row.projected - row.value : 0;
                const basePct = Math.min(100, (row.base / 115) * 100);
                const curPct = Math.min(100, (row.value / 115) * 100);
                const projPct = Math.min(100, (row.projected / 115) * 100);
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">{row.label}</span>
                      <span className="font-mono-tabular font-bold text-white">
                        {row.value}
                        {bonus > 0 && <span className="text-emerald-400 ml-1.5">(+{bonus})</span>}
                        {nextGain > 0 && <span className="text-sky-400 ml-1.5">→ {row.projected}</span>}
                      </span>
                    </div>
                    <div className="h-2 bg-white/8 rounded-full overflow-hidden relative">
                      <div className="absolute inset-y-0 left-0 bg-amber-500/85 rounded-full" style={{ width: `${basePct}%` }} />
                      {bonus > 0 && (
                        <div
                          className="absolute inset-y-0 bg-emerald-400"
                          style={{ left: `${basePct}%`, width: `${curPct - basePct}%` }}
                        />
                      )}
                      {nextGain > 0 && (
                        <div
                          className="absolute inset-y-0 bg-sky-400 rounded-r-full"
                          style={{ left: `${curPct}%`, width: `${projPct - curPct}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right 7 Cols: Visual Upgrade Parts & Exterior Customisation */}
        <div className="lg:col-span-7 bg-[#0F131C]/78 backdrop-blur-xl border border-white/12 rounded-2xl p-5 sm:p-6 space-y-5">
          {/* Segmented Switch */}
          <div className="flex items-center gap-1 p-1 bg-[#0B0D11] rounded-lg border border-white/10 w-fit">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setModeTab('upgrades');
              }}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                modeTab === 'upgrades' ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              Mechanical Parts
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setModeTab('visuals');
              }}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                modeTab === 'visuals' ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'
              }`}
            >
              Exterior Styling
            </button>
          </div>

          {modeTab === 'upgrades' ? (
            <div className="space-y-5">
              {/* Visual Part Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {UPGRADE_CATEGORIES.map((upg) => {
                  const lvl = ownedState.upgrades[upg.key];
                  const isMax = lvl >= 5;
                  const cost = isMax ? 0 : getUpgradeCost(upg.baseCost, lvl, activeCar.price);
                  const selected = upg.key === selectedPartKey;

                  return (
                    <button
                      key={upg.key}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setSelectedPartKey(upg.key);
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3.5 ${
                        selected
                          ? 'bg-[#171F2E]/95 border-amber-500 shadow-[0_0_20px_rgba(245,158,11,0.16)]'
                          : 'bg-[#0B0E15]/85 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="rounded-lg bg-[#090B10] border border-white/10 p-1.5 shrink-0">
                        <UpgradePartIllustration partKey={upg.key} stage={lvl} size="sm" />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-lg font-bold text-white truncate">{upg.label}</span>
                          <span className="text-[11px] font-mono-tabular font-semibold text-amber-400 shrink-0">
                            {lvl}/5
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((step) => (
                            <span
                              key={step}
                              className={`h-1.5 flex-1 rounded-sm ${step <= lvl ? 'bg-amber-500' : 'bg-white/10'}`}
                            />
                          ))}
                        </div>

                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-emerald-400 truncate">{upg.effectText}</span>
                          <span className="font-mono-tabular font-bold text-slate-200 shrink-0 ml-2">
                            {isMax ? 'MAXED' : `$${cost.toLocaleString()}`}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Part Detailed Showcase & Upgrade Purchase Card */}
              <div className="p-5 rounded-xl bg-[#0B0E15] border border-amber-500/35 space-y-4">
                <div className="flex flex-col sm:flex-row items-center gap-5">
                  <div className="rounded-xl bg-[#111622] border border-white/12 p-3 shrink-0 flex items-center justify-center">
                    <UpgradePartIllustration
                      partKey={inspectedPart.key}
                      stage={inspectedIsMax ? 5 : inspectedLvl + 1}
                      size="lg"
                    />
                  </div>

                  <div className="flex-1 space-y-2 text-center sm:text-left">
                    <div className="text-xs font-mono-tabular text-amber-400 font-semibold">
                      Stage {inspectedLvl} / 5 {!inspectedIsMax && `→ Stage ${inspectedLvl + 1}`}
                    </div>
                    <h3 className="font-display text-2xl font-extrabold text-white">{inspectedPart.label}</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">{inspectedPart.description}</p>

                    {!inspectedIsMax && changedStatRows.length > 0 && (
                      <div className="pt-2 flex flex-wrap justify-center sm:justify-start gap-3">
                        {changedStatRows.map((row) => (
                          <div
                            key={row.label}
                            className="px-3 py-1.5 rounded-lg bg-[#141A26] border border-white/10 text-xs font-mono-tabular inline-flex items-center gap-1.5"
                          >
                            <span className="text-slate-300">{row.label}:</span>
                            <span className="text-white font-bold">{row.value}</span>
                            <ArrowRight className="w-3 h-3 text-sky-400" />
                            <span className="text-emerald-400 font-bold">{row.projected}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-white/10">
                  <div className="flex items-center gap-1.5 flex-1">
                    {[1, 2, 3, 4, 5].map((step) => (
                      <div
                        key={step}
                        className={`h-2 flex-1 rounded-sm transition-colors ${
                          step <= inspectedLvl
                            ? 'bg-amber-500'
                            : step === inspectedLvl + 1
                              ? 'bg-sky-400/50'
                              : 'bg-white/10'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={inspectedIsMax || !inspectedCanAfford}
                    onClick={() => onBuyUpgrade(activeCar.id, inspectedPart.key, inspectedCost)}
                    className={`px-6 py-3 rounded-lg text-xs font-bold font-mono-tabular whitespace-nowrap cursor-pointer transition-colors ${
                      inspectedIsMax
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 cursor-default'
                        : inspectedCanAfford
                          ? 'bg-amber-500 hover:bg-amber-400 text-black shadow-[0_0_20px_rgba(245,158,11,0.25)]'
                          : 'bg-white/5 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {inspectedIsMax
                      ? 'Stage 5 Maxed'
                      : !inspectedCanAfford
                        ? `Need $${inspectedCost.toLocaleString()}`
                        : `Install Stage ${inspectedLvl + 1} — $${inspectedCost.toLocaleString()}`}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* 9 Visual Categories Selector */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'paint', label: 'Paint' },
                    { id: 'rims', label: 'Rims' },
                    { id: 'spoiler', label: 'Spoiler' },
                    { id: 'bodykit', label: 'Body Kit' },
                    { id: 'bumper', label: 'Bumper' },
                    { id: 'neon', label: 'Neon Lights' },
                    { id: 'tint', label: 'Window Tint' },
                    { id: 'decal', label: 'Decals' },
                    { id: 'exhaust', label: 'Exhausts' },
                  ] as { id: CustomSection; label: string }[]
                ).map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setCustomSection(sec.id);
                    }}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold border cursor-pointer transition-colors ${
                      customSection === sec.id
                        ? 'bg-amber-500 text-black border-amber-500'
                        : 'bg-[#0E1118] text-slate-300 border-white/10 hover:border-white/25'
                    }`}
                  >
                    {sec.label}
                  </button>
                ))}
              </div>

              {/* Section Options */}
              {customSection === 'paint' && (
                <div className="space-y-4">
                  <div>
                    <div className="text-xs text-slate-400 mb-2">Finish Style</div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {PAINT_FINISH_OPTIONS.map((fin) => (
                        <button
                          key={fin.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setPreviewCustom({ ...currentCustom, paintFinish: fin.id });
                          }}
                          className={`px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer flex items-center justify-between ${
                            currentCustom.paintFinish === fin.id
                              ? 'bg-[#1D2432] border-amber-500 text-white'
                              : 'bg-[#0E1118] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <span className="truncate">{fin.label}</span>
                          <span className="font-mono-tabular text-[11px] text-amber-400 ml-1.5">${fin.price}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-2">Primary Paint Swatches</div>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                      {PAINT_PALETTE.map((swatch) => (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setPreviewCustom({ ...currentCustom, paintColor: swatch.hex });
                          }}
                          className={`p-2.5 rounded-lg border flex items-center gap-2.5 text-left cursor-pointer ${
                            currentCustom.paintColor === swatch.hex
                              ? 'bg-[#1D2432] border-amber-500 text-white'
                              : 'bg-[#0E1118] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full border border-white/20 shrink-0"
                            style={{ backgroundColor: swatch.hex }}
                          />
                          <span className="text-xs truncate">{swatch.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-2">Secondary Split / Gradient Trim</div>
                    <div className="flex flex-wrap gap-2">
                      {['#18181B', '#F59E0B', '#38BDF8', '#E11D48', '#7C3AED', '#F8FAFC', '#10B981'].map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setPreviewCustom({ ...currentCustom, secondaryColor: sc });
                          }}
                          className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                            (currentCustom.secondaryColor || '#18181B') === sc
                              ? 'border-amber-500 scale-110'
                              : 'border-white/20'
                          }`}
                          style={{ backgroundColor: sc }}
                          aria-label={`Secondary color ${sc}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {customSection === 'rims' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {RIM_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setPreviewCustom({ ...currentCustom, rimStyle: opt.id });
                        }}
                        className={`p-3.5 rounded-lg border text-left cursor-pointer flex items-center justify-between ${
                          currentCustom.rimStyle === opt.id
                            ? 'bg-[#1D2432] border-amber-500 text-white'
                            : 'bg-[#0E1118] border-white/10 text-slate-300'
                        }`}
                      >
                        <span className="text-xs font-semibold">{opt.label}</span>
                        <span className="text-xs font-mono-tabular text-amber-400">
                          {opt.price === 0 ? 'Stock' : `$${opt.price}`}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-2">Rim Finish</div>
                    <div className="flex flex-wrap gap-2">
                      {['#D1D5DB', '#18181B', '#F59E0B', '#E11D48', '#FFFFFF'].map((rc) => (
                        <button
                          key={rc}
                          type="button"
                          onClick={() => setPreviewCustom({ ...currentCustom, rimColor: rc })}
                          className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                            currentCustom.rimColor === rc ? 'border-amber-500 scale-110' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: rc }}
                          aria-label={`Rim color ${rc}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {customSection === 'spoiler' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SPOILER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setPreviewCustom({ ...currentCustom, spoiler: opt.id });
                      }}
                      className={`p-3.5 rounded-lg border text-left cursor-pointer flex items-center justify-between ${
                        currentCustom.spoiler === opt.id
                          ? 'bg-[#1D2432] border-amber-500 text-white'
                          : 'bg-[#0E1118] border-white/10 text-slate-300'
                      }`}
                    >
                      <span className="text-xs font-semibold">{opt.label}</span>
                      <span className="text-xs font-mono-tabular text-amber-400">
                        {opt.price === 0 ? 'Free' : `$${opt.price}`}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {customSection === 'bodykit' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {BODYKIT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setPreviewCustom({ ...currentCustom, bodyKit: opt.id });
                      }}
                      className={`p-3.5 rounded-lg border text-left cursor-pointer flex items-center justify-between ${
                        currentCustom.bodyKit === opt.id
                          ? 'bg-[#1D2432] border-amber-500 text-white'
                          : 'bg-[#0E1118] border-white/10 text-slate-300'
                      }`}
                    >
                      <span className="text-xs font-semibold">{opt.label}</span>
                      <span className="text-xs font-mono-tabular text-amber-400">
                        {opt.price === 0 ? 'Stock' : `$${opt.price}`}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {customSection === 'bumper' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {BUMPER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setPreviewCustom({ ...currentCustom, bumper: opt.id });
                      }}
                      className={`p-3.5 rounded-lg border text-left cursor-pointer flex items-center justify-between ${
                        currentCustom.bumper === opt.id
                          ? 'bg-[#1D2432] border-amber-500 text-white'
                          : 'bg-[#0E1118] border-white/10 text-slate-300'
                      }`}
                    >
                      <span className="text-xs font-semibold">{opt.label}</span>
                      <span className="text-xs font-mono-tabular text-amber-400">
                        {opt.price === 0 ? 'Stock' : `$${opt.price}`}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {customSection === 'neon' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {NEON_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setPreviewCustom({ ...currentCustom, neonColor: opt.color });
                      }}
                      className={`p-3.5 rounded-lg border text-left cursor-pointer flex items-center justify-between ${
                        currentCustom.neonColor === opt.color
                          ? 'bg-[#1D2432] border-amber-500 text-white'
                          : 'bg-[#0E1118] border-white/10 text-slate-300'
                      }`}
                    >
                      <span className="flex items-center gap-2 text-xs font-semibold">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/25"
                          style={{ backgroundColor: opt.color ?? '#1F2937' }}
                        />
                        {opt.label}
                      </span>
                      <span className="text-xs font-mono-tabular text-amber-400">
                        {opt.price === 0 ? 'Off' : `$${opt.price}`}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {customSection === 'tint' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { label: 'Clear Glass', value: 0.25 },
                    { label: 'Light Smoke', value: 0.55 },
                    { label: 'Dark Track', value: 0.75 },
                    { label: 'Limo Black', value: 0.92 },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setPreviewCustom({ ...currentCustom, windowTint: opt.value });
                      }}
                      className={`p-3.5 rounded-lg border text-left cursor-pointer ${
                        Math.abs(currentCustom.windowTint - opt.value) < 0.05
                          ? 'bg-[#1D2432] border-amber-500 text-white'
                          : 'bg-[#0E1118] border-white/10 text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[11px] font-mono-tabular text-amber-400 mt-1">$200</div>
                    </button>
                  ))}
                </div>
              )}

              {customSection === 'decal' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {DECAL_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setPreviewCustom({ ...currentCustom, decal: opt.id });
                        }}
                        className={`p-3.5 rounded-lg border text-left cursor-pointer flex items-center justify-between ${
                          currentCustom.decal === opt.id
                            ? 'bg-[#1D2432] border-amber-500 text-white'
                            : 'bg-[#0E1118] border-white/10 text-slate-300'
                        }`}
                      >
                        <span className="text-xs font-semibold truncate">
                          {opt.label}
                          {opt.exclusive && <span className="text-amber-400 ml-1.5 text-[10px]">Exclusive</span>}
                        </span>
                        <span className="text-xs font-mono-tabular text-amber-400 ml-2 shrink-0">
                          {opt.price === 0 ? 'None' : `$${opt.price}`}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div>
                    <div className="text-xs text-slate-400 mb-2">Livery Accent Color</div>
                    <div className="flex gap-2">
                      {['#FFFFFF', '#F59E0B', '#EF4444', '#38BDF8', '#10B981', '#18181B'].map((dc) => (
                        <button
                          key={dc}
                          type="button"
                          onClick={() => setPreviewCustom({ ...currentCustom, decalColor: dc })}
                          className={`w-8 h-8 rounded-full border-2 cursor-pointer ${
                            currentCustom.decalColor === dc ? 'border-amber-500 scale-110' : 'border-white/20'
                          }`}
                          style={{ backgroundColor: dc }}
                          aria-label={`Decal color ${dc}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {customSection === 'exhaust' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {EXHAUST_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setPreviewCustom({ ...currentCustom, exhaust: opt.id });
                      }}
                      className={`p-3.5 rounded-lg border text-left cursor-pointer flex items-center justify-between ${
                        currentCustom.exhaust === opt.id
                          ? 'bg-[#1D2432] border-amber-500 text-white'
                          : 'bg-[#0E1118] border-white/10 text-slate-300'
                      }`}
                    >
                      <span className="text-xs font-semibold">{opt.label}</span>
                      <span className="text-xs font-mono-tabular text-amber-400">
                        {opt.price === 0 ? 'Stock' : `$${opt.price}`}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
