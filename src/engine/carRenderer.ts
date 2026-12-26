import { CarCustomization, CarDefinition } from '../types/game';

export interface CarRenderDynamicState {
  steerAngle: number; // radians, front wheel turn
  wheelSpin: number; // radians
  braking: boolean;
  reversing: boolean;
  nitroActive: boolean;
  headlightsOn: boolean;
  lightIntensity?: number; // 0..1 for night cones
  durabilityRatio?: number; // 0..1
  throttleVib?: number; // subtle engine vibration
  speedNorm?: number; // 0..1
  bodyRoll?: number; // -1..1 lateral G lean in corners/drifts
  pitch?: number; // -1..1 +1 nose dive on brake, -1 squat on accel/nitro
  suspensionBounce?: number; // -1..1 road micro-bounce
  hitFlash?: number; // 0..1 collision recoil glint
  timeSec: number;
}

function shadeHex(hex: string, percent: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(num)) return hex;
  const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) + Math.round(2.55 * percent)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + Math.round(2.55 * percent)));
  const b = Math.min(255, Math.max(0, (num & 0xff) + Math.round(2.55 * percent)));
  return `rgb(${r}, ${g}, ${b})`;
}

function drawCarbonWeaveOverlay(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  alpha = 0.28
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#090B0E';
  ctx.lineWidth = 1.6;
  const step = 6;
  for (let x = x0 - h; x < x0 + w + h; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x + h, y0 + h);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 0.8;
  for (let x = x0 - h + 2; x < x0 + w + h; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x + h, y0 + h);
    ctx.stroke();
  }
  ctx.restore();
}

function fillBodyPaint(
  ctx: CanvasRenderingContext2D,
  custom: CarCustomization,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): void {
  const sec = custom.secondaryColor || '#18181B';
  if (custom.paintFinish === 'matte') {
    ctx.fillStyle = custom.paintColor;
    ctx.fill();
    return;
  }

  if (custom.paintFinish === 'gradient') {
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, custom.paintColor);
    grad.addColorStop(0.55, shadeHex(custom.paintColor, 14));
    grad.addColorStop(1, sec);
    ctx.fillStyle = grad;
    ctx.fill();
    return;
  }

  if (custom.paintFinish === 'two_tone') {
    ctx.fillStyle = custom.paintColor;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = sec;
    ctx.beginPath();
    ctx.moveTo(x0 - 10, (y0 + y1) * 0.5 + 4);
    ctx.lineTo(x1 + 10, (y0 + y1) * 0.5 - 6);
    ctx.lineTo(x1 + 10, y1 + 20);
    ctx.lineTo(x0 - 10, y1 + 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x0 - 10, (y0 + y1) * 0.5 + 4);
    ctx.lineTo(x1 + 10, (y0 + y1) * 0.5 - 6);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (custom.paintFinish === 'carbon') {
    const grad = ctx.createLinearGradient(0, y0, 0, y1);
    grad.addColorStop(0, '#27272A');
    grad.addColorStop(0.45, '#18181B');
    grad.addColorStop(1, '#09090B');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawCarbonWeaveOverlay(ctx, x0, y0, x1 - x0, y1 - y0, 0.5);
    ctx.restore();
    return;
  }

  if (custom.paintFinish === 'pearl') {
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, shadeHex(custom.paintColor, -14));
    grad.addColorStop(0.48, shadeHex(custom.paintColor, 36));
    grad.addColorStop(1, shadeHex(custom.paintColor, -12));
    ctx.fillStyle = grad;
    ctx.fill();
    return;
  }

  // Metallic default
  const grad = ctx.createLinearGradient(0, y0, 0, y1);
  grad.addColorStop(0, shadeHex(custom.paintColor, -18));
  grad.addColorStop(0.28, shadeHex(custom.paintColor, 18));
  grad.addColorStop(0.5, shadeHex(custom.paintColor, 28));
  grad.addColorStop(0.75, custom.paintColor);
  grad.addColorStop(1, shadeHex(custom.paintColor, -24));
  ctx.fillStyle = grad;
  ctx.fill();
}

function drawWheel(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  wLen: number,
  wThick: number,
  steer: number,
  spin: number,
  rimStyle: CarCustomization['rimStyle'],
  rimColor: string,
  braking: boolean
): void {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.rotate(steer);

  // Subtle wheel-well shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  ctx.roundRect(-wLen * 0.54, -wThick * 0.56, wLen * 1.08, wThick * 1.12, 3.5);
  ctx.fill();

  // Tire rubber body
  ctx.fillStyle = '#0F1116';
  ctx.beginPath();
  ctx.roundRect(-wLen * 0.5, -wThick * 0.5, wLen, wThick, 3);
  ctx.fill();

  // Animated rotating tread blocks across tire crown
  const treadShift = (((spin * 2.8) % 5) + 5) % 5;
  ctx.fillStyle = '#222630';
  for (let tx = -wLen * 0.42 + treadShift; tx < wLen * 0.4; tx += 5) {
    ctx.fillRect(tx, -wThick * 0.42, 2.1, wThick * 0.84);
  }

  // Sidewall shoulder bevel
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(-wLen * 0.36, -wThick * 0.5, wLen * 0.72, 1.3);
  ctx.fillRect(-wLen * 0.36, wThick * 0.5 - 1.3, wLen * 0.72, 1.3);

  // Brake caliper/rotor heat glint when braking hard
  if (braking) {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.7)';
    ctx.fillRect(-2, wy < 0 ? -wThick * 0.28 : wThick * 0.08, 4, wThick * 0.22);
  }

  // Exposed outer alloy rim lip & spinning spoke shimmer
  const resolvedRim = rimStyle === 'gold_forged' ? '#F59E0B' : rimStyle === 'carbon_aero' ? '#64748B' : rimColor;
  const outerY = wy < 0 ? -wThick * 0.52 : wThick * 0.24;
  ctx.fillStyle = resolvedRim;
  ctx.beginPath();
  ctx.roundRect(-wLen * 0.32, outerY, wLen * 0.64, 2.3, 1);
  ctx.fill();

  const spokePhase = Math.sin(spin * 2.6);
  const spokeShift = spokePhase * (wLen * 0.16);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.fillRect(-1.5 + spokeShift, outerY + 0.2, 3, 1.8);
  ctx.fillRect(-1.5 - spokeShift * 0.7, outerY + 0.2, 2.2, 1.8);

  ctx.restore();
}

