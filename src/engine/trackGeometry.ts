import { EnvironmentDefinition, SectionType, TrackWaypoint } from '../types/game';

export interface TrackSample {
  x: number;
  y: number;
  tx: number; // unit tangent x
  ty: number; // unit tangent y
  nx: number; // unit outward normal x
  ny: number; // unit outward normal y
  dist: number; // cumulative arc length from start
  curvature: number; // signed curvature for AI braking & curbs
  width: number; // local road width at this sample
  sectionType: SectionType;
}

export interface SceneryProp {
  kind:
    | 'building'
    | 'warehouse'
    | 'house'
    | 'tree'
    | 'palm'
    | 'pine'
    | 'neon_sign'
    | 'rock'
    | 'pier'
    | 'container'
    | 'gantry'
    | 'streetlight'
    | 'tunnel_light';
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  color: string;
  accent: string;
  seed: number;
  side: number;
}

export interface BuiltTrack {
  samples: TrackSample[];
  totalLength: number;
  roadWidth: number;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  props: SceneryProp[];
}

function catmullRom(p0: TrackWaypoint, p1: TrackWaypoint, p2: TrackWaypoint, p3: TrackWaypoint, t: number): TrackWaypoint {
  const t2 = t * t;
  const t3 = t2 * t;
  const w1 = p1.widthScale ?? 1.0;
  const w2 = p2.widthScale ?? 1.0;
  const smoothW = w1 + (w2 - w1) * (t * t * (3 - 2 * t));

  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    widthScale: smoothW,
    sectionType: t < 0.5 ? p1.sectionType ?? 'normal' : p2.sectionType ?? 'normal',
  };
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildTrack(env: EnvironmentDefinition): BuiltTrack {
  const pts = env.waypoints;
  const n = pts.length;
  const subdivisions = 60;
  const raw: TrackWaypoint[] = [];

  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < subdivisions; j++) {
      raw.push(catmullRom(p0, p1, p2, p3, j / subdivisions));
    }
  }

  const count = raw.length;
  const samples: TrackSample[] = [];
  let totalLength = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < count; i++) {
    const prev = raw[(i - 1 + count) % count];
    const curr = raw[i];
    const next = raw[(i + 1) % count];

    if (i > 0) {
      totalLength += Math.hypot(curr.x - prev.x, curr.y - prev.y);
    }

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const cross = dx1 * dy2 - dy1 * dx2;
    const segLen = (Math.hypot(dx1, dy1) + Math.hypot(dx2, dy2)) * 0.5 || 1;
    const curvature = cross / (segLen * segLen);

    minX = Math.min(minX, curr.x);
    minY = Math.min(minY, curr.y);
    maxX = Math.max(maxX, curr.x);
    maxY = Math.max(maxY, curr.y);

    samples.push({
      x: curr.x,
      y: curr.y,
      tx,
      ty,
      nx,
      ny,
      dist: totalLength,
      curvature,
      width: env.roadWidth * (curr.widthScale ?? 1.0),
      sectionType: curr.sectionType ?? 'normal',
    });
  }

  const last = raw[count - 1];
  const first = raw[0];
  totalLength += Math.hypot(first.x - last.x, first.y - last.y);

  const props = generateSceneryProps(env, samples);

  return {
    samples,
    totalLength,
    roadWidth: env.roadWidth,
    bounds: {
      minX: minX - 500,
      minY: minY - 500,
      maxX: maxX + 500,
      maxY: maxY + 500,
    },
    props,
  };
}

function isNearRoad(x: number, y: number, samples: TrackSample[], minClearance: number): boolean {
  const cSq = minClearance * minClearance;
  for (let i = 0; i < samples.length; i += 4) {
    const s = samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    if (dx * dx + dy * dy < cSq) return true;
  }
  return false;
}

