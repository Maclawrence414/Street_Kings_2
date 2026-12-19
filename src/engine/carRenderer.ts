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

function drawWheel(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  wLen: number,
  wThick: number,
  steer: number,
  spin: number,
  rimStyle: CarCustomization['rimStyle'],
  rimColor: string
): void {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.rotate(steer);

  // Tire tread
  ctx.fillStyle = '#111318';
  ctx.beginPath();
  ctx.roundRect(-wLen * 0.5, -wThick * 0.5, wLen, wThick, 3);
  ctx.fill();

  // Tire sidewall highlight & rim cap visible on outer edge
  ctx.fillStyle = '#272A33';
  ctx.fillRect(-wLen * 0.35, -wThick * 0.5, wLen * 0.7, 1.8);
  ctx.fillRect(-wLen * 0.35, wThick * 0.5 - 1.8, wLen * 0.7, 1.8);

  // Rim shimmer along outer edge (simulating wheel spoke spin in top-down view)
  const spokePhase = Math.sin(spin * 2);
  ctx.fillStyle = rimStyle === 'gold_forged' ? '#F59E0B' : rimStyle === 'carbon_aero' ? '#4B5563' : rimColor;
  const outerY = wy < 0 ? -wThick * 0.48 : wThick * 0.25;
  ctx.fillRect(-wLen * 0.28, outerY, wLen * 0.56, 2.2);
  if (Math.abs(spokePhase) > 0.3) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(-wLen * 0.14 + spokePhase * 2, outerY, 3, 2);
  }

  ctx.restore();
}

