import type { ChordTarget } from './chordTheory';

export type MatchStatus = 'correct' | 'partial' | 'wrong';

export interface MatchResult {
  status: MatchStatus;
  /** Chord tones not played, spelled as in the target. */
  missing: string[];
  /** Played MIDI notes that aren't chord tones (one per pitch class). */
  extra: number[];
  /** All chord tones played, but root position was required and the bass isn't the root. */
  wrongBass: boolean;
}

/**
 * Compares played notes with a target chord by pitch class, so any octave and
 * voicing counts. Playing only chord tones but not all of them is "partial"
 * (the player may still be adding notes); any non-chord tone is "wrong".
 */
export function matchChord(target: ChordTarget, notes: readonly number[], rootPosition = false): MatchResult {
  const sorted = [...notes].sort((a, b) => a - b);
  const played = new Set(sorted.map((n) => n % 12));
  const wanted = new Set(target.chromas);
  const missing = target.notes.filter((_, i) => !played.has(target.chromas[i]));
  const extra: number[] = [];
  const seen = new Set<number>();
  for (const n of sorted) {
    const c = n % 12;
    if (!wanted.has(c) && !seen.has(c)) {
      seen.add(c);
      extra.push(n);
    }
  }
  if (extra.length) return { status: 'wrong', missing, extra, wrongBass: false };
  if (missing.length) return { status: 'partial', missing, extra, wrongBass: false };
  if (rootPosition && sorted.length && sorted[0] % 12 !== target.rootChroma) {
    return { status: 'wrong', missing, extra, wrongBass: true };
  }
  return { status: 'correct', missing, extra, wrongBass: false };
}