function generateSceneryProps(env: EnvironmentDefinition, samples: TrackSample[]): SceneryProp[] {
  const props: SceneryProp[] = [];
  const rand = seededRandom(env.id.split('').reduce((a, c) => a + c.charCodeAt(0) * 31, 17));
  const count = samples.length;

  // Lights, tunnel arches, and overhead highway gantries
  const lightStep = env.id === 'tunnel' ? 10 : 14;
  for (let i = 0; i < count; i += lightStep) {
    const s = samples[i];
    const halfRoad = s.width * 0.5;
    const angle = Math.atan2(s.ty, s.tx);

    if (s.sectionType === 'tunnel' || env.id === 'tunnel') {
      props.push({
        kind: 'tunnel_light',
        x: s.x,
        y: s.y,
        w: s.width + 26,
        h: 16,
        angle,
        color: '#FBBF24',
        accent: '#FEF3C7',
        seed: rand(),
        side: 0,
      });
    } else if ((s.sectionType === 'highway' || env.id === 'highway') && i % (lightStep * 3) === 0) {
      props.push({
        kind: 'gantry',
        x: s.x,
        y: s.y,
        w: s.width + 36,
        h: 14,
        angle,
        color: '#64748B',
        accent: '#10B981',
        seed: rand(),
        side: 0,
      });
    } else if (env.isNight || env.id === 'suburban' || s.sectionType === 'bridge') {
      const side = (i / lightStep) % 2 === 0 ? 1 : -1;
      const offset = halfRoad + 22;
      props.push({
        kind: 'streetlight',
        x: s.x + s.nx * offset * side,
        y: s.y + s.ny * offset * side,
        w: 8,
        h: 8,
        angle,
        color: env.id === 'nightlife' ? '#F472B6' : '#F59E0B',
        accent: '#FEF3C7',
        seed: rand(),
        side,
      });
    }
  }

  if (env.id === 'tunnel') {
    return props;
  }

  const propStep = env.id === 'downtown' || env.id === 'nightlife' ? 8 : 10;
  for (let i = 0; i < count; i += propStep) {
    const s = samples[i];
    if (s.sectionType === 'tunnel' || s.sectionType === 'bridge') continue;

    const halfRoad = s.width * 0.5;
    const angle = Math.atan2(s.ty, s.tx);

    for (const side of [-1, 1]) {
      const margin = halfRoad + 115 + rand() * 95;
      const px = s.x + s.nx * margin * side;
      const py = s.y + s.ny * margin * side;

      if (isNearRoad(px, py, samples, halfRoad + 75)) continue;

      if (env.id === 'downtown') {
        const w = 90 + rand() * 80;
        const h = 90 + rand() * 80;
        const shades = ['#1E293B', '#272E3F', '#18202C', '#2B3445'];
        props.push({
          kind: 'building',
          x: px,
          y: py,
          w,
          h,
          angle: angle + (rand() - 0.5) * 0.08,
          color: shades[Math.floor(rand() * shades.length)],
          accent: rand() > 0.4 ? '#FBBF24' : '#38BDF8',
          seed: rand(),
          side,
        });
      } else if (env.id === 'nightlife') {
        const w = 85 + rand() * 75;
        const h = 85 + rand() * 75;
        const neons = ['#EC4899', '#F59E0B', '#38BDF8', '#A855F7', '#EF4444'];
        const accent = neons[Math.floor(rand() * neons.length)];
        props.push({
          kind: rand() > 0.25 ? 'building' : 'neon_sign',
          x: px,
          y: py,
          w,
          h,
          angle,
          color: '#171923',
          accent,
          seed: rand(),
          side,
        });
      } else if (env.id === 'industrial') {
        const isContainer = rand() > 0.48;
        if (isContainer) {
          const contColors = ['#B91C1C', '#1D4ED8', '#D97706', '#047857'];
          props.push({
            kind: 'container',
            x: px,
            y: py,
            w: 64,
            h: 28,
            angle: angle + (rand() > 0.5 ? 0 : Math.PI * 0.5),
            color: contColors[Math.floor(rand() * contColors.length)],
            accent: '#E5E7EB',
            seed: rand(),
            side,
          });
        } else {
          props.push({
            kind: 'warehouse',
            x: px,
            y: py,
            w: 115 + rand() * 65,
            h: 85 + rand() * 50,
            angle,
            color: '#292524',
            accent: '#EA580C',
            seed: rand(),
            side,
          });
        }
      } else if (env.id === 'suburban') {
        if (rand() > 0.42) {
          const roofs = ['#7C2D12', '#374151', '#4B5563', '#991B1B'];
          props.push({
            kind: 'house',
            x: px,
            y: py,
            w: 66 + rand() * 24,
            h: 54 + rand() * 20,
            angle,
            color: roofs[Math.floor(rand() * roofs.length)],
            accent: '#FDE68A',
            seed: rand(),
            side,
          });
        } else {
          props.push({
            kind: 'tree',
            x: px,
            y: py,
            w: 38 + rand() * 22,
            h: 38 + rand() * 22,
            angle: rand() * Math.PI * 2,
            color: '#15803D',
            accent: '#22C55E',
            seed: rand(),
            side,
          });
        }
      } else if (env.id === 'coastal') {
        if (side === 1 && rand() > 0.55) {
          props.push({
            kind: 'pier',
            x: s.x + s.nx * (halfRoad + 96),
            y: s.y + s.ny * (halfRoad + 96),
            w: 44,
            h: 96,
            angle,
            color: '#78350F',
            accent: '#FDE68A',
            seed: rand(),
            side,
          });
        } else {
          props.push({
            kind: 'palm',
            x: px,
            y: py,
            w: 42 + rand() * 16,
            h: 42 + rand() * 16,
            angle: rand() * Math.PI * 2,
            color: '#16A34A',
            accent: '#4ADE80',
            seed: rand(),
            side,
          });
        }
      } else if (env.id === 'mountain') {
        props.push({
          kind: rand() > 0.35 ? 'pine' : 'rock',
          x: px,
          y: py,
          w: 38 + rand() * 28,
          h: 38 + rand() * 28,
          angle: rand() * Math.PI * 2,
          color: '#14532D',
          accent: '#57534E',
          seed: rand(),
          side,
        });
      } else if (env.id === 'highway') {
        props.push({
          kind: rand() > 0.45 ? 'building' : 'tree',
          x: px + s.nx * 35 * side,
          y: py + s.ny * 35 * side,
          w: 80 + rand() * 55,
          h: 80 + rand() * 55,
          angle,
          color: '#1E293B',
          accent: '#38BDF8',
          seed: rand(),
          side,
        });
      }
    }
  }

  return props;
}

export function findClosestSample(
  x: number,
  y: number,
  samples: TrackSample[],
  hintIdx?: number
): { index: number; distSq: number; lateral: number } {
  const n = samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIdx !== undefined) {
    const windowRadius = 40;
    for (let offset = -windowRadius; offset <= windowRadius; offset++) {
      const idx = ((hintIdx + offset) % n + n) % n;
      const s = samples[idx];
      const dx = x - s.x;
      const dy = y - s.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = idx;
      }
    }
    if (bestDistSq < 250000) {
      const s = samples[bestIdx];
      const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
      return { index: bestIdx, distSq: bestDistSq, lateral };
    }
  }

  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }

  const s = samples[bestIdx];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: bestIdx, distSq: bestDistSq, lateral };
}
