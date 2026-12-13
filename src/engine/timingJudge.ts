export type Grade = 'perfect' | 'good' | 'ok' | 'miss';
export type HitGrade = Exclude<Grade, 'miss'>;

/** Maximum |offset| in ms for each grade. */
export interface JudgeWindows {
  perfect: number;
  good: number;
  ok: number;
}

export const DEFAULT_WINDOWS: JudgeWindows = { perfect: 15, good: 35, ok: 60 };

export const GRADE_POINTS: Record<Grade, number> = { perfect: 1, good: 0.7, ok: 0.4, miss: 0 };

export interface TargetResult {
  grade: Grade;
  /** Hit time − target time in ms (negative = early). Absent for misses. */
  offset?: number;
}

export interface Target {
  id: number;
  /** performance.now() time (ms) at which the click is heard. */
  time: number;
  bar: number;
  beat: number;
  sub: number;
  /** Hits further away than this can't match the target. */
  windowMs: number;
  /** Pad key (e.g. "A0") that must play this target, or null for any pad. */
  pad: string | null;
  /** Lane id in multi-lane patterns (e.g. "kick"), otherwise null. */
  lane: string | null;
  /** True when no click was sounding (gap mode). */
  silent: boolean;
  result?: TargetResult;
}

export interface NewTarget {
  time: number;
  bar: number;
  beat: number;
  sub: number;
  /** Time to the nearest other target on the same pad; the match window never exceeds half of it. */
  spacingMs: number;
  pad?: string | null;
  lane?: string | null;
  silent?: boolean;
}

export interface JudgeOptions {
  windows?: JudgeWindows;
  /** Pads used by the exercise; hits on other pads count as wrong pad. Null or absent = any pad. */
  pads?: Iterable<string> | null;
}

export type HitOutcome =
  | { kind: 'hit'; target: Target; grade: HitGrade; offset: number }
  | { kind: 'extra'; time: number }
  | { kind: 'wrongpad'; time: number }
  | { kind: 'ignored' };

export interface BarScore {
  bar: number;
  score: number;
}

export interface GroupStats {
  targets: number;
  hits: number;
  /** 0–100, from the grades of this group's targets only. */
  score: number;
  meanOffset: number | null;
  stdDev: number | null;
}

export interface LaneStats extends GroupStats {
  lane: string;
}

export interface TimingSummary {
  targets: number;
  perfect: number;
  good: number;
  ok: number;
  miss: number;
  extra: number;
  wrongPad: number;
  /** 0–100; extra and wrong-pad hits count as zero-point attempts. */
  score: number;
  /** Mean signed offset of all hits (negative = ahead of the beat). */
  meanOffset: number | null;
  stdDev: number | null;
  bars: BarScore[];
  /** Per-lane results, in order of first appearance; empty for single-lane exercises. */
  lanes: LaneStats[];
  /** Split by whether the click was sounding; null when there were no silent targets. */
  withClick: GroupStats | null;
  silent: GroupStats | null;
}

export function gradeFor(absOffset: number, windows: JudgeWindows): HitGrade {
  if (absOffset <= windows.perfect) return 'perfect';
  if (absOffset <= windows.good) return 'good';
  return 'ok';
}

/**
 * Matches pad hits to target times as they happen. Targets are added ahead of
 * time (as the metronome schedules them); hits are matched to the nearest open
 * target for the same pad within its window, and targets whose window has
 * passed become misses.
 */
export class TimingJudge {
  readonly windows: JudgeWindows;
  readonly targets: Target[] = [];
  readonly extras: number[] = [];
  readonly wrongPads: number[] = [];
  readonly #pads: ReadonlySet<string> | null;
  #nextId = 1;

  constructor(options: JudgeOptions = {}) {
    this.windows = options.windows ?? DEFAULT_WINDOWS;
    this.#pads = options.pads ? new Set(options.pads) : null;
  }

  addTarget(t: NewTarget): Target {
    const target: Target = {
      id: this.#nextId++,
      time: t.time,
      bar: t.bar,
      beat: t.beat,
      sub: t.sub,
      windowMs: Math.min(this.windows.ok, t.spacingMs / 2),
      pad: t.pad ?? null,
      lane: t.lane ?? null,
      silent: t.silent ?? false,
    };
    this.targets.push(target);
    return target;
  }

