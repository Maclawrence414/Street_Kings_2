import { useEffect, useRef } from 'react';
import { DRIVER_BUILDS } from '../data/characters';
import { DriverBuild, DriverCustomization } from '../types/game';
import { detectHardwareCapabilities } from '../utils/performance';

interface CharacterPreviewCanvasProps {
  driver?: DriverBuild;
  physique?: DriverBuild['physique'];
  customization: DriverCustomization;
  rotationAngle?: number; // -1 (left 3/4) .. 0 (front) .. +1 (right 3/4)
  targetYaw?: number | null;
  autoSpin?: boolean;
  accentColor?: string;
  zoom?: 'full' | 'bust';
  className?: string;
}

function shade(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawCarbonPattern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 0.2
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = 1;
  for (let i = -h; i < w + h; i += 6) {
    ctx.beginPath();
    ctx.moveTo(x + i, y);
    ctx.lineTo(x + i + h * 0.55, y + h);
    ctx.stroke();
  }
  ctx.strokeStyle = `rgba(0,0,0,${alpha * 1.4})`;
  for (let i = -h; i < w + h; i += 6) {
    ctx.beginPath();
    ctx.moveTo(x + i + 3, y);
    ctx.lineTo(x + i + 3 - h * 0.55, y + h);
    ctx.stroke();
  }
  ctx.restore();
}

