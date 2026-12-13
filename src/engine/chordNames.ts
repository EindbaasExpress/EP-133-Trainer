import { Chord, Interval, Midi, Note } from 'tonal';

export interface ChordName {
  /** Short symbol for display, e.g. "C", "Am7", "C/E". */
  symbol: string;
  /** e.g. "C major, 1st inversion". */
  name: string;
  root: string;
  /** Lowest pitch class. */
  bass: string;
  /** tonal chord type, e.g. "major", "minor seventh". */
  quality: string;
  /** 0 = root position, 1–3 = inversion, -1 = bass is not a chord tone. */
  inversion: number;
  /** Role of each played pitch class relative to the root, e.g. { C: "R", E: "3", G: "5" }. */
  roles: Record<string, string>;
  /** Other valid names for the same notes, e.g. "C6/A" for Am7. */
  alternatives: string[];
}

export interface NoteReading {
  /** Sorted MIDI note numbers. */
  notes: number[];
  /** Note names with octave, e.g. "E3". */
  noteNames: string[];
  /** Distinct pitch classes, lowest note first. */
  pitchClasses: string[];
  chord: ChordName | null;
  /** Interval between the two pitch classes when exactly two are played. */
  interval: string | null;
}

const INVERSIONS = ['root position', '1st inversion', '2nd inversion', '3rd inversion'];

/** Chord types offered as alternative names; tonal also suggests rarer readings such as "Em#5" for C/E. */
const COMMON_QUALITIES = new Set([
  'major',
  'minor',
  'augmented',
  'diminished',
  'fifth',
  'sixth',
  'minor sixth',
  'dominant seventh',
  'major seventh',
  'minor seventh',
  'half-diminished',
  'diminished seventh',
  'minor/major seventh',
  'suspended second',
  'suspended fourth',
  'dominant ninth',
  'major ninth',
  'minor ninth',
  'Madd9',
  'madd9',
]);

/** Sort key for chord-tone labels: R, 2, b3, 3, 4, 5, … */
export function roleRank(label: string): number {
  if (label === 'R') return 1;
  const n = parseInt(label.replace(/[^0-9]/g, ''), 10);
  return Number.isNaN(n) ? 99 : n;
}

const INTERVAL_NAMES = [
  'unison',
  'minor 2nd',
  'major 2nd',
  'minor 3rd',
  'major 3rd',
  'perfect 4th',
  'tritone',
  'perfect 5th',
  'minor 6th',
  'major 6th',
  'minor 7th',
  'major 7th',
];

/** Uses the EP-133 octave convention (note 36 = C2), which matches tonal's. */
export function noteNameOf(midi: number, sharps = true): string {
  return Midi.midiToNoteName(midi, { sharps });
}

export function pitchClassOf(midi: number, sharps = true): string {
  return Midi.midiToNoteName(midi, { sharps, pitchClass: true });
}

/** Display suffix for a tonal chord type: major triads have none. */
function suffixFor(type: string, aliases: string[]): string {
  if (type === 'major') return '';
  return aliases[0] ?? '';
}

/** Short display symbol for a tonal chord symbol, e.g. "CM" → "C", "CM/E" → "C/E". */
export function formatSymbol(symbol: string): string {
  const chord = Chord.get(symbol);
  if (chord.empty || !chord.tonic) return symbol;
  return `${chord.tonic}${suffixFor(chord.type, chord.aliases)}${chord.bass ? `/${chord.bass}` : ''}`;
}

/** Turns an interval such as "3m" or "5A" into a chord-tone label such as "b3" or "#5". */
export function roleLabel(interval: string): string {
  const { num, q } = Interval.get(interval);
  if (num === undefined || Number.isNaN(num)) return '?';
  if (num === 1 || num === 8) return 'R';
  const perfectType = [1, 4, 5, 8, 11, 12].includes(((num - 1) % 7) + 1);
  const accidental =
    q === 'A' ? '#' : q === 'm' ? 'b' : q === 'd' ? (perfectType ? 'b' : 'bb') : q === 'AA' ? '##' : '';
  return `${accidental}${num}`;
}

function describeChord(symbol: string, pitchClasses: string[]): ChordName | null {
  const chord = Chord.get(symbol);
  if (chord.empty || !chord.tonic) return null;
  const base = Chord.getChord(chord.type || chord.aliases[0], chord.tonic);
  const formula = base.empty ? chord : base;
  const bass = pitchClasses[0];
  const slash = Note.chroma(bass) !== Note.chroma(chord.tonic);
  // Match by chroma so enharmonic spellings (A# vs Bb) still count as chord tones.
  const inversion = formula.notes.findIndex((n) => Note.chroma(n) === Note.chroma(bass));

  const roles: Record<string, string> = {};
  for (const pc of pitchClasses) {
    const i = formula.notes.findIndex((n) => Note.chroma(n) === Note.chroma(pc));
    roles[pc] = i >= 0 ? roleLabel(formula.intervals[i]) : roleLabel(Interval.distance(chord.tonic, pc));
  }

  const root = chord.tonic;
  const quality = chord.type || chord.aliases[0] || '';
  const longBase = chord.type ? `${root} ${chord.type}` : `${root}${chord.aliases[0] ?? ''}`;
  const position = inversion >= 0 && inversion < INVERSIONS.length ? INVERSIONS[inversion] : null;
  return {
    symbol: `${root}${suffixFor(chord.type, chord.aliases)}${slash ? `/${bass}` : ''}`,
    name: inversion === 0 ? longBase : position ? `${longBase}, ${position}` : `${longBase} over ${bass}`,
    root,
    bass,
    quality,
    inversion,
    roles,
    alternatives: [],
  };
}

/**
 * Names a set of MIDI notes. The lowest note decides the bass, so inversions
 * and slash chords are reported (e.g. E3 G3 C4 → "C/E", 1st inversion).
 */
export function describeNotes(notes: readonly number[], options: { sharps?: boolean } = {}): NoteReading {
  const sharps = options.sharps ?? true;
  const sorted = [...new Set(notes)].sort((a, b) => a - b);
  const pitchClasses: string[] = [];
  for (const n of sorted) {
    const pc = pitchClassOf(n, sharps);
    if (!pitchClasses.includes(pc)) pitchClasses.push(pc);
  }

  let interval: string | null = null;
  if (pitchClasses.length === 2) {
    const [low, high] = sorted.filter((n, i) => i === 0 || pitchClassOf(n, sharps) !== pitchClasses[0]);
    interval = INTERVAL_NAMES[(high - low) % 12];
  }

  let chord: ChordName | null = null;
  if (pitchClasses.length >= 2) {
    const [best, ...rest] = Chord.detect(pitchClasses);
    if (best) {
      chord = describeChord(best, pitchClasses);
      if (chord) {
        chord.alternatives = rest
          .map((s) => describeChord(s, pitchClasses))
          .filter((c): c is ChordName => !!c && COMMON_QUALITIES.has(c.quality) && c.symbol !== chord!.symbol)
          .map((c) => c.symbol)
          .slice(0, 3);
      }
    }
  }

  return { notes: sorted, noteNames: sorted.map((n) => noteNameOf(n, sharps)), pitchClasses, chord, interval };
}
