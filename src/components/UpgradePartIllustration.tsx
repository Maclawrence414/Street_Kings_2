import { CarUpgrades } from '../types/game';

interface UpgradePartIllustrationProps {
  partKey: keyof CarUpgrades;
  stage: number; // 0..5
  size?: 'sm' | 'lg';
}

export function UpgradePartIllustration({ partKey, stage, size = 'sm' }: UpgradePartIllustrationProps) {
  const highStage = stage >= 4;
  const midStage = stage >= 2;
  const accent = highStage ? '#F59E0B' : midStage ? '#38BDF8' : '#94A3B8';
  const secondary = highStage ? '#EF4444' : midStage ? '#0EA5E9' : '#475569';
  const cls = size === 'lg' ? 'w-32 h-32' : 'w-14 h-14';

  return (
    <svg viewBox="0 0 120 120" className={`${cls} shrink-0`} aria-hidden="true">
      <defs>
        <linearGradient id={`metal-${partKey}-${size}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="48%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
        <radialGradient id={`glow-${partKey}-${size}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.28" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Subtle technical halo */}
      <circle cx="60" cy="60" r="54" fill={`url(#glow-${partKey}-${size})`} />

      {partKey === 'engine' && (
        <g>
          {/* V8 / Inline Forged Engine Block */}
          <rect x="26" y="42" width="68" height="46" rx="6" fill={`url(#metal-${partKey}-${size})`} stroke="#64748B" strokeWidth="2.5" />
          {/* Valve Covers */}
          <path d="M22 44 L44 26 L76 26 L98 44 Z" fill="#1E293B" stroke={accent} strokeWidth="2.5" />
          {/* Intake Plenum & Velocity Stacks */}
          <rect x="38" y="18" width="44" height="12" rx="4" fill={accent} />
          {[42, 54, 66, 78].map((x) => (
            <circle key={x} cx={x} cy="24" r="3.2" fill="#0F172A" />
          ))}
          {/* Timing Belt & Pulleys */}
          <circle cx="44" cy="66" r="11" fill="#0F172A" stroke="#94A3B8" strokeWidth="3" />
          <circle cx="44" cy="66" r="4" fill={accent} />
          <circle cx="76" cy="62" r="9" fill="#0F172A" stroke="#94A3B8" strokeWidth="2.5" />
          <circle cx="76" cy="62" r="3" fill={accent} />
          <circle cx="60" cy="78" r="6" fill="#0F172A" stroke={secondary} strokeWidth="2" />
          {/* Exhaust Headers */}
          <path d="M26 52 H16 V74 H26 M94 52 H104 V74 H94" fill="none" stroke={highStage ? '#F59E0B' : '#94A3B8'} strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}

      {partKey === 'turbo' && (
        <g>
          {/* Snail Compressor Housing */}
          <path
            d="M60 22 C86 22 98 40 98 62 C98 84 80 98 58 98 C36 98 22 82 22 62 C22 46 32 34 46 30 L46 18 L66 18 Z"
            fill={`url(#metal-${partKey}-${size})`}
            stroke="#94A3B8"
            strokeWidth="2.5"
          />
          {/* Anodized Discharge Pipe */}
          <rect x="46" y="16" width="20" height="14" rx="3" fill={accent} />
          {/* Compressor Inlet */}
          <circle cx="60" cy="62" r="22" fill="#090D16" stroke={accent} strokeWidth="2.5" />
          {/* Turbine Blades */}
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <path
              key={deg}
              d="M60 62 Q68 50 78 58"
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="2.5"
              strokeLinecap="round"
              transform={`rotate(${deg} 60 62)`}
            />
          ))}
          <circle cx="60" cy="62" r="6" fill={accent} />
          {/* Wastegate Actuator */}
          <rect x="82" y="28" width="18" height="12" rx="3" fill={secondary} />
          <line x1="82" y1="34" x2="70" y2="42" stroke="#CBD5E1" strokeWidth="2.5" />
        </g>
      )}

      {partKey === 'tires' && (
        <g>
          {/* Semi-Slick Racing Tire */}
          <circle cx="60" cy="60" r="42" fill="#0B0E14" stroke="#334155" strokeWidth="3" />
          {/* Tread Grooves */}
          <circle cx="60" cy="60" r="36" fill="none" stroke="#1E293B" strokeWidth="7" strokeDasharray="10 5" />
          {/* Sidewall Racing Stripe */}
          <circle cx="60" cy="60" r="29" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="28 12" />
          {/* Forged Alloy Rim */}
          <circle cx="60" cy="60" r="24" fill="#111827" stroke="#CBD5E1" strokeWidth="2.5" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <line
              key={deg}
              x1="60"
              y1="60"
              x2="60"
              y2="37"
              stroke="#E2E8F0"
              strokeWidth="3.5"
              strokeLinecap="round"
              transform={`rotate(${deg} 60 60)`}
            />
          ))}
          <circle cx="60" cy="60" r="7" fill={accent} stroke="#0F172A" strokeWidth="2" />
        </g>
      )}

      {partKey === 'suspension' && (
        <g>
          {/* Top Mount Pillowball */}
          <rect x="40" y="16" width="40" height="10" rx="3" fill={accent} />
          {/* Damper Rod & Body */}
          <rect x="53" y="26" width="14" height="68" rx="4" fill="#1E293B" stroke="#94A3B8" strokeWidth="2" />
          {/* Piggyback Gold Reservoir */}
          <rect x="76" y="28" width="14" height="32" rx="5" fill={accent} stroke="#0F172A" strokeWidth="2" />
          <line x1="67" y1="34" x2="76" y2="34" stroke="#CBD5E1" strokeWidth="3" />
          {/* Helical Coil Spring */}
          {[36, 46, 56, 66, 76].map((y) => (
            <path
              key={y}
              d={`M40 ${y} L80 ${y + 6}`}
              stroke={secondary}
              strokeWidth="5.5"
              strokeLinecap="round"
            />
          ))}
          {/* Lower Fork Mount */}
          <rect x="46" y="92" width="28" height="14" rx="4" fill="#334155" stroke="#94A3B8" strokeWidth="2" />
          <circle cx="60" cy="99" r="3.5" fill="#0F172A" />
        </g>
      )}

      {partKey === 'brakes' && (
        <g>
          {/* Carbon-Ceramic Cross-Drilled Rotor */}
          <circle cx="56" cy="60" r="38" fill="#1E293B" stroke="#94A3B8" strokeWidth="2.5" />
          <circle cx="56" cy="60" r="33" fill="none" stroke="#475569" strokeWidth="1.5" strokeDasharray="3 4" />
          {/* Drilled cooling holes */}
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 56 60)`}>
              <circle cx="56" cy="31" r="2" fill="#090B10" />
              <circle cx="62" cy="37" r="1.8" fill="#090B10" />
            </g>
          ))}
          {/* Rotor Hat */}
          <circle cx="56" cy="60" r="16" fill="#0F172A" stroke="#64748B" strokeWidth="2" />
          <circle cx="56" cy="60" r="6" fill="#334155" />
          {/* 6-Piston Forged Caliper */}
          <path
            d="M72 26 C92 34 98 54 94 76 L76 72 C80 56 76 42 64 36 Z"
            fill={highStage ? '#F59E0B' : '#EF4444'}
            stroke="#0F172A"
            strokeWidth="2.5"
          />
          <circle cx="85" cy="44" r="3" fill="#111827" />
          <circle cx="88" cy="54" r="3" fill="#111827" />
          <circle cx="86" cy="64" r="3" fill="#111827" />
        </g>
      )}

      {partKey === 'transmission' && (
        <g>
          {/* Sequential Gearbox Housing & Dog-Ring Gears */}
          <rect x="20" y="34" width="80" height="52" rx="10" fill={`url(#metal-${partKey}-${size})`} stroke="#64748B" strokeWidth="2.5" />
          {/* Gear Set 1 (Large) */}
          <circle cx="44" cy="60" r="17" fill="#0F172A" stroke={accent} strokeWidth="3.5" strokeDasharray="5 3" />
          <circle cx="44" cy="60" r="7" fill="#334155" />
          {/* Gear Set 2 (Medium) */}
          <circle cx="72" cy="54" r="13" fill="#0F172A" stroke="#CBD5E1" strokeWidth="3" strokeDasharray="4 3" />
          <circle cx="72" cy="54" r="5" fill={accent} />
          {/* Gear Set 3 (Output) */}
          <circle cx="84" cy="74" r="9" fill="#0F172A" stroke={secondary} strokeWidth="2.5" strokeDasharray="3 2" />
          {/* Sequential Shifter Tower */}
          <rect x="52" y="18" width="16" height="16" rx="3" fill="#334155" stroke={accent} strokeWidth="2" />
          <line x1="60" y1="18" x2="60" y2="8" stroke="#E2E8F0" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="60" cy="8" r="4" fill={accent} />
        </g>
      )}

      {partKey === 'nitro' && (
        <g>
          {/* Dual Stage N2O Bottles */}
          {[42, 78].map((bx, idx) => (
            <g key={bx} opacity={idx === 1 && stage < 2 ? 0.45 : 1}>
              <rect
                x={bx - 13}
                y="34"
                width="26"
                height="62"
                rx="10"
                fill={idx === 0 ? '#0284C7' : '#0369A1'}
                stroke="#38BDF8"
                strokeWidth="2.2"
              />
              {/* Bottle Label Stripe */}
              <rect x={bx - 13} y="54" width="26" height="14" fill="#0F172A" />
              <rect x={bx - 9} y="58" width="18" height="6" rx="1.5" fill={accent} />
              {/* Brass Valve & Gauge */}
              <rect x={bx - 5} y="24" width="10" height="10" rx="2" fill="#F59E0B" />
              <circle cx={bx} cy="21" r="4.5" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.5" />
            </g>
          ))}
          {/* Braided High-Flow Feed Line */}
          <path d="M42 26 Q60 12 78 26" fill="none" stroke="#E2E8F0" strokeWidth="3" strokeDasharray="3 2" />
          {/* Solenoid Block */}
          <rect x="52" y="13" width="16" height="9" rx="2" fill={secondary} />
        </g>
      )}
    </svg>
  );
}
