import type { GapSettings } from '../audio/sequence';
import { EXERCISES, findExercise, laneHits, laneSpacing, stepIndex, type Exercise, type Lane } from '../engine/exercises';
import { TimingJudge, type HitOutcome, type Target, type TimingSummary } from '../engine/timingJudge';
import { GROUPS, lookupPad, padKey, PADS_PER_GROUP, type PadRef } from '../midi/ep133Map';
import { ClockFollower } from '../midi/clockFollower';
import { CLOCK_PPQN } from '../midi/clockOut';
import { calibration } from './calibration.svelte';
import { CUSTOM_PREFIX, customExercises } from './customExercises.svelte';
import { history } from './history.svelte';
import { metronome, type BeatPosition } from './metronome.svelte';
import { midi } from './midi.svelte';
import { padMap } from './padMap.svelte';

/** Built-in exercises plus any saved custom patterns. */
function findAnyExercise(id: string): Exercise {
  return customExercises.find(id) ?? findExercise(id);
}

const STORAGE_KEY = 'ep133.timing';
export const BAR_OPTIONS = [4, 8, 16] as const;

export const GAP_OPTIONS: readonly { id: string; label: string; gap: GapSettings | null }[] = [
  { id: 'none', label: 'Off', gap: null },
  { id: '3-1', label: '3 bars click, 1 bar silent', gap: { on: 3, off: 1 } },
  { id: '2-2', label: '2 bars click, 2 bars silent', gap: { on: 2, off: 2 } },
  { id: '1-1', label: '1 bar click, 1 bar silent', gap: { on: 1, off: 1 } },
  { id: '4-4', label: '4 bars click, 4 bars silent', gap: { on: 4, off: 4 } },
];

export type ClockSource = 'app' | 'ep';

/** Starting pads for pattern lanes (bottom rows of group A); change them per lane in the UI. */
export const DEFAULT_LANE_PADS: Readonly<Record<string, string>> = {
  kick: 'A0',
  snare: 'A1',
  clap: 'A2',
  hat: 'A3',
  openhat: 'A4',
};

/** Following the EP-133, the first bar after Start is a count-in. */
export const EP_COUNT_IN_BARS = 1;
const EP_LOOKAHEAD_MS = 150;

export type HitFeedback = { kind: HitOutcome['kind'] | 'miss'; grade?: string; offset?: number; at: number };

export interface RunInfo {
  exercise: Exercise;
  bars: number;
  /** Null until the EP-133 tempo is known. */
  bpm: number | null;
  beatsPerBar: number;
  clockSource: ClockSource;
  gapLabel: string | null;
}

interface StoredPrefs {
  exerciseId: string;
  bars: number;
  pad: string | null;
  lanePads: Record<string, string>;
  gap: string;
  clockSource: ClockSource;
}

interface RunLane {
  lane: Lane;
  pad: string | null;
  spacingSteps: number;
}

interface RunContext {
  exercise: Exercise;
  beatsPerBar: number;
  lanes: RunLane[];
  pads: string[] | null;
}

export function parsePadKey(key: string): PadRef | null {
  const group = GROUPS.find((g) => g === key[0]);
  const index = Number(key.slice(1));
  if (!group || key.length < 2 || !Number.isInteger(index) || index < 0 || index >= PADS_PER_GROUP) return null;
  return { group, index };
}

function loadPrefs(): StoredPrefs {
  const fallback: StoredPrefs = {
    exerciseId: EXERCISES[0].id,
    bars: 8,
    pad: null,
    lanePads: {},
    gap: 'none',
    clockSource: 'app',
  };
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<StoredPrefs> | null;
    if (!raw) return fallback;
    const lanePads: Record<string, string> = {};
    if (raw.lanePads && typeof raw.lanePads === 'object') {
      for (const [lane, key] of Object.entries(raw.lanePads)) if (typeof key === 'string' && parsePadKey(key)) lanePads[lane] = key;
    }
    const exerciseId = String(raw.exerciseId);
    return {
      exerciseId: exerciseId.startsWith(CUSTOM_PREFIX) || EXERCISES.some((e) => e.id === exerciseId) ? exerciseId : fallback.exerciseId,
      bars: BAR_OPTIONS.includes(raw.bars as 4) ? (raw.bars as number) : fallback.bars,
      pad: typeof raw.pad === 'string' && parsePadKey(raw.pad) ? raw.pad : null,
      lanePads,
      gap: GAP_OPTIONS.some((g) => g.id === raw.gap) ? (raw.gap as string) : fallback.gap,
      clockSource: raw.clockSource === 'ep' ? 'ep' : 'app',
    };
  } catch {
    return fallback;
  }
}

