import { describe, expect, it } from 'vitest';
import { median, TimeBase } from './timeBase';

describe('median', () => {
  it('handles odd, even and empty input', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNaN();
  });
});

describe('TimeBase', () => {
  it('uses the fallback until a valid output timestamp arrives', () => {
    const tb = new TimeBase();
    tb.update({ contextTime: 0, performanceTime: 0 });
    expect(tb.ready).toBe(false);
    expect(tb.audioToPerf(2, 500)).toBe(2500);
  });

  it('maps audio time to performance time and back', () => {
    const tb = new TimeBase();
    tb.update({ contextTime: 1, performanceTime: 5000 });
    expect(tb.audioToPerf(1.5, 0)).toBe(5500);
    expect(tb.perfToAudio(5500, 0)).toBe(1.5);
  });

  it('ignores a single jittery sample', () => {
    const tb = new TimeBase(5);
    for (const jitter of [0, 0.2, -0.1, 30, 0.1]) tb.update({ contextTime: 1, performanceTime: 5000 + jitter });
    expect(tb.audioToPerf(1, 0)).toBeCloseTo(5000.1);
  });
});
