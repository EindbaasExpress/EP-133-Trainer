import { describe, expect, it } from 'vitest';
import { forSeries, seriesOf, seriesStats, type HistoryEntry } from './history';

const entry = (over: Partial<HistoryEntry>): HistoryEntry => ({
  id: 0,
  at: 0,
  tab: 'timing',
  key: 'quarters',
  label: 'Quarter notes',
  score: 0,
  ...over,
});

describe('seriesOf', () => {
  it('returns one entry per distinct (tab, key), labelled with the most recent run', () => {
    const entries = [
      entry({ id: 1, at: 1, key: 'quarters', label: 'Quarter notes', score: 50 }),
      entry({ id: 2, at: 2, tab: 'chord', key: 'spelling', label: 'Chord spelling', score: 70 }),
      entry({ id: 3, at: 3, key: 'quarters', label: 'Quarter notes (renamed)', score: 60 }),
    ];
    expect(seriesOf(entries)).toEqual([
      { tab: 'timing', key: 'quarters', label: 'Quarter notes (renamed)' },
      { tab: 'chord', key: 'spelling', label: 'Chord spelling' },
    ]);
  });

  it('returns an empty list for no entries', () => {
    expect(seriesOf([])).toEqual([]);
  });
});

describe('forSeries', () => {
  it('filters to one series and sorts oldest first', () => {
    const entries = [
      entry({ id: 1, at: 20, score: 50 }),
      entry({ id: 2, at: 10, score: 40 }),
      entry({ id: 3, at: 15, tab: 'chord', key: 'spelling', score: 90 }),
    ];
    expect(forSeries(entries, 'timing', 'quarters').map((e) => e.id)).toEqual([2, 1]);
  });
});

describe('seriesStats', () => {
  it('returns null for an empty series', () => {
    expect(seriesStats([])).toBeNull();
  });

  it('reports count, best, average and latest without a trend under 4 runs', () => {
    const series = [entry({ score: 50 }), entry({ score: 70 }), entry({ score: 60 })];
    expect(seriesStats(series)).toEqual({ count: 3, best: 70, average: 60, latest: 60, trend: null });
  });

  it('computes trend as second-half average minus first-half average, from 4 runs', () => {
    const series = [entry({ score: 40 }), entry({ score: 40 }), entry({ score: 80 }), entry({ score: 80 })];
    expect(seriesStats(series)).toMatchObject({ trend: 40 });
  });

  it('a declining series has a negative trend', () => {
    const series = [entry({ score: 90 }), entry({ score: 90 }), entry({ score: 50 }), entry({ score: 50 })];
    expect(seriesStats(series)?.trend).toBe(-40);
  });
});