function snapshot(targets: readonly Target[]): Target[] {
  return targets.map((t) => ({ ...t, result: t.result && { ...t.result } }));
}

class TimingTrainerStore {
  #prefs = loadPrefs();
  exerciseId = $state(this.#prefs.exerciseId);
  bars = $state(this.#prefs.bars);
  /** Pad key (e.g. "A0") for pulse exercises, or null for any pad. */
  pad = $state<string | null>(this.#prefs.pad);
  lanePads = $state<Record<string, string>>(this.#prefs.lanePads);
  gap = $state(this.#prefs.gap);
  clockSource = $state<ClockSource>(this.#prefs.clockSource);

  /** `waiting` = armed, waiting for the EP-133 to send Start. */
  phase = $state<'idle' | 'waiting' | 'running' | 'review'>('idle');
  /** Copies of the judge's targets for rendering; refreshed on every change. */
  targets = $state.raw<Target[]>([]);
  summary = $state.raw<TimingSummary | null>(null);
  feedback = $state<HitFeedback | null>(null);
  runInfo = $state.raw<RunInfo | null>(null);
  /** Beat position while following the EP-133 clock; app-clock runs use metronome.position. */
  epPosition = $state<BeatPosition | null>(null);
  epBpm = $state<number | null>(null);
  /** Lane waiting for a pad press to assign its pad. */
  learningLane = $state<string | null>(null);

  exercise = $derived(findAnyExercise(this.exerciseId));
  active = $derived(this.phase === 'waiting' || this.phase === 'running');
  /** Lane names that share a pad with another lane of the selected pattern. */
  duplicateLanes = $derived.by(() => {
    if (this.exercise.kind !== 'pattern') return [] as string[];
    const seen = new Map<string, string[]>();
    for (const lane of this.exercise.lanes) {
      const key = this.lanePadFor(lane.id);
      seen.set(key, [...(seen.get(key) ?? []), lane.name]);
    }
    return [...seen.values()].filter((names) => names.length > 1).flat();
  });

  #mode: ClockSource | null = null;
  #judge: TimingJudge | null = null;
  #unsubscribers: (() => void)[] = [];
  #expireTimer = 0;
  #finishTimer = 0;
  #learnUnsubscribe: (() => void) | null = null;

  lanePadFor(laneId: string): string {
    return this.lanePads[laneId] ?? DEFAULT_LANE_PADS[laneId] ?? 'A0';
  }

  setPrefs(patch: Partial<Omit<StoredPrefs, 'lanePads'>>) {
    if (patch.exerciseId !== undefined) this.exerciseId = findAnyExercise(patch.exerciseId).id;
    if (patch.bars !== undefined) this.bars = patch.bars;
    if (patch.pad !== undefined) this.pad = patch.pad;
    if (patch.gap !== undefined) this.gap = patch.gap;
    if (patch.clockSource !== undefined) this.clockSource = patch.clockSource;
    this.#save();
  }

  setLanePad(laneId: string, key: string) {
    if (!parsePadKey(key)) return;
    this.lanePads = { ...this.lanePads, [laneId]: key };
    this.#save();
  }

  /** The next pad pressed on the EP-133 becomes the lane's pad. */
  learnLanePad(laneId: string) {
    this.stopLearning();
    this.learningLane = laneId;
    this.#learnUnsubscribe = midi.subscribe((e) => {
      if (e.kind !== 'noteon') return;
      const pad = lookupPad(padMap.map, e.note);
      if (!pad) return;
      this.setLanePad(laneId, padKey(pad));
      this.stopLearning();
    });
  }

  stopLearning() {
    this.#learnUnsubscribe?.();
    this.#learnUnsubscribe = null;
    this.learningLane = null;
  }

  toggle() {
    if (this.active) this.stop();
    else this.start();
  }

  start() {
    this.stopLearning();
    this.stop();
    // Following the EP-133 has no app click; stop a running metronome too.
    metronome.stop();
    const ctx = this.#context();
    if (this.clockSource === 'ep') this.#startFollowingEp(ctx);
    else this.#startWithMetronome(ctx);
  }

  stop() {
    if (this.#mode === 'app') metronome.stop();
    else if (this.#mode === 'ep') this.#teardown('idle');
  }

  reset() {
    if (this.active) return;
    this.phase = 'idle';
    this.targets = [];
    this.summary = null;
    this.feedback = null;
  }

  #context(): RunContext {
    const exercise = this.exercise;
    const lanes = exercise.lanes.map((lane) => ({
      lane,
      pad: exercise.kind === 'pulse' ? this.pad : this.lanePadFor(lane.id),
      spacingSteps: laneSpacing(lane),
    }));
    return {
      exercise,
      beatsPerBar: exercise.beatsPerBar ?? metronome.settings.beatsPerBar,
      lanes,
      pads: lanes.some((l) => l.pad === null) ? null : lanes.map((l) => l.pad!),
    };
  }

  #startWithMetronome(ctx: RunContext) {
    const s = metronome.settings;
    const { exercise, beatsPerBar } = ctx;
    const gapOption = GAP_OPTIONS.find((g) => g.id === this.gap) ?? GAP_OPTIONS[0];
    this.runInfo = {
      exercise,
      bars: this.bars,
      bpm: s.bpm,
      beatsPerBar,
      clockSource: 'app',
      gapLabel: gapOption.gap ? gapOption.label : null,
    };
    this.#begin(ctx, 'app');
    metronome.run(
      'trainer',
      {
        bpm: s.bpm,
        beatsPerBar,
        subdivision: exercise.subdivision,
        countInBars: Math.max(1, s.countInBars),
        bars: this.bars,
        sound: s.sound,
        volume: s.volume,
        accent: s.accent,
        subClicks: exercise.subClicks,
        gap: gapOption.gap,
      },
      {
        onStep: (step) => {
          if (step.countIn) return;
          this.#addTargets(ctx, stepIndex(step, beatsPerBar, exercise.subdivision), {
            time: step.perfTime,
            bar: step.bar,
            beat: step.beat,
            sub: step.sub,
            stepMs: step.duration * 1000,
            silent: step.muted,
          });
        },
        onEnd: () => this.#finish(),
        onCancel: () => this.#teardown('idle'),
      },
    );
    this.phase = 'running';
  }

  /**
   * Targets come from the EP-133's MIDI clock: tick 0 after Start is the first
   * downbeat, the first bar is a count-in, and target times are predicted from
   * the incoming ticks. Hits and ticks arrive over the same USB connection, so
   * no audio latency offset is applied.
   */
  #startFollowingEp(ctx: RunContext) {
    const { exercise, beatsPerBar } = ctx;
    const subdivision = exercise.subdivision;
    const ticksPerStep = CLOCK_PPQN / subdivision;
    const stepsPerBar = beatsPerBar * subdivision;
    const countInSteps = EP_COUNT_IN_BARS * stepsPerBar;
    const totalSteps = countInSteps + this.bars * stepsPerBar;
    const follower = new ClockFollower();
    let nextStep = 0;

    this.runInfo = { exercise, bars: this.bars, bpm: null, beatsPerBar, clockSource: 'ep', gapLabel: null };
    this.epPosition = null;
    this.epBpm = null;
    this.#begin(ctx, 'ep');
    this.phase = 'waiting';

    this.#unsubscribers.push(
      midi.subscribe((e) => {
        if (e.kind === 'start') {
          // A new Start (also mid-run) begins the exercise from the top.
          follower.start();
          nextStep = 0;
          window.clearTimeout(this.#finishTimer);
          this.#finishTimer = 0;
          this.#judge = new TimingJudge({ pads: ctx.pads });
          this.targets = [];
          this.feedback = null;
          this.epPosition = null;
          this.phase = 'running';
          return;
        }
        if (e.kind === 'stop') {
          if (this.phase === 'running') this.#finish();
          return;
        }
        if (e.kind !== 'clock') return;
        const tick = follower.tick(e.time);
        if (tick === null) return;

        if (tick % ticksPerStep === 0) {
          const step = tick / ticksPerStep;
          const bar = Math.floor(step / stepsPerBar) - EP_COUNT_IN_BARS;
          const inBar = step % stepsPerBar;
          this.epPosition = {
            bar,
            beat: Math.floor(inBar / subdivision),
            sub: inBar % subdivision,
            beatsPerBar,
            subdivision,
            countIn: bar < 0,
            muted: false,
          };
          if (follower.bpm) this.epBpm = Math.round(follower.bpm * 10) / 10;
        }

        while (nextStep < totalSteps) {
          const time = follower.predict(nextStep * ticksPerStep);
          if (time === null || time > e.time + EP_LOOKAHEAD_MS) break;
          if (nextStep >= countInSteps) {
            const index = nextStep - countInSteps;
            const inBar = index % stepsPerBar;
            this.#addTargets(ctx, index, {
              time,
              bar: Math.floor(index / stepsPerBar),
              beat: Math.floor(inBar / subdivision),
              sub: inBar % subdivision,
              stepMs: follower.tickMs! * ticksPerStep,
              silent: false,
            });
          }
          nextStep++;
        }

        if (tick >= totalSteps * ticksPerStep && !this.#finishTimer) {
          // Leave room for a late hit on the last target.
          this.#finishTimer = window.setTimeout(() => this.#finish(), 80);
        }
      }),
    );
  }

  #begin(ctx: RunContext, mode: ClockSource) {
    this.#mode = mode;
    this.#judge = new TimingJudge({ pads: ctx.pads });
    this.targets = [];
    this.summary = null;
    this.feedback = null;

    this.#unsubscribers.push(
      midi.subscribe((e) => {
        const judge = this.#judge;
        if (e.kind !== 'noteon' || !judge || this.phase !== 'running') return;
        const pad = lookupPad(padMap.map, e.note);
        const time = mode === 'app' ? e.time - calibration.offsetMs : e.time;
        const outcome = judge.hit(time, pad ? padKey(pad) : null);
        if (outcome.kind === 'ignored') return;
        this.feedback =
          outcome.kind === 'hit'
            ? { kind: 'hit', grade: outcome.grade, offset: outcome.offset, at: performance.now() }
            : { kind: outcome.kind, at: performance.now() };
        this.targets = snapshot(judge.targets);
      }),
    );

    this.#expireTimer = window.setInterval(() => {
      const judge = this.#judge;
      if (judge?.expire(performance.now()).length) {
        this.feedback = { kind: 'miss', at: performance.now() };
        this.targets = snapshot(judge.targets);
      }
    }, 30);
  }

  #addTargets(
    ctx: RunContext,
    index: number,
    at: { time: number; bar: number; beat: number; sub: number; stepMs: number; silent: boolean },
  ) {
    const judge = this.#judge;
    if (!judge) return;
    let added = false;
    for (const { lane, pad, spacingSteps } of ctx.lanes) {
      if (!laneHits(lane, index)) continue;
      judge.addTarget({
        time: at.time,
        bar: at.bar,
        beat: at.beat,
        sub: at.sub,
        spacingMs: spacingSteps * at.stepMs,
        pad,
        lane: ctx.lanes.length > 1 ? lane.id : null,
        silent: at.silent,
      });
      added = true;
    }
    if (added) this.targets = snapshot(judge.targets);
  }

  #finish() {
    const judge = this.#judge;
    if (!judge) return;
    judge.finish();
    this.targets = snapshot(judge.targets);
    this.summary = judge.summary();
    if (this.runInfo && this.#mode === 'ep') this.runInfo = { ...this.runInfo, bpm: this.epBpm };
    if (this.summary.targets + this.summary.extra + this.summary.wrongPad > 0) {
      history.add({ tab: 'timing', key: this.exerciseId, label: this.exercise.name, score: this.summary.score });
    }
    this.#teardown('review');
  }

  #teardown(phase: 'idle' | 'review') {
    for (const unsubscribe of this.#unsubscribers) unsubscribe();
    this.#unsubscribers = [];
    window.clearInterval(this.#expireTimer);
    window.clearTimeout(this.#finishTimer);
    this.#finishTimer = 0;
    this.#judge = null;
    this.#mode = null;
    this.phase = phase;
    this.epPosition = null;
    if (phase === 'idle') this.targets = [];
  }

  #save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          exerciseId: this.exerciseId,
          bars: this.bars,
          pad: this.pad,
          lanePads: this.lanePads,
          gap: this.gap,
          clockSource: this.clockSource,
        } satisfies StoredPrefs),
      );
    } catch {
      // Not persisted when storage is unavailable.
    }
  }
}

export const timingTrainer = new TimingTrainerStore();
