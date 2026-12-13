import { describe, expect, it } from 'vitest';
import { matchTaps, summarizeOffsets } from './calibration';

describe('matchTaps', () => {
  it('pairs each click with its nearest tap inside the window', () => {
    const clicks = [1000, 1500, 2000, 2500];
    const taps = [1020, 1490, 1530, 2900];
    expect(matchTaps(taps, clicks, 250)).toEqual([20, -10]);
  });

  it('uses each tap only once', () => {
    expect(matchTaps([1240], [1000, 1500], 300)).toEqual([240]);
  });
});

describe('summarizeOffsets', () => {
  it('returns null without data', () => {
    expect(summarizeOffsets([])).toBeNull();
  });

  it('summarises and drops outliers', () => {
    const s = summarizeOffsets([20, 22, 18, 21, 19, 20, 150])!;
    expect(s.count).toBe(6);
    expect(s.rejected).toBe(1);
    expect(s.median).toBe(20);
    expect(s.mean).toBe(20);
    expect(s.stdDev).toBeCloseTo(1.29, 1);
  });

  it('keeps everything when taps are perfectly consistent', () => {
    expect(summarizeOffsets([30, 30, 30])).toMatchObject({ count: 3, median: 30, stdDev: 0 });
  });
});
