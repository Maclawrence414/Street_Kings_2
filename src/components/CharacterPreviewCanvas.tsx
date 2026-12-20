import { useEffect, useRef } from 'react';
import { DriverCustomization, DriverPhysique } from '../types/game';

interface CharacterPreviewCanvasProps {
  customization: DriverCustomization;
  physique?: DriverPhysique;
  targetYaw?: number | null;
  autoSpin?: boolean;
  accentColor?: string;
  className?: string;
}

const DEFAULT_PHYSIQUE: DriverPhysique = {
  shoulderScale: 1.0,
  heightScale: 1.0,
  jawShape: 'oval',
  facialHair: 'none',
  scar: false,
  stance: 'relaxed',
};

function shadeHex(hex: string, percent: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(num)) return hex;
  const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) + Math.round(2.55 * percent)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 0xff) + Math.round(2.55 * percent)));
  const b = Math.min(255, Math.max(0, (num & 0xff) + Math.round(2.55 * percent)));
  return `rgb(${r}, ${g}, ${b})`;
}

export function CharacterPreviewCanvas({
  customization,
  physique = DEFAULT_PHYSIQUE,
  targetYaw = null,
  autoSpin = false,
  accentColor = '#F59E0B',
  className = '',
}: CharacterPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const yawRef = useRef(0.18);
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const targetRef = useRef<number | null>(targetYaw);

  useEffect(() => {
    targetRef.current = targetYaw;
  }, [targetYaw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now * 0.001;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;

      if (w > 0 && h > 0) {
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }

        if (!dragRef.current.active) {
          if (targetRef.current !== null) {
            let diff = targetRef.current - yawRef.current;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            yawRef.current += diff * Math.min(1, dt * 8);
            if (Math.abs(diff) < 0.01) {
              yawRef.current = targetRef.current;
              targetRef.current = null;
            }
          } else if (autoSpin) {
            yawRef.current += dt * 0.55;
          }
        }

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);

        const yaw = yawRef.current;
        const cosY = Math.cos(yaw); // +1 front, -1 back
        const sinY = Math.sin(yaw); // +1 facing right, -1 facing left
        const isFront = cosY >= 0;

        // Distinct stance-driven idle motion cadence
        const cadence =
          physique.stance === 'aggressive'
            ? 2.7
            : physique.stance === 'poised'
              ? 1.75
              : physique.stance === 'focused'
                ? 2.0
                : 2.2;
        const breath = Math.sin(t * cadence) * (physique.stance === 'aggressive' ? 1.8 : 1.3);
        const swayAmp = physique.stance === 'poised' ? 1.1 : physique.stance === 'aggressive' ? 2.4 : 1.7;
        const swayX = Math.sin(t * (cadence * 0.52)) * swayAmp * cosY;
        const armSwing = Math.sin(t * (cadence * 0.52)) * (physique.stance === 'aggressive' ? 2.5 : 1.6);
        const blink = Math.sin(t * 1.45) > 0.985;

        const scale = Math.min(h / 256, w / 176);
        const cx = w * 0.5;
        const cy = h * 0.51;

        // Pedestal floor ellipse under shoes (planted cleanly regardless of heightScale)
        const floorY = cy + 101 * scale;
        const glowGrad = ctx.createRadialGradient(cx, floorY, 6, cx, floorY, 70 * scale);
        glowGrad.addColorStop(0, `${accentColor}44`);
        glowGrad.addColorStop(0.65, 'rgba(255,255,255,0.04)');
        glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        ctx.ellipse(cx, floorY, 68 * scale, 16 * scale, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `${accentColor}66`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(cx, floorY, 54 * scale, 11 * scale, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        // Anchor feet near +100 even when heightScale varies slightly
        const hScale = physique.heightScale;
        ctx.translate(cx, cy + (1 - hScale) * 100 * scale);
        ctx.scale(scale, scale * hScale);

        const c = customization;
        const sScale = physique.shoulderScale;
        const torsoW = (24 * sScale) * Math.abs(cosY) + 15 * Math.abs(sinY);
        const hipW = (19 * (0.94 + (sScale - 1) * 0.5)) * Math.abs(cosY) + 13 * Math.abs(sinY);
        const headW = 15 * Math.abs(cosY) + 14 * Math.abs(sinY);

        // Contact shadow under shoes
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.beginPath();
        ctx.ellipse(swayX * 0.3, 100, 26, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();

        const legSpread = physique.stance === 'aggressive' ? 10.6 : 9.4;
        const armSpread = torsoW + 5;
        const legs = [-1, 1].map((side) => ({
          side,
          x: side * legSpread * cosY + sinY * side * 3 + swayX * 0.35,
          z: -side * sinY,
        }));
        legs.sort((a, b) => a.z - b.z);

        const arms = [-1, 1].map((side) => ({
          side,
          x: side * armSpread * cosY + swayX * 0.7,
          z: -side * sinY,
        }));
        arms.sort((a, b) => a.z - b.z);

        const pantsStyle = c.pantsId || 'cargo_street';
        const hasHelmet = c.headgearId === 'visor_helmet' || c.accessoryId === 'visor_helmet';
        const headgear = c.headgearId || (c.accessoryId === 'street_cap' ? 'street_cap' : 'none');
        const eyewear = c.eyewearId || (c.accessoryId === 'aviators' || c.accessoryId === 'tech_goggles' ? c.accessoryId : 'none');
        const jewelry = c.jewelryId || 'none';
        const hasGloves = Boolean(
          c.glovesOn || c.accessoryId === 'racing_gloves' || c.outfitId === 'pro_race_suit' || c.outfitId === 'cyber_carbon'
        );

        const drawLegAndShoe = (leg: { side: number; x: number; z: number }) => {
          const lx = leg.x;
          const isJogger = pantsStyle === 'track_joggers';
          const isDenim = pantsStyle === 'slim_denim';
          const thighW = (isDenim ? 7.8 : 8.7) + Math.abs(sinY) * 2.4;
          const calfW = (isDenim ? 6.4 : isJogger ? 6.6 : 7.4) + Math.abs(sinY) * 1.8;
          const hipY = 20 + breath * 0.25;
          const kneeY = 58;
          const ankleY = isJogger ? 87 : 90;

          const legFill = c.outfitId === 'pro_race_suit' ? shadeHex(c.outfitColor, -18) : c.pantsColor;
          ctx.fillStyle = legFill;
          ctx.beginPath();
          ctx.moveTo(lx - thighW, hipY);
          ctx.lineTo(lx + thighW, hipY);
          ctx.lineTo(lx + calfW, ankleY);
          ctx.lineTo(lx - calfW, ankleY);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.lineWidth = 1.1;
          ctx.stroke();

          // Distinct Trousers Detailing
          if (pantsStyle === 'cargo_street') {
            ctx.fillStyle = shadeHex(legFill, -14);
            ctx.beginPath();
            ctx.roundRect(lx + leg.side * (calfW * 0.32) - 4, hipY + 18, 8, 13, 2);
            ctx.fill();
          } else if (pantsStyle === 'track_joggers') {
            ctx.strokeStyle = accentColor;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(lx + leg.side * (thighW * 0.72), hipY + 2);
            ctx.lineTo(lx + leg.side * (calfW * 0.75), ankleY - 2);
            ctx.stroke();
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(lx - calfW, ankleY - 3, calfW * 2, 4);
          } else if (pantsStyle === 'race_trousers' || c.outfitId === 'pro_race_suit') {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
            ctx.beginPath();
            ctx.roundRect(lx - calfW * 0.78, kneeY - 6, calfW * 1.56, 11, 3);
            ctx.fill();
          } else if (pantsStyle === 'slim_denim') {
            ctx.strokeStyle = 'rgba(255,255,255,0.14)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(lx, hipY + 4);
            ctx.lineTo(lx, ankleY - 2);
            ctx.stroke();
          }

          // Shoes / Motorsport Boots
          const toeDir = sinY * 8;
          const shoeTop =
            c.shoeId === 'racing_boots' ? ankleY - 8 : c.shoeId === 'high_tops' ? ankleY - 4 : ankleY - 1;
          const soleY = 97;

          ctx.fillStyle = c.shoeColor;
          ctx.beginPath();
          ctx.roundRect(
            lx - calfW * 0.95 + Math.min(0, toeDir),
            shoeTop,
            calfW * 1.9 + Math.abs(toeDir),
            soleY - shoeTop + 2,
            3.5
          );
          ctx.fill();

          if (c.shoeId === 'carbon_kicks' || c.shoeId === 'racing_boots') {
            ctx.fillStyle = '#18181B';
            ctx.fillRect(lx - calfW * 0.65, shoeTop + 2, calfW * 1.3, 3.2);
          }

          ctx.fillStyle = '#F8FAFC';
          ctx.beginPath();
          ctx.roundRect(
            lx - calfW * 1.0 + Math.min(0, toeDir),
            soleY,
            calfW * 2.0 + Math.abs(toeDir),
            3.5,
            1.5
          );
          ctx.fill();
        };

        const drawArm = (arm: { side: number; x: number; z: number }) => {
          const ax = arm.x;
          const shY = -36 + breath * 0.65;
          const handY = 23 + arm.side * armSwing * 0.45 + breath * 0.35;
          const handX = ax + arm.side * 1.6 * Math.abs(cosY);
          const sleeveColor =
            c.outfitId === 'street_bomber'
              ? shadeHex(c.outfitColor, -14)
              : c.outfitId === 'cyber_carbon'
                ? '#1E293B'
                : c.outfitColor;

          ctx.strokeStyle = sleeveColor;
          ctx.lineWidth = 11.2 * (0.94 + (sScale - 1) * 0.4);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ax - arm.side * 2 * Math.abs(cosY), shY + 2);
          ctx.quadraticCurveTo(
            ax + arm.side * 2.5 * Math.abs(cosY),
            (shY + handY) * 0.5,
            ax + arm.side * 1.5 * Math.abs(cosY),
            handY - 7
          );
          ctx.stroke();

          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 11.5;
          ctx.beginPath();
          ctx.moveTo(ax + arm.side * 1.4 * Math.abs(cosY), handY - 10);
          ctx.lineTo(ax + arm.side * 1.5 * Math.abs(cosY), handY - 6);
          ctx.stroke();

          // Watch on Right Wrist (side === 1) if equipped
          if (
            arm.side === 1 &&
            (jewelry === 'gold_watch' || jewelry === 'chrono_watch' || jewelry === 'watch_and_chain')
          ) {
            const isGold = jewelry === 'gold_watch' || jewelry === 'watch_and_chain';
            ctx.fillStyle = isGold ? '#F59E0B' : '#CBD5E1';
            ctx.beginPath();
            ctx.roundRect(handX - 5.5, handY - 7.5, 11, 4.2, 1.5);
            ctx.fill();
            ctx.fillStyle = '#0F172A';
            ctx.beginPath();
            ctx.arc(handX, handY - 5.4, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }

          // Hand / Racing Glove
          ctx.fillStyle = hasGloves ? '#18181B' : c.skinTone;
          ctx.beginPath();
          ctx.arc(handX, handY, 5.2, 0, Math.PI * 2);
          ctx.fill();
          if (hasGloves) {
            ctx.strokeStyle = accentColor;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        };

        if (arms[0].z < 0) drawArm(arms[0]);

        drawLegAndShoe(legs[0]);
        drawLegAndShoe(legs[1]);

        // Torso / Jacket / Hoodie / Suit
        const shY = -39 + breath * 0.7;
        const waistY = 22 + breath * 0.25;
        ctx.save();
        ctx.translate(swayX * 0.65, 0);

        const torsoGrad = ctx.createLinearGradient(-torsoW, shY, torsoW, waistY);
        torsoGrad.addColorStop(0, shadeHex(c.outfitColor, 14));
        torsoGrad.addColorStop(0.5, c.outfitColor);
        torsoGrad.addColorStop(1, shadeHex(c.outfitColor, -22));

        ctx.fillStyle = c.outfitId === 'cyber_carbon' ? '#181C26' : torsoGrad;
        ctx.beginPath();
        ctx.moveTo(-torsoW, shY + 4);
        ctx.quadraticCurveTo(0, shY - 3, torsoW, shY + 4);
        ctx.lineTo(hipW, waistY);
        ctx.lineTo(-hipW, waistY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        if (c.outfitId === 'cyber_carbon') {
          ctx.strokeStyle = c.outfitColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-torsoW * 0.7, shY + 12);
          ctx.lineTo(-hipW * 0.55, waistY - 4);
          ctx.moveTo(torsoW * 0.7, shY + 12);
          ctx.lineTo(hipW * 0.55, waistY - 4);
          ctx.stroke();
        } else if (c.outfitId === 'pro_race_suit') {
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(-hipW * 0.85, shY + 16, hipW * 1.7, 5);
          ctx.fillStyle = '#111827';
          ctx.fillRect(-hipW * 0.92, waistY - 7, hipW * 1.84, 6);
        } else if (c.outfitId === 'leather_moto') {
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sinY * 4 + 3, shY + 4);
          ctx.lineTo(sinY * 4 - 2, waistY);
          ctx.stroke();
          // Shoulder armor pads
          ctx.fillStyle = '#111827';
          ctx.fillRect(-torsoW, shY + 3, 6, 9);
          ctx.fillRect(torsoW - 6, shY + 3, 6, 9);
        } else if (c.outfitId === 'hoodie_tech') {
          ctx.fillStyle = shadeHex(c.outfitColor, -18);
          ctx.beginPath();
          ctx.ellipse(0, shY + 2, torsoW * 0.58, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          if (isFront) {
            ctx.strokeStyle = '#E2E8F0';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(sinY * 3 - 4, shY + 4);
            ctx.lineTo(sinY * 3 - 4, shY + 18);
            ctx.moveTo(sinY * 3 + 4, shY + 4);
            ctx.lineTo(sinY * 3 + 4, shY + 18);
            ctx.stroke();
          }
        }

        if (isFront) {
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(sinY * 4, shY + 2);
          ctx.lineTo(sinY * 4, waistY);
          ctx.stroke();

          ctx.fillStyle = '#F8FAFC';
          ctx.font = 'bold 6.2px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('SK2', sinY * 4 + 7.5 * cosY, shY + 18);

          // Gold Cuban Chain draped on collar
          if (jewelry === 'gold_chain' || jewelry === 'watch_and_chain') {
            ctx.strokeStyle = '#FBBF24';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(sinY * 3, shY + 2, 10.5 * Math.max(0.5, cosY), 0.15, Math.PI - 0.15);
            ctx.stroke();
            ctx.strokeStyle = '#FEF08A';
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
          ctx.beginPath();
          ctx.roundRect(-torsoW * 0.55, shY + 12, torsoW * 1.1, 18, 4);
          ctx.fill();
          ctx.fillStyle = accentColor;
          ctx.font = 'bold 7px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('KINGS 2', -sinY * 2, shY + 24);
        }

        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-hipW, waistY - 4, hipW * 2, 4.5);

        ctx.restore();

        // Neck & Head
        const neckY = -47 + breath * 0.7;
        const headX = swayX * 0.75;
        const headCy = -64 + breath * 0.7;

        ctx.fillStyle = shadeHex(c.skinTone, -8);
        ctx.fillRect(headX - 5.5, neckY - 3, 11, 12);

        if (c.hairId === 'long_flow' && !hasHelmet) {
          ctx.fillStyle = shadeHex(c.hairColor, -10);
          ctx.beginPath();
          ctx.roundRect(headX - headW - 2, headCy - 4, (headW + 2) * 2, 32, 8);
          ctx.fill();
        }

        // Jaw-shaped head silhouette
        ctx.fillStyle = c.skinTone;
        ctx.beginPath();
        if (physique.jawShape === 'square') {
          ctx.roundRect(headX - headW, headCy - 18, headW * 2, 36, [14, 14, 8, 8]);
        } else if (physique.jawShape === 'sharp') {
          ctx.ellipse(headX, headCy - 2, headW, 17, 0, Math.PI, Math.PI * 2);
          ctx.lineTo(headX + headW * 0.72, headCy + 11);
          ctx.lineTo(headX, headCy + 18.5);
          ctx.lineTo(headX - headW * 0.72, headCy + 11);
          ctx.closePath();
        } else {
          ctx.ellipse(headX, headCy, headW, 18.5, 0, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Facial features
        if (cosY > -0.18 && !hasHelmet) {
          const faceShiftX = sinY * headW * 0.45;
          const eyeAlpha = Math.min(1, (cosY + 0.18) * 1.4);
          ctx.save();
          ctx.globalAlpha = eyeAlpha;

          // Subtle stubble or goatee
          if (physique.facialHair === 'stubble') {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
            ctx.beginPath();
            ctx.ellipse(headX + faceShiftX, headCy + 11, headW * 0.65, 6.5, 0, 0, Math.PI);
            ctx.fill();
          } else if (physique.facialHair === 'goatee') {
            ctx.fillStyle = c.hairColor;
            ctx.beginPath();
            ctx.roundRect(headX + faceShiftX - 4, headCy + 10, 8, 7, 3);
            ctx.fill();
          }

          // Optional cheekbone scar
          if (physique.scar) {
            ctx.strokeStyle = shadeHex(c.skinTone, -28);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(headX + faceShiftX + 6, headCy + 1);
            ctx.lineTo(headX + faceShiftX + 9, headCy + 7);
            ctx.stroke();
          }

          const eyeSpacing = 5.5 * Math.max(0.3, Math.abs(cosY));
          ctx.fillStyle = '#18181B';
          if (blink) {
            ctx.fillRect(headX + faceShiftX - eyeSpacing - 2, headCy - 1, 4, 1.3);
            ctx.fillRect(headX + faceShiftX + eyeSpacing - 2, headCy - 1, 4, 1.3);
          } else {
            ctx.beginPath();
            ctx.arc(headX + faceShiftX - eyeSpacing, headCy - 1, 1.8, 0, Math.PI * 2);
            ctx.arc(headX + faceShiftX + eyeSpacing, headCy - 1, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.strokeStyle = c.hairColor;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(headX + faceShiftX - eyeSpacing - 3, headCy - 5);
          ctx.lineTo(headX + faceShiftX - eyeSpacing + 2.5, headCy - 4.5);
          ctx.moveTo(headX + faceShiftX + eyeSpacing - 2.5, headCy - 4.5);
          ctx.lineTo(headX + faceShiftX + eyeSpacing + 3, headCy - 5);
          ctx.stroke();

          ctx.strokeStyle = shadeHex(c.skinTone, -32);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(headX + faceShiftX - 3.5, headCy + 8);
          ctx.quadraticCurveTo(headX + faceShiftX, headCy + 9.2, headX + faceShiftX + 3.5, headCy + 8);
          ctx.stroke();
          ctx.restore();
        }

        // Helmet OR Hair + Headgear + Eyewear
        if (hasHelmet) {
          ctx.fillStyle = '#111827';
          ctx.beginPath();
          ctx.ellipse(headX, headCy - 1, headW + 4, 21, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = accentColor;
          ctx.lineWidth = 2;
          ctx.stroke();

          if (cosY > -0.25) {
            const visorW = (headW + 2) * 0.88 * Math.max(0.45, cosY);
            const visorX = headX + sinY * (headW * 0.35);
            const vg = ctx.createLinearGradient(visorX - visorW, headCy - 7, visorX + visorW, headCy + 4);
            vg.addColorStop(0, '#0284C7');
            vg.addColorStop(0.5, '#F59E0B');
            vg.addColorStop(1, '#0F172A');
            ctx.fillStyle = vg;
            ctx.beginPath();
            ctx.roundRect(visorX - visorW, headCy - 7, visorW * 2, 11, 5);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = c.hairColor;
          if (c.hairId === 'buzz') {
            ctx.beginPath();
            ctx.ellipse(headX, headCy - 7, headW + 0.5, 13, 0, Math.PI, Math.PI * 2);
            ctx.fill();
          } else if (c.hairId === 'spiky') {
            ctx.beginPath();
            ctx.moveTo(headX - headW - 1, headCy - 3);
            ctx.lineTo(headX - headW * 0.7, headCy - 23);
            ctx.lineTo(headX - 3, headCy - 17);
            ctx.lineTo(headX + 2, headCy - 26);
            ctx.lineTo(headX + 8, headCy - 17);
            ctx.lineTo(headX + headW * 0.85, headCy - 22);
            ctx.lineTo(headX + headW + 1, headCy - 3);
            ctx.quadraticCurveTo(headX, headCy - 12, headX - headW - 1, headCy - 3);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.ellipse(headX, headCy - 8, headW + 1.5, 14, 0, Math.PI * 0.9, Math.PI * 2.1);
            ctx.fill();
            if (c.hairId === 'undercut') {
              ctx.beginPath();
              ctx.roundRect(headX - headW * 0.65, headCy - 22, headW * 1.45, 10, 4);
              ctx.fill();
            }
            if (c.hairId === 'ponytail' && cosY < 0.45) {
              const tailX = headX - sinY * (headW + 2);
              ctx.beginPath();
              ctx.ellipse(tailX, headCy + 2, 5.5, 14, -sinY * 0.3, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          if (!isFront) {
            ctx.fillStyle = c.hairColor;
            ctx.beginPath();
            ctx.ellipse(headX, headCy - 2, headW + 1, 17, 0, Math.PI * 0.85, Math.PI * 2.15);
            ctx.fill();
          }

          // Headgear: Snapback Cap or Ribbed Knit Beanie
          if (headgear === 'street_cap') {
            ctx.fillStyle = '#18181B';
            ctx.beginPath();
            ctx.ellipse(headX, headCy - 11, headW + 2, 10, 0, Math.PI, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = accentColor;
            ctx.beginPath();
            ctx.ellipse(headX + sinY * 8, headCy - 10, headW * Math.abs(cosY) + 10, 3.2, 0, 0, Math.PI * 2);
            ctx.fill();
          } else if (headgear === 'knit_beanie') {
            ctx.fillStyle = '#1F2937';
            ctx.beginPath();
            ctx.ellipse(headX, headCy - 11, headW + 2.5, 13, 0, Math.PI * 0.95, Math.PI * 2.05);
            ctx.fill();
            // Ribbed knit cuff band
            ctx.fillStyle = '#111827';
            ctx.beginPath();
            ctx.roundRect(headX - headW - 2, headCy - 13, (headW + 2) * 2, 6.5, 3);
            ctx.fill();
            ctx.strokeStyle = accentColor;
            ctx.lineWidth = 1.2;
            ctx.strokeRect(headX - 4, headCy - 11.5, 8, 3.5);
          }

          // Eyewear: Aviators, Wraparound Shades, or Tech Goggles
          if (eyewear !== 'none' && cosY > -0.15) {
            const gShift = sinY * headW * 0.42;
            const gSpan = 6 * Math.max(0.35, Math.abs(cosY));
            if (eyewear === 'sport_shades') {
              ctx.fillStyle = '#090B10';
              ctx.strokeStyle = accentColor;
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.roundRect(headX + gShift - gSpan - 6, headCy - 4.5, (gSpan + 6) * 2, 6, 3);
              ctx.fill();
              ctx.stroke();
            } else {
              ctx.fillStyle = eyewear === 'tech_goggles' ? '#0EA5E9' : '#090B10';
              ctx.strokeStyle = eyewear === 'tech_goggles' ? '#F8FAFC' : '#F59E0B';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.roundRect(headX + gShift - gSpan - 5, headCy - 4, 8.5, 5.5, 2);
              ctx.roundRect(headX + gShift + gSpan - 3.5, headCy - 4, 8.5, 5.5, 2);
              ctx.fill();
              ctx.stroke();
            }
          }
        }

        if (arms[0].z >= 0) drawArm(arms[0]);
        drawArm(arms[1]);

        ctx.restore();
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [customization, physique, autoSpin, accentColor]);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        targetRef.current = null;
        dragRef.current = { active: true, lastX: e.clientX };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.lastX;
        dragRef.current.lastX = e.clientX;
        yawRef.current += dx * 0.015;
      }}
      onPointerUp={() => {
        dragRef.current.active = false;
      }}
      onPointerLeave={() => {
        dragRef.current.active = false;
      }}
      className={`w-full h-full cursor-grab active:cursor-grabbing touch-none ${className}`}
      aria-label="Full-body interactive animated driver character preview"
    />
  );
}