function traceTopDownSilhouette(
  ctx: CanvasRenderingContext2D,
  bodyStyle: CarDefinition['chassis']['bodyStyle'],
  halfL: number,
  halfW: number,
  noseTaper: number,
  tailTaper: number
): void {
  const noseW = halfW * (1 - noseTaper);
  const tailW = halfW * (1 - tailTaper);

  ctx.beginPath();
  if (bodyStyle === 'hot_hatch' || bodyStyle === 'euro_hatch') {
    // Squared-off hatchback tail, stubby nose
    ctx.moveTo(-halfL + 2, -tailW * 0.96);
    ctx.lineTo(-halfL + 2, tailW * 0.96);
    ctx.lineTo(halfL * 0.42, halfW);
    ctx.quadraticCurveTo(halfL * 0.9, halfW * 0.88, halfL, noseW * 0.86);
    ctx.quadraticCurveTo(halfL + 2.5, 0, halfL, -noseW * 0.86);
    ctx.quadraticCurveTo(halfL * 0.9, -halfW * 0.88, halfL * 0.42, -halfW);
  } else if (bodyStyle === 'muscle_fastback' || bodyStyle === 'muscle_sedan') {
    // Broad squared muscle shoulders, blunt grille nose
    const noseEdge = bodyStyle === 'muscle_sedan' ? 0.92 : 0.88;
    ctx.moveTo(-halfL, -tailW);
    ctx.lineTo(-halfL - 1, tailW);
    ctx.lineTo(-halfL * 0.35, halfW * 1.02);
    ctx.lineTo(halfL * 0.52, halfW);
    ctx.lineTo(halfL, halfW * noseEdge);
    ctx.lineTo(halfL + 2, 0);
    ctx.lineTo(halfL, -halfW * noseEdge);
    ctx.lineTo(halfL * 0.52, -halfW);
    ctx.lineTo(-halfL * 0.35, -halfW * 1.02);
  } else if (bodyStyle === 'mid_exotic' || bodyStyle === 'hyper_proto') {
    // Razor-sharp cab-forward exotic wedge with sculpted waist and wide rear haunches
    const rearHaunch = bodyStyle === 'hyper_proto' ? halfW * 1.06 : halfW * 1.03;
    ctx.moveTo(-halfL, -tailW * 0.92);
    ctx.quadraticCurveTo(-halfL - 2, 0, -halfL, tailW * 0.92);
    ctx.lineTo(-halfL * 0.45, rearHaunch);
    ctx.quadraticCurveTo(0, halfW * 0.92, halfL * 0.42, halfW * 0.95);
    ctx.quadraticCurveTo(halfL * 0.86, halfW * 0.72, halfL + 2, noseW * 0.68);
    ctx.quadraticCurveTo(halfL + 5, 0, halfL + 2, -noseW * 0.68);
    ctx.quadraticCurveTo(halfL * 0.86, -halfW * 0.72, halfL * 0.42, -halfW * 0.95);
    ctx.quadraticCurveTo(0, -halfW * 0.92, -halfL * 0.45, -rearHaunch);
  } else {
    // Sports coupes, rotary FD, time_attack, awd_supercar
    ctx.moveTo(-halfL, -tailW);
    ctx.quadraticCurveTo(-halfL - 2, 0, -halfL, tailW);
    ctx.lineTo(-halfL * 0.45, halfW);
    ctx.lineTo(halfL * 0.45, halfW);
    ctx.quadraticCurveTo(halfL * 0.88, halfW * 0.84, halfL, noseW * 0.82);
    ctx.quadraticCurveTo(halfL + 3, 0, halfL, -noseW * 0.82);
    ctx.quadraticCurveTo(halfL * 0.88, -halfW * 0.84, halfL * 0.45, -halfW);
    ctx.lineTo(-halfL * 0.45, -halfW);
  }
  ctx.closePath();
}

function drawTopDownDecals(
  ctx: CanvasRenderingContext2D,
  custom: CarCustomization,
  length: number,
  halfL: number,
  halfW: number,
  hoodRatio: number,
  cabinOffset: number
): void {
  if (custom.decal === 'none') return;

  if (custom.decal === 'twin_stripes') {
    ctx.fillStyle = custom.decalColor;
    ctx.fillRect(-halfL + 2, -5.2, length - 4, 3.4);
    ctx.fillRect(-halfL + 2, 1.8, length - 4, 3.4);
  } else if (custom.decal === 'side_slash') {
    ctx.fillStyle = custom.decalColor;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-halfL * 0.62, side * (halfW - 0.5));
      ctx.lineTo(halfL * 0.25, side * (halfW - 7.5));
      ctx.lineTo(halfL * 0.46, side * (halfW - 0.5));
      ctx.closePath();
      ctx.fill();
    }
  } else if (custom.decal === 'carbon_hood') {
    const hx = halfL * (1 - hoodRatio * 2.1);
    const hw = length * hoodRatio * 0.92;
    ctx.fillStyle = '#14161D';
    ctx.beginPath();
    ctx.roundRect(hx, -halfW * 0.64, hw, halfW * 1.28, 3);
    ctx.fill();
    drawCarbonWeaveOverlay(ctx, hx, -halfW * 0.64, hw, halfW * 1.28, 0.55);
  } else if (custom.decal === 'number_plate') {
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.ellipse(cabinOffset - 2, 0, 8.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = custom.decalColor === '#FFFFFF' ? '#18181B' : custom.decalColor;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('02', cabinOffset - 2, 0.5);
  } else if (custom.decal === 'flames') {
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#EA580C';
      ctx.beginPath();
      ctx.moveTo(halfL * 0.85, side * 2);
      ctx.lineTo(halfL * 0.12, side * (halfW * 0.72));
      ctx.lineTo(halfL * 0.34, side * (halfW * 0.42));
      ctx.lineTo(-halfL * 0.12, side * (halfW * 0.86));
      ctx.lineTo(halfL * 0.18, side * (halfW * 0.95));
      ctx.lineTo(halfL * 0.85, side * (halfW * 0.65));
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = custom.decalColor === '#FFFFFF' ? '#FACC15' : custom.decalColor;
      ctx.beginPath();
      ctx.moveTo(halfL * 0.78, side * 3);
      ctx.lineTo(halfL * 0.25, side * (halfW * 0.56));
      ctx.lineTo(halfL * 0.46, side * (halfW * 0.38));
      ctx.lineTo(halfL * 0.1, side * (halfW * 0.76));
      ctx.lineTo(halfL * 0.78, side * (halfW * 0.55));
      ctx.closePath();
      ctx.fill();
    }
  } else if (custom.decal === 'geometric') {
    ctx.fillStyle = custom.decalColor;
    ctx.beginPath();
    ctx.moveTo(-halfL * 0.85, -halfW);
    ctx.lineTo(-halfL * 0.2, -halfW * 0.2);
    ctx.lineTo(-halfL * 0.48, halfW);
    ctx.lineTo(-halfL * 0.78, halfW);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(halfL * 0.15, -halfW);
    ctx.lineTo(halfL * 0.62, 0);
    ctx.lineTo(halfL * 0.38, halfW);
    ctx.lineTo(-halfL * 0.05, 0);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (custom.decal === 'camo') {
    const patches = [
      [-halfL * 0.7, -halfW * 0.7, 16, 10, '#0F172A'],
      [-halfL * 0.25, halfW * 0.15, 18, 11, custom.decalColor],
      [halfL * 0.15, -halfW * 0.55, 15, 9, '#334155'],
      [halfL * 0.35, halfW * 0.2, 14, 9, '#0F172A'],
      [-halfL * 0.5, halfW * 0.3, 14, 8, custom.decalColor],
    ] as const;
    for (const [px, py, pw, ph, col] of patches) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + pw, py + 2);
      ctx.lineTo(px + pw - 3, py + ph);
      ctx.lineTo(px + 2, py + ph - 2);
      ctx.closePath();
      ctx.fill();
    }
  } else if (custom.decal === 'kanji_drift') {
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(halfL * 0.45, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = custom.decalColor;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-halfL * 0.7, side * (halfW - 1));
      ctx.lineTo(halfL * 0.1, side * (halfW - 9));
      ctx.lineTo(halfL * 0.22, side * (halfW - 9));
      ctx.lineTo(-halfL * 0.5, side * (halfW - 1));
      ctx.closePath();
      ctx.fill();
    }
  } else if (custom.decal === 'apex_gt') {
    const gold = custom.decalColor || '#F59E0B';
    ctx.strokeStyle = gold;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-halfL + 4, -halfW * 0.78);
    ctx.lineTo(halfL * 0.72, -halfW * 0.48);
    ctx.lineTo(halfL - 3, 0);
    ctx.lineTo(halfL * 0.72, halfW * 0.48);
    ctx.lineTo(-halfL + 4, halfW * 0.78);
    ctx.stroke();

    ctx.fillStyle = gold;
    ctx.fillRect(-halfL + 3, -1.2, length - 12, 2.4);
  }
}

