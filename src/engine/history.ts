/** One finished run, recorded for the History tab's progress charts. */
export interface HistoryEntry {
  id: number;
  /** Date.now() when the run finished. */
  at: number;
  tab: 'timing' | 'chord';
  /** Stable id for grouping (exercise id, or trainer mode + progression id). */
  key: string;
  /** Human-readable name, shown in the series picker. */
  label: string;
  /** 0–100. */
  score: number;
}

export interface SeriesId {
  tab: HistoryEntry['tab'];
  key: string;
  label: string;
}

export interface SeriesStats {
  count: number;
  best: number;
  average: number;
  latest: number;
  /** Second-half average minus first-half average; null until there are at least 4 runs. Positive = improving. */
  trend: number | null;
}

/** Distinct (tab, key) combinations present, each labelled with its most recent run's label. */
export function seriesOf(entries: readonly HistoryEntry[]): SeriesId[] {
  const byKey = new Map<string, SeriesId>();
  for (const e of entries) byKey.set(`${e.tab}:${e.key}`, { tab: e.tab, key: e.key, label: e.label });
  return [...byKey.values()];
}

/** Entries for one series, oldest first. */
export function forSeries(entries: readonly HistoryEntry[], tab: string, key: string): HistoryEntry[] {
  return entries.filter((e) => e.tab === tab && e.key === key).sort((a, b) => a.at - b.at);
}

function average(xs: readonly number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/** `series` must be sorted oldest first (as `forSeries` returns). */
export function seriesStats(series: readonly HistoryEntry[]): SeriesStats | null {
  if (series.length === 0) return null;
  const scores = series.map((e) => e.score);
  let trend: number | null = null;
  if (scores.length >= 4) {
    const half = Math.floor(scores.length / 2);
    trend = average(scores.slice(scores.length - half)) - average(scores.slice(0, half));
  }
  return {
    count: scores.length,
    best: Math.max(...scores),
    average: average(scores),
    latest: scores[scores.length - 1],
    trend,
  };
}
