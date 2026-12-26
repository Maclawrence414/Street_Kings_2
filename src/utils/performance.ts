import { GraphicsQuality } from '../types/game';
import { detectDevice, DeviceInfo } from './deviceDetection';

export type ResolvedGraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';

export interface GraphicsPresetConfig {
  preset: ResolvedGraphicsPreset;
  maxDpr: number;
  minDprScale: number;
  particleMultiplier: number;
  maxParticles: number;
  maxSkids: number;
  rainStreaks: number;
  speedLinesMax: number;
  sceneryMargin: number;
  drawGlowSprites: boolean;
  drawPedestrians: boolean;
  drawElevatedTrains: boolean;
  drawEnvironmentWaves: boolean;
  drawTrafficHeadlights: boolean;
  hudUpdateIntervalSec: number;
  mpFirestoreSyncIntervalMs: number;
  defaultFpsCap: number; // 0 = uncapped native refresh rate
  roadTileCacheLimit: number;
  roadTileResolution: number;
  label: string;
  description: string;
}

export const GRAPHICS_PRESET_CONFIGS: Record<ResolvedGraphicsPreset, GraphicsPresetConfig> = {
  low: {
    preset: 'low',
    maxDpr: 0.9,
    minDprScale: 0.65,
    particleMultiplier: 0.25,
    maxParticles: 40,
    maxSkids: 140,
    rainStreaks: 16,
    speedLinesMax: 12,
    sceneryMargin: 120,
    drawGlowSprites: false,
    drawPedestrians: false,
    drawElevatedTrains: true,
    drawEnvironmentWaves: false,
    drawTrafficHeadlights: false,
    hudUpdateIntervalSec: 0.085, // ~12 Hz HUD churn
    mpFirestoreSyncIntervalMs: 260,
    defaultFpsCap: 30,
    roadTileCacheLimit: 10,
    roadTileResolution: 512,
    label: 'Low',
    description: 'Battery saver & max smoothness for older phones.',
  },
  medium: {
    preset: 'medium',
    maxDpr: 1.15,
    minDprScale: 0.75,
    particleMultiplier: 0.6,
    maxParticles: 95,
    maxSkids: 260,
    rainStreaks: 26,
    speedLinesMax: 18,
    sceneryMargin: 200,
    drawGlowSprites: true,
    drawPedestrians: true,
    drawElevatedTrains: true,
    drawEnvironmentWaves: true,
    drawTrafficHeadlights: true,
    hudUpdateIntervalSec: 0.065, // ~15 Hz
    mpFirestoreSyncIntervalMs: 220,
    defaultFpsCap: 60,
    roadTileCacheLimit: 14,
    roadTileResolution: 768,
    label: 'Medium',
    description: 'Balanced visuals and cool operation on mobile.',
  },
  high: {
    preset: 'high',
    maxDpr: 1.5,
    minDprScale: 0.85,
    particleMultiplier: 1.0,
    maxParticles: 180,
    maxSkids: 380,
    rainStreaks: 38,
    speedLinesMax: 28,
    sceneryMargin: 260,
    drawGlowSprites: true,
    drawPedestrians: true,
    drawElevatedTrains: true,
    drawEnvironmentWaves: true,
    drawTrafficHeadlights: true,
    hudUpdateIntervalSec: 0.055, // ~18 Hz
    mpFirestoreSyncIntervalMs: 200,
    defaultFpsCap: 60,
    roadTileCacheLimit: 20,
    roadTileResolution: 1024,
    label: 'High',
    description: 'Sharp lighting, effects, and fluid 60 FPS.',
  },
  ultra: {
    preset: 'ultra',
    maxDpr: 2.0,
    minDprScale: 1.0,
    particleMultiplier: 1.35,
    maxParticles: 280,
    maxSkids: 520,
    rainStreaks: 56,
    speedLinesMax: 38,
    sceneryMargin: 320,
    drawGlowSprites: true,
    drawPedestrians: true,
    drawElevatedTrains: true,
    drawEnvironmentWaves: true,
    drawTrafficHeadlights: true,
    hudUpdateIntervalSec: 0.045, // ~22 Hz
    mpFirestoreSyncIntervalMs: 180,
    defaultFpsCap: 0, // uncapped native refresh rate (120/144Hz+)
    roadTileCacheLimit: 28,
    roadTileResolution: 1024,
    label: 'Ultra',
    description: 'Maximum resolution, particles & uncapped FPS for PCs.',
  },
};

export interface HardwareCapabilities {
  device: DeviceInfo;
  cores: number;
  memoryGb: number;
  devicePixelRatio: number;
  recommendedPreset: ResolvedGraphicsPreset;
}

let cachedCapabilities: HardwareCapabilities | null = null;

