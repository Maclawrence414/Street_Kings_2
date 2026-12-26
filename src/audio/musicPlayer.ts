import {
  getTracksByCategory,
  getTracksForSection,
  pickDefaultTrackForSection,
  SOUNDTRACK_TRACKS,
  SoundtrackTrack,
} from '../data/soundtrack';
import { GameAudioSection, GameSettings, MusicCategory, MusicRepeatMode } from '../types/game';

export interface MusicPlayerSnapshot {
  currentTrack: SoundtrackTrack;
  isPlaying: boolean;
  isPausedByUser: boolean;
  waitingForGesture: boolean;
  currentTimeSec: number;
  durationSec: number;
  progressPct: number;
  section: GameAudioSection;
  enabled: boolean;
  category: MusicCategory;
  shuffle: boolean;
  repeat: MusicRepeatMode;
  masterVolume: number;
  musicVolume: number;
  effectiveVolume: number;
}

type Listener = () => void;

class MusicPlayer {
  private decks: [HTMLAudioElement, HTMLAudioElement] | null = null;
  private activeDeckIdx: 0 | 1 = 0;
  private fadeTimer: number | null = null;
  private bootstrapped = false;

  private currentTrack: SoundtrackTrack = SOUNDTRACK_TRACKS[0];
  private section: GameAudioSection = 'hub';
  private enabled = true;
  private category: MusicCategory = 'all';
  private shuffle = false;
  private repeat: MusicRepeatMode = 'all';
  private masterVolume = 0.7;
  private musicVolume = 0.55;

  private isPlaying = false;
  private isPausedByUser = false;
  private waitingForGesture = false;
  private pendingTrackId: string | null = null;
  private manualOverrideTrackId: string | null = null;
  private currentTimeSec = 0;
  private durationSec = SOUNDTRACK_TRACKS[0].durationSec;
  private historyStack: string[] = [];

  private listeners = new Set<Listener>();
  private cachedSnapshot: MusicPlayerSnapshot | null = null;
  private gestureBound = false;

