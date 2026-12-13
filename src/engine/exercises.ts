import type { Step } from '../audio/sequence';

/** One instrument line; `steps` repeats: "x" = hit, "." = rest. */
export interface Lane {
  id: string;
  name: string;
  steps: string;
}

export interface Exercise {
  id: string;
  name: string;
  description: string;
  kind: 'pulse' | 'pattern';
  /** Steps per beat (metronome subdivision). */
  subdivision: number;
  /** Fixed meter for patterns; null = use the metronome's beats per bar. */
  beatsPerBar: number | null;
  lanes: Lane[];
  /** Whether every subdivision clicks, or only the beats. */
  subClicks: boolean;
}

const pulse = (id: string, name: string, description: string, subdivision: number, steps: string): Exercise => ({
  id,
  name,
  description,
  kind: 'pulse',
  subdivision,
  beatsPerBar: null,
  lanes: [{ id: 'pulse', name: 'Pulse', steps }],
  subClicks: true,
});

export const LANE_NAMES: Record<string, string> = {
  kick: 'Kick',
  snare: 'Snare',
  clap: 'Clap',
  hat: 'Hi-hat',
  openhat: 'Open hat',
};

const pattern = (
  id: string,
  name: string,
  description: string,
  subdivision: number,
  lanes: Record<string, string>,
): Exercise => ({
  id,
  name,
  description,
  kind: 'pattern',
  subdivision,
  beatsPerBar: 4,
  lanes: Object.entries(lanes).map(([laneId, steps]) => ({ id: laneId, name: LANE_NAMES[laneId] ?? laneId, steps })),
  subClicks: false,
});

export const EXERCISES: readonly Exercise[] = [
  pulse('quarters', 'Quarter notes', 'One hit on every beat.', 1, 'x'),
  pulse('eighths', 'Eighth notes', 'Two even hits per beat.', 2, 'xx'),
  pulse('offbeats', 'Offbeat eighths', 'Only the "and" between the beats. The click still marks every eighth.', 2, '.x'),
  pulse('triplets', 'Triplets', 'Three even hits per beat.', 3, 'xxx'),
  pulse('sixteenths', 'Sixteenth notes', 'Four even hits per beat.', 4, 'xxxx'),
  pattern('kick-snare', 'Kick and snare', 'Kick on 1 and 3, snare on 2 and 4.', 1, {
    kick: 'x.x.',
    snare: '.x.x',
  }),
  pattern('rock', 'Rock beat', 'Eighth-note hi-hat over kick and snare.', 2, {
    hat: 'xxxxxxxx',
    snare: '..x...x.',
    kick: 'x...x...',
  }),
  pattern('four-floor', 'Four on the floor', 'Kick on every beat, open hat on the offbeats, clap on 2 and 4.', 2, {
    openhat: '.x.x.x.x',
    clap: '..x...x.',
    kick: 'x.x.x.x.',
  }),
  pattern('boom-bap', 'Boom bap', 'Syncopated kick under a steady backbeat.', 4, {
    hat: 'x.x.x.x.x.x.x.x.',
    snare: '....x.......x...',
    kick: 'x......x..x.....',
  }),
  pattern('funk', 'Funk sixteenths', 'Sixteenth-note hi-hat with a busy kick.', 4, {
    hat: 'xxxxxxxxxxxxxxxx',
    snare: '....x.......x...',
    kick: 'x.....x...x..x..',
  }),
];

export function findExercise(id: string): Exercise {
  return EXERCISES.find((e) => e.id === id) ?? EXERCISES[0];
}

/** Absolute step number counted from bar 0, beat 0. */
export function stepIndex(step: Pick<Step, 'bar' | 'beat' | 'sub'>, beatsPerBar: number, subdivision: number): number {
  return (step.bar * beatsPerBar + step.beat) * subdivision + step.sub;
}

export function laneHits(lane: Lane, index: number): boolean {
  const n = lane.steps.length;
  return lane.steps[((index % n) + n) % n] === 'x';
}

/** Smallest distance in steps between two hits of the lane (wrapping around), or the pattern length for a single hit. */
export function laneSpacing(lane: Lane): number {
  const n = lane.steps.length;
  const hits = [...lane.steps].flatMap((c, i) => (c === 'x' ? [i] : []));
  if (hits.length <= 1) return n;
  let min = n;
  hits.forEach((h, i) => {
    const next = i + 1 < hits.length ? hits[i + 1] : hits[0] + n;
    min = Math.min(min, next - h);
  });
  return min;
}
