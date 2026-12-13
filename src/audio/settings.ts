import type { ClickSound } from './clicks';

export interface MetronomeSettings {
  bpm: number;
  beatsPerBar: number;
  subdivision: number;
  countInBars: number;
  sound: ClickSound;
  volume: number;
  accent: boolean;
  sendClock: boolean;
}

export const DEFAULT_SETTINGS: MetronomeSettings = {
  bpm: 100,
  beatsPerBar: 4,
  subdivision: 1,
  countInBars: 1,
  sound: 'woodblock',
  volume: 0.8,
  accent: true,
  sendClock: false,
};

export const BPM_MIN = 30;
export const BPM_MAX = 300;
export const SUBDIVISIONS = [
  { value: 1, label: 'Quarter notes' },
  { value: 2, label: 'Eighth notes' },
  { value: 3, label: 'Triplets' },
  { value: 4, label: 'Sixteenth notes' },
] as const;
const SOUNDS: readonly ClickSound[] = ['woodblock', 'hat', 'beep'];

function num(value: unknown, fallback: number, min: number, max: number, integer = true): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (value === null || value === undefined || value === '' || !Number.isFinite(n)) return fallback;
  const clamped = Math.min(max, Math.max(min, n));
  return integer ? Math.round(clamped) : clamped;
}

/** Turns anything (e.g. stored JSON) into valid settings. */
export function sanitizeSettings(raw: unknown): MetronomeSettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  return {
    bpm: num(r.bpm, d.bpm, BPM_MIN, BPM_MAX),
    beatsPerBar: num(r.beatsPerBar, d.beatsPerBar, 1, 12),
    subdivision: SUBDIVISIONS.some((s) => s.value === r.subdivision) ? (r.subdivision as number) : d.subdivision,
    countInBars: num(r.countInBars, d.countInBars, 0, 2),
    sound: SOUNDS.includes(r.sound as ClickSound) ? (r.sound as ClickSound) : d.sound,
    volume: num(r.volume, d.volume, 0, 1, false),
    accent: typeof r.accent === 'boolean' ? r.accent : d.accent,
    sendClock: typeof r.sendClock === 'boolean' ? r.sendClock : d.sendClock,
  };
}
