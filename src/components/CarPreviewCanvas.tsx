import { useEffect, useRef } from 'react';
import { drawCarStudioView, ShowroomViewMode } from '../engine/carRenderer';
import { CarCustomization, CarDefinition } from '../types/game';
import { detectHardwareCapabilities } from '../utils/performance';

interface CarPreviewCanvasProps {
  car: CarDefinition;
  customization: CarCustomization;
  headlightsOn?: boolean;
  revving?: boolean;
  autoSpin?: boolean;
  viewMode?: ShowroomViewMode;
  showFloorRing?: boolean;
  scale?: number;
  className?: string;
}

export function CarPreviewCanvas({
  car,
  customization,
  headlightsOn = true,
  revving = false,
  autoSpin = true,
  viewMode = 'turntable',
  showFloorRing = true,
  scale = 2.45,
  className = '',
}: CarPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const angleRef = useRef(-0.45);
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const wheelSpinRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const hwCaps = detectHardwareCapabilities();
    const dprCap = hwCaps.device.isMobile ? 1.5 : 1.75;
    let cachedRingGrad: CanvasGradient | null = null;
    let cachedRingKey = '';

    let rafId = 0;
    let last = performance.now();

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      if (document.hidden) {
        last = now;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const dpr = Math.min(dprCap, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w > 0 && h > 0) {
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }

        if (viewMode === 'turntable' && autoSpin && !dragRef.current.active) {
          angleRef.current += dt * 0.38;
        }
        if (revving) {
          wheelSpinRef.current += dt * 16;
        } else if (viewMode === 'side' && autoSpin) {
          wheelSpinRef.current += dt * 1.4;
        }

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);

        const cx = w * 0.5;
        const cy = viewMode === 'turntable' ? h * 0.52 : h * 0.62;

        if (showFloorRing) {
          const ringY = viewMode === 'turntable' ? cy : cy + scale * 16;
          const ringKey = `${w}x${h}:${viewMode}:${scale}`;
          if (!cachedRingGrad || cachedRingKey !== ringKey) {
            cachedRingKey = ringKey;
            cachedRingGrad = ctx.createRadialGradient(cx, ringY, 12, cx, ringY, Math.min(w, h) * 0.44);
            cachedRingGrad.addColorStop(0, 'rgba(245, 158, 11, 0.16)');
            cachedRingGrad.addColorStop(0.65, 'rgba(255, 255, 255, 0.03)');
            cachedRingGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          }
          ctx.fillStyle = cachedRingGrad;
          ctx.beginPath();
          ctx.ellipse(cx, ringY, Math.min(w, h) * 0.44, Math.min(w, h) * (viewMode === 'turntable' ? 0.3 : 0.12), 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(cx, ringY, Math.min(w, h) * 0.38, Math.min(w, h) * (viewMode === 'turntable' ? 0.24 : 0.09), 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);

        drawCarStudioView(ctx, car, customization, viewMode, angleRef.current, {
          steerAngle: Math.sin(now * 0.0014) * 0.18,
          wheelSpin: wheelSpinRef.current,
          braking: viewMode === 'rear' && !revving,
          reversing: false,
          nitroActive: revving,
          headlightsOn,
          lightIntensity: 0.26,
          throttleVib: revving ? 0.95 : 0.12,
          speedNorm: revving ? 0.8 : 0,
          timeSec: now * 0.001,
        });

        ctx.restore();
        ctx.restore();
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [car, customization, headlightsOn, revving, autoSpin, viewMode, showFloorRing, scale]);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        if (viewMode === 'turntable') {
          dragRef.current = { active: true, lastX: e.clientX };
        }
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active || viewMode !== 'turntable') return;
        const dx = e.clientX - dragRef.current.lastX;
        dragRef.current.lastX = e.clientX;
        angleRef.current += dx * 0.012;
      }}
      onPointerUp={() => {
        dragRef.current.active = false;
      }}
      onPointerLeave={() => {
        dragRef.current.active = false;
      }}
      className={`w-full h-full ${viewMode === 'turntable' ? 'cursor-grab active:cursor-grabbing' : ''} touch-none ${className}`}
      aria-label={`${viewMode} studio preview of ${car.brand} ${car.name}`}
    />
  );
}
