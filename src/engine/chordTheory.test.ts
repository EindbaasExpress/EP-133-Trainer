import { describe, expect, it } from 'vitest';
import { matchChord } from './chordMatch';
import {
  chordTarget,
  drillChords,
  findProgression,
  progressionChords,
  PROGRESSIONS,
  romanNumeral,
  voiceChord,
} from './chordTheory';
import { computeKeysLayout, padsForChromas, unreachableChromas } from './keysLayout';

const symbols = (id: string, tonic: string, sevenths = false) =>
  progressionChords(findProgression(id), tonic, sevenths).map((c) => `${c.roman}:${c.display}`);

describe('chordTarget', () => {
  it('describes a chord', () => {
    expect(chordTarget('Am7')).toMatchObject({
      display: 'Am7',
      name: 'A minor seventh',
      root: 'A',
      rootChroma: 9,
      notes: ['A', 'C', 'E', 'G'],
      chromas: [9, 0, 4, 7],
      roles: { 9: 'R', 0: 'b3', 4: '5', 7: 'b7' },
    });
    expect(chordTarget('CM').display).toBe('C');
  });
});

describe('progressions', () => {
  it('builds diatonic triads and sevenths with roman numerals', () => {
    expect(symbols('pop', 'C')).toEqual(['I:C', 'V:G', 'vi:Am', 'IV:F']);
    expect(symbols('ii-v-i', 'F', true)).toEqual(['ii7:Gm7', 'V7:C7', 'Imaj7:Fmaj7']);
    expect(symbols('canon', 'D')).toEqual(['I:D', 'V:A', 'vi:Bm', 'iii:F#m', 'IV:G', 'I:D', 'IV:G', 'V:A']);
  });

  it('uses the harmonic-minor V in minor keys', () => {
    expect(symbols('andalusian', 'A')).toEqual(['i:Am', 'VII:G', 'VI:F', 'V:E']);
    expect(symbols('minor-ii-v-i', 'C', true)).toEqual(['iiø7:Dm7b5', 'V7:G7', 'i7:Cm7']);
  });

  it('builds a blues with dominant sevenths', () => {
    const blues = symbols('blues', 'E', true);
    expect(blues).toHaveLength(12);
    expect(new Set(blues)).toEqual(new Set(['I7:E7', 'IV7:A7', 'V7:B7']));
    expect(new Set(symbols('blues', 'E'))).toEqual(new Set(['I:E', 'IV:A', 'V:B']));
  });

  it('builds every progression in every key without errors', () => {
    for (const p of PROGRESSIONS) {
      for (const tonic of ['C', 'F#', 'Bb', 'G#']) {
        for (const sevenths of [false, true]) {
          const chords = progressionChords(p, tonic, sevenths);
          expect(chords).toHaveLength(p.steps.length);
        }
      }
    }
  });

  it('formats roman numerals by quality', () => {
    expect(romanNumeral(7, 'diminished')).toBe('vii°');
    expect(romanNumeral(3, 'augmented')).toBe('III+');
    expect(romanNumeral(7, 'diminished seventh')).toBe('vii°7');
  });
});

describe('drillChords', () => {
  it('draws from the chosen qualities without immediate repeats', () => {
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const chords = drillChords(['minor', 'm7'], 40, random);
    expect(chords).toHaveLength(40);
    expect(chords.every((c) => /^[A-G][b#]?m7?$/.test(c.display))).toBe(true);
    expect(chords.every((c, i) => i === 0 || c.symbol !== chords[i - 1].symbol)).toBe(true);
    expect(drillChords([], 5)).toEqual([]);
  });
});

describe('matchChord', () => {
  const am7 = chordTarget('Am7');

  it('accepts any voicing and octave', () => {
    expect(matchChord(am7, [57, 60, 64, 67]).status).toBe('correct');
    expect(matchChord(am7, [48, 55, 64, 69, 81]).status).toBe('correct');
  });

  it('reports missing and extra notes', () => {
    expect(matchChord(am7, [57, 60, 64])).toMatchObject({ status: 'partial', missing: ['G'] });
    expect(matchChord(am7, [57, 60, 64, 65, 67])).toMatchObject({ status: 'wrong', extra: [65] });
  });

  it('can require root position', () => {
    expect(matchChord(am7, [48, 57, 64, 67], true)).toMatchObject({ status: 'wrong', wrongBass: true });
    expect(matchChord(am7, [45, 60, 64, 67], true).status).toBe('correct');
  });
});

describe('voiceChord', () => {
  it('stacks chord tones upward in close position from the root', () => {
    expect(voiceChord(chordTarget('C').chromas)).toEqual([48, 52, 55]); // C3 E3 G3
    expect(voiceChord(chordTarget('Am7').chromas)).toEqual([57, 60, 64, 67]); // A3 C4 E4 G4
  });

  it('returns an empty array for no chromas', () => {
    expect(voiceChord([])).toEqual([]);
  });
});

describe('keys layout', () => {
  // Pad "." is root−3 and pad "1" is the root (index 3), measured on real EP-133
  // hardware in chromatic mode: see `ROOT_PAD_OFFSET` in keysLayout.ts.
  it('lays out a chromatic octave with the root on pad "1"', () => {
    expect(computeKeysLayout(60, '12T')).toEqual([57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68]);
  });

  it('continues scales into the next octave', () => {
    expect(computeKeysLayout(60, 'MAJ')).toEqual([55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74]);
    expect(computeKeysLayout(57, 'MI.P').slice(4, 7)).toEqual([60, 62, 64]);
  });

  it('finds pads for chord tones and unreachable notes', () => {
    const major = computeKeysLayout(60, 'MAJ');
    expect(padsForChromas(major, chordTarget('Am').chromas)).toEqual([1, 3, 5, 8, 10]);
    expect(unreachableChromas(major, chordTarget('D7').chromas)).toEqual([6]);
  });
});
