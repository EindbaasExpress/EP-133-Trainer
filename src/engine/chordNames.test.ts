import { describe, expect, it } from 'vitest';
import { describeNotes, roleLabel, roleRank } from './chordNames';

// MIDI: C3 = 48, E3 = 52, G3 = 55, C4 = 60
describe('describeNotes', () => {
  it('names a root-position triad', () => {
    const r = describeNotes([48, 52, 55]);
    expect(r.noteNames).toEqual(['C3', 'E3', 'G3']);
    expect(r.chord).toMatchObject({ symbol: 'C', name: 'C major', root: 'C', bass: 'C', inversion: 0 });
    expect(r.chord?.roles).toEqual({ C: 'R', E: '3', G: '5' });
  });

  it('detects inversions from the lowest note', () => {
    expect(describeNotes([52, 55, 60]).chord).toMatchObject({ symbol: 'C/E', name: 'C major, 1st inversion', inversion: 1 });
    expect(describeNotes([55, 60, 64]).chord).toMatchObject({ symbol: 'C/G', inversion: 2 });
    // C7 with Bb in the bass
    expect(describeNotes([46, 48, 52, 55]).chord).toMatchObject({ symbol: 'C7/A#', inversion: 3 });
  });

  it('ignores duplicated pitch classes and note order', () => {
    expect(describeNotes([60, 55, 48, 64, 52]).chord?.symbol).toBe('C');
  });

  it('names common qualities', () => {
    expect(describeNotes([57, 60, 64]).chord?.symbol).toBe('Am');
    expect(describeNotes([57, 60, 64, 67]).chord).toMatchObject({ symbol: 'Am7', quality: 'minor seventh' });
    expect(describeNotes([48, 52, 55, 59]).chord?.symbol).toBe('Cmaj7');
    expect(describeNotes([48, 51, 54]).chord?.symbol).toBe('Cdim');
    expect(describeNotes([48, 50, 55]).chord?.symbol).toBe('Csus2');
  });

  it('lists common alternative names only', () => {
    expect(describeNotes([57, 60, 64, 67]).chord?.alternatives).toContain('C6/A');
    expect(describeNotes([52, 55, 60]).chord?.alternatives).toEqual([]);
  });

  it('sorts chord-tone labels by degree', () => {
    expect(['5', 'b7', 'R', 'b3', '9'].sort((a, b) => roleRank(a) - roleRank(b))).toEqual(['R', 'b3', '5', 'b7', '9']);
  });

  it('labels chord tones with accidentals', () => {
    expect(describeNotes([48, 51, 55, 58]).chord?.roles).toEqual({ C: 'R', 'D#': 'b3', G: '5', 'A#': 'b7' });
  });

  it('can spell with flats', () => {
    const r = describeNotes([46, 50, 53], { sharps: false });
    expect(r.chord?.symbol).toBe('Bb');
    expect(r.noteNames).toEqual(['Bb2', 'D3', 'F3']);
  });

  it('describes two notes as an interval', () => {
    expect(describeNotes([48, 52])).toMatchObject({ interval: 'major 3rd', chord: null });
    expect(describeNotes([48, 67])).toMatchObject({ interval: 'perfect 5th' });
    expect(describeNotes([48, 67]).chord?.symbol).toBe('C5');
    expect(describeNotes([48, 60, 63]).interval).toBe('minor 3rd');
  });

  it('handles single notes and silence', () => {
    expect(describeNotes([60])).toMatchObject({ noteNames: ['C4'], chord: null, interval: null });
    expect(describeNotes([])).toMatchObject({ notes: [], chord: null });
  });
});

describe('roleLabel', () => {
  it('maps intervals to chord-tone labels', () => {
    expect(['1P', '3M', '3m', '5P', '5d', '5A', '7m', '7M', '7d', '9M', '4P'].map(roleLabel)).toEqual([
      'R', '3', 'b3', '5', 'b5', '#5', 'b7', '7', 'bb7', '9', '4',
    ]);
  });
});
