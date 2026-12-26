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
    | 'skyscraper'
    | 'brownstone'
    | 'pub'
    | 'shopfront'
    | 'billboard'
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
    | 'tunnel_light'
    | 'traffic_light'
    | 'parked_car'
    | 'construction';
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

export interface PedestrianProp {
  baseX: number;
  baseY: number;
  tx: number;
  ty: number;
  phase: number;
  speed: number;
  range: number;
  jacketColor: string;
}

export interface ElevatedRailCorridor {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  angle: number;
  length: number;
  trainColor: string;
  stripeColor: string;
  speed: number;
  phase: number;
}

export const PROP_CELL_SIZE = 512;

export function makeCellKey(cx: number, cy: number): number {
  return ((cx + 2048) << 12) | ((cy + 2048) & 0xfff);
}

export interface BuiltTrack {
  samples: TrackSample[];
  totalLength: number;
  roadWidth: number;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  props: SceneryProp[];
  propGrid: Map<number, SceneryProp[]>;
  minimapPath: { x: number; y: number }[];
  pedestrians: PedestrianProp[];
  railCorridors: ElevatedRailCorridor[];
}

const builtTrackCache = new Map<string, BuiltTrack>();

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
  const cached = builtTrackCache.get(env.id);
  if (cached) return cached;
  const pts = env.waypoints;
  const n = pts.length;
  const subdivisions = 64;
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

  const { props, pedestrians, railCorridors } = generateCityActivity(env, samples);

  const propGrid = new Map<number, SceneryProp[]>();
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const cx = Math.floor(p.x / PROP_CELL_SIZE);
    const cy = Math.floor(p.y / PROP_CELL_SIZE);
    const key = makeCellKey(cx, cy);
    let bucket = propGrid.get(key);
    if (!bucket) {
      bucket = [];
      propGrid.set(key, bucket);
    }
    bucket.push(p);
  }

  const minimapPath: { x: number; y: number }[] = [];
  for (let i = 0; i < samples.length; i += 8) {
    minimapPath.push({ x: samples[i].x, y: samples[i].y });
  }

  const built: BuiltTrack = {
    samples,
    totalLength,
    roadWidth: env.roadWidth,
    bounds: {
      minX: minX - 520,
      minY: minY - 520,
      maxX: maxX + 520,
      maxY: maxY + 520,
    },
    props,
    propGrid,
    minimapPath,
    pedestrians,
    railCorridors,
  };
  builtTrackCache.set(env.id, built);
  return built;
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

