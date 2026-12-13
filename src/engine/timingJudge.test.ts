import { describe, expect, it } from 'vitest';
import { gradeFor, summarizeTargets, TimingJudge, DEFAULT_WINDOWS } from './timingJudge';
import { EXERCISES, findExercise, laneHits, laneSpacing, stepIndex } from './exercises';

function judgeWithBeats(times: number[], spacingMs = 500) {
  const judge = new TimingJudge();
  times.forEach((time, i) => judge.addTarget({ time, bar: Math.floor(i / 4), beat: i % 4, sub: 0, spacingMs }));
  return judge;
}

describe('gradeFor', () => {
  it('uses inclusive windows', () => {
    expect(gradeFor(15, DEFAULT_WINDOWS)).toBe('perfect');
    expect(gradeFor(15.1, DEFAULT_WINDOWS)).toBe('good');
    expect(gradeFor(35, DEFAULT_WINDOWS)).toBe('good');
    expect(gradeFor(59, DEFAULT_WINDOWS)).toBe('ok');
  });
});

describe('TimingJudge', () => {
  it('grades hits by distance to the nearest target', () => {
    const judge = judgeWithBeats([1000, 1500, 2000]);
    expect(judge.hit(990)).toMatchObject({ kind: 'hit', grade: 'perfect', offset: -10 });
    expect(judge.hit(1530)).toMatchObject({ kind: 'hit', grade: 'good', offset: 30 });
    expect(judge.hit(1955)).toMatchObject({ kind: 'hit', grade: 'ok', offset: -45 });
  });

  it('ignores taps before the first target window (count-in)', () => {
    const judge = judgeWithBeats([1000]);
    expect(judge.hit(900).kind).toBe('ignored');
    expect(new TimingJudge().hit(0).kind).toBe('ignored');
  });

  it('counts hits outside every window and double hits as extra', () => {
    const judge = judgeWithBeats([1000, 1500]);
    expect(judge.hit(1250).kind).toBe('extra');
    judge.hit(1000);
    expect(judge.hit(1005).kind).toBe('extra');
    expect(judge.extras).toEqual([1250, 1005]);
  });

  it('counts wrong pads separately without using up the target', () => {
    const judge = new TimingJudge({ pads: ['A0'] });
    judge.addTarget({ time: 1000, bar: 0, beat: 0, sub: 0, spacingMs: 500, pad: 'A0' });
    expect(judge.hit(1000, 'A1').kind).toBe('wrongpad');
    expect(judge.hit(1000, null).kind).toBe('wrongpad');
    expect(judge.hit(1002, 'A0')).toMatchObject({ kind: 'hit', grade: 'perfect' });
  });

  it('matches each hit to a target on the same pad', () => {
    const judge = new TimingJudge({ pads: ['K', 'H'] });
    const kick = judge.addTarget({ time: 1000, bar: 0, beat: 0, sub: 0, spacingMs: 1000, pad: 'K', lane: 'kick' });
    const hat = judge.addTarget({ time: 1000, bar: 0, beat: 0, sub: 0, spacingMs: 250, pad: 'H', lane: 'hat' });
    judge.addTarget({ time: 1250, bar: 0, beat: 0, sub: 1, spacingMs: 250, pad: 'H', lane: 'hat' });
    expect(judge.hit(1010, 'H')).toMatchObject({ kind: 'hit', target: hat, offset: 10 });
    expect(judge.hit(990, 'K')).toMatchObject({ kind: 'hit', target: kick, offset: -10 });
    // A kick where only the hat plays is extra, not a hat hit.
    expect(judge.hit(1250, 'K').kind).toBe('extra');
  });

  it('summarises per lane and with/without click', () => {
    const judge = new TimingJudge({ pads: ['K', 'H'] });
    judge.addTarget({ time: 1000, bar: 0, beat: 0, sub: 0, spacingMs: 500, pad: 'K', lane: 'kick' });
    judge.addTarget({ time: 1000, bar: 0, beat: 0, sub: 0, spacingMs: 500, pad: 'H', lane: 'hat' });
    judge.addTarget({ time: 1500, bar: 1, beat: 0, sub: 0, spacingMs: 500, pad: 'K', lane: 'kick', silent: true });
    judge.addTarget({ time: 1500, bar: 1, beat: 0, sub: 0, spacingMs: 500, pad: 'H', lane: 'hat', silent: true });
    judge.hit(1000, 'K');
    judge.hit(1020, 'H');
    judge.hit(1540, 'K');
    judge.finish();
    const s = judge.summary();
    expect(s.lanes).toEqual([
      { lane: 'kick', targets: 2, hits: 2, score: 70, meanOffset: 20, stdDev: 20 },
      { lane: 'hat', targets: 2, hits: 1, score: 35, meanOffset: 20, stdDev: 0 },
    ]);
    expect(s.withClick).toMatchObject({ targets: 2, hits: 2, score: 85, meanOffset: 10 });
    expect(s.silent).toMatchObject({ targets: 2, hits: 1, score: 20, meanOffset: 40 });
  });

  it('caps the window at half the target spacing', () => {
    const judge = new TimingJudge();
    const t = judge.addTarget({ time: 1000, bar: 0, beat: 0, sub: 0, spacingMs: 80 });
    expect(t.windowMs).toBe(40);
    expect(judge.hit(1045).kind).toBe('extra');
  });

  it('expires targets into misses once their window has passed', () => {
    const judge = judgeWithBeats([1000, 1500]);
    expect(judge.expire(1059)).toHaveLength(0);
    expect(judge.expire(1061).map((t) => t.id)).toEqual([1]);
    judge.hit(1500);
    expect(judge.finish()).toHaveLength(0);
    expect(judge.targets.map((t) => t.result?.grade)).toEqual(['miss', 'perfect']);
  });

  it('summarises score, tendency and per-bar results', () => {
    const judge = judgeWithBeats([1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500]);
    [990, 1490, 1980, 2480].forEach((t) => judge.hit(t)); // bar 0: −10, −10, −20, −20
    judge.hit(3000);
    judge.hit(3250); // extra
    judge.finish();
    const s = judge.summary();
    expect(s).toMatchObject({ targets: 8, perfect: 3, good: 2, miss: 3, extra: 1, wrongPad: 0, lanes: [], silent: null });
    expect(s.score).toBe(Math.round(((3 + 2 * 0.7) / 9) * 100));
    expect(s.meanOffset).toBe(-12);
    expect(s.stdDev).toBeCloseTo(7.48, 2);
    expect(s.bars).toEqual([
      { bar: 0, score: 85 },
      { bar: 1, score: 25 },
    ]);
  });

  it('handles an empty run', () => {
    expect(summarizeTargets([])).toMatchObject({ score: 0, meanOffset: null, stdDev: null, bars: [] });
  });
});

