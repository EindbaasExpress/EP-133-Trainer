import { Chord, Key, Note } from 'tonal';
import { formatSymbol, roleLabel } from './chordNames';

export interface ChordTarget {
  /** tonal symbol, e.g. "Am7". */
  symbol: string;
  /** Display symbol, e.g. "C" for "CM". */
  display: string;
  /** e.g. "A minor seventh". */
  name: string;
  /** Roman numeral in the key, for progressions. */
  roman: string | null;
  root: string;
  rootChroma: number;
  /** Chord tones spelled from the root, e.g. ["A", "C", "E", "G"]. */
  notes: string[];
  /** Pitch classes 0–11 of the chord tones, in chord order. */
  chromas: number[];
  /** Chord-tone label per chroma, e.g. { 9: "R", 0: "b3" }. */
  roles: Record<number, string>;
}

/**
 * Picks MIDI notes for a chord's pitch classes, lowest first, stacked upward
 * in close position from `baseOctaveRoot` (default an octave below middle C).
 * Used to play a chord out loud (synth or MIDI out); `chromas[0]` is the root.
 */
export function voiceChord(chromas: readonly number[], baseOctaveRoot = 48): number[] {
  if (chromas.length === 0) return [];
  const chroma = (c: number) => ((c % 12) + 12) % 12;
  const notes = [baseOctaveRoot + chroma(chromas[0])];
  for (let i = 1; i < chromas.length; i++) {
    let note = notes[0] - (notes[0] % 12) + chroma(chromas[i]);
    while (note <= notes[notes.length - 1]) note += 12;
    notes.push(note);
  }
  return notes;
}

export function chordTarget(symbol: string, roman: string | null = null): ChordTarget {
  const chord = Chord.get(symbol);
  if (chord.empty || !chord.tonic) throw new Error(`Unknown chord ${symbol}`);
  const chromas = chord.notes.map((n) => Note.chroma(n)!);
  const roles: Record<number, string> = {};
  chord.notes.forEach((n, i) => (roles[chromas[i]] = roleLabel(chord.intervals[i])));
  return {
    symbol: chord.symbol,
    display: formatSymbol(chord.symbol),
    name: chord.name || formatSymbol(chord.symbol),
    roman,
    root: chord.tonic,
    rootChroma: Note.chroma(chord.tonic)!,
    notes: chord.notes,
    chromas,
    roles,
  };
}

// ---------- Chord spelling drill ----------

export const DRILL_QUALITIES = [
  { id: 'major', label: 'Major', type: 'major' },
  { id: 'minor', label: 'Minor', type: 'minor' },
  { id: 'dim', label: 'Diminished', type: 'diminished' },
  { id: 'aug', label: 'Augmented', type: 'augmented' },
  { id: 'sus2', label: 'sus2', type: 'suspended second' },
  { id: 'sus4', label: 'sus4', type: 'suspended fourth' },
  { id: '7', label: 'Dominant 7', type: 'dominant seventh' },
  { id: 'maj7', label: 'Major 7', type: 'major seventh' },
  { id: 'm7', label: 'Minor 7', type: 'minor seventh' },
  { id: 'm7b5', label: 'Half-diminished', type: 'half-diminished' },
  { id: 'dim7', label: 'Diminished 7', type: 'diminished seventh' },
] as const;

export type DrillQuality = (typeof DRILL_QUALITIES)[number]['id'];

/** Roots spelled the way they're usually written. */
export const DRILL_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

/** Random chords from the chosen qualities, never the same chord twice in a row. */
export function drillChords(qualities: readonly string[], count: number, random: () => number = Math.random): ChordTarget[] {
  const types = DRILL_QUALITIES.filter((q) => qualities.includes(q.id)).map((q) => q.type);
  if (types.length === 0) return [];
  const result: ChordTarget[] = [];
  while (result.length < count) {
    const root = DRILL_ROOTS[Math.floor(random() * DRILL_ROOTS.length)];
    const type = types[Math.floor(random() * types.length)];
    const target = chordTarget(Chord.getChord(type, root).symbol);
    if (result.at(-1)?.symbol === target.symbol) continue;
    result.push(target);
  }
  return result;
}

// ---------- Progressions in a key ----------

export type KeyMode = 'major' | 'minor';

export const KEY_ROOTS: Record<KeyMode, readonly string[]> = {
  major: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
  minor: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'],
};