export function detectHardwareCapabilities(): HardwareCapabilities {
  if (cachedCapabilities) return cachedCapabilities;

  const device = detectDevice();
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const cores = typeof nav?.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : 4;
  const memoryGb = typeof nav?.deviceMemory === 'number' && nav.deviceMemory > 0 ? nav.deviceMemory : device.isMobile ? 4 : 8;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

  let recommendedPreset: ResolvedGraphicsPreset = 'high';
  if (device.isMobile) {
    if (cores <= 4 || memoryGb <= 3) {
      recommendedPreset = 'low';
    } else {
      recommendedPreset = 'medium';
    }
  } else if (device.isTablet) {
    recommendedPreset = cores >= 6 && memoryGb >= 6 ? 'high' : 'medium';
  } else {
    // Desktop / Laptop
    if (cores >= 8 && memoryGb >= 8) {
      recommendedPreset = 'ultra';
    } else if (cores >= 4 && memoryGb >= 4) {
      recommendedPreset = 'high';
    } else {
      recommendedPreset = 'medium';
    }
  }

  cachedCapabilities = {
    device,
    cores,
    memoryGb,
    devicePixelRatio: dpr,
    recommendedPreset,
  };
  return cachedCapabilities;
}

export function resolveGraphicsPreset(quality?: GraphicsQuality): ResolvedGraphicsPreset {
  if (quality === 'low' || quality === 'medium' || quality === 'high' || quality === 'ultra') {
    return quality;
  }
  return detectHardwareCapabilities().recommendedPreset;
}

export function getGraphicsConfig(quality?: GraphicsQuality): GraphicsPresetConfig {
  return GRAPHICS_PRESET_CONFIGS[resolveGraphicsPreset(quality)];
}

export interface PerfSnapshot {
  fps: number;
  avgFps: number;
  lowFps: number;
  frameMs: number;
  renderScale: number;
  preset: ResolvedGraphicsPreset;
}

/**
 * Allocation-free rolling frame-time monitor with gentle dynamic resolution scaling
 * when running on 'auto' graphics quality so frames stay silky under heavy load.
 */
export class FramePerfMonitor {
  private readonly samples = new Float32Array(60);
  private sampleIndex = 0;
  private sampleCount = 0;
  private accumSec = 0;
  private slowTimerSec = 0;
  private fastTimerSec = 0;
  public fps = 60;
  public avgFps = 60;
  public lowFps = 60;
  public frameMs = 16.6;
  public dynamicScale = 1.0;

  public reset(): void {
    this.sampleIndex = 0;
    this.sampleCount = 0;
    this.accumSec = 0;
    this.slowTimerSec = 0;
    this.fastTimerSec = 0;
    this.dynamicScale = 1.0;
  }

  public recordFrame(rawDtMs: number, autoScaleEnabled: boolean, minDprScale: number): PerfSnapshot | null {
    const clamped = Math.max(1, Math.min(250, rawDtMs));
    this.samples[this.sampleIndex] = clamped;
    this.sampleIndex = (this.sampleIndex + 1) % this.samples.length;
    if (this.sampleCount < this.samples.length) this.sampleCount += 1;

    this.accumSec += clamped * 0.001;
    if (this.accumSec < 0.35) return null;
    const elapsed = this.accumSec;
    this.accumSec = 0;

    let sum = 0;
    let worst = 0;
    for (let i = 0; i < this.sampleCount; i++) {
      const v = this.samples[i];
      sum += v;
      if (v > worst) worst = v;
    }
    const meanMs = sum / Math.max(1, this.sampleCount);
    this.frameMs = Math.round(meanMs * 10) / 10;
    this.fps = Math.min(240, Math.round(1000 / Math.max(4, clamped)));
    this.avgFps = Math.min(240, Math.round(1000 / Math.max(4, meanMs)));
    this.lowFps = Math.min(this.avgFps, Math.round(1000 / Math.max(4, worst)));

    if (autoScaleEnabled) {
      if (this.avgFps < 46) {
        this.slowTimerSec += elapsed;
        this.fastTimerSec = 0;
        if (this.slowTimerSec >= 1.6 && this.dynamicScale > minDprScale) {
          this.dynamicScale = Math.max(minDprScale, Math.round((this.dynamicScale - 0.1) * 100) / 100);
          this.slowTimerSec = 0;
        }
      } else if (this.avgFps >= 57) {
        this.fastTimerSec += elapsed;
        this.slowTimerSec = 0;
        if (this.fastTimerSec >= 3.5 && this.dynamicScale < 1.0) {
          this.dynamicScale = Math.min(1.0, Math.round((this.dynamicScale + 0.05) * 100) / 100);
          this.fastTimerSec = 0;
        }
      } else {
        this.slowTimerSec = 0;
        this.fastTimerSec = 0;
      }
    } else {
      this.dynamicScale = 1.0;
    }

    return {
      fps: this.fps,
      avgFps: this.avgFps,
      lowFps: this.lowFps,
      frameMs: this.frameMs,
      renderScale: this.dynamicScale,
      preset: 'high',
    };
  }
}
