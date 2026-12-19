import { EngineSoundProfile } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private engineRunning = false;

  private screechSource: AudioBufferSourceNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;

  private nitroSource: AudioBufferSourceNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;
  private nitroGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private masterVol = 0.7;
  private sfxVol = 0.8;
  private musicVol = 0.45;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.masterGain.gain.value = this.masterVol;
      this.sfxGain.gain.value = this.sfxVol;
      this.musicGain.gain.value = this.musicVol;

      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Pre-generate 2 seconds of white noise
      const sampleRate = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setVolumes(master: number, sfx: number, music: number): void {
    this.masterVol = master;
    this.sfxVol = sfx;
    this.musicVol = music;
    if (this.masterGain) this.masterGain.gain.value = master;
    if (this.sfxGain) this.sfxGain.gain.value = sfx;
    if (this.musicGain) this.musicGain.gain.value = music;
  }

  public playUiClick(pitch = 620): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.65, now + 0.045);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playPurchase(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + 0.17);
    });
  }

  public playCountdownBeep(finalGo = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = finalGo ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(finalGo ? 880 : 440, now);
    if (finalGo) {
      osc.frequency.exponentialRampToValueAtTime(1174, now + 0.25);
    }
    gain.gain.setValueAtTime(finalGo ? 0.18 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (finalGo ? 0.35 : 0.18));
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (finalGo ? 0.36 : 0.2));
  }

  public playCollision(intensity = 0.7): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const clamped = Math.min(1, Math.max(0.15, intensity));

    // Low thud
    const osc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115 * clamped + 40, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.16);
    thudGain.gain.setValueAtTime(0.28 * clamped, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(thudGain);
    thudGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);

    // Metallic crunch
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 1.4;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22 * clamped, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.15);
  }

  public playVictory(won: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const freqs = won ? [440, 554.37, 659.25, 880] : [330, 293.66, 246.94];
    freqs.forEach((f, i) => {
      const now = ctx.currentTime + i * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = won ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now);
      osc.stop(now + 0.38);
    });
  }

  public startEngineLoop(profile: EngineSoundProfile): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
    this.stopEngineLoop();

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (profile === 'V8_MUSCLE') {
      osc1.type = 'sawtooth';
      osc2.type = 'square';
    } else if (profile === 'ROTARY') {
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
    } else if (profile === 'V10_EXOTIC' || profile === 'HYPER_TT') {
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
    } else {
      osc1.type = 'triangle';
      osc2.type = 'sawtooth';
    }

    filter.type = 'lowpass';
    filter.frequency.value = 340;
    gain.gain.value = 0.05;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc1.start();
    osc2.start();

    this.engineOsc1 = osc1;
    this.engineOsc2 = osc2;
    this.engineFilter = filter;
    this.engineGain = gain;

    // Tire screech loop
    const screech = ctx.createBufferSource();
    screech.buffer = this.noiseBuffer;
    screech.loop = true;
    const sFilter = ctx.createBiquadFilter();
    sFilter.type = 'bandpass';
    sFilter.frequency.value = 1850;
    sFilter.Q.value = 4.5;
    const sGain = ctx.createGain();
    sGain.gain.value = 0;
    screech.connect(sFilter);
    sFilter.connect(sGain);
    sGain.connect(this.sfxGain);
    screech.start();
    this.screechSource = screech;
    this.screechFilter = sFilter;
    this.screechGain = sGain;

    // Nitro whoosh loop
    const nitro = ctx.createBufferSource();
    nitro.buffer = this.noiseBuffer;
    nitro.loop = true;
    const nFilter = ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.value = 780;
    nFilter.Q.value = 1.2;
    const nGain = ctx.createGain();
    nGain.gain.value = 0;
    nitro.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(this.sfxGain);
    nitro.start();
    this.nitroSource = nitro;
    this.nitroFilter = nFilter;
    this.nitroGain = nGain;

    this.engineRunning = true;
  }

  public updateEngine(
    rpmNorm: number, // 0..1
    profile: EngineSoundProfile,
    driftAmount: number, // 0..1
    nitroActive: boolean,
    throttleActive: boolean
  ): void {
    if (!this.engineRunning || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineGain) {
      return;
    }
    const now = this.ctx.currentTime;
    let baseFreq = 58;
    let topFreq = 210;
    let harmonicRatio = 1.5;

    if (profile === 'V8_MUSCLE') {
      baseFreq = 42;
      topFreq = 155;
      harmonicRatio = 0.5;
    } else if (profile === 'ROTARY') {
      baseFreq = 75;
      topFreq = 310;
      harmonicRatio = 2.0;
    } else if (profile === 'V10_EXOTIC') {
      baseFreq = 68;
      topFreq = 290;
      harmonicRatio = 1.25;
    } else if (profile === 'HYPER_TT') {
      baseFreq = 72;
      topFreq = 325;
      harmonicRatio = 1.5;
    }

    const freq = baseFreq + (topFreq - baseFreq) * Math.min(1, Math.max(0, rpmNorm));
    this.engineOsc1.frequency.setTargetAtTime(freq, now, 0.03);
    this.engineOsc2.frequency.setTargetAtTime(freq * harmonicRatio, now, 0.03);
    this.engineFilter.frequency.setTargetAtTime(280 + rpmNorm * (nitroActive ? 1400 : 950), now, 0.04);
    this.engineGain.gain.setTargetAtTime(throttleActive ? 0.095 : 0.042, now, 0.05);

    if (this.screechGain && this.screechFilter) {
      this.screechGain.gain.setTargetAtTime(Math.min(0.11, driftAmount * 0.11), now, 0.03);
      this.screechFilter.frequency.setTargetAtTime(1600 + driftAmount * 650, now, 0.04);
    }

    if (this.nitroGain && this.nitroFilter) {
      this.nitroGain.gain.setTargetAtTime(nitroActive ? 0.24 : 0, now, 0.025);
      this.nitroFilter.frequency.setTargetAtTime(nitroActive ? 1150 : 400, now, 0.04);
    }
  }

  public playNitroIgnite(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Deep sub-bass afterburner thump
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    oscGain.gain.setValueAtTime(0.24, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(oscGain);
    oscGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);

    // High-pressure turbine whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(450, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.18);
    filter.Q.value = 1.1;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.26, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now);
    noise.stop(now + 0.36);
  }

  public stopEngineLoop(): void {
    this.engineRunning = false;
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.screechSource?.stop();
      this.nitroSource?.stop();
    } catch {
      // ignore if already stopped
    }
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.screechSource = null;
    this.screechFilter = null;
    this.screechGain = null;
    this.nitroSource = null;
    this.nitroFilter = null;
    this.nitroGain = null;
  }

  public playRevPreview(profile: EngineSoundProfile): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = profile === 'I4_TURBO' ? 'triangle' : 'sawtooth';
    const startF = profile === 'V8_MUSCLE' ? 48 : profile === 'ROTARY' ? 88 : 65;
    const peakF = profile === 'V8_MUSCLE' ? 175 : profile === 'ROTARY' ? 320 : 250;

    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(peakF, now + 0.35);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.15, now + 0.85);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 0.35);
    filter.frequency.exponentialRampToValueAtTime(350, now + 0.85);

    gain.gain.setValueAtTime(0.02, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.92);
  }

  public startRaceMusic(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain || this.musicTimer !== null) return;
    const bassNotes = [55, 55, 65.41, 55, 73.42, 65.41, 82.41, 73.42];
    this.musicStep = 0;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.musicVol <= 0.01) return;
      const now = this.ctx.currentTime;
      const note = bassNotes[Math.floor(this.musicStep / 2) % bassNotes.length];
      const isOffbeat = this.musicStep % 2 === 1;

      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(isOffbeat ? note * 2 : note, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isOffbeat ? 520 : 380, now);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.15);

      this.musicStep++;
    }, 155);
  }

  public stopRaceMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
