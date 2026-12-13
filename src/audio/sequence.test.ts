import { describe, expect, it } from 'vitest';
import { ClickSequence, isGapBar, stepLevel, type MeterSettings } from './sequence';

const meter = (o: Partial<MeterSettings> = {}): MeterSettings => ({ bpm: 120, beatsPerBar: 4, subdivision: 1, ...o });

describe('ClickSequence', () => {
  it('steps through bars and beats at the tempo', () => {
    const seq = new ClickSequence(1);
    const steps = Array.from({ length: 5 }, () => seq.next(meter()));
    expect(steps.map((s) => [s.bar, s.beat])).toEqual([[0, 0], [0, 1], [0, 2], [0, 3], [1, 0]]);
    expect(steps.map((s) => s.time)).toEqual([1, 1.5, 2, 2.5, 3]);
    expect(steps[0].countIn).toBe(false);
  });

  it('counts in on whole beats before the subdivided bars', () => {
    const seq = new ClickSequence(0, 1);
    const steps = Array.from({ length: 6 }, () => seq.next(meter({ subdivision: 2 })));
    expect(steps.map((s) => [s.bar, s.beat, s.sub, s.countIn])).toEqual([
      [-1, 0, 0, true],
      [-1, 1, 0, true],
      [-1, 2, 0, true],
      [-1, 3, 0, true],
      [0, 0, 0, false],
      [0, 0, 1, false],
    ]);
    expect(steps[3].duration).toBe(0.5);
    expect(steps[4].duration).toBe(0.25);
    expect(steps[5].time).toBe(2.25);
  });

  it('applies tempo changes from the next step', () => {
    const seq = new ClickSequence(0);
    seq.next(meter({ bpm: 60 }));
    const second = seq.next(meter({ bpm: 120 }));
    expect(second.time).toBe(1);
    expect(seq.time).toBe(1.5);
  });

  it('handles the meter shrinking mid-bar', () => {
    const seq = new ClickSequence(0);
    for (let i = 0; i < 3; i++) seq.next(meter({ beatsPerBar: 4 }));
    expect(seq.next(meter({ beatsPerBar: 3 }))).toMatchObject({ bar: 1, beat: 0 });
  });

  it('handles the subdivision shrinking mid-beat', () => {
    const seq = new ClickSequence(0);
    for (let i = 0; i < 3; i++) seq.next(meter({ subdivision: 4 }));
    expect(seq.next(meter({ subdivision: 2 }))).toMatchObject({ beat: 1, sub: 0 });
  });

  it('labels accent levels', () => {
    expect(stepLevel({ beat: 0, sub: 0 })).toBe('bar');
    expect(stepLevel({ beat: 2, sub: 0 })).toBe('beat');
    expect(stepLevel({ beat: 0, sub: 1 })).toBe('sub');
  });
});

describe('isGapBar', () => {
  it('alternates clicking and silent bars after the count-in', () => {
    const gap = { on: 2, off: 1 };
    expect([-1, 0, 1, 2, 3, 4, 5].map((bar) => isGapBar(bar, gap))).toEqual([false, false, false, true, false, false, true]);
  });

  it('never mutes without a gap setting', () => {
    expect(isGapBar(5, null)).toBe(false);
    expect(isGapBar(5, { on: 2, off: 0 })).toBe(false);
  });
});
