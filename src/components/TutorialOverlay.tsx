import { CheckCircle2, FastForward, RotateCcw, SkipForward } from 'lucide-react';
import { TutorialSnapshot, TutorialStepId } from '../types/game';

interface TutorialOverlayProps {
  tutorial: TutorialSnapshot;
  isTouchMode: boolean;
  onSkipStep: () => void;
  onSkipTutorial: () => void;
  onRestart: () => void;
}

const STEP_COPY: Record<
  TutorialStepId,
  {
    title: string;
    pcHint: string;
    touchHint: string;
    keys?: string;
  }
> = {
  accelerate: {
    title: 'Accelerate',
    pcHint: 'Hold W or ↑ to launch your car down the straight.',
    touchHint: 'Hold the amber GAS pedal on the bottom-right.',
    keys: 'W / ↑',
  },
  steer: {
    title: 'Steer Left & Right',
    pcHint: 'Tap A and D (or ← and →) to carve across both lanes.',
    touchHint: 'Tap both ◀ and ▶ steering pads on the bottom-left.',
    keys: 'A / D  or  ← / →',
  },
  brake: {
    title: 'Brake Smoothly',
    pcHint: 'Hold S or ↓ while moving to shed speed before corners.',
    touchHint: 'Tap the red BRAKE button on the bottom-right.',
    keys: 'S / ↓',
  },
  reverse: {
    title: 'Reverse',
    pcHint: 'Stop and keep holding S or ↓ to back up cleanly.',
    touchHint: 'Hold BRAKE until your car starts rolling backward.',
    keys: 'Hold S / ↓',
  },
  drift: {
    title: 'Drift a Corner',
    pcHint: 'While steering at speed, hold Shift (or C / E) to slide.',
    touchHint: 'Steer while holding DRIFT on the bottom-right.',
    keys: 'SHIFT / C / E',
  },
  nitro: {
    title: 'Activate Nitro Boost',
    pcHint: 'Press Space on a straightaway to unleash your nitro tank.',
    touchHint: 'Tap the blue NITRO button to blast forward.',
    keys: 'SPACE',
  },
  overtake: {
    title: 'Overtake a Pace Car',
    pcHint: 'Use clean lines and nitro to pass one of the pace cars ahead.',
    touchHint: 'Steer wide and use GAS + NITRO to pass a pace car ahead.',
  },
  finish: {
    title: 'Complete the Lap',
    pcHint: 'Cross the finish line to complete your training run.',
    touchHint: 'Cross the finish line to complete your training run.',
  },
};

export function TutorialOverlay({
  tutorial,
  isTouchMode,
  onSkipStep,
  onSkipTutorial,
  onRestart,
}: TutorialOverlayProps) {
  const copy = STEP_COPY[tutorial.stepId] || STEP_COPY.finish;
  const pct = Math.round(Math.max(0, Math.min(1, tutorial.stepProgress)) * 100);

  return (
    <div className="pointer-events-none absolute inset-x-0 top-24 sm:top-4 flex justify-center px-3 z-25">
      <div className="pointer-events-auto w-full max-w-md rounded-2xl bg-[#0B0D11]/90 backdrop-blur-md border border-amber-500/45 shadow-[0_14px_40px_rgba(0,0,0,0.55)] px-4 py-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[10px] font-mono-tabular font-bold px-2 py-0.5 rounded bg-amber-500 text-black shrink-0">
              {tutorial.practiceMode ? 'PRACTICE' : 'TUTORIAL'} {tutorial.stepIndex + 1}/{tutorial.totalSteps}
            </span>
            <span className="font-display text-base sm:text-lg font-extrabold text-white truncate">
              {copy.title}
            </span>
          </div>
          {copy.keys && !isTouchMode && (
            <span className="text-[10px] font-mono-tabular font-bold px-2 py-0.5 rounded bg-white/10 border border-white/15 text-amber-300 shrink-0">
              {copy.keys}
            </span>
          )}
        </div>

        <p className="text-xs text-slate-200 leading-snug">
          {isTouchMode ? copy.touchHint : copy.pcHint}
        </p>

        {/* Progress Bar */}
        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-emerald-400 transition-all duration-100"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-[10px] font-mono-tabular text-emerald-400 font-bold w-8 text-right">
            {pct}%
          </span>
        </div>

        {/* Step dots + Controls */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1">
            {Array.from({ length: tutorial.totalSteps }).map((_, idx) => {
              const done = idx < tutorial.stepIndex || tutorial.allComplete;
              const current = idx === tutorial.stepIndex && !tutorial.allComplete;
              return (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all ${
                    done
                      ? 'w-2.5 bg-emerald-400'
                      : current
                        ? 'w-4 bg-amber-400'
                        : 'w-1.5 bg-white/20'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            {tutorial.stepIndex < tutorial.totalSteps - 1 && (
              <button
                type="button"
                onClick={onSkipStep}
                title="Next lesson"
                className="px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-slate-200 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <SkipForward className="w-3 h-3" />
                <span>Next</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRestart}
              title="Restart tutorial"
              className="p-1 rounded-md bg-white/8 hover:bg-white/15 text-slate-300 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onSkipTutorial}
              className="px-2 py-1 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              {tutorial.practiceMode ? (
                <>
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Finish</span>
                </>
              ) : (
                <>
                  <FastForward className="w-3 h-3" />
                  <span>Skip</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
