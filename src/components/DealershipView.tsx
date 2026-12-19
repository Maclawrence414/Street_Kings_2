import { Check, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { CARS, createDefaultCustomization } from '../data/cars';
import { CarDefinition, PlayerSaveData, VehicleCategory } from '../types/game';
import { CarPreviewCanvas } from './CarPreviewCanvas';

interface DealershipViewProps {
  save: PlayerSaveData;
  onBuyCar: (car: CarDefinition) => void;
  onSelectCar: (carId: string) => void;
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

export function DealershipView({ save, onBuyCar, onSelectCar }: DealershipViewProps) {
  const [filter, setFilter] = useState<'All' | VehicleCategory>('All');
  const [selectedId, setSelectedId] = useState<string>(save.activeCarId);

  const filtered = filter === 'All' ? CARS : CARS.filter((c) => c.category === filter);
  const inspected = CARS.find((c) => c.id === selectedId) || CARS[0];

  const isOwned = Boolean(save.ownedCars[inspected.id]);
  const isActive = save.activeCarId === inspected.id;
  const repMet = save.reputation >= inspected.unlockRep;
  const cashMet = save.cash >= inspected.price;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white tracking-wide">Underground Dealership</h1>
          <p className="text-xs text-slate-400">10 specialized chassis across 7 classes · Earn Reputation to unlock exotic and legendary machines</p>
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
                  : 'bg-[#131720] text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Vehicle Grid */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {filtered.map((car) => {
            const owned = Boolean(save.ownedCars[car.id]);
            const selected = inspected.id === car.id;
            const locked = !owned && save.reputation < car.unlockRep;

            return (
              <button
                key={car.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setSelectedId(car.id);
                }}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  selected
                    ? 'bg-[#19202E]/90 backdrop-blur-xl border-amber-500 shadow-[0_0_20px_rgba(245,158,11,0.18)]'
                    : 'bg-[#0F131C]/74 backdrop-blur-xl border-white/12 hover:border-white/28'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <span>{car.category}</span>
                  {owned ? (
                    <span className="text-emerald-400 font-semibold">Owned</span>
                  ) : locked ? (
                    <span className="text-amber-400 font-mono-tabular">{car.unlockRep} REP Req.</span>
                  ) : (
                    <span className="text-white font-mono-tabular">${car.price.toLocaleString()}</span>
                  )}
                </div>

                <div className="font-display text-2xl font-bold text-white">
                  {car.brand} {car.name}
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-[11px] text-slate-400 font-mono-tabular">
                  <div>
                    SPD <span className="text-white font-bold">{car.baseStats.maxSpeed}</span>
                  </div>
                  <div>
                    ACC <span className="text-white font-bold">{car.baseStats.acceleration}</span>
                  </div>
                  <div>
                    HND <span className="text-white font-bold">{car.baseStats.handling}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right 5 Cols: Showroom Inspector */}
        <div className="lg:col-span-5 bg-[#0F131C]/76 backdrop-blur-xl border border-white/12 rounded-2xl p-5 space-y-5 sticky top-24">
          <div className="h-[230px] rounded-lg bg-[#0B0D11] border border-white/10 overflow-hidden relative">
            <CarPreviewCanvas
              car={inspected}
              customization={save.ownedCars[inspected.id]?.customization ?? createDefaultCustomization(inspected)}
              scale={2.25}
              headlightsOn
            />
            <button
              type="button"
              onClick={() => soundEngine.playRevPreview(inspected.engineProfile)}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161B24]/90 hover:bg-[#1E2532] border border-white/15 text-xs font-medium text-slate-200 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-amber-400" />
              <span>Engine Sound</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs text-amber-400 font-medium">
              {inspected.category} · {inspected.engineProfile.replace('_', ' ')}
            </div>
            <h2 className="font-display text-3xl font-extrabold text-white">
              {inspected.brand} {inspected.name}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">{inspected.description}</p>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 pt-2 border-t border-white/10 text-xs">
            {(
              [
                ['Max Speed', inspected.baseStats.maxSpeed],
                ['Acceleration', inspected.baseStats.acceleration],
                ['Handling', inspected.baseStats.handling],
                ['Braking', inspected.baseStats.braking],
                ['Nitro Capacity', inspected.baseStats.nitroCapacity],
                ['Durability', inspected.baseStats.durability],
              ] as const
            ).map(([label, val]) => (
              <div key={label} className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400">{label}</span>
                  <span className="font-mono-tabular font-bold text-white">{val}</span>
                </div>
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.min(100, val)}%` }} />
                </div>
              </div>
            ))}
          </div>

          {isOwned ? (
            <button
              type="button"
              disabled={isActive}
              onClick={() => {
                soundEngine.playUiClick();
                onSelectCar(inspected.id);
              }}
              className={`w-full py-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                isActive
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 cursor-default'
                  : 'bg-amber-500 hover:bg-amber-400 text-black'
              }`}
            >
              {isActive && <Check className="w-4 h-4" />}
              <span>{isActive ? 'Currently Selected' : 'Drive This Vehicle'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!repMet || !cashMet}
              onClick={() => onBuyCar(inspected)}
              className={`w-full py-3 rounded-lg text-xs font-bold font-mono-tabular cursor-pointer transition-colors ${
                !repMet || !cashMet
                  ? 'bg-white/5 text-slate-500 cursor-not-allowed'
                  : 'bg-amber-500 hover:bg-amber-400 text-black'
              }`}
            >
              {!repMet
                ? `Requires ${inspected.unlockRep.toLocaleString()} REP`
                : !cashMet
                  ? `Need $${inspected.price.toLocaleString()} Cash`
                  : `Purchase for $${inspected.price.toLocaleString()}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
