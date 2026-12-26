import { useEffect, useRef } from 'react';
import { CARS, createDefaultCustomization } from '../data/cars';
import { ENVIRONMENTS } from '../data/environments';
import { drawDetailedCar } from '../engine/carRenderer';
import { buildTrack, makeCellKey, PROP_CELL_SIZE } from '../engine/trackGeometry';
import { CarCustomization, CarDefinition } from '../types/game';
import { detectHardwareCapabilities } from '../utils/performance';

interface BgRacer {
  car: CarDefinition;
  custom: CarCustomization;
  sampleFloat: number;
  baseSpeed: number;
  currentSpeed: number;
  laneOffset: number;
  targetLane: number;
  laneTimer: number;
  nitroTimer: number;
  wheelSpin: number;
  slipAngle: number;
  steerAngle: number;
  x: number;
  y: number;
  angle: number;
}

interface BgTraffic {
  sampleFloat: number;
  laneOffset: number;
  speed: number;
  dir: 1 | -1;
  color: string;
  length: number;
  width: number;
}

interface BgSmoke {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
}

export function HubRaceBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const env = ENVIRONMENTS.find((e) => e.id === 'nightlife') || ENVIRONMENTS[1];
    const track = buildTrack(env);
    const samples = track.samples;
    const n = samples.length;

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const featuredIds = ['phantom_supra_mkx', 'sovereign_huracan_evo', 'aether_silvia_s15', 'ironclad_mustang_v8', 'crown_apex_hyper1'];
    const paints = ['#F59E0B', '#38BDF8', '#EC4899', '#10B981', '#EF4444'];
    const neons = ['#F59E0B', '#38BDF8', '#EC4899', null, '#F59E0B'];

    const racers: BgRacer[] = featuredIds.map((id, i) => {
      const car = CARS.find((c) => c.id === id) || CARS[i % CARS.length];
      const custom: CarCustomization = {
        ...createDefaultCustomization(car),
        paintColor: paints[i],
        neonColor: neons[i],
        spoiler: 'gt_wing',
        bodyKit: 'widebody',
      };
      const startSample = (i * 9) % n;
      const lane = i % 2 === 0 ? -42 : 42;
      const s = samples[startSample];
      return {
        car,
        custom,
        sampleFloat: startSample,
        baseSpeed: 10.5 + (i % 3) * 1.1, // samples per second (~340-410 px/s)
        currentSpeed: 11,
        laneOffset: lane,
        targetLane: lane,
        laneTimer: 1.5 + i * 0.7,
        nitroTimer: i === 1 ? 1.8 : 0,
        wheelSpin: 0,
        slipAngle: 0,
        steerAngle: 0,
        x: s.x + s.nx * lane,
        y: s.y + s.ny * lane,
        angle: Math.atan2(s.ty, s.tx),
      };
    });

    const traffic: BgTraffic[] = Array.from({ length: 16 }, (_, i) => {
      const dir: 1 | -1 = i % 3 === 0 ? -1 : 1;
      return {
        sampleFloat: (i * Math.floor(n / 16)) % n,
        laneOffset: dir === 1 ? (i % 2 === 0 ? 34 : 74) : -(i % 2 === 0 ? 34 : 74),
        speed: 4.4 + (i % 4) * 0.5,
        dir,
        color: i % 3 === 0 ? '#22C55E' : i % 2 === 0 ? '#475569' : '#94A3B8',
        length: i % 5 === 0 ? 82 : 62,
        width: 30,
      };
    });

    const smokes: BgSmoke[] = [];
    const s0 = samples[0];
    let camX = s0.x;
    let camY = s0.y;
    let camZoom = 0.76;
    let focusIndex = 0;
    let focusSwapTimer = 11;
    const hwCaps = detectHardwareCapabilities();
    const isLowPower = hwCaps.device.isMobile || hwCaps.recommendedPreset === 'low';
    const dprCap = isLowPower ? 1.0 : 1.25;
    const minFrameMs = isLowPower ? 1000 / 24 : 1000 / 36;

    const lightSprites = new Map<string, HTMLCanvasElement>();
    const getLightSprite = (color: string): HTMLCanvasElement => {
      const existing = lightSprites.get(color);
      if (existing) return existing;
      const c = document.createElement('canvas');
      c.width = 136;
      c.height = 136;
      const lctx = c.getContext('2d');
      if (lctx) {
        const g = lctx.createRadialGradient(68, 68, 2, 68, 68, 68);
        g.addColorStop(0, 'rgba(254,243,199,0.28)');
        g.addColorStop(0.5, `${color}28`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = g;
        lctx.fillRect(0, 0, 136, 136);
      }
      lightSprites.set(color, c);
      return c;
    };

    let cachedVig: CanvasGradient | null = null;
    let cachedVigW = 0;
    let cachedVigH = 0;

    let lastTime = performance.now();
    let lastDrawTime = 0;
    let rafId = 0;

    const getSampleAt = (f: number) => {
      const wrapped = ((f % n) + n) % n;
      const i0 = Math.floor(wrapped);
      const i1 = (i0 + 1) % n;
      const t = wrapped - i0;
      const a = samples[i0];
      const b = samples[i1];
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        tx: a.tx + (b.tx - a.tx) * t,
        ty: a.ty + (b.ty - a.ty) * t,
        nx: a.nx + (b.nx - a.nx) * t,
        ny: a.ny + (b.ny - a.ny) * t,
        curvature: a.curvature + (b.curvature - a.curvature) * t,
        width: a.width + (b.width - a.width) * t,
      };
    };

    const stepSimulation = (dt: number) => {
      focusSwapTimer -= dt;
      if (focusSwapTimer <= 0) {
        focusSwapTimer = 10;
        focusIndex = (focusIndex + 1) % racers.length;
      }

      // Advance traffic
      for (const tr of traffic) {
        tr.sampleFloat = ((tr.sampleFloat + tr.dir * tr.speed * dt) % n + n) % n;
      }

      // Advance racing pack with overtaking, nitro bursts & corner drifts
      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        const sAhead = getSampleAt(r.sampleFloat + 4);
        const cornerIntensity = Math.min(1, Math.abs(sAhead.curvature) * 210);

        // Nitro triggers on straightaways
        r.nitroTimer -= dt;
        if (r.nitroTimer <= -3.5 && cornerIntensity < 0.22 && Math.random() < 0.04) {
          r.nitroTimer = 1.6 + Math.random() * 1.4;
        }
        const nitroActive = r.nitroTimer > 0 && cornerIntensity < 0.35;

        // Overtaking lane decisions
        r.laneTimer -= dt;
        const maxLane = Math.max(46, sAhead.width * 0.34);
        if (r.laneTimer <= 0) {
          r.laneTimer = 1.1 + Math.random() * 1.8;
          // Check if any car is directly ahead in same lane
          let blocked = false;
          for (let j = 0; j < racers.length; j++) {
            if (i === j) continue;
            const other = racers[j];
            const distSamples = ((other.sampleFloat - r.sampleFloat) % n + n) % n;
            if (distSamples > 0 && distSamples < 5.5 && Math.abs(other.laneOffset - r.laneOffset) < 38) {
              blocked = true;
              break;
            }
          }
          if (blocked) {
            r.targetLane = r.laneOffset > 0 ? -maxLane * 0.72 : maxLane * 0.72;
          } else {
            r.targetLane = (Math.random() - 0.5) * maxLane * 1.4;
          }
        }
        r.targetLane = Math.max(-maxLane, Math.min(maxLane, r.targetLane));
        r.laneOffset += (r.targetLane - r.laneOffset) * Math.min(1, dt * 3.2);

        const targetSpd =
          r.baseSpeed * (nitroActive ? 1.38 : 1.0) * (1 - cornerIntensity * 0.32) +
          Math.sin(performance.now() * 0.001 + i * 2) * 0.9;
        r.currentSpeed += (targetSpd - r.currentSpeed) * Math.min(1, dt * 3.6);
        r.sampleFloat = (r.sampleFloat + r.currentSpeed * dt) % n;

        const cur = getSampleAt(r.sampleFloat);
        const tangentAngle = Math.atan2(cur.ty, cur.tx);

        // Smooth drift slip angle in sharp corners
        const desiredSlip = cornerIntensity > 0.24 ? Math.sign(cur.curvature) * cornerIntensity * 0.42 : 0;
        r.slipAngle += (desiredSlip - r.slipAngle) * Math.min(1, dt * 6);
        r.steerAngle = -r.slipAngle * 0.75;
        r.wheelSpin += r.currentSpeed * dt * 2.2;
        r.x = cur.x + cur.nx * r.laneOffset;
        r.y = cur.y + cur.ny * r.laneOffset;
        r.angle = tangentAngle + r.slipAngle;

        // Subtle drifting tire smoke
        if (Math.abs(r.slipAngle) > 0.14 && smokes.length < 55 && Math.random() < 0.55) {
          const rearX = r.x - Math.cos(r.angle) * 28;
          const rearY = r.y - Math.sin(r.angle) * 28;
          smokes.push({
            x: rearX + (Math.random() - 0.5) * 14,
            y: rearY + (Math.random() - 0.5) * 14,
            vx: (Math.random() - 0.5) * 24,
            vy: (Math.random() - 0.5) * 24,
            size: 7 + Math.random() * 6,
            alpha: 0.24,
            life: 0,
            maxLife: 0.55 + Math.random() * 0.3,
          });
        }
      }

      for (let i = smokes.length - 1; i >= 0; i--) {
        const sm = smokes[i];
        sm.life += dt;
        if (sm.life >= sm.maxLife) {
          smokes.splice(i, 1);
          continue;
        }
        sm.x += sm.vx * dt;
        sm.y += sm.vy * dt;
        sm.size += dt * 16;
        sm.alpha = 0.24 * (1 - sm.life / sm.maxLife);
      }

      // Smooth cinematic camera tracking focus car
      const lead = racers[focusIndex];
      const lookX = lead.x + Math.cos(lead.angle) * 130;
      const lookY = lead.y + Math.sin(lead.angle) * 130;
      camX += (lookX - camX) * Math.min(1, dt * 3.4);
      camY += (lookY - camY) * Math.min(1, dt * 3.4);
      const desiredZoom = lead.nitroTimer > 0 ? 0.78 : 0.86;
      camZoom += (desiredZoom - camZoom) * Math.min(1, dt * 1.8);
    };

    const drawScene = () => {
      const dpr = Math.min(dprCap, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w === 0 || h === 0) return;

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      const nowSec = performance.now() * 0.001;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = env.groundColor;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(camZoom, camZoom);
      ctx.translate(-camX, -camY);

      const viewHalfW = (w * 0.55) / camZoom + 260;
      const viewHalfH = (h * 0.55) / camZoom + 260;

      // Subtle urban block lines (batched single stroke)
      ctx.strokeStyle = 'rgba(255,255,255,0.03)';
      ctx.lineWidth = 1;
      const step = 160;
      ctx.beginPath();
      for (let x = Math.floor((camX - viewHalfW) / step) * step; x < camX + viewHalfW; x += step) {
        ctx.moveTo(x, camY - viewHalfH);
        ctx.lineTo(x, camY + viewHalfH);
      }
      ctx.stroke();

      // Draw visible road ribbon (culled per sample)
      const drawRibbon = (extra: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let i = 0; i < n; i += 2) {
          const s = samples[i];
          const hw = s.width * 0.5 + extra;
          if (i === 0) ctx.moveTo(s.x + s.nx * hw, s.y + s.ny * hw);
          else ctx.lineTo(s.x + s.nx * hw, s.y + s.ny * hw);
        }
        for (let i = n - 2; i >= 0; i -= 2) {
          const s = samples[i];
          const hw = s.width * 0.5 + extra;
          ctx.lineTo(s.x - s.nx * hw, s.y - s.ny * hw);
        }
        ctx.closePath();
        ctx.fill();
      };

      drawRibbon(20, env.shoulderColor);
      drawRibbon(0, env.asphaltColor);

      // Center dashed markings
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(samples[0].x, samples[0].y);
      for (let i = 2; i < n; i += 2) ctx.lineTo(samples[i].x, samples[i].y);
      ctx.closePath();
      ctx.strokeStyle = env.asphaltStripeColor;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 3;
      ctx.setLineDash([32, 32]);
      ctx.stroke();
      ctx.restore();

      // Culled city props via spatial grid lookup + cached glow sprites
      const minCellX = Math.floor((camX - viewHalfW) / PROP_CELL_SIZE);
      const maxCellX = Math.floor((camX + viewHalfW) / PROP_CELL_SIZE);
      const minCellY = Math.floor((camY - viewHalfH) / PROP_CELL_SIZE);
      const maxCellY = Math.floor((camY + viewHalfH) / PROP_CELL_SIZE);
      for (let cy = minCellY; cy <= maxCellY; cy++) {
        for (let cx = minCellX; cx <= maxCellX; cx++) {
          const bucket = track.propGrid.get(makeCellKey(cx, cy));
          if (!bucket) continue;
          for (let bi = 0; bi < bucket.length; bi++) {
            const p = bucket[bi];
            if (Math.abs(p.x - camX) > viewHalfW || Math.abs(p.y - camY) > viewHalfH) continue;
            if (p.kind === 'streetlight') {
              ctx.drawImage(getLightSprite(p.color), p.x - 68, p.y - 68);
              continue;
            }
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.angle);
            if (p.kind === 'shopfront' || p.kind === 'skyscraper' || p.kind === 'building') {
              ctx.fillStyle = 'rgba(0,0,0,0.45)';
              ctx.fillRect(-p.w * 0.5 + 8, -p.h * 0.5 + 8, p.w, p.h);
              ctx.fillStyle = p.color;
              ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
              ctx.fillStyle = p.accent;
              ctx.globalAlpha = 0.6;
              ctx.fillRect(-p.w * 0.4, -p.h * 0.5 + 2, p.w * 0.8, 4);
              ctx.fillRect(-p.w * 0.4, p.h * 0.5 - 6, p.w * 0.8, 4);
            } else if (p.kind === 'neon_sign' || p.kind === 'billboard') {
              ctx.fillStyle = p.color;
              ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
              ctx.strokeStyle = p.accent;
              ctx.lineWidth = 2.5;
              ctx.strokeRect(-p.w * 0.42, -p.h * 0.42, p.w * 0.84, p.h * 0.84);
            }
            ctx.restore();
          }
        }
      }

      // Elevated commuter train
      for (const rail of track.railCorridors) {
        const midX = (rail.x1 + rail.x2) * 0.5;
        const midY = (rail.y1 + rail.y2) * 0.5;
        if (Math.abs(midX - camX) > viewHalfW + rail.length * 0.5 || Math.abs(midY - camY) > viewHalfH + rail.length * 0.5) {
          continue;
        }
        ctx.save();
        ctx.translate(rail.x1, rail.y1);
        ctx.rotate(rail.angle);
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(0, -18, rail.length, 36);
        const cycle = ((nowSec * rail.speed + rail.phase * rail.length) % (rail.length + 700)) - 350;
        for (let c = 0; c < 4; c++) {
          const cx = cycle - c * 102;
          ctx.fillStyle = rail.trainColor;
          ctx.beginPath();
          ctx.roundRect(cx, -12, 92, 24, 4);
          ctx.fill();
          ctx.fillStyle = rail.stripeColor;
          ctx.fillRect(cx + 4, -2, 84, 3);
        }
        ctx.restore();
      }

      // Traffic cars
      for (const tr of traffic) {
        const cur = getSampleAt(tr.sampleFloat);
        const tx = cur.x + cur.nx * tr.laneOffset;
        const ty = cur.y + cur.ny * tr.laneOffset;
        if (Math.abs(tx - camX) > viewHalfW || Math.abs(ty - camY) > viewHalfH) continue;
        const ang = Math.atan2(cur.ty, cur.tx) + (tr.dir === -1 ? Math.PI : 0);
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(ang);
        ctx.fillStyle = tr.color;
        ctx.beginPath();
        ctx.roundRect(-tr.length * 0.5, -tr.width * 0.5, tr.length, tr.width, 4);
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(tr.length * 0.5 - 3, -tr.width * 0.5 + 4, 3, 5);
        ctx.fillRect(tr.length * 0.5 - 3, tr.width * 0.5 - 9, 3, 5);
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(-tr.length * 0.5, -tr.width * 0.5 + 4, 2.5, 5);
        ctx.fillRect(-tr.length * 0.5, tr.width * 0.5 - 9, 2.5, 5);
        ctx.restore();
      }

      // Tire smoke particles
      for (const sm of smokes) {
        ctx.save();
        ctx.globalAlpha = sm.alpha;
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.arc(sm.x, sm.y, sm.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Racing pack with headlights, neon underglow, suspension lean & nitro exhaust flames
      for (const r of racers) {
        if (Math.abs(r.x - camX) > viewHalfW || Math.abs(r.y - camY) > viewHalfH) continue;
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(r.angle);
        ctx.scale(1.08, 1.08);
        drawDetailedCar(ctx, r.car, r.custom, {
          steerAngle: r.steerAngle,
          wheelSpin: r.wheelSpin,
          braking: Math.abs(r.slipAngle) > 0.16,
          reversing: false,
          nitroActive: r.nitroTimer > 0,
          headlightsOn: true,
          lightIntensity: 0.42,
          durabilityRatio: 1,
          throttleVib: 0.32,
          speedNorm: 0.8,
          bodyRoll: Math.max(-1, Math.min(1, -r.slipAngle * 1.8)),
          pitch: r.nitroTimer > 0 ? -0.75 : 0,
          suspensionBounce: Math.sin(nowSec * 14 + r.wheelSpin) * 0.3,
          timeSec: nowSec,
        });
        ctx.restore();
      }

      ctx.restore(); // end camera transform

      // Cached contrast vignette so hub glass stays ultra-legible
      if (!cachedVig || cachedVigW !== w || cachedVigH !== h) {
        cachedVigW = w;
        cachedVigH = h;
        cachedVig = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.18, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
        cachedVig.addColorStop(0, 'rgba(11, 13, 17, 0.18)');
        cachedVig.addColorStop(1, 'rgba(11, 13, 17, 0.72)');
      }
      ctx.fillStyle = cachedVig;
      ctx.fillRect(0, 0, w, h);

      ctx.restore();
    };

    const tick = (now: number) => {
      if (!prefersReduced) {
        rafId = requestAnimationFrame(tick);
      }
      if (document.hidden) {
        lastTime = now;
        return;
      }
      if (now - lastDrawTime < minFrameMs) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      lastDrawTime = now;
      if (!prefersReduced) {
        stepSimulation(dt);
      }
      drawScene();
    };

    drawScene();
    if (!prefersReduced) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      lightSprites.clear();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#0B0D11]" aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full block opacity-90" />
      <div className="absolute inset-0 bg-[#0B0D11]/25" />
    </div>
  );
}