export function CharacterPreviewCanvas({
  driver,
  physique,
  customization,
  rotationAngle = 0,
  targetYaw = null,
  autoSpin = false,
  zoom = 'full',
  className = '',
}: CharacterPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotRef = useRef(rotationAngle);
  const targetYawRef = useRef<number | null>(targetYaw);
  const autoSpinRef = useRef(autoSpin);
  const currentYawRef = useRef(targetYaw ?? 0);
  const dragRef = useRef<{ active: boolean; startX: number; startYaw: number }>({
    active: false,
    startX: 0,
    startYaw: 0,
  });
  const customRef = useRef(customization);
  const driverRef = useRef(driver || DRIVER_BUILDS[0]);
  const physiqueRef = useRef<DriverBuild['physique'] | undefined>(physique);
  const zoomRef = useRef(zoom);

  useEffect(() => {
    rotRef.current = rotationAngle;
  }, [rotationAngle]);
  useEffect(() => {
    targetYawRef.current = targetYaw;
  }, [targetYaw]);
  useEffect(() => {
    autoSpinRef.current = autoSpin;
  }, [autoSpin]);
  useEffect(() => {
    customRef.current = customization;
  }, [customization]);
  useEffect(() => {
    driverRef.current = driver || DRIVER_BUILDS[0];
  }, [driver]);
  useEffect(() => {
    physiqueRef.current = physique;
  }, [physique]);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const hwCaps = detectHardwareCapabilities();
    const dprCap = hwCaps.device.isMobile ? 1.5 : 1.75;
    let rafId = 0;
    const startMs = performance.now();
    let prevMs = startMs;

    const draw = (nowMs: number) => {
      rafId = window.requestAnimationFrame(draw);
      if (document.hidden) {
        prevMs = nowMs;
        return;
      }
      const dt = Math.min(0.05, (nowMs - prevMs) * 0.001);
      prevMs = nowMs;
      const t = (nowMs - startMs) * 0.001;
      const dpr = Math.min(dprCap, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(260, rect.width || 360);
      const height = Math.max(320, rect.height || 440);

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      if (!dragRef.current.active) {
        if (autoSpinRef.current) {
          currentYawRef.current += dt * 0.85;
        } else if (targetYawRef.current !== null) {
          currentYawRef.current += (targetYawRef.current - currentYawRef.current) * Math.min(1, dt * 8);
        }
      }

      const drv = driverRef.current;
      const activePhysique = physiqueRef.current || drv.physique;
      const c = customRef.current;
      const rot =
        autoSpinRef.current || targetYawRef.current !== null || dragRef.current.active
          ? Math.sin(currentYawRef.current)
          : rotRef.current;
      const turnX = rot * 12;
      const breathe = Math.sin(t * 1.9) * 1.8;
      const sway = Math.sin(t * 0.95) * 1.2;

      const sScale = activePhysique.shoulderScale || 1;
      const hScale = activePhysique.heightScale || 1;
      const outfit = c.outfitId;
      const skin = c.skinTone;
      const skinShade = shade(skin, 0.8);
      const skinDeep = shade(skin, 0.65);
      const skinHi = shade(skin, 1.1);
      const hair = c.hairColor;
      const hairHi = shade(hair, 1.45);
      const outfitCol = c.outfitColor;
      const outfitDark = shade(outfitCol, 0.62);
      const outfitLight = shade(outfitCol, 1.24);
      const pantsCol = c.pantsColor;
      const pantsDark = shade(pantsCol, 0.68);
      const shoeCol = c.shoeColor;
      const shoeDark = shade(shoeCol, 0.72);
      const isHelmeted = c.headgearId === 'visor_helmet' || c.headgearId === 'cyber_helmet';

      // ---------- STUDIO STAGE BACKDROP ----------
      const bg = ctx.createRadialGradient(
        width * 0.5,
        height * 0.34,
        18,
        width * 0.5,
        height * 0.45,
        Math.max(width, height) * 0.72
      );
      bg.addColorStop(0, '#1B2232');
      bg.addColorStop(0.55, '#0F131D');
      bg.addColorStop(1, '#07090D');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural light columns
      const beamAlpha = 0.06 + Math.sin(t * 0.6) * 0.015;
      const leftBeam = ctx.createLinearGradient(0, 0, width * 0.45, height);
      leftBeam.addColorStop(0, `rgba(245,158,11,${beamAlpha})`);
      leftBeam.addColorStop(1, 'rgba(245,158,11,0)');
      ctx.fillStyle = leftBeam;
      ctx.beginPath();
      ctx.moveTo(width * 0.08, 0);
      ctx.lineTo(width * 0.32, 0);
      ctx.lineTo(width * 0.52, height);
      ctx.lineTo(width * 0.14, height);
      ctx.closePath();
      ctx.fill();

      const rightBeam = ctx.createLinearGradient(width, 0, width * 0.55, height);
      rightBeam.addColorStop(0, 'rgba(56,189,248,0.06)');
      rightBeam.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = rightBeam;
      ctx.beginPath();
      ctx.moveTo(width * 0.92, 0);
      ctx.lineTo(width * 0.68, 0);
      ctx.lineTo(width * 0.52, height);
      ctx.lineTo(width * 0.88, height);
      ctx.closePath();
      ctx.fill();

      // Floor reflection grid + illuminated turntable ring
      const floorY = height * 0.895;
      const floorGrad = ctx.createRadialGradient(width * 0.5, floorY, 10, width * 0.5, floorY, width * 0.55);
      floorGrad.addColorStop(0, 'rgba(245,158,11,0.16)');
      floorGrad.addColorStop(0.55, 'rgba(20,25,38,0.35)');
      floorGrad.addColorStop(1, 'rgba(7,9,13,0)');
      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.ellipse(width * 0.5, floorY, width * 0.44, height * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(245,158,11,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(width * 0.5, floorY, 82, 12, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(width * 0.5, floorY, 118, 17, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Ground contact shadow
      ctx.fillStyle = 'rgba(0,0,0,0.62)';
      ctx.beginPath();
      ctx.ellipse(width * 0.5 + rot * 4, floorY + 1, 56, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // ---------- CHARACTER COORDINATE FRAME ----------
      ctx.save();
      const baseScale = zoomRef.current === 'bust' ? 1.58 : (height / 445) * hScale;
      const anchorY = zoomRef.current === 'bust' ? height * 1.12 : floorY;
      ctx.translate(width * 0.5 + sway, anchorY);
      ctx.scale(baseScale, baseScale);

      // Anchor coordinates (y=0 is feet floor, negative is upward)
      const hipY = -182;
      const waistY = -205;
      const chestY = -278 + breathe;
      const shoulderY = -302 + breathe * 0.8;
      const neckY = -324 + breathe * 0.7;
      const headY = -356 + breathe * 0.6;
      const shW = 48 * sScale;
      const stanceSpread = drv.physique.stance === 'aggressive' ? 25 : drv.physique.stance === 'poised' ? 18 : 22;

      // ---------- LEGS & PANTS ----------
      const drawLeg = (side: -1 | 1) => {
        const hipX = side * 19;
        const kneeX = side * (stanceSpread - 1) + turnX * 0.14;
        const ankleX = side * stanceSpread + turnX * 0.25;

        // Tapered pants gradient
        const legGrad = ctx.createLinearGradient(hipX - 18, hipY, hipX + 18, hipY);
        legGrad.addColorStop(0, side === -1 ? pantsDark : shade(pantsCol, 1.18));
        legGrad.addColorStop(0.55, pantsCol);
        legGrad.addColorStop(1, side === -1 ? shade(pantsCol, 1.14) : pantsDark);

        ctx.fillStyle = legGrad;
        ctx.beginPath();
        ctx.moveTo(hipX - 18, hipY);
        ctx.lineTo(hipX + 18, hipY);
        ctx.lineTo(kneeX + 14.5, -96);
        ctx.lineTo(ankleX + 11.5, -24);
        ctx.lineTo(ankleX - 11.5, -24);
        ctx.lineTo(kneeX - 14.5, -96);
        ctx.closePath();
        ctx.fill();

        // Outer seam highlight / inner fold
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(hipX + side * 15, hipY + 8);
        ctx.lineTo(kneeX + side * 12, -96);
        ctx.lineTo(ankleX + side * 9, -28);
        ctx.stroke();

        // Knee crease shadows
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(kneeX - 11, -98);
        ctx.quadraticCurveTo(kneeX, -92, kneeX + 11, -98);
        ctx.stroke();

        // Pants style details
        if (c.pantsId === 'cargo_street') {
          const px = kneeX + (side === -1 ? -14 : -1);
          ctx.fillStyle = pantsDark;
          drawRoundedRect(ctx, px, -138, 15, 28, 3);
          ctx.fill();
          ctx.fillStyle = shade(pantsCol, 1.15);
          drawRoundedRect(ctx, px, -138, 15, 8, 2);
          ctx.fill();
          // Strap detail
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(px + 2, -132, 11, 2.5);
        } else if (c.pantsId === 'race_trousers') {
          ctx.fillStyle = outfitCol;
          ctx.fillRect(hipX + side * 12 - 2, hipY + 4, 4, 152);
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.fillRect(hipX + side * 15 - 1, hipY + 4, 1.5, 152);
        } else if (c.pantsId === 'track_joggers') {
          // Elastic ribbed cuff
          ctx.fillStyle = '#0B0D11';
          drawRoundedRect(ctx, ankleX - 12.5, -31, 25, 9, 3);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.18)';
          ctx.lineWidth = 1;
          for (let i = -8; i <= 8; i += 4) {
            ctx.beginPath();
            ctx.moveTo(ankleX + i, -30);
            ctx.lineTo(ankleX + i, -23);
            ctx.stroke();
          }
        } else {
          // Slim denim thigh wash
          const wash = ctx.createLinearGradient(hipX, hipY + 12, kneeX, -108);
          wash.addColorStop(0, 'rgba(255,255,255,0.12)');
          wash.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = wash;
          drawRoundedRect(ctx, hipX - 7, hipY + 14, 14, 58, 6);
          ctx.fill();
        }

        // ---------- DETAILED SNEAKERS / MOTORSPORT BOOTS ----------
        const footW = side === -1 ? 30 : 30;
        const fx = ankleX + side * 3;
        const bootTop = c.shoeId === 'racing_boots' ? -44 : c.shoeId === 'high_tops' ? -33 : -24;

        // Upper body
        ctx.fillStyle = shoeCol;
        ctx.beginPath();
        ctx.moveTo(ankleX - 11.5, bootTop);
        ctx.lineTo(ankleX + 11.5, bootTop);
        ctx.lineTo(fx + side * 14, -10);
        ctx.lineTo(fx + side * 15, -5);
        ctx.lineTo(ankleX - side * 13, -5);
        ctx.closePath();
        ctx.fill();

        // Quarter panel overlay
        ctx.fillStyle = shoeDark;
        ctx.beginPath();
        ctx.moveTo(ankleX - side * 11, -20);
        ctx.lineTo(fx + side * 3, -20);
        ctx.lineTo(fx + side * 6, -9);
        ctx.lineTo(ankleX - side * 12, -9);
        ctx.closePath();
        ctx.fill();

        // Sculpted midsole + tread
        ctx.fillStyle = c.shoeId === 'carbon_kicks' ? '#0F172A' : '#F1F5F9';
        drawRoundedRect(ctx, ankleX - 13.5 + side * 2, -9, footW + 1, 7.5, 3);
        ctx.fill();
        ctx.fillStyle = '#0B0D11';
        ctx.fillRect(ankleX - 13 + side * 2, -2.5, footW, 2.5);

        // Air bubble / accent bar
        if (c.shoeId === 'carbon_kicks' || c.shoeId === 'high_tops') {
          ctx.fillStyle = outfitCol;
          drawRoundedRect(ctx, ankleX - 8 + side * 4, -7.5, 16, 3.2, 1.5);
          ctx.fill();
        }

        // Crisp laces
        ctx.strokeStyle = shoeCol === '#18181B' ? '#E2E8F0' : '#0F172A';
        ctx.lineWidth = 1.4;
        for (let l = 0; l < 3; l++) {
          const ly = bootTop + 6 + l * 4.5;
          ctx.beginPath();
          ctx.moveTo(ankleX - 5.5, ly);
          ctx.lineTo(ankleX + 5.5, ly);
          ctx.stroke();
        }
      };

      drawLeg(-1);
      drawLeg(1);

      // Belt & waist band
      ctx.fillStyle = '#0E1117';
      drawRoundedRect(ctx, -37 * sScale, waistY + 12, 74 * sScale, 12, 3);
      ctx.fill();
      // Brushed metal buckle
      const bGrad = ctx.createLinearGradient(-8, waistY + 14, 8, waistY + 22);
      bGrad.addColorStop(0, '#F8FAFC');
      bGrad.addColorStop(0.5, '#94A3B8');
      bGrad.addColorStop(1, '#475569');
      ctx.fillStyle = bGrad;
      drawRoundedRect(ctx, -9 + turnX * 0.25, waistY + 13.5, 18, 9, 2);
      ctx.fill();

      // ---------- ARMS & HANDS ----------
      const drawArm = (side: -1 | 1) => {
        const sx = side * (shW - 3);
        const elbowX = side * (shW + 13) + turnX * 0.12;
        const wristX = side * (shW + 9) + turnX * 0.22;
        const sleeveCol = outfit === 'varsity_luxe' ? '#E5E7EB' : outfitCol;
        const sleeveDark = shade(sleeveCol, 0.7);

        // Sleeve shape (anatomical bicep taper to cuff)
        const sGrad = ctx.createLinearGradient(sx - 12, shoulderY, sx + 12, shoulderY);
        sGrad.addColorStop(0, side === -1 ? sleeveDark : shade(sleeveCol, 1.18));
        sGrad.addColorStop(1, side === -1 ? shade(sleeveCol, 1.12) : sleeveDark);
        ctx.fillStyle = sGrad;

        ctx.beginPath();
        ctx.moveTo(sx - side * 4, shoulderY - 4);
        ctx.lineTo(sx + side * 14, shoulderY + 10);
        ctx.lineTo(elbowX + side * 12, -236 + breathe * 0.5);
        ctx.lineTo(wristX + side * 9.5, -182 + breathe * 0.4);
        ctx.lineTo(wristX - side * 8.5, -182 + breathe * 0.4);
        ctx.lineTo(elbowX - side * 10, -236 + breathe * 0.5);
        ctx.closePath();
        ctx.fill();

        // Jacket sleeve seam / stripe
        if (outfit === 'pro_race_suit' || outfit === 'track_windbreaker') {
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(sx + side * 11, shoulderY + 14);
          ctx.lineTo(elbowX + side * 9, -236 + breathe * 0.5);
          ctx.lineTo(wristX + side * 6.5, -186 + breathe * 0.4);
          ctx.stroke();
        }
        if (outfit === 'cyber_carbon') {
          drawCarbonPattern(ctx, elbowX - 12, shoulderY + 12, 24, 108, 0.18);
        }

        // Ribbed cuff
        ctx.fillStyle = outfit === 'varsity_luxe' ? outfitCol : '#0E1219';
        drawRoundedRect(ctx, wristX - 10, -186 + breathe * 0.4, 20, 8, 2);
        ctx.fill();

        // Watch on left wrist (side === -1)
        if (
          side === -1 &&
          (c.jewelryId === 'gold_watch' || c.jewelryId === 'chrono_watch' || c.jewelryId === 'watch_and_chain')
        ) {
          const isGold = c.jewelryId === 'gold_watch' || c.jewelryId === 'watch_and_chain';
          ctx.fillStyle = isGold ? '#FBBF24' : '#CBD5E1';
          drawRoundedRect(ctx, wristX - 10.5, -181 + breathe * 0.4, 21, 7, 2);
          ctx.fill();
          ctx.fillStyle = '#0F172A';
          ctx.beginPath();
          ctx.arc(wristX, -177.5 + breathe * 0.4, 4.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = isGold ? '#FDE68A' : '#38BDF8';
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Hand / Driving Glove
        const handY = -167 + breathe * 0.4;
        ctx.fillStyle = c.glovesOn ? '#181B22' : skin;
        ctx.beginPath();
        ctx.ellipse(wristX, handY, 8.8, 12.2, side * 0.08, 0, Math.PI * 2);
        ctx.fill();
        if (c.glovesOn) {
          // Knuckle guard accent
          ctx.fillStyle = outfitCol;
          drawRoundedRect(ctx, wristX - 6.5, handY - 5, 13, 3.2, 1.5);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(wristX - 5, handY + 2);
          ctx.lineTo(wristX + 5, handY + 2);
          ctx.stroke();
        }
      };

      drawArm(-1);
      drawArm(1);

      // ---------- TORSO & PREMIUM OUTFITS ----------
      const torsoGrad = ctx.createLinearGradient(-shW, shoulderY, shW, shoulderY);
      torsoGrad.addColorStop(0, outfitDark);
      torsoGrad.addColorStop(0.28, outfitCol);
      torsoGrad.addColorStop(0.5, outfitLight);
      torsoGrad.addColorStop(0.76, outfitCol);
      torsoGrad.addColorStop(1, outfitDark);

      ctx.fillStyle = torsoGrad;
      ctx.beginPath();
      ctx.moveTo(-shW + 2, shoulderY + 6);
      ctx.quadraticCurveTo(-shW * 0.52, shoulderY - 12, -16, neckY + 6);
      ctx.lineTo(16, neckY + 6);
      ctx.quadraticCurveTo(shW * 0.52, shoulderY - 12, shW - 2, shoulderY + 6);
      ctx.lineTo(39 * sScale, waistY + 14);
      ctx.lineTo(-39 * sScale, waistY + 14);
      ctx.closePath();
      ctx.fill();

      // Outfit-specific rich textures & tailored paneling
      if (outfit === 'cyber_carbon') {
        drawCarbonPattern(ctx, -shW, shoulderY - 4, shW * 2, waistY - shoulderY + 18, 0.2);
        ctx.strokeStyle = 'rgba(56,189,248,0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-shW * 0.55, shoulderY + 6);
        ctx.lineTo(-14, chestY + 22);
        ctx.lineTo(14, chestY + 22);
        ctx.lineTo(shW * 0.55, shoulderY + 6);
        ctx.stroke();
        ctx.fillStyle = 'rgba(245,158,11,0.22)';
        drawRoundedRect(ctx, -18, chestY - 2, 36, 16, 4);
        ctx.fill();
      } else if (outfit === 'pro_race_suit') {
        // White center motorsport chest band + racing piping
        ctx.fillStyle = 'rgba(248,250,252,0.92)';
        drawRoundedRect(ctx, -shW * 0.65, chestY - 12, shW * 1.3, 24, 3);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.font = '800 9px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('STREET KINGS 2', turnX * 0.15, chestY + 3);
        // Diagonal side panels
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.moveTo(-36 * sScale, chestY + 16);
        ctx.lineTo(-22 * sScale, chestY + 16);
        ctx.lineTo(-27 * sScale, waistY + 14);
        ctx.lineTo(-39 * sScale, waistY + 14);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(36 * sScale, chestY + 16);
        ctx.lineTo(22 * sScale, chestY + 16);
        ctx.lineTo(27 * sScale, waistY + 14);
        ctx.lineTo(39 * sScale, waistY + 14);
        ctx.closePath();
        ctx.fill();
      } else if (outfit === 'street_bomber') {
        // Inner tee visible under unzipped metallic bomber
        ctx.fillStyle = '#11151E';
        ctx.beginPath();
        ctx.moveTo(-13 + turnX * 0.2, neckY + 8);
        ctx.lineTo(13 + turnX * 0.2, neckY + 8);
        ctx.lineTo(10 + turnX * 0.2, waistY + 14);
        ctx.lineTo(-10 + turnX * 0.2, waistY + 14);
        ctx.closePath();
        ctx.fill();
        // Metallic zipper teeth
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(-12 + turnX * 0.2, neckY + 10);
        ctx.lineTo(-9 + turnX * 0.2, waistY + 14);
        ctx.moveTo(12 + turnX * 0.2, neckY + 10);
        ctx.lineTo(9 + turnX * 0.2, waistY + 14);
        ctx.stroke();
        ctx.setLineDash([]);
        // Quilted bomber ribs
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-shW + 10, chestY + 4);
        ctx.lineTo(-14, chestY + 4);
        ctx.moveTo(14, chestY + 4);
        ctx.lineTo(shW - 10, chestY + 4);
        ctx.stroke();
        // Ribbed hem
        ctx.fillStyle = '#0E1219';
        drawRoundedRect(ctx, -40 * sScale, waistY + 5, 80 * sScale, 10, 2);
        ctx.fill();
      } else if (outfit === 'leather_moto') {
        // Asymmetric biker lapels & metallic hardware
        ctx.fillStyle = '#0D1016';
        ctx.beginPath();
        ctx.moveTo(-24, neckY + 12);
        ctx.lineTo(-6 + turnX * 0.2, chestY + 6);
        ctx.lineTo(-30, chestY - 4);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(24, neckY + 12);
        ctx.lineTo(6 + turnX * 0.2, chestY + 6);
        ctx.lineTo(30, chestY - 4);
        ctx.closePath();
        ctx.fill();
        // Diagonal chrome zip
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(10 + turnX * 0.2, neckY + 12);
        ctx.lineTo(-10 + turnX * 0.2, waistY + 12);
        ctx.stroke();
        // Shoulder quilted ribs
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.2;
        for (let r = 0; r < 3; r++) {
          ctx.beginPath();
          ctx.moveTo(-shW + 6, shoulderY + 10 + r * 6);
          ctx.lineTo(-shW + 22, shoulderY + 2 + r * 6);
          ctx.moveTo(shW - 6, shoulderY + 10 + r * 6);
          ctx.lineTo(shW - 22, shoulderY + 2 + r * 6);
          ctx.stroke();
        }
      } else if (outfit === 'hoodie_tech') {
        // Kangaroo pocket & drawcord hood collar
        ctx.fillStyle = outfitDark;
        drawRoundedRect(ctx, -24 + turnX * 0.2, waistY - 22, 48, 24, 6);
        ctx.fill();
        // Glossy taped pocket zips
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-22 + turnX * 0.2, waistY - 14);
        ctx.lineTo(-16 + turnX * 0.2, waistY - 2);
        ctx.moveTo(22 + turnX * 0.2, waistY - 14);
        ctx.lineTo(16 + turnX * 0.2, waistY - 2);
        ctx.stroke();
        // Draped hood & drawstrings
        ctx.fillStyle = shade(outfitCol, 0.78);
        ctx.beginPath();
        ctx.ellipse(turnX * 0.15, neckY + 12, 24, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#F1F5F9';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-8 + turnX * 0.2, neckY + 16);
        ctx.lineTo(-9 + turnX * 0.2, chestY + 12);
        ctx.moveTo(8 + turnX * 0.2, neckY + 16);
        ctx.lineTo(9 + turnX * 0.2, chestY + 12);
        ctx.stroke();
      } else if (outfit === 'varsity_luxe') {
        // Clean center snaps + chenille crest
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(turnX * 0.2, neckY + 14);
        ctx.lineTo(turnX * 0.2, waistY + 12);
        ctx.stroke();
        for (let b = 0; b < 4; b++) {
          ctx.fillStyle = '#F8FAFC';
          ctx.beginPath();
          ctx.arc(turnX * 0.2, neckY + 26 + b * 22, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Chenille "SK" emblem
        ctx.fillStyle = '#FBBF24';
        ctx.font = '800 13px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SK', 18 + turnX * 0.2, chestY - 2);
        // Striped collar & hem
        ctx.fillStyle = '#0F172A';
        drawRoundedRect(ctx, -40 * sScale, waistY + 4, 80 * sScale, 10, 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-40 * sScale, waistY + 8, 80 * sScale, 2);
      } else if (outfit === 'tactical_shell') {
        // Cross chest harness + storm flap pockets
        ctx.fillStyle = '#0B0E14';
        ctx.fillRect(-20, neckY + 10, 7, 106);
        ctx.fillRect(13, neckY + 10, 7, 106);
        ctx.fillRect(-34, chestY + 16, 68, 6);
        // Matte buckle
        ctx.fillStyle = '#94A3B8';
        drawRoundedRect(ctx, -7 + turnX * 0.2, chestY + 14, 14, 10, 2);
        ctx.fill();
      } else if (outfit === 'track_windbreaker') {
        // Bold V-chevron color block
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.moveTo(-shW + 2, chestY - 12);
        ctx.lineTo(turnX * 0.2, chestY + 14);
        ctx.lineTo(shW - 2, chestY - 12);
        ctx.lineTo(shW - 2, chestY + 2);
        ctx.lineTo(turnX * 0.2, chestY + 28);
        ctx.lineTo(-shW + 2, chestY + 2);
        ctx.closePath();
        ctx.fill();
        // Half-zip collar
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(turnX * 0.2, neckY + 8);
        ctx.lineTo(turnX * 0.2, chestY + 14);
        ctx.stroke();
      }

      // ---------- NECK & JEWELRY CHAINS ----------
      const neckGrad = ctx.createLinearGradient(-11, neckY, 11, neckY);
      neckGrad.addColorStop(0, skinShade);
      neckGrad.addColorStop(0.5, skin);
      neckGrad.addColorStop(1, skinShade);
      ctx.fillStyle = neckGrad;
      drawRoundedRect(ctx, -11 + turnX * 0.2, neckY - 8, 22, 26, 5);
      ctx.fill();
      // Chin shadow under jaw
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(turnX * 0.25, neckY - 1, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cuban link chains
      if (c.jewelryId === 'gold_chain' || c.jewelryId === 'watch_and_chain' || c.jewelryId === 'silver_cuban') {
        const isGold = c.jewelryId !== 'silver_cuban';
        ctx.strokeStyle = isGold ? '#FBBF24' : '#E2E8F0';
        ctx.lineWidth = 3.8;
        ctx.setLineDash([4.5, 2.5]);
        ctx.beginPath();
        ctx.moveTo(-14 + turnX * 0.2, neckY + 10);
        ctx.quadraticCurveTo(turnX * 0.2, neckY + 34, 14 + turnX * 0.2, neckY + 10);
        ctx.stroke();
        ctx.setLineDash([]);
        // Pendant shimmer
        ctx.fillStyle = isGold ? '#FDE047' : '#FFFFFF';
        ctx.beginPath();
        ctx.arc(turnX * 0.2, neckY + 23, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Back hair (ponytail / long flow / braids)
      if (!isHelmeted && (c.hairId === 'long_flow' || c.hairId === 'ponytail' || c.hairId === 'braids')) {
        ctx.fillStyle = hair;
        if (c.hairId === 'long_flow') {
          ctx.beginPath();
          ctx.moveTo(-26 + turnX * 0.2, headY - 8);
          ctx.lineTo(-32 + turnX * 0.2, neckY + 24);
          ctx.lineTo(32 + turnX * 0.2, neckY + 24);
          ctx.lineTo(26 + turnX * 0.2, headY - 8);
          ctx.closePath();
          ctx.fill();
        } else if (c.hairId === 'braids') {
          for (const bx of [-22, -16, 16, 22]) {
            ctx.strokeStyle = hair;
            ctx.lineWidth = 5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(bx + turnX * 0.2, headY - 2);
            ctx.lineTo(bx + (bx < 0 ? -3 : 3) + turnX * 0.2, neckY + 26);
            ctx.stroke();
          }
        } else {
          ctx.beginPath();
          ctx.ellipse(20 - turnX * 0.25, headY - 10, 9, 24, 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // ---------- HEAD & REFINED FACE ----------
      const hx = turnX * 0.32;
      if (!isHelmeted) {
        // Ears
        ctx.fillStyle = skinShade;
        ctx.beginPath();
        ctx.ellipse(hx - 20.5, headY + 2, 4.4, 7.6, 0, 0, Math.PI * 2);
        ctx.ellipse(hx + 20.5, headY + 2, 4.4, 7.6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Sculpted jaw shape
        const faceGrad = ctx.createRadialGradient(hx - 5, headY - 8, 4, hx, headY + 2, 30);
        faceGrad.addColorStop(0, skinHi);
        faceGrad.addColorStop(0.6, skin);
        faceGrad.addColorStop(1, skinShade);
        ctx.fillStyle = faceGrad;

        ctx.beginPath();
        if (drv.physique.jawShape === 'square') {
          ctx.moveTo(hx - 20, headY - 10);
          ctx.bezierCurveTo(hx - 20, headY - 30, hx + 20, headY - 30, hx + 20, headY - 10);
          ctx.lineTo(hx + 18.5, headY + 15);
          ctx.quadraticCurveTo(hx + 13, headY + 25, hx, headY + 26);
          ctx.quadraticCurveTo(hx - 13, headY + 25, hx - 18.5, headY + 15);
        } else if (drv.physique.jawShape === 'sharp') {
          ctx.moveTo(hx - 19.5, headY - 10);
          ctx.bezierCurveTo(hx - 19.5, headY - 30, hx + 19.5, headY - 30, hx + 19.5, headY - 10);
          ctx.lineTo(hx + 16, headY + 11);
          ctx.quadraticCurveTo(hx + 9, headY + 24, hx, headY + 27);
          ctx.quadraticCurveTo(hx - 9, headY + 24, hx - 16, headY + 11);
        } else {
          ctx.ellipse(hx, headY + 1, 19.5, 25.5, 0, 0, Math.PI * 2);
        }
        ctx.closePath();
        ctx.fill();

        // Facial hair (subtle stubble / goatee)
        if (drv.physique.facialHair === 'stubble') {
          ctx.fillStyle = 'rgba(20,24,33,0.22)';
          ctx.beginPath();
          ctx.ellipse(hx, headY + 16, 13, 8, 0, 0, Math.PI);
          ctx.fill();
        } else if (drv.physique.facialHair === 'goatee') {
          ctx.fillStyle = shade(hair, 0.9);
          drawRoundedRect(ctx, hx - 6.5, headY + 16.5, 13, 8, 3);
          ctx.fill();
        }

        // Expressive eyes (sclera + iris + pupil + catchlight)
        const eyeX = hx + turnX * 0.2;
        for (const side of [-1, 1] as const) {
          const ex = eyeX + side * 8.2;
          const ey = headY - 2;
          // Sclera
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.ellipse(ex, ey, 4.3, 2.7, 0, 0, Math.PI * 2);
          ctx.fill();
          // Iris
          ctx.fillStyle = '#3B82F6';
          ctx.beginPath();
          ctx.arc(ex, ey, 1.9, 0, Math.PI * 2);
          ctx.fill();
          // Pupil
          ctx.fillStyle = '#090B10';
          ctx.beginPath();
          ctx.arc(ex, ey, 1.0, 0, Math.PI * 2);
          ctx.fill();
          // Specular catchlight
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(ex + 0.9, ey - 0.8, 0.7, 0, Math.PI * 2);
          ctx.fill();

          // Upper lash line & shaped brow
          ctx.strokeStyle = '#18181B';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(ex - 4.4, ey - 0.6);
          ctx.quadraticCurveTo(ex, ey - 3.6, ex + 4.4, ey - 0.4);
          ctx.stroke();

          ctx.strokeStyle = shade(hair, 0.85);
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ex - side * 5.2, headY - 8.5);
          ctx.lineTo(ex + side * 4.5, headY - 6.8);
          ctx.stroke();
        }

        // Nose bridge + subtle tip shadow
        ctx.strokeStyle = skinDeep;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(eyeX, headY - 2);
        ctx.lineTo(eyeX - 1.2, headY + 7.5);
        ctx.lineTo(eyeX + 2.2, headY + 8);
        ctx.stroke();

        // Refined mouth / confident smirk
        ctx.strokeStyle = shade(skin, 0.58);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(eyeX - 6, headY + 14.5);
        ctx.quadraticCurveTo(eyeX, headY + 17.5, eyeX + 6.5, headY + 13.8);
        ctx.stroke();

        if (drv.physique.scar) {
          ctx.strokeStyle = 'rgba(127,29,29,0.65)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(eyeX - 11, headY - 9);
          ctx.lineTo(eyeX - 7.5, headY + 5);
          ctx.stroke();
        }

        // ---------- HAIR ----------
        if (c.headgearId === 'none' || c.headgearId === 'backwards_cap') {
          ctx.fillStyle = hair;
          if (c.hairId === 'spiky') {
            ctx.beginPath();
            ctx.moveTo(hx - 21, headY - 8);
            ctx.lineTo(hx - 24, headY - 28);
            ctx.lineTo(hx - 10, headY - 24);
            ctx.lineTo(hx - 4, headY - 39);
            ctx.lineTo(hx + 6, headY - 26);
            ctx.lineTo(hx + 18, headY - 35);
            ctx.lineTo(hx + 22, headY - 8);
            ctx.closePath();
            ctx.fill();
          } else if (c.hairId === 'mohawk') {
            ctx.beginPath();
            ctx.moveTo(hx - 7, headY - 12);
            ctx.lineTo(hx - 9, headY - 36);
            ctx.lineTo(hx, headY - 40);
            ctx.lineTo(hx + 9, headY - 35);
            ctx.lineTo(hx + 7, headY - 12);
            ctx.closePath();
            ctx.fill();
          } else if (c.hairId === 'side_part') {
            ctx.beginPath();
            ctx.ellipse(hx, headY - 18, 22, 14, -0.1, Math.PI, Math.PI * 2);
            ctx.lineTo(hx + 20, headY - 6);
            ctx.quadraticCurveTo(hx + 2, headY - 18, hx - 20, headY - 8);
            ctx.closePath();
            ctx.fill();
          } else if (c.hairId === 'buzz') {
            ctx.globalAlpha = 0.7;
            ctx.beginPath();
            ctx.ellipse(hx, headY - 15, 19.5, 12, 0, Math.PI, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          } else {
            // Undercut / slick back / ponytail top
            ctx.beginPath();
            ctx.moveTo(hx - 21, headY - 6);
            ctx.bezierCurveTo(hx - 23, headY - 34, hx + 23, headY - 34, hx + 21, headY - 6);
            ctx.quadraticCurveTo(hx, headY - 18, hx - 21, headY - 6);
            ctx.closePath();
            ctx.fill();
          }
          // Hair sheen highlight
          ctx.strokeStyle = hairHi;
          ctx.lineWidth = 2.2;
          ctx.globalAlpha = 0.45;
          ctx.beginPath();
          ctx.moveTo(hx - 10, headY - 22);
          ctx.quadraticCurveTo(hx, headY - 27, hx + 10, headY - 22);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // ---------- EYEWEAR ----------
        if (c.eyewearId === 'aviators') {
          ctx.fillStyle = 'rgba(15,23,42,0.88)';
          ctx.strokeStyle = '#FBBF24';
          ctx.lineWidth = 1.6;
          drawRoundedRect(ctx, eyeX - 16, headY - 7, 13.5, 9.5, 4);
          ctx.fill();
          ctx.stroke();
          drawRoundedRect(ctx, eyeX + 2.5, headY - 7, 13.5, 9.5, 4);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(eyeX - 2.5, headY - 4);
          ctx.lineTo(eyeX + 2.5, headY - 4);
          ctx.stroke();
        } else if (c.eyewearId === 'sport_shades') {
          ctx.fillStyle = '#090D16';
          ctx.strokeStyle = outfitCol;
          ctx.lineWidth = 1.4;
          drawRoundedRect(ctx, eyeX - 17, headY - 7, 34, 9.5, 3.5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fillRect(eyeX - 12, headY - 5.5, 9, 2.2);
        } else if (c.eyewearId === 'tech_goggles') {
          ctx.fillStyle = 'rgba(56,189,248,0.68)';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 2;
          drawRoundedRect(ctx, eyeX - 18, headY - 9, 36, 12.5, 4.5);
          ctx.fill();
          ctx.stroke();
        } else if (c.eyewearId === 'neon_visor') {
          ctx.fillStyle = 'rgba(244,114,182,0.72)';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.2;
          drawRoundedRect(ctx, eyeX - 18.5, headY - 8, 37, 10.5, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.fillRect(eyeX - 14, headY - 4.2, 28, 1.4);
        }

        // ---------- HEADGEAR (CAPS / BEANIE) ----------
        if (c.headgearId === 'street_cap') {
          ctx.fillStyle = outfitCol;
          ctx.beginPath();
          ctx.ellipse(hx, headY - 12, 21.5, 16, 0, Math.PI, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0B0D11';
          drawRoundedRect(ctx, hx - 22, headY - 14, 44, 6.5, 3);
          ctx.fill();
          ctx.fillStyle = '#FBBF24';
          ctx.beginPath();
          ctx.arc(hx, headY - 21, 2.6, 0, Math.PI * 2);
          ctx.fill();
        } else if (c.headgearId === 'backwards_cap') {
          ctx.fillStyle = outfitCol;
          ctx.beginPath();
          ctx.ellipse(hx, headY - 13, 21, 15, 0, Math.PI, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0B0D11';
          drawRoundedRect(ctx, hx - 20, headY - 14, 40, 5.5, 2.5);
          ctx.fill();
        } else if (c.headgearId === 'knit_beanie') {
          ctx.fillStyle = outfitDark;
          ctx.beginPath();
          ctx.ellipse(hx, headY - 13, 22, 18, 0, Math.PI, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0E1219';
          drawRoundedRect(ctx, hx - 22, headY - 16, 44, 9.5, 4);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.lineWidth = 1.2;
          for (let rx = -14; rx <= 14; rx += 7) {
            ctx.beginPath();
            ctx.moveTo(hx + rx, headY - 15);
            ctx.lineTo(hx + rx, headY - 7);
            ctx.stroke();
          }
        }
      } else {
        // ---------- FULL CARBON / CYBER HELMET ----------
        const isCyber = c.headgearId === 'cyber_helmet';
        const hGrad = ctx.createRadialGradient(hx - 6, headY - 12, 4, hx, headY, 32);
        hGrad.addColorStop(0, isCyber ? '#334155' : '#27272A');
        hGrad.addColorStop(0.65, '#111827');
        hGrad.addColorStop(1, '#07090D');
        ctx.fillStyle = hGrad;

        ctx.beginPath();
        if (isCyber) {
          ctx.moveTo(hx - 27, headY + 2);
          ctx.lineTo(hx - 21, headY - 22);
          ctx.lineTo(hx, headY - 31);
          ctx.lineTo(hx + 21, headY - 22);
          ctx.lineTo(hx + 27, headY + 2);
          ctx.lineTo(hx + 21, headY + 22);
          ctx.lineTo(hx, headY + 29);
          ctx.lineTo(hx - 21, headY + 22);
          ctx.closePath();
        } else {
          ctx.ellipse(hx, headY - 2, 25, 29, 0, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.strokeStyle = isCyber ? outfitCol : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Helmet center stripe
        ctx.fillStyle = outfitCol;
        ctx.fillRect(hx - 3.5, headY - 29, 7, 15);

        // Reflective visor
        const vGrad = ctx.createLinearGradient(hx - 22, headY - 10, hx + 22, headY + 8);
        vGrad.addColorStop(0, isCyber ? '#22D3EE' : '#F59E0B');
        vGrad.addColorStop(0.45, '#0F172A');
        vGrad.addColorStop(1, isCyber ? '#A855F7' : '#FDE047');
        ctx.fillStyle = vGrad;
        drawRoundedRect(ctx, hx - 21, headY - 10, 42, 16, isCyber ? 4 : 7);
        ctx.fill();

        // Specular glare streak
        ctx.fillStyle = 'rgba(255,255,255,0.36)';
        ctx.beginPath();
        ctx.moveTo(hx - 15, headY - 8);
        ctx.lineTo(hx - 4, headY - 8);
        ctx.lineTo(hx - 11, headY + 4);
        ctx.lineTo(hx - 18, headY + 4);
        ctx.closePath();
        ctx.fill();

        // Chin aero vent
        ctx.fillStyle = '#090B10';
        drawRoundedRect(ctx, hx - 9, headY + 13, 18, 6, 2);
        ctx.fill();
        ctx.strokeStyle = outfitCol;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      ctx.restore();
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        dragRef.current = { active: true, startX: e.clientX, startYaw: currentYawRef.current };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.startX;
        currentYawRef.current = dragRef.current.startYaw + dx * 0.014;
      }}
      onPointerUp={(e) => {
        dragRef.current.active = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }}
      onPointerCancel={() => {
        dragRef.current.active = false;
      }}
      className={`w-full h-full block cursor-grab active:cursor-grabbing ${className}`}
    />
  );
}