  /** `time` must already be corrected for latency; `pad` is the pad key, or null for an unmapped note. */
  hit(time: number, pad: string | null = null): HitOutcome {
    const first = this.targets[0];
    // Taps during the count-in are not judged.
    if (!first || time < first.time - first.windowMs) return { kind: 'ignored' };
    if (this.#pads && (pad === null || !this.#pads.has(pad))) {
      this.wrongPads.push(time);
      return { kind: 'wrongpad', time };
    }

    let best: Target | null = null;
    let bestDistance = Infinity;
    for (const target of this.targets) {
      const distance = Math.abs(time - target.time);
      const padMatches = target.pad === null || target.pad === pad;
      if (!target.result && padMatches && distance <= target.windowMs && distance < bestDistance) {
        best = target;
        bestDistance = distance;
      }
    }
    if (!best) {
      this.extras.push(time);
      return { kind: 'extra', time };
    }
    const offset = time - best.time;
    const grade = gradeFor(Math.abs(offset), this.windows);
    best.result = { grade, offset };
    return { kind: 'hit', target: best, grade, offset };
  }

  /** Marks targets whose window ended before `now` as missed and returns them. */
  expire(now: number): Target[] {
    const missed: Target[] = [];
    for (const target of this.targets) {
      if (!target.result && now > target.time + target.windowMs) {
        target.result = { grade: 'miss' };
        missed.push(target);
      }
    }
    return missed;
  }

  finish(): Target[] {
    return this.expire(Infinity);
  }

  summary(): TimingSummary {
    return summarizeTargets(this.targets, this.extras.length, this.wrongPads.length);
  }
}

export function summarizeTargets(targets: readonly Target[], extra = 0, wrongPad = 0): TimingSummary {
  const counts: Record<Grade, number> = { perfect: 0, good: 0, ok: 0, miss: 0 };
  const offsets: number[] = [];
  const perBar = new Map<number, { points: number; count: number }>();
  let points = 0;

  for (const t of targets) {
    if (!t.result) continue;
    counts[t.result.grade]++;
    points += GRADE_POINTS[t.result.grade];
    if (t.result.offset !== undefined) offsets.push(t.result.offset);
    const bar = perBar.get(t.bar) ?? { points: 0, count: 0 };
    bar.points += GRADE_POINTS[t.result.grade];
    bar.count++;
    perBar.set(t.bar, bar);
  }

  const judged = counts.perfect + counts.good + counts.ok + counts.miss;
  const attempts = judged + extra + wrongPad;
  const mean = offsets.length ? offsets.reduce((a, b) => a + b, 0) / offsets.length : null;
  const stdDev =
    mean === null ? null : Math.sqrt(offsets.reduce((sum, o) => sum + (o - mean) ** 2, 0) / offsets.length);

  const laneIds = [...new Set(targets.map((t) => t.lane).filter((l): l is string => l !== null))];
  const hasSilent = targets.some((t) => t.silent && t.result);

  return {
    targets: judged,
    ...counts,
    extra,
    wrongPad,
    score: attempts ? Math.round((points / attempts) * 100) : 0,
    meanOffset: mean,
    stdDev,
    bars: [...perBar.entries()]
      .sort(([a], [b]) => a - b)
      .map(([bar, b]) => ({ bar, score: Math.round((b.points / b.count) * 100) })),
    lanes: laneIds.map((lane) => ({ lane, ...groupStats(targets.filter((t) => t.lane === lane)) })),
    withClick: hasSilent ? groupStats(targets.filter((t) => !t.silent)) : null,
    silent: hasSilent ? groupStats(targets.filter((t) => t.silent)) : null,
  };
}

export function groupStats(targets: readonly Target[]): GroupStats {
  const judged = targets.filter((t) => t.result);
  const offsets = judged.map((t) => t.result!.offset).filter((o): o is number => o !== undefined);
  const points = judged.reduce((sum, t) => sum + GRADE_POINTS[t.result!.grade], 0);
  const mean = offsets.length ? offsets.reduce((a, b) => a + b, 0) / offsets.length : null;
  return {
    targets: judged.length,
    hits: offsets.length,
    score: judged.length ? Math.round((points / judged.length) * 100) : 0,
    meanOffset: mean,
    stdDev: mean === null ? null : Math.sqrt(offsets.reduce((sum, o) => sum + (o - mean) ** 2, 0) / offsets.length),
  };
}