describe('exercises', () => {
  it('selects the right steps as targets', () => {
    const [offbeats] = findExercise('offbeats').lanes;
    expect(laneHits(offbeats, stepIndex({ bar: 0, beat: 0, sub: 0 }, 4, 2))).toBe(false);
    expect(laneHits(offbeats, stepIndex({ bar: 3, beat: 2, sub: 1 }, 4, 2))).toBe(true);
    expect(findExercise('nope').id).toBe('quarters');
  });

  it('computes absolute step numbers', () => {
    expect(stepIndex({ bar: 1, beat: 2, sub: 3 }, 4, 4)).toBe(27);
  });

  it('measures the closest gap between hits, wrapping around', () => {
    expect(laneSpacing({ id: 'k', name: 'k', steps: 'x......x..x.....' })).toBe(3);
    expect(laneSpacing({ id: 'k', name: 'k', steps: 'x.x.' })).toBe(2);
    expect(laneSpacing({ id: 'k', name: 'k', steps: 'x...' })).toBe(4);
    expect(laneSpacing({ id: 'k', name: 'k', steps: 'x..x' })).toBe(1);
  });

  it('defines patterns whose lanes fill exactly one bar', () => {
    for (const ex of EXERCISES) {
      expect(ex.lanes.length, ex.id).toBeGreaterThan(0);
      for (const lane of ex.lanes) {
        expect(lane.steps, `${ex.id}/${lane.id}`).toMatch(/^[x.]+$/);
        const expected = ex.kind === 'pattern' ? ex.subdivision * (ex.beatsPerBar ?? 4) : ex.subdivision;
        expect(lane.steps.length, `${ex.id}/${lane.id}`).toBe(expected);
      }
    }
  });
});
