import { ArrowUp, CircleStop, Flame, Pause, Play, RotateCcw, Swords, Trophy, Wind } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { musicPlayer } from '../audio/musicPlayer';
import { soundEngine } from '../audio/soundEngine';
import { CARS, createDefaultCustomization } from '../data/cars';
import { ENVIRONMENTS } from '../data/environments';
import { CHAMPIONSHIPS, RIVALS } from '../data/rivals';
import { HudSnapshot, RaceEngine } from '../engine/raceEngine';
import { CarCustomization, GameSettings, PlayerSaveData, RaceConfig, RaceResult } from '../types/game';
import { ActiveInputMode, detectDevice, shouldUseTouchControls } from '../utils/deviceDetection';
import { AvatarPortrait } from './AvatarPortrait';
import { CarPreviewCanvas } from './CarPreviewCanvas';
import { MusicPlayerBar } from './MusicPlayerBar';
import { TutorialOverlay } from './TutorialOverlay';

interface RaceViewProps {
  config: RaceConfig;
  save: PlayerSaveData;
  onUpdateSettings: (next: GameSettings) => void;
  onCompleteRace: (config: RaceConfig, result: RaceResult) => RaceResult;
  onNextChampionshipRound: (nextConfig: RaceConfig) => void;
  onExitToHub: () => void;
  onReturnToLobby?: () => void;
}

function formatTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const whole = Math.floor(rem);
  const ms = Math.floor((rem - whole) * 100);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

