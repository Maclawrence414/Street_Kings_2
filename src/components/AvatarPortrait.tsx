import { memo } from 'react';
import { AvatarDefinition, AvatarRecipe, getAvatarById } from '../data/avatars';

interface AvatarPortraitProps {
  avatarId?: string | null;
  avatar?: AvatarDefinition;
  size?: number;
  className?: string;
  showFrame?: boolean;
  locked?: boolean;
  rounded?: 'full' | 'xl' | 'lg' | '2xl';
}

function renderBackdrop(r: AvatarRecipe, idPrefix: string) {
  switch (r.backdrop) {
    case 'city_skyline':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${idPrefix}-bg)`} />
          <g fill="#07090F" opacity="0.72">
            <rect x="4" y="56" width="14" height="64" />
            <rect x="20" y="42" width="12" height="78" />
            <rect x="34" y="64" width="16" height="56" />
            <rect x="74" y="46" width="15" height="74" />
            <rect x="92" y="34" width="14" height="86" />
            <rect x="108" y="58" width="12" height="62" />
          </g>
          <g fill={r.accent} opacity="0.65">
            <rect x="23" y="48" width="2" height="3" />
            <rect x="27" y="54" width="2" height="3" />
            <rect x="23" y="62" width="2" height="3" />
            <rect x="95" y="42" width="2" height="3" />
            <rect x="100" y="48" width="2" height="3" />
            <rect x="95" y="58" width="2" height="3" />
            <rect x="78" y="54" width="3" height="2" />
          </g>
          <line x1="0" y1="88" x2="120" y2="88" stroke={r.accent} strokeOpacity="0.35" strokeWidth="1" />
        </g>
      );
    case 'checkered':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${idPrefix}-bg)`} />
          <g opacity="0.16" fill="#FFFFFF">
            {[0, 1, 2, 3, 4, 5].map((row) =>
              [0, 1, 2, 3, 4, 5].map((col) =>
                (row + col) % 2 === 0 ? (
                  <rect key={`${row}-${col}`} x={col * 20} y={row * 20} width="20" height="20" />
                ) : null
              )
            )}
          </g>
          <path d="M-10 96 L130 22" stroke={r.accent} strokeWidth="6" strokeOpacity="0.32" />
        </g>
      );
    case 'rain_neon':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${idPrefix}-bg)`} />
          <circle cx="92" cy="28" r="24" fill={r.accent} opacity="0.24" />
          <g stroke={r.accent} strokeOpacity="0.45" strokeWidth="1.2">
            <line x1="12" y1="0" x2="-2" y2="38" />
            <line x1="34" y1="8" x2="18" y2="52" />
            <line x1="68" y1="-4" x2="50" y2="42" />
            <line x1="94" y1="6" x2="78" y2="48" />
            <line x1="112" y1="16" x2="96" y2="62" />
            <line x1="22" y1="48" x2="8" y2="92" />
          </g>
        </g>
      );
    case 'carbon_weave':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${idPrefix}-bg)`} />
          <g opacity="0.22" stroke="#FFFFFF" strokeWidth="1">
            {[0, 12, 24, 36, 48, 60, 72, 84, 96, 108].map((o) => (
              <line key={`a-${o}`} x1={o} y1="0" x2={o - 36} y2="120" />
            ))}
            {[0, 16, 32, 48, 64, 80, 96, 112].map((o) => (
              <line key={`b-${o}`} x1="0" y1={o} x2="120" y2={o + 24} stroke={r.accent} strokeOpacity="0.4" />
            ))}
          </g>
        </g>
      );
    case 'flame_arc':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${idPrefix}-bg)`} />
          <path d="M-8 120 Q28 24 62 72 Q88 18 128 110 L128 124 L-8 124 Z" fill={r.accent} opacity="0.28" />
          <path d="M12 120 Q42 42 74 82 Q98 40 120 120 Z" fill="#FDE047" opacity="0.14" />
        </g>
      );
    case 'cyber_grid':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${idPrefix}-bg)`} />
          <g stroke={r.accent} strokeOpacity="0.32" strokeWidth="0.9">
            <line x1="0" y1="68" x2="120" y2="68" />
            <line x1="0" y1="80" x2="120" y2="80" />
            <line x1="0" y1="96" x2="120" y2="96" />
            <line x1="60" y1="54" x2="0" y2="112" />
            <line x1="60" y1="54" x2="30" y2="120" />
            <line x1="60" y1="54" x2="60" y2="120" />
            <line x1="60" y1="54" x2="90" y2="120" />
            <line x1="60" y1="54" x2="120" y2="112" />
          </g>
          <circle cx="60" cy="34" r="24" fill="none" stroke={r.accent} strokeOpacity="0.45" strokeWidth="1.2" />
        </g>
      );
    case 'sunburst_gold':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${idPrefix}-bg)`} />
          <g opacity="0.22" fill={r.accent}>
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
              <path
                key={deg}
                d="M60 46 L54 -25 L66 -25 Z"
                transform={`rotate(${deg} 60 46)`}
              />
            ))}
          </g>
          <circle cx="60" cy="46" r="26" fill={r.accent} opacity="0.26" />
        </g>
      );
    case 'highway_trails':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${idPrefix}-bg)`} />
          <g strokeWidth="2.4" strokeLinecap="round">
            <line x1="-8" y1="74" x2="54" y2="54" stroke={r.accent} strokeOpacity="0.6" />
            <line x1="-8" y1="86" x2="62" y2="62" stroke="#EF4444" strokeOpacity="0.55" />
            <line x1="128" y1="36" x2="68" y2="56" stroke="#38BDF8" strokeOpacity="0.45" />
            <line x1="128" y1="48" x2="74" y2="64" stroke="#FFFFFF" strokeOpacity="0.35" />
          </g>
        </g>
      );
    case 'touge_mist':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${idPrefix}-bg)`} />
          <path d="M0 78 L26 48 L52 70 L84 36 L120 72 L120 120 L0 120 Z" fill="#070A10" opacity="0.55" />
          <ellipse cx="60" cy="84" rx="68" ry="18" fill={r.accent} opacity="0.16" />
        </g>
      );
    case 'tunnel_rings':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${idPrefix}-bg)`} />
          {[54, 42, 30, 18].map((rad, i) => (
            <circle
              key={rad}
              cx="60"
              cy="48"
              r={rad}
              fill="none"
              stroke={r.accent}
              strokeOpacity={0.14 + i * 0.09}
              strokeWidth={i === 3 ? 2 : 1.2}
            />
          ))}
        </g>
      );
    case 'smoke_plume':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${idPrefix}-bg)`} />
          <circle cx="24" cy="76" r="28" fill="#E2E8F0" opacity="0.1" />
          <circle cx="96" cy="64" r="32" fill={r.accent} opacity="0.16" />
          <circle cx="52" cy="30" r="22" fill="#FFFFFF" opacity="0.08" />
        </g>
      );
    case 'holo_prism':
      return (
        <g>
          <rect width="120" height="120" fill={`url(#${idPrefix}-bg)`} />
          <polygon points="0,120 42,0 68,0 24,120" fill={r.accent} opacity="0.18" />
          <polygon points="62,120 96,0 116,0 82,120" fill="#FFFFFF" opacity="0.12" />
          <circle cx="60" cy="44" r="30" fill={r.accent} opacity="0.18" />
        </g>
      );
  }
}

