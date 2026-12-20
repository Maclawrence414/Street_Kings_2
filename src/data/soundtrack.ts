import { GameAudioSection, MusicCategory } from '../types/game';

export interface SoundtrackTrack {
  id: string;
  title: string;
  artist: string;
  category: 'pop' | 'rock';
  subgenre: string;
  bpm: number;
  durationSec: number;
  src: string;
  sections: GameAudioSection[];
  vibe: string;
}

export const SOUNDTRACK_TRACKS: SoundtrackTrack[] = [
  // POP COLLECTION (6 Original Tracks)
  {
    id: 'pop_neon_skyline',
    title: 'Neon Skyline',
    artist: 'STREET KINGS 2 Original',
    category: 'pop',
    subgenre: 'Upbeat Pop',
    bpm: 122,
    durationSec: 31.5,
    src: '/audio/soundtrack/pop_neon_skyline.mp3',
    sections: ['hub', 'showroom'],
    vibe: 'Crisp electric grooves & bright skyline melodies',
  },
  {
    id: 'pop_velvet_chrome',
    title: 'Velvet Chrome',
    artist: 'STREET KINGS 2 Original',
    category: 'pop',
    subgenre: 'Electronic Pop',
    bpm: 118,
    durationSec: 32.5,
    src: '/audio/soundtrack/pop_velvet_chrome.mp3',
    sections: ['showroom', 'garage', 'hub'],
    vibe: 'Stylish electronic shimmer built for luxury metal',
  },
  {
    id: 'pop_midnight_blvd',
    title: 'Midnight Blvd',
    artist: 'STREET KINGS 2 Original',
    category: 'pop',
    subgenre: 'Night-Drive Pop',
    bpm: 114,
    durationSec: 33.7,
    src: '/audio/soundtrack/pop_midnight_blvd.mp3',
    sections: ['hub', 'showroom', 'race'],
    vibe: 'Lush night-drive synths & pulsing midnight bass',
  },
  {
    id: 'pop_pulse_control',
    title: 'Pulse Control',
    artist: 'STREET KINGS 2 Original',
    category: 'pop',
    subgenre: 'Dance-Pop',
    bpm: 128,
    durationSec: 30.0,
    src: '/audio/soundtrack/pop_pulse_control.mp3',
    sections: ['garage', 'championship', 'race'],
    vibe: 'Sidechain dance-pop energy made for rapid laps',
  },
  {
    id: 'pop_starlight_synth',
    title: 'Starlight Synth',
    artist: 'STREET KINGS 2 Original',
    category: 'pop',
    subgenre: 'Synth-Pop',
    bpm: 126,
    durationSec: 30.5,
    src: '/audio/soundtrack/pop_starlight_synth.mp3',
    sections: ['hub', 'career', 'race'],
    vibe: 'Infectious synth-pop hooks with high-speed drive',
  },
  {
    id: 'pop_champagne_apex',
    title: 'Champagne Apex',
    artist: 'STREET KINGS 2 Original',
    category: 'pop',
    subgenre: 'Contemporary Pop',
    bpm: 130,
    durationSec: 29.5,
    src: '/audio/soundtrack/pop_champagne_apex.mp3',
    sections: ['victory', 'career', 'race'],
    vibe: 'Uplifting contemporary anthem for podium finishes',
  },

  // ROCK COLLECTION (6 Original Tracks)
  {
    id: 'rock_redline_riot',
    title: 'Redline Riot',
    artist: 'STREET KINGS 2 Original',
    category: 'rock',
    subgenre: 'Hard Rock',
    bpm: 142,
    durationSec: 27.0,
    src: '/audio/soundtrack/rock_redline_riot.mp3',
    sections: ['rival', 'race'],
    vibe: 'Heavy drop-tuned power riffs & fierce rival intensity',
  },
  {
    id: 'rock_asphalt_static',
    title: 'Asphalt Static',
    artist: 'STREET KINGS 2 Original',
    category: 'rock',
    subgenre: 'Alternative Rock',
    bpm: 136,
    durationSec: 28.2,
    src: '/audio/soundtrack/rock_asphalt_static.mp3',
    sections: ['garage', 'career', 'race'],
    vibe: 'Gritty octave guitars & punchy underground drums',
  },
  {
    id: 'rock_turbo_heartbeat',
    title: 'Turbo Heartbeat',
    artist: 'STREET KINGS 2 Original',
    category: 'rock',
    subgenre: 'Pop Rock',
    bpm: 132,
    durationSec: 29.1,
    src: '/audio/soundtrack/rock_turbo_heartbeat.mp3',
    sections: ['career', 'victory', 'race', 'hub'],
    vibe: 'Anthemic guitar hooks with motivational momentum',
  },
  {
    id: 'rock_volt_breaker',
    title: 'Volt Breaker',
    artist: 'STREET KINGS 2 Original',
    category: 'rock',
    subgenre: 'Electronic Rock',
    bpm: 146,
    durationSec: 26.3,
    src: '/audio/soundtrack/rock_volt_breaker.mp3',
    sections: ['championship', 'rival', 'race'],
    vibe: 'Electrified industrial guitar crunch & breakneck tempo',
  },
  {
    id: 'rock_overdrive_burn',
    title: 'Overdrive Burn',
    artist: 'STREET KINGS 2 Original',
    category: 'rock',
    subgenre: 'Guitar Rock',
    bpm: 152,
    durationSec: 25.3,
    src: '/audio/soundtrack/rock_overdrive_burn.mp3',
    sections: ['rival', 'race'],
    vibe: 'Blistering lead solos & high-octane racing aggression',
  },
  {
    id: 'rock_crown_of_asphalt',
    title: 'Crown of Asphalt',
    artist: 'STREET KINGS 2 Original',
    category: 'rock',
    subgenre: 'Racing Rock',
    bpm: 148,
    durationSec: 25.9,
    src: '/audio/soundtrack/rock_crown_of_asphalt.mp3',
    sections: ['championship', 'victory', 'race'],
    vibe: 'Stadium-sized championship rock & triumphant lead riffs',
  },
];

export const SECTION_LABELS: Record<GameAudioSection, string> = {
  hub: 'Main Hub',
  showroom: 'Showroom',
  garage: 'Garage',
  career: 'Career Mode',
  rival: 'Rival Challenge',
  championship: 'Championship',
  race: 'Active Race',
  victory: 'Victory Screen',
};

export function getTracksByCategory(category: MusicCategory): SoundtrackTrack[] {
  if (category === 'all') return SOUNDTRACK_TRACKS;
  return SOUNDTRACK_TRACKS.filter((t) => t.category === category);
}

export function getTracksForSection(section: GameAudioSection, category: MusicCategory): SoundtrackTrack[] {
  const pool = getTracksByCategory(category);
  const exact = pool.filter((t) => t.sections.includes(section));
  if (exact.length > 0) return exact;

  // Fallback keeping the user's selected genre intact when section naturally leans to the other genre
  if (section === 'rival' || section === 'championship') {
    const highEnergy = pool.filter((t) => t.bpm >= 126);
    if (highEnergy.length > 0) return highEnergy;
  }
  return pool;
}

export function pickDefaultTrackForSection(
  section: GameAudioSection,
  category: MusicCategory,
  shuffle: boolean,
  excludeTrackId?: string
): SoundtrackTrack {
  const candidates = getTracksForSection(section, category);
  const filtered =
    candidates.length > 1 && excludeTrackId ? candidates.filter((t) => t.id !== excludeTrackId) : candidates;
  if (shuffle) {
    return filtered[Math.floor(Math.random() * filtered.length)];
  }
  return filtered[0];
}