function generateCityActivity(
  env: EnvironmentDefinition,
  samples: TrackSample[]
): { props: SceneryProp[]; pedestrians: PedestrianProp[]; railCorridors: ElevatedRailCorridor[] } {
  const props: SceneryProp[] = [];
  const pedestrians: PedestrianProp[] = [];
  const railCorridors: ElevatedRailCorridor[] = [];

  const rand = seededRandom(env.id.split('').reduce((a, c) => a + c.charCodeAt(0) * 31, 17));
  const count = samples.length;
  const theme = env.cityTheme;

  // 1. Overhead Lights, Gantries, Tunnel Bores & Intersection Traffic Signals
  const lightStep = theme === 'shuto_tunnel' ? 10 : 14;
  for (let i = 0; i < count; i += lightStep) {
    const s = samples[i];
    const halfRoad = s.width * 0.5;
    const angle = Math.atan2(s.ty, s.tx);

    if (s.sectionType === 'tunnel' || theme === 'shuto_tunnel') {
      props.push({
        kind: 'tunnel_light',
        x: s.x,
        y: s.y,
        w: s.width + 26,
        h: 16,
        angle,
        color: theme === 'tokyo' ? '#38BDF8' : '#FBBF24',
        accent: '#FEF3C7',
        seed: rand(),
        side: 0,
      });
    } else if ((s.sectionType === 'highway' || theme === 'dubai') && i % (lightStep * 3) === 0) {
      props.push({
        kind: 'gantry',
        x: s.x,
        y: s.y,
        w: s.width + 38,
        h: 14,
        angle,
        color: '#64748B',
        accent: theme === 'dubai' ? '#F59E0B' : '#10B981',
        seed: rand(),
        side: 0,
      });
    } else if (env.isNight || theme === 'london' || theme === 'los_angeles' || s.sectionType === 'bridge') {
      const side = (i / lightStep) % 2 === 0 ? 1 : -1;
      const offset = halfRoad + 22;
      props.push({
        kind: 'streetlight',
        x: s.x + s.nx * offset * side,
        y: s.y + s.ny * offset * side,
        w: 8,
        h: 8,
        angle,
        color: theme === 'tokyo' ? '#F472B6' : theme === 'dubai' ? '#38BDF8' : '#F59E0B',
        accent: '#FEF3C7',
        seed: rand(),
        side,
      });
    }

    // Intersection Traffic Lights in city themes (New York, Tokyo, London, Los Angeles)
    if (
      (theme === 'new_york' || theme === 'tokyo' || theme === 'london' || theme === 'los_angeles') &&
      s.sectionType === 'normal' &&
      i % (lightStep * 5) === 0
    ) {
      const side = ((i / lightStep) % 2 === 0 ? 1 : -1);
      props.push({
        kind: 'traffic_light',
        x: s.x + s.nx * (halfRoad + 18) * side,
        y: s.y + s.ny * (halfRoad + 18) * side,
        w: 16,
        h: 16,
        angle,
        color: '#1E293B',
        accent: '#22C55E',
        seed: rand() * 12,
        side,
      });
    }
  }

  // 2. Elevated Rail Corridors across Tokyo, New York & London
  if (theme === 'tokyo' || theme === 'new_york' || theme === 'london') {
    const railIndices = [Math.floor(count * 0.22), Math.floor(count * 0.68)];
    for (let idx = 0; idx < railIndices.length; idx++) {
      const s = samples[railIndices[idx]];
      if (!s || s.sectionType === 'tunnel') continue;
      // Span orthogonally across the street
      const span = 1900;
      const rx1 = s.x - s.nx * span;
      const ry1 = s.y - s.ny * span;
      const rx2 = s.x + s.nx * span;
      const ry2 = s.y + s.ny * span;
      railCorridors.push({
        x1: rx1,
        y1: ry1,
        x2: rx2,
        y2: ry2,
        angle: Math.atan2(ry2 - ry1, rx2 - rx1),
        length: span * 2,
        trainColor: theme === 'tokyo' ? '#E2E8F0' : theme === 'london' ? '#DC2626' : '#94A3B8',
        stripeColor: theme === 'tokyo' ? '#10B981' : theme === 'london' ? '#F8FAFC' : '#38BDF8',
        speed: theme === 'tokyo' ? 420 : 310,
        phase: idx * 0.45,
      });
    }
  }

  if (theme === 'shuto_tunnel') {
    return { props, pedestrians, railCorridors };
  }

  // 3. Roadside City Architecture, Billboards, Curb Parked Cars, Construction & Pedestrians
  const propStep = theme === 'tokyo' || theme === 'new_york' || theme === 'london' ? 7 : 9;
  const parkedPalette = ['#475569', '#1E293B', '#B91C1C', '#1D4ED8', '#D1D5DB', '#D97706'];
  const jacketPalette = ['#F8FAFC', '#F59E0B', '#38BDF8', '#EF4444', '#A855F7', '#10B981'];

  for (let i = 0; i < count; i += propStep) {
    const s = samples[i];
    if (s.sectionType === 'tunnel' || s.sectionType === 'bridge') continue;

    const halfRoad = s.width * 0.5;
    const angle = Math.atan2(s.ty, s.tx);

    // Sidewalk Pedestrians on safe outer edge (never on road)
    if (
      (theme === 'tokyo' || theme === 'new_york' || theme === 'london' || theme === 'los_angeles') &&
      s.sectionType !== 'highway' &&
      i % (propStep * 2) === 0
    ) {
      const pSide = rand() > 0.5 ? 1 : -1;
      const pOffset = halfRoad + 36 + rand() * 14;
      const px = s.x + s.nx * pOffset * pSide;
      const py = s.y + s.ny * pOffset * pSide;
      if (!isNearRoad(px, py, samples, halfRoad + 28)) {
        pedestrians.push({
          baseX: px,
          baseY: py,
          tx: s.tx * (rand() > 0.5 ? 1 : -1),
          ty: s.ty * (rand() > 0.5 ? 1 : -1),
          phase: rand() * Math.PI * 2,
          speed: 0.6 + rand() * 0.7,
          range: 24 + rand() * 34,
          jacketColor: jacketPalette[Math.floor(rand() * jacketPalette.length)],
        });
      }
    }

    // Parked Curbside Cars on wide normal city avenues
    if (
      (theme === 'london' || theme === 'new_york' || theme === 'los_angeles' || theme === 'tokyo') &&
      s.sectionType === 'normal' &&
      s.width >= env.roadWidth * 0.96 &&
      i % (propStep * 3) === 0
    ) {
      const parkSide = rand() > 0.5 ? 1 : -1;
      const parkOffset = halfRoad + 14;
      const cx = s.x + s.nx * parkOffset * parkSide;
      const cy = s.y + s.ny * parkOffset * parkSide;
      if (!isNearRoad(cx, cy, samples, halfRoad + 6)) {
        props.push({
          kind: 'parked_car',
          x: cx,
          y: cy,
          w: 58,
          h: 26,
          angle: angle + (parkSide === -1 ? Math.PI : 0),
          color: parkedPalette[Math.floor(rand() * parkedPalette.length)],
          accent: '#94A3B8',
          seed: rand(),
          side: parkSide,
        });
      }
    }

    // Occasional Outer-Shoulder Construction Zone (Detroit / New York)
    if ((theme === 'detroit' || theme === 'new_york') && s.sectionType !== 'narrow' && i % (propStep * 11) === 0) {
      const cSide = rand() > 0.5 ? 1 : -1;
      const cx = s.x + s.nx * (halfRoad + 20) * cSide;
      const cy = s.y + s.ny * (halfRoad + 20) * cSide;
      if (!isNearRoad(cx, cy, samples, halfRoad + 12)) {
        props.push({
          kind: 'construction',
          x: cx,
          y: cy,
          w: 84,
          h: 22,
          angle,
          color: '#EA580C',
          accent: '#FACC15',
          seed: rand() * 10,
          side: cSide,
        });
      }
    }

    for (const side of [-1, 1]) {
      const margin = halfRoad + 118 + rand() * 98;
      const px = s.x + s.nx * margin * side;
      const py = s.y + s.ny * margin * side;

      if (isNearRoad(px, py, samples, halfRoad + 76)) continue;

      if (theme === 'new_york') {
        const roll = rand();
        if (roll > 0.78) {
          props.push({
            kind: 'billboard',
            x: px,
            y: py,
            w: 112,
            h: 48,
            angle,
            color: '#0F172A',
            accent: rand() > 0.5 ? '#F59E0B' : '#38BDF8',
            seed: rand(),
            side,
          });
        } else if (roll > 0.34) {
          const shades = ['#1E293B', '#272E3F', '#18202C', '#2B3445'];
          props.push({
            kind: 'skyscraper',
            x: px,
            y: py,
            w: 96 + rand() * 88,
            h: 96 + rand() * 88,
            angle: angle + (rand() - 0.5) * 0.06,
            color: shades[Math.floor(rand() * shades.length)],
            accent: rand() > 0.45 ? '#FDE047' : '#38BDF8',
            seed: rand(),
            side,
          });
        } else {
          props.push({
            kind: 'brownstone',
            x: px,
            y: py,
            w: 76 + rand() * 34,
            h: 64 + rand() * 28,
            angle,
            color: '#5C2D22',
            accent: '#FBBF24',
            seed: rand(),
            side,
          });
        }
      } else if (theme === 'tokyo') {
        const roll = rand();
        const neons = ['#EC4899', '#F59E0B', '#38BDF8', '#A855F7', '#EF4444', '#10B981'];
        const accent = neons[Math.floor(rand() * neons.length)];
        if (roll > 0.8) {
          props.push({
            kind: 'billboard',
            x: px,
            y: py,
            w: 116,
            h: 46,
            angle,
            color: '#0F172A',
            accent,
            seed: rand(),
            side,
          });
        } else if (roll > 0.45) {
          props.push({
            kind: 'shopfront',
            x: px,
            y: py,
            w: 84 + rand() * 54,
            h: 72 + rand() * 44,
            angle,
            color: '#171923',
            accent,
            seed: rand(),
            side,
          });
        } else {
          props.push({
            kind: rand() > 0.35 ? 'skyscraper' : 'neon_sign',
            x: px,
            y: py,
            w: 88 + rand() * 72,
            h: 88 + rand() * 72,
            angle,
            color: '#141824',
            accent,
            seed: rand(),
            side,
          });
        }
      } else if (theme === 'london') {
        const roll = rand();
        if (roll > 0.56) {
          props.push({
            kind: 'pub',
            x: px,
            y: py,
            w: 76 + rand() * 34,
            h: 62 + rand() * 24,
            angle,
            color: rand() > 0.5 ? '#7C2D12' : '#4B5563',
            accent: '#FBBF24',
            seed: rand(),
            side,
          });
        } else if (roll > 0.28) {
          props.push({
            kind: 'brownstone',
            x: px,
            y: py,
            w: 72 + rand() * 32,
            h: 58 + rand() * 22,
            angle,
            color: '#6B3427',
            accent: '#FDE68A',
            seed: rand(),
            side,
          });
        } else {
          props.push({
            kind: 'tree',
            x: px,
            y: py,
            w: 40 + rand() * 22,
            h: 40 + rand() * 22,
            angle: rand() * Math.PI * 2,
            color: '#15803D',
            accent: '#22C55E',
            seed: rand(),
            side,
          });
        }
      } else if (theme === 'detroit') {
        const isContainer = rand() > 0.48;
        if (isContainer) {
          const contColors = ['#B91C1C', '#1D4ED8', '#D97706', '#047857'];
          props.push({
            kind: 'container',
            x: px,
            y: py,
            w: 66,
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
            w: 120 + rand() * 65,
            h: 88 + rand() * 50,
            angle,
            color: '#292524',
            accent: '#EA580C',
            seed: rand(),
            side,
          });
        }
      } else if (theme === 'los_angeles') {
        if (side === 1 && rand() > 0.62) {
          props.push({
            kind: 'pier',
            x: s.x + s.nx * (halfRoad + 96),
            y: s.y + s.ny * (halfRoad + 96),
            w: 46,
            h: 98,
            angle,
            color: '#78350F',
            accent: '#FDE68A',
            seed: rand(),
            side,
          });
        } else if (rand() > 0.72) {
          props.push({
            kind: 'billboard',
            x: px,
            y: py,
            w: 108,
            h: 44,
            angle,
            color: '#1E293B',
            accent: '#F97316',
            seed: rand(),
            side,
          });
        } else {
          props.push({
            kind: 'palm',
            x: px,
            y: py,
            w: 44 + rand() * 16,
            h: 44 + rand() * 16,
            angle: rand() * Math.PI * 2,
            color: '#16A34A',
            accent: '#4ADE80',
            seed: rand(),
            side,
          });
        }
      } else if (theme === 'hakone') {
        props.push({
          kind: rand() > 0.35 ? 'pine' : 'rock',
          x: px,
          y: py,
          w: 40 + rand() * 28,
          h: 40 + rand() * 28,
          angle: rand() * Math.PI * 2,
          color: '#14532D',
          accent: '#57534E',
          seed: rand(),
          side,
        });
      } else if (theme === 'dubai') {
        const roll = rand();
        if (roll > 0.42) {
          props.push({
            kind: 'skyscraper',
            x: px + s.nx * 36 * side,
            y: py + s.ny * 36 * side,
            w: 96 + rand() * 78,
            h: 96 + rand() * 78,
            angle,
            color: '#1B2538',
            accent: rand() > 0.4 ? '#38BDF8' : '#F59E0B',
            seed: rand(),
            side,
          });
        } else {
          props.push({
            kind: 'palm',
            x: px,
            y: py,
            w: 40 + rand() * 14,
            h: 40 + rand() * 14,
            angle: rand() * Math.PI * 2,
            color: '#15803D',
            accent: '#22C55E',
            seed: rand(),
            side,
          });
        }
      }
    }
  }

  return { props, pedestrians, railCorridors };
}

export function findClosestSample(
  x: number,
  y: number,
  samples: TrackSample[],
  hintIdx?: number,
  windowRadius = 40
): { index: number; distSq: number; lateral: number } {
  const n = samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIdx !== undefined) {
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
