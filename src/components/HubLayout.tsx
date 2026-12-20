import { Settings } from 'lucide-react';
import { ReactNode } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { CARS } from '../data/cars';
import { DRIVER_BUILDS } from '../data/characters';
import { PlayerSaveData } from '../types/game';
import { xpForNextLevel } from '../utils/storage';
import { HubRaceBackground } from './HubRaceBackground';

export type HubTab = 'play' | 'garage' | 'dealership' | 'driver' | 'rivals' | 'stats';

interface HubLayoutProps {
  activeTab: HubTab;
  onSelectTab: (tab: HubTab) => void;
  onOpenSettings: () => void;
  save: PlayerSaveData;
  children: ReactNode;
}

const NAV_ITEMS: { id: HubTab; label: string }[] = [
  { id: 'play', label: 'Race' },
  { id: 'garage', label: 'Garage' },
  { id: 'dealership', label: 'Showroom' },
  { id: 'driver', label: 'Driver' },
  { id: 'rivals', label: 'Rivals & Career' },
  { id: 'stats', label: 'Profile' },
];

export function HubLayout({ activeTab, onSelectTab, onOpenSettings, save, children }: HubLayoutProps) {
  const activeCar = CARS.find((c) => c.id === save.activeCarId) || CARS[0];
  const activeDriver = DRIVER_BUILDS.find((d) => d.id === save.activeDriverId) || DRIVER_BUILDS[0];
  const nextXp = xpForNextLevel(save.level);
  const xpPct = Math.min(100, Math.round((save.xp / nextXp) * 100));

  return (
    <div className="min-h-screen flex flex-col relative bg-[#0B0D11] text-[#F3F4F6]">
      {/* Live Animated Street Racing Scene Running Behind Hub */}
      <HubRaceBackground />

      {/* Strict 3-Zone Translucent Glass Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#0B0D11]/70 backdrop-blur-xl border-b border-white/12 shadow-[0_6px_28px_rgba(0,0,0,0.45)]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onSelectTab('play');
            }}
            className="font-display text-2xl font-extrabold tracking-wider text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
          >
            STREET <span className="text-amber-500">KING 2</span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick(640);
                    onSelectTab(item.id);
                  }}
                  className={`py-1.5 text-sm font-medium transition-all duration-150 whitespace-nowrap shrink-0 border-b-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                    active
                      ? 'text-white border-amber-500'
                      : 'text-slate-300 border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenSettings();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-100 bg-[#161B26]/75 hover:bg-[#1E2535]/90 border border-white/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Settings className="w-3.5 h-3.5 text-amber-500" />
              <span>Settings</span>
            </button>
          </div>
        </div>

        {/* Mobile Nav Row */}
        <div className="md:hidden flex items-center gap-1 overflow-x-auto px-4 pb-2.5 border-t border-white/8 pt-2">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick(640);
                  onSelectTab(item.id);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-amber-500 text-black font-semibold' : 'text-slate-300 hover:text-white bg-[#141821]/75'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Driver Economy & Status Strip (Translucent Glass) */}
      <div className="relative z-20 bg-[#0E121A]/62 backdrop-blur-md border-b border-white/10">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div>
              <span className="text-slate-300 mr-2">Cash</span>
              <span className="font-mono-tabular font-bold text-sm text-emerald-400">
                ${save.cash.toLocaleString()}
              </span>
            </div>
            <span className="text-white/20" aria-hidden="true">/</span>
            <div>
              <span className="text-slate-300 mr-2">Reputation</span>
              <span className="font-mono-tabular font-bold text-sm text-amber-400">
                {save.reputation.toLocaleString()} REP
              </span>
            </div>
            <span className="text-white/20" aria-hidden="true">/</span>
            <div className="flex items-center gap-2.5">
              <span className="text-slate-300">Driver Level</span>
              <span className="font-mono-tabular font-bold text-sm text-white">{save.level}</span>
              <div className="w-20 h-1.5 bg-white/15 rounded-full overflow-hidden" title={`${save.xp} / ${nextXp} XP`}>
                <div className="h-full bg-amber-500 transition-all duration-300" style={{ width: `${xpPct}%` }} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-slate-200">
            <span className="text-slate-300">Driver</span>
            <span className="font-semibold text-white">{activeDriver.name}</span>
            <span className="text-white/25" aria-hidden="true">/</span>
            <span className="text-slate-300">Active Ride</span>
            <span className="font-semibold text-white">
              {activeCar.brand} {activeCar.name}
            </span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span className="text-amber-300/90">{activeCar.category}</span>
          </div>
        </div>
      </div>

      {/* Main Content Floating Above Live Racing Background */}
      <main
        key={activeTab}
        className="relative z-10 flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-fade-in"
      >
        {children}
      </main>
    </div>
  );
}