export function RaceView({
  config,
  save,
  onUpdateSettings,
  onCompleteRace,
  onNextChampionshipRound,
  onExitToHub,
  onReturnToLobby,
}: RaceViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RaceEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<RaceResult | null>(null);
  const [runNonce, setRunNonce] = useState(0);
  const [rivalIntroOpen, setRivalIntroOpen] = useState<boolean>(Boolean(config.rivalId));

  const env = useMemo(() => ENVIRONMENTS.find((e) => e.id === config.environmentId) || ENVIRONMENTS[0], [config.environmentId]);
  const activeRival = useMemo(() => (config.rivalId ? RIVALS.find((r) => r.id === config.rivalId) || null : null), [config.rivalId]);
  const rivalCar = useMemo(() => (activeRival ? CARS.find((c) => c.id === activeRival.carId) || CARS[2] : null), [activeRival]);
  const rivalCarCustom: CarCustomization | null = useMemo(() => {
    if (!activeRival || !rivalCar) return null;
    return {
      ...createDefaultCustomization(rivalCar),
      ...(activeRival.carCustom || {}),
      paintColor: activeRival.carColor,
      neonColor: activeRival.carNeon,
    };
  }, [activeRival, rivalCar]);

  const [deviceInfo] = useState(() => detectDevice());
  const [inputOverride, setInputOverride] = useState<ActiveInputMode | null>(null);
  const activePointersRef = useRef<Record<keyof RaceEngine['touchInput'], Set<number>>>({
    throttle: new Set(),
    brake: new Set(),
    left: new Set(),
    right: new Set(),
    drift: new Set(),
    nitro: new Set(),
  });

  const showTouchControls = useMemo(
    () => shouldUseTouchControls(save.settings.touchControls, deviceInfo, inputOverride),
    [save.settings.touchControls, deviceInfo, inputOverride]
  );

  // Dynamically respect actual input device in 'auto' mode (e.g. plugging keyboard into tablet)
  useEffect(() => {
    if (save.settings.touchControls !== 'auto') {
      setInputOverride(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        setInputOverride('keyboard');
      }
    };
    const onTouch = () => {
      if (deviceInfo.isTouchPrimary) {
        setInputOverride('touch');
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('touchstart', onTouch, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('touchstart', onTouch);
    };
  }, [save.settings.touchControls, deviceInfo.isTouchPrimary]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setPaused(false);
    setResult(null);

    const engine = new RaceEngine(canvas, config, save, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onPauseToggle: () => {
        setPaused((prev) => {
          const next = !prev;
          engine.setPaused(next);
          return next;
        });
      },
      onFinish: (rawResult) => {
        const enriched = onCompleteRace(config, rawResult);
        setResult(enriched);
      },
    });

    engineRef.current = engine;
    engine.start();

    let introTimer: number | undefined;
    if (config.rivalId) {
      setRivalIntroOpen(true);
      engine.setPaused(true);
      introTimer = window.setTimeout(() => {
        setRivalIntroOpen(false);
        engine.setPaused(false);
      }, 2800);
    } else {
      setRivalIntroOpen(false);
    }

    return () => {
      if (introTimer) window.clearTimeout(introTimer);
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, runNonce]);

  // Apply live graphics, FPS cap, audio & HUD changes without restarting the race
  useEffect(() => {
    engineRef.current?.updateSettings(save.settings);
  }, [save.settings]);

  useEffect(() => {
    if (result) {
      musicPlayer.setSection('victory', true);
      return;
    }
    const raceSection =
      config.mode === 'rival_battle' || config.rivalId
        ? 'rival'
        : config.mode === 'championship'
          ? 'championship'
          : 'race';
    musicPlayer.setSection(raceSection, true);
  }, [config.mode, config.rivalId, config.environmentId, runNonce, result]);

  const togglePause = () => {
    if (result) return;
    soundEngine.playUiClick();
    setPaused((prev) => {
      const next = !prev;
      engineRef.current?.setPaused(next);
      return next;
    });
  };

  const handleRestart = () => {
    soundEngine.playUiClick();
    setRunNonce((n) => n + 1);
  };

  const clearAllTouchPointers = () => {
    const map = activePointersRef.current;
    (Object.keys(map) as (keyof RaceEngine['touchInput'])[]).forEach((k) => map[k].clear());
    engineRef.current?.clearTouchInputs();
  };

  useEffect(() => {
    if (paused || result) {
      clearAllTouchPointers();
    }
  }, [paused, result]);

  const bindTouchControl = (key: keyof RaceEngine['touchInput']) => ({
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported
      }
      activePointersRef.current[key].add(e.pointerId);
      if (engineRef.current) engineRef.current.touchInput[key] = true;
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      activePointersRef.current[key].delete(e.pointerId);
      if (activePointersRef.current[key].size === 0 && engineRef.current) {
        engineRef.current.touchInput[key] = false;
      }
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      activePointersRef.current[key].delete(e.pointerId);
      if (activePointersRef.current[key].size === 0 && engineRef.current) {
        engineRef.current.touchInput[key] = false;
      }
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      activePointersRef.current[key].delete(e.pointerId);
      if (activePointersRef.current[key].size === 0 && engineRef.current) {
        engineRef.current.touchInput[key] = false;
      }
    },
  });

  // Static minimap SVG path (recomputed only when track geometry reference changes, not every frame)
  const minimapGeometry = useMemo(() => {
    const trackPath = hud?.trackPath;
    const trackBounds = hud?.trackBounds;
    if (!trackPath || !trackBounds || trackPath.length === 0) return null;
    const { minX, minY, maxX, maxY } = trackBounds;
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const size = 128;
    const pad = 10;
    const scale = Math.min((size - pad * 2) / spanX, (size - pad * 2) / spanY);
    const offX = (size - spanX * scale) * 0.5;
    const offY = (size - spanY * scale) * 0.5;

    const d =
      trackPath
        .map((pt, i) => {
          const px = offX + (pt.x - minX) * scale;
          const py = offY + (pt.y - minY) * scale;
          return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
        })
        .join(' ') + ' Z';

    return { size, d, minX, minY, scale, offX, offY };
  }, [hud?.trackPath, hud?.trackBounds]);

  const minimapData = useMemo(() => {
    if (!minimapGeometry || !hud) return null;
    const { minX, minY, scale, offX, offY, size, d } = minimapGeometry;
    const dots = hud.racersMinimap.map((r) => ({
      ...r,
      px: offX + (r.x - minX) * scale,
      py: offY + (r.y - minY) * scale,
    }));
    return { size, d, dots };
  }, [minimapGeometry, hud]);

  const championshipNextConfig = useMemo(() => {
    if (config.mode !== 'championship' || !config.championshipId || result === null) return null;
    const champ = CHAMPIONSHIPS.find((c) => c.id === config.championshipId);
    if (!champ) return null;
    const nextRound = (config.championshipRoundIndex ?? 0) + 1;
    if (nextRound >= champ.events.length) return null;
    const ptsTable = [10, 7, 5, 3, 2, 1];
    const currentPts = (config.championshipStandings?.player ?? 0) + (ptsTable[result.position - 1] ?? 1);
    return {
      mode: 'championship' as const,
      environmentId: champ.events[nextRound].environmentId,
      laps: champ.events[nextRound].laps,
      difficulty: champ.difficulty,
      championshipId: champ.id,
      championshipRoundIndex: nextRound,
      championshipStandings: { player: currentPts },
    };
  }, [config, result]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0B0D11] select-none race-viewport-lock">
      {/* Main 2D Canvas */}
      <canvas ref={canvasRef} className="w-full h-full block touch-none" />

      {/* Top HUD Bar */}
      {hud && !result && (
        <div className="pointer-events-none absolute inset-x-0 top-0 p-4 sm:p-5 flex items-start justify-between gap-4">
          {/* Top-Left: Position, Lap & Timers */}
          <div className="bg-[#0B0D11]/80 backdrop-blur-md border border-white/10 rounded-xl px-4 py-3 space-y-1.5 min-w-[195px]">
            <div className="flex items-baseline justify-between gap-4">
              {config.mode !== 'time_trial' && config.mode !== 'drift_challenge' && config.mode !== 'traffic_challenge' ? (
                <div>
                  <span className="text-[11px] text-slate-400 mr-1.5">POS</span>
                  <span className="font-display text-3xl font-extrabold text-amber-400 font-mono-tabular">
                    {hud.position}
                  </span>
                  <span className="text-sm text-slate-400 font-mono-tabular">/{hud.totalRacers}</span>
                </div>
              ) : (
                <div className="text-xs font-semibold text-amber-400">{env.name}</div>
              )}

              <div>
                <span className="text-[11px] text-slate-400 mr-1.5">LAP</span>
                <span className="font-display text-2xl font-bold text-white font-mono-tabular">
                  {hud.lap}/{hud.totalLaps}
                </span>
              </div>
            </div>

            <div className="pt-1 border-t border-white/10 flex items-center justify-between text-xs font-mono-tabular">
              <span className="text-slate-400">TIME</span>
              <span className="text-white font-bold">{formatTime(hud.elapsedSec)}</span>
            </div>
            {hud.bestLapSec !== null && (
              <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                <span className="text-slate-400">BEST LAP</span>
                <span className="text-emerald-400">{formatTime(hud.bestLapSec)}</span>
              </div>
            )}
            {hud.targetDrift !== undefined && (
              <div className="flex items-center justify-between text-xs font-mono-tabular pt-1 border-t border-white/10">
                <span className="text-slate-400">DRIFT</span>
                <span className="text-emerald-400 font-bold">
                  {(hud.driftScore + hud.activeDriftPoints).toLocaleString()} / {hud.targetDrift.toLocaleString()}
                </span>
              </div>
            )}
            {hud.targetTimeSec !== undefined && (
              <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                <span className="text-slate-400">TARGET</span>
                <span className="text-amber-400 font-bold">{formatTime(hud.targetTimeSec)}</span>
              </div>
            )}
            {hud.sectionType !== 'normal' && (
              <div className="flex items-center justify-between text-[11px] font-mono-tabular pt-1 border-t border-white/10">
                <span className="text-slate-400">SECTOR</span>
                <span
                  className={
                    hud.sectionType === 'highway'
                      ? 'text-sky-400 font-semibold'
                      : hud.sectionType === 'tunnel'
                        ? 'text-amber-300 font-semibold'
                        : hud.sectionType === 'bridge'
                          ? 'text-cyan-300 font-semibold'
                          : 'text-orange-400 font-semibold'
                  }
                >
                  {hud.sectionType === 'highway'
                    ? 'HIGHWAY'
                    : hud.sectionType === 'tunnel'
                      ? 'TUNNEL'
                      : hud.sectionType === 'bridge'
                        ? 'BRIDGE'
                        : 'NARROW'}
                </span>
              </div>
            )}
          </div>

          {/* Top-Center: Countdown & Event Banners */}
          <div className="flex flex-col items-center justify-center pt-2">
            {hud.countdown > 0 && (
              <div className="font-display text-7xl sm:text-8xl font-extrabold text-amber-400 drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]">
                {hud.countdown}
              </div>
            )}
            {hud.countdown === 0 && hud.activeBanner && (
              <div className="px-5 py-2 rounded-lg bg-[#0B0D11]/85 border border-amber-500/50 font-display text-2xl sm:text-3xl font-extrabold text-white tracking-wider">
                {hud.activeBanner}
              </div>
            )}
          </div>

          {/* Top-Right: Optional FPS Monitor, Minimap & Pause Button */}
          <div className="flex items-start gap-2.5 sm:gap-3">
            {save.settings.showFpsCounter && hud.perf && (
              <div className="bg-[#0B0D11]/82 backdrop-blur-md border border-white/10 rounded-xl px-2.5 py-1.5 font-mono-tabular text-[10px] leading-tight text-right">
                <div className="flex items-center justify-end gap-1.5">
                  <span
                    className={`font-bold text-xs ${
                      hud.perf.avgFps >= 52
                        ? 'text-emerald-400'
                        : hud.perf.avgFps >= 32
                          ? 'text-amber-400'
                          : 'text-red-400'
                    }`}
                  >
                    {hud.perf.fps} FPS
                  </span>
                  <span className="text-slate-400 uppercase">{hud.perf.preset}</span>
                </div>
                <div className="text-slate-400">
                  {hud.perf.frameMs.toFixed(1)}ms · lo {hud.perf.lowFps}
                  {hud.perf.renderScale < 0.99 ? ` · ${Math.round(hud.perf.renderScale * 100)}%` : ''}
                </div>
              </div>
            )}

            {save.settings.minimapVisible && minimapData && (
              <div className="hidden sm:block bg-[#0B0D11]/80 backdrop-blur-md border border-white/10 rounded-xl p-1.5">
                <svg width={minimapData.size} height={minimapData.size} viewBox={`0 0 ${minimapData.size} ${minimapData.size}`}>
                  <path d={minimapData.d} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="5" strokeLinejoin="round" />
                  {minimapData.dots.map(
                    (dot, idx) =>
                      !dot.eliminated && (
                        <circle
                          key={idx}
                          cx={dot.px}
                          cy={dot.py}
                          r={dot.isPlayer ? 4.5 : 3.2}
                          fill={dot.color}
                          stroke="#0B0D11"
                          strokeWidth="1.2"
                        />
                      )
                  )}
                </svg>
              </div>
            )}

            {showTouchControls && !result && (
              <button
                type="button"
                onClick={() => engineRef.current?.triggerRecover()}
                className="pointer-events-auto p-3 rounded-xl bg-[#0B0D11]/85 hover:bg-[#191E2A] border border-white/15 text-amber-300 cursor-pointer"
                aria-label="Recover Car to Track"
                title="Recover car to track"
              >
                <RotateCcw className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={togglePause}
              className="pointer-events-auto p-3 rounded-xl bg-[#0B0D11]/85 hover:bg-[#191E2A] border border-white/15 text-white cursor-pointer"
              aria-label="Pause Race"
            >
              <Pause className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Interactive Device-Adaptive Tutorial Overlay */}
      {hud?.tutorial?.active && !paused && !result && (
        <TutorialOverlay
          tutorial={hud.tutorial}
          isTouchMode={showTouchControls}
          onSkipStep={() => engineRef.current?.skipTutorialStep()}
          onSkipTutorial={() => {
            soundEngine.playUiClick();
            if (config.tutorial) {
              const skippedResult: RaceResult = {
                finished: true,
                won: true,
                position: 1,
                totalRacers: 1,
                totalTimeSec: hud.elapsedSec,
                bestLapSec: hud.bestLapSec,
                driftScore: hud.driftScore,
                nearMisses: hud.nearMisses,
                overtakes: hud.overtakes,
                topSpeedKmh: 0,
                cashEarned: 0,
                repEarned: 0,
                xpEarned: 0,
                bonusReasons: [],
              };
              onCompleteRace(config, skippedResult);
            }
            onExitToHub();
          }}
          onRestart={handleRestart}
        />
      )}

      {/* Bottom HUD: Live Drift Counter (Left) & Speedometer / Nitro / Durability (Right) */}
      {hud && !result && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3 sm:p-5 flex items-end justify-between gap-4 z-10">
          {/* Bottom-Left: Active Drift / Near Miss */}
          <div className={showTouchControls ? 'mb-40 sm:mb-44' : 'mb-2 sm:mb-0'}>
            {(hud.activeDriftPoints > 25 || hud.driftScore > 0) && (
              <div className="bg-[#0B0D11]/82 backdrop-blur-md border border-white/10 rounded-xl px-4 py-2.5 space-y-0.5">
                <div className="text-[11px] text-slate-400 font-mono-tabular">
                  TOTAL DRIFT: <span className="text-white font-bold">{hud.driftScore.toLocaleString()}</span>
                </div>
                {hud.activeDriftPoints > 25 && (
                  <div className="font-display text-2xl font-extrabold text-emerald-400 font-mono-tabular">
                    +{hud.activeDriftPoints.toLocaleString()} <span className="text-amber-400">×{hud.driftMultiplier}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom-Right: Tachometer, Speed, Nitro & Durability */}
          <div
            className={`${showTouchControls ? 'mb-40 sm:mb-44' : 'mb-2 sm:mb-0'} bg-[#0B0D11]/84 backdrop-blur-md border border-white/10 rounded-xl px-4 sm:px-5 py-3 min-w-[180px] sm:min-w-[235px] space-y-2`}
          >
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <span className="font-display text-4xl sm:text-5xl font-extrabold text-white font-mono-tabular leading-none">
                  {hud.speedKmh}
                </span>
                <span className="text-xs text-slate-400 ml-1.5">KM/H</span>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-400">GEAR</div>
                <div className="font-display text-2xl font-bold text-amber-400 font-mono-tabular leading-none">
                  G{hud.gear}
                </div>
              </div>
            </div>

            {/* RPM Bar */}
            <div className="space-y-1">
              <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${hud.rpmNorm > 0.86 ? 'bg-red-500' : 'bg-amber-400'}`}
                  style={{ width: `${Math.round(hud.rpmNorm * 100)}%` }}
                />
              </div>
            </div>

            {/* Nitro & Durability */}
            <div className="grid grid-cols-2 gap-3 pt-0.5 text-[10px] font-mono-tabular">
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>NITRO</span>
                  <span className={hud.nitroActive ? 'text-sky-400 font-bold' : 'text-slate-300'}>
                    {Math.round(hud.nitroNorm * 100)}%
                  </span>
                </div>
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-75 ${hud.nitroActive ? 'bg-sky-400' : 'bg-sky-500/80'}`}
                    style={{ width: `${Math.round(hud.nitroNorm * 100)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>CHASSIS</span>
                  <span className={hud.durabilityNorm < 0.35 ? 'text-red-400 font-bold' : 'text-slate-300'}>
                    {Math.round(hud.durabilityNorm * 100)}%
                  </span>
                </div>
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${hud.durabilityNorm < 0.35 ? 'bg-red-500' : 'bg-emerald-500'}`}
                    style={{ width: `${Math.round(hud.durabilityNorm * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PC/Laptop Mode: Minimal subtle keyboard legend (ZERO mobile action buttons!) */}
      {hud && !paused && !result && !showTouchControls && (
        <div className="pointer-events-none absolute bottom-3 inset-x-0 flex justify-center z-10 px-3">
          <div className="hidden md:flex items-center gap-3 px-3.5 py-1.5 rounded-lg bg-[#0B0D11]/55 backdrop-blur-sm border border-white/8 text-[10px] font-mono-tabular text-slate-300">
            <span><strong className="text-white">WASD / ↑↓←→</strong> Drive</span>
            <span className="text-white/20">·</span>
            <span><strong className="text-sky-300">SPACE</strong> Nitro</span>
            <span className="text-white/20">·</span>
            <span><strong className="text-emerald-300">SHIFT/C/E</strong> Drift</span>
            <span className="text-white/20">·</span>
            <span><strong className="text-amber-300">R</strong> Recover</span>
            <span className="text-white/20">·</span>
            <span><strong className="text-white">P/ESC</strong> Pause</span>
          </div>
        </div>
      )}

      {/* Mobile / Tablet Touch Controls ONLY (multi-touch pointer capture, zero overlap) */}
      {hud && !paused && !result && showTouchControls && (
        <div className="absolute inset-x-0 bottom-0 p-3 sm:p-5 flex items-end justify-between pointer-events-none z-20 race-viewport-lock">
          {/* Bottom-Left: Large Ergonomic Steering Pads */}
          <div className="flex items-center gap-3 pointer-events-auto">
            <button
              type="button"
              aria-label="Steer Left"
              {...bindTouchControl('left')}
              className={`w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-2xl border-2 font-display text-3xl font-bold flex items-center justify-center touch-none transition-colors ${
                hud.inputState.left
                  ? 'bg-amber-500 text-black border-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.5)]'
                  : 'bg-[#0B0D11]/78 text-white border-white/25'
              }`}
            >
              ◀
            </button>
            <button
              type="button"
              aria-label="Steer Right"
              {...bindTouchControl('right')}
              className={`w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-2xl border-2 font-display text-3xl font-bold flex items-center justify-center touch-none transition-colors ${
                hud.inputState.right
                  ? 'bg-amber-500 text-black border-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.5)]'
                  : 'bg-[#0B0D11]/78 text-white border-white/25'
              }`}
            >
              ▶
            </button>
          </div>

          {/* Bottom-Right: Nitro & Drift stacked above Brake & Gas */}
          <div className="pointer-events-auto flex flex-col items-end gap-2.5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Activate Nitro"
                {...bindTouchControl('nitro')}
                className={`relative overflow-hidden w-[72px] h-14 sm:w-20 sm:h-15 rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 touch-none transition-colors ${
                  hud.nitroActive || hud.inputState.nitro
                    ? 'bg-sky-400 text-black border-sky-200 shadow-[0_0_20px_rgba(56,189,248,0.55)]'
                    : hud.nitroNorm > 0.08
                      ? 'bg-sky-500/25 text-sky-200 border-sky-400/55'
                      : 'bg-[#11151E]/85 text-slate-500 border-white/12'
                }`}
              >
                <div
                  className="absolute bottom-0 left-0 h-1 bg-sky-300/90"
                  style={{ width: `${Math.round(hud.nitroNorm * 100)}%` }}
                />
                <Flame className="w-4 h-4 shrink-0" />
                <span className="font-display text-[11px] font-extrabold tracking-wide">NITRO</span>
              </button>

              <button
                type="button"
                aria-label="Handbrake Drift"
                {...bindTouchControl('drift')}
                className={`w-[72px] h-14 sm:w-20 sm:h-15 rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 touch-none transition-colors ${
                  hud.inputState.drift || hud.isDrifting
                    ? 'bg-emerald-500 text-black border-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.45)]'
                    : 'bg-[#11151E]/82 text-slate-100 border-white/22'
                }`}
              >
                <Wind className="w-4 h-4 shrink-0" />
                <span className="font-display text-[11px] font-extrabold tracking-wide">DRIFT</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Brake or Reverse"
                {...bindTouchControl('brake')}
                className={`w-[72px] h-16 sm:w-20 sm:h-[72px] rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 touch-none transition-colors ${
                  hud.inputState.brake
                    ? 'bg-red-500 text-white border-red-200 shadow-[0_0_16px_rgba(239,68,68,0.45)]'
                    : 'bg-red-500/20 text-red-200 border-red-400/45'
                }`}
              >
                <CircleStop className="w-5 h-5 shrink-0" />
                <span className="font-display text-[11px] font-extrabold tracking-wide">BRAKE</span>
              </button>

              <button
                type="button"
                aria-label="Accelerate Gas"
                {...bindTouchControl('throttle')}
                className={`w-20 h-16 sm:w-24 sm:h-[72px] rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 touch-none transition-colors ${
                  hud.inputState.throttle
                    ? 'bg-amber-500 text-black border-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.55)]'
                    : 'bg-amber-500/30 text-amber-100 border-amber-400/65'
                }`}
              >
                <ArrowUp className="w-5 h-5 shrink-0" />
                <span className="font-display text-xs font-extrabold tracking-wide">GAS</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pre-Race Rival Showdown Presentation */}
      {rivalIntroOpen && activeRival && rivalCar && rivalCarCustom && !result && (
        <div className="absolute inset-0 z-35 bg-[#090B10]/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-amber-500/45 bg-[#10141E]/95 overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.75)] p-6 space-y-5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 text-amber-400 font-bold tracking-wide">
                <Swords className="w-4 h-4" />
                STREET KINGS 2 · RIVAL SHOWDOWN
              </span>
              <span className="text-slate-300 font-mono-tabular">
                {env.city} · {env.name}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              <div className="sm:col-span-4 flex flex-col items-center text-center space-y-2">
                <img
                  src={activeRival.portraitUrl}
                  alt={activeRival.name}
                  referrerPolicy="no-referrer"
                  className="w-28 h-28 rounded-2xl object-cover border-2 border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.3)]"
                />
                <div>
                  <div className="text-[11px] text-amber-400 font-semibold">{activeRival.title}</div>
                  <div className="font-display text-2xl font-extrabold text-white">
                    {activeRival.name} "{activeRival.nickname}"
                  </div>
                  <div className="text-xs font-mono-tabular text-slate-400">Record {activeRival.record}</div>
                </div>
              </div>

              <div className="sm:col-span-8 space-y-3">
                <div className="h-32 rounded-xl bg-[#090B10] border border-white/10 relative overflow-hidden">
                  <CarPreviewCanvas
                    car={rivalCar}
                    customization={rivalCarCustom}
                    viewMode="side"
                    headlightsOn
                    revving
                    scale={1.85}
                  />
                  <div className="absolute top-2 left-3 text-xs font-bold text-white">
                    {rivalCar.brand} {rivalCar.name}
                  </div>
                </div>
                <p className="text-xs text-slate-300">{activeRival.drivingTraits}</p>
                <p className="text-xs italic text-amber-300">"{activeRival.quote}"</p>
              </div>
            </div>

            <div className="flex items-center justify-end pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick(780);
                  setRivalIntroOpen(false);
                  engineRef.current?.setPaused(false);
                }}
                className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs cursor-pointer"
              >
                Start Duel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {paused && !rivalIntroOpen && !result && (
        <div className="absolute inset-0 z-30 bg-[#0B0D11]/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-md bg-[#131720] border border-white/10 rounded-xl p-6 space-y-5 my-auto">
            <div>
              <p className="text-xs text-amber-400">
                STREET KINGS 2 · {env.name}
                {config.multiplayer ? ' · LIVE MULTIPLAYER' : ''}
              </p>
              <h2 className="font-display text-3xl font-extrabold text-white">
                {config.multiplayer ? 'Match Menu' : 'Race Paused'}
              </h2>
              {config.multiplayer && (
                <p className="text-xs text-slate-400 mt-1">
                  Live race stays active while menu is open. Leaving forfeits match rewards.
                </p>
              )}
            </div>

            <MusicPlayerBar settings={save.settings} onUpdateSettings={onUpdateSettings} variant="compact" />

            {!showTouchControls && (
              <div className="rounded-lg bg-[#0B0D11] border border-white/10 p-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                <div className="flex justify-between"><span className="text-slate-400">Drive</span><span className="font-mono-tabular text-white font-semibold">WASD / Arrows</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Nitro</span><span className="font-mono-tabular text-sky-300 font-semibold">Space</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Drift</span><span className="font-mono-tabular text-emerald-300 font-semibold">Shift / C / E</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Brake/Rev</span><span className="font-mono-tabular text-red-300 font-semibold">S / ↓</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Recover</span><span className="font-mono-tabular text-amber-300 font-semibold">R</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Pause</span><span className="font-mono-tabular text-white font-semibold">P / Esc</span></div>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={togglePause}
                className="w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume Race</span>
              </button>
              {!config.multiplayer && (
                <button
                  type="button"
                  onClick={handleRestart}
                  className="w-full py-3 rounded-lg bg-[#1A202C] hover:bg-[#232B3A] text-white font-semibold text-sm border border-white/10 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Restart</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onExitToHub();
                }}
                className="w-full py-3 rounded-lg bg-transparent hover:bg-white/5 text-slate-300 font-semibold text-sm border border-white/10 cursor-pointer"
              >
                {config.multiplayer ? 'Leave Online Race' : 'Quit to Hub'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Race Results Screen */}
      {result && (
        <div className="absolute inset-0 z-40 bg-[#0B0D11]/88 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-[#131720] border border-white/10 rounded-xl p-6 sm:p-7 space-y-5 my-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-amber-400">
                  STREET KINGS 2 · {env.name} · {config.mode.replace('_', ' ').toUpperCase()}
                </p>
                <h2 className="font-display text-4xl font-extrabold text-white mt-0.5">
                  {result.eliminated
                    ? 'Eliminated'
                    : result.won
                      ? 'Victory'
                      : `Finished P${result.position}`}
                </h2>
              </div>
              {result.won && <Trophy className="w-10 h-10 text-amber-400 shrink-0" />}
            </div>

            {result.trophyAwarded && (
              <div className="p-3.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-xs font-semibold text-amber-300">
                Championship Complete! Trophy Awarded: {result.trophyAwarded}
              </div>
            )}

            {/* Telemetry Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#0B0D11] p-4 rounded-lg border border-white/8 text-center">
              <div>
                <div className="text-[11px] text-slate-400">Total Time</div>
                <div className="font-mono-tabular font-bold text-sm text-white mt-0.5">
                  {formatTime(result.totalTimeSec)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Top Speed</div>
                <div className="font-mono-tabular font-bold text-sm text-white mt-0.5">{result.topSpeedKmh} km/h</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Drift Score</div>
                <div className="font-mono-tabular font-bold text-sm text-emerald-400 mt-0.5">
                  {result.driftScore.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">
                  {result.medal && result.medal !== 'None' ? 'Medal' : 'Near Misses'}
                </div>
                <div className="font-mono-tabular font-bold text-sm text-amber-400 mt-0.5">
                  {result.medal && result.medal !== 'None' ? result.medal : result.nearMisses}
                </div>
              </div>
            </div>

            {/* Multiplayer Authoritative Standings Table */}
            {result.multiplayerSummary && (
              <div className="space-y-2 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Final Online Standings</span>
                  <span className="font-mono-tabular uppercase">
                    {result.multiplayerSummary.mode.replace('_', ' ')}
                  </span>
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {result.multiplayerSummary.results.map((entry) => {
                    const isLocal = entry.uid === config.multiplayer?.localUid;
                    return (
                      <div
                        key={entry.uid}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs border ${
                          isLocal
                            ? 'bg-amber-500/12 border-amber-500/40 text-white'
                            : 'bg-[#0B0D11]/80 border-white/8 text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono-tabular font-bold text-amber-400 w-5">P{entry.position}</span>
                          <AvatarPortrait avatarId={entry.avatarId} size={24} rounded="lg" showFrame />
                          <span className="font-semibold truncate">{entry.username}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 font-mono-tabular">
                          <span className={entry.pointsDelta >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                            {entry.pointsDelta >= 0 ? `+${entry.pointsDelta}` : entry.pointsDelta} PTS
                          </span>
                          <span className="text-slate-200 w-16 text-right">
                            {entry.dnf || entry.finishTimeMs === null ? 'DNF' : formatTime(entry.finishTimeMs / 1000)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Earnings Breakdown */}
            <div className="space-y-2 border-t border-white/10 pt-4">
              {result.bonusReasons.map((b) => (
                <div key={b.label} className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{b.label}</span>
                  <span className="font-mono-tabular text-emerald-400 font-semibold">+${b.amount.toLocaleString()}</span>
                </div>
              ))}
              <div className="flex items-center justify-between text-sm font-bold pt-2 border-t border-white/10">
                <span className="text-white">Total Rewards</span>
                <span className="font-mono-tabular text-emerald-400">
                  +${result.cashEarned.toLocaleString()} · +{result.repEarned} REP
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-3 pt-1">
              {result.multiplayerSummary && onReturnToLobby ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick(780);
                    onReturnToLobby();
                  }}
                  className="flex-1 py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm cursor-pointer whitespace-nowrap"
                >
                  Return to Lobby
                </button>
              ) : championshipNextConfig ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick(780);
                    onNextChampionshipRound(championshipNextConfig);
                  }}
                  className="flex-1 py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm cursor-pointer whitespace-nowrap"
                >
                  Next Championship Race ({(config.championshipRoundIndex ?? 0) + 2}/3)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRestart}
                  className="flex-1 py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm cursor-pointer whitespace-nowrap"
                >
                  Race Again
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onExitToHub();
                }}
                className="flex-1 py-3 px-4 rounded-lg bg-[#1A202C] hover:bg-[#232B3A] text-white font-semibold text-sm border border-white/10 cursor-pointer whitespace-nowrap"
              >
                Return to Hub
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
