import { median } from '../audio/timeBase';

/**
 * Pairs each click with its nearest unused tap within `windowMs` and returns
 * tap − click offsets in ms (positive = tap after the click).
 */
export function matchTaps(taps: readonly number[], clicks: readonly number[], windowMs: number): number[] {
  const used = new Set<number>();
  const offsets: number[] = [];
  for (const click of clicks) {
    let best = -1;
    let bestDistance = Infinity;
    taps.forEach((tap, i) => {
      const distance = Math.abs(tap - click);
      if (!used.has(i) && distance <= windowMs && distance < bestDistance) {
        best = i;
        bestDistance = distance;
      }
    });
    if (best >= 0) {
      used.add(best);
      offsets.push(taps[best] - click);
    }
  }
  return offsets;
}

export interface OffsetSummary {
  count: number;
  rejected: number;
  median: number;
  mean: number;
  stdDev: number;
}

/** Summarises offsets after dropping outliers (more than 3 scaled MADs, min 15 ms, from the median). */
export function summarizeOffsets(offsets: readonly number[]): OffsetSummary | null {
  if (offsets.length === 0) return null;
  const mid = median(offsets);
  const mad = median(offsets.map((o) => Math.abs(o - mid))) * 1.4826;
  const limit = Math.max(15, 3 * mad);
  const kept = offsets.filter((o) => Math.abs(o - mid) <= limit);
  const mean = kept.reduce((sum, o) => sum + o, 0) / kept.length;
  const variance = kept.reduce((sum, o) => sum + (o - mean) ** 2, 0) / kept.length;
  return {
    count: kept.length,
    rejected: offsets.length - kept.length,
    median: median(kept),
    mean,
    stdDev: Math.sqrt(variance),
  };
}