function getFacePath(shape: AvatarRecipe['faceShape']): string {
  switch (shape) {
    case 'sharp':
      return 'M38,44 C38,24 82,24 82,44 L80,62 C78,74 68,84 60,85 C52,84 42,74 40,62 Z';
    case 'square':
      return 'M38,44 C38,25 82,25 82,44 L81,68 C80,78 72,83 60,84 C48,83 40,78 39,68 Z';
    case 'strong':
      return 'M36,44 C36,24 84,24 84,44 L83,69 C81,80 71,84 60,85 C49,84 39,80 37,69 Z';
    case 'anime':
      return 'M39,46 C39,25 81,25 81,46 L79,61 C76,74 66,82 60,84 C54,82 44,74 41,61 Z';
    case 'slender':
      return 'M40,45 C40,25 80,25 80,45 L79,64 C76,76 68,84 60,85 C52,84 44,76 41,64 Z';
    default:
      return 'M38,45 C38,24 82,24 82,45 L80,65 C77,77 69,84 60,84 C51,84 43,77 40,65 Z';
  }
}

function renderCollar(r: AvatarRecipe) {
  const base = r.outfitColor;
  const trim = r.outfitTrim;
  switch (r.collar) {
    case 'fia_suit':
      return (
        <g>
          <path d="M10,122 L20,94 Q42,84 60,84 Q78,84 100,94 L110,122 Z" fill={base} />
          <path d="M40,86 L60,118 L80,86" fill="none" stroke={trim} strokeWidth="4" />
          <rect x="44" y="83" width="32" height="11" rx="4" fill={base} stroke={trim} strokeWidth="1.5" />
          <path d="M22,96 L32,122 M98,96 L88,122" stroke={trim} strokeOpacity="0.8" strokeWidth="3.5" />
          <rect x="58" y="94" width="4" height="28" fill="#E2E8F0" opacity="0.6" />
        </g>
      );
    case 'hoodie':
      return (
        <g>
          <path d="M10,122 L22,94 Q42,83 60,83 Q78,83 98,94 L110,122 Z" fill={base} />
          <path d="M35,88 Q60,104 85,88 Q74,80 60,82 Q46,80 35,88 Z" fill="#0B0E14" opacity="0.55" />
          <line x1="48" y1="92" x2="46" y2="112" stroke={trim} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="72" y1="92" x2="74" y2="112" stroke={trim} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    case 'fur_collar':
      return (
        <g>
          <path d="M10,122 L20,94 Q42,86 60,86 Q78,86 100,94 L110,122 Z" fill={base} />
          <path d="M28,88 Q36,78 46,86 Q60,98 74,86 Q84,78 92,88 Q82,102 60,106 Q38,102 28,88 Z" fill="#D1D5DB" opacity="0.9" />
          <path d="M34,90 Q60,102 86,90" fill="none" stroke={trim} strokeWidth="1.5" strokeOpacity="0.6" />
        </g>
      );
    case 'cyber_shell':
      return (
        <g>
          <path d="M8,122 L22,92 L42,82 L78,82 L98,92 L112,122 Z" fill={base} />
          <path d="M34,82 L46,102 L74,102 L86,82" fill="none" stroke={trim} strokeWidth="2.2" />
          <polygon points="50,104 70,104 65,120 55,120" fill={trim} opacity="0.24" />
          <line x1="20" y1="100" x2="42" y2="108" stroke={trim} strokeWidth="1.4" strokeOpacity="0.8" />
          <line x1="100" y1="100" x2="78" y2="108" stroke={trim} strokeWidth="1.4" strokeOpacity="0.8" />
        </g>
      );
    case 'trench':
      return (
        <g>
          <path d="M10,122 L20,92 L44,82 L76,82 L100,92 L110,122 Z" fill={base} />
          <path d="M38,84 L50,118 L30,96 Z" fill="#0B0E14" opacity="0.6" />
          <path d="M82,84 L70,118 L90,96 Z" fill="#0B0E14" opacity="0.6" />
          <line x1="42" y1="86" x2="54" y2="116" stroke={trim} strokeWidth="1.4" strokeOpacity="0.6" />
          <line x1="78" y1="86" x2="66" y2="116" stroke={trim} strokeWidth="1.4" strokeOpacity="0.6" />
        </g>
      );
    case 'varsity':
      return (
        <g>
          <path d="M10,122 L20,94 Q42,86 60,86 Q78,86 100,94 L110,122 Z" fill="#E5E7EB" />
          <path d="M26,90 L44,86 L60,114 L76,86 L94,90 L94,122 L26,122 Z" fill={base} />
          <path d="M44,86 Q60,104 76,86" fill="none" stroke={trim} strokeWidth="3.5" />
          <circle cx="78" cy="108" r="5" fill={trim} opacity="0.9" />
        </g>
      );
    case 'vest_tactical':
      return (
        <g>
          <path d="M10,122 L20,94 Q42,86 60,86 Q78,86 100,94 L110,122 Z" fill="#1F242D" />
          <path d="M26,88 L46,88 L46,122 L26,122 Z M74,88 L94,88 L94,122 L74,122 Z" fill={base} />
          <rect x="30" y="102" width="12" height="8" rx="1.5" stroke={trim} strokeWidth="1" fill="#0B0D11" />
          <rect x="78" y="102" width="12" height="8" rx="1.5" stroke={trim} strokeWidth="1" fill="#0B0D11" />
        </g>
      );
    case 'moto_leather':
      return (
        <g>
          <path d="M10,122 L22,94 Q42,85 60,85 Q78,85 98,94 L110,122 Z" fill={base} />
          <path d="M42,86 L58,120 M78,86 L62,120" stroke="#CBD5E1" strokeWidth="1.5" strokeOpacity="0.65" />
          <path d="M36,88 L50,100 L44,86 Z M84,88 L70,100 L76,86 Z" fill="#0A0D13" />
          <line x1="26" y1="98" x2="40" y2="106" stroke={trim} strokeWidth="2" />
        </g>
      );
    default: // bomber
      return (
        <g>
          <path d="M10,122 L20,94 Q42,86 60,86 Q78,86 100,94 L110,122 Z" fill={base} />
          <path d="M40,86 Q60,96 80,86 L78,94 Q60,104 42,94 Z" fill="#0F141D" stroke={trim} strokeWidth="1.4" />
          <line x1="60" y1="94" x2="60" y2="122" stroke="#CBD5E1" strokeWidth="1.8" strokeOpacity="0.7" />
        </g>
      );
  }
}

function renderHairBack(r: AvatarRecipe) {
  if (r.headwear === 'helmet_full' || r.headwear === 'helmet_cyber' || r.headwear === 'helmet_carbon' || r.headwear === 'helmet_rally' || r.headwear === 'helmet_retro' || r.headwear === 'hood_up') {
    return null;
  }
  switch (r.hair) {
    case 'long_flow':
      return <path d="M26,42 C24,78 28,96 36,104 L84,104 C92,96 96,78 94,42 Z" fill={r.hairColor} />;
    case 'twin_tails':
      return (
        <g fill={r.hairColor}>
          <path d="M36,42 C20,48 14,72 18,98 L30,90 C28,70 32,56 40,50 Z" />
          <path d="M84,42 C100,48 106,72 102,98 L90,90 C92,70 88,56 80,50 Z" />
          <circle cx="33" cy="48" r="4" fill={r.hairHighlight} />
          <circle cx="87" cy="48" r="4" fill={r.hairHighlight} />
        </g>
      );
    case 'dreads':
      return (
        <g stroke={r.hairColor} strokeWidth="6" strokeLinecap="round">
          <line x1="34" y1="40" x2="26" y2="86" />
          <line x1="39" y1="42" x2="32" y2="92" />
          <line x1="86" y1="40" x2="94" y2="86" />
          <line x1="81" y1="42" x2="88" y2="92" />
        </g>
      );
    case 'ponytail':
      return <path d="M78,34 C94,34 102,52 96,78 C90,74 84,60 80,46 Z" fill={r.hairColor} />;
    case 'bob_cut':
      return <path d="M30,44 C30,22 90,22 90,44 L92,78 L78,76 L78,48 L42,48 L42,76 L28,78 Z" fill={r.hairColor} />;
    default:
      return null;
  }
}

function renderHairFront(r: AvatarRecipe) {
  if (r.headwear === 'helmet_full' || r.headwear === 'helmet_cyber' || r.headwear === 'helmet_carbon' || r.headwear === 'helmet_rally' || r.headwear === 'helmet_retro' || r.headwear === 'hood_up' || r.headwear === 'cap_forward' || r.headwear === 'beanie') {
    return null;
  }
  switch (r.hair) {
    case 'spiky_anime':
      return (
        <g>
          <path d="M34,46 L28,28 L44,32 L48,14 L60,26 L70,12 L76,28 L92,24 L84,44 L76,36 L68,46 L60,34 L50,46 L42,38 Z" fill={r.hairColor} />
          <path d="M48,18 L56,30 L44,34 Z M70,16 L76,30 L64,28 Z" fill={r.hairHighlight} opacity="0.55" />
        </g>
      );
    case 'mohawk':
      return (
        <g>
          <path d="M48,38 L46,16 L58,10 L68,14 L72,38 Z" fill={r.hairColor} />
          <path d="M54,14 L62,13 L64,34 L54,34 Z" fill={r.hairHighlight} opacity="0.65" />
        </g>
      );
    case 'pompadour':
      return (
        <g>
          <path d="M35,44 C32,20 48,10 68,14 C82,16 86,28 84,44 C76,34 62,32 48,36 C42,38 38,41 35,44 Z" fill={r.hairColor} />
          <path d="M44,22 Q60,15 74,22" fill="none" stroke={r.hairHighlight} strokeWidth="3" strokeLinecap="round" opacity="0.55" />
        </g>
      );
    case 'slick_back':
      return (
        <g>
          <path d="M35,44 C34,20 86,20 85,44 C78,34 68,31 60,32 C52,31 42,34 35,44 Z" fill={r.hairColor} />
          <path d="M42,26 Q60,21 78,26" fill="none" stroke={r.hairHighlight} strokeWidth="2.4" strokeLinecap="round" opacity="0.45" />
        </g>
      );
    case 'side_swept':
      return (
        <g>
          <path d="M34,48 C34,20 86,20 86,44 C82,34 74,30 64,34 L42,46 Z" fill={r.hairColor} />
          <path d="M42,32 Q62,24 76,30" fill="none" stroke={r.hairHighlight} strokeWidth="2.2" opacity="0.5" />
        </g>
      );
    case 'curly_fade':
      return (
        <g fill={r.hairColor}>
          <circle cx="44" cy="28" r="9" />
          <circle cx="56" cy="22" r="10" />
          <circle cx="68" cy="23" r="10" />
          <circle cx="78" cy="29" r="9" />
          <circle cx="50" cy="25" r="3" fill={r.hairHighlight} opacity="0.35" />
        </g>
      );
    case 'buzz':
      return <path d="M38,44 C38,24 82,24 82,44 C76,34 44,34 38,44 Z" fill={r.hairColor} opacity="0.65" />;
    default: // undercut / ponytail / bob / long_flow / twin_tails / dreads
      return (
        <g>
          <path d="M35,46 C34,22 86,22 85,46 C78,34 68,31 58,34 C49,31 41,35 35,46 Z" fill={r.hairColor} />
          <path d="M44,28 Q60,23 76,29" fill="none" stroke={r.hairHighlight} strokeWidth="2.2" strokeLinecap="round" opacity="0.45" />
        </g>
      );
  }
}

function renderHeadwearAndHelmets(r: AvatarRecipe, idPrefix: string) {
  switch (r.headwear) {
    case 'helmet_full':
    case 'helmet_carbon':
      return (
        <g>
          <path
            d="M27,54 C27,20 93,20 93,54 L91,72 C88,85 75,90 60,90 C45,90 32,85 29,72 Z"
            fill={r.headwearColor}
            stroke={r.headwear === 'helmet_carbon' ? r.accent : '#FFFFFF'}
            strokeOpacity={r.headwear === 'helmet_carbon' ? 0.65 : 0.2}
            strokeWidth="1.6"
          />
          {/* Racing center stripe */}
          <path d="M55,22 L65,22 L63,40 L57,40 Z" fill={r.accent} opacity="0.9" />
          {/* Visor */}
          <path
            d="M32,46 Q60,38 88,46 L86,62 Q60,68 34,62 Z"
            fill={`url(#${idPrefix}-visor)`}
            stroke="#0F172A"
            strokeWidth="2"
          />
          {/* Visor specular */}
          <path d="M40,48 Q52,44 66,46 L52,58 L38,57 Z" fill="#FFFFFF" opacity="0.32" />
          {/* Chin vent */}
          <path d="M48,74 L72,74 L69,80 L51,80 Z" fill="#0B0E14" stroke={r.accent} strokeWidth="1" />
        </g>
      );
    case 'helmet_cyber':
      return (
        <g>
          <path
            d="M26,52 L34,26 L60,18 L86,26 L94,52 L88,76 L60,90 L32,76 Z"
            fill={r.headwearColor}
            stroke={r.accent}
            strokeWidth="1.8"
          />
          <path d="M31,48 L60,40 L89,48 L84,65 L60,70 L36,65 Z" fill={`url(#${idPrefix}-visor)`} />
          <line x1="36" y1="53" x2="84" y2="53" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.4" />
          <circle cx="43" cy="57" r="2.2" fill="#FFFFFF" opacity="0.85" />
          <circle cx="77" cy="57" r="2.2" fill="#FFFFFF" opacity="0.85" />
          {/* Aero ear pods */}
          <rect x="22" y="46" width="6" height="18" rx="2" fill={r.accent} opacity="0.8" />
          <rect x="92" y="46" width="6" height="18" rx="2" fill={r.accent} opacity="0.8" />
        </g>
      );
    case 'helmet_rally':
      return (
        <g>
          <path d="M28,54 C28,20 92,20 92,54 L90,74 L78,86 L42,86 L30,74 Z" fill={r.headwearColor} />
          <path d="M32,32 L88,32 L84,26 L36,26 Z" fill={r.accent} />
          <path d="M34,44 Q60,36 86,44 L84,64 L36,64 Z" fill="#0B0F18" />
          <path d="M40,46 Q60,42 80,46 L78,61 L42,61 Z" fill={r.eyewearColor || r.accent} opacity="0.72" />
          <path d="M46,72 L74,72 L70,82 L50,82 Z" fill="#18181B" stroke={r.accent} strokeWidth="1.2" />
        </g>
      );
    case 'helmet_retro':
      return (
        <g>
          <path d="M28,52 C28,18 92,18 92,52 L88,68 L78,66 L78,46 L42,46 L42,66 L32,68 Z" fill={r.headwearColor} />
          <path d="M56,20 L64,20 L64,38 L56,38 Z" fill="#F8FAFC" opacity="0.85" />
          {/* Goggles band */}
          <rect x="30" y="34" width="60" height="8" rx="2" fill="#0B0E14" />
        </g>
      );
    case 'cap_forward':
      return (
        <g>
          <path d="M34,42 C34,20 86,20 86,42 Z" fill={r.headwearColor} />
          <path d="M26,42 Q60,32 94,42 Q76,47 44,47 Z" fill="#0B0E14" stroke={r.accent} strokeWidth="1.2" />
          <circle cx="60" cy="30" r="3" fill={r.accent} />
        </g>
      );
    case 'cap_back':
      return (
        <g>
          <path d="M34,42 C34,20 86,20 86,42 Z" fill={r.headwearColor} />
          <path d="M34,38 Q60,44 86,38 L86,43 Q60,49 34,43 Z" fill={r.accent} opacity="0.85" />
        </g>
      );
    case 'beanie':
      return (
        <g>
          <path d="M34,44 C32,16 88,16 86,44 Z" fill={r.headwearColor} />
          <rect x="33" y="36" width="54" height="10" rx="4" fill="#0B0E14" opacity="0.45" />
          <line x1="46" y1="22" x2="46" y2="36" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="1.5" />
          <line x1="60" y1="18" x2="60" y2="36" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="1.5" />
          <line x1="74" y1="22" x2="74" y2="36" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="1.5" />
        </g>
      );
    case 'bandana':
      return (
        <g>
          <path d="M35,34 Q60,29 85,34 L86,44 Q60,39 34,44 Z" fill={r.headwearColor} />
          <path d="M82,39 L94,46 L90,52 L80,43 Z" fill={r.headwearColor} />
        </g>
      );
    default:
      return null;
  }
}

function renderEyesAndExpression(r: AvatarRecipe) {
  const isHelmetFull =
    r.headwear === 'helmet_full' ||
    r.headwear === 'helmet_cyber' ||
    r.headwear === 'helmet_carbon' ||
    r.headwear === 'helmet_rally';
  if (isHelmetFull) return null;

  const browTilt =
    r.expression === 'fierce' || r.expression === 'intense'
      ? 3.5
      : r.expression === 'focused'
        ? 2
        : r.expression === 'smirk'
          ? 1
          : 0;

  return (
    <g>
      {/* Eyebrows */}
      <path
        d={`M43,${47 - browTilt * 0.4} L55,${47 + browTilt}`}
        stroke="#161920"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d={`M77,${47 - browTilt * 0.4} L65,${47 + browTilt}`}
        stroke="#161920"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* Eyes */}
      <ellipse cx="49.5" cy="54" rx="4.4" ry="3.2" fill="#FFFFFF" />
      <ellipse cx="70.5" cy="54" rx="4.4" ry="3.2" fill="#FFFFFF" />
      <circle cx="49.5" cy="54" r="2.2" fill={r.eyeColor} />
      <circle cx="70.5" cy="54" r="2.2" fill={r.eyeColor} />
      <circle cx="49.5" cy="54" r="1.1" fill="#0B0D11" />
      <circle cx="70.5" cy="54" r="1.1" fill="#0B0D11" />
      <circle cx="50.7" cy="52.8" r="0.8" fill="#FFFFFF" />
      <circle cx="71.7" cy="52.8" r="0.8" fill="#FFFFFF" />
      {/* Nose */}
      <path d="M60,55 L58.5,64 L61.5,64.5" fill="none" stroke="#6B3F24" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />
      {/* Mouth (hidden if masked) */}
      {r.mask === 'none' && (
        <path
          d={
            r.expression === 'smirk'
              ? 'M52,72 Q60,75 68,70'
              : r.expression === 'fierce' || r.expression === 'intense'
                ? 'M53,73 L67,72'
                : 'M53,72 Q60,76 67,72'
          }
          fill="none"
          stroke="#5A2E1E"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

function renderEyewear(r: AvatarRecipe) {
  const isHelmetFull =
    r.headwear === 'helmet_full' ||
    r.headwear === 'helmet_cyber' ||
    r.headwear === 'helmet_carbon' ||
    r.headwear === 'helmet_rally';
  if (isHelmetFull) return null;

  switch (r.eyewear) {
    case 'aviators':
      return (
        <g>
          <path d="M40,49 L57,49 L55,59 Q48,62 41,58 Z" fill="#0F172A" stroke={r.eyewearColor} strokeWidth="1.4" />
          <path d="M63,49 L80,49 L79,58 Q72,62 65,59 Z" fill="#0F172A" stroke={r.eyewearColor} strokeWidth="1.4" />
          <line x1="57" y1="51" x2="63" y2="51" stroke={r.eyewearColor} strokeWidth="1.5" />
          <line x1="43" y1="52" x2="49" y2="56" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.3" />
        </g>
      );
    case 'wrap_shades':
      return (
        <g>
          <path d="M36,48 Q60,44 84,48 L82,58 Q60,62 38,58 Z" fill="#090D16" stroke={r.eyewearColor} strokeWidth="1.5" />
          <path d="M42,50 L58,50 L50,57 L40,56 Z" fill="#FFFFFF" opacity="0.28" />
        </g>
      );
    case 'neon_visor':
    case 'laser_lens':
      return (
        <g>
          <path
            d="M35,48 L85,48 L82,59 L60,61 L38,59 Z"
            fill={r.eyewearColor}
            opacity={r.eyewear === 'laser_lens' ? 0.92 : 0.78}
            stroke="#FFFFFF"
            strokeOpacity="0.5"
            strokeWidth="1"
          />
          <line x1="39" y1="53" x2="81" y2="53" stroke="#FFFFFF" strokeWidth="1.4" opacity="0.7" />
        </g>
      );
    case 'round_tint':
      return (
        <g>
          <circle cx="49" cy="54" r="7.5" fill={r.eyewearColor} fillOpacity="0.48" stroke={r.eyewearColor} strokeWidth="1.6" />
          <circle cx="71" cy="54" r="7.5" fill={r.eyewearColor} fillOpacity="0.48" stroke={r.eyewearColor} strokeWidth="1.6" />
          <line x1="56.5" y1="54" x2="63.5" y2="54" stroke={r.eyewearColor} strokeWidth="1.5" />
        </g>
      );
    case 'pit_goggles':
      return (
        <g>
          <rect x="37" y="45" width="46" height="15" rx="6" fill="#0B0E14" stroke={r.eyewearColor} strokeWidth="2" />
          <rect x="41" y="48" width="38" height="9" rx="3" fill={r.eyewearColor} opacity="0.65" />
        </g>
      );
    case 'cyber_monocle':
      return (
        <g>
          <rect x="61" y="47" width="19" height="13" rx="3" fill={r.eyewearColor} fillOpacity="0.4" stroke={r.eyewearColor} strokeWidth="1.6" />
          <line x1="65" y1="53" x2="76" y2="53" stroke="#FFFFFF" strokeWidth="1.2" opacity="0.8" />
        </g>
      );
    default:
      return null;
  }
}

function renderMask(r: AvatarRecipe) {
  const isHelmetFull =
    r.headwear === 'helmet_full' ||
    r.headwear === 'helmet_cyber' ||
    r.headwear === 'helmet_carbon' ||
    r.headwear === 'helmet_rally';
  if (isHelmetFull) return null;

  switch (r.mask) {
    case 'balaclava':
      return (
        <g>
          <path d="M36,44 C36,22 84,22 84,44 L83,76 Q60,92 37,76 Z" fill={r.maskColor} />
          <rect x="40" y="46" width="40" height="14" rx="5" fill={r.skin} />
          {/* Re-draw eyes on top of slit */}
          <ellipse cx="49.5" cy="53" rx="4.2" ry="3" fill="#FFFFFF" />
          <ellipse cx="70.5" cy="53" rx="4.2" ry="3" fill="#FFFFFF" />
          <circle cx="49.5" cy="53" r="2" fill={r.eyeColor} />
          <circle cx="70.5" cy="53" r="2" fill={r.eyeColor} />
          <path d="M44,47 L55,49 M76,47 L65,49" stroke="#111" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    case 'oni_half':
      return (
        <g>
          <path d="M38,60 Q60,55 82,60 L79,78 Q60,90 41,78 Z" fill={r.maskColor} stroke="#FBBF24" strokeOpacity="0.6" strokeWidth="1.2" />
          {/* Fangs */}
          <polygon points="48,68 51,62 54,69" fill="#FFFFFF" />
          <polygon points="66,69 69,62 72,68" fill="#FFFFFF" />
          <path d="M51,73 Q60,78 69,73" fill="none" stroke="#140808" strokeWidth="2" />
        </g>
      );
    case 'respirator':
      return (
        <g>
          <path d="M39,62 Q60,56 81,62 L78,80 Q60,88 42,80 Z" fill={r.maskColor} />
          <circle cx="47" cy="72" r="6" fill="#0B0E14" stroke={r.accent} strokeWidth="1.6" />
          <circle cx="73" cy="72" r="6" fill="#0B0E14" stroke={r.accent} strokeWidth="1.6" />
          <rect x="54" y="68" width="12" height="10" rx="2" fill="#0B0E14" stroke="#64748B" strokeWidth="1" />
        </g>
      );
    case 'street_bandana':
      return (
        <g>
          <path d="M38,60 Q60,55 82,60 L80,76 L60,89 L40,76 Z" fill={r.maskColor} />
          <path d="M46,66 L74,66 M48,73 L72,73" stroke="#FFFFFF" strokeOpacity="0.25" strokeWidth="1.4" strokeDasharray="3 3" />
        </g>
      );
    case 'cyber_jaw':
      return (
        <g>
          <path d="M38,60 L60,57 L82,60 L78,79 L60,86 L42,79 Z" fill={r.maskColor} stroke={r.accent} strokeWidth="1.5" />
          <line x1="48" y1="69" x2="72" y2="69" stroke={r.accent} strokeWidth="1.8" />
          <line x1="52" y1="75" x2="68" y2="75" stroke={r.accent} strokeWidth="1.4" strokeOpacity="0.7" />
        </g>
      );
    case 'gaiter':
      return <path d="M38,60 Q60,56 82,60 L80,82 Q60,92 40,82 Z" fill={r.maskColor} />;
    default:
      return null;
  }
}

function renderMarkAndAccessory(r: AvatarRecipe) {
  return (
    <g>
      {/* Marks */}
      {r.mark === 'scar_eye' && (
        <path d="M45,44 L51,62" stroke="#7F1D1D" strokeWidth="1.7" strokeLinecap="round" opacity="0.8" />
      )}
      {r.mark === 'scar_cheek' && (
        <path d="M68,62 L76,68" stroke="#7F1D1D" strokeWidth="1.6" strokeLinecap="round" opacity="0.75" />
      )}
      {r.mark === 'war_paint' && (
        <g fill={r.accent} opacity="0.8">
          <rect x="42" y="61" width="10" height="2.4" rx="1" />
          <rect x="68" y="61" width="10" height="2.4" rx="1" />
        </g>
      )}
      {r.mark === 'stubble' && (
        <path d="M44,72 Q60,86 76,72 Q72,82 60,84 Q48,82 44,72 Z" fill="#1F2937" opacity="0.3" />
      )}
      {r.mark === 'goatee' && (
        <path d="M53,75 L67,75 L64,84 L56,84 Z" fill="#1F2937" opacity="0.7" />
      )}
      {r.mark === 'tattoo_neck' && (
        <path d="M50,86 L54,94 M56,87 L60,96" stroke={r.accent} strokeOpacity="0.65" strokeWidth="1.6" />
      )}

      {/* Accessories */}
      {r.accessory === 'headphones' && (
        <g>
          <path d="M29,52 C29,18 91,18 91,52" fill="none" stroke="#18181B" strokeWidth="4.5" />
          <rect x="25" y="46" width="9" height="18" rx="4" fill="#1E293B" stroke={r.accent} strokeWidth="1.5" />
          <rect x="86" y="46" width="9" height="18" rx="4" fill="#1E293B" stroke={r.accent} strokeWidth="1.5" />
        </g>
      )}
      {r.accessory === 'chain_gold' && (
        <path d="M43,88 Q60,104 77,88" fill="none" stroke="#FBBF24" strokeWidth="3.2" strokeDasharray="4 2" />
      )}
      {r.accessory === 'chain_silver' && (
        <path d="M43,88 Q60,104 77,88" fill="none" stroke="#CBD5E1" strokeWidth="3" strokeDasharray="4 2" />
      )}
      {r.accessory === 'earring' && (
        <g stroke="#FBBF24" strokeWidth="1.8" fill="none">
          <circle cx="36" cy="64" r="3" />
          <circle cx="84" cy="64" r="3" />
        </g>
      )}
      {r.accessory === 'radio_mic' && (
        <g>
          <path d="M84,60 Q80,72 64,74" fill="none" stroke="#94A3B8" strokeWidth="1.8" />
          <circle cx="63" cy="74" r="2.6" fill="#111827" stroke={r.accent} strokeWidth="1" />
        </g>
      )}
    </g>
  );
}

export const AvatarPortrait = memo(function AvatarPortrait({
  avatarId,
  avatar,
  size = 56,
  className = '',
  showFrame = true,
  locked = false,
  rounded = 'xl',
}: AvatarPortraitProps) {
  const def = avatar || getAvatarById(avatarId);
  const r = def.recipe;
  const uid = `${def.id}-${size}`;

  const roundedClass =
    rounded === 'full'
      ? 'rounded-full'
      : rounded === '2xl'
        ? 'rounded-2xl'
        : rounded === 'lg'
          ? 'rounded-lg'
          : 'rounded-xl';

  const frameBorder = !showFrame
    ? 'border border-white/10'
    : r.frameStyle === 'gold'
      ? 'border-2 border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.38)]'
      : r.frameStyle === 'prismatic'
        ? 'border-2 border-fuchsia-400 shadow-[0_0_14px_rgba(232,121,249,0.34)]'
        : r.frameStyle === 'neon'
          ? 'border-2 border-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.30)]'
          : r.frameStyle === 'chrome'
            ? 'border border-emerald-400/70'
            : 'border border-white/15';

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative overflow-hidden shrink-0 select-none bg-[#0B0D11] ${roundedClass} ${frameBorder} ${className}`}
    >
      <svg
        viewBox="0 0 120 120"
        className={`w-full h-full block ${locked ? 'grayscale opacity-45 brightness-75' : ''}`}
        aria-label={def.name}
        role="img"
      >
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={r.bgA} />
            <stop offset="100%" stopColor={r.bgB} />
          </linearGradient>
          <linearGradient id={`${uid}-visor`} x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0%" stopColor={r.visorTint || r.accent} />
            <stop offset="50%" stopColor="#0F172A" />
            <stop offset="100%" stopColor={r.visorTint || r.accent} stopOpacity="0.85" />
          </linearGradient>
          <radialGradient id={`${uid}-rim`} cx="50%" cy="38%" r="48%">
            <stop offset="60%" stopColor={r.accent} stopOpacity="0" />
            <stop offset="100%" stopColor={r.accent} stopOpacity={r.glowAura ? 0.34 : 0.14} />
          </radialGradient>
        </defs>

        {renderBackdrop(r, uid)}

        {/* Back hair / hood */}
        {r.headwear === 'hood_up' && (
          <path d="M24,62 C22,16 98,16 96,62 L102,102 L18,102 Z" fill={r.headwearColor} stroke={r.accent} strokeOpacity="0.35" strokeWidth="1.2" />
        )}
        {renderHairBack(r)}

        {/* Neck & Collar */}
        <rect x="49" y="76" width="22" height="18" rx="4" fill={r.skin} />
        <ellipse cx="60" cy="83" rx="11" ry="4" fill="#000000" opacity="0.22" />
        {renderCollar(r)}

        {/* Ears (when unhelmeted) */}
        {r.headwear !== 'helmet_full' &&
          r.headwear !== 'helmet_cyber' &&
          r.headwear !== 'helmet_carbon' &&
          r.headwear !== 'helmet_rally' &&
          r.headwear !== 'hood_up' && (
            <g fill={r.skin}>
              <ellipse cx="37" cy="56" rx="4.2" ry="7" />
              <ellipse cx="83" cy="56" rx="4.2" ry="7" />
            </g>
          )}

        {/* Head */}
        <path d={getFacePath(r.faceShape)} fill={r.skin} />
        {/* Subtle face contour shading */}
        <path d="M40,60 Q44,78 60,83 Q76,78 80,60 L78,70 Q60,86 42,70 Z" fill="#000000" opacity="0.12" />

        {renderEyesAndExpression(r)}
        {renderHairFront(r)}
        {renderMask(r)}
        {renderEyewear(r)}
        {renderHeadwearAndHelmets(r, uid)}
        {renderMarkAndAccessory(r)}

        {/* Rim light vignette */}
        <rect width="120" height="120" fill={`url(#${uid}-rim)`} pointerEvents="none" />
      </svg>
    </div>
  );
});
