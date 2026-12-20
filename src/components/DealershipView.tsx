import { Check, Flame, Lightbulb, Sparkles, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { CARS, createDefaultCustomization } from '../data/cars';
import { ShowroomViewMode } from '../engine/carRenderer';
import { CarDefinition, PlayerSaveData, VehicleCategory, VehicleRarity } from '../types/game';
import { CarPreviewCanvas } from './CarPreviewCanvas';

interface DealershipViewProps {
  save: PlayerSaveData;
  onBuyCar: (car: CarDefinition) => void;
  onSelectCar: (carId: string) => void;
  onOpenGarage?: () => void;
}

const CATEGORIES: ('All' | VehicleCategory)[] = [
  'All',
  'Beginner Street',
  'Sports',
  'Muscle',
  'Modified',
  'Supercar',
  'Exotic',
  'Legendary',
];

const SHOWROOM_BACKDROPS = [
  {
    id: 'atelier',
    label: 'Glass Atelier',
    src: '/src/assets/images/showroom_luxury_atelier_1797704649429.jpg',
  },
  {
    id: 'rooftop',
    label: 'Skyline Rooftop',
    src: '/src/assets/images/showroom_sunset_rooftop_1797704648307.jpg',
  },
  {
    id: 'vault',
    label: 'Carbon Vault',
    src: '/src/assets/images/showroom_carbon_vault_1797704649655.jpg',
  },
  {
    id: 'garage',
    label: 'Street Bay',
    src: '/src/assets/images/garage_bay_backdrop_1797698957518.jpg',
  },
];

const VIEW_MODES: { id: ShowroomViewMode; label: string }[] = [
  { id: 'side', label: 'Side Profile' },
  { id: 'turntable', label: '360° Rotate' },
  { id: 'front', label: 'Front' },
  { id: 'rear', label: 'Rear' },
];

function rarityColorClass(rarity: VehicleRarity): string {
  switch (rarity) {
    case 'Legendary':
      return 'text-amber-400';
    case 'Exotic':
      return 'text-rose-400';
    case 'Epic':
      return 'text-violet-400';
    case 'Rare':
      return 'text-sky-400';
    case 'Uncommon':
      return 'text-emerald-400';
    default:
      return 'text-slate-400';
  }
}

export function DealershipView({ save, onBuyCar, onSelectCar, onOpenGarage }: DealershipViewProps) {
  const [filter, setFilter] = useState<'All' | VehicleCategory>('All');
  const [selectedId, setSelectedId] = useState<string>(save.activeCarId);
  const [backdropId, setBackdropId] = useState<string>('atelier');
  const [viewMode, setViewMode] = useState<ShowroomViewMode>('side');
  const [headlightsOn, setHeadlightsOn] = useState(true);
  const [revving, setRevving] = useState(false);

  const filtered = filter === 'All' ? CARS : CARS.filter((c) => c.category === filter);
  const inspected = CARS.find((c) => c.id === selectedId) || CARS[0];
  const inspectedCustom = save.ownedCars[inspected.id]?.customization ?? createDefaultCustomization(inspected);
  const currentBackdrop = SHOWROOM_BACKDROPS.find((b) => b.id === backdropId) || SHOWROOM_BACKDROPS[0];

  const isOwned = Boolean(save.ownedCars[inspected.id]);
  const isActive = save.activeCarId === inspected.id;
  const repMet = save.reputation >= inspected.unlockRep;
  const cashMet = save.cash >= inspected.price;

  const triggerRev = () => {
    setRevving(true);
    soundEngine.playRevPreview(inspected.engineProfile);
    window.setTimeout(() => setRevving(false), 900);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white tracking-wide">Underground Showroom</h1>
          <p className="text-xs text-slate-300">
            Inspect every chassis across studio environments · Rotate views, test exhausts & compare performance
          </p>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                setFilter(cat);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                filter === cat
                  ? 'bg-amber-500 text-black border-amber-500 font-semibold'
                  : 'bg-[#131720]/80 text-slate-300 border-white/10 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Visual Car Showroom Cards */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {filtered.map((car) => {
            const owned = Boolean(save.ownedCars[car.id]);
            const selected = inspected.id === car.id;
            const locked = !owned && save.reputation < car.unlockRep;
            const cardCustom = save.ownedCars[car.id]?.customization ?? createDefaultCustomization(car);

            return (
              <button
                key={car.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setSelectedId(car.id);
                }}
                className={`group text-left rounded-xl overflow-hidden border transition-all cursor-pointer flex flex-col ${
                  selected
                    ? 'bg-[#161D2B]/92 backdrop-blur-xl border-amber-500 shadow-[0_0_24px_rgba(245,158,11,0.2)]'
                    : 'bg-[#0F131C]/78 backdrop-blur-xl border-white/12 hover:border-white/30'
                }`}
              >
                {/* Vehicle Visual Preview Frame */}
                <div className="relative h-36 w-full bg-gradient-to-b from-[#151B27] via-[#0E121B] to-[#090B10] border-b border-white/10 overflow-hidden">
                  <div
                    className="absolute inset-0 opacity-25"
                    style={{
                      background: `radial-gradient(circle at 50% 65%, ${cardCustom.paintColor}, transparent 68%)`,
                    }}
                  />
                  <CarPreviewCanvas
                    car={car}
                    customization={cardCustom}
                    viewMode="side"
                    autoSpin={selected}
                    headlightsOn={selected}
                    showFloorRing
                    scale={1.85}
                  />
                  <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between text-[11px]">
                    <span className={`font-semibold ${rarityColorClass(car.rarity)}`}>{car.rarity}</span>
                    {owned ? (
                      <span className="text-emerald-400 font-semibold">Owned</span>
                    ) : locked ? (
                      <span className="text-amber-400 font-mono-tabular">{car.unlockRep.toLocaleString()} REP</span>
                    ) : (
                      <span className="text-white font-mono-tabular font-bold">${car.price.toLocaleString()}</span>
                    )}
                  </div>
                </div>

                {/* Vehicle Identity & Full Key Telemetry */}
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-[11px] text-slate-400">
                      {car.brand} · {car.category}
                    </div>
                    <div className="font-display text-2xl font-bold text-white leading-tight mt-0.5">
                      {car.name}
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-white/10 text-[10px] text-slate-400 font-mono-tabular text-center">
                    <div>
                      <div>SPD</div>
                      <div className="text-white font-bold text-xs">{car.baseStats.maxSpeed}</div>
                    </div>
                    <div>
                      <div>ACC</div>
                      <div className="text-white font-bold text-xs">{car.baseStats.acceleration}</div>
                    </div>
                    <div>
                      <div>HND</div>
                      <div className="text-white font-bold text-xs">{car.baseStats.handling}</div>
                    </div>
                    <div>
                      <div>BRK</div>
                      <div className="text-white font-bold text-xs">{car.baseStats.braking}</div>
                    </div>
                    <div>
                      <div>N2O</div>
                      <div className="text-amber-400 font-bold text-xs">{car.baseStats.nitroCapacity}</div>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right 5 Cols: Interactive Multi-Environment Showroom Inspector */}
        <div className="lg:col-span-5 bg-[#0F131C]/82 backdrop-blur-xl border border-white/14 rounded-2xl p-5 space-y-5 sticky top-24 shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
          {/* Interactive Showroom Stage */}
          <div className="h-[290px] rounded-xl bg-[#090B10] border border-white/12 overflow-hidden relative">
            <img
              src={currentBackdrop.src}
              alt={currentBackdrop.label}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-55 transition-opacity duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090B10]/90 via-transparent to-[#090B10]/55" />

            <div className="relative z-10 w-full h-full">
              <CarPreviewCanvas
                car={inspected}
                customization={inspectedCustom}
                viewMode={viewMode}
                scale={viewMode === 'side' ? 2.55 : viewMode === 'turntable' ? 2.3 : 2.75}
                headlightsOn={headlightsOn}
                revving={revving}
                autoSpin
              />
            </div>

            {/* Top Angle Bar */}
            <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-[#0B0D11]/80 backdrop-blur-md p-1 rounded-lg border border-white/12">
                {VIEW_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setViewMode(m.id);
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                      viewMode === m.id ? 'bg-amber-500 text-black' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setHeadlightsOn((v) => !v);
                  }}
                  className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                    headlightsOn
                      ? 'bg-amber-500/25 border-amber-500/60 text-amber-300'
                      : 'bg-[#0B0D11]/80 border-white/12 text-slate-400'
                  }`}
                  title="Toggle Headlights"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={triggerRev}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B0D11]/85 hover:bg-[#19202D] border border-white/15 text-[11px] font-semibold text-white cursor-pointer"
                  title="Test Engine & Exhaust Flames"
                >
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <span>Rev</span>
                </button>
                <button
                  type="button"
                  onClick={() => soundEngine.playRevPreview(inspected.engineProfile)}
                  className="p-1.5 rounded-lg bg-[#0B0D11]/85 hover:bg-[#19202D] border border-white/15 text-slate-200 cursor-pointer"
                  title="Engine Audio Preview"
                >
                  <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                </button>
              </div>
            </div>

            {/* Bottom Environment Switcher */}
            <div className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 bg-[#0B0D11]/80 backdrop-blur-md p-1 rounded-lg border border-white/12">
                {SHOWROOM_BACKDROPS.map((env) => (
                  <button
                    key={env.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setBackdropId(env.id);
                    }}
                    className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                      backdropId === env.id ? 'bg-white/18 text-white font-semibold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {env.label}
                  </button>
                ))}
              </div>
              {viewMode === 'turntable' && (
                <span className="text-[10px] text-slate-300 bg-[#0B0D11]/75 px-2 py-1 rounded border border-white/10">
                  Drag to rotate
                </span>
              )}
            </div>
          </div>

          {/* Identity & Price Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-medium text-slate-300">
                <span className={rarityColorClass(inspected.rarity)}>{inspected.rarity}</span>
                <span className="mx-1.5 text-white/25">·</span>
                <span className="text-amber-400">{inspected.category}</span>
                <span className="mx-1.5 text-white/25">·</span>
                <span>{inspected.engineProfile.replace('_', ' ')}</span>
              </div>
              <h2 className="font-display text-3xl font-extrabold text-white leading-none">
                {inspected.brand} {inspected.name}
              </h2>
            </div>

            <div className="text-right shrink-0">
              <div className="text-[10px] text-slate-400">Showroom Price</div>
              <div className="font-mono-tabular text-lg font-bold text-white">
                {inspected.price === 0 ? 'Starter' : `$${inspected.price.toLocaleString()}`}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">{inspected.description}</p>

          {/* Full Performance Telemetry */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 pt-3 border-t border-white/10 text-xs">
            {(
              [
                ['Max Speed', inspected.baseStats.maxSpeed],
                ['Acceleration', inspected.baseStats.acceleration],
                ['Handling', inspected.baseStats.handling],
                ['Braking', inspected.baseStats.braking],
                ['Nitro Performance', inspected.baseStats.nitroCapacity],
                ['Durability', inspected.baseStats.durability],
              ] as const
            ).map(([label, val]) => (
              <div key={label} className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-300">{label}</span>
                  <span className="font-mono-tabular font-bold text-white">{val}</span>
                </div>
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.min(100, val)}%` }} />
                </div>
              </div>
            ))}
          </div>

          {/* Customization Options Summary */}
          <div className="p-3 rounded-xl bg-[#0B0D11]/65 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Available Customisation & Tuning
              </span>
              {isOwned && onOpenGarage && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    onSelectCar(inspected.id);
                    onOpenGarage();
                  }}
                  className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  Open in Garage →
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Supports 7 Stage-5 mechanical upgrades plus Two-Tone/Chroma/Carbon/Pearl resprays, 5 Rim styles, Carbon Wings, Widebody Kits, Splitters, Underbody Neon, Flames/Camo/Drift Liveries & Titanium Exhausts.
            </p>
          </div>

          {/* Purchase / Drive CTA */}
          {isOwned ? (
            <button
              type="button"
              disabled={isActive}
              onClick={() => {
                soundEngine.playUiClick();
                onSelectCar(inspected.id);
              }}
              className={`w-full py-3.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                isActive
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 cursor-default'
                  : 'bg-amber-500 hover:bg-amber-400 text-black'
              }`}
            >
              {isActive && <Check className="w-4 h-4" />}
              <span>{isActive ? 'Currently Active Vehicle' : 'Select & Drive This Vehicle'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!repMet || !cashMet}
              onClick={() => onBuyCar(inspected)}
              className={`w-full py-3.5 rounded-lg text-xs font-bold font-mono-tabular cursor-pointer transition-colors ${
                !repMet || !cashMet
                  ? 'bg-white/5 text-slate-500 cursor-not-allowed'
                  : 'bg-amber-500 hover:bg-amber-400 text-black shadow-[0_0_24px_rgba(245,158,11,0.28)]'
              }`}
            >
              {!repMet
                ? `Requires ${inspected.unlockRep.toLocaleString()} REP to Unlock`
                : !cashMet
                  ? `Need $${inspected.price.toLocaleString()} Cash`
                  : `Purchase ${inspected.name} — $${inspected.price.toLocaleString()}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
