import { describe, expect, it } from 'vitest';
import { ChordDetector } from './chordDetector';

describe('ChordDetector', () => {
  it('groups notes played within the window into one chord', () => {
    const d = new ChordDetector(60);
    d.noteOn(60, 1000);
    d.noteOn(64, 1020);
    d.noteOn(67, 1045);
    expect(d.deadline).toBe(1105);
    expect(d.poll(1100)).toBeNull();
    expect(d.poll(1105)).toEqual({ notes: [60, 64, 67], time: 1000 });
    expect(d.poll(2000)).toBeNull();
  });

  it('starts a new chord after the window closes, keeping held notes', () => {
    const d = new ChordDetector(60);
    d.noteOn(60, 0);
    d.poll(100);
    d.noteOn(64, 500);
    expect(d.poll(600)).toEqual({ notes: [60, 64], time: 500 });
  });

  it('drops released notes from later chords', () => {
    const d = new ChordDetector(60);
    d.noteOn(60, 0);
    d.noteOn(64, 10);
    d.poll(100);
    d.noteOff(60);
    d.noteOn(67, 500);
    expect(d.poll(600)?.notes).toEqual([64, 67]);
  });

  it('captures short stabs released before the commit', () => {
    const d = new ChordDetector(60);
    d.noteOn(60, 0);
    d.noteOn(64, 5);
    d.noteOff(60);
    d.noteOff(64);
    expect(d.poll(70)?.notes).toEqual([60, 64]);
    expect(d.heldNotes).toEqual([]);
  });

  it('caps a slow roll at four windows', () => {
    const d = new ChordDetector(50);
    const committed = [];
    for (let i = 0; i < 5; i++) committed.push(d.noteOn(60 + i, i * 45));
    expect(committed.every((c) => c === null)).toBe(true);
    expect(d.deadline).toBe(200);
    // The poll timer is late: the next note still closes the previous chord first.
    expect(d.noteOn(65, 225)).toEqual({ notes: [60, 61, 62, 63, 64], time: 0 });
    expect(d.poll(300)).toEqual({ notes: [60, 61, 62, 63, 64, 65], time: 225 });
  });

  it('tracks the same note on different channels separately', () => {
    const d = new ChordDetector();
    d.noteOn(60, 0, 1);
    d.noteOn(60, 0, 2);
    d.noteOff(60, 1);
    expect(d.heldNotes).toEqual([60]);
    d.reset();
    expect(d.heldNotes).toEqual([]);
    expect(d.deadline).toBeNull();
  });
});
