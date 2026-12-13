import { matchChord, type MatchStatus } from './chordMatch';
import type { ChordTarget } from './chordTheory';
import { gradeFor, GRADE_POINTS, type Grade, type JudgeWindows } from './timingJudge';

/**
 * Grading windows for a chord landing on its beat. Wider than a single pad
 * hit's (15/35/60 ms): several notes arriving together inherently spread out
 * more than one drum hit, so the same windows would read as unfairly strict.
 */
export const CHORD_WINDOWS: JudgeWindows = { perfect: 30, good: 80, ok: 150 };

export interface ChordSlot {
  index: number;
  chord: ChordTarget;
  /** Scheduled downbeat time (performance.now() clock). */
  time: number;
  result?: { grade: Grade; offset?: number };
}

export interface ChordTimingSummary {
  total: number;
  perfect: number;
  good: number;
  ok: number;
  miss: number;
  /** 0–100, from each slot's grade. */
  score: number;
  /** Mean signed offset of graded (non-miss) slots; negative = ahead of the beat. */
  meanOffset: number | null;
  stdDev: number | null;
}

/**
 * Scores a progression played in time: each slot is a chord due on a
 * scheduled beat. A slot is resolved the moment the right chord is played
 * (graded by how close that was to the beat); a slot still unresolved when
 * the next one starts, or when the run ends, is a miss.
 */
export class ChordTimingJudge {
  readonly windows: JudgeWindows;
  readonly slots: ChordSlot[] = [];
  #active: ChordSlot | null = null;

  constructor(windows: JudgeWindows = CHORD_WINDOWS) {
    this.windows = windows;
  }

  /** Schedules the next chord; the previous slot becomes a miss if still unresolved. */
  addSlot(chord: ChordTarget, time: number): ChordSlot {
    this.#resolveActive();
    const slot: ChordSlot = { index: this.slots.length, chord, time };
    this.slots.push(slot);
    this.#active = slot;
    return slot;
  }

  /**
   * Call whenever a chord is played. Returns the chord-correctness status,
   * plus a grade once the active slot resolves as correct. Returns null when
   * there's no open slot (nothing to judge against).
   */
  evaluate(notes: readonly number[], atTime: number, rootPosition = false): { status: MatchStatus; grade?: Grade } | null {
    const slot = this.#active;
    if (!slot || slot.result) return null;
    const result = matchChord(slot.chord, notes, rootPosition);
    if (result.status !== 'correct') return { status: result.status };
    const offset = atTime - slot.time;
    const grade = gradeFor(Math.abs(offset), this.windows);
    slot.result = { grade, offset };
    return { status: 'correct', grade };
  }

  /** Ends the run: any still-open slot becomes a miss. */
  finish(): void {
    this.#resolveActive();
  }

  summary(): ChordTimingSummary {
    const counts: Record<Grade, number> = { perfect: 0, good: 0, ok: 0, miss: 0 };
    const offsets: number[] = [];
    let points = 0;
    let resolved = 0;
    for (const slot of this.slots) {
      if (!slot.result) continue;
      resolved++;
      counts[slot.result.grade]++;
      points += GRADE_POINTS[slot.result.grade];
      if (slot.result.offset !== undefined) offsets.push(slot.result.offset);
    }
    const mean = offsets.length ? offsets.reduce((a, b) => a + b, 0) / offsets.length : null;
    const stdDev = mean === null ? null : Math.sqrt(offsets.reduce((sum, o) => sum + (o - mean) ** 2, 0) / offsets.length);
    return {
      total: resolved,
      ...counts,
      score: resolved ? Math.round((points / resolved) * 100) : 0,
      meanOffset: mean,
      stdDev,
    };
  }

  #resolveActive(): void {
    if (this.#active && !this.#active.result) this.#active.result = { grade: 'miss' };
    this.#active = null;
  }
}