export interface ProgressionStep {
  /** Scale degree 1–7. */
  degree: number;
  /** Minor keys: take the chord from harmonic minor (major V, V7). */
  harmonic?: boolean;
  /** Explicit chord types, e.g. dominant sevenths in a blues. */
  type?: { triad: string; seventh: string };
}

export interface Progression {
  id: string;
  name: string;
  mode: KeyMode;
  steps: ProgressionStep[];
}

const d = (...degrees: number[]): ProgressionStep[] => degrees.map((degree) => ({ degree }));
const DOM = { triad: 'major', seventh: 'dominant seventh' };

export const PROGRESSIONS: readonly Progression[] = [
  { id: 'pop', name: 'I–V–vi–IV (pop)', mode: 'major', steps: d(1, 5, 6, 4) },
  { id: 'axis', name: 'vi–IV–I–V', mode: 'major', steps: d(6, 4, 1, 5) },
  { id: 'fifties', name: 'I–vi–IV–V (50s)', mode: 'major', steps: d(1, 6, 4, 5) },
  { id: 'ii-v-i', name: 'ii–V–I (jazz)', mode: 'major', steps: d(2, 5, 1) },
  { id: 'i-iv-v', name: 'I–IV–V–I', mode: 'major', steps: d(1, 4, 5, 1) },
  { id: 'canon', name: 'Canon (I–V–vi–iii–IV–I–IV–V)', mode: 'major', steps: d(1, 5, 6, 3, 4, 1, 4, 5) },
  {
    id: 'blues',
    name: '12-bar blues',
    mode: 'major',
    steps: [1, 1, 1, 1, 4, 4, 1, 1, 5, 4, 1, 5].map((degree) => ({ degree, type: DOM })),
  },
  { id: 'minor-pop', name: 'i–VI–III–VII', mode: 'minor', steps: d(1, 6, 3, 7) },
  {
    id: 'andalusian',
    name: 'i–VII–VI–V (Andalusian)',
    mode: 'minor',
    steps: [{ degree: 1 }, { degree: 7 }, { degree: 6 }, { degree: 5, harmonic: true }],
  },
  {
    id: 'minor-ii-v-i',
    name: 'ii°–V–i (minor jazz)',
    mode: 'minor',
    steps: [{ degree: 2 }, { degree: 5, harmonic: true }, { degree: 1 }],
  },
  {
    id: 'minor-i-iv-v',
    name: 'i–iv–V–i',
    mode: 'minor',
    steps: [{ degree: 1 }, { degree: 4 }, { degree: 5, harmonic: true }, { degree: 1 }],
  },
];

export function findProgression(id: string): Progression {
  return PROGRESSIONS.find((p) => p.id === id) ?? PROGRESSIONS[0];
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const LOWER_TYPES = new Set([
  'minor',
  'minor seventh',
  'half-diminished',
  'diminished',
  'diminished seventh',
  'minor/major seventh',
]);
const ROMAN_SUFFIX: Record<string, string> = {
  diminished: '°',
  augmented: '+',
  'half-diminished': 'ø7',
  'diminished seventh': '°7',
  'major seventh': 'maj7',
  'dominant seventh': '7',
  'minor seventh': '7',
  'minor/major seventh': 'maj7',
};

export function romanNumeral(degree: number, chordType: string): string {
  const base = ROMAN[degree - 1] ?? '?';
  return `${LOWER_TYPES.has(chordType) ? base.toLowerCase() : base}${ROMAN_SUFFIX[chordType] ?? ''}`;
}

export function progressionChords(progression: Progression, tonic: string, sevenths: boolean): ChordTarget[] {
  const major = Key.majorKey(tonic);
  const minor = Key.minorKey(tonic);
  return progression.steps.map((step) => {
    const i = step.degree - 1;
    let symbol: string;
    if (step.type) {
      const scale = progression.mode === 'major' ? major.scale : minor.natural.scale;
      symbol = Chord.getChord(sevenths ? step.type.seventh : step.type.triad, scale[i]).symbol;
    } else if (progression.mode === 'major') {
      symbol = (sevenths ? major.chords : major.triads)[i];
    } else {
      const source = step.harmonic ? minor.harmonic : minor.natural;
      symbol = (sevenths ? source.chords : source.triads)[i];
    }
    return chordTarget(symbol, romanNumeral(step.degree, Chord.get(symbol).type));
  });
}
