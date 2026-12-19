import { useEffect, useRef } from 'react';
import { drawDetailedCar } from '../engine/carRenderer';
import { CarCustomization, CarDefinition } from '../types/game';

interface CarPreviewCanvasProps {
  car: CarDefinition;
  customization: CarCustomization;
  headlightsOn?: boolean;
  revving?: boolean;
  autoSpin?: boolean;
  scale?: number;
  className?: string;
}

export function CarPreviewCanvas({
  car,
  customization,
  headlightsOn = true,
  revving = false,
  autoSpin = true,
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

    let rafId = 0;
    let last = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w > 0 && h > 0) {
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }

        if (autoSpin && !dragRef.current.active) {
          angleRef.current += dt * 0.38;
        }
        if (revving) {
          wheelSpinRef.current += dt * 16;
        }

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);

        // Turntable floor ring
        const cx = w * 0.5;
        const cy = h * 0.52;
        const ringGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.min(w, h) * 0.44);
        ringGrad.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
        ringGrad.addColorStop(0.65, 'rgba(255, 255, 255, 0.03)');
        ringGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = ringGrad;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.min(w, h) * 0.44, Math.min(w, h) * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.min(w, h) * 0.38, Math.min(w, h) * 0.24, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);
        ctx.rotate(angleRef.current);

        drawDetailedCar(ctx, car, customization, {
          steerAngle: Math.sin(now * 0.0014) * 0.18,
          wheelSpin: wheelSpinRef.current,
          braking: false,
          reversing: false,
          nitroActive: revving,
          headlightsOn,
          lightIntensity: 0.26,
          throttleVib: revving ? 0.95 : 0.15,
          speedNorm: revving ? 0.8 : 0,
          timeSec: now * 0.001,
        });

        ctx.restore();
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [car, customization, headlightsOn, revving, autoSpin, scale]);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={(e) => {
        dragRef.current = { active: true, lastX: e.clientX };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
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
      className={`w-full h-full cursor-grab active:cursor-grabbing touch-none ${className}`}
      aria-label={`Interactive 2D preview of ${car.brand} ${car.name}`}
    />
  );
}