export function drawDetailedCar(
  ctx: CanvasRenderingContext2D,
  car: CarDefinition,
  custom: CarCustomization,
  state: CarRenderDynamicState
): void {
  const { length, width, hoodRatio, cabinOffset, noseTaper, tailTaper, headlightStyle, ventStyle } = car.chassis;
  const wideExtra = custom.bodyKit === 'widebody' ? 4.5 : custom.bodyKit === 'gt_endurance' ? 5.5 : custom.bodyKit === 'street_aero' ? 2.2 : 0;
  const halfL = length * 0.5;
  const halfW = (width + wideExtra) * 0.5;

  const vibY = state.throttleVib ? Math.sin(state.timeSec * 55) * state.throttleVib * 0.55 : 0;

  ctx.save();
  ctx.translate(0, vibY);

  // 1. Headlight Light Cones (drawn underneath car body in additive/screen-like blend)
  if (state.headlightsOn) {
    const beamAlpha = state.lightIntensity ?? 0.32;
    const beamLen = 195 + (state.speedNorm ?? 0) * 65;
    const beamSpread = 52;
    for (const side of [-1, 1]) {
      const hy = side * (halfW * 0.62);
      const grad = ctx.createLinearGradient(halfL - 2, hy, halfL + beamLen, hy);
      grad.addColorStop(0, `rgba(254, 249, 195, ${beamAlpha})`);
      grad.addColorStop(0.45, `rgba(254, 243, 199, ${beamAlpha * 0.38})`);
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

  // 2. Neon Underglow
  if (custom.neonColor) {
    ctx.save();
    ctx.shadowColor = custom.neonColor;
    ctx.shadowBlur = 22;
    ctx.fillStyle = custom.neonColor;
    ctx.globalAlpha = 0.38;
    ctx.beginPath();
    ctx.roundRect(-halfL - 2, -halfW - 3, length + 4, (halfW + 3) * 2, 12);
    ctx.fill();
    ctx.restore();
  }

  // 3. Ground Drop Shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath();
  ctx.roundRect(-halfL - 3, -halfW + 4, length + 8, halfW * 2 + 2, 10);
  ctx.fill();
  ctx.restore();

  // 4. Exhaust Nitro Flames (before body rear edge)
  const exhaustOffsets: number[] =
    custom.exhaust === 'single'
      ? [halfW * 0.45]
      : custom.exhaust === 'dual_chrome'
        ? [-halfW * 0.48, halfW * 0.48]
        : custom.exhaust === 'center_twin'
          ? [-4, 4]
          : [-halfW * 0.54, -halfW * 0.34, halfW * 0.34, halfW * 0.54];

  // Exhaust tips
  ctx.fillStyle = '#9CA3AF';
  for (const ey of exhaustOffsets) {
    ctx.fillRect(-halfL - 4, ey - 2.2, 5, 4.4);
  }

  if (state.nitroActive) {
    const flicker = 0.8 + Math.sin(state.timeSec * 68) * 0.25;
    for (const ey of exhaustOffsets) {
      const fLen = (24 + Math.random() * 14) * flicker;
      const grad = ctx.createLinearGradient(-halfL - 3, ey, -halfL - 3 - fLen, ey);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.25, '#38BDF8');
      grad.addColorStop(0.65, '#F59E0B');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-halfL - 3, ey - 3.6);
      ctx.lineTo(-halfL - 3 - fLen, ey);
      ctx.lineTo(-halfL - 3, ey + 3.6);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 5. Four Wheels (Front wheels steer!)
  const frontWheelX = halfL * 0.58;
  const rearWheelX = -halfL * 0.58;
  const wheelY = halfW - 1.5;
  drawWheel(ctx, frontWheelX, -wheelY, 15, 6.2, state.steerAngle, state.wheelSpin, custom.rimStyle, custom.rimColor);
  drawWheel(ctx, frontWheelX, wheelY, 15, 6.2, state.steerAngle, state.wheelSpin, custom.rimStyle, custom.rimColor);
  drawWheel(ctx, rearWheelX, -wheelY, 16, 7.0, 0, state.wheelSpin, custom.rimStyle, custom.rimColor);
  drawWheel(ctx, rearWheelX, wheelY, 16, 7.0, 0, state.wheelSpin, custom.rimStyle, custom.rimColor);

  // 6. Front Splitter & Canards (Bumper Customization)
  if (custom.bumper !== 'stock') {
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.moveTo(halfL - 2, -halfW + 1);
    ctx.lineTo(halfL + (custom.bumper === 'canards' ? 7 : 5), -halfW * 0.72);
    ctx.lineTo(halfL + (custom.bumper === 'canards' ? 7 : 5), halfW * 0.72);
    ctx.lineTo(halfL - 2, halfW - 1);
    ctx.closePath();
    ctx.fill();

    if (custom.bumper === 'canards') {
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(halfL + 1, -halfW - 1.5, 4, 3);
      ctx.fillRect(halfL + 1, halfW - 1.5, 4, 3);
    }
  }

  // 7. Body Kit Side Skirts / Widebody Fenders
  if (custom.bodyKit !== 'stock') {
    ctx.fillStyle = '#14161D';
    ctx.beginPath();
    ctx.roundRect(-halfL * 0.88, -halfW - 1.5, length * 0.82, (halfW + 1.5) * 2, 6);
    ctx.fill();
  }

  // 8. Main Chassis Silhouette
  const noseW = halfW * (1 - noseTaper);
  const tailW = halfW * (1 - tailTaper);

  ctx.beginPath();
  ctx.moveTo(-halfL, -tailW);
  ctx.quadraticCurveTo(-halfL - 2, 0, -halfL, tailW);
  ctx.lineTo(-halfL * 0.45, halfW);
  ctx.lineTo(halfL * 0.45, halfW);
  ctx.quadraticCurveTo(halfL * 0.88, halfW * 0.86, halfL, noseW * 0.82);
  ctx.quadraticCurveTo(halfL + 3, 0, halfL, -noseW * 0.82);
  ctx.quadraticCurveTo(halfL * 0.88, -halfW * 0.86, halfL * 0.45, -halfW);
  ctx.lineTo(-halfL * 0.45, -halfW);
  ctx.closePath();

  // Paint Fill (Metallic, Matte, or Pearl gradient)
  if (custom.paintFinish === 'metallic') {
    const grad = ctx.createLinearGradient(0, -halfW, 0, halfW);
    grad.addColorStop(0, shadeHex(custom.paintColor, -18));
    grad.addColorStop(0.28, shadeHex(custom.paintColor, 18));
    grad.addColorStop(0.5, shadeHex(custom.paintColor, 26));
    grad.addColorStop(0.72, custom.paintColor);
    grad.addColorStop(1, shadeHex(custom.paintColor, -22));
    ctx.fillStyle = grad;
  } else if (custom.paintFinish === 'pearl') {
    const grad = ctx.createLinearGradient(-halfL, -halfW, halfL, halfW);
    grad.addColorStop(0, shadeHex(custom.paintColor, -12));
    grad.addColorStop(0.5, shadeHex(custom.paintColor, 34));
    grad.addColorStop(1, shadeHex(custom.paintColor, -10));
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = custom.paintColor;
  }
  ctx.fill();

  // Subtle chassis outline
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Widebody fender arch highlights
  if (custom.bodyKit === 'widebody' || custom.bodyKit === 'gt_endurance') {
    ctx.strokeStyle = shadeHex(custom.paintColor, 20);
    ctx.lineWidth = 2.2;
    for (const wx of [frontWheelX, rearWheelX]) {
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(wx, side * (halfW - 1.5), 9, side > 0 ? 0.15 : Math.PI + 0.15, side > 0 ? Math.PI - 0.15 : Math.PI * 2 - 0.15);
        ctx.stroke();
      }
    }
  }

  // 9. Decals & Racing Liveries
  if (custom.decal === 'twin_stripes') {
    ctx.fillStyle = custom.decalColor;
    ctx.fillRect(-halfL + 3, -4.8, length - 6, 3.2);
    ctx.fillRect(-halfL + 3, 1.6, length - 6, 3.2);
  } else if (custom.decal === 'side_slash') {
    ctx.fillStyle = custom.decalColor;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-halfL * 0.55, side * (halfW - 1));
      ctx.lineTo(halfL * 0.35, side * (halfW - 6));
      ctx.lineTo(halfL * 0.48, side * (halfW - 1));
      ctx.closePath();
      ctx.fill();
    }
  } else if (custom.decal === 'carbon_hood') {
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.roundRect(halfL * (1 - hoodRatio * 2.1), -halfW * 0.62, length * hoodRatio * 0.9, halfW * 1.24, 3);
    ctx.fill();
  } else if (custom.decal === 'number_plate') {
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.ellipse(cabinOffset - 2, 0, 8, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('01', cabinOffset - 2, 0.5);
  }

  // 10. Hood Vents / Scoop
  const hoodX = halfL * 0.55;
  if (ventStyle === 'hood_scoop') {
    ctx.fillStyle = '#111318';
    ctx.fillRect(hoodX - 9, -5.5, 13, 11);
    ctx.fillStyle = '#374151';
    ctx.fillRect(hoodX + 2, -4.5, 3, 9);
  } else if (ventStyle === 'twin_vents') {
    ctx.fillStyle = 'rgba(12, 14, 18, 0.8)';
    ctx.fillRect(hoodX - 6, -9, 9, 4.5);
    ctx.fillRect(hoodX - 6, 4.5, 9, 4.5);
  } else if (ventStyle === 'naca') {
    ctx.fillStyle = 'rgba(12, 14, 18, 0.78)';
    ctx.beginPath();
    ctx.moveTo(hoodX + 4, -3);
    ctx.lineTo(hoodX - 6, -6);
    ctx.lineTo(hoodX - 6, 6);
    ctx.lineTo(hoodX + 4, 3);
    ctx.closePath();
    ctx.fill();
  }

  // 11. Cabin, Windshield & Rear Glass
  const cabinW = halfW * 0.72;
  const cabFront = cabinOffset + length * 0.16;
  const cabRear = cabinOffset - length * 0.25;

  // Tinted Glass surround
  ctx.fillStyle = `rgba(10, 14, 20, ${custom.windowTint})`;
  ctx.beginPath();
  ctx.roundRect(cabRear - 6, -cabinW, cabFront - cabRear + 12, cabinW * 2, 6);
  ctx.fill();

  // Roof panel
  ctx.fillStyle = custom.paintFinish === 'matte' ? shadeHex(custom.paintColor, -8) : shadeHex(custom.paintColor, 10);
  ctx.beginPath();
  ctx.roundRect(cabRear + 3, -cabinW + 2.5, (cabFront - cabRear) * 0.68, (cabinW - 2.5) * 2, 4);
  ctx.fill();

  // Specular windshield reflection slash
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cabFront + 2, -cabinW + 3);
  ctx.lineTo(cabFront - 3, cabinW - 3);
  ctx.stroke();

  // Side Mirrors
  ctx.fillStyle = shadeHex(custom.paintColor, -15);
  ctx.fillRect(cabFront - 2, -halfW - 2.5, 4.5, 3);
  ctx.fillRect(cabFront - 2, halfW - 0.5, 4.5, 3);

  // 12. Headlights
  ctx.fillStyle = state.headlightsOn ? '#FEF9C3' : '#CBD5E1';
  if (headlightStyle === 'wedge' || headlightStyle === 'hyper') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(halfL - 1, side * (noseW * 0.45));
      ctx.lineTo(halfL - 8, side * (halfW * 0.78));
      ctx.lineTo(halfL - 11, side * (halfW * 0.65));
      ctx.closePath();
      ctx.fill();
    }
  } else {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(halfL - 4.5, side * (halfW * 0.55) - 3, 4.5, 6, 1.5);
      ctx.fill();
    }
  }

  // 13. Taillights & Brake Lights
  const tailGlow = state.braking ? '#FF2E2E' : '#991B1B';
  ctx.save();
  if (state.braking) {
    ctx.shadowColor = '#EF4444';
    ctx.shadowBlur = 12;
  }
  ctx.fillStyle = tailGlow;
  for (const side of [-1, 1]) {
    ctx.fillRect(-halfL, side * (tailW * 0.6) - 3.5, 3.2, 7);
  }
  if (state.reversing) {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-halfL, -4, 2.5, 3);
    ctx.fillRect(-halfL, 1, 2.5, 3);
  }
  ctx.restore();

  // 14. Rear Spoiler
  if (custom.spoiler === 'street_lip') {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(-halfL + 1, -tailW * 0.88, 4, tailW * 1.76);
  } else if (custom.spoiler === 'drag_ducktail') {
    ctx.fillStyle = shadeHex(custom.paintColor, -10);
    ctx.fillRect(-halfL - 2, -tailW * 0.94, 6.5, tailW * 1.88);
  } else if (custom.spoiler === 'gt_wing') {
    // Wing struts
    ctx.fillStyle = '#374151';
    ctx.fillRect(-halfL + 2, -tailW * 0.45, 5, 2.2);
    ctx.fillRect(-halfL + 2, tailW * 0.45 - 2.2, 5, 2.2);
    // Carbon wing blade & endplates
    ctx.fillStyle = '#111318';
    ctx.fillRect(-halfL - 4.5, -halfW + 0.5, 7, halfW * 2 - 1);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(-halfL - 5, -halfW, 8, 2);
    ctx.fillRect(-halfL - 5, halfW - 2, 8, 2);
  }

  // 15. Light damage scratches if durability < 50%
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

  ctx.restore();
}