export function drawDetailedCar(
  ctx: CanvasRenderingContext2D,
  car: CarDefinition,
  custom: CarCustomization,
  state: CarRenderDynamicState
): void {
  const { bodyStyle, length, width, hoodRatio, cabinOffset, noseTaper, tailTaper, headlightStyle, ventStyle } =
    car.chassis;
  const wideExtra =
    custom.bodyKit === 'widebody' ? 4.8 : custom.bodyKit === 'gt_endurance' ? 5.8 : custom.bodyKit === 'street_aero' ? 2.4 : 0;
  const halfL = length * 0.5;
  const halfW = (width + wideExtra) * 0.5;
  const noseW = halfW * (1 - noseTaper);
  const tailW = halfW * (1 - tailTaper);

  const roll = state.bodyRoll ?? 0;
  const pitch = state.pitch ?? 0;
  const bounce = state.suspensionBounce ?? 0;
  const vibY = state.throttleVib ? Math.sin(state.timeSec * 55) * state.throttleVib * 0.48 : 0;

  ctx.save();
  ctx.translate(0, vibY);

  // 1. Headlight Cones (dual projector + beam wash)
  if (state.headlightsOn) {
    const beamAlpha = state.lightIntensity ?? 0.32;
    const beamLen = 205 + (state.speedNorm ?? 0) * 75;
    const beamSpread = 54;
    for (const side of [-1, 1]) {
      const hy = side * (halfW * 0.62);
      const grad = ctx.createLinearGradient(halfL - 2, hy, halfL + beamLen, hy);
      grad.addColorStop(0, `rgba(254, 249, 195, ${beamAlpha})`);
      grad.addColorStop(0.4, `rgba(254, 243, 199, ${beamAlpha * 0.36})`);
      grad.addColorStop(1, 'rgba(254, 243, 199, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(halfL - 4, hy - 3);
      ctx.lineTo(halfL + beamLen, hy - beamSpread);
      ctx.lineTo(halfL + beamLen, hy + beamSpread);
      ctx.lineTo(halfL - 4, hy + 3);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 2. Fast GPU-friendly Neon Underglow (layered soft radial aura, zero shadowBlur stall)
  if (custom.neonColor) {
    ctx.save();
    ctx.fillStyle = custom.neonColor;
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.roundRect(-halfL - 8, -halfW - 9, length + 16, (halfW + 9) * 2, 18);
    ctx.fill();
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.roundRect(-halfL - 3, -halfW - 4, length + 6, (halfW + 4) * 2, 13);
    ctx.fill();
    ctx.restore();
  }

  // 3. Multi-layered Ground Contact & Ambient Shadow (shifts opposite roll/pitch)
  const shOffX = -pitch * 2.4;
  const shOffY = 4 - roll * 2.6;
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
  ctx.beginPath();
  ctx.roundRect(-halfL - 5 + shOffX, -halfW + shOffY - 1, length + 12, halfW * 2 + 6, 12);
  ctx.fill();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.roundRect(-halfL - 2 + shOffX * 0.6, -halfW + shOffY + 1, length + 5, halfW * 2 + 1, 9);
  ctx.fill();
  ctx.restore();

  // 4. Four Planted Wheels (drawn before sprung body so fenders tuck cleanly)
  const frontWheelX = halfL * 0.58;
  const rearWheelX = -halfL * 0.58;
  const wheelY = halfW - 1.4;
  drawWheel(ctx, frontWheelX, -wheelY, 15.5, 6.4, state.steerAngle, state.wheelSpin, custom.rimStyle, custom.rimColor, state.braking);
  drawWheel(ctx, frontWheelX, wheelY, 15.5, 6.4, state.steerAngle, state.wheelSpin, custom.rimStyle, custom.rimColor, state.braking);
  drawWheel(ctx, rearWheelX, -wheelY, 16.5, 7.2, 0, state.wheelSpin, custom.rimStyle, custom.rimColor, state.braking);
  drawWheel(ctx, rearWheelX, wheelY, 16.5, 7.2, 0, state.wheelSpin, custom.rimStyle, custom.rimColor, state.braking);

  // 5. Sprung Upper Chassis (Suspension Weight Transfer: Body Roll, Squat/Dive & Bounce)
  ctx.save();
  ctx.translate(-pitch * 2.1, roll * 3.1);
  ctx.scale(1 + bounce * 0.014, (1 - Math.abs(roll) * 0.032) * (1 + bounce * 0.014));

  // Exhaust Tips & Dynamic Multi-Stage Nitro Flames
  const exhaustOffsets: number[] =
    custom.exhaust === 'single'
      ? [halfW * 0.45]
      : custom.exhaust === 'dual_chrome'
        ? [-halfW * 0.48, halfW * 0.48]
        : custom.exhaust === 'center_twin'
          ? [-4, 4]
          : [-halfW * 0.54, -halfW * 0.34, halfW * 0.34, halfW * 0.54];

  for (const ey of exhaustOffsets) {
    ctx.fillStyle = '#9CA3AF';
    ctx.fillRect(-halfL - 4.5, ey - 2.4, 5.5, 4.8);
    if (custom.exhaust === 'quad_titanium' || custom.exhaust === 'center_twin') {
      ctx.fillStyle = '#60A5FA';
      ctx.fillRect(-halfL - 4.5, ey - 1.9, 1.5, 3.8);
    }
    ctx.fillStyle = '#090B0E';
    ctx.fillRect(-halfL - 4.5, ey - 1.2, 2.2, 2.4);
  }

  if (state.nitroActive) {
    const flicker = 0.85 + Math.sin(state.timeSec * 72) * 0.22;
    for (const ey of exhaustOffsets) {
      const fLen = (27 + Math.sin(state.timeSec * 90 + ey) * 9) * flicker;
      const grad = ctx.createLinearGradient(-halfL - 3, ey, -halfL - 3 - fLen, ey);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.22, '#38BDF8');
      grad.addColorStop(0.65, '#F59E0B');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-halfL - 3, ey - 4);
      ctx.lineTo(-halfL - 3 - fLen, ey);
      ctx.lineTo(-halfL - 3, ey + 4);
      ctx.closePath();
      ctx.fill();

      // Inner white-blue shock diamond core
      ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
      ctx.beginPath();
      ctx.moveTo(-halfL - 3, ey - 1.8);
      ctx.lineTo(-halfL - 3 - fLen * 0.42, ey);
      ctx.lineTo(-halfL - 3, ey + 1.8);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Front Splitter, Intake & Canards
  if (custom.bumper !== 'stock') {
    ctx.fillStyle = '#14161D';
    ctx.beginPath();
    ctx.moveTo(halfL - 2, -halfW + 0.5);
    ctx.lineTo(halfL + (custom.bumper === 'canards' ? 7.5 : 5.2), -halfW * 0.72);
    ctx.lineTo(halfL + (custom.bumper === 'canards' ? 7.5 : 5.2), halfW * 0.72);
    ctx.lineTo(halfL - 2, halfW - 0.5);
    ctx.closePath();
    ctx.fill();

    if (custom.bumper === 'canards') {
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(halfL + 1.2, -halfW - 1.6, 4.2, 2.8);
      ctx.fillRect(halfL + 1.2, halfW - 1.2, 4.2, 2.8);
    }
  }

  // Rear Diffuser Apron
  ctx.fillStyle = '#111319';
  ctx.fillRect(-halfL - 1.5, -tailW * 0.72, 3.5, tailW * 1.44);
  ctx.fillStyle = '#27272A';
  for (const fx of [-tailW * 0.45, -tailW * 0.16, tailW * 0.16, tailW * 0.45]) {
    ctx.fillRect(-halfL - 1.8, fx - 0.7, 3.5, 1.4);
  }

  // Body Kit Side Skirts
  if (custom.bodyKit !== 'stock') {
    ctx.fillStyle = '#14161D';
    ctx.beginPath();
    ctx.roundRect(-halfL * 0.88, -halfW - 1.6, length * 0.82, (halfW + 1.6) * 2, 6);
    ctx.fill();
  }

  // 6. Unique Chassis Silhouette + Paint Finish + Clipped Decals + Gloss Reflections
  traceTopDownSilhouette(ctx, bodyStyle, halfL, halfW, noseTaper, tailTaper);
  fillBodyPaint(ctx, custom, -halfL, -halfW, halfL, halfW);

  ctx.save();
  traceTopDownSilhouette(ctx, bodyStyle, halfL, halfW, noseTaper, tailTaper);
  ctx.clip();

  drawTopDownDecals(ctx, custom, length, halfL, halfW, hoodRatio, cabinOffset);

  // Subtle Clearcoat Specular Reflection Sweep (non-matte paint)
  if (custom.paintFinish !== 'matte') {
    const sheenOffset = Math.sin(state.timeSec * 0.9 + roll * 1.6) * 10;
    const specGrad = ctx.createLinearGradient(-halfL * 0.4 + sheenOffset, -halfW, halfL * 0.6 + sheenOffset, halfW);
    specGrad.addColorStop(0, 'rgba(255,255,255,0)');
    specGrad.addColorStop(0.45, custom.paintFinish === 'pearl' ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.12)');
    specGrad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
    specGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = specGrad;
    ctx.fillRect(-halfL - 4, -halfW - 4, length + 8, halfW * 2 + 8);
  }

  // Panel Seams (Hood crease, door shutlines, front grille intake)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.lineWidth = 0.9;
  const hoodLineX = halfL * (1 - hoodRatio * 1.75);
  ctx.beginPath();
  // Door vertical shutlines
  ctx.moveTo(hoodLineX, -halfW * 0.88);
  ctx.lineTo(hoodLineX + 2, halfW * 0.88);
  ctx.moveTo(-halfL * 0.38, -halfW * 0.92);
  ctx.lineTo(-halfL * 0.36, halfW * 0.92);
  // Subtle hood V-contour crease
  ctx.moveTo(halfL * 0.88, -noseW * 0.36);
  ctx.lineTo(hoodLineX, -halfW * 0.56);
  ctx.moveTo(halfL * 0.88, noseW * 0.36);
  ctx.lineTo(hoodLineX, halfW * 0.56);
  ctx.stroke();

  // Front Bumper Grille Mesh
  ctx.fillStyle = '#090B0F';
  ctx.beginPath();
  ctx.roundRect(halfL - 3.6, -noseW * 0.44, 4.2, noseW * 0.88, 1.5);
  ctx.fill();

  ctx.restore();

  // Crisp Silhouette Rim Outline + Collision Impact Highlight
  traceTopDownSilhouette(ctx, bodyStyle, halfL, halfW, noseTaper, tailTaper);
  ctx.strokeStyle = state.hitFlash && state.hitFlash > 0.05 ? `rgba(251, 191, 36, ${Math.min(1, state.hitFlash)})` : 'rgba(0,0,0,0.72)';
  ctx.lineWidth = state.hitFlash && state.hitFlash > 0.05 ? 2.2 : 1.4;
  ctx.stroke();

  // Top fender specular edge highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-halfL * 0.72, -halfW * 0.86);
  ctx.lineTo(halfL * 0.55, -halfW * 0.86);
  ctx.stroke();

  // Widebody fender arch flares
  if (custom.bodyKit === 'widebody' || custom.bodyKit === 'gt_endurance') {
    ctx.strokeStyle = shadeHex(custom.paintColor, 22);
    ctx.lineWidth = 2.3;
    for (const wx of [frontWheelX, rearWheelX]) {
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(wx, side * (halfW - 1.5), 9.2, side > 0 ? 0.15 : Math.PI + 0.15, side > 0 ? Math.PI - 0.15 : Math.PI * 2 - 0.15);
        ctx.stroke();
      }
    }
  }

  // 7. Hood Vents / Scoops / Body-Specific Details
  const hoodX = halfL * 0.55;
  if (ventStyle === 'hood_scoop') {
    ctx.fillStyle = '#111318';
    ctx.beginPath();
    ctx.roundRect(hoodX - 9, -5.5, 13, 11, 2);
    ctx.fill();
    ctx.fillStyle = '#374151';
    ctx.fillRect(hoodX + 2, -4.5, 3, 9);
  } else if (ventStyle === 'twin_vents') {
    ctx.fillStyle = 'rgba(12, 14, 18, 0.88)';
    ctx.fillRect(hoodX - 6, -9, 9, 4.5);
    ctx.fillRect(hoodX - 6, 4.5, 9, 4.5);
  } else if (ventStyle === 'naca') {
    ctx.fillStyle = 'rgba(12, 14, 18, 0.84)';
    ctx.beginPath();
    ctx.moveTo(hoodX + 4, -3);
    ctx.lineTo(hoodX - 6, -6);
    ctx.lineTo(hoodX - 6, 6);
    ctx.lineTo(hoodX + 4, 3);
    ctx.closePath();
    ctx.fill();
  }

  // 8. Cabin Glasshouse, Driver Peek, Roof Parallax & Rear Deck
  const cabParallaxX = -pitch * 1.1;
  const cabParallaxY = roll * 2.2;
  ctx.save();
  ctx.translate(cabParallaxX, cabParallaxY);

  const cabinW = halfW * (bodyStyle === 'mid_exotic' || bodyStyle === 'hyper_proto' ? 0.68 : 0.72);
  const cabFront = cabinOffset + length * (bodyStyle === 'hot_hatch' || bodyStyle === 'euro_hatch' ? 0.18 : 0.16);
  const cabRear =
    cabinOffset -
    length * (bodyStyle === 'hot_hatch' || bodyStyle === 'euro_hatch' ? 0.34 : bodyStyle === 'mid_exotic' ? 0.18 : 0.25);

  // Tinted Glass Enclosure
  ctx.fillStyle = `rgba(9, 13, 20, ${custom.windowTint})`;
  ctx.beginPath();
  ctx.roundRect(cabRear - 6, -cabinW, cabFront - cabRear + 12, cabinW * 2, bodyStyle === 'hyper_proto' ? 10 : 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Subtle Cockpit Interior & Driver Helmet Silhouette when window tint isn't full limo-black
  if (custom.windowTint < 0.88) {
    ctx.save();
    ctx.globalAlpha = Math.max(0.18, (0.95 - custom.windowTint) * 0.85);
    // Dashboard & steering wheel
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(cabFront - 4, -cabinW + 3, 5, (cabinW - 3) * 2);
    // Driver shoulders + helmet (left-hand seat)
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(cabinOffset - 4, -cabinW * 0.68, 7, 8, 3);
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(cabinOffset - 0.5, -cabinW * 0.32, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Roof Panel + Subtle Clearcoat Sheen
  ctx.fillStyle =
    custom.paintFinish === 'carbon'
      ? '#18181B'
      : custom.paintFinish === 'matte'
        ? shadeHex(custom.paintColor, -8)
        : shadeHex(custom.paintColor, 12);
  ctx.beginPath();
  ctx.roundRect(cabRear + 3, -cabinW + 2.5, (cabFront - cabRear) * 0.68, (cabinW - 2.5) * 2, 4);
  ctx.fill();

  if (custom.paintFinish !== 'matte') {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(cabRear + 5, -cabinW + 3.5, (cabFront - cabRear) * 0.55, (cabinW - 3.5) * 0.85, 3);
    ctx.fill();
  }

  // Body-specific roof/rear engine features
  if (bodyStyle === 'rotary_fd') {
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cabRear + 5, 0);
    ctx.lineTo(cabFront - 4, 0);
    ctx.stroke();
  } else if (bodyStyle === 'mid_exotic') {
    ctx.fillStyle = '#090B10';
    ctx.fillRect(-halfL * 0.74, -cabinW * 0.78, halfL * 0.45, cabinW * 1.56);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    for (let lx = -halfL * 0.7; lx < -halfL * 0.32; lx += 4.5) {
      ctx.beginPath();
      ctx.moveTo(lx, -cabinW * 0.7);
      ctx.lineTo(lx, cabinW * 0.7);
      ctx.stroke();
    }
  } else if (bodyStyle === 'hyper_proto') {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(cabRear - 2, -2.5, 10, 5);
    ctx.fillStyle = custom.secondaryColor || '#F59E0B';
    ctx.fillRect(-halfL + 3, -1.6, halfL * 0.72, 3.2);
  } else if (bodyStyle === 'muscle_fastback') {
    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 1.6;
    for (let lx = cabRear - 5; lx <= cabRear + 2; lx += 3) {
      ctx.beginPath();
      ctx.moveTo(lx, -cabinW + 2);
      ctx.lineTo(lx, cabinW - 2);
      ctx.stroke();
    }
  }

  // Windshield & Rear Window Gloss Reflection Streaks
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(cabFront + 2.5, -cabinW + 3);
  ctx.lineTo(cabFront - 3, cabinW - 3);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cabRear - 2, -cabinW + 3.5);
  ctx.lineTo(cabRear - 4.5, cabinW - 3.5);
  ctx.stroke();

  ctx.restore(); // end cabin parallax

  // Side Mirrors
  ctx.fillStyle = shadeHex(custom.paintColor, -15);
  ctx.beginPath();
  ctx.roundRect(cabFront - 2, -halfW - 2.6, 4.6, 3.1, 1);
  ctx.roundRect(cabFront - 2, halfW - 0.5, 4.6, 3.1, 1);
  ctx.fill();

  // 9. Distinct Headlights (Projector lens + DRL signature eyebrow)
  const hlColor = state.headlightsOn ? '#FEF9C3' : '#CBD5E1';
  if (headlightStyle === 'wedge' || headlightStyle === 'hyper') {
    for (const side of [-1, 1]) {
      ctx.fillStyle = hlColor;
      ctx.beginPath();
      ctx.moveTo(halfL, side * (noseW * 0.35));
      ctx.lineTo(halfL - 9, side * (halfW * 0.78));
      ctx.lineTo(halfL - 12, side * (halfW * 0.62));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  } else if (headlightStyle === 'muscle') {
    for (const side of [-1, 1]) {
      ctx.fillStyle = hlColor;
      ctx.fillRect(halfL - 3.8, side * (halfW * 0.68) - 2, 3.8, 3);
      ctx.fillRect(halfL - 3.8, side * (halfW * 0.45) - 2, 3.8, 3);
    }
  } else {
    for (const side of [-1, 1]) {
      ctx.fillStyle = hlColor;
      ctx.beginPath();
      ctx.roundRect(halfL - 4.8, side * (halfW * 0.55) - 3.2, 4.8, 6.4, 1.8);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(halfL - 2.2, side * (halfW * 0.55) - 1.5, 1.8, 3);
    }
  }

  // 10. Distinct Taillights + Fast Glow Bloom + High-Mount Center Brake Light
  const tailGlow = state.braking ? '#FF3B3B' : '#B91C1C';
  if (state.braking) {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
    ctx.beginPath();
    ctx.roundRect(-halfL - 6, -tailW * 0.9, 9, tailW * 1.8, 4);
    ctx.fill();
    // Center high-mount stop strip
    ctx.fillStyle = '#FF4D4D';
    ctx.fillRect(cabRear - 6, -6, 2, 12);
  }
  ctx.fillStyle = tailGlow;
  if (bodyStyle === 'muscle_sedan' || bodyStyle === 'hyper_proto') {
    ctx.fillRect(-halfL, -tailW * 0.78, 3.4, tailW * 1.56);
  } else if (bodyStyle === 'awd_supercar') {
    for (const ty of [-tailW * 0.68, -tailW * 0.42, tailW * 0.42, tailW * 0.68]) {
      ctx.beginPath();
      ctx.arc(-halfL + 1.6, ty, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(-halfL, side * (tailW * 0.6) - 3.6, 3.4, 7.2, 1);
      ctx.fill();
    }
  }
  if (state.reversing) {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-halfL, -4.5, 2.8, 3.2);
    ctx.fillRect(-halfL, 1.3, 2.8, 3.2);
  }

  // 11. Rear Spoiler & Aerodynamic Wing
  if (custom.spoiler === 'street_lip') {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(-halfL + 1, -tailW * 0.88, 4, tailW * 1.76);
  } else if (custom.spoiler === 'drag_ducktail') {
    ctx.fillStyle = shadeHex(custom.paintColor, -10);
    ctx.fillRect(-halfL - 2, -tailW * 0.94, 6.5, tailW * 1.88);
  } else if (custom.spoiler === 'gt_wing') {
    ctx.fillStyle = '#374151';
    ctx.fillRect(-halfL + 2, -tailW * 0.45, 5, 2.2);
    ctx.fillRect(-halfL + 2, tailW * 0.45 - 2.2, 5, 2.2);
    ctx.fillStyle = '#111318';
    ctx.fillRect(-halfL - 4.5, -halfW + 0.5, 7.2, halfW * 2 - 1);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(-halfL - 2, -halfW + 2, 2, halfW * 2 - 4);
    ctx.fillStyle = custom.secondaryColor || '#F59E0B';
    ctx.fillRect(-halfL - 5.2, -halfW - 0.3, 8.2, 2.2);
    ctx.fillRect(-halfL - 5.2, halfW - 1.9, 8.2, 2.2);
  }

  // 12. Light wear scratches if damaged
  if (state.durabilityRatio !== undefined && state.durabilityRatio < 0.5) {
    ctx.strokeStyle = 'rgba(229, 231, 235, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(halfL * 0.4, -halfW * 0.5);
    ctx.lineTo(halfL * 0.1, -halfW * 0.25);
    ctx.moveTo(-halfL * 0.3, halfW * 0.6);
    ctx.lineTo(-halfL * 0.5, halfW * 0.3);
    ctx.stroke();
  }

  ctx.restore(); // end sprung chassis
  ctx.restore(); // end vibY
}

export type ShowroomViewMode = 'turntable' | 'side' | 'front' | 'rear';

function drawDetailedRimWheel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  spin: number,
  rimStyle: CarCustomization['rimStyle'],
  rimColor: string,
  accentColor: string
): void {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.fillStyle = '#0D0F14';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#252934';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 1.5, 0, Math.PI * 2);
  ctx.stroke();

  const rimR = radius * 0.66;

  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(0, 0, rimR * 0.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(0, 0, rimR * 0.78, -0.55, 0.55);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#090B0F';
  ctx.beginPath();
  ctx.arc(0, 0, rimR, 0, Math.PI * 2);
  ctx.fill();

  const resolvedRim = rimStyle === 'gold_forged' ? '#F59E0B' : rimStyle === 'carbon_aero' ? '#4B5563' : rimColor;

  ctx.save();
  ctx.rotate(spin);

  if (rimStyle === 'turbofan') {
    ctx.fillStyle = resolvedRim;
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rimR * 0.35, Math.sin(a) * rimR * 0.35);
      ctx.lineTo(Math.cos(a + 0.2) * rimR * 0.9, Math.sin(a + 0.2) * rimR * 0.9);
      ctx.stroke();
    }
  } else if (rimStyle === 'deep_mesh') {
    ctx.strokeStyle = resolvedRim;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI * 2) / 10;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a + 0.14) * rimR, Math.sin(a + 0.14) * rimR);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - 0.14) * rimR, Math.sin(a - 0.14) * rimR);
      ctx.stroke();
    }
  } else if (rimStyle === 'carbon_aero') {
    ctx.fillStyle = '#1F2937';
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rimR * 0.94, a - 0.22, a + 0.22);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#9CA3AF';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, rimR * 0.92, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const spokes = rimStyle === 'gold_forged' ? 7 : 5;
    ctx.strokeStyle = resolvedRim;
    ctx.lineWidth = rimStyle === 'gold_forged' ? 2.1 : 2.6;
    for (let i = 0; i < spokes; i++) {
      const a = (i * Math.PI * 2) / spokes;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * rimR * 0.94, Math.sin(a) * rimR * 0.94);
      ctx.stroke();
    }
  }

  ctx.restore();

  ctx.strokeStyle = resolvedRim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, rimR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#18181B';
  ctx.beginPath();
  ctx.arc(0, 0, rimR * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = resolvedRim;
  ctx.beginPath();
  ctx.arc(0, 0, rimR * 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawCarStudioView(
  ctx: CanvasRenderingContext2D,
  car: CarDefinition,
  custom: CarCustomization,
  viewMode: ShowroomViewMode,
  turntableAngle: number,
  state: CarRenderDynamicState
): void {
  if (viewMode === 'turntable') {
    ctx.save();
    ctx.rotate(turntableAngle);
    drawDetailedCar(ctx, car, custom, state);
    ctx.restore();
    return;
  }

  const { bodyStyle, length, width, hoodRatio, cabinOffset, noseTaper, headlightStyle, ventStyle } = car.chassis;
  const vibY = state.throttleVib ? Math.sin(state.timeSec * 55) * state.throttleVib * 0.5 : 0;

  if (viewMode === 'side') {
    const scaleL = length * 1.48;
    const halfL = scaleL * 0.5;
    const isHatch = bodyStyle === 'hot_hatch' || bodyStyle === 'euro_hatch';
    const isMuscle = bodyStyle === 'muscle_fastback' || bodyStyle === 'muscle_sedan';
    const isExotic = bodyStyle === 'mid_exotic' || bodyStyle === 'hyper_proto';
    const bodyH = isExotic ? 24 : isMuscle ? 29 : isHatch ? 33 : 27;
    const groundY = 18;
    const beltY = groundY - bodyH * 0.56;
    const roofY = groundY - bodyH - (isExotic ? 9 : isHatch ? 15 : 12);

    ctx.save();
    ctx.translate(0, vibY);

    if (custom.neonColor) {
      ctx.save();
      ctx.fillStyle = custom.neonColor;
      ctx.globalAlpha = 0.16;
      ctx.beginPath();
      ctx.ellipse(0, groundY + 4, halfL * 1.12, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      ctx.ellipse(0, groundY + 4, halfL * 0.98, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(0, groundY + 4, halfL * 0.86, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.beginPath();
    ctx.ellipse(0, groundY + 3, halfL * 1.02, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (state.headlightsOn) {
      const grad = ctx.createLinearGradient(halfL, beltY + 1, halfL + 115, beltY + 8);
      grad.addColorStop(0, 'rgba(254, 249, 195, 0.42)');
      grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(halfL - 2, beltY - 1);
      ctx.lineTo(halfL + 115, groundY - 22);
      ctx.lineTo(halfL + 115, groundY + 6);
      ctx.lineTo(halfL - 2, beltY + 6);
      ctx.closePath();
      ctx.fill();
    }

    // Rear exhaust & nitro flame
    ctx.fillStyle = '#9CA3AF';
    ctx.fillRect(-halfL - 5, groundY - 9, 7, 4);
    if (state.nitroActive) {
      const fLen = 28 + Math.sin(state.timeSec * 70) * 9;
      const fg = ctx.createLinearGradient(-halfL - 5, groundY - 7, -halfL - 5 - fLen, groundY - 7);
      fg.addColorStop(0, '#FFFFFF');
      fg.addColorStop(0.3, '#38BDF8');
      fg.addColorStop(0.7, '#F59E0B');
      fg.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-halfL - 5, groundY - 10.5);
      ctx.lineTo(-halfL - 5 - fLen, groundY - 7);
      ctx.lineTo(-halfL - 5, groundY - 3.5);
      ctx.closePath();
      ctx.fill();
    }

    // Rear spoiler
    if (custom.spoiler === 'street_lip') {
      ctx.fillStyle = '#18181B';
      ctx.fillRect(-halfL + 1, beltY - 4, 8, 4);
    } else if (custom.spoiler === 'drag_ducktail') {
      ctx.fillStyle = shadeHex(custom.paintColor, -12);
      ctx.beginPath();
      ctx.moveTo(-halfL + 10, beltY);
      ctx.lineTo(-halfL - 4, beltY - 8);
      ctx.lineTo(-halfL + 2, beltY + 2);
      ctx.closePath();
      ctx.fill();
    } else if (custom.spoiler === 'gt_wing') {
      ctx.fillStyle = '#27272A';
      ctx.fillRect(-halfL + 7, beltY - 13, 3.5, 14);
      ctx.fillStyle = '#111318';
      ctx.beginPath();
      ctx.roundRect(-halfL - 4, beltY - 17, 19, 4.5, 1.5);
      ctx.fill();
      ctx.fillStyle = custom.secondaryColor || '#F59E0B';
      ctx.fillRect(-halfL - 3, beltY - 18, 12, 5.5);
    }

    // Hyper Proto dorsal sharkfin behind cockpit
    if (bodyStyle === 'hyper_proto') {
      ctx.fillStyle = '#18181B';
      ctx.beginPath();
      ctx.moveTo(-halfL * 0.25, roofY + 2);
      ctx.lineTo(-halfL + 8, beltY - 2);
      ctx.lineTo(-halfL * 0.45, beltY - 1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = custom.secondaryColor || '#F59E0B';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-halfL * 0.25, roofY + 2);
      ctx.lineTo(-halfL + 8, beltY - 2);
      ctx.stroke();
    }

    const hoodX = halfL * (1 - hoodRatio * 1.45);
    const cabShift = cabinOffset * 1.1;
    const roofFrontX = hoodX - (isExotic ? 8 : 14);
    const roofRearX = isHatch ? -halfL + 10 : -halfL * 0.48 + cabShift * 0.4;
    const noseDrop = isExotic ? 7 : isMuscle ? 2 : 4;

    const traceSideBody = () => {
      ctx.beginPath();
      ctx.moveTo(-halfL + 3, groundY - 4);
      ctx.lineTo(-halfL, beltY + 2);
      ctx.lineTo(-halfL + 4, beltY - 2);
      if (isHatch) {
        ctx.lineTo(roofRearX, roofY + 2);
      } else if (bodyStyle === 'muscle_fastback') {
        ctx.lineTo(roofRearX - 6, roofY + 2);
      } else {
        ctx.lineTo(-halfL * 0.65, beltY - 2);
        ctx.lineTo(roofRearX, roofY + 1);
      }
      ctx.quadraticCurveTo((roofFrontX + roofRearX) * 0.5, roofY - 2, roofFrontX, roofY + 2);
      ctx.lineTo(hoodX, beltY - 2);
      ctx.quadraticCurveTo(halfL * 0.72, beltY - 2 + noseDrop * 0.4, halfL - 2, beltY + noseDrop);
      ctx.quadraticCurveTo(halfL + 3, groundY - 7, halfL - 3, groundY - 4);
      ctx.closePath();
    };

    traceSideBody();
    fillBodyPaint(ctx, custom, -halfL, roofY, halfL, groundY);

    // Clipped Side Decals
    ctx.save();
    traceSideBody();
    ctx.clip();

    if (custom.decal === 'carbon_hood') {
      ctx.fillStyle = '#18181B';
      ctx.fillRect(hoodX, beltY - 3, halfL - hoodX - 6, 4);
    } else if (custom.decal === 'side_slash') {
      ctx.fillStyle = custom.decalColor;
      ctx.beginPath();
      ctx.moveTo(-halfL * 0.42, groundY - 6);
      ctx.lineTo(halfL * 0.28, beltY + 1);
      ctx.lineTo(halfL * 0.4, beltY + 1);
      ctx.lineTo(-halfL * 0.26, groundY - 6);
      ctx.closePath();
      ctx.fill();
    } else if (custom.decal === 'twin_stripes') {
      ctx.fillStyle = custom.decalColor;
      ctx.fillRect(-halfL + 4, beltY + 3, scaleL - 10, 3);
    } else if (custom.decal === 'number_plate') {
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(0, beltY + 7, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 7.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('02', 0, beltY + 7.5);
    } else if (custom.decal === 'flames') {
      ctx.fillStyle = '#EA580C';
      ctx.beginPath();
      ctx.moveTo(halfL - 6, beltY + 6);
      ctx.lineTo(halfL * 0.05, beltY + 3);
      ctx.lineTo(halfL * 0.28, beltY + 8);
      ctx.lineTo(-halfL * 0.25, groundY - 8);
      ctx.lineTo(halfL * 0.3, groundY - 7);
      ctx.lineTo(halfL - 6, groundY - 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = custom.decalColor === '#FFFFFF' ? '#FACC15' : custom.decalColor;
      ctx.beginPath();
      ctx.moveTo(halfL - 8, beltY + 8);
      ctx.lineTo(halfL * 0.2, beltY + 6);
      ctx.lineTo(halfL * 0.36, beltY + 9);
      ctx.lineTo(-halfL * 0.05, groundY - 9);
      ctx.lineTo(halfL - 8, groundY - 8);
      ctx.closePath();
      ctx.fill();
    } else if (custom.decal === 'geometric') {
      ctx.fillStyle = custom.decalColor;
      ctx.beginPath();
      ctx.moveTo(-halfL * 0.55, groundY - 6);
      ctx.lineTo(-halfL * 0.2, beltY + 1);
      ctx.lineTo(halfL * 0.15, groundY - 6);
      ctx.closePath();
      ctx.fill();
    } else if (custom.decal === 'camo') {
      for (const [cx0, cy0, cw, ch, col] of [
        [-halfL * 0.65, beltY + 2, 20, 8, '#0F172A'],
        [-halfL * 0.15, beltY + 4, 24, 9, custom.decalColor],
        [halfL * 0.32, beltY + 3, 22, 8, '#334155'],
      ] as const) {
        ctx.fillStyle = col;
        ctx.fillRect(cx0, cy0, cw, ch);
      }
    } else if (custom.decal === 'kanji_drift') {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(halfL * 0.45, beltY + 7, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = custom.decalColor;
      ctx.beginPath();
      ctx.moveTo(-halfL * 0.5, groundY - 6);
      ctx.lineTo(halfL * 0.25, beltY + 2);
      ctx.lineTo(halfL * 0.35, beltY + 2);
      ctx.lineTo(-halfL * 0.35, groundY - 6);
      ctx.closePath();
      ctx.fill();
    } else if (custom.decal === 'apex_gt') {
      const gold = custom.decalColor || '#F59E0B';
      ctx.fillStyle = gold;
      ctx.fillRect(-halfL + 4, beltY + 5, scaleL - 10, 2.5);
      ctx.fillRect(-halfL * 0.3, beltY + 1, 24, 2);
    }

    ctx.restore();

    traceSideBody();
    ctx.strokeStyle = 'rgba(0,0,0,0.68)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Hood scoop / side airpod vents
    if (ventStyle === 'hood_scoop') {
      ctx.fillStyle = '#18181B';
      ctx.beginPath();
      ctx.moveTo(hoodX + 4, beltY - 2);
      ctx.lineTo(hoodX + 20, beltY - 6);
      ctx.lineTo(hoodX + 22, beltY - 2);
      ctx.closePath();
      ctx.fill();
    } else if (isExotic || ventStyle === 'naca' || bodyStyle === 'time_attack') {
      ctx.fillStyle = 'rgba(10,12,18,0.85)';
      ctx.beginPath();
      ctx.moveTo(-halfL * 0.12, beltY + 3);
      ctx.lineTo(-halfL * 0.32, beltY + 1);
      ctx.lineTo(-halfL * 0.3, groundY - 7);
      ctx.lineTo(-halfL * 0.12, groundY - 8);
      ctx.closePath();
      ctx.fill();
    }

    // Side windows
    ctx.fillStyle = `rgba(12, 16, 24, ${Math.max(0.55, custom.windowTint)})`;
    ctx.beginPath();
    ctx.moveTo(roofRearX + 4, roofY + 3.5);
    ctx.lineTo(roofFrontX - 2, roofY + 3.5);
    ctx.lineTo(hoodX - 4, beltY - 2.5);
    ctx.lineTo(roofRearX - (isHatch ? 2 : 10), beltY - 2.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(roofFrontX - 8, roofY + 5);
    ctx.lineTo(roofFrontX - 18, beltY - 4);
    ctx.stroke();

    if (custom.bodyKit !== 'stock') {
      ctx.fillStyle = '#14161D';
      ctx.fillRect(-halfL * 0.52, groundY - 6.5, scaleL * 0.52, 4);
    }
    if (custom.bumper !== 'stock') {
      ctx.fillStyle = '#14161D';
      ctx.fillRect(halfL - 12, groundY - 6, 17, 3.2);
      if (custom.bumper === 'canards') {
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(halfL - 2, groundY - 8);
        ctx.lineTo(halfL + 5, groundY - 10);
        ctx.lineTo(halfL + 4, groundY - 6.5);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-halfL * 0.14, beltY - 2);
    ctx.lineTo(-halfL * 0.14, groundY - 6);
    ctx.moveTo(hoodX - 4, beltY - 2);
    ctx.lineTo(hoodX - 2, groundY - 6);
    ctx.stroke();

    ctx.fillStyle = shadeHex(custom.paintColor, -10);
    ctx.beginPath();
    ctx.roundRect(hoodX - 6, beltY - 5, 6, 4, 1.5);
    ctx.fill();

    ctx.fillStyle = state.headlightsOn ? '#FEF9C3' : '#CBD5E1';
    ctx.beginPath();
    ctx.roundRect(halfL - 11, beltY + noseDrop - 1, 10, 4.5, 2);
    ctx.fill();

    ctx.fillStyle = state.braking ? '#FF2E2E' : '#DC2626';
    ctx.beginPath();
    ctx.roundRect(-halfL + 1, beltY + 1, 7, 4.5, 1.5);
    ctx.fill();

    const frontWheelX = halfL * 0.57;
    const rearWheelX = -halfL * 0.58;
    const wheelR = isExotic ? 14.2 : 13.6;

    for (const wx of [rearWheelX, frontWheelX]) {
      ctx.fillStyle = '#07080B';
      ctx.beginPath();
      ctx.arc(wx, groundY - 4, wheelR + 3, Math.PI, Math.PI * 2);
      ctx.fill();
      if (custom.bodyKit === 'widebody' || custom.bodyKit === 'gt_endurance') {
        ctx.strokeStyle = shadeHex(custom.paintColor, 16);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(wx, groundY - 4, wheelR + 3.5, Math.PI + 0.15, Math.PI * 2 - 0.15);
        ctx.stroke();
      }
      drawDetailedRimWheel(
        ctx,
        wx,
        groundY - 4,
        wheelR,
        state.wheelSpin,
        custom.rimStyle,
        custom.rimColor,
        custom.rimStyle === 'gold_forged' ? '#F59E0B' : '#EF4444'
      );
    }

    ctx.restore();
    return;
  }

  // Front or Rear Studio View
  const halfW = width * 1.15 + (custom.bodyKit === 'widebody' ? 6 : custom.bodyKit === 'gt_endurance' ? 7 : 0);
  const groundY = 20;
  const isExotic = bodyStyle === 'mid_exotic' || bodyStyle === 'hyper_proto';
  const isHatch = bodyStyle === 'hot_hatch' || bodyStyle === 'euro_hatch';
  const bodyH = isExotic ? 24 : isHatch ? 33 : 29;
  const roofH = isExotic ? 13 : isHatch ? 20 : 17;
  const beltY = groundY - bodyH;
  const roofY = beltY - roofH;

  ctx.save();
  ctx.translate(0, vibY);

  if (custom.neonColor) {
    ctx.save();
    ctx.fillStyle = custom.neonColor;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.ellipse(0, groundY + 4, halfW * 1.32, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.ellipse(0, groundY + 4, halfW * 1.16, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(0, groundY + 4, halfW * 1.0, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.beginPath();
  ctx.ellipse(0, groundY + 3, halfW * 1.12, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0D0F14';
  ctx.beginPath();
  ctx.roundRect(-halfW + 1, groundY - 14, 12, 16, 3);
  ctx.roundRect(halfW - 13, groundY - 14, 12, 16, 3);
  ctx.fill();

  if (custom.spoiler === 'gt_wing') {
    ctx.fillStyle = '#27272A';
    ctx.fillRect(-halfW * 0.48, roofY - 9, 3, 12);
    ctx.fillRect(halfW * 0.48 - 3, roofY - 9, 3, 12);
    ctx.fillStyle = '#111318';
    ctx.fillRect(-halfW * 0.96, roofY - 12, halfW * 1.92, 4);
    ctx.fillStyle = custom.secondaryColor || '#F59E0B';
    ctx.fillRect(-halfW * 0.98, roofY - 13, 3.5, 7);
    ctx.fillRect(halfW * 0.98 - 3.5, roofY - 13, 3.5, 7);
  } else if (viewMode === 'rear' && custom.spoiler === 'drag_ducktail') {
    ctx.fillStyle = shadeHex(custom.paintColor, -14);
    ctx.fillRect(-halfW * 0.78, beltY - 5, halfW * 1.56, 6);
  } else if (viewMode === 'rear' && custom.spoiler === 'street_lip') {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(-halfW * 0.72, beltY - 3, halfW * 1.44, 3.5);
  }

  // Cabin glasshouse
  const cabTopW = halfW * (isHatch ? 0.72 : 0.6);
  const cabBotW = halfW * 0.8;
  ctx.beginPath();
  ctx.moveTo(-cabBotW, beltY + 1);
  ctx.lineTo(-cabTopW, roofY);
  ctx.lineTo(cabTopW, roofY);
  ctx.lineTo(cabBotW, beltY + 1);
  ctx.closePath();
  fillBodyPaint(ctx, custom, -cabBotW, roofY, cabBotW, beltY);

  ctx.beginPath();
  ctx.moveTo(-cabBotW + 5, beltY + 1);
  ctx.lineTo(-cabTopW + 4, roofY + 3);
  ctx.lineTo(cabTopW - 4, roofY + 3);
  ctx.lineTo(cabBotW - 5, beltY + 1);
  ctx.closePath();
  ctx.fillStyle = `rgba(10, 14, 20, ${Math.max(0.55, custom.windowTint)})`;
  ctx.fill();

  ctx.fillStyle = shadeHex(custom.paintColor, -12);
  ctx.beginPath();
  ctx.roundRect(-cabBotW - 8, beltY - 3, 9, 5, 2);
  ctx.roundRect(cabBotW - 1, beltY - 3, 9, 5, 2);
  ctx.fill();

  // Main front/rear fascia
  const shoulderW = halfW * (1 - noseTaper * 0.12);
  const traceFascia = () => {
    ctx.beginPath();
    ctx.moveTo(-halfW, groundY - 4);
    ctx.lineTo(-halfW, beltY + 7);
    ctx.quadraticCurveTo(-shoulderW, beltY, -halfW * 0.55, beltY - 2);
    ctx.lineTo(halfW * 0.55, beltY - 2);
    ctx.quadraticCurveTo(shoulderW, beltY, halfW, beltY + 7);
    ctx.lineTo(halfW, groundY - 4);
    ctx.closePath();
  };

  traceFascia();
  fillBodyPaint(ctx, custom, -halfW, beltY - 2, halfW, groundY);
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  if (custom.decal === 'twin_stripes') {
    ctx.fillStyle = custom.decalColor;
    ctx.fillRect(-7, beltY - 2, 5, bodyH - 2);
    ctx.fillRect(2, beltY - 2, 5, bodyH - 2);
  } else if (viewMode === 'front' && custom.decal === 'carbon_hood') {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(-halfW * 0.52, beltY - 1.5, halfW * 1.04, 7);
  } else if (custom.decal === 'apex_gt') {
    ctx.fillStyle = custom.decalColor || '#F59E0B';
    ctx.fillRect(-halfW * 0.7, beltY, halfW * 1.4, 2.5);
  }

  if (viewMode === 'front') {
    if (ventStyle === 'hood_scoop') {
      ctx.fillStyle = '#111318';
      ctx.fillRect(-10, beltY - 6, 20, 6);
    }

    ctx.fillStyle = '#0B0D12';
    ctx.beginPath();
    ctx.roundRect(-halfW * 0.52, groundY - 14, halfW * 1.04, 9, 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillRect(-halfW * 0.36, groundY - 12, halfW * 0.72, 5);

    if (custom.bumper !== 'stock') {
      ctx.fillStyle = '#14161D';
      ctx.fillRect(-halfW - 3, groundY - 5, (halfW + 3) * 2, 3.2);
      if (custom.bumper === 'canards') {
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(-halfW - 4, groundY - 11, 5, 3);
        ctx.fillRect(halfW - 1, groundY - 11, 5, 3);
      }
    }

    for (const side of [-1, 1]) {
      ctx.save();
      if (state.headlightsOn) {
        ctx.fillStyle = 'rgba(254, 249, 195, 0.28)';
        ctx.beginPath();
        ctx.ellipse(side * (halfW * 0.67), beltY + 7, halfW * 0.32, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = state.headlightsOn ? '#FEF9C3' : '#CBD5E1';
      if (headlightStyle === 'wedge' || headlightStyle === 'hyper') {
        ctx.beginPath();
        ctx.moveTo(side * (halfW * 0.45), beltY + 7);
        ctx.lineTo(side * (halfW * 0.88), beltY + 3);
        ctx.lineTo(side * (halfW * 0.84), beltY + 9);
        ctx.closePath();
        ctx.fill();
      } else if (headlightStyle === 'muscle') {
        ctx.fillRect(side > 0 ? halfW * 0.46 : -halfW * 0.88, beltY + 4, halfW * 0.42, 6);
      } else {
        ctx.beginPath();
        ctx.roundRect(side > 0 ? halfW * 0.48 : -halfW * 0.86, beltY + 4, halfW * 0.38, 6.5, 2);
        ctx.fill();
      }
      ctx.restore();
    }
  } else {
    ctx.fillStyle = '#0B0D12';
    ctx.beginPath();
    ctx.roundRect(-halfW * 0.68, groundY - 12, halfW * 1.36, 9, 2);
    ctx.fill();
    ctx.strokeStyle = '#27272A';
    ctx.lineWidth = 1.6;
    for (const fx of [-14, -5, 5, 14]) {
      ctx.beginPath();
      ctx.moveTo(fx, groundY - 11);
      ctx.lineTo(fx, groundY - 3);
      ctx.stroke();
    }

    const exPositions =
      custom.exhaust === 'single'
        ? [halfW * 0.42]
        : custom.exhaust === 'dual_chrome'
          ? [-halfW * 0.46, halfW * 0.46]
          : custom.exhaust === 'center_twin'
            ? [-5, 5]
            : [-halfW * 0.54, -halfW * 0.36, halfW * 0.36, halfW * 0.54];

    for (const ex of exPositions) {
      ctx.fillStyle = '#9CA3AF';
      ctx.beginPath();
      ctx.arc(ex, groundY - 7, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090B0E';
      ctx.beginPath();
      ctx.arc(ex, groundY - 7, 2.2, 0, Math.PI * 2);
      ctx.fill();
      if (state.nitroActive) {
        const rg = ctx.createRadialGradient(ex, groundY - 7, 1, ex, groundY - 7, 11);
        rg.addColorStop(0, '#FFFFFF');
        rg.addColorStop(0.4, '#38BDF8');
        rg.addColorStop(0.8, '#F59E0B');
        rg.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(ex, groundY - 7, 11, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.save();
    ctx.fillStyle = state.braking ? 'rgba(255, 46, 46, 0.28)' : 'rgba(239, 68, 68, 0.16)';
    ctx.fillRect(-halfW * 0.94, beltY + 1, halfW * 1.88, state.braking ? 13 : 10);
    ctx.fillStyle = state.braking ? '#FF2E2E' : '#EF4444';
    if (bodyStyle === 'hyper_proto' || bodyStyle === 'muscle_sedan') {
      ctx.fillRect(-halfW * 0.86, beltY + 5, halfW * 1.72, 4);
    } else if (bodyStyle === 'awd_supercar') {
      for (const rx of [-halfW * 0.74, -halfW * 0.54, halfW * 0.54, halfW * 0.74]) {
        ctx.beginPath();
        ctx.arc(rx, beltY + 7, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.roundRect(-halfW * 0.86, beltY + 4, halfW * 0.38, 6.5, 2);
      ctx.roundRect(halfW * 0.48, beltY + 4, halfW * 0.38, 6.5, 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-13, beltY + 11, 26, 6.5);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 4.4px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KINGS 2', 0, beltY + 14.4);
  }

  ctx.restore();
}