  private ensureDecks(): [HTMLAudioElement, HTMLAudioElement] | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.decks) {
      const a = new Audio();
      const b = new Audio();
      a.preload = 'none';
      b.preload = 'none';
      a.crossOrigin = 'anonymous';
      b.crossOrigin = 'anonymous';

      const attachEvents = (deck: HTMLAudioElement, idx: 0 | 1) => {
        deck.addEventListener('ended', () => {
          if (this.activeDeckIdx === idx) {
            this.handleTrackEnded();
          }
        });
        deck.addEventListener('loadedmetadata', () => {
          if (this.activeDeckIdx === idx && Number.isFinite(deck.duration) && deck.duration > 0) {
            this.durationSec = deck.duration;
            this.emit();
          }
        });
        deck.addEventListener('timeupdate', () => {
          if (this.activeDeckIdx === idx) {
            this.currentTimeSec = deck.currentTime || 0;
            if (Number.isFinite(deck.duration) && deck.duration > 0) {
              this.durationSec = deck.duration;
            }
            this.emit();
          }
        });
      };

      attachEvents(a, 0);
      attachEvents(b, 1);
      this.decks = [a, b];
      this.bindUnlockGesture();
    }
    return this.decks;
  }

  private bindUnlockGesture(): void {
    if (this.gestureBound || typeof window === 'undefined') return;
    this.gestureBound = true;
    const unlock = () => {
      if (this.waitingForGesture && this.enabled && !this.isPausedByUser) {
        this.waitingForGesture = false;
        void this.startTrackInternal(this.currentTrack, 400);
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private getTargetVolume(): number {
    if (!this.enabled) return 0;
    return Math.max(0, Math.min(1, this.masterVolume * this.musicVolume));
  }

  private emit(): void {
    this.cachedSnapshot = null;
    for (const listener of this.listeners) {
      listener();
    }
  }

  public subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): MusicPlayerSnapshot => {
    if (this.cachedSnapshot) return this.cachedSnapshot;
    const dur = Math.max(0.1, this.durationSec || this.currentTrack.durationSec);
    const cur = Math.min(dur, Math.max(0, this.currentTimeSec));
    this.cachedSnapshot = {
      currentTrack: this.currentTrack,
      isPlaying: this.isPlaying,
      isPausedByUser: this.isPausedByUser,
      waitingForGesture: this.waitingForGesture,
      currentTimeSec: cur,
      durationSec: dur,
      progressPct: Math.min(100, Math.max(0, (cur / dur) * 100)),
      section: this.section,
      enabled: this.enabled,
      category: this.category,
      shuffle: this.shuffle,
      repeat: this.repeat,
      masterVolume: this.masterVolume,
      musicVolume: this.musicVolume,
      effectiveVolume: this.getTargetVolume(),
    };
    return this.cachedSnapshot;
  };

  public bootstrap(settings: GameSettings, initialSection: GameAudioSection = 'hub'): void {
    this.syncFromSettings(settings);
    this.section = initialSection;
    if (this.bootstrapped) return;
    this.bootstrapped = true;
    const track = pickDefaultTrackForSection(initialSection, settings.musicCategory, settings.musicShuffle);
    this.currentTrack = track;
    this.durationSec = track.durationSec;
    if (settings.musicEnabled && !this.isPausedByUser) {
      void this.startTrackInternal(track, 500);
    } else {
      this.emit();
    }
  }

  public syncFromSettings(settings: GameSettings): void {
    const prevEnabled = this.enabled;
    const prevCategory = this.category;

    this.masterVolume = settings.masterVolume;
    this.musicVolume = settings.musicVolume;
    this.enabled = settings.musicEnabled;
    this.category = settings.musicCategory;
    this.shuffle = settings.musicShuffle;
    this.repeat = settings.musicRepeat;

    if (this.decks && !this.fadeTimer) {
      this.decks[this.activeDeckIdx].volume = this.getTargetVolume();
    }

    if (prevEnabled && !this.enabled) {
      this.stopAllDecks(250);
    } else if (!prevEnabled && this.enabled && !this.isPausedByUser) {
      this.manualOverrideTrackId = null;
      const track = pickDefaultTrackForSection(this.section, this.category, this.shuffle);
      void this.startTrackInternal(track, 650);
    } else if (prevCategory !== this.category && this.category !== 'all' && this.currentTrack.category !== this.category) {
      this.manualOverrideTrackId = null;
      const track = pickDefaultTrackForSection(this.section, this.category, this.shuffle);
      if (this.enabled && !this.isPausedByUser) {
        void this.startTrackInternal(track, 750);
      } else {
        this.currentTrack = track;
        this.currentTimeSec = 0;
        this.durationSec = track.durationSec;
      }
    }

    this.emit();
  }

  public setVolumes(master: number, music: number): void {
    this.masterVolume = master;
    this.musicVolume = music;
    if (this.decks && !this.fadeTimer) {
      this.decks[this.activeDeckIdx].volume = this.getTargetVolume();
    }
    this.emit();
  }

  public setSection(nextSection: GameAudioSection, forceTransition = false): void {
    if (this.section === nextSection && !forceTransition) return;
    this.section = nextSection;

    // Reset manual pin when entering race, rival, championship, or victory so section theme matches action
    const highPrioritySection =
      nextSection === 'race' ||
      nextSection === 'rival' ||
      nextSection === 'championship' ||
      nextSection === 'victory';

    if (highPrioritySection) {
      this.manualOverrideTrackId = null;
    }

    if (this.manualOverrideTrackId) {
      this.emit();
      return;
    }

    const candidates = getTracksForSection(nextSection, this.category);
    const currentFits = candidates.some((t) => t.id === this.currentTrack.id);

    if (!currentFits || highPrioritySection || forceTransition) {
      const nextTrack = pickDefaultTrackForSection(
        nextSection,
        this.category,
        this.shuffle,
        highPrioritySection && candidates.length > 1 ? this.currentTrack.id : undefined
      );
      if (this.enabled && !this.isPausedByUser) {
        const fadeMs = nextSection === 'race' || nextSection === 'victory' ? 650 : 900;
        void this.startTrackInternal(nextTrack, fadeMs);
      } else {
        this.currentTrack = nextTrack;
        this.currentTimeSec = 0;
        this.durationSec = nextTrack.durationSec;
        this.emit();
      }
    } else {
      this.emit();
    }
  }

  public play(): void {
    this.isPausedByUser = false;
    this.enabled = true;
    const decks = this.ensureDecks();
    if (!decks) return;

    const active = decks[this.activeDeckIdx];
    if (active.src && active.src.endsWith(this.currentTrack.src) && active.paused && this.currentTimeSec > 0) {
      active.volume = this.getTargetVolume();
      active
        .play()
        .then(() => {
          this.isPlaying = true;
          this.waitingForGesture = false;
          this.emit();
        })
        .catch(() => {
          this.waitingForGesture = true;
          this.isPlaying = false;
          this.emit();
        });
    } else {
      void this.startTrackInternal(this.currentTrack, 450);
    }
  }

  public pause(): void {
    this.isPausedByUser = true;
    this.waitingForGesture = false;
    this.stopAllDecks(220);
    this.emit();
  }

  public togglePlay(): void {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  public selectTrack(track: SoundtrackTrack, userInitiated = true): void {
    if (userInitiated) {
      this.manualOverrideTrackId = track.id;
      this.isPausedByUser = false;
      this.enabled = true;
    }
    void this.startTrackInternal(track, 650);
  }

  public nextTrack(userInitiated = true): void {
    if (userInitiated) {
      this.isPausedByUser = false;
      this.enabled = true;
    }
    const pool = this.getActivePlaylistPool();
    if (pool.length === 0) return;

    let next: SoundtrackTrack;
    if (this.shuffle && pool.length > 1) {
      const others = pool.filter((t) => t.id !== this.currentTrack.id);
      next = others[Math.floor(Math.random() * others.length)];
    } else {
      const idx = pool.findIndex((t) => t.id === this.currentTrack.id);
      next = pool[(idx + 1) % pool.length];
    }

    if (userInitiated) {
      this.manualOverrideTrackId = next.id;
    }
    void this.startTrackInternal(next, 600);
  }

  public previousTrack(): void {
    this.isPausedByUser = false;
    this.enabled = true;
    const decks = this.ensureDecks();
    if (decks && decks[this.activeDeckIdx].currentTime > 3) {
      this.seekTo(0);
      return;
    }

    const prevId = this.historyStack.pop();
    const prevFromHistory = prevId ? SOUNDTRACK_TRACKS.find((t) => t.id === prevId) : undefined;
    if (prevFromHistory && (this.category === 'all' || prevFromHistory.category === this.category)) {
      this.manualOverrideTrackId = prevFromHistory.id;
      void this.startTrackInternal(prevFromHistory, 550, false);
      return;
    }

    const pool = this.getActivePlaylistPool();
    if (pool.length === 0) return;
    const idx = pool.findIndex((t) => t.id === this.currentTrack.id);
    const prev = pool[(idx - 1 + pool.length) % pool.length];
    this.manualOverrideTrackId = prev.id;
    void this.startTrackInternal(prev, 550, false);
  }

  public seekTo(seconds: number): void {
    const decks = this.ensureDecks();
    if (!decks) return;
    const active = decks[this.activeDeckIdx];
    const maxDur = Number.isFinite(active.duration) && active.duration > 0 ? active.duration : this.durationSec;
    const clamped = Math.max(0, Math.min(maxDur - 0.1, seconds));
    if (active.readyState >= 1) {
      active.currentTime = clamped;
    }
    this.currentTimeSec = clamped;
    this.emit();
  }

  public getActivePlaylistPool(): SoundtrackTrack[] {
    const byCat = getTracksByCategory(this.category);
    if (this.manualOverrideTrackId) return byCat;
    return byCat;
  }

  private handleTrackEnded(): void {
    if (!this.enabled || this.isPausedByUser) return;
    if (this.repeat === 'one') {
      const decks = this.decks;
      if (decks) {
        const active = decks[this.activeDeckIdx];
        active.currentTime = 0;
        void active.play().catch(() => {});
      }
      return;
    }

    if (this.repeat === 'off') {
      const pool = this.getActivePlaylistPool();
      const idx = pool.findIndex((t) => t.id === this.currentTrack.id);
      if (idx === -1 || idx >= pool.length - 1) {
        this.isPlaying = false;
        this.currentTimeSec = 0;
        this.emit();
        return;
      }
    }

    this.nextTrack(false);
  }

  private clearFade(): void {
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private stopAllDecks(fadeMs = 200): void {
    const decks = this.decks;
    if (!decks) {
      this.isPlaying = false;
      this.emit();
      return;
    }
    this.clearFade();
    const startVols = [decks[0].volume, decks[1].volume];
    if (fadeMs <= 20 || (startVols[0] <= 0.005 && startVols[1] <= 0.005)) {
      decks.forEach((d) => {
        d.pause();
        d.volume = 0;
      });
      this.isPlaying = false;
      this.emit();
      return;
    }

    const start = performance.now();
    this.fadeTimer = window.setInterval(() => {
      const p = Math.min(1, (performance.now() - start) / fadeMs);
      decks[0].volume = startVols[0] * (1 - p);
      decks[1].volume = startVols[1] * (1 - p);
      if (p >= 1) {
        this.clearFade();
        decks[0].pause();
        decks[1].pause();
        decks[0].volume = 0;
        decks[1].volume = 0;
        this.isPlaying = false;
        this.emit();
      }
    }, 25);
  }

  private async startTrackInternal(
    track: SoundtrackTrack,
    crossfadeMs = 750,
    pushHistory = true
  ): Promise<void> {
    const decks = this.ensureDecks();
    if (!decks) return;

    const currentDeck = decks[this.activeDeckIdx];
    const alreadyPlayingSame =
      this.currentTrack.id === track.id &&
      ((this.isPlaying && !currentDeck.paused && currentDeck.src.endsWith(track.src)) ||
        this.pendingTrackId === track.id);

    if (alreadyPlayingSame) {
      return;
    }

    if (pushHistory && this.currentTrack.id !== track.id) {
      this.historyStack.push(this.currentTrack.id);
      if (this.historyStack.length > 20) this.historyStack.shift();
    }

    this.clearFade();
    this.pendingTrackId = track.id;

    const outgoingIdx = this.activeDeckIdx;
    const incomingIdx: 0 | 1 = outgoingIdx === 0 ? 1 : 0;
    const outgoing = decks[outgoingIdx];
    const incoming = decks[incomingIdx];

    this.activeDeckIdx = incomingIdx;
    this.currentTrack = track;
    this.currentTimeSec = 0;
    this.durationSec = track.durationSec;

    // Immediately silence any leftover state on incoming and prepare new source
    incoming.pause();
    incoming.src = track.src;
    incoming.currentTime = 0;
    incoming.volume = 0;

    const targetVol = this.getTargetVolume();

    try {
      await incoming.play();
      if (this.pendingTrackId !== track.id) {
        incoming.pause();
        return;
      }
      this.pendingTrackId = null;
      this.isPlaying = true;
      this.waitingForGesture = false;
      this.emit();
    } catch {
      if (this.pendingTrackId === track.id) {
        this.pendingTrackId = null;
      }
      // Browser autoplay blocked until user gesture; keep track queued without leaving old track overlapping
      outgoing.pause();
      outgoing.volume = 0;
      this.isPlaying = false;
      this.waitingForGesture = true;
      this.emit();
      return;
    }

    const outgoingStartVol = outgoing.paused ? 0 : outgoing.volume;
    const fadeStart = performance.now();
    const duration = Math.max(80, crossfadeMs);

    this.fadeTimer = window.setInterval(() => {
      const t = Math.min(1, (performance.now() - fadeStart) / duration);
      // Equal-power-like smooth curve
      const inGain = Math.sin(t * Math.PI * 0.5);
      const outGain = Math.cos(t * Math.PI * 0.5);
      incoming.volume = Math.min(1, targetVol * inGain);
      if (!outgoing.paused) {
        outgoing.volume = Math.max(0, outgoingStartVol * outGain);
      }
      if (t >= 1) {
        this.clearFade();
        incoming.volume = this.getTargetVolume();
        outgoing.pause();
        outgoing.currentTime = 0;
        outgoing.volume = 0;
      }
    }, 25);
  }
}

export const musicPlayer = new MusicPlayer();
