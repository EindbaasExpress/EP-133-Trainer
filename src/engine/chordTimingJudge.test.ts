import { describe, expect, it } from 'vitest';
import { chordTarget } from './chordTheory';
import { ChordTimingJudge } from './chordTimingJudge';

const C = chordTarget('C');
const G = chordTarget('G');
const cNotes = [60, 64, 67]; // C E G
const gNotes = [67, 71, 74]; // G B D

describe('ChordTimingJudge', () => {
  it('grades a correct chord by how close it lands to the beat', () => {
    const judge = new ChordTimingJudge();
    judge.addSlot(C, 1000);
    expect(judge.evaluate(cNotes, 1010)).toEqual({ status: 'correct', grade: 'perfect' });
    expect(judge.slots[0].result).toEqual({ grade: 'perfect', offset: 10 });
  });

  it('reports wrong/partial without resolving the slot', () => {
    const judge = new ChordTimingJudge();
    judge.addSlot(C, 1000);
    expect(judge.evaluate([60, 64], 1005)).toEqual({ status: 'partial' });
    expect(judge.evaluate([60, 65, 67], 1010)).toEqual({ status: 'wrong' });
    expect(judge.slots[0].result).toBeUndefined();
    expect(judge.evaluate(cNotes, 1020)).toEqual({ status: 'correct', grade: 'perfect' });
  });

  it('grades a late hit worse, up to "ok"', () => {
    const judge = new ChordTimingJudge();
    judge.addSlot(C, 1000);
    expect(judge.evaluate(cNotes, 1120)).toEqual({ status: 'correct', grade: 'ok' });
    expect(judge.slots[0].result?.offset).toBe(120);
  });

  it('misses a slot that is never resolved once the next one starts', () => {
    const judge = new ChordTimingJudge();
    judge.addSlot(C, 1000);
    judge.addSlot(G, 2000);
    expect(judge.slots[0].result).toEqual({ grade: 'miss' });
    expect(judge.evaluate(gNotes, 2010)).toEqual({ status: 'correct', grade: 'perfect' });
    judge.finish();
    expect(judge.slots[1].result?.grade).toBe('perfect');
  });

  it('misses the last slot if the run ends before it resolves', () => {
    const judge = new ChordTimingJudge();
    judge.addSlot(C, 1000);
    judge.finish();
    expect(judge.slots[0].result).toEqual({ grade: 'miss' });
  });

  it('returns null when nothing has been scheduled yet', () => {
    const judge = new ChordTimingJudge();
    expect(judge.evaluate(cNotes, 1000)).toBeNull();
  });

  it('summarises score, grade counts and offset stats', () => {
    const judge = new ChordTimingJudge();
    judge.addSlot(C, 1000);
    judge.evaluate(cNotes, 1010); // perfect, +10
    judge.addSlot(G, 2000);
    judge.evaluate(gNotes, 2040); // good, +40
    judge.addSlot(C, 3000);
    judge.finish(); // miss

    const summary = judge.summary();
    expect(summary.total).toBe(3);
    expect(summary).toMatchObject({ perfect: 1, good: 1, ok: 0, miss: 1 });
    expect(summary.score).toBe(Math.round(((1 + 0.7 + 0) / 3) * 100));
    expect(summary.meanOffset).toBe(25);
    expect(summary.stdDev).toBeCloseTo(15, 5);
  });
});
